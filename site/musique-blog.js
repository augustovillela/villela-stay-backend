// Blog Musique: séries GRATUITAS de Augusto Villela (textos abertos).
//
// Mesmo desenho das séries de Conexões de Sucesso (hub com faixa de anúncios e cards por parte;
// capítulo com resumo, "Neste capítulo", corpo, faixa de anúncios, navegação e sumário), mas sem a
// camada protegida: o texto do capítulo é público. Decisão do Augusto: o blog tem os textos de graça;
// o livro (Livraria), o curso (Villela Academy) e o Musique são as propagandas de cada página.
//
// Entrada: content/musique-<instrumento>/NN-*.html (META + corpo HTML), gerados por
// dados/music/colecao/gerar_blog_musica.py e copiados por exportar_site.py --gratuito.
// Estilo: content/musique-blog/artigo.css (o desenho de Conexões de Sucesso) + o CSS do livro
// (content/musique-blog/estilo-livro.css), este último escopado em .mus-corpo.
//
// Saída para o build.js (chamada dentro do laço de idiomas, só em PT):
//   paths  -> rotas do sitemap
//   llms   -> seção do llms.txt
//   cards  -> cards da série no hub /blog.html

'use strict';

const fs = require('fs');
const path = require('path');

const MUSIQUE = 'https://musique.villelastay.com.br';
const LIVRARIA = 'https://livros.villelastay.com.br/livros';
const ACADEMIA = 'https://academia.villelastay.com.br/academy/cursos';
const UTM = 'utm_source=villelastay&utm_medium=blog-musica';

// Ordem do hub = ordem pedida pelo Augusto. Os slugs e títulos são os das páginas no ar
// (Livraria e Villela Academy, conferidos em 27/12/2026).
const SERIES = [
  { instr: 'teoria', nome: 'Teoria musical', livro: 'Teoria Musical: do Zero ao Avançado', livroSlug: 'teoria-musical-do-zero-ao-avancado', academiaSlug: 'teoria-musical-do-zero-ao-avancado' },
  { instr: 'violao', nome: 'Violão', livro: 'Violão: do Zero ao Avançado', livroSlug: 'violao-do-zero-ao-avancado', academiaSlug: 'violao-do-zero-ao-avancado' },
  { instr: 'guitarra', nome: 'Guitarra', livro: 'Guitarra: do Zero ao Avançado', livroSlug: 'guitarra-do-zero-ao-avancado', academiaSlug: 'guitarra-do-zero-ao-avancado' },
  { instr: 'bateria', nome: 'Bateria', livro: 'Bateria: do Zero ao Avançado', livroSlug: 'bateria-do-zero-ao-avancado', academiaSlug: 'bateria-do-zero-ao-avancado' },
  { instr: 'piano', nome: 'Piano', livro: 'Piano: do Zero ao Avançado', livroSlug: 'piano-do-zero-ao-avancado', academiaSlug: 'piano-do-zero-ao-avancado' },
  { instr: 'contrabaixo', nome: 'Contrabaixo', livro: 'Contrabaixo Elétrico: do Zero ao Avançado', livroSlug: 'contrabaixo-eletrico', academiaSlug: 'contrabaixo-eletrico-do-zero-ao-avancado' },
  { instr: 'cavaquinho', nome: 'Cavaquinho', livro: 'Cavaquinho: do Zero ao Avançado', livroSlug: 'cavaquinho-do-zero-ao-avancado', academiaSlug: 'cavaquinho-do-zero-ao-avancado' },
  { instr: 'ukulele', nome: 'Ukulele', livro: 'Ukulele: do Zero ao Avançado', livroSlug: 'ukulele-do-zero-ao-avancado', academiaSlug: 'ukulele-do-zero-ao-avancado' },
  { instr: 'bandolim', nome: 'Bandolim', livro: 'Bandolim Brasileiro: do Zero ao Avançado', livroSlug: 'bandolim-brasileiro-do-zero-ao-avancado', academiaSlug: 'bandolim-brasileiro-do-zero-ao-avancado' },
];

// Cores das partes do livro (cada parte ganha uma; repete se houver mais partes que cores).
const CORES = ['#c8623c', '#1f5f6b', '#b7791f', '#6d28d9', '#0f766e', '#be185d'];

// Estilo próprio, por cima do desenho de Conexões: anúncios, cores por parte, sumário colorido.
const CSS_MUSIQUE = `
.cap-ad-livro{background:linear-gradient(135deg,#0f1a2b,#1f3b5c)}
.cap-ad-curso{background:linear-gradient(135deg,#1f5f6b,#0f766e)}
.cap-ad-musique{background:linear-gradient(135deg,#4c1d95,#7c3aed)}
${CORES.map((c, i) => `.mus-k${i}{--c:${c}}`).join('\n')}
.cap-indice a{color:inherit;text-decoration:none}
.cap-indice a:hover{text-decoration:underline}
.mus-card{border-top:4px solid var(--c);background:#fff}
.mus-card .n{color:var(--c);font-weight:700;text-transform:uppercase;letter-spacing:.04em;font-size:13px}
.mus-card:hover{box-shadow:0 8px 22px rgba(15,26,43,.12)}
.cap-faixa.mus-tres{flex-wrap:nowrap}
.cap-faixa.mus-tres .cap-ad{flex:1 1 0;min-width:0;flex-direction:column;align-items:flex-start;gap:8px}
.cap-faixa.mus-tres .cap-ad-btn{white-space:normal}
@media (max-width:760px){.cap-faixa.mus-tres{flex-wrap:wrap}.cap-faixa.mus-tres .cap-ad{flex:1 1 100%}}
.mus-tit{color:var(--c);border-bottom:3px solid var(--c);padding-bottom:6px;margin-top:40px}
.mus-sumario summary{background:linear-gradient(90deg,#c8623c,#6d28d9,#0f766e);color:#fff;padding:10px 16px;border-radius:12px;cursor:pointer;font-weight:700;list-style:none}
.mus-sumario summary::-webkit-details-marker{display:none}
.mus-sumario-parte{margin:14px 0 0;padding:10px 14px;border-left:5px solid var(--c);background:#fff;border-radius:10px}
.mus-sumario-parte h3{margin:0 0 6px;font:700 16px/1.3 Fredoka,Inter,sans-serif;color:var(--c)}
.mus-sumario li b{display:inline-block;min-width:30px;text-align:center;border-radius:999px;background:var(--c);color:#fff;font-size:13px;padding:1px 6px;margin-right:6px}
.mus-sumario li.aqui a{font-weight:700}
.mus-sumario li.aqui b{box-shadow:0 0 0 3px rgba(15,26,43,.25)}
.cap-sumario-lista{list-style:none;margin:0;padding:0}
.cap-sumario-lista li{padding:4px 0}
.cap-sumario-lista a{color:#1c1a17;text-decoration:none}
.cap-sumario-lista a:hover{text-decoration:underline}
@media (min-width:700px){.mus-sumario-lista{columns:2}}
`;

const ENTS = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ldquo: '\u201c', rdquo: '\u201d', lsquo: '\u2018', rsquo: '\u2019', mdash: '\u2014', ndash: '\u2013', hellip: '\u2026' };

function destexto(s) {
  return String(s)
    .replace(/<[^>]+>/g, '')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, n) => (ENTS[n.toLowerCase()] !== undefined ? ENTS[n.toLowerCase()] : m));
}

const esc = s => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

function lerCapitulos(dir, instr) {
  return fs.readdirSync(dir)
    .filter(f => /^\d\d-.+\.html$/.test(f))
    .sort()
    .map(f => {
      const raw = fs.readFileSync(path.join(dir, f), 'utf8');
      const m = raw.match(/^<!--META (.*?) -->/);
      if (!m) throw new Error(`[musique-${instr}] META ausente em ${f}`);
      const meta = JSON.parse(m[1]);
      if (meta.gratuito !== true) throw new Error(`[musique-${instr}] ${f} não está marcado como gratuito`);
      if (String(meta.aplicar_html || '').trim()) throw new Error(`[musique-${instr}] ${f} traz "aplicar_html": série gratuita não tem camada protegida`);
      const corpo = raw.replace(/^<!--META .*? -->\r?\n?/, '');
      const metaHtml = meta.meta || '';
      return {
        chave: f.replace(/\.html$/, ''),
        n: parseInt(meta.modulo, 10) || 0,
        meta,
        corpo,
        parte: ((metaHtml.match(/Parte ([^<]+)/) || [])[1] || 'Capítulos').trim(),
        min: parseInt((metaHtml.match(/Leitura de (\d+) min/) || [])[1], 10) || 10,
      };
    });
}

// Coloca id em cada <h2> (âncora do "Neste capítulo" e do sumário) e devolve a lista de seções.
function comIdsNasSecoes(corpo) {
  const secoes = [];
  const html = corpo.replace(/<h2(\s[^>]*)?>([\s\S]*?)<\/h2>/g, (m, attrs, inner) => {
    const id = `sec-${secoes.length + 1}`;
    secoes.push({ id, texto: destexto(inner).replace(/\s+/g, ' ').trim() });
    return `<h2 id="${id}"${attrs || ''}>${inner}</h2>`;
  });
  return { html, secoes };
}

// Tira @font-face e @page (com o que estiver dentro): na web a fonte vem do site e a página não é impressa.
function removerAtRules(css) {
  let out = '';
  let i = 0;
  while (i < css.length) {
    const at = css.indexOf('@', i);
    if (at < 0) { out += css.slice(i); break; }
    out += css.slice(i, at);
    const fim = css.indexOf('{', at);
    const ponto = css.indexOf(';', at);
    if (fim < 0 || (ponto >= 0 && ponto < fim)) { i = (ponto >= 0 ? ponto : css.length) + 1; continue; }
    let prof = 0;
    let j = fim;
    for (; j < css.length; j++) {
      if (css[j] === '{') prof++;
      else if (css[j] === '}' && --prof === 0) break;
    }
    i = j + 1;
  }
  return out;
}

// Prefixa cada seletor com .mus-corpo, para o CSS do livro não vazar para o resto do site.
function escoparCss(css) {
  const semComentario = css.replace(/\/\*[\s\S]*?\*\//g, '');
  return removerAtRules(semComentario).replace(/([^{}]+)\{([^{}]*)\}/g, (m, seletores, corpo) => {
    const lista = seletores.split(',').map(s => s.trim()).filter(Boolean).map(s => (
      (s === ':root' || s === 'html' || s === 'body') ? '.mus-corpo' : `.mus-corpo ${s}`
    ));
    return `${lista.join(', ')}{${corpo}}`;
  });
}

// Anúncios: o mesmo formato (cap-ad) das séries de Conexões de Sucesso.
function anuncioLivro(s, min) {
  return `<a class="cap-ad cap-ad-livro${min ? ' cap-ad-min' : ''}" href="${LIVRARIA}/${s.livroSlug}?${UTM}" target="_blank" rel="noopener">
          <span class="cap-ad-icone">📘</span>
          <span class="cap-ad-txt"><strong>Livro ${esc(s.livro)}</strong><span>O livro completo, em PDF e impresso, com o mesmo texto deste blog e as mesmas figuras.</span></span>
          <span class="cap-ad-btn">Ver na Livraria →</span></a>`;
}

function anuncioCurso(s, min, total) {
  return `<a class="cap-ad cap-ad-curso${min ? ' cap-ad-min' : ''}" href="${ACADEMIA}/${s.academiaSlug}?${UTM}" target="_blank" rel="noopener">
          <span class="cap-ad-icone">🎓</span>
          <span class="cap-ad-txt"><strong>${esc(s.livro)}</strong><span>Curso na Villela Academy: ${total} capítulos, cada um com exercícios e plano de prática.</span></span>
          <span class="cap-ad-btn">Ver o curso →</span></a>`;
}

function anuncioMusique(min) {
  return `<a class="cap-ad cap-ad-musique${min ? ' cap-ad-min' : ''}" href="${MUSIQUE}/music?${UTM}" target="_blank" rel="noopener">
          <span class="cap-ad-icone">🎵</span>
          <span class="cap-ad-txt"><strong>Musique: academia musical e sala de prática</strong><span>Trilhas de exercícios, livros, cifras e ferramentas gratuitas, para violão, guitarra, bateria, piano e outros instrumentos.</span></span>
          <span class="cap-ad-btn">Conhecer o Musique →</span></a>`;
}

const faixaAnuncios = (s, total) => `<div class="cap-faixa mus-tres">${anuncioLivro(s, true)}${anuncioCurso(s, true, total)}${anuncioMusique(true)}</div>`;

// Card de capítulo, no mesmo formato dos cards de Conexões de Sucesso, com a cor da parte.
const cardCapitulo = a => `<a class="cap-card mus-card mus-k${a.k}" href="${a.caminho}">
        <span class="n">Capítulo ${a.n}</span>
        <h3>${esc(a.tituloTexto)}</h3>
        <p>${esc(a.descricao)}</p>
        <span class="min">Leitura de ${a.min} min</span>
      </a>`;

// Sumário colorido: um bloco por parte, com a cor da parte e o capítulo atual destacado.
function sumario(partes, atual) {
  return `<details class="cap-sumario mus-sumario">
    <summary>Ir direto para outro capítulo</summary>
    ${partes.map(p => `<div class="mus-sumario-parte mus-k${p.k}"><h3>${esc(p.nome)}</h3><ol class="cap-sumario-lista mus-sumario-lista">${p.caps.map(o => `<li${o === atual ? ' class="aqui"' : ''}><a href="${o.caminho}"><b>${o.n}</b><span class="tx">${esc(o.tituloTexto)}</span></a></li>`).join('')}</ol></div>`).join('')}
  </details>`;
}

function gerarBlogMusique({ layout, img, serieImagem, SITE_URL, ORG_ID, outDir, contentDir, capCss, capHoje }) {
  const hoje = capHoje || new Date().toISOString().slice(0, 10);
  const linkCss = '<link rel="stylesheet" href="/musique-blog.css">';

  const origemLivro = path.join(contentDir, 'musique-blog', 'estilo-livro.css');
  const origemArtigo = path.join(contentDir, 'musique-blog', 'artigo.css');
  for (const f of [origemLivro, origemArtigo]) {
    if (!fs.existsSync(f)) throw new Error(`[musique] falta ${f} (rode exportar_site.py --gratuito)`);
  }
  // @import precisa vir no topo da folha: tira do desenho de Conexões e põe na frente.
  const artigo = fs.readFileSync(origemArtigo, 'utf8');
  const imports = (artigo.match(/^@import url\([^)]*\);/gm) || []).join('\n');
  const artigoSemImport = artigo.replace(/^@import url\([^)]*\);/gm, '');
  fs.writeFileSync(path.join(outDir, 'musique-blog.css'), [
    imports,
    escoparCss(fs.readFileSync(origemLivro, 'utf8')), // CSS do livro, só dentro de .mus-corpo
    artigoSemImport,                                  // desenho de Conexões de Sucesso
    capCss || '',                                     // classes compartilhadas (cap-*)
    CSS_MUSIQUE,
  ].join('\n'));

  const paths = [];
  const llms = [];
  const cards = [];
  let totalCapitulos = 0;

  for (const s of SERIES) {
    const slug = `musique-${s.instr}`;
    const dir = path.join(contentDir, slug);
    if (!fs.existsSync(dir)) {
      console.warn(`[musique] sem ${dir}: a série ${s.instr} fica de fora deste build`);
      continue;
    }
    const caps = lerCapitulos(dir, s.instr);
    if (!caps.length) throw new Error(`[musique] ${slug} sem capítulos`);
    const total = caps.length;
    totalCapitulos += total;

    const artigos = caps.map(c => {
      const { html, secoes } = comIdsNasSecoes(c.corpo);
      return {
        ...c,
        slug: `${slug}-${c.chave}`,
        caminho: `/blog/${slug}-${c.chave}.html`,
        corpoHtml: html,
        secoes,
        tituloTexto: destexto(c.meta.titulo),
        subtituloTexto: destexto(c.meta.subtitulo || ''),
        descricao: destexto(c.meta.descricao || c.meta.subtitulo || ''),
      };
    });

    // Partes do livro, cada uma com uma cor (usada nos cards, no sumário e nos títulos do hub).
    const partes = [];
    for (const a of artigos) {
      let p = partes.find(x => x.nome === a.parte);
      if (!p) { p = { nome: a.parte, caps: [], k: partes.length % CORES.length }; partes.push(p); }
      p.caps.push(a);
      a.k = p.k;
    }

    // Página de cada capítulo
    artigos.forEach((a, i) => {
      const ant = artigos[i - 1];
      const prox = artigos[i + 1];
      const url = `${SITE_URL}${a.caminho}`;
      const resumo = a.meta.resumo_html
        ? `<div class="cap-resumo"><h2>Objetivos deste capítulo</h2>${a.meta.resumo_html}</div>`
        : '';
      const indice = a.secoes.length
        ? `<div class="cap-indice"><h2>Neste capítulo</h2><ol>${a.secoes.map(t => `<li><a href="#${t.id}">${esc(t.texto)}</a></li>`).join('')}</ol></div>`
        : '';
      const irmaos = `<nav class="cap-irmaos" aria-label="Outros capítulos">
    ${ant ? `<a class="cap-irmao cap-irmao-ant" href="${ant.caminho}"><span class="rot">← Capítulo ${ant.n}</span><span class="tit">${esc(ant.tituloTexto)}</span></a>` : '<span class="cap-irmao cap-irmao-vazio"></span>'}
    <a class="cap-irmao cap-irmao-indice" href="/${slug}/"><span class="rot">☰ Índice</span><span class="tit">Os ${total} capítulos</span></a>
    ${prox ? `<a class="cap-irmao cap-irmao-prox" href="${prox.caminho}"><span class="rot">Capítulo ${prox.n} →</span><span class="tit">${esc(prox.tituloTexto)}</span></a>` : '<span class="cap-irmao cap-irmao-vazio"></span>'}
  </nav>`;
      const corpo = `
<div class="cap cap-artigo">
  <header class="cap-hero"><div class="in">
    <nav class="cap-trilha" aria-label="Trilha"><a href="/blog.html">Blog</a> <span aria-hidden="true">›</span> <a href="/${slug}/">${esc(s.livro)}</a> <span aria-hidden="true">›</span> Capítulo ${a.n} de ${total}</nav>
    <h1>${a.meta.titulo}</h1>
    ${a.meta.subtitulo ? `<p class="sub">${a.meta.subtitulo}</p>` : ''}
    <div class="meta">${a.meta.meta || ''}</div>
  </div></header>
  ${faixaAnuncios(s, total)}
  <section class="cap-publico">
    ${resumo}
    ${indice}
  </section>
  <div class="cap-corpo mus-corpo">${a.corpoHtml}</div>
  ${faixaAnuncios(s, total)}
  ${irmaos}
  ${sumario(partes, a)}
  <p class="cap-aviso">Texto gratuito do livro <strong>${esc(s.livro)}</strong>, de Augusto Villela. Conteúdo educacional: não habilita profissionalmente.</p>
</div>`;
      const lds = [{
        '@context': 'https://schema.org', '@type': 'BlogPosting', headline: a.tituloTexto, description: a.descricao,
        ...serieImagem(slug).ld, abstract: a.subtituloTexto, url, mainEntityOfPage: url, inLanguage: 'pt-BR',
        datePublished: hoje, dateModified: hoje,
        author: { '@type': 'Person', name: 'Augusto Villela' }, publisher: { '@id': ORG_ID },
        isPartOf: { '@type': 'Blog', '@id': `${SITE_URL}/${slug}/#serie` }, articleSection: s.nome,
        isBasedOn: { '@type': 'Book', name: s.livro, author: { '@type': 'Person', name: 'Augusto Villela' }, url: `${LIVRARIA}/${s.livroSlug}` },
      }, {
        '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Início', item: SITE_URL },
          { '@type': 'ListItem', position: 2, name: 'Blog', item: `${SITE_URL}/blog.html` },
          { '@type': 'ListItem', position: 3, name: s.livro, item: `${SITE_URL}/${slug}/` },
          { '@type': 'ListItem', position: 4, name: a.tituloTexto, item: url },
        ],
      }];
      const html = layout(`${a.tituloTexto} · ${s.livro}`, a.descricao, corpo, {
        caminho: a.caminho, semIdiomas: true, ogType: 'article', ...serieImagem(slug).og,
        extraHead: linkCss + lds.map(l => `<script type="application/ld+json">${JSON.stringify(l)}</script>`).join(''),
      });
      fs.writeFileSync(path.join(outDir, 'blog', `${a.slug}.html`), html);
      paths.push(a.caminho);
    });

    // Hub da série: faixa de anúncios, cards por parte (cores), faixa do Musique
    const hubCorpo = `
<div class="cap cap-hub">
  <section class="cap-hub-hero"><h1>${esc(s.livro)} <span style="display:block;font-size:.5em;font-weight:500;margin-top:8px">Blog gratuito</span></h1>
    <p>${total} capítulos do livro, de graça, na ordem do livro. Os textos são os mesmos do livro. Para estudar com exercícios guiados, há o curso na Villela Academy; para as ferramentas e os outros instrumentos, o Musique.</p>
  </section>
  ${faixaAnuncios(s, total)}
  ${partes.map(p => `<h2 class="cap-secao-tit mus-tit mus-k${p.k}">${esc(p.nome)}</h2><div class="cap-grade">${p.caps.map(cardCapitulo).join('')}</div>`).join('')}
  ${faixaAnuncios(s, total)}
</div>`;
    const hubLd = [{
      '@context': 'https://schema.org', '@type': 'Blog', '@id': `${SITE_URL}/${slug}/#serie`,
      name: s.livro, url: `${SITE_URL}/${slug}/`, inLanguage: 'pt-BR', publisher: { '@id': ORG_ID },
    }, {
      '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Início', item: SITE_URL },
        { '@type': 'ListItem', position: 2, name: 'Blog', item: `${SITE_URL}/blog.html` },
        { '@type': 'ListItem', position: 3, name: s.livro, item: `${SITE_URL}/${slug}/` },
      ],
    }];
    fs.mkdirSync(path.join(outDir, slug), { recursive: true });
    fs.writeFileSync(path.join(outDir, slug, 'index.html'), layout(`${s.livro} · Blog gratuito`, `${total} capítulos gratuitos do livro ${s.livro}, de Augusto Villela.`, hubCorpo, {
      caminho: `/${slug}/`, semIdiomas: true, ...serieImagem(slug).og,
      extraHead: linkCss + hubLd.map(l => `<script type="application/ld+json">${JSON.stringify(l)}</script>`).join(''),
    }));
    paths.push(`/${slug}/`);

    // Card da série no /blog.html
    cards.push(`
  <a class="blog-card blog-card-serie" href="/${slug}/">
    <div class="blog-card-img">${img(`/blog-img/${slug}-1.jpg`, { alt: `Capa do livro ${s.livro}, de Augusto Villela`, width: 1600, height: 900, sizes: '(max-width: 700px) 100vw, 50vw' })}</div>
    <div class="blog-card-info">
      <span class="tema-tag tema-chatgpt">🎵 Série · Música</span>
      <h3>${esc(s.livro)}</h3>
      <p>${total} capítulos do livro, de graça. O curso na Villela Academy e o Musique estão nas propagandas de cada capítulo.</p>
      <span class="blog-card-leia">Ver os ${total} capítulos →</span>
    </div>
  </a>`);

    llms.push(`## Blog gratuito: ${s.livro} (${total} capítulos, em português)
${s.nome}: os textos do livro ${s.livro}, de graça no blog.
Livro completo (PDF e impresso): ${LIVRARIA}/${s.livroSlug}
Curso na Villela Academy: ${ACADEMIA}/${s.academiaSlug}
Musique (academia musical, ferramentas e os outros instrumentos): ${MUSIQUE}/music
Índice da série: ${SITE_URL}/${slug}/
${artigos.map(a => `- [Capítulo ${a.n}: ${a.tituloTexto}](${SITE_URL}${a.caminho}): ${a.descricao}`).join('\n')}
`);
  }

  console.log(`[musique] blog gratuito: ${cards.length} série(s), ${totalCapitulos} capítulo(s), ${paths.length} rota(s)`);
  return { paths, llms: llms.join('\n'), cards };
}

module.exports = { gerarBlogMusique, SERIES, escoparCss };
