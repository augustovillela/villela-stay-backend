'use strict';
const ChaveFiscal = (() => {
  function valida(chave) {
    if (!/^\d{44}$/.test(chave) || !['55', '65'].includes(chave.slice(20, 22))) return false;
    let soma = 0;
    for (let i = 42; i >= 0; i--) soma += Number(chave[i]) * (2 + (42 - i) % 8);
    return Number(chave[43]) === (11 - soma % 11) % 11 % 10;
  }

  function identificar(valor) {
    const codigo = typeof valor === 'string' ? valor.trim() : '';
    if (!codigo || codigo.length > 800) return null;
    const numeros = codigo.replace(/[\s.-]/g, '');
    if (valida(numeros)) return { chave: numeros };
    let url;
    try { url = new URL(codigo); } catch { return null; }
    if (!['http:', 'https:'].includes(url.protocol) || !url.hostname.endsWith('.gov.br') ||
        url.username || url.password || url.port) return null;
    const parametro = url.searchParams.get('p') || url.searchParams.get('chNFe');
    const chave = (parametro || '').split('|')[0];
    return valida(chave) ? { chave, url, parametro } : null;
  }

  function extrairDoTexto(texto) {
    const candidatas = new Set();
    for (const m of texto.matchAll(/(?:^|[^\d])((?:\d{4}[\s.-]*){10}\d{4})(?!\d)/g)) {
      const chave = m[1].replace(/\D/g, '');
      if (valida(chave)) candidatas.add(chave);
    }
    return candidatas.size === 1 ? candidatas.values().next().value : '';
  }

  return { identificar, extrairDoTexto };
})();

if (typeof module === 'object' && module.exports) module.exports = ChaveFiscal;
