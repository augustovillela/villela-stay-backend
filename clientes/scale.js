// =====================================================================
// Clientes — SCALE: repasses da parceria com a Scale Ltda.
//
// O curso "Claude AI na Prática" é uma parceria com a Scale Ltda, que paga ao
// Augusto a participação dele. Não há API nem extrato: cada repasse é lançado
// à mão (o Augusto avisa o valor recebido) e chega por POST. Este arquivo
// guarda só o repasse.
//
//   • O valor é o que ENTROU para o Augusto (a participação dele), não o
//     faturamento do curso. Valor 0 ou negativo não entra.
//   • NENHUM dado de aluno é guardado: é dinheiro de parceiro, não cliente.
//   • Reenviar é seguro: o mesmo repasse (dia + produto + referência, ou o
//     valor quando não há referência) não duplica. Nada é apagado por reenvio.
// =====================================================================
'use strict';
const fs = require('fs');
const path = require('path');

const MAX_REPASSES = 500;
const arquivo = () => path.join(process.env.DATA_DIR || path.join(__dirname, '..', 'data'), 'scale-repasses.json');

function ler() {
  try { return JSON.parse(fs.readFileSync(arquivo(), 'utf8')); }
  catch (e) {
    if (e.code === 'ENOENT') return { repasses: [], atualizado_em: '' };
    throw e;   // arquivo corrompido: a fonte aparece "indisponível", não "zero repasse"
  }
}

function gravar(dados) {
  const destino = arquivo();
  fs.mkdirSync(path.dirname(destino), { recursive: true });
  fs.writeFileSync(destino + '.tmp', JSON.stringify(dados, null, 2));
  fs.renameSync(destino + '.tmp', destino);
}

const DIA = /^\d{4}-\d{2}-\d{2}$/;
const invalido = (msg) => Object.assign(new Error(msg), { invalido: true });

// Recebe os repasses: { data: 'AAAA-MM-DD', produto, valor_centavos, referencia? }.
// Valida TUDO antes de gravar: lote com uma linha torta é recusado inteiro.
function importar(repasses) {
  if (!Array.isArray(repasses)) throw invalido('Envie "repasses": a lista de repasses recebidos.');
  if (repasses.length > MAX_REPASSES) throw invalido(`Máximo de ${MAX_REPASSES} repasses por envio.`);
  const vistos = new Set();
  const lidos = repasses.map((r, i) => {
    const onde = `Repasse ${i + 1}`;
    if (!r || typeof r !== 'object') throw invalido(`${onde}: formato inválido.`);
    const dia = String(r.data || '');
    if (!DIA.test(dia) || Number.isNaN(Date.parse(dia + 'T12:00:00-03:00'))) throw invalido(`${onde}: "data" deve ser como 2026-12-22.`);
    const centavos = r.valor_centavos;
    if (!Number.isInteger(centavos) || centavos <= 0) throw invalido(`${onde}: "valor_centavos" deve ser inteiro e maior que zero (R$ 482,40 = 48240).`);
    const produto = String(r.produto || '').trim().slice(0, 200);
    if (!produto) throw invalido(`${onde}: falta o produto.`);
    const referencia = String(r.referencia || '').trim().slice(0, 80);
    const base = `${dia}|${produto.toLowerCase()}|${referencia || centavos}`;
    if (vistos.has(base)) throw invalido(`${onde}: repasse repetido no mesmo envio (use "referencia" para diferenciar).`);
    vistos.add(base);
    return { id: base, data: new Date(dia + 'T12:00:00-03:00').toISOString(), produto, referencia, centavos };
  });

  const atual = ler();
  const porId = new Map(atual.repasses.map((v) => [v.id, v]));
  const novos = lidos.filter((v) => !porId.has(v.id)).length;
  for (const v of lidos) porId.set(v.id, v);
  gravar({ repasses: [...porId.values()].sort((a, b) => a.data.localeCompare(b.data)), atualizado_em: new Date().toISOString() });
  return { recebidos: repasses.length, novos, total_guardado: porId.size };
}

module.exports = { ler, importar };
