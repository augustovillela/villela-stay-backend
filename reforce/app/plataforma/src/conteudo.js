import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { RAIZ_PLATAFORMA, transacao } from './db.js';
import { validarFigura } from './figuras.js';
import { sqlLiberada } from './liberacao.js';

const PASTA = join(RAIZ_PLATAFORMA, 'conteudo');
const PASTA_AMPLIACAO = join(RAIZ_PLATAFORMA, 'conteudo-ampliacao');
const sha = (s) => createHash('sha256').update(s).digest('hex');
const FUNCOES = ['sondagem', 'pratica', 'transferencia', 'reavaliacao'];

/** Valida um item. Lança Error com o id e o motivo; nunca deixa passar item sem gabarito consistente. */
export function validarItem(it) {
  const falha = (m) => { throw new Error(`item ${it?.id ?? '(sem id)'}: ${m}`); };
  if (!it || typeof it !== 'object') falha('não é objeto');
  for (const c of ['id', 'habilidade', 'funcao', 'familia', 'tipo', 'enunciado', 'explicacao']) if (!it[c]) falha(`campo obrigatório ausente: ${c}`);
  if (!FUNCOES.includes(it.funcao)) falha(`função inválida: ${it.funcao}`);
  if (!Number.isInteger(it.dificuldade) || it.dificuldade < 1 || it.dificuldade > 3) falha('dificuldade deve ser 1, 2 ou 3');
  if (!Array.isArray(it.pistas) || it.pistas.length < 1) falha('precisa de ao menos uma pista');
  if (it.figura) { try { validarFigura(it.figura); } catch (e) { falha(e.message); } }
  if (it.tipo === 'escolha') {
    if (!Array.isArray(it.opcoes) || it.opcoes.length < 3) falha('precisa de ao menos 3 opções');
    const ids = it.opcoes.map((o) => o.id);
    if (new Set(ids).size !== ids.length) falha('ids de opção repetidos');
    if (new Set(it.opcoes.map((o) => o.texto)).size !== it.opcoes.length) falha('textos de opção repetidos');
    if (!ids.includes(it.resposta?.opcao)) falha('gabarito não aponta para uma opção');
    for (const o of it.opcoes) if (o.id !== it.resposta.opcao && !o.erro) falha(`opção ${o.id} errada sem classificação de erro`);
  } else if (it.tipo === 'numerico') {
    if (!Number.isFinite(it.resposta?.valor)) falha('gabarito numérico ausente');
    if (!it.erros_por_valor || typeof it.erros_por_valor !== 'object') falha('erros_por_valor ausente');
    if (String(it.resposta.valor) in it.erros_por_valor) falha('um valor de erro coincide com o gabarito');
  } else falha(`tipo desconhecido: ${it.tipo}`);
  return it;
}

function lerJson(nome) {
  return JSON.parse(readFileSync(join(PASTA, nome), 'utf8'));
}

/**
 * Carrega itens, aulas e pré-requisitos de conteudo/. Idempotente.
 * Conteúdo alterado ganha NOVA versão (as antigas ficam, porque eventos apontam para a versão que o estudante viu).
 */
export function carregarConteudo(db, { pasta = PASTA, ampliacao = false } = {}) {
  const padrao = /^(itens-.*|aulas(-.*)?)\.json$/;
  const arquivos = readdirSync(pasta).filter((f) => padrao.test(f)).map((f) => join(pasta, f));
  // Conteúdo da ampliação (habilidades AMP-…) mora em conteudo-ampliacao/ e só entra junto do catálogo de ampliação.
  if (ampliacao && existsSync(PASTA_AMPLIACAO)) arquivos.push(...readdirSync(PASTA_AMPLIACAO).filter((f) => padrao.test(f)).map((f) => join(PASTA_AMPLIACAO, f)));
  const agora = new Date().toISOString();
  const resumo = { itens: 0, aulas: 0, novas: 0, novas_versoes: 0, inalteradas: 0, arestas: 0 };
  const registros = [];

  for (const f of arquivos) {
    const dados = JSON.parse(readFileSync(f, 'utf8'));
    if (dados.itens) for (const it of dados.itens) registros.push({ tipo: 'item', conteudo: validarItem(it) });
    if (dados.aulas) for (const a of dados.aulas) {
      if (!a.id || !a.habilidade || !a.apresentacoes) throw new Error(`aula inválida: ${a.id}`);
      for (const ap of Object.values(a.apresentacoes)) for (const b of ap.blocos) if (b.figura) validarFigura(b.figura);
      registros.push({ tipo: 'aula', conteudo: a });
    }
  }
  const idsVistos = new Set();
  for (const r of registros) {
    if (idsVistos.has(r.conteudo.id)) throw new Error(`id de conteúdo repetido: ${r.conteudo.id}`);
    idsVistos.add(r.conteudo.id);
  }

  transacao(db, () => {
    const hab = db.prepare('SELECT id FROM habilidades WHERE codigo_oficial = ?');
    const ultima = db.prepare('SELECT versao, hash_conteudo FROM atividades WHERE id = ? ORDER BY versao DESC LIMIT 1');
    const ins = db.prepare(
      `INSERT INTO atividades (id, versao, tipo, habilidade_id, conteudo_json, criada_em, funcao, familia, dificuldade, transferencia, ativa, hash_conteudo)
       VALUES (?,?,?,?,?,?,?,?,?,?,1,?)`
    );
    const desativa = db.prepare('UPDATE atividades SET ativa = 0 WHERE id = ? AND versao < ?');
    for (const { tipo, conteudo } of registros) {
      const h = hab.get(conteudo.habilidade);
      if (!h) throw new Error(`${conteudo.id}: habilidade ${conteudo.habilidade} não existe no catálogo`);
      const { versao: _v, ...semVersao } = conteudo;
      const hash = sha(JSON.stringify(semVersao));
      const u = ultima.get(conteudo.id);
      if (u && u.hash_conteudo === hash) { resumo.inalteradas++; continue; }
      const versao = u ? u.versao + 1 : 1;
      ins.run(conteudo.id, versao, tipo, h.id, JSON.stringify({ ...conteudo, versao }), agora,
        conteudo.funcao ?? null, conteudo.familia ?? null, conteudo.dificuldade ?? null, conteudo.transferencia ? 1 : 0, hash);
      if (u) { desativa.run(conteudo.id, versao); resumo.novas_versoes++; } else resumo.novas++;
      resumo[tipo === 'item' ? 'itens' : 'aulas']++;
    }

    const pr = lerJson('prerequisitos.json');
    db.exec('DELETE FROM pre_requisitos');
    const insPR = db.prepare(
      'INSERT INTO pre_requisitos (habilidade_id, requisito_id, origem) VALUES ((SELECT id FROM habilidades WHERE codigo_oficial = ?), (SELECT id FROM habilidades WHERE codigo_oficial = ?), ?)'
    );
    for (const a of pr.arestas) { insPR.run(a.habilidade, a.requisito, pr.origem); resumo.arestas++; }
  });
  return resumo;
}

export const aulaDaHabilidade = (db, codigo) => {
  const l = db.prepare(
    `SELECT a.conteudo_json FROM atividades a JOIN habilidades h ON h.id = a.habilidade_id
      WHERE h.codigo_oficial = ? AND a.tipo = 'aula' AND a.ativa = 1 AND ${sqlLiberada(db)} ORDER BY a.versao DESC LIMIT 1`
  ).get(codigo);
  return l ? JSON.parse(l.conteudo_json) : null;
};

export const itensDaHabilidade = (db, habilidadeId) =>
  db.prepare(`SELECT a.conteudo_json FROM atividades a WHERE a.habilidade_id = ? AND a.tipo = 'item' AND a.ativa = 1 AND ${sqlLiberada(db)} ORDER BY a.dificuldade, a.id`)
    .all(habilidadeId).map((r) => JSON.parse(r.conteudo_json));

export const buscarItem = (db, id, versao) => {
  const l = versao
    ? db.prepare("SELECT conteudo_json FROM atividades WHERE id = ? AND versao = ? AND tipo = 'item'").get(id, versao)
    : db.prepare("SELECT conteudo_json FROM atividades WHERE id = ? AND tipo = 'item' AND ativa = 1 ORDER BY versao DESC LIMIT 1").get(id);
  return l ? JSON.parse(l.conteudo_json) : null;
};
