'use strict';
const dinheiro = require('./dinheiro');
const { normalizarMedida } = require('./medidas-cupom');

const normalizar = texto => texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const CATEGORIAS = [
  { categoria: /\b(alimentacao|refeicoes|restaurantes?|lanches?)\b/, loja: /\b(restaurante|lanchonete|pizzaria|churrascaria|cafeteria|bistro|hamburgueria|padaria)\b/ },
  { categoria: /\b(mercados?|supermercados?|compras)\b/, loja: /\b(supermercado|hipermercado|atacarejo|hortifruti?|mercearia)\b/ },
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

const TOTAL_ITEM = /(\d+(?:[.,]\d{3})*[.,]\d{2})\s*$/;
const CABECALHO_ITENS = /\b(?:descricao|produto[s]?)\b.*\b(?:vlr?|valor|total|qtd|quantidade|unitario)\b|\b(?:cod(?:igo)?|item)\s+(?:descr(?:icao)?|produto[s]?)\b/;
const FIM_ITENS = /^(?:qtd(?:e|\.?)?\s+total|quantidade\s+total|valor\s+(?:total|a pagar)|total|sub[ -]?total|forma\s+de\s+pagamento|forma\s+pagamento|pagamento|troco|tributos|consulta|chave\s+de\s+acesso|informacoes?\s+adicionais)\b/;
const NAO_ITEM = /^(?:cnpj|cpf|cep|loja|caixa|coo|data|hora|emissao|emitido|operador|nota|cupom|danfe|recibo|endere[cç]o|rodovia|rua|avenida|pix|credito|debito|cartao|aprox|desconto|acrescimo|dinheiro)\b/;
const CODIGO_ITEM = /^(?:(?:\d{1,3}[ .-]+)?\d{4,14}(?:[/-]\d{2,6})?[ \t.-]+|\d{1,3}[.)]\s+)/;
const UNIDADE_ITEM = /(?:^|\s)(\d+(?:[,.]\d{1,3})?)\s*(X|UNID|UND|UN|KG|G|ML|LT|L|CX|PCT|PC|PÇ|BD)\b/gi;
const ultimaQuantidade = linha => [...linha.matchAll(UNIDADE_ITEM)].at(-1);

function chaveProduto(nome) {
  return normalizar(nome).replace(/[^a-z0-9]+/g, ' ').trim();
}

function lerItensDoCupom(resultado) {
  if (typeof resultado?.texto !== 'string' || typeof resultado.confianca !== 'number' || resultado.confianca < 48) return [];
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
    const unidade = ultimaQuantidade(linha);
    if (!valor) {
      anterior = (tabela || temCodigo) && /[A-Za-zÀ-ÿ]{2}/.test(linha) && linha.length <= 160
        ? linha.replace(CODIGO_ITEM, '') : '';
      continue;
    }
    if (!tabela && !temCodigo && !unidade && !anterior) continue;
    let descricao = linha.slice(0, valor.index).replace(CODIGO_ITEM, '').trim();
    const quantidade = ultimaQuantidade(descricao);
    if (quantidade) descricao = descricao.slice(0, quantidade.index);
    descricao = descricao.replace(/(?:\s+(?:(?:US|R)?\$)?\s*\d+(?:[.,]\d{3})*[.,]\d{2})+\s*$/i, '')
      .replace(/(?:US\$|R\$|\$|[|:;.-])+\s*$/i, '').trim();
    const usaAnterior = !/[A-Za-zÀ-ÿ]{2}/.test(descricao) && (unidade || /^\s*(?:R\$|\$)?\s*\d/.test(linha));
    const nome = (usaAnterior ? anterior : descricao).slice(0, 160);
    anterior = '';
    if (chaveProduto(nome).length < 3 || !/[A-Za-zÀ-ÿ]{2}/.test(nome) || NAO_ITEM.test(normalizar(nome))) continue;
    try {
      const valorCents = dinheiro.paraCentavos(valor[1]);
      const medida = quantidade || unidade;
      const dados = medida ? normalizarMedida(medida[1], medida[2]) : null;
      if (valorCents >= 0) itens.push({ nome, valor_cents: valorCents, ...dados });
    } catch { /* Linha ambígua ou inválida segue sem sugestão. */ }
    if (itens.length === 500) break;
  }
  return itens;
}

module.exports = { dataValida, lerCamposDoCupom, lerItensDoCupom, chaveProduto };
