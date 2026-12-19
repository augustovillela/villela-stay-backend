import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { RAIZ_PROJETO, transacao } from './db.js';

export function slug(texto) {
  return String(texto)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

const sha = (s) => createHash('sha256').update(s).digest('hex');

/** Lê catalogo/series.csv (sem campos entre aspas). */
export function lerSeries(caminho = join(RAIZ_PROJETO, 'catalogo', 'series.csv')) {
  const linhas = readFileSync(caminho, 'utf8').replace(/^﻿/, '').trim().split(/\r?\n/);
  const cab = linhas.shift().split(',');
  return linhas.map((l, i) => {
    const c = Object.fromEntries(l.split(',').map((v, j) => [cab[j], v]));
    return { id: c.id_serie, etapa: c.etapa, rotulo: c.serie, ordem: i + 1, faixa: c.faixa_etaria_tipica };
  });
}

/** Nome da unidade: unidade temática/prática da fonte, competência (EM) ou "Habilidades gerais". */
export function nomeUnidade(h) {
  if (h.unidade_tematica_ou_pratica) return h.unidade_tematica_ou_pratica;
  if (h.competencia_especifica_em) return `Competência específica ${h.competencia_especifica_em}`;
  return 'Habilidades gerais';
}

/**
 * Carrega (ou recarrega) o catálogo. Idempotente: o mesmo arquivo não muda nada;
 * um arquivo alterado atualiza as habilidades e guarda o registro anterior em habilidade_versoes.
 * Dados de estudantes (eventos, percursos) apontam para ids estáveis e nunca são tocados.
 */
export function carregarCatalogo(db, { caminho = join(RAIZ_PROJETO, 'catalogo', 'habilidades.json'), ampliacao = false } = {}) {
  let bruto = readFileSync(caminho, 'utf8');
  const habilidades = JSON.parse(bruto);
  // Ampliação além da BNCC (Ensino Médio por disciplina etc.): entra JUNTO, no mesmo carregamento — as tabelas derivadas
  // (habilidade_serie, unidades) são refeitas por inteiro a cada chamada, então não pode ser uma segunda chamada.
  const arqAmp = join(RAIZ_PROJETO, 'catalogo', 'habilidades-ampliacao.json');
  if (ampliacao && existsSync(arqAmp)) {
    const extra = readFileSync(arqAmp, 'utf8');
    bruto += extra;
    habilidades.push(...JSON.parse(extra));
  }
  const versao = sha(bruto).slice(0, 12);
  const agora = new Date().toISOString();
  const resumo = { versao, total: habilidades.length, novas: 0, alteradas: 0, inalteradas: 0 };

  transacao(db, () => {
    db.prepare('INSERT OR IGNORE INTO catalogo_versoes (versao, carregada_em, total, origem) VALUES (?,?,?,?)').run(
      versao, agora, habilidades.length, 'catalogo/habilidades.json'
    );

    const insSerie = db.prepare(
      'INSERT INTO series (id, etapa, rotulo, ordem, faixa_etaria) VALUES (?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET etapa=excluded.etapa, rotulo=excluded.rotulo, ordem=excluded.ordem, faixa_etaria=excluded.faixa_etaria'
    );
    for (const s of lerSeries()) insSerie.run(s.id, s.etapa, s.rotulo, s.ordem, s.faixa);

    const insComp = db.prepare(
      'INSERT INTO componentes (id, nome, area, opcional) VALUES (?,?,?,?) ON CONFLICT(id) DO UPDATE SET nome=excluded.nome, area=excluded.area, opcional=excluded.opcional'
    );
    const comps = new Map();
    for (const h of habilidades) comps.set(slug(h.componente), h);
    for (const [id, h] of comps) insComp.run(id, h.componente, h.area, /opcional/i.test(h.componente) ? 1 : 0);

    const sel = db.prepare('SELECT hash_registro FROM habilidades WHERE id = ?');
    const antes = db.prepare('SELECT * FROM habilidades WHERE id = ?');
    const insVer = db.prepare(
      'INSERT INTO habilidade_versoes (habilidade_id, versao_catalogo, registro_json, registrada_em) VALUES (?,?,?,?)'
    );
    const upsert = db.prepare(`
      INSERT INTO habilidades (id, codigo_oficial, componente_id, etapa, bloco_oficial, unidade_oficial, objeto_conhecimento,
        competencia_em, texto_oficial, texto_confiavel, fonte, localizacao_fonte, distribuicao,
        status_producao, status_verificacao_pedagogica, status_revisao_humana, hash_registro, versao_catalogo)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
      ON CONFLICT(id) DO UPDATE SET codigo_oficial=excluded.codigo_oficial, componente_id=excluded.componente_id,
        etapa=excluded.etapa, bloco_oficial=excluded.bloco_oficial, unidade_oficial=excluded.unidade_oficial,
        objeto_conhecimento=excluded.objeto_conhecimento, competencia_em=excluded.competencia_em,
        texto_oficial=excluded.texto_oficial, texto_confiavel=excluded.texto_confiavel, fonte=excluded.fonte,
        localizacao_fonte=excluded.localizacao_fonte, distribuicao=excluded.distribuicao,
        hash_registro=excluded.hash_registro, versao_catalogo=excluded.versao_catalogo`);

    for (const h of habilidades) {
      const registro = {
        c: h.componente, e: h.etapa, b: h.ano_ou_bloco_oficial, u: h.unidade_tematica_ou_pratica,
        o: h.objeto_de_conhecimento, m: h.competencia_especifica_em, t: h.habilidade_texto_oficial,
        k: h.texto_confiavel, f: h.fonte, l: h.localizacao_fonte, d: h.distribuicao_entre_series, p: h.papel_na_serie,
      };
      const hash = sha(JSON.stringify(registro));
      const atual = sel.get(h.id_interno);
      if (atual && atual.hash_registro === hash) { resumo.inalteradas++; continue; }
      if (atual) {
        insVer.run(h.id_interno, versao, JSON.stringify(antes.get(h.id_interno)), agora);
        resumo.alteradas++;
      } else resumo.novas++;
      upsert.run(
        h.id_interno, h.codigo_oficial, slug(h.componente), h.etapa, h.ano_ou_bloco_oficial,
        h.unidade_tematica_ou_pratica || '', h.objeto_de_conhecimento || '', h.competencia_especifica_em || '',
        h.habilidade_texto_oficial, h.texto_confiavel === 'sim' ? 1 : 0, h.fonte, h.localizacao_fonte || '',
        h.distribuicao_entre_series, h.status_producao, h.status_verificacao_pedagogica, h.status_revisao_humana,
        hash, versao
      );
    }

    // Tabelas derivadas: reconstruídas por inteiro (nenhum dado de estudante aponta para elas).
    db.exec('DELETE FROM unidade_habilidade; DELETE FROM habilidade_serie;');
    const insHS = db.prepare('INSERT INTO habilidade_serie (habilidade_id, serie_id, papel, introducao) VALUES (?,?,?,?)');
    const insUn = db.prepare(
      'INSERT INTO unidades (id, serie_id, componente_id, nome, ordem) VALUES (?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET nome=excluded.nome, ordem=excluded.ordem'
    );
    const insUH = db.prepare('INSERT OR IGNORE INTO unidade_habilidade (unidade_id, habilidade_id) VALUES (?,?)');
    const ordemUn = new Map();
    const unidadesVivas = new Set();

    for (const h of habilidades) {
      const comp = slug(h.componente);
      for (const par of h.papel_na_serie.split(';')) {
        const [serie, papel] = par.split(':');
        insHS.run(h.id_interno, serie, papel, papel === 'introducao' || papel === 'serie_unica' ? 1 : 0);
        const nome = nomeUnidade(h);
        const uid = `U-${serie}-${comp}-${slug(nome)}`;
        if (!ordemUn.has(uid)) {
          ordemUn.set(uid, ordemUn.size + 1);
          insUn.run(uid, serie, comp, nome, ordemUn.get(uid));
        }
        unidadesVivas.add(uid);
        insUH.run(uid, h.id_interno);
      }
    }
    for (const { id } of db.prepare('SELECT id FROM unidades').all()) {
      if (!unidadesVivas.has(id)) {
        // unidade sem habilidades nesta versão: remove somente se nenhum percurso a usa
        const usada = db.prepare('SELECT 1 FROM percursos WHERE unidade_id = ?').get(id);
        if (!usada) db.prepare('DELETE FROM unidades WHERE id = ?').run(id);
      }
    }
  });
  return resumo;
}
