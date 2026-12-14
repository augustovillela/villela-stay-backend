// =====================================================================
// gerar-conteudo-cursos.js — /campanhas/cursos/ (índice + uma página por curso)
// =====================================================================
// Lê a página de venda PÚBLICA de cada curso do data/catalogo.json e monta a
// página de conteúdo só com o que está lá (nada é escrito por fora).
// As páginas feitas à mão (lista FEITAS_A_MAO) não são tocadas; entram no
// índice com o preço atual.
//
//   node tools/atualizar-catalogo.js && node tools/gerar-conteudo-cursos.js
'use strict';
const fs = require('fs');
const path = require('path');

const DIR = path.join(__dirname, '..', 'src', 'campanhas', 'cursos');
const CATALOGO = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'catalogo.json'), 'utf8').replace(/^﻿/, ''));
const ACADEMY = 'https://academia.villelastay.com.br/academy';
const UA = { 'User-Agent': 'villela-site-build/1.0 (+https://villelastay.com.br)' };

// slug na Academy -> arquivo escrito à mão em src/campanhas/cursos/
const FEITAS_A_MAO = {
  'claude-ai-na-pratica-juridica': 'claude-juridico',
  'claude-ai-na-pratica': 'claude-ai-na-pratica',
  'chatgpt-ai-na-pratica': 'chatgpt-na-pratica',
  'google-ai-na-pratica': 'google-ai-na-pratica',
  'a-segunda-onda-da-ia': 'segunda-onda-da-ia',
  'o-locador-inteligente-na-era-da-inteligencia-artificial': 'locador-inteligente',
  'conexoes-de-sucesso-formacao-para-o-mundo-real': 'conexoes-de-sucesso',
  'o-homem-contemporaneo': 'o-homem-contemporaneo',
  'o-homem-essencial': 'o-homem-essencial',
  'piscineiro-na-pratica': 'piscineiro-na-pratica',
  'paisagismo-na-pratica': 'paisagismo-na-pratica',
  'pedreiro-completo-na-pratica': 'pedreiro-completo-na-pratica',
  'construcao-com-conteineres-na-pratica': 'conteineres-na-pratica',
  'juiz-do-trabalho-trt-10a-regiao-concurso-paradigma': 'juiz-do-trabalho-trt10'
};

// seções da página de venda que não são conteúdo do curso
const FORA = /^(Quem ensina|Garanta o seu acesso|Cursos relacionados)$/;

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// o texto vem do HTML da loja, já escapado: tira as marcas e mantém as entidades
const texto = (h) => h.replace(/<svg[\s\S]*?<\/svg>/g, '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
const achar = (h, re) => [...h.matchAll(re)].map(m => m[1]);
const brl = (v) => 'R$ ' + Number(v).toFixed(2).replace('.', ',');
const ancora = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const modelo = fs.readFileSync(path.join(DIR, 'piscineiro-na-pratica.html'), 'utf8');
const cabeca = modelo.slice(0, modelo.indexOf('</head>'));
const head = (titulo) => cabeca.replace(/<title>[\s\S]*?<\/title>/, `<title>${titulo}</title>`) + '</head>\n<body>\n';

function curriculo(h) {
  if (h.includes('<details')) {
    return h.split(/<details[^>]*>/).slice(1).map(d => {
      const nome = texto((d.match(/<summary>[\s\S]*?<span>([\s\S]*?)<\/span>\s*<span class="qt">/) || [])[1] || '');
      const qt = texto((d.match(/<span class="qt">([\s\S]*?)<\/span>/) || [])[1] || '');
      const aulas = achar(d, /<div class="aula">([\s\S]*?)<\/div>/g).map(a => texto(a
        .replace(/<svg[\s\S]*?<\/svg>/g, '')
        .replace(/<span class="(free|pv-fino|dur)"[\s\S]*?<\/span>/g, '')));
      return `  <h3>${nome}</h3>\n  <p class="sub">${qt}</p>\n  <ul>${aulas.filter(Boolean).map(a => `<li>${a}</li>`).join('')}</ul>`;
    }).join('\n');
  }
  // cursos de estudo: a loja mostra só o nome de cada bloco e a quantidade de aulas
  const linhas = achar(h, /<div class="aula">([\s\S]*?)<\/div>/g).map(a => {
    const partes = achar(a, /<span[^>]*>([\s\S]*?)<\/span>/g).map(texto);
    return `<li>${partes.join(' — ')}</li>`;
  });
  return linhas.length ? `  <ul>${linhas.join('')}</ul>` : '';
}

function secao(titulo, h) {
  if (titulo === 'Conteúdo do curso') return curriculo(h);
  if (titulo === 'Perguntas frequentes') {
    return h.split(/<details[^>]*>/).slice(1).map(d => {
      const q = texto((d.match(/<summary>\s*<span>([\s\S]*?)<\/span>/) || [])[1] || '');
      const r = texto((d.match(/<div class="r">([\s\S]*?)<\/div>/) || [])[1] || '');
      return q && r ? `  <h3>${q}</h3>\n  <p>${r}</p>` : '';
    }).filter(Boolean).join('\n');
  }
  const itens = achar(h, /<li[^>]*>([\s\S]*?)<\/li>/g).map(texto).filter(Boolean);
  if (itens.length) return `  <ul>${itens.map(i => `<li>${i}</li>`).join('')}</ul>`;
  // texto corrido: cada quebra vira parágrafo
  return h.replace(/<br\s*\/?>|<\/p>|<\/div>/g, '\n').split('\n').map(texto).filter(Boolean)
    .map(p => `  <p>${p}</p>`).join('\n');
}

async function ler(c) {
  const r = await fetch(c.url, { headers: UA });
  if (!r.ok) throw new Error(`${c.url} respondeu ${r.status}`);
  const h = await r.text();
  const ld = h.match(/"offers":\{[^}]*\}/);
  const preco = ld && (ld[0].match(/"price":"([\d.]+)"/) || [])[1];
  const area = texto((h.match(/class="pv-trilha">[\s\S]*?categoria=[^"]*">([\s\S]*?)<\/a>/) || [])[1] || 'Outros');
  const resumoCurr = (h.match(/<div class="pv-resumo-curr">([\s\S]*?)<\/div>/) || [])[1] || '';
  const numeros = achar(resumoCurr, /<span>([\s\S]*?)<\/span>/g).map(texto);
  const secoes = [...h.matchAll(/<section class="pv-sec[^"]*"[^>]*>\s*<h2>([\s\S]*?)<\/h2>([\s\S]*?)<\/section>/g)]
    .map(m => ({ titulo: texto(m[1]), bruto: m[2] }))
    .filter(s => !FORA.test(s.titulo))
    .map(s => ({ titulo: s.titulo, html: secao(s.titulo, s.bruto.replace(/<div class="pv-resumo-curr">[\s\S]*?<\/div>/, '')) }))
    .filter(s => s.html);
  if (!secoes.length) throw new Error(`${c.url}: nenhuma seção lida (a loja mudou o HTML?)`);
  return {
    ...c, area, numeros, secoes,
    precoTexto: c.emBreve ? 'Em breve' : preco ? brl(preco) : 'ver na página do curso'
  };
}

const hoje = new Date().toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });

function pagina(c) {
  const fatos = [['Área', c.area], ['Preço', c.precoTexto], ...(c.numeros.length ? [['O que tem dentro', c.numeros.join(' · ')]] : [])];
  return head(`${esc(c.titulo)}: conteúdo do curso`) + `<header class="top">
  <div class="wrap">
    <p class="eyebrow">Conteúdo do curso · Villela Academy</p>
    <h1>${esc(c.titulo)}</h1>
    <p class="lead">${esc(c.resumo)}</p>
    <p class="byline"><a href="/campanhas/cursos/">&larr; Conteúdo dos cursos</a> &nbsp;·&nbsp; <a href="${c.url}">Página do curso</a></p>
  </div>
</header>
<div class="wrap">
<nav class="toc">${c.secoes.map(s => `<a href="#${ancora(s.titulo)}">${s.titulo}</a>`).join('')}</nav>
<section>
  <h2>Ficha do curso</h2>
  <dl class="facts">${fatos.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>
  <p class="sub">Preço em ${hoje}; vale sempre o da página do curso.</p>
</section>
${c.secoes.map(s => `<section id="${ancora(s.titulo)}">\n  <h2>${s.titulo}</h2>\n${s.html}\n</section>`).join('\n')}
<footer><a href="${c.url}">Ir para a página do curso</a> · <a href="/campanhas/cursos/">Voltar para o conteúdo de todos os cursos</a></footer>
</div>
</body>
</html>
`;
}

function indice(cursos) {
  const areas = new Map();
  for (const c of cursos) areas.set(c.area, [...(areas.get(c.area) || []), c]);
  const blocos = [...areas].sort((a, b) => a[0].localeCompare(b[0], 'pt-BR')).map(([area, lista]) => `<section id="${ancora(area)}">
  <h2>${area}</h2>
  <div class="tbl" style="overflow-x:auto"><table>
    <thead><tr><th>Curso</th><th>Aulas</th><th>Preço</th><th>Comprar</th></tr></thead>
    <tbody>
${lista.sort((a, b) => a.titulo.localeCompare(b.titulo, 'pt-BR')).map(c => `      <tr><td style="white-space:normal"><a href="/campanhas/cursos/${c.arquivo}.html">${esc(c.titulo)}</a></td><td>${(c.numeros.map(n => (n.match(/^[\d.]+ aulas?/) || [])[0]).find(Boolean)) || '—'}</td><td>${c.precoTexto}</td><td style="white-space:nowrap"><a href="${c.url}">Página do curso</a></td></tr>`).join('\n')}
    </tbody>
  </table></div>
</section>`);
  return head('Conteúdo dos cursos de Augusto Villela') + `<header class="top">
  <div class="wrap">
    <p class="eyebrow">Villela Academy · cursos de Augusto Villela</p>
    <h1>Conteúdo dos cursos</h1>
    <p class="lead">O que há em cada um dos ${cursos.length} cursos. Escolha um curso para ver o conteúdo.</p>
    <p class="byline"><a href="${ACADEMY}/marketplace">&larr; Voltar ao marketplace da Villela Academy</a></p>
  </div>
</header>
<div class="wrap">
<nav class="toc">${[...areas.keys()].sort((a, b) => a.localeCompare(b, 'pt-BR')).map(a => `<a href="#${ancora(a)}">${a} (${areas.get(a).length})</a>`).join('')}</nav>
${blocos.join('\n')}
<p class="sub" style="margin-top:28px">Preços em ${hoje}; vale sempre o preço da página do curso.</p>
<footer>Autor: Augusto Villela. Grupo Villela Stay · <a href="${ACADEMY}/marketplace">Villela Academy</a></footer>
</div>
</body>
</html>
`;
}

(async () => {
  const cursos = [];
  const geradas = [];
  // tudo é lido antes de gravar: falha no meio não deixa o índice pela metade
  for (const c of CATALOGO.cursos) {
    const dado = await ler(c);
    dado.arquivo = FEITAS_A_MAO[c.slug] || c.slug;
    cursos.push(dado);
  }
  for (const c of cursos) {
    if (FEITAS_A_MAO[c.slug]) continue;
    fs.writeFileSync(path.join(DIR, `${c.arquivo}.html`), pagina(c), 'utf8');
    geradas.push(c.slug);
  }
  fs.writeFileSync(path.join(DIR, 'index.html'), indice(cursos), 'utf8');
  console.log(`índice com ${cursos.length} cursos; ${geradas.length} páginas geradas`);
  const titulos = new Set(cursos.flatMap(c => c.secoes.map(s => s.titulo)));
  console.log('seções encontradas:', [...titulos].join(' | '));
  const semCurriculo = cursos.filter(c => !c.secoes.some(s => s.titulo === 'Conteúdo do curso')).map(c => c.slug);
  if (semCurriculo.length) console.log('sem "Conteúdo do curso":', semCurriculo.join(', '));
})().catch(e => { console.error(e.message); process.exit(1); });
