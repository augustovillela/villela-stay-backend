'use strict';

function normalizarMedida(quantidade, unidade) {
  const q = typeof quantidade === 'string' ? quantidade.trim() : '';
  const u = String(unidade || '').trim().toUpperCase();
  const mapa = { UN: 'UN', UND: 'UN', UNID: 'UN', PC: 'UN', 'PÇ': 'UN', CX: 'UN', PCT: 'UN', BD: 'UN', X: 'UN',
    KG: 'KG', G: 'KG', L: 'L', LT: 'L', ML: 'L' };
  if (!/^\d{1,7}(?:[,.]\d{1,3})?$/.test(q) || !Object.hasOwn(mapa, u)) return null;
  const [inteiro, fracao = ''] = q.split(/[,.]/);
  const mil = Number(inteiro) * 1000 + Number(fracao.padEnd(3, '0'));
  const quantidadeMil = u === 'G' || u === 'ML' ? mil / 1000 : mil;
  if (!Number.isSafeInteger(quantidadeMil) || quantidadeMil <= 0) return null;
  return { quantidade_mil: quantidadeMil, unidade: mapa[u] };
}


module.exports = { normalizarMedida };
