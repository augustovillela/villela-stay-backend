/** Consultas de leitura do catálogo (somente SELECT). */

export const listarSeries = (db) => db.prepare('SELECT * FROM series ORDER BY ordem').all();

export const buscarSerie = (db, id) => db.prepare('SELECT * FROM series WHERE id = ?').get(id);

export const buscarComponente = (db, id) => db.prepare('SELECT * FROM componentes WHERE id = ?').get(id);

/** Grade de matérias de uma série: componentes com número de unidades e de habilidades trabalhadas nela. */
export function gradeDaSerie(db, serieId) {
  return db
    .prepare(
      `SELECT c.id, c.nome, c.area, c.opcional,
              COUNT(DISTINCT u.id) AS unidades,
              COUNT(DISTINCT uh.habilidade_id) AS habilidades
         FROM unidades u
         JOIN componentes c ON c.id = u.componente_id
         JOIN unidade_habilidade uh ON uh.unidade_id = u.id
        WHERE u.serie_id = ?
        GROUP BY c.id
        ORDER BY c.area, c.nome`
    )
    .all(serieId);
}

/** Unidades de (série, componente), cada uma com suas habilidades e o papel nesta série. */
export function unidadesDoComponente(db, serieId, componenteId) {
  const linhas = db
    .prepare(
      `SELECT u.id AS unidade_id, u.nome AS unidade_nome, u.ordem,
              h.codigo_oficial, h.texto_oficial, h.texto_confiavel, h.bloco_oficial, h.distribuicao,
              h.objeto_conhecimento, hs.papel
         FROM unidades u
         JOIN unidade_habilidade uh ON uh.unidade_id = u.id
         JOIN habilidades h ON h.id = uh.habilidade_id
         JOIN habilidade_serie hs ON hs.habilidade_id = h.id AND hs.serie_id = u.serie_id
        WHERE u.serie_id = ? AND u.componente_id = ?
        ORDER BY u.ordem, h.codigo_oficial`
    )
    .all(serieId, componenteId);
  const mapa = new Map();
  for (const l of linhas) {
    if (!mapa.has(l.unidade_id)) mapa.set(l.unidade_id, { id: l.unidade_id, nome: l.unidade_nome, habilidades: [] });
    mapa.get(l.unidade_id).habilidades.push(l);
  }
  return [...mapa.values()];
}

export function buscarHabilidade(db, codigo) {
  return db
    .prepare(
      `SELECT h.*, c.nome AS componente_nome, c.area
         FROM habilidades h JOIN componentes c ON c.id = h.componente_id
        WHERE h.codigo_oficial = ?`
    )
    .get(codigo);
}

export const seriesDaHabilidade = (db, habilidadeId) =>
  db
    .prepare(
      `SELECT s.id, s.rotulo, hs.papel
         FROM habilidade_serie hs JOIN series s ON s.id = hs.serie_id
        WHERE hs.habilidade_id = ? ORDER BY s.ordem`
    )
    .all(habilidadeId);

const escaparLike = (s) => s.replace(/[\\%_]/g, (c) => '\\' + c);

/** Busca por código, texto, objeto de conhecimento ou unidade; filtros opcionais de série e componente. */
export function buscar(db, { q = '', serie = '', componente = '', limite = 50 } = {}) {
  const termos = q.trim().split(/\s+/).filter(Boolean).slice(0, 6);
  if (!termos.length && !serie && !componente) return [];
  const onde = [];
  const args = [];
  for (const t of termos) {
    onde.push(
      `(h.codigo_oficial LIKE ? ESCAPE '\\' OR h.texto_oficial LIKE ? ESCAPE '\\' OR h.objeto_conhecimento LIKE ? ESCAPE '\\' OR h.unidade_oficial LIKE ? ESCAPE '\\')`
    );
    const p = `%${escaparLike(t)}%`;
    args.push(p, p, p, p);
  }
  if (serie) { onde.push('EXISTS (SELECT 1 FROM habilidade_serie x WHERE x.habilidade_id = h.id AND x.serie_id = ?)'); args.push(serie); }
  if (componente) { onde.push('h.componente_id = ?'); args.push(componente); }
  args.push(Math.min(Math.max(limite, 1), 200));
  return db
    .prepare(
      `SELECT h.codigo_oficial, h.texto_oficial, h.bloco_oficial, c.nome AS componente_nome, c.id AS componente_id,
              (SELECT group_concat(serie_id) FROM habilidade_serie WHERE habilidade_id = h.id) AS series
         FROM habilidades h JOIN componentes c ON c.id = h.componente_id
        WHERE ${onde.join(' AND ')}
        ORDER BY h.codigo_oficial LIMIT ?`
    )
    .all(...args);
}

export const listarComponentes = (db) => db.prepare('SELECT * FROM componentes ORDER BY area, nome').all();
