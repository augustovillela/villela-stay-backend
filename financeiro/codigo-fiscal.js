'use strict';
const { load } = require('cheerio');
const { interpretarNfce } = require('./cupom-pdf');

const ORIGEM_DF = 'https://ww1.receita.fazenda.df.gov.br';
const QR_DF = '/DecVisualizador/Nfce/qrcode';
const NACIONAL = 'https://www.nfe.fazenda.gov.br/portal/consultaRecaptcha.aspx';

function chaveValida(chave) {
  if (!/^\d{44}$/.test(chave) || !['55', '65'].includes(chave.slice(20, 22))) return false;
  let soma = 0;
  for (let i = 42; i >= 0; i--) soma += Number(chave[i]) * (2 + (42 - i) % 8);
  return Number(chave[43]) === (11 - soma % 11) % 11 % 10;
}

function identificarCodigo(valor) {
  const codigo = typeof valor === 'string' ? valor.trim() : '';
  if (codigo.length > 800) return null;
  let chave = codigo.replace(/\s/g, '');
  let consulta = null;
  let automatica = null;
  if (!/^\d+$/.test(chave)) {
    let url;
    try { url = new URL(codigo); } catch { return null; }
    if (!['http:', 'https:'].includes(url.protocol) || !url.hostname.endsWith('.gov.br') ||
        url.username || url.password || url.port) return null;
    const parametro = url.searchParams.get('p') || url.searchParams.get('chNFe');
    chave = (parametro || '').split('|')[0];
    if (!chaveValida(chave)) return null;
    url.protocol = 'https:';
    url.hash = '';
    consulta = url.href;
    const caminho = url.pathname.toLowerCase();
    const portalDF = (url.hostname === 'www.fazenda.df.gov.br' && caminho === '/nfce/qrcode') ||
      (url.hostname === 'dec.fazenda.df.gov.br' && caminho === '/nfce/') ||
      (['ww1.receita.fazenda.df.gov.br', 'www1.receita.fazenda.df.gov.br'].includes(url.hostname) &&
        caminho === QR_DF.toLowerCase());
    if (portalDF && chave.startsWith('53') && chave.slice(20, 22) === '65' &&
        /^\d{44}\|[23]\|1(?:\|[0-9a-f]+)*$/i.test(parametro || '')) {
      const oficial = new URL(QR_DF, ORIGEM_DF);
      oficial.searchParams.set('p', parametro);
      consulta = automatica = oficial.href;
    }
  }
  if (!chaveValida(chave)) return null;
  if (!consulta && chave.startsWith('53') && chave.slice(20, 22) === '65') {
    const portal = new URL('/DecVisualizador/Nfce/Captcha', ORIGEM_DF);
    portal.searchParams.set('Chave', chave);
    consulta = portal.href;
  }
  return { chave, consulta: consulta || NACIONAL, automatica };
}

function interpretarPagina(html, chave) {
  const $ = load(html);
  const texto = el => $(el).text().replace(/\s+/g, ' ').trim();
  const chaveImpressa = $('.chave').toArray().some(el => texto(el).replace(/\s/g, '') === chave) ||
    $('body').text().replace(/\s/g, '').includes(chave);
  const estabelecimento = texto($('.txtTopo').first());
  const tabela = $('#tabResult');
  if (!chaveImpressa || !estabelecimento || !tabela.length ||
      /nota\s+(?:fiscal\s+)?cancelada/i.test($('body').text())) return null;
  const linhas = ['CNPJ:', estabelecimento];
  for (const linha of tabela.find('tr').toArray().slice(0, 500)) {
    const titulo = texto($(linha).find('.txtTit'));
    const codigo = texto($(linha).find('.RCod'));
    const quantidade = texto($(linha).find('.Rqtd'));
    const unidade = texto($(linha).find('.RUN'));
    const unitario = texto($(linha).find('.RvlUnit'));
    const total = texto($(linha).find('.valor'));
    if (!titulo || !codigo || !quantidade || !unidade || !unitario || !total) continue;
    linhas.push(titulo + ' ' + codigo, [quantidade, unidade, unitario, total].join(' '));
  }
  $('#totalNota .linhaShade, #totalNota .linhaTotal, #totalNota .linha').each((_i, el) => {
    const rotulo = texto($(el).find('label').first());
    const valor = texto($(el).find('.totalNumb, .totalNumb.txtMax').first());
    if (rotulo && valor) linhas.push(rotulo + ' ' + valor);
  });
  const emissao = /Emiss[aã]o\s*:\s*\d{2}\/\d{2}\/\d{4}/i.exec($('body').text());
  if (emissao) linhas.push(emissao[0]);
  return interpretarNfce(linhas);
}

async function consultarCodigo(codigo, consultar = fetch) {
  if (!codigo.automatica) return null;
  try {
    const resposta = await consultar(codigo.automatica, {
      redirect: 'manual', signal: AbortSignal.timeout(8500), headers: { accept: 'text/html' },
    });
    if (!resposta.ok || !/^text\/html\b/i.test(resposta.headers.get('content-type') || '')) {
      await resposta.body?.cancel();
      return null;
    }
    const partes = [];
    let bytes = 0;
    for await (const parte of resposta.body) {
      bytes += parte.length;
      if (bytes > 1_500_000) return null;
      partes.push(Buffer.from(parte));
    }
    return interpretarPagina(Buffer.concat(partes).toString('utf8'), codigo.chave);
  } catch {
    return null;
  }
}

module.exports = { identificarCodigo, consultarCodigo };
