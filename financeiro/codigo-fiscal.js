'use strict';
const { parse } = require('parse5');
const { interpretarNfce } = require('./cupom-pdf');
const ChaveFiscal = require('./despesas-app/chave-fiscal');

const ORIGEM_DF = 'https://ww1.receita.fazenda.df.gov.br';
const QR_DF = '/DecVisualizador/Nfce/qrcode';
const NACIONAL = 'https://www.nfe.fazenda.gov.br/portal/consultaRecaptcha.aspx';

function identificarCodigo(valor) {
  const identificacao = ChaveFiscal.identificar(valor);
  if (!identificacao) return null;
  const { chave, url, parametro } = identificacao;
  let consulta = null;
  let automatica = null;
  if (url) {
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
  if (!consulta && chave.startsWith('53') && chave.slice(20, 22) === '65') {
    const portal = new URL('/DecVisualizador/Nfce/Captcha', ORIGEM_DF);
    portal.searchParams.set('Chave', chave);
    consulta = portal.href;
  }
  return { chave, consulta: consulta || NACIONAL, automatica };
}

// Leitura do HTML do portal sem biblioteca de seletores CSS: parse5 (padrão WHATWG) + percurso simples.
function descendentes(no, saida = []) {
  for (const filho of no.childNodes || []) {
    if (filho.tagName) saida.push(filho);
    descendentes(filho, saida);
  }
  return saida;
}
const classes = el => ((el.attrs || []).find(a => a.name === 'class')?.value || '').split(/\s+/);
const comClasse = (raiz, ...nomes) => descendentes(raiz).filter(el => {
  const c = classes(el);
  return nomes.every(n => c.includes(n));
});
const comTag = (raiz, tag) => descendentes(raiz).filter(el => el.tagName === tag);
const comId = (raiz, id) => descendentes(raiz).filter(el => (el.attrs || []).some(a => a.name === 'id' && a.value === id));
function textoBruto(no) {
  if (no.nodeName === '#text') return no.value;
  return (no.childNodes || []).map(textoBruto).join('');
}
const textoDe = els => [].concat(els).map(textoBruto).join('').replace(/\s+/g, ' ').trim();

function interpretarPagina(html, chave) {
  const doc = parse(html);
  const corpo = comTag(doc, 'body')[0] || doc;
  const textoCorpo = textoBruto(corpo);
  const chaveImpressa = comClasse(doc, 'chave').some(el => textoDe(el).replace(/\s/g, '') === chave) ||
    textoCorpo.replace(/\s/g, '').includes(chave);
  const estabelecimento = textoDe(comClasse(doc, 'txtTopo').slice(0, 1));
  const tabela = comId(doc, 'tabResult')[0];
  if (!chaveImpressa || !estabelecimento || !tabela ||
      /nota\s+(?:fiscal\s+)?cancelada/i.test(textoCorpo)) return null;
  const linhas = ['CNPJ:', estabelecimento];
  for (const linha of comTag(tabela, 'tr').slice(0, 500)) {
    const titulo = textoDe(comClasse(linha, 'txtTit'));
    const codigo = textoDe(comClasse(linha, 'RCod'));
    const quantidade = textoDe(comClasse(linha, 'Rqtd'));
    const unidade = textoDe(comClasse(linha, 'RUN'));
    const unitario = textoDe(comClasse(linha, 'RvlUnit'));
    const total = textoDe(comClasse(linha, 'valor'));
    if (!titulo || !codigo || !quantidade || !unidade || !unitario || !total) continue;
    linhas.push(titulo + ' ' + codigo, [quantidade, unidade, unitario, total].join(' '));
  }
  for (const bloco of comId(doc, 'totalNota')) {
    for (const el of descendentes(bloco)) {
      const c = classes(el);
      if (!c.includes('linhaShade') && !c.includes('linhaTotal') && !c.includes('linha')) continue;
      const rotulo = textoDe(comTag(el, 'label').slice(0, 1));
      const valor = textoDe(comClasse(el, 'totalNumb').slice(0, 1));
      if (rotulo && valor) linhas.push(rotulo + ' ' + valor);
    }
  }
  const emissao = /Emiss[aã]o\s*:\s*\d{2}\/\d{2}\/\d{4}/i.exec(textoCorpo);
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
