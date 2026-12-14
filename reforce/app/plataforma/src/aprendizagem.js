import { randomUUID } from 'node:crypto';
import { estadoDaHabilidade } from './dominio.js';
import { corrigir, itemParaEstudante } from './avaliacao.js';
import { buscarItem, itensDaHabilidade } from './conteudo.js';
import { transacao } from './db.js';
import { ErroPublico } from './erros.js';
import { sqlLiberada, podeServir } from './liberacao.js';

const agoraPadrao = () => new Date().toISOString();
const MAX_TENTATIVAS_POR_DIA = 600;
const VALIDADE_TENTATIVA_ABERTA_H = 6;
const CONTEXTOS = ['diagnostico', 'pratica', 'reavaliacao', 'revisao'];
export const RETIRADA = 'esta questão foi retirada para revisão; volte ao seu espaço e escolha outra atividade';

/** Habilidades que têm itens liberados ao estudante. */
export const habilidadesComConteudo = (db) =>
  db.prepare(
    `SELECT DISTINCT h.id, h.codigo_oficial, h.componente_id, h.texto_oficial
       FROM habilidades h JOIN atividades a ON a.habilidade_id = h.id AND a.tipo = 'item' AND a.ativa = 1
      WHERE ${sqlLiberada(db)}
      ORDER BY h.codigo_oficial`
  ).all();

/** Para o painel: as liberadas e também as que o estudante já respondeu (o histórico não some se uma habilidade for retirada). */
export function habilidadesDoPainel(db, estudanteId) {
  const mapa = new Map(habilidadesComConteudo(db).map((h) => [h.id, h]));
  const comHistorico = db.prepare(
    `SELECT DISTINCT h.id, h.codigo_oficial, h.componente_id, h.texto_oficial
       FROM eventos e JOIN habilidades h ON h.id = e.habilidade_id
      WHERE e.estudante_id = ? AND e.tipo IN ('tentativa','reavaliacao')`
  ).all(estudanteId);
  for (const h of comHistorico) mapa.set(h.id, h);
  return [...mapa.values()].sort((a, b) => a.codigo_oficial.localeCompare(b.codigo_oficial));
}

export const habilidadePorCodigo = (db, codigo) =>
  db.prepare('SELECT id, codigo_oficial, componente_id, texto_oficial FROM habilidades WHERE codigo_oficial = ?').get(codigo);

/** Série do conteúdo de uma habilidade (a de introdução, ou a única). */
export const serieDaHabilidade = (db, habilidadeId) =>
  db.prepare('SELECT serie_id FROM habilidade_serie WHERE habilidade_id = ? ORDER BY introducao DESC, serie_id LIMIT 1').get(habilidadeId)?.serie_id;

export function eventosDaHabilidade(db, estudanteId, habilidadeId) {
  return db
    .prepare(
      `SELECT id, tipo, resultado, pistas_usadas, transferencia, ocorrido_em, atividade_id, atividade_versao, serie_conteudo_id,
              json_extract(payload_json, '$.contexto') AS contexto, json_extract(payload_json, '$.erro') AS erro,
              json_extract(payload_json, '$.descricao_completa') AS descricao_completa
         FROM eventos
        WHERE estudante_id = ? AND habilidade_id = ? AND tipo IN ('tentativa','reavaliacao')
        ORDER BY ocorrido_em, id`
    )
    .all(estudanteId, habilidadeId);
}

export function estadoAtual(db, estudanteId, habilidadeId, { agora = agoraPadrao(), config } = {}) {
  const temTransferencia = !!db.prepare("SELECT 1 FROM atividades WHERE habilidade_id = ? AND tipo = 'item' AND ativa = 1 AND transferencia = 1 LIMIT 1").get(habilidadeId);
  return estadoDaHabilidade(eventosDaHabilidade(db, estudanteId, habilidadeId), { agora, config, temTransferencia });
}

/** Pistas pedidas para uma tentativa (eventos próprios, para não depender do cliente). */
export function pistasDaTentativa(db, tentativaId) {
  return db
    .prepare("SELECT COUNT(*) AS n FROM eventos WHERE tipo = 'pista' AND json_extract(payload_json, '$.tentativa_id') = ?")
    .get(tentativaId).n;
}

/** Tentativa emitida pelo servidor para ESTE estudante. Devolve null se não existir ou for de outra conta. */
export const tentativaDoEstudante = (db, estudanteId, tentativaId) =>
  typeof tentativaId === 'string' && tentativaId.length <= 64
    ? db.prepare('SELECT * FROM tentativas WHERE id = ? AND estudante_id = ?').get(tentativaId, estudanteId) || null
    : null;

/**
 * Entrega o próximo item e EMITE a tentativa. Regras:
 *  - existindo tentativa aberta (não respondida) para o mesmo estudante, habilidade e contexto, devolve ESSA, então
 *    pedir pistas numa tentativa e responder em outra não é possível;
 *  - diagnostico: itens de sondagem, do mais fácil ao mais difícil;
 *  - pratica: prática e depois transferência;
 *  - revisao/reavaliacao: itens NOVOS, começando pelas famílias em que ele errou.
 * Devolve {esgotado:true} quando o banco acaba.
 */
export function proximoItem(db, estudanteId, habilidadeId, contexto = 'pratica', { agora = agoraPadrao() } = {}) {
  if (!CONTEXTOS.includes(contexto)) throw new ErroPublico('contexto inválido');
  const corte = new Date(new Date(agora).getTime() - VALIDADE_TENTATIVA_ABERTA_H * 3600000).toISOString();
  const aberta = db
    .prepare('SELECT * FROM tentativas WHERE estudante_id = ? AND habilidade_id = ? AND contexto = ? AND respondida_em IS NULL AND emitida_em >= ? ORDER BY emitida_em DESC LIMIT 1')
    .get(estudanteId, habilidadeId, contexto, corte);
  if (aberta && podeServir(db, aberta.item_id, aberta.item_versao)) return { esgotado: false, item: buscarItem(db, aberta.item_id, aberta.item_versao), tentativa_id: aberta.id, item_repetido: !!aberta.item_repetido };

  const dia = new Date(new Date(agora).getTime() - 86400000).toISOString();
  if (db.prepare('SELECT COUNT(*) c FROM tentativas WHERE estudante_id = ? AND emitida_em >= ?').get(estudanteId, dia).c >= MAX_TENTATIVAS_POR_DIA) {
    throw new ErroPublico('limite diário de atividades atingido; volte amanhã', 429);
  }

  const itens = itensDaHabilidade(db, habilidadeId);
  if (!itens.length) return { esgotado: true, indisponivel: true };
  const respondidos = db
    .prepare("SELECT atividade_id, resultado, json_extract(payload_json,'$.contexto') AS ctx FROM eventos WHERE estudante_id = ? AND habilidade_id = ? AND tipo IN ('tentativa','reavaliacao')")
    .all(estudanteId, habilidadeId);
  const vistosNoContexto = new Set(respondidos.filter((r) => r.ctx === contexto).map((r) => r.atividade_id));
  const vistosQualquer = new Set(respondidos.map((r) => r.atividade_id));
  const famErradas = new Set(
    respondidos.filter((r) => r.resultado === 'incorreta').map((r) => itens.find((i) => i.id === r.atividade_id)?.familia).filter(Boolean)
  );

  let candidatos;
  if (contexto === 'diagnostico') candidatos = itens.filter((i) => i.funcao === 'sondagem' && !vistosNoContexto.has(i.id));
  else if (contexto === 'pratica') {
    candidatos = itens.filter((i) => ['pratica', 'transferencia'].includes(i.funcao) && !vistosNoContexto.has(i.id));
    candidatos.sort((a, b) => (a.transferencia ? 1 : 0) - (b.transferencia ? 1 : 0) || a.dificuldade - b.dificuldade);
  } else {
    candidatos = itens.filter((i) => ['reavaliacao', 'transferencia'].includes(i.funcao) && !vistosQualquer.has(i.id));
    candidatos.sort((a, b) => (famErradas.has(b.familia) ? 1 : 0) - (famErradas.has(a.familia) ? 1 : 0) || (a.transferencia ? 1 : 0) - (b.transferencia ? 1 : 0) || a.dificuldade - b.dificuldade);
  }
  let item = candidatos[0];
  let repetido = false;
  if (!item && contexto === 'revisao') {
    // O banco do piloto é pequeno: na revisão, reutiliza o item visto há mais tempo e avisa. Evidência mais fraca.
    const ultimaVez = new Map();
    for (const r of db.prepare("SELECT atividade_id, MAX(ocorrido_em) AS t FROM eventos WHERE estudante_id = ? AND habilidade_id = ? AND tipo IN ('tentativa','reavaliacao') GROUP BY atividade_id").all(estudanteId, habilidadeId)) ultimaVez.set(r.atividade_id, r.t);
    const pool = itens.filter((i) => ['reavaliacao', 'transferencia', 'pratica'].includes(i.funcao));
    pool.sort((a, b) => ((ultimaVez.get(a.id) || '') < (ultimaVez.get(b.id) || '') ? -1 : 1));
    item = pool[0];
    repetido = !!item;
  }
  if (!item) return { esgotado: true };

  const percurso = db
    .prepare("SELECT id FROM percursos WHERE estudante_id = ? AND habilidade_id = ? AND estado = 'ativo' ORDER BY criado_em DESC LIMIT 1")
    .get(estudanteId, habilidadeId);
  const id = randomUUID();
  db.prepare(
    `INSERT INTO tentativas (id, estudante_id, habilidade_id, item_id, item_versao, contexto, percurso_id, item_repetido, emitida_em)
     VALUES (?,?,?,?,?,?,?,?,?)`
  ).run(id, estudanteId, habilidadeId, item.id, item.versao, contexto, percurso?.id ?? null, repetido ? 1 : 0, agora);
  return { esgotado: false, item, tentativa_id: id, item_repetido: repetido };
}

/** Emite a tentativa de um item escolhido por quem monta um teste (trilha). Mesmo limite diário das atividades. */
export function emitirTentativa(db, estudanteId, habilidadeId, item, contexto, { agora = agoraPadrao() } = {}) {
  const dia = new Date(new Date(agora).getTime() - 86400000).toISOString();
  if (db.prepare('SELECT COUNT(*) c FROM tentativas WHERE estudante_id = ? AND emitida_em >= ?').get(estudanteId, dia).c >= MAX_TENTATIVAS_POR_DIA) {
    throw new ErroPublico('limite diário de atividades atingido; volte amanhã', 429);
  }
  const visto = !!db.prepare('SELECT 1 FROM tentativas WHERE estudante_id = ? AND item_id = ? AND respondida_em IS NOT NULL').get(estudanteId, item.id);
  const id = randomUUID();
  db.prepare('INSERT INTO tentativas (id, estudante_id, habilidade_id, item_id, item_versao, contexto, item_repetido, emitida_em) VALUES (?,?,?,?,?,?,?,?)')
    .run(id, estudanteId, habilidadeId, item.id, item.versao, contexto, visto ? 1 : 0, agora);
  return id;
}

/** Registra a próxima pista da tentativa. O nível é decidido pelo servidor. */
export function registrarPista(db, { estudanteId, tentativaId, agora = agoraPadrao() }) {
  const t = tentativaDoEstudante(db, estudanteId, tentativaId);
  if (!t) throw new ErroPublico('tentativa inválida');
  if (t.respondida_em) throw new ErroPublico('esta tentativa já foi respondida', 409);
  if (!podeServir(db, t.item_id, t.item_versao)) throw new ErroPublico(RETIRADA, 409);
  const item = buscarItem(db, t.item_id, t.item_versao);
  const nivel = pistasDaTentativa(db, t.id) + 1;
  if (nivel > item.pistas.length) throw new ErroPublico('não há mais pistas para este item', 409);
  db.prepare(
    `INSERT INTO eventos (id, estudante_id, habilidade_id, serie_conteudo_id, atividade_id, atividade_versao, tipo, payload_json, ocorrido_em)
     VALUES (?,?,?,?,?,?,'pista',?,?)`
  ).run(randomUUID(), estudanteId, t.habilidade_id, serieDaHabilidade(db, t.habilidade_id), item.id, item.versao, JSON.stringify({ tentativa_id: t.id, nivel }), agora);
  return { nivel, texto: item.pistas[nivel - 1], restantes: item.pistas.length - nivel };
}

/**
 * Registra a resposta, corrige no servidor e devolve feedback explicativo.
 * Item, contexto e percurso vêm da tentativa emitida; o cliente só informa a resposta.
 * Idempotente: reenviar uma tentativa já respondida devolve o resultado guardado, sem duplicar evento.
 */
export function registrarResposta(db, { estudanteId, tentativaId, resposta, agora = agoraPadrao(), config }) {
  const t = tentativaDoEstudante(db, estudanteId, tentativaId);
  if (!t) throw new ErroPublico('tentativa inválida');
  const item = buscarItem(db, t.item_id, t.item_versao);
  const antes = estadoAtual(db, estudanteId, t.habilidade_id, { agora, config });

  if (t.respondida_em) {
    const e = db
      .prepare("SELECT resultado, payload_json FROM eventos WHERE tipo IN ('tentativa','reavaliacao') AND json_extract(payload_json,'$.tentativa_id') = ?")
      .get(t.id);
    return { repetida: true, correta: e?.resultado === 'correta', erro: e ? JSON.parse(e.payload_json).erro || null : null, explicacao: podeServir(db, t.item_id, t.item_versao) ? item.explicacao : null, estado: antes, contexto: t.contexto, item_id: item.id };
  }
  if (!podeServir(db, t.item_id, t.item_versao)) throw new ErroPublico(RETIRADA, 409);
  const r = corrigir(item, resposta);
  const pistas = pistasDaTentativa(db, t.id);
  // Item com figura respondido com a descrição completa ligada: é um recurso de acessibilidade e fica registrado.
  const comDescricao = item.figura && db.prepare('SELECT descricao_completa AS d FROM contas WHERE id = ?').get(estudanteId)?.d === 1 ? 1 : 0;
  const tipo = t.contexto === 'pratica' || t.contexto === 'diagnostico' ? 'tentativa' : 'reavaliacao';
  transacao(db, () => {
    db.prepare(
      `INSERT INTO eventos (id, estudante_id, percurso_id, habilidade_id, serie_conteudo_id, atividade_id, atividade_versao,
                            tipo, resultado, pistas_usadas, transferencia, payload_json, ocorrido_em)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`
    ).run(randomUUID(), estudanteId, t.percurso_id, t.habilidade_id, serieDaHabilidade(db, t.habilidade_id), item.id, item.versao, tipo,
      r.correta ? 'correta' : 'incorreta', pistas, item.transferencia ? 1 : 0,
      JSON.stringify({ tentativa_id: t.id, contexto: t.contexto, erro: r.erro, resposta: r.resposta_normalizada, familia: item.familia, descricao_completa: comDescricao }), agora);
    db.prepare('UPDATE tentativas SET respondida_em = ? WHERE id = ?').run(agora, t.id);
  });
  const depois = estadoAtual(db, estudanteId, t.habilidade_id, { agora, config });
  atualizarRevisaoAgendada(db, estudanteId, t.habilidade_id, depois, agora);
  return {
    repetida: false, correta: r.correta, erro: r.erro, explicacao: item.explicacao,
    pistas_usadas: pistas, estado_anterior: antes.estado, estado: depois, contexto: t.contexto, item_id: item.id,
  };
}

/** Mantém no máximo UMA revisão pendente por estudante e habilidade, derivada do estado. */
export function atualizarRevisaoAgendada(db, estudanteId, habilidadeId, estado, agora = agoraPadrao()) {
  db.prepare('DELETE FROM revisoes_agendadas WHERE estudante_id = ? AND habilidade_id = ? AND realizada_em IS NULL').run(estudanteId, habilidadeId);
  if (!estado.proxima_revisao) return null;
  const idx = estado.evidencias.revisoes_feitas || 0;
  const intervalo = estado.config.revisaoIntervalosDias[Math.min(idx, estado.config.revisaoIntervalosDias.length - 1)];
  const id = randomUUID();
  db.prepare('INSERT INTO revisoes_agendadas (id, estudante_id, habilidade_id, prevista_para, intervalo_dias) VALUES (?,?,?,?,?)')
    .run(id, estudanteId, habilidadeId, estado.proxima_revisao, intervalo);
  return { id, prevista_para: estado.proxima_revisao, intervalo_dias: intervalo };
}

export { itemParaEstudante };
