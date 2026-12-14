export const esc = (v) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const CSS = `
:root{--fundo:#fff;--texto:#14213d;--suave:#4a5568;--marca:#0b4f8a;--faixa:#eef4fb;--borda:#c5d3e3;--aviso:#7a4a00;--avisofundo:#fff4de}
*{box-sizing:border-box}body{margin:0;font:1.0625rem/1.55 system-ui,"Segoe UI",sans-serif;color:var(--texto);background:var(--fundo)}
a{color:var(--marca)}a:focus-visible,button:focus-visible,input:focus-visible,select:focus-visible{outline:3px solid #ffbf47;outline-offset:2px}
.pular{position:absolute;left:-999px}.pular:focus{left:8px;top:8px;background:#fff;padding:.5rem;z-index:9}
header{background:var(--marca);color:#fff;padding:.75rem 1rem}header a{color:#fff}
main{max-width:64rem;margin:0 auto;padding:1rem}nav[aria-label=Trilha] ol{list-style:none;padding:0;display:flex;flex-wrap:wrap;gap:.25rem;font-size:.95rem}
nav[aria-label=Trilha] li+li::before{content:"›";margin-right:.25rem;color:var(--suave)}
.grade{display:grid;grid-template-columns:repeat(auto-fill,minmax(14rem,1fr));gap:.75rem;padding:0;list-style:none}
.cartao{display:block;border:1px solid var(--borda);border-radius:.5rem;padding:.75rem;text-decoration:none;background:var(--faixa)}
.cartao strong{display:block}.cartao span{color:var(--suave);font-size:.95rem}
.aviso{background:var(--avisofundo);color:var(--aviso);border-left:4px solid #d98e04;padding:.5rem .75rem;border-radius:.25rem}
.papel{font-size:.85rem;border:1px solid var(--borda);border-radius:1rem;padding:0 .5rem;white-space:nowrap}
figure.figura{margin:1rem 0}figcaption{margin-top:.5rem;font-size:.95rem}li.hab{margin:.5rem 0}form.busca{display:flex;flex-wrap:wrap;gap:.5rem;margin:.5rem 0}
input,select,button{font:inherit;padding:.4rem .6rem}button{background:var(--marca);color:#fff;border:0;border-radius:.3rem}
section.revisar{border:1px solid var(--borda);border-radius:.5rem;padding:0 .75rem;margin:1rem 0}
table{border-collapse:collapse}th,td{border:1px solid var(--borda);padding:.25rem .5rem;text-align:left}
textarea{font:inherit;max-width:100%}pre{white-space:pre-wrap;overflow-wrap:anywhere;font-size:.85rem}
@media (max-width:40rem){table{font-size:.9rem}main{padding:.75rem}.grade{grid-template-columns:1fr 1fr}}
`;

/** Casca comum de todas as páginas: idioma, "pular para o conteúdo", trilha de navegação e busca. */
export const AVISO_SEM_REVISAO = 'O conteúdo deste curso ainda não passou pela revisão de um professor. Pode haver erros: confira com a escola e conte para a gente o que encontrar.';
let avisoGlobal = '';
/** Aviso fixo em todas as páginas (ex.: conteúdo sem revisão humana). */
export function definirAvisoGlobal(texto) { avisoGlobal = texto || ''; }

export function pagina({ titulo, trilha = [], corpo }) {
  const migalhas = trilha
    .map((t, i) => (t.href && i < trilha.length - 1 ? `<li><a href="${esc(t.href)}">${esc(t.nome)}</a></li>` : `<li aria-current="page">${esc(t.nome)}</li>`))
    .join('');
  return `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(titulo)} · Curso de reforço</title><style>${CSS}</style></head>
<body><a class="pular" href="#conteudo">Pular para o conteúdo</a>
<header><a href="/"><strong>Curso de reforço</strong></a> · do 1º ano do Fundamental ao 3º ano do Médio</header>
<main id="conteudo">
${avisoGlobal ? `<p class="aviso" role="note">${esc(avisoGlobal)}</p>` : ''}
${trilha.length ? `<nav aria-label="Trilha"><ol>${migalhas}</ol></nav>` : ''}
<h1>${esc(titulo)}</h1>
${corpo}
<hr><form class="busca" action="/busca" method="get" role="search">
<label>Buscar habilidade ou tema <input name="q" type="search" size="28"></label><button>Buscar</button></form>
<p class="aviso">Este catálogo segue a BNCC. Quando a BNCC define uma habilidade para um bloco de anos ou para todo o Ensino Médio, a distribuição entre as séries é a sequência pedagógica proposta pelo curso e ainda não passou por revisão humana.</p>
</main></body></html>`;
}

export const rotuloPapel = {
  introducao: 'Introdução',
  consolidacao: 'Consolidação',
  aprofundamento: 'Aprofundamento',
  serie_unica: 'Série oficial',
};
