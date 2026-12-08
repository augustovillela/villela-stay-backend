// =====================================================================
// Clientes — UICLAP: vendas de livro impresso feitas pela Uiclap.
//
// A Uiclap não tem API: uma rotina local lê o extrato do autor
// (portal.uiclap.com/extrato) e manda as linhas para cá. Este arquivo
// guarda só o que é venda.
//
//   • VALOR 0 É COMPRA DO PRÓPRIO AUTOR (regra do Augusto) — não entra.
//   • "Saque" e qualquer evento que não seja "Venda" — não entra.
//   • O valor é o do extrato (o que o autor ganha), não o preço de capa.
//   • NENHUM dado do comprador é guardado.
//   • Reenviar o extrato inteiro é seguro: a mesma venda (data e hora +
//     código do livro) não duplica. Nada é apagado por uma leitura menor.
// =====================================================================
'use strict';
const fs = require('fs');
const path = require('path');

const MAX_LINHAS = 5000;
const arquivo = () => path.join(process.env.DATA_DIR || path.join(__dirname, '..', 'data'), 'uiclap-vendas.json');

function ler() {
  try { return JSON.parse(fs.readFileSync(arquivo(), 'utf8')); }
  catch (e) {
    if (e.code === 'ENOENT') return { vendas: [], atualizado_em: '' };
    throw e;   // arquivo corrompido: a fonte aparece "indisponível", não "zero venda"
  }
}

function gravar(dados) {
  const destino = arquivo();
  fs.mkdirSync(path.dirname(destino), { recursive: true });
  fs.writeFileSync(destino + '.tmp', JSON.stringify(dados, null, 2));
  fs.renameSync(destino + '.tmp', destino);
}

const DATA_HORA = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}([+-]\d{2}:\d{2}|Z)$/;
const invalido = (msg) => Object.assign(new Error(msg), { invalido: true });

// Recebe as linhas do extrato: { data, codigo, titulo, quantidade, evento, valor_centavos }.
// Valida TUDO antes de gravar: lote com uma linha torta é recusado inteiro.
function importar(linhas) {
  if (!Array.isArray(linhas)) throw invalido('Envie "linhas": a lista de linhas do extrato.');
  if (linhas.length > MAX_LINHAS) throw invalido(`Máximo de ${MAX_LINHAS} linhas por envio.`);
  const repetidas = new Map();
  const vendas = [];
  let ignoradas = 0;
  linhas.forEach((l, i) => {
    const onde = `Linha ${i + 1}`;
    if (!l || typeof l !== 'object') throw invalido(`${onde}: formato inválido.`);
    if (String(l.evento || '').trim().toLowerCase() !== 'venda') { ignoradas++; return; }
    const centavos = l.valor_centavos;
    if (!Number.isInteger(centavos) || centavos < 0) throw invalido(`${onde}: "valor_centavos" deve ser inteiro (R$ 50,00 = 5000).`);
    if (centavos === 0) { ignoradas++; return; }
    const data = String(l.data || '');
    if (!DATA_HORA.test(data) || Number.isNaN(Date.parse(data))) throw invalido(`${onde}: "data" deve ser como 2026-10-20T09:11:46-03:00.`);
    const codigo = String(l.codigo || '').trim();
    if (!/^\d{1,12}$/.test(codigo)) throw invalido(`${onde}: "codigo" do livro deve ser numérico.`);
    const titulo = String(l.titulo || '').trim().slice(0, 200);
    if (!titulo) throw invalido(`${onde}: falta o título.`);
    const quantidade = l.quantidade;
    if (!Number.isInteger(quantidade) || quantidade < 1) throw invalido(`${onde}: "quantidade" inválida.`);
    const instante = new Date(data).toISOString();
    const base = `${instante}|${codigo}`;
    const n = (repetidas.get(base) || 0) + 1;
    repetidas.set(base, n);
    vendas.push({ id: n > 1 ? `${base}|${n}` : base, data: instante, codigo, titulo, quantidade, centavos });
  });

  const atual = ler();
  const porId = new Map(atual.vendas.map((v) => [v.id, v]));
  const novas = vendas.filter((v) => !porId.has(v.id)).length;
  for (const v of vendas) porId.set(v.id, v);
  gravar({ vendas: [...porId.values()].sort((a, b) => a.data.localeCompare(b.data)), atualizado_em: new Date().toISOString() });
  return { recebidas: linhas.length, vendas: vendas.length, novas, ignoradas, total_guardado: porId.size };
}

module.exports = { ler, importar };
