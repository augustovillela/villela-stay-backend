'use strict';
const pdf = require('../academy/estudo/pdf');
const dinheiro = require('./dinheiro');
const { normalizarMedida } = require('./medidas-cupom');

const MODELO_NFCE = /documento auxiliar da nota fiscal de consumidor eletr[oô]nica|\bdanfe\s+nfce?[- ]?e?\b/i;
const PRODUTO = /^(.+?)\s*\(c[oó]d(?:igo)?\.?\s*:\s*[\w.-]+\s*\)\s*(?:vl\.?\s*total)?$/i;
const PRECO = String.raw`\d+(?:\.\d{3})*,\d{2}`;
const DETALHES = new RegExp(String.raw`^qtde?\.?\s*:\s*(\d+(?:[.,]\d+)?)\s+un\s*:\s*(\S+)\s+vl\.?\s*unit\.?\s*:\s*(?:R\$\s*)?${PRECO}(?:\d{1,2})?(?:\s+(?:R\$\s*)?(${PRECO}))?$`, 'i');

function interpretarNfce(linhas) {
  const primeiro = linhas.findIndex(l => PRODUTO.test(l));
  const cabecalho = linhas.slice(0, primeiro < 0 ? linhas.length : primeiro);
  const cnpj = cabecalho.findIndex(l => /^cnpj\s*:/i.test(l));
  const candidatos = cnpj < 0 ? [] : cabecalho.slice(Math.max(0, cnpj - 1), cnpj + 4).filter(l =>
    /^[\p{L}\d][\p{L}\d &.'/-]{2,94}$/u.test(l) && !/^(?:st|smdb|setor|rua|av\.?|avenida|rodovia|quadra|via|cep|cnpj|cpf|documento|visualizar|imprimir)\b/i.test(l));
  const estabelecimento = candidatos.find(l => /\b(?:ltda|s\.?\s*a\.?|eireli|epp|mei)\.?$/i.test(l)) || candidatos[0];
  const campos = linhas.filter(l => /\bEmiss[aã]o\s*:\s*\d|^(?:qtd\.?\s+total de itens|valor\s+(?:total|a pagar)|descontos?|acr[eé]scimos?)\b/i.test(l));
  const itens = [];
  for (let i = Math.max(0, primeiro); i < linhas.length && itens.length < 500; i++) {
    const produto = PRODUTO.exec(linhas[i]);
    if (!produto) continue;
    const detalhes = DETALHES.exec(linhas[i + 1] || '');
    if (!detalhes) continue;
    const total = detalhes[3] || (/^vl\.?\s*total$/i.test(linhas[i + 2] || '') ? linhas[i + 3] : linhas[i + 2]);
    if (!total || !new RegExp('^' + PRECO + '$').test(total)) continue;
    const medida = normalizarMedida(detalhes[1].replace(/([.,]\d{3})0+$/, '$1'), detalhes[2]);
    const nome = produto[1].trim().slice(0, 160);
    itens.push({ nome, valor_cents: dinheiro.paraCentavos(total), ...medida });
  }
  return {
    itens: primeiro < 0 ? null : itens,
    ocr: { texto: [estabelecimento, 'NFC-e', ...campos].filter(Boolean).join('\n'), confianca: 100 },
  };
}

async function lerCupomPdf(arquivo) {
  try {
    const { textos } = await pdf.ler(Buffer.from(arquivo), {
      maxPaginas: 20, pagina_max_chars: 48000, prazo_ms: 6000, fila_espera_ms: 2000,
    });
    const texto = textos.map(pagina => pagina.texto).join('\n').slice(0, 48000);
    if (texto.trim().length < 8) return null;
    if (MODELO_NFCE.test(texto)) return interpretarNfce(texto.split('\n').map(l => l.trim()).filter(Boolean));
    return { ocr: { texto, confianca: 100 }, itens: null };
  } catch {
    return null;
  }
}

module.exports = { lerCupomPdf, interpretarNfce };
