import { CSS, LOGO } from './visual.js';

export const esc = (v) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/** Casca comum de todas as páginas: idioma, "pular para o conteúdo", trilha de navegação e busca. */
export const AVISO_SEM_REVISAO = 'O conteúdo deste curso ainda não passou pela revisão de um professor. Pode haver erros: confira com a escola e conte para a gente o que encontrar.';
let avisoGlobal = '';
/** Aviso fixo em todas as páginas (ex.: conteúdo sem revisão humana). */
export function definirAvisoGlobal(texto) { avisoGlobal = texto || ''; }

export function pagina({ titulo, trilha = [], corpo, semTitulo = false }) {
  const migalhas = trilha
    .map((t, i) => (t.href && i < trilha.length - 1 ? `<li><a href="${esc(t.href)}">${esc(t.nome)}</a></li>` : `<li aria-current="page">${esc(t.nome)}</li>`))
    .join('');
  return `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(titulo)} · Curso de reforço</title><style>${CSS}</style></head>
<body><a class="pular" href="#conteudo">Pular para o conteúdo</a>
<header><div class="dentro"><a class="marca-site" href="/">${LOGO}<span>Reforce</span></a><span class="lema">Cada treino conta</span></div></header>
<main id="conteudo">
${avisoGlobal ? `<p class="aviso" role="note">${esc(avisoGlobal)}</p>` : ''}
${trilha.length ? `<nav aria-label="Trilha"><ol>${migalhas}</ol></nav>` : ''}
${semTitulo ? '' : `<h1>${esc(titulo)}</h1>`}
${corpo}
<footer><p>Curso de reforço, do 1º ano do Fundamental ao 3º ano do Médio.</p><form class="busca" action="/busca" method="get" role="search">
<label>Buscar habilidade ou tema <input name="q" type="search" size="28"></label><button>Buscar</button></form></footer>
</main></body></html>`;
}

export const rotuloPapel = {
  introducao: 'Introdução',
  consolidacao: 'Consolidação',
  aprofundamento: 'Aprofundamento',
  serie_unica: 'Série oficial',
};
