/**
 * Trilha guiada ("Continuar"): teste de entrada que desce de série, lição com mini teste, prova de unidade,
 * volta ao pré-requisito quando os erros se repetem e revisão espaçada. Liberação com NOTA_MINIMA (70%).
 * As respostas passam pelo motor de tentativas de sempre, então o histórico e o domínio continuam valendo.
 */
import { randomUUID } from 'node:crypto';
import { ErroPublico } from './erros.js';
import { transacao } from './db.js';
import { itensDaHabilidade, buscarItem } from './conteudo.js';
import { habilidadesComConteudo, habilidadePorCodigo, serieDaHabilidade, registrarResposta, tentativaDoEstudante, emitirTentativa } from './aprendizagem.js';
import { podeServir } from './liberacao.js';
import { requisitosDiretos } from './percursos.js';

export const NOTA_MINIMA = 0.7;
export const INTERVALOS_REVISAO = [7, 21, 60];
export const MAX_POR_BLOCO = 6;
const QUESTOES_LICAO = 5;
const QUESTOES_PROVA = 8;
const QUESTOES_ENTRADA = 6;
/** Para não desanimar: o teste de entrada para depois de tantos erros seguidos, e só desce uma série. */
export const ERROS_SEGUIDOS = 2;
const MAX_TESTES_DE_ENTRADA = 2;
export const ROTULO_PROVA = { entrada: 'Teste de entrada', licao: 'Teste da lição', bloco: 'Prova da unidade', revisao: 'Revisão' };

const agoraPadrao = () => new Date().toISOString();
const somaDias = (iso, d) => new Date(new Date(iso).getTime() + d * 86400000).toISOString();

export const seriesTodas = (db) => db.prepare('SELECT id, rotulo, etapa, ordem FROM series ORDER BY ordem').all();
const serie = (db, id) => db.prepare('SELECT id, rotulo, etapa, ordem FROM series WHERE id = ?').get(id);
export const matriculaDe = (db, est) =>
  db.prepare('SELECT s.id, s.rotulo, s.ordem FROM matriculas m JOIN series s ON s.id = m.serie_id WHERE m.estudante_id = ?').get(est);
export const nomeComponente = (db, id) => db.prepare('SELECT nome FROM componentes WHERE id = ?').get(id)?.nome;

/** Habilidades com item liberado, por componente, já com a série do conteúdo. Ordenadas por série e código. */
export function mapaDoComponente(db, componenteId) {
  const ordem = Object.fromEntries(seriesTodas(db).map((s) => [s.id, s.ordem]));
  return habilidadesComConteudo(db)
    .filter((h) => h.componente_id === componenteId)
    .map((h) => ({ ...h, serie_id: serieDaHabilidade(db, h.id) }))
    .filter((h) => h.serie_id)
    .sort((a, b) => ordem[a.serie_id] - ordem[b.serie_id] || a.codigo_oficial.localeCompare(b.codigo_oficial));
}

export function componentesDisponiveis(db, ordemMaxima = 99) {
  const ordem = Object.fromEntries(seriesTodas(db).map((s) => [s.id, s.ordem]));
  const porComp = new Map();
  for (const h of habilidadesComConteudo(db)) {
    const s = serieDaHabilidade(db, h.id);
    if (!s || ordem[s] > ordemMaxima) continue;
    porComp.set(h.componente_id, Math.max(porComp.get(h.componente_id) || 0, ordem[s]));
  }
  // só entra o que ainda existe na série do aluno ou na imediatamente anterior
  return [...porComp.entries()].filter(([, o]) => ordemMaxima === 99 || o >= ordemMaxima - 1)
    .map(([id]) => ({ id, nome: nomeComponente(db, id) }))
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
}

/** Unidades de uma série e matéria, fatiadas em blocos de até MAX_POR_BLOCO habilidades. */
export function blocosDe(db, componenteId, serieId) {
  const habs = mapaDoComponente(db, componenteId).filter((h) => h.serie_id === serieId);
  const porUnidade = new Map();
  for (const h of habs) {
    const u = db.prepare(
      `SELECT u.id, u.nome AS titulo FROM unidade_habilidade uh JOIN unidades u ON u.id = uh.unidade_id
        WHERE uh.habilidade_id = ? AND u.serie_id = ? LIMIT 1`
    ).get(h.id, serieId) || { id: `${serieId}-${componenteId}`, titulo: nomeComponente(db, componenteId) };
    if (!porUnidade.has(u.id)) porUnidade.set(u.id, { titulo: u.titulo, habs: [] });
    porUnidade.get(u.id).habs.push(h);
  }
  const blocos = [];
  for (const [id, u] of porUnidade) {
    const partes = Math.ceil(u.habs.length / MAX_POR_BLOCO);
    const tam = Math.ceil(u.habs.length / partes);
    for (let i = 0; i < partes; i++) {
      blocos.push({ id: `${id}~${i + 1}`, titulo: partes > 1 ? `${u.titulo} (parte ${i + 1} de ${partes})` : u.titulo, habs: u.habs.slice(i * tam, (i + 1) * tam) });
    }
  }
  return blocos;
}

export const liberacoesDe = (db, est) => new Map(db.prepare('SELECT * FROM liberacoes_hab WHERE estudante_id = ?').all(est).map((l) => [l.habilidade_id, l]));
export const reforcosDe = (db, est, componenteId) =>
  db.prepare(
    `SELECT r.*, h.codigo_oficial, h.texto_oficial, h.componente_id FROM reforcos r JOIN habilidades h ON h.id = r.habilidade_id
      WHERE r.estudante_id = ? AND (? IS NULL OR h.componente_id = ?)`
  ).all(est, componenteId ?? null, componenteId ?? null);
export const entradaDe = (db, est, componenteId) => db.prepare('SELECT * FROM entradas WHERE estudante_id = ? AND componente_id = ?').get(est, componenteId);
const provaAberta = (db, est, componenteId) =>
  db.prepare('SELECT * FROM provas WHERE estudante_id = ? AND componente_id = ? AND concluida_em IS NULL ORDER BY criada_em DESC LIMIT 1').get(est, componenteId);
export const provaDoEstudante = (db, est, provaId) =>
  db.prepare('SELECT * FROM provas WHERE id = ? AND estudante_id = ?').get(String(provaId ?? ''), est);

/** Série que o próximo teste de entrada deve cobrir; null quando não há o que testar. */
export function serieDaEntrada(db, est, componenteId) {
  const m = matriculaDe(db, est);
  if (!m || entradaDe(db, est, componenteId)) return null;
  const existentes = [...new Set(mapaDoComponente(db, componenteId).map((h) => h.serie_id))].map((id) => serie(db, id)).sort((a, b) => b.ordem - a.ordem);
  const feitas = db.prepare("SELECT serie_id FROM provas WHERE estudante_id = ? AND componente_id = ? AND tipo = 'entrada' AND concluida_em IS NOT NULL").all(est, componenteId)
    .map((p) => serie(db, p.serie_id).ordem);
  const teto = feitas.length ? Math.min(...feitas) : m.ordem;
  return existentes.find((s) => s.ordem < teto)?.id ?? null;
}

/** Escolhe n itens de uma habilidade: os nunca vistos primeiro, depois os vistos há mais tempo. */
function escolherItens(db, est, habId, n, preferencia) {
  const visto = new Map();
  for (const r of db.prepare('SELECT item_id, MAX(emitida_em) AS t FROM tentativas WHERE estudante_id = ? AND habilidade_id = ? GROUP BY item_id').all(est, habId)) visto.set(r.item_id, r.t);
  const peso = (i) => { const p = preferencia.indexOf(i.funcao); return p < 0 ? preferencia.length : p; };
  const todos = itensDaHabilidade(db, habId).filter((i) => preferencia.includes(i.funcao));
  // as mais difíceis só entram quando não há outra
  const faceis = todos.filter((i) => i.dificuldade < 3);
  return (faceis.length ? faceis : todos)
    .sort((a, b) => (visto.get(a.id) || '').localeCompare(visto.get(b.id) || '') || a.dificuldade - b.dificuldade || peso(a) - peso(b) || a.id.localeCompare(b.id))
    .slice(0, n);
}

const PREFERENCIAS = {
  entrada: ['sondagem', 'pratica', 'reavaliacao', 'transferencia'],
  licao: ['pratica', 'transferencia', 'sondagem', 'reavaliacao'],
  bloco: ['sondagem', 'reavaliacao', 'transferencia', 'pratica'],
  revisao: ['reavaliacao', 'transferencia', 'pratica', 'sondagem'],
};

/** Distribui `total` questões entre as habilidades (no máximo `porHab` cada), em rodízio. */
function montarQuestoes(db, est, habs, tipo, total) {
  const porHab = habs.map((h) => ({ h, itens: escolherItens(db, est, h.id, total, PREFERENCIAS[tipo]) }));
  const out = [];
  for (let volta = 0; out.length < total && volta < total; volta++) {
    for (const x of porHab) if (out.length < total && x.itens[volta]) out.push({ habilidade_id: x.h.id, item: x.itens[volta] });
  }
  // começa pelas fáceis: os primeiros acertos dão coragem para as seguintes (a revisão segue a ordem das habilidades)
  return tipo === 'revisao' ? out : out.sort((a, b) => a.item.dificuldade - b.item.dificuldade);
}

function criarProva(db, est, { tipo, componenteId, serieId, alvo = null, habs, total }, agora) {
  const aberta = db.prepare('SELECT * FROM provas WHERE estudante_id = ? AND componente_id = ? AND tipo = ? AND COALESCE(alvo, \'\') = COALESCE(?, \'\') AND concluida_em IS NULL').get(est, componenteId, tipo, alvo);
  if (aberta) return aberta.id;
  const questoes = montarQuestoes(db, est, habs, tipo, total);
  if (!questoes.length) throw new ErroPublico('ainda não há questões disponíveis para este conteúdo', 409);
  const id = randomUUID();
  transacao(db, () => {
    // um teste por matéria de cada vez: o anterior, largado pela metade, é descartado (as respostas já dadas ficam no histórico)
    db.prepare('DELETE FROM provas WHERE estudante_id = ? AND componente_id = ? AND concluida_em IS NULL').run(est, componenteId);
    db.prepare('INSERT INTO provas (id, estudante_id, tipo, componente_id, serie_id, alvo, criada_em) VALUES (?,?,?,?,?,?,?)').run(id, est, tipo, componenteId, serieId, alvo, agora);
    questoes.forEach((q, i) => db.prepare('INSERT INTO prova_questoes (prova_id, ordem, habilidade_id) VALUES (?,?,?)').run(id, i, q.habilidade_id));
  });
  // o item de cada questão é fixado já na criação, para o teste não mudar no meio do caminho
  questoes.forEach((q, i) => {
    const t = emitirTentativa(db, est, q.habilidade_id, q.item, tipo === 'revisao' ? 'revisao' : 'diagnostico', { agora });
    db.prepare('UPDATE prova_questoes SET tentativa_id = ? WHERE prova_id = ? AND ordem = ?').run(t, id, i);
  });
  return id;
}

export function iniciarEntrada(db, est, componenteId, { agora = agoraPadrao() } = {}) {
  const sid = serieDaEntrada(db, est, componenteId);
  if (!sid) throw new ErroPublico('o teste de entrada desta matéria já foi concluído', 409);
  const habs = mapaDoComponente(db, componenteId).filter((h) => h.serie_id === sid);
  // amostra espalhada pela série, uma questão por habilidade
  const passo = Math.max(1, habs.length / QUESTOES_ENTRADA);
  const amostra = habs.length <= QUESTOES_ENTRADA ? habs : Array.from({ length: QUESTOES_ENTRADA }, (_, i) => habs[Math.floor(i * passo)]);
  return criarProva(db, est, { tipo: 'entrada', componenteId, serieId: sid, habs: amostra, total: Math.min(QUESTOES_ENTRADA, Math.max(5, amostra.length)) }, agora);
}

export function iniciarLicao(db, est, codigo, { agora = agoraPadrao() } = {}) {
  const h = habilidadePorCodigo(db, codigo);
  if (!h) throw new ErroPublico('habilidade não encontrada', 404);
  return criarProva(db, est, { tipo: 'licao', componenteId: h.componente_id, serieId: serieDaHabilidade(db, h.id), alvo: h.codigo_oficial, habs: [h], total: QUESTOES_LICAO }, agora);
}

export function iniciarBloco(db, est, componenteId, serieId, blocoId, { agora = agoraPadrao() } = {}) {
  const b = blocosDe(db, componenteId, serieId).find((x) => x.id === blocoId);
  if (!b) throw new ErroPublico('unidade não encontrada', 404);
  const total = Math.min(QUESTOES_PROVA, Math.max(QUESTOES_LICAO, b.habs.length * 2));
  return criarProva(db, est, { tipo: 'bloco', componenteId, serieId, alvo: b.id, habs: b.habs, total }, agora);
}

export const questoesDe = (db, provaId) => db.prepare('SELECT * FROM prova_questoes WHERE prova_id = ? ORDER BY ordem').all(provaId);

/** Próxima questão sem resposta, com o item. Questão retirada pela revisão humana sai do teste. */
export function questaoAtual(db, est, prova) {
  const qs = questoesDe(db, prova.id);
  for (const q of qs) {
    if (q.correta !== null) continue;
    const t = tentativaDoEstudante(db, est, q.tentativa_id);
    if (!t || t.respondida_em || !podeServir(db, t.item_id, t.item_versao)) { db.prepare('DELETE FROM prova_questoes WHERE prova_id = ? AND ordem = ?').run(prova.id, q.ordem); continue; }
    return { questao: q, tentativa: t, item: buscarItem(db, t.item_id, t.item_versao), numero: qs.filter((x) => x.correta !== null).length + 1, total: qs.length };
  }
  return null;
}

export function responderProva(db, est, provaId, { tentativaId, resposta, agora = agoraPadrao() }) {
  const p = provaDoEstudante(db, est, provaId);
  if (!p) throw new ErroPublico('teste não encontrado', 404);
  if (p.concluida_em) return { prova: p, concluida: true };
  const q = db.prepare('SELECT * FROM prova_questoes WHERE prova_id = ? AND tentativa_id = ?').get(p.id, String(tentativaId ?? ''));
  if (!q) throw new ErroPublico('questão inválida');
  const out = registrarResposta(db, { estudanteId: est, tentativaId: q.tentativa_id, resposta, agora });
  db.prepare('UPDATE prova_questoes SET correta = ? WHERE prova_id = ? AND ordem = ?').run(out.correta ? 1 : 0, p.id, q.ordem);
  const falta = db.prepare('SELECT COUNT(*) c FROM prova_questoes WHERE prova_id = ? AND correta IS NULL').get(p.id).c;
  const ultimas = questoesDe(db, p.id).filter((x) => x.correta !== null).slice(-ERROS_SEGUIDOS);
  const travou = p.tipo === 'entrada' && ultimas.length === ERROS_SEGUIDOS && ultimas.every((x) => x.correta === 0);
  if (falta && !travou) return { prova: p, concluida: false, ...out };
  if (falta) db.prepare('DELETE FROM prova_questoes WHERE prova_id = ? AND correta IS NULL').run(p.id);
  concluirProva(db, est, p, agora);
  return { ...out, prova: provaDoEstudante(db, est, p.id), concluida: true };
}

function liberar(db, est, habId, nota, agora) {
  db.prepare(
    `INSERT INTO liberacoes_hab (estudante_id, habilidade_id, nota, liberada_em, proxima_revisao, etapa) VALUES (?,?,?,?,?,0)
     ON CONFLICT(estudante_id, habilidade_id) DO UPDATE SET nota = excluded.nota, liberada_em = excluded.liberada_em, proxima_revisao = excluded.proxima_revisao, etapa = 0`
  ).run(est, habId, nota, agora, somaDias(agora, INTERVALOS_REVISAO[0]));
  db.prepare('DELETE FROM reforcos WHERE estudante_id = ? AND habilidade_id = ?').run(est, habId);
}

function reforcar(db, est, habId, motivo, agora, prioridade = 1) {
  db.prepare('DELETE FROM liberacoes_hab WHERE estudante_id = ? AND habilidade_id = ?').run(est, habId);
  db.prepare(
    `INSERT INTO reforcos (estudante_id, habilidade_id, prioridade, motivo, criado_em) VALUES (?,?,?,?,?)
     ON CONFLICT(estudante_id, habilidade_id) DO UPDATE SET prioridade = MAX(prioridade, excluded.prioridade), motivo = excluded.motivo`
  ).run(est, habId, prioridade, motivo, agora);
}

function concluirProva(db, est, p, agora) {
  const qs = questoesDe(db, p.id);
  const nota = qs.length ? qs.filter((q) => q.correta === 1).length / qs.length : 0;
  const passou = nota >= NOTA_MINIMA;
  const porHab = new Map();
  for (const q of qs) { const x = porHab.get(q.habilidade_id) || { certas: 0, total: 0 }; x.total++; x.certas += q.correta === 1 ? 1 : 0; porHab.set(q.habilidade_id, x); }
  db.prepare('UPDATE provas SET nota = ?, concluida_em = ? WHERE id = ?').run(nota, agora, p.id);
  const rotulo = serie(db, p.serie_id).rotulo;

  if (p.tipo === 'entrada') {
    for (const [hab, x] of porHab) if (x.certas < x.total) reforcar(db, est, hab, `errou no teste de entrada do ${rotulo}`, agora);
    const feitos = db.prepare("SELECT COUNT(*) AS n FROM provas WHERE estudante_id = ? AND componente_id = ? AND tipo = 'entrada' AND concluida_em IS NOT NULL").get(est, p.componente_id).n;
    const desceMais = !passou && feitos < MAX_TESTES_DE_ENTRADA && serieDaEntrada(db, est, p.componente_id);
    if (desceMais) return;
    // passou nesta série: a trilha começa na seguinte. Não passou e não há anterior: começa nesta mesma.
    const m = matriculaDe(db, est);
    const acima = seriesTodas(db).find((s) => s.ordem === serie(db, p.serie_id).ordem + 1);
    // travou também no segundo teste: começa uma série abaixo, sem testar de novo
    const abaixo = !passou && serieDaEntrada(db, est, p.componente_id);
    const inicio = passou && acima && acima.ordem <= m.ordem ? acima.id : abaixo || p.serie_id;
    db.prepare('INSERT OR REPLACE INTO entradas (estudante_id, componente_id, serie_inicio, concluida_em) VALUES (?,?,?,?)').run(est, p.componente_id, inicio, agora);
    return;
  }
  if (p.tipo === 'licao') {
    const [hab] = porHab.keys();
    if (passou) return liberar(db, est, hab, nota, agora);
    reforcar(db, est, hab, `nota ${Math.round(nota * 100)}% no teste da lição`, agora);
    const falhas = db.prepare("SELECT COUNT(*) c FROM provas WHERE estudante_id = ? AND tipo = 'licao' AND alvo = ? AND nota < ?").get(est, p.alvo, NOTA_MINIMA).c;
    // erros repetidos (ou uma nota muito baixa): recua para o pré-requisito, de qualquer série, e depois volta
    if (falhas >= 2 || nota < 0.4) {
      const liberadas = liberacoesDe(db, est);
      for (const req of requisitosDiretos(db, hab)) {
        if (!liberadas.has(req) && itensDaHabilidade(db, req).length) reforcar(db, est, req, `base necessária para ${p.alvo}`, agora, 2);
      }
    }
    return;
  }
  if (p.tipo === 'bloco') {
    const b = blocosDe(db, p.componente_id, p.serie_id).find((x) => x.id === p.alvo);
    for (const h of b?.habs || []) {
      const x = porHab.get(h.id);
      const certaEmTudo = x && x.certas === x.total;
      if (passou) {
        liberar(db, est, h.id, nota, agora);
        // liberou a unidade, mas errou algo desta habilidade: ela volta já no dia seguinte
        if (x && !certaEmTudo) db.prepare('UPDATE liberacoes_hab SET proxima_revisao = ? WHERE estudante_id = ? AND habilidade_id = ?').run(somaDias(agora, 1), est, h.id);
      } else if (certaEmTudo) liberar(db, est, h.id, 1, agora);
      else if (x) reforcar(db, est, h.id, `errou na prova da unidade do ${rotulo}`, agora);
    }
    return;
  }
  for (const [hab, x] of porHab) {
    const l = db.prepare('SELECT etapa FROM liberacoes_hab WHERE estudante_id = ? AND habilidade_id = ?').get(est, hab);
    if (!l) continue;
    if (x.certas / x.total < NOTA_MINIMA) { reforcar(db, est, hab, 'esqueceu na revisão', agora); continue; }
    const etapa = l.etapa + 1;
    db.prepare('UPDATE liberacoes_hab SET etapa = ?, proxima_revisao = ? WHERE estudante_id = ? AND habilidade_id = ?')
      .run(etapa, etapa < INTERVALOS_REVISAO.length ? somaDias(agora, INTERVALOS_REVISAO[etapa]) : null, est, hab);
  }
}

/** O que o botão "Continuar" faz agora nesta matéria. Não grava nada. */
export function proximoPasso(db, est, componenteId, { agora = agoraPadrao() } = {}) {
  const aberta = provaAberta(db, est, componenteId);
  if (aberta) return { tipo: 'prova_aberta', prova_id: aberta.id, texto: `Terminar: ${ROTULO_PROVA[aberta.tipo]}` };
  const mapa = mapaDoComponente(db, componenteId);
  const porId = new Map(mapa.map((h) => [h.id, h]));
  const liberadas = liberacoesDe(db, est);
  const vencidas = mapa.filter((h) => liberadas.get(h.id)?.proxima_revisao <= agora && liberadas.get(h.id)?.proxima_revisao);
  if (vencidas.length) return { tipo: 'revisao', habs: vencidas.slice(0, 5), texto: `Revisar o que você já liberou (${Math.min(5, vencidas.length)} questões)` };
  const sid = serieDaEntrada(db, est, componenteId);
  if (sid) return { tipo: 'entrada', serie_id: sid, texto: `Fazer o teste de entrada (conteúdo do ${serie(db, sid).rotulo})` };
  const ordem = Object.fromEntries(seriesTodas(db).map((s) => [s.id, s.ordem]));
  const fraca = reforcosDe(db, est, componenteId)
    .filter((r) => porId.has(r.habilidade_id))
    .sort((a, b) => b.prioridade - a.prioridade || ordem[porId.get(a.habilidade_id).serie_id] - ordem[porId.get(b.habilidade_id).serie_id] || a.codigo_oficial.localeCompare(b.codigo_oficial))[0];
  if (fraca) return { tipo: 'licao', codigo: fraca.codigo_oficial, serie_id: porId.get(fraca.habilidade_id).serie_id, texto: `Reforçar ${fraca.codigo_oficial}`, motivo: fraca.motivo };
  const m = matriculaDe(db, est);
  const inicio = ordem[entradaDe(db, est, componenteId)?.serie_inicio] ?? m?.ordem ?? 1;
  const nova = mapa.find((h) => ordem[h.serie_id] >= inicio && ordem[h.serie_id] <= (m?.ordem ?? 99) && !liberadas.has(h.id));
  if (nova) return { tipo: 'licao', codigo: nova.codigo_oficial, serie_id: nova.serie_id, texto: `Aprender ${nova.codigo_oficial}`, motivo: 'próxima lição da trilha' };
  return { tipo: 'em_dia', texto: 'Matéria em dia' };
}

export function iniciarRevisao(db, est, componenteId, { agora = agoraPadrao() } = {}) {
  const p = proximoPasso(db, est, componenteId, { agora });
  if (p.tipo === 'prova_aberta') return p.prova_id;
  if (p.tipo !== 'revisao') throw new ErroPublico('não há revisão pendente', 409);
  return criarProva(db, est, { tipo: 'revisao', componenteId, serieId: p.habs[0].serie_id, habs: p.habs, total: p.habs.length }, agora);
}

/** Tudo o que pais e professores acompanham. */
export function jornada(db, est) {
  const liberadas = liberacoesDe(db, est);
  const fracos = reforcosDe(db, est);
  const provas = db.prepare(
    `SELECT p.tipo, p.componente_id, c.nome AS componente, s.rotulo AS serie, p.alvo, p.nota, p.concluida_em
       FROM provas p JOIN componentes c ON c.id = p.componente_id JOIN series s ON s.id = p.serie_id
      WHERE p.estudante_id = ? AND p.concluida_em IS NOT NULL ORDER BY p.concluida_em DESC`
  ).all(est).map((p) => ({ ...p, teste: ROTULO_PROVA[p.tipo], aprovado: p.nota >= NOTA_MINIMA }));
  const comps = new Set([...provas.map((p) => p.componente_id), ...fracos.map((f) => f.componente_id)]);
  const m = matriculaDe(db, est);
  const erros = db.prepare(
    `SELECT t.item_id, t.item_versao, t.respondida_em, h.codigo_oficial, c.nome AS componente
       FROM prova_questoes q JOIN provas p ON p.id = q.prova_id JOIN tentativas t ON t.id = q.tentativa_id
       JOIN habilidades h ON h.id = q.habilidade_id JOIN componentes c ON c.id = p.componente_id
      WHERE p.estudante_id = ? AND q.correta = 0 ORDER BY t.respondida_em DESC LIMIT 20`
  ).all(est).map((x) => ({ quando: x.respondida_em, componente: x.componente, habilidade: x.codigo_oficial, pergunta: buscarItem(db, x.item_id, x.item_versao)?.enunciado || '' }));
  const materias = [...comps].map((id) => {
    const porSerie = new Map();
    for (const h of mapaDoComponente(db, id)) {
      const x = porSerie.get(h.serie_id) || { serie: serie(db, h.serie_id).rotulo, liberadas: 0, total: 0 };
      x.total++; if (liberadas.has(h.id)) x.liberadas++;
      porSerie.set(h.serie_id, x);
    }
    const e = entradaDe(db, est, id);
    const anosAbaixo = e && m ? Math.max(0, m.ordem - serie(db, e.serie_inicio).ordem) : 0;
    return { componente_id: id, componente: nomeComponente(db, id), comeca_em: e ? serie(db, e.serie_inicio).rotulo : null, anos_abaixo: anosAbaixo, series: [...porSerie.values()].filter((x) => x.liberadas || e) };
  }).sort((a, b) => a.componente.localeCompare(b.componente, 'pt-BR'));
  return {
    nota_minima: NOTA_MINIMA, matriculado: m?.rotulo || null, materias, erros,
    fracos: fracos.map((f) => ({ habilidade: f.codigo_oficial, componente: nomeComponente(db, f.componente_id), texto: f.texto_oficial, motivo: f.motivo })),
    testes: provas,
  };
}
