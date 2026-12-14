import { ErroPublico } from './erros.js';
import { renderFigura } from './figuras.js';

/**
 * Converte a resposta numérica digitada. Aceita vírgula decimal (1,5), ponto de milhar à brasileira (1.000)
 * e ponto decimal simples (2.5). "1.000" vale mil, não um.
 */
const num = (v) => {
  if (v === null || v === undefined) return NaN;
  let s = String(v).trim().replace(/\s+/g, '');
  if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) s = s.replace(/\./g, '');
  s = s.replace(',', '.');
  return /^-?\d+(\.\d+)?$/.test(s) ? Number(s) : NaN;
};
export const lerNumero = num;

export function ehValido(item, resposta) {
  if (item.tipo === 'escolha') return item.opcoes.some((o) => o.id === resposta?.opcao);
  if (item.tipo === 'numerico') return Number.isFinite(num(resposta?.valor));
  return false;
}

/** @returns {{correta:boolean, erro:string|null, resposta_normalizada:string}} */
export function corrigir(item, resposta) {
  if (!ehValido(item, resposta)) throw new ErroPublico('resposta inválida para este item');
  if (item.tipo === 'escolha') {
    const o = item.opcoes.find((x) => x.id === resposta.opcao);
    const correta = item.resposta.opcao === o.id;
    return { correta, erro: correta ? null : o.erro || 'erro_nao_classificado', resposta_normalizada: o.texto };
  }
  const v = num(resposta.valor);
  const correta = Math.abs(v - item.resposta.valor) < 1e-9;
  let erro = null;
  if (!correta) {
    const chave = Object.keys(item.erros_por_valor || {}).find((k) => Math.abs(Number(k) - v) < 1e-9);
    erro = chave ? item.erros_por_valor[chave] : 'erro_nao_classificado';
  }
  return { correta, erro, resposta_normalizada: String(v) };
}

/** Versão do item sem o gabarito, segura para enviar ao estudante. */
export function itemParaEstudante(item, { apresentacao = 'crianca', descricaoCompleta = false } = {}) {
  const enunciado = apresentacao === 'adolescente' && item.enunciado_adolescente ? item.enunciado_adolescente : item.enunciado;
  const base = { id: item.id, versao: item.versao, habilidade: item.habilidade, tipo: item.tipo, enunciado, dificuldade: item.dificuldade, transferencia: !!item.transferencia, total_pistas: item.pistas.length };
  if (item.tipo === 'escolha') base.opcoes = item.opcoes.map((o) => ({ id: o.id, texto: o.texto }));
  // A figura é o enunciado visual. Vai o SVG pronto (sem o objeto da figura nem atributos de contagem);
  // a descrição completa, com números, só se a conta pediu.
  if (item.figura) base.figura_html = renderFigura(item.figura, { descricaoCompleta });
  return base;
}

export const rotuloErro = (tag) =>
  !tag ? '' : tag === 'erro_nao_classificado' ? 'engano ainda não classificado' : String(tag).replace(/_/g, ' ');
