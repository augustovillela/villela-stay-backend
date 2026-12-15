'use strict';
const dinheiro = require('./dinheiro');

const normalizar = texto => texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const CATEGORIAS = [
  { categoria: /\b(alimentacao|refeicoes|restaurantes?|lanches?)\b/, loja: /\b(restaurante|lanchonete|pizzaria|churrascaria|cafeteria|bistro|hamburgueria|padaria)\b/ },
  { categoria: /\b(mercado|supermercado|compras)\b/, loja: /\b(supermercado|hipermercado|atacarejo|hortifruti|mercearia)\b/ },
  { categoria: /\b(combustiveis?|abastecimento|transporte)\b/, loja: /\b(posto|combustiveis?|auto posto)\b/ },
  { categoria: /\b(hospedagem|hoteis?|viagem|viagens)\b/, loja: /\b(hotel|pousada|hostel)\b/ },
  { categoria: /\b(saude|farmacia|medicamentos)\b/, loja: /\b(farmacia|drogaria)\b/ },
  { categoria: /\b(manutencao|material de construcao)\b/, loja: /\b(materiais de construcao|ferragens)\b/ },
];

function dataValida(data) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data) || data.startsWith('0000')) return false;
  const instante = new Date(data + 'T00:00:00Z');
  return Number.isFinite(+instante) && instante.toISOString().slice(0, 10) === data;
}

function dataDoCupom(linhas) {
  const datas = [];
  for (const linha of linhas) {
    const chave = normalizar(linha);
    if (/\b(validade|vencimento|entrega|venc\.?)\b/.test(chave)) continue;
    const pontuacao = /\b(emissao|emitid[oa]|data da compra|data da venda|authorized|transaction date)\b/.test(chave) ? 2 : 1;
    for (const m of linha.matchAll(/\b(?:(\d{4})[-/](\d{2})[-/](\d{2})|(\d{2})[/-](\d{2})[/-](\d{4}))\b/g)) {
      const data = m[1] ? [m[1], m[2], m[3]].join('-') : [m[6], m[5], m[4]].join('-');
      if (dataValida(data)) datas.push({ data, pontuacao });
    }
  }
  const melhor = Math.max(0, ...datas.map(d => d.pontuacao));
  const candidatas = new Set(datas.filter(d => d.pontuacao === melhor).map(d => d.data));
  return candidatas.size === 1 ? candidatas.values().next().value : '';
}

function totalDoCupom(linhas) {
  const valores = [];
  for (let i = 0; i < linhas.length; i++) {
    const linha = linhas[i];
    const chave = normalizar(linha);
    if (/\b(sub[ -]?total|itens|tributos?|impostos?|descontos?|troco|economia|parcela)\b/.test(chave)) continue;
    const explicito = /\btotal\s+(?:a pagar|pago|da compra|da venda|geral|liquido)\b|\bvalor\s+(?:a pagar|total|liquido)\b|\bamount due\b/.test(chave);
    if (!explicito && !/^\s*(?:grand\s+)?total(?:\s|:|$)/.test(chave)) continue;
    const numeros = linha.match(/\b\d+(?:[.,]\d{3})*[.,]\d{2}\b/g) ||
      linhas[i + 1]?.match(/^\s*(?:(?:US|R)\$|USD|BRL|\$)?\s*(\d+(?:[.,]\d{3})*[.,]\d{2})\s*$/i)?.slice(1);
    if (numeros?.length !== 1) continue;
    try {
      const valor = dinheiro.paraCentavos(numeros[0]);
      if (valor > 0) valores.push({ valor, pontuacao: explicito ? 2 : 1 });
    } catch { /* Número impreciso ou ilegível fica para revisão. */ }
  }
  const melhor = Math.max(0, ...valores.map(v => v.pontuacao));
  const candidatos = new Set(valores.filter(v => v.pontuacao === melhor).map(v => v.valor));
  return candidatos.size === 1 ? candidatos.values().next().value : null;
}

function nomeDoCupom(linhas) {
  return linhas.slice(0, 9).find(linha => {
    const n = normalizar(linha);
    return linha.length >= 4 && linha.length <= 95 && /[A-Za-zÀ-ÿ]{3}/.test(linha) &&
      !/^(?:cupom|recibo|danfe|extrato|documento|nfs?-?e|sat\b|cnpj|cpf|inscricao|obrigado|via\b|comprovante|telefone|rua\b|av[.\s]|avenida\b|endereco|cep|data|loja\s+\d)/.test(n) &&
      !/\b(?:cnpj|cpf|cep)\b|\d{2}\/\d{2}\/\d{4}/.test(n);
  }) || '';
}

function categoriaDoCupom(local, tipos) {
  const nome = normalizar(local);
  const grupos = CATEGORIAS.filter(c => c.loja.test(nome));
  const candidatas = tipos.filter(t => {
    const categoria = normalizar(t.nome);
    return grupos.some(g => g.categoria.test(categoria)) ||
      (categoria.length >= 5 && (' ' + nome.replace(/[^a-z0-9 ]/g, ' ') + ' ').includes(' ' + categoria + ' '));
  });
  if (candidatas.length === 1) return candidatas[0].id;
  const exatas = candidatas.filter(t => {
    const categoria = normalizar(t.nome);
    return grupos.some(g => g.categoria.exec(categoria)?.[0] === categoria);
  });
  return exatas.length === 1 ? exatas[0].id : null;
}

function lerCamposDoCupom(resultado, tipos) {
  const texto = typeof resultado?.texto === 'string' ? resultado.texto.trim().slice(0, 16000) : '';
  if (!texto || typeof resultado.confianca !== 'number' || resultado.confianca < 48) {
    return { nome: '', local: '', data: '', valor: null, moeda: '', tipo: null, leitura: 'ilegivel' };
  }
  const linhas = texto.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  const local = nomeDoCupom(linhas);
  const data = dataDoCupom(linhas);
  const valor = totalDoCupom(linhas);
  const textoPlano = normalizar(texto);
  const dolar = /\busd\b|\bus\s*\$|\bdolares americanos\b/.test(textoPlano);
  const real = /r\s*\$|\bbrl\b|\bnfc[- ]?e\b|\bcnpj\b/.test(textoPlano);
  const moeda = dolar === real ? '' : (dolar ? 'USD' : 'BRL');
  const tipo = categoriaDoCupom(local, tipos);
  return { nome: local, local, data, valor, moeda, tipo, leitura: local || data || valor || moeda ? 'lida' : 'ilegivel' };
}

module.exports = { dataValida, lerCamposDoCupom };
