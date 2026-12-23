import { estadoAtual, habilidadesDoPainel, serieDaHabilidade } from './aprendizagem.js';
import { recomendar, contextoDoEstudante } from './percursos.js';
import { CONFIG_PADRAO, ESTADOS } from './dominio.js';
import { rotuloErro } from './avaliacao.js';
import { jornada } from './trilha.js';
import { professoresDe } from './rotas-trilha.js';
import { problemasDoEstudante } from './problemas.js';

export const estudantesDoResponsavel = (db, responsavelId) =>
  db
    .prepare(
      `SELECT c.id, c.login, c.nome_exibicao AS nome, m.serie_id, s.rotulo AS serie,
              (c.academy_id IS NOT NULL OR c.convite_hash IS NOT NULL) AS por_academia, (c.academy_id IS NOT NULL) AS ligada
         FROM vinculos v JOIN contas c ON c.id = v.estudante_id
         LEFT JOIN matriculas m ON m.estudante_id = c.id LEFT JOIN series s ON s.id = m.serie_id
        WHERE v.responsavel_id = ? ORDER BY c.nome_exibicao`
    )
    .all(responsavelId);

/** Permissão por vínculo explícito. Toda rota do responsável passa por aqui, no servidor. */
export const podeVer = (db, responsavelId, estudanteId) =>
  !!db.prepare('SELECT 1 FROM vinculos WHERE responsavel_id = ? AND estudante_id = ?').get(responsavelId, estudanteId);

export const COMO_CALCULAMOS = (cfg = CONFIG_PADRAO) => [
  'O estado de cada habilidade é calculado só com as respostas registradas no curso. É uma estimativa do curso, não um laudo, e não substitui a avaliação da escola.',
  `Só contam como evidência as tentativas feitas sem pista (${cfg.minIndependentes} no mínimo). Tentativas com pista contam como prática.`,
  `Domínio demonstrado: pelo menos ${Math.round(cfg.acertoMinimo * 100)}% de acerto nas últimas ${cfg.janela} tentativas sem pista, em pelo menos ${cfg.minDias} dias diferentes${cfg.exigeTransferencia ? ' e com acerto em uma situação nova (transferência)' : ''}.`,
  `Retenção: depois do domínio, o curso agenda revisões em ${cfg.revisaoIntervalosDias.join(', ')} dias. Revisão vencida ou desempenho que cai muda o estado para "Revisão recomendada".`,
  'Estados: Evidência insuficiente, Em desenvolvimento, Domínio demonstrado e Revisão recomendada. Cada um mostra quantas evidências existem e há quanto tempo foram feitas.',
  'Estes limiares são premissas iniciais do curso e podem mudar; o histórico é guardado e as estimativas são recalculadas.',
];

/** Painel completo de um estudante, organizado por componente, série e habilidade. */
export function painel(db, estudanteId, { agora = new Date().toISOString(), config } = {}) {
  const ctx = contextoDoEstudante(db, estudanteId);
  const habs = habilidadesDoPainel(db, estudanteId);
  const porComponente = new Map();
  const errosFrequentes = new Map();
  let total = 0;

  for (const h of habs) {
    const e = estadoAtual(db, estudanteId, h.id, { agora, config });
    const serie = serieDaHabilidade(db, h.id);
    const hist = db
      .prepare(
        `SELECT ocorrido_em, tipo, resultado, pistas_usadas, transferencia, atividade_id,
                json_extract(payload_json,'$.contexto') AS contexto, json_extract(payload_json,'$.erro') AS erro,
                json_extract(payload_json,'$.descricao_completa') AS descricao_completa
           FROM eventos WHERE estudante_id = ? AND habilidade_id = ? AND tipo IN ('tentativa','reavaliacao') ORDER BY ocorrido_em DESC LIMIT 30`
      )
      .all(estudanteId, h.id);
    for (const t of hist) if (t.erro && t.resultado === 'incorreta') errosFrequentes.set(`${h.codigo_oficial}|${t.erro}`, (errosFrequentes.get(`${h.codigo_oficial}|${t.erro}`) || 0) + 1);
    const rev = db.prepare('SELECT prevista_para, intervalo_dias FROM revisoes_agendadas WHERE estudante_id = ? AND habilidade_id = ? AND realizada_em IS NULL').get(estudanteId, h.id);
    const linha = { habilidade: h.codigo_oficial, texto: h.texto_oficial, serie_conteudo: serie, estado: e.estado, rotulo: e.rotulo, motivo: e.motivo, evidencias: e.evidencias, dominio_em: e.dominio_em, proxima_revisao: rev?.prevista_para || null, historico: hist };
    if (!porComponente.has(h.componente_id)) porComponente.set(h.componente_id, { componente_id: h.componente_id, series: new Map() });
    const comp = porComponente.get(h.componente_id);
    if (!comp.series.has(serie)) comp.series.set(serie, []);
    comp.series.get(serie).push(linha);
    total++;
  }
  const nomes = Object.fromEntries(db.prepare('SELECT id, nome FROM componentes').all().map((c) => [c.id, c.nome]));
  const rotulos = Object.fromEntries(db.prepare('SELECT id, rotulo FROM series').all().map((s) => [s.id, s.rotulo]));
  const componentes = [...porComponente.values()].map((c) => ({
    componente_id: c.componente_id, componente: nomes[c.componente_id],
    series: [...c.series.entries()].sort().map(([id, habilidades]) => ({ serie_id: id, serie: rotulos[id], habilidades })),
  }));
  const todas = componentes.flatMap((c) => c.series.flatMap((s) => s.habilidades));
  const contagem = Object.fromEntries(Object.keys(ESTADOS).map((k) => [k, todas.filter((x) => x.estado === k).length]));
  const rec = recomendar(db, estudanteId, { agora, config });
  return {
    estudante_id: estudanteId, gerado_em: agora, contexto: ctx, total_habilidades_com_conteudo: total, resumo: contagem,
    componentes,
    lacunas: todas.filter((x) => ['em_desenvolvimento', 'revisao_recomendada'].includes(x.estado)).map((x) => ({ habilidade: x.habilidade, estado: x.rotulo, motivo: x.motivo })),
    retencao: todas.filter((x) => x.proxima_revisao).map((x) => ({ habilidade: x.habilidade, proxima_revisao: x.proxima_revisao, estado: x.rotulo })),
    proximos_passos: rec.recomendacoes.map((r) => ({ tipo: r.tipo, habilidade: r.habilidade, serie_conteudo: r.serie_conteudo, acao: r.acao, motivo: r.motivo })),
    erros_frequentes: [...errosFrequentes.entries()].map(([k, n]) => { const [hab, erro] = k.split('|'); return { habilidade: hab, erro: rotuloErro(erro), vezes: n }; }).sort((a, b) => b.vezes - a.vezes).slice(0, 10),
    como_calculamos: COMO_CALCULAMOS(config ? { ...CONFIG_PADRAO, ...config } : CONFIG_PADRAO),
    aviso_conteudo: 'O piloto cobre poucas habilidades. As demais ainda não têm aulas, práticas nem avaliações e não aparecem aqui.',
  };
}

/** Exportação dos dados do estudante, em JSON. Sem segredos, sem dados de outras contas. */
export function exportar(db, estudanteId, opcoes = {}) {
  const conta = db.prepare('SELECT id, papel, nome_exibicao, criada_em, descricao_completa FROM contas WHERE id = ?').get(estudanteId);
  const ctx = contextoDoEstudante(db, estudanteId);
  const eventos = db
    .prepare(
      `SELECT e.id, e.tipo, h.codigo_oficial AS habilidade, e.serie_conteudo_id, e.atividade_id, e.atividade_versao, e.resultado,
              e.pistas_usadas, e.transferencia, e.payload_json, e.ocorrido_em
         FROM eventos e JOIN habilidades h ON h.id = e.habilidade_id WHERE e.estudante_id = ? ORDER BY e.ocorrido_em, e.id`
    )
    .all(estudanteId)
    .map((e) => ({ ...e, payload: JSON.parse(e.payload_json), payload_json: undefined }));
  const revisoes = db
    .prepare('SELECT h.codigo_oficial AS habilidade, r.prevista_para, r.intervalo_dias, r.realizada_em FROM revisoes_agendadas r JOIN habilidades h ON h.id = r.habilidade_id WHERE r.estudante_id = ?')
    .all(estudanteId);
  const professores = professoresDe(db, estudanteId).map((p) => p.nome);
  return { jornada: jornada(db, estudanteId), professores_com_acesso: professores, formato: 'curso-reforco-exportacao-v1', gerado_em: opcoes.agora || new Date().toISOString(), conta, matricula: ctx.matricula, percursos: ctx.percursos, eventos, revisoes_agendadas: revisoes, problemas_criados: problemasDoEstudante(db, estudanteId, 10_000), consentimento_ia: db.prepare('SELECT versao_texto, aceito_em FROM consentimentos_ia WHERE estudante_id = ?').get(estudanteId) || null, estados: painel(db, estudanteId, opcoes).componentes };
}
