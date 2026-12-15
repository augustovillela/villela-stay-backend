'use strict';
const { chaveProduto } = require('./cupom-ocr');

function agruparMes(linhas) {
  const produtos = new Map();
  for (const item of linhas) {
    const grupo = chaveProduto(item.grupo);
    const id = JSON.stringify([item.moeda, grupo, item.nome_chave, item.unidade]);
    const anterior = produtos.get(id);
    if (anterior) {
      anterior.valor_cents += item.valor_cents;
      anterior.quantidade_mil += item.quantidade_mil;
    } else produtos.set(id, { ...item, grupoChave: grupo });
  }
  return produtos;
}

function preco(item) {
  return item.valor_cents * 1000 / item.quantidade_mil;
}

function calcularCesta(linhas, inicio, fim, filtros = {}) {
  const porMes = new Map([[inicio, []], [fim, []]]);
  for (const item of linhas) {
    const grupoChave = chaveProduto(item.grupo);
    if (filtros.grupo && grupoChave !== filtros.grupo) continue;
    if (filtros.produto && !item.nome_chave.includes(filtros.produto)) continue;
    if (!porMes.has(item.mes)) porMes.set(item.mes, []);
    porMes.get(item.mes).push(item);
  }
  const base = agruparMes(porMes.get(inicio));
  const serie = [];
  const precos = [];
  for (const mes of [...porMes.keys()].sort()) {
    const atuais = agruparMes(porMes.get(mes));
    const grupos = new Map();
    const acumular = (chave, nome, moeda) => {
      if (!grupos.has(chave)) grupos.set(chave, { nome, moeda, custo_base: 0, custo_comparado: 0, produtos_base: 0, comparados: 0 });
      return grupos.get(chave);
    };
    const ids = new Set([...base.keys(), ...atuais.keys()]);
    for (const id of ids) {
      const b = base.get(id);
      const a = atuais.get(id);
      const { grupo, grupoChave, moeda, nome, unidade } = b || a;
      const geral = acumular(JSON.stringify([moeda]), 'Cesta completa', moeda);
      const subtotal = acumular(JSON.stringify([moeda, grupoChave]), grupo, moeda);
      if (b && b.valor_cents > 0) {
        geral.produtos_base++;
        subtotal.produtos_base++;
      }
      const comparavel = !!(b && b.valor_cents > 0 && a);
      if (comparavel) {
        for (const total of [geral, subtotal]) {
          total.custo_base += b.valor_cents;
          total.custo_comparado += a.valor_cents * b.quantidade_mil / a.quantidade_mil;
          total.comparados++;
        }
      }
      if (mes === fim || filtros.produto) {
        const precoBase = b ? preco(b) : null;
        const precoAtual = a ? preco(a) : null;
        precos.push({ mes, grupo, moeda, nome, unidade, precoBase, precoAtual,
          variacao: comparavel ? (precoAtual / precoBase - 1) * 100 : null });
      }
    }
    for (const total of grupos.values()) {
      serie.push({ mes, nome: total.nome, moeda: total.moeda, comparados: total.comparados, produtosBase: total.produtos_base,
        variacao: total.custo_base > 0 ? (total.custo_comparado / total.custo_base - 1) * 100 : null });
    }
  }
  precos.sort((a, b) => b.mes.localeCompare(a.mes) || a.nome.localeCompare(b.nome, 'pt-BR'));
  return { serie, precos };
}

module.exports = { calcularCesta };
