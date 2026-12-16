'use strict';
const dinheiro = require('./dinheiro');
const { normalizarMedida } = require('./medidas-cupom');

const normalizar = texto => texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const CATEGORIAS = [
  { categoria: /\b(alimentacao|refeicoes|restaurantes?|lanches?)\b/, loja: /\b(restaurante|lanchonete|pizzaria|churrascaria|cafeteria|bistro|hamburgueria|padaria)\b/ },
  { categoria: /\b(mercados?|supermercados?|compras)\b/, loja: /\b(supermercado|hipermercado|atacarejo|atacadao|atacado|hortifruti?|mercearia)\b/ },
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
    const devido = /\b(?:total|valor)\s+(?:a pagar|liquido)\b|\bamount due\b/.test(chave);
    const explicito = /\btotal\s+(?:pago|da compra|da venda|geral)\b|\bvalor\s+total\b/.test(chave);
    if (!devido && !explicito && !/^\s*(?:grand\s+)?total(?:\s|:|$)/.test(chave)) continue;
    const valor = valoresImpressos(linhas, i);
    if (valor > 0) valores.push({ valor, pontuacao: devido ? 3 : explicito ? 2 : 1 });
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
  const texto = typeof resultado?.texto === 'string' ? resultado.texto.trim().slice(0, 48000) : '';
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

const TOTAL_ITEM = /(\d+(?:[.,]\d{3})*[.,]\d{2,4})(?:\s+(?:F|I|T|N|S)\d{1,2})?\s*$/i;
const CABECALHO_ITENS = /\b(?:descri[cç][aã]o|produto[s]?)\b.*\b(?:vlr?|valor|total|qtd|quantidade|qtde|unit[aá]rio)\b|\b(?:cod(?:igo)?|item)\s+(?:descr(?:icao)?|produto[s]?)\b/;
const FIM_ITENS = /^(?:qtd(?:e|\.?)?\s+total|quantidade\s+total|valor\s+(?:total|a pagar)|total|sub[ -]?total|forma\s+de\s+pagamento|forma\s+pagamento|pagamento|troco|tributos|consulta|chave\s+de\s+acesso|informacoes?\s+adicionais)\b/;
const NAO_ITEM = /^(?:cnpj|cpf|cep|loja|caixa|coo|data|hora|emissao|emitido|operador|nota|cupom|danfe|nfs?-?e\b|recibo|endere[cç]o|rodovia|rua|avenida|pix|credito|debito|cartao|aprox|desconto|acrescimo|dinheiro)\b/;
const CODIGO_ITEM = /^(?:(?:\d{1,3}[ .-]+)?\d{4,14}(?:[/-]\d{2,6})?[ \t.-]+|\d{1,3}[.)]\s+)/;
const UNIDADE_ITEM = /(?:^|[\s:])(\d+(?:[,.]\d{1,3})?)\s*(X|×|UNID|UND|UN|KG|G|ML|LT|L|CX|PCT|PC|PÇ|BD)(?=\s|[=:x×]|$)/gi;
const ultimaQuantidade = linha => [...linha.matchAll(UNIDADE_ITEM)].at(-1);
const NUMEROS_ITEM = /\d+(?:[.,]\d{3})*[.,]\d{2,4}/g;

function chaveProduto(nome) {
  return normalizar(nome).replace(/[^a-z0-9]+/g, ' ').trim();
}

function valoresImpressos(linhas, i) {
  const numeros = linhas[i].match(/\b\d+(?:[.,]\d{3})*[.,]\d{2}\b/g) ||
    linhas[i + 1]?.match(/^\s*(?:(?:US|R)\$|USD|BRL|\$)?\s*[+-]?\s*(\d+(?:[.,]\d{3})*[.,]\d{2})\s*-?\s*$/i)?.slice(1);
  if (numeros?.length !== 1) return null;
  try { return dinheiro.paraCentavos(numeros[0]); }
  catch { return null; }
}

function ajustesDoCupom(linhas) {
  const descontos = new Set();
  const acrescimos = new Set();
  let noResumo = false;
  for (let i = 0; i < linhas.length; i++) {
    const linha = normalizar(linhas[i]);
    if (/^(?:forma\s+(?:de\s+)?pagamento|troco|tributos|chave\s+de\s+acesso)\b/.test(linha)) noResumo = false;
    if (/^(?:qtd(?:e|\.?)?\s+total|quantidade\s+total|(?:valor\s+)?total|sub[ -]?total)\b/.test(linha)) noResumo = true;
    const ajuste = /^(?:valor\s+)?(?:total\s+d[eo]s?\s+)?(descontos?|acrescimos?)\b/.exec(linha);
    if (!ajuste || /\b(?:do item|por item|do produto|da unidade)\b/.test(linha)) continue;
    if (!noResumo && !/\b(?:total|do cupom|na compra|geral)\b/.test(linha)) continue;
    const valor = valoresImpressos(linhas, i);
    if (valor != null) (ajuste[1].startsWith('desconto') ? descontos : acrescimos).add(valor);
  }
  return {
    desconto_cents: descontos.size === 1 ? descontos.values().next().value : 0,
    acrescimo_cents: acrescimos.size === 1 ? acrescimos.values().next().value : 0,
  };
}

function multiplicarPreco(medida, preco) {
  const quantidade = normalizarMedida(medida[1], 'UN')?.quantidade_mil;
  if (!quantidade || !preco) return null;
  const corte = Math.max(preco.lastIndexOf(','), preco.lastIndexOf('.'));
  const inteiro = preco.slice(0, corte).replace(/\D/g, '');
  const fracao = preco.slice(corte + 1).padEnd(4, '0');
  const centavos = Number((BigInt(quantidade) * BigInt(inteiro + fracao) + 50000n) / 100000n);
  return Number.isSafeInteger(centavos) ? centavos : null;
}

function itemDaLinha(linha, valor, anterior) {
  const medida = ultimaQuantidade(linha.slice(0, valor.index));
  const semPreco = medida ? linha.slice(0, medida.index) : linha.slice(0, valor.index);
  const descricao = semPreco.replace(CODIGO_ITEM, '').trim()
    .replace(/(?:\s+(?:(?:US|R)?\$)?\s*\d+(?:[.,]\d{3})*[.,]\d{2,4})+\s*$/i, '')
    .replace(/(?:US\$|R\$|\$|[|:;.-])+\s*$/i, '').trim();
  const nome = (!/[A-Za-zÀ-ÿ]{2}/.test(descricao) ? anterior : descricao).slice(0, 160);
  if (chaveProduto(nome).length < 3 || !/[A-Za-zÀ-ÿ]{2}/.test(nome) || NAO_ITEM.test(normalizar(nome))) return null;
  const valorImpresso = multiplicarPreco(['', '1'], valor[1]);
  if (valorImpresso == null) return null;
  if (!medida) return { nome, valor_cents: valorImpresso };

  const unidade = medida[2] === '×' ? 'X' : medida[2];
  const dados = normalizarMedida(medida[1], unidade);
  const valores = linha.slice(medida.index + medida[0].length).match(NUMEROS_ITEM) || [];
  if (!valores.length || !dados) return { nome, valor_cents: valorImpresso, ...dados };

  const calculado = multiplicarPreco(medida, valores[0]);
  const multiplicacao = /^[X×]$/i.test(medida[2]) ||
    /^\s*[x×*]\s*/i.test(linha.slice(medida.index + medida[0].length));
  if (calculado !== null && multiplicacao && valores.length === 1) return { nome, valor_cents: calculado, ...dados };
  return { nome, valor_cents: valorImpresso, ...dados,
    alternativa: calculado !== valorImpresso ? calculado : null };
}

// Para colunas sem rótulo legível, só troca o valor se houver uma única
// combinação das leituras impressas e dos produtos quantidade × preço que feche o cupom.
function conciliarValores(itens, alvo) {
  if (!Number.isSafeInteger(alvo)) return false;
  const soma = itens.reduce((t, i) => t + i.valor_cents, 0);
  if (soma === alvo) return true;
  const pendentes = itens.filter(i => i.alternativa != null);
  if (!Number.isSafeInteger(soma) || !pendentes.length || pendentes.length > 24) return false;
  const diferenca = alvo - soma;
  let estados = new Map([[0, []]]);
  for (const item of pendentes) {
    const passo = item.alternativa - item.valor_cents;
    const proximos = new Map(estados);
    for (const [saldo, escolhas] of estados) {
      const comItem = saldo + passo;
      const combinacao = escolhas ? [...escolhas, item] : null;
      proximos.set(comItem, proximos.has(comItem) ? null : combinacao);
    }
    if (proximos.size > 5000) return false;
    estados = proximos;
  }
  const escolhas = estados.get(diferenca);
  if (!escolhas) return false;
  escolhas.forEach(item => { item.valor_cents = item.alternativa; });
  return true;
}

function lerDetalhesDoCupom(resultado, totalConhecido) {
  if (typeof resultado?.texto !== 'string' || typeof resultado.confianca !== 'number' || resultado.confianca < 48) {
    return { itens: [], ajustes: { desconto_cents: 0, acrescimo_cents: 0 } };
  }
  const linhas = resultado.texto.slice(0, 48000).split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  const itens = [];
  let tabela = false;
  let anterior = '';
  for (const linha of linhas) {
    const chave = normalizar(linha);
    if (!TOTAL_ITEM.test(linha) && CABECALHO_ITENS.test(chave)) { tabela = true; anterior = ''; continue; }
    if (FIM_ITENS.test(chave) && (tabela || itens.length)) break;
    if (NAO_ITEM.test(chave)) { anterior = ''; continue; }

    const valor = linha.match(TOTAL_ITEM);
    const temCodigo = CODIGO_ITEM.test(linha);
    if (!valor) {
      anterior = (tabela || temCodigo) && /[A-Za-zÀ-ÿ]{2}/.test(linha) && linha.length <= 160
        ? linha.replace(CODIGO_ITEM, '') : '';
      continue;
    }
    if (!tabela && !temCodigo && !ultimaQuantidade(linha) && !anterior) continue;
    try {
      const item = itemDaLinha(linha, valor, anterior);
      if (item) itens.push(item);
    } catch { /* Linha incompleta permanece para conferência. */ }
    anterior = '';
    if (itens.length === 500) break;
  }

  const ajustes = ajustesDoCupom(linhas);
  const total = totalConhecido ?? totalDoCupom(linhas);
  const alvo = total == null ? null : total + ajustes.desconto_cents - ajustes.acrescimo_cents;
  const fechou = conciliarValores(itens, alvo);
  return { itens: itens.map(({ alternativa, ...item }) => ({
    ...item, valor_incerto: alternativa != null && !fechou,
  })), ajustes };
}

module.exports = { dataValida, lerCamposDoCupom, lerDetalhesDoCupom, chaveProduto };
