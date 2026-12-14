import { randomUUID } from 'node:crypto';
import { ErroPublico } from './erros.js';
import { sqlLiberada } from './liberacao.js';
import { estadoAtual, habilidadesComConteudo, serieDaHabilidade, habilidadePorCodigo } from './aprendizagem.js';

const TIPOS = ['recuperacao', 'reforco', 'adiantamento', 'manutencao'];
const agoraPadrao = () => new Date().toISOString();

export const requisitosDiretos = (db, habilidadeId) =>
  db.prepare('SELECT requisito_id FROM pre_requisitos WHERE habilidade_id = ?').all(habilidadeId).map((r) => r.requisito_id);

const info = (db, habId) =>
  db.prepare(
    `SELECT h.id, h.codigo_oficial, h.componente_id, h.texto_oficial, c.nome AS componente
       FROM habilidades h JOIN componentes c ON c.id = h.componente_id WHERE h.id = ?`
  ).get(habId);

export function unidadeDaHabilidade(db, habId, serieId) {
  return db
    .prepare('SELECT u.id FROM unidade_habilidade uh JOIN unidades u ON u.id = uh.unidade_id WHERE uh.habilidade_id = ? AND u.serie_id = ? LIMIT 1')
    .get(habId, serieId)?.id;
}

/** A matrícula (série na escola) e os percursos em andamento, cada um com a série do CONTEÚDO que está sendo estudado. */
export function contextoDoEstudante(db, estudanteId) {
  const m = db.prepare('SELECT m.serie_id, s.rotulo, s.ordem, s.etapa, m.ano_letivo FROM matriculas m JOIN series s ON s.id = m.serie_id WHERE m.estudante_id = ?').get(estudanteId);
  const percursos = db
    .prepare(
      `SELECT p.id, p.tipo, p.estado, p.origem, p.componente_id, c.nome AS componente, p.serie_conteudo_id, s.rotulo AS serie_conteudo,
              h.codigo_oficial AS habilidade, p.unidade_id
         FROM percursos p JOIN componentes c ON c.id = p.componente_id JOIN series s ON s.id = p.serie_conteudo_id
         LEFT JOIN habilidades h ON h.id = p.habilidade_id
        WHERE p.estudante_id = ? AND p.estado = 'ativo' ORDER BY p.criado_em`
    )
    .all(estudanteId);
  return { matricula: m || null, percursos };
}

function montar(db, tipo, alvoId, { acao, motivo, rota = [] }) {
  const h = info(db, alvoId);
  const serie = serieDaHabilidade(db, alvoId);
  const unidade = unidadeDaHabilidade(db, alvoId, serie);
  return {
    tipo, habilidade: h.codigo_oficial, componente_id: h.componente_id, componente: h.componente, serie_conteudo: serie,
    unidade_id: unidade, acao, motivo, rota: rota.map((id) => info(db, id).codigo_oficial),
    url: `/estudar/${serie}/${h.componente_id}/${unidade}?habilidade=${h.codigo_oficial}&acao=${acao}`,
  };
}

/** Pré-requisito mais profundo que ainda não foi demonstrado (causa provável), com o caminho até a habilidade. */
function causaRaiz(db, habId, estados, visitados = new Set()) {
  if (visitados.has(habId)) return null;
  visitados.add(habId);
  for (const r of requisitosDiretos(db, habId)) {
    const e = estados.get(r);
    if (e?.estado === 'dominio_demonstrado') continue;
    const mais = causaRaiz(db, r, estados, visitados);
    if (mais) return { alvo: mais.alvo, rota: [...mais.rota, habId] };
    if (e) return { alvo: r, rota: [habId] }; // sem conteúdo liberado (e) não pode ser o alvo, mas a busca passa por ele
  }
  return null;
}

/**
 * Recomendações para o estudante a partir das evidências, nos quatro percursos.
 * Cada recomendação abre diretamente a unidade indicada e não altera os percursos que ele já tem.
 */
export function recomendar(db, estudanteId, { agora = agoraPadrao(), config, adiantamentoMaxSeries = 2 } = {}) {
  const ctx = contextoDoEstudante(db, estudanteId);
  if (!ctx.matricula) return { contexto: ctx, recomendacoes: [] };
  const habs = habilidadesComConteudo(db);
  const ordemSerie = Object.fromEntries(db.prepare('SELECT id, ordem FROM series').all().map((s) => [s.id, s.ordem]));
  const estados = new Map(habs.map((h) => [h.id, estadoAtual(db, estudanteId, h.id, { agora, config })]));
  const ordemDe = (id) => ordemSerie[serieDaHabilidade(db, id)];
  const recs = [];
  const visto = new Set();
  const add = (r) => { const k = `${r.tipo}:${r.habilidade}`; if (!visto.has(k)) { visto.add(k); recs.push(r); } };

  for (const h of habs) {
    const e = estados.get(h.id);
    if (e.estado === 'revisao_recomendada') {
      add(montar(db, 'manutencao', h.id, { acao: 'revisao', motivo: `Revisão de ${h.codigo_oficial}: ${e.motivo}.` }));
    }
  }
  for (const h of habs) {
    const e = estados.get(h.id);
    const minha = ordemDe(h.id) <= ctx.matricula.ordem;
    if (e.estado === 'em_desenvolvimento' && minha) {
      const raiz = causaRaiz(db, h.id, estados);
      if (raiz) {
        const er = estados.get(raiz.alvo);
        const semEvidencia = er.estado === 'evidencia_insuficiente';
        add(montar(db, 'recuperacao', raiz.alvo, {
          acao: semEvidencia ? 'sondagem' : 'pratica',
          motivo: semEvidencia
            ? `Dificuldade em ${h.codigo_oficial}. Antes, vamos conferir o pré-requisito ${info(db, raiz.alvo).codigo_oficial}, ainda sem evidência.`
            : `Dificuldade em ${h.codigo_oficial} ligada ao pré-requisito ${info(db, raiz.alvo).codigo_oficial} (${er.rotulo.toLowerCase()}).`,
          rota: [raiz.alvo, ...raiz.rota], // da causa provável até a habilidade com dificuldade
        }));
      } else {
        const emDia = requisitosDiretos(db, h.id).every((r) => estados.has(r)); // não afirmar o que não foi conferido
        add(montar(db, 'reforco', h.id, { acao: 'pratica', motivo: `${emDia ? 'Pré-requisitos em dia; falta' : 'Falta'} firmar ${h.codigo_oficial}: ${e.motivo}.` }));
      }
    }
  }
  // Adiantamento só é SUGERIDO para conteúdo até `adiantamentoMaxSeries` séries à frente e em matérias em dia
  // (nada pendente na própria série). Qualquer habilidade ainda pode ser escolhida à mão pelo estudante.
  const materiaEmDia = (compId) =>

    habs.filter((x) => x.componente_id === compId && ordemDe(x.id) <= ctx.matricula.ordem)
      .every((x) => estados.get(x.id).estado === 'dominio_demonstrado');
  for (const h of habs) {
    const e = estados.get(h.id);
    const dist = ordemDe(h.id) - ctx.matricula.ordem;
    if (dist > 0 && dist <= adiantamentoMaxSeries && materiaEmDia(h.componente_id) && e.estado !== 'dominio_demonstrado') {
      const falta = requisitosDiretos(db, h.id).filter((r) => estados.get(r)?.estado !== 'dominio_demonstrado');
      if (!falta.length) {
        add(montar(db, 'adiantamento', h.id, { acao: e.estado === 'evidencia_insuficiente' ? 'sondagem' : 'pratica', motivo: `Pré-requisitos confirmados; ${h.codigo_oficial} é conteúdo de série seguinte.`, rota: [h.id] }));
      } else {
        const r = falta[0];
        if (estados.get(r)?.estado === 'evidencia_insuficiente') {
          add(montar(db, 'adiantamento', r, { acao: 'sondagem', motivo: `Para adiantar ${h.codigo_oficial}, primeiro confirme o pré-requisito ${info(db, r).codigo_oficial}.`, rota: [r, h.id] }));
        }
      }
    }
  }
  // Primeira vez: habilidades da própria série sem nenhuma evidência convidam ao diagnóstico.
  for (const h of habs) {
    const e = estados.get(h.id);
    if (e.estado === 'evidencia_insuficiente' && e.evidencias.tentativas === 0 && ordemDe(h.id) === ctx.matricula.ordem && !recs.some((r) => r.habilidade === h.codigo_oficial)) {
      add(montar(db, 'reforco', h.id, { acao: 'diagnostico', motivo: `Ainda não há evidência sobre ${h.codigo_oficial}; comece pelo diagnóstico.` }));
    }
  }
  return { contexto: ctx, recomendacoes: recs, estados: Object.fromEntries(habs.map((h) => [h.codigo_oficial, estados.get(h.id)])) };
}

/** Abre (ou retoma) um percurso para uma habilidade, sem encerrar nenhum dos que o estudante já tem. */
export function abrirPercurso(db, estudanteId, { tipo, habilidade, origem = 'escolha' }, { agora = agoraPadrao() } = {}) {
  if (!TIPOS.includes(tipo)) throw new ErroPublico('tipo de percurso inválido');
  const h = habilidadePorCodigo(db, habilidade);
  if (!h) throw new ErroPublico('habilidade inexistente');
  const tem = db.prepare(`SELECT 1 FROM atividades a WHERE a.habilidade_id = ? AND a.tipo = 'item' AND a.ativa = 1 AND ${sqlLiberada(db)} LIMIT 1`).get(h.id);
  if (!tem) throw new ErroPublico('esta habilidade ainda não tem conteúdo publicado');
  const serie = serieDaHabilidade(db, h.id);
  const unidade = unidadeDaHabilidade(db, h.id, serie);
  const url = `/estudar/${serie}/${h.componente_id}/${unidade}?habilidade=${h.codigo_oficial}`;
  const ja = db.prepare("SELECT id FROM percursos WHERE estudante_id = ? AND tipo = ? AND habilidade_id = ? AND estado = 'ativo'").get(estudanteId, tipo, h.id);
  if (ja) return { id: ja.id, url, retomado: true, serie_conteudo: serie, unidade_id: unidade };
  const id = randomUUID();
  db.prepare(
    `INSERT INTO percursos (id, estudante_id, tipo, componente_id, serie_conteudo_id, unidade_id, estado, origem, criado_em, habilidade_id)
     VALUES (?,?,?,?,?,?,'ativo',?,?,?)`
  ).run(id, estudanteId, tipo, h.componente_id, serie, unidade, origem, agora, h.id);
  return { id, url, retomado: false, serie_conteudo: serie, unidade_id: unidade };
}
