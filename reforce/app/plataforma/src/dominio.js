/**
 * Motor de domínio por habilidade. Funções PURAS sobre uma lista de eventos: o estado nunca é gravado,
 * sempre reconstruído, então mudar um limiar reavalia todo o histórico.
 *
 * ATENÇÃO — os limiares abaixo são PREMISSAS INICIAIS, não achados de pesquisa (ver docs/pesquisa/INDICE.md).
 * Todos são configuráveis por chamada. O resultado é uma estimativa do curso, não um laudo.
 */

export const CONFIG_PADRAO = Object.freeze({
  minIndependentes: 4,        // tentativas sem pista necessárias antes de qualquer conclusão
  janela: 6,                  // quantas tentativas independentes mais recentes entram na conta
  acertoMinimo: 0.8,          // proporção de acertos na janela para "domínio demonstrado"
  minDias: 2,                 // tentativas independentes em pelo menos N dias diferentes
  exigeTransferencia: true,   // exige acerto independente em item de formato/contexto novo (se houver)
  minTransferenciaCertas: 1,
  revisaoIntervalosDias: [7, 21, 60],
  revisaoMinimaTentativas: 2, // tentativas de revisão para valer como "revisão feita"
  revisaoAcertoMinimo: 0.5,
  evidenciaAntigaDias: 90,
});

export const ESTADOS = Object.freeze({
  evidencia_insuficiente: 'Evidência insuficiente',
  em_desenvolvimento: 'Em desenvolvimento',
  dominio_demonstrado: 'Domínio demonstrado',
  revisao_recomendada: 'Revisão recomendada',
});

const DIA = 86400000;
const dia = (iso) => iso.slice(0, 10);
const soma = (iso, dias) => new Date(new Date(iso).getTime() + dias * DIA).toISOString();

const ehRevisao = (e) => (e.contexto || '') === 'revisao';
const ehIndependente = (e) => (e.pistas_usadas || 0) === 0;
const certo = (e) => e.resultado === 'correta';

/** Critérios de domínio sobre as tentativas independentes (não-revisão) até um instante. */
function criterios(eventos, cfg, temTransferencia) {
  const ind = eventos.filter((e) => !ehRevisao(e) && ehIndependente(e));
  const jan = ind.slice(-cfg.janela);
  const acerto = jan.length ? jan.filter(certo).length / jan.length : 0;
  const dias = new Set(jan.map((e) => dia(e.ocorrido_em))).size;
  const transf = ind.filter((e) => e.transferencia && certo(e)).length;
  const falhas = [];
  if (ind.length < cfg.minIndependentes) falhas.push(`faltam tentativas sem pista (${ind.length} de ${cfg.minIndependentes})`);
  else {
    if (acerto < cfg.acertoMinimo) falhas.push(`acerto de ${Math.round(acerto * 100)}% nas últimas ${jan.length} (mínimo ${Math.round(cfg.acertoMinimo * 100)}%)`);
    if (dias < cfg.minDias) falhas.push(`evidência em ${dias} dia(s) (mínimo ${cfg.minDias})`);
    if (cfg.exigeTransferencia && temTransferencia && transf < cfg.minTransferenciaCertas) falhas.push('falta acerto em situação nova (transferência)');
  }
  return { ind, jan, acerto, dias, transf, falhas, suficiente: ind.length >= cfg.minIndependentes, ok: falhas.length === 0 };
}

/**
 * Calcula o estado de UMA habilidade de UM estudante.
 * @param {Array<{ocorrido_em:string,resultado:string,pistas_usadas:number,transferencia:number|boolean,contexto?:string}>} eventos
 * @param {{agora?:string, config?:object, temTransferencia?:boolean}} opcoes
 */
export function estadoDaHabilidade(eventos, { agora = new Date().toISOString(), config = {}, temTransferencia = true } = {}) {
  const cfg = { ...CONFIG_PADRAO, ...config };
  const evs = [...eventos].sort((a, b) => (a.ocorrido_em < b.ocorrido_em ? -1 : a.ocorrido_em > b.ocorrido_em ? 1 : 0));
  const total = evs.length;
  const comPistas = evs.filter((e) => !ehIndependente(e)).length;
  const ultima = total ? evs[total - 1].ocorrido_em : null;
  const diasDesde = ultima ? Math.floor((new Date(agora) - new Date(ultima)) / DIA) : null;

  // Reprodução cronológica: quando o domínio foi atingido pela primeira vez?
  let dominioEm = null;
  for (let i = 0; i < evs.length; i++) {
    if (criterios(evs.slice(0, i + 1), cfg, temTransferencia).ok) { dominioEm = evs[i].ocorrido_em; break; }
  }

  const c = criterios(evs, cfg, temTransferencia);
  const evidencias = {
    tentativas: total,
    independentes: c.ind.length,
    com_pistas: comPistas,
    com_descricao_completa: evs.filter((e) => e.descricao_completa === 1).length,
    acerto_janela: c.jan.length ? Math.round(c.acerto * 100) / 100 : null,
    dias_distintos: c.dias,
    transferencia_certas: c.transf,
    ultima_evidencia: ultima,
    dias_desde_ultima: diasDesde,
    evidencia_antiga: diasDesde !== null && diasDesde > cfg.evidenciaAntigaDias,
  };

  // Revisões: cada intervalo conta a partir do domínio ou da revisão anterior bem-sucedida.
  const revs = evs.filter((e) => ehRevisao(e) && e.ocorrido_em >= (dominioEm || '9999'));
  let ancora = dominioEm, proximaRevisao = null, revisoesFeitas = 0, ultimaRevisaoFalhou = false;
  if (dominioEm) {
    // Cada revisão é um grupo de `revisaoMinimaTentativas` tentativas. Grupo aprovado avança para o próximo
    // intervalo; grupo reprovado mantém o mesmo intervalo (o estudante pode tentar de novo).
    let k = 0, usadas = 0;
    while (k < cfg.revisaoIntervalosDias.length) {
      const grupo = revs.slice(usadas, usadas + cfg.revisaoMinimaTentativas);
      if (grupo.length < cfg.revisaoMinimaTentativas) {
        proximaRevisao = ultimaRevisaoFalhou ? agora : soma(ancora, cfg.revisaoIntervalosDias[k]);
        break;
      }
      usadas += grupo.length;
      revisoesFeitas++;
      const taxa = grupo.filter(certo).length / grupo.length;
      if (taxa >= cfg.revisaoAcertoMinimo) { ancora = grupo[grupo.length - 1].ocorrido_em; ultimaRevisaoFalhou = false; k++; }
      else ultimaRevisaoFalhou = true;
    }
  }
  evidencias.revisoes_feitas = revisoesFeitas;

  let estado, motivo;
  if (!c.suficiente && !dominioEm) {
    estado = 'evidencia_insuficiente';
    motivo = c.falhas[0] || 'ainda não há tentativas sem pista suficientes';
  } else if (dominioEm && (!c.ok || ultimaRevisaoFalhou || (proximaRevisao && proximaRevisao <= agora))) {
    estado = 'revisao_recomendada';
    motivo = ultimaRevisaoFalhou ? 'a última revisão não atingiu o mínimo de acertos'
      : !c.ok ? `o desempenho recente caiu: ${c.falhas.join('; ')}`
      : 'a revisão agendada já venceu';
  } else if (c.ok) {
    estado = 'dominio_demonstrado';
    motivo = `${Math.round(c.acerto * 100)}% de acerto sem pista em ${c.dias} dia(s)${evidencias.transferencia_certas ? ', incluindo situação nova' : ''}`;
  } else {
    estado = 'em_desenvolvimento';
    motivo = c.falhas.join('; ');
  }
  return {
    estado, rotulo: ESTADOS[estado], motivo, evidencias,
    dominio_em: dominioEm, proxima_revisao: estado === 'dominio_demonstrado' || estado === 'revisao_recomendada' ? proximaRevisao : null,
    config: cfg,
  };
}
