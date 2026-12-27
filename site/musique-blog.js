// Blog Musique: séries GRATUITAS de Augusto Villela (textos abertos).
//
// Diferente das séries de curso (camada pública + camada protegida "Para aplicar hoje"),
// aqui o texto do capítulo é público. Decisão do Augusto: o blog tem os textos gratuitos;
// a versão completa (livro, videoaulas, ferramentas de música e os outros instrumentos)
// fica no Musique.
//
// Entrada: content/musique-<instrumento>/NN-*.html (META + corpo HTML), gerados por
// dados/music/colecao/gerar_blog_musica.py e copiados por exportar_site.py --gratuito.
// O estilo do livro vem de content/musique-blog/estilo-livro.css (o mesmo do PDF), escopado aqui.
//
// Saída para o build.js (chamada dentro do laço de idiomas, só em PT):
//   paths  -> rotas do sitemap
//   llms   -> seção do llms.txt
//   cards  -> cards da série no hub /blog.html

'use strict';

const fs = require('fs');
const path = require('path');

const MUSIQUE = 'https://musique.villelastay.com.br';

// Ordem do hub = ordem pedida pelo Augusto. `curso` é a página do curso no Musique.
const SERIES = [
  { instr: 'teoria', nome: 'Teoria musical', livro: 'Teoria Musical do Zero ao Avançado', curso: '/music/curso/teoria' },
  { instr: 'violao', nome: 'Violão', livro: 'Violão do Zero ao Avançado', curso: '/music/curso-violao' },
  { instr: 'guitarra', nome: 'Guitarra', livro: 'Guitarra do Zero ao Avançado', curso: '/music/curso/guitarra' },
  { instr: 'bateria', nome: 'Bateria', livro: 'Bateria do Zero ao Avançado', curso: '/music/curso/bateria' },
  { instr: 'piano', nome: 'Piano', livro: 'Piano do Zero ao Avançado', curso: '/music/curso/piano' },
  { instr: 'contrabaixo', nome: 'Contrabaixo', livro: 'Contrabaixo do Zero ao Avançado', curso: '/music/curso/contrabaixo' },
  { instr: 'cavaquinho', nome: 'Cavaquinho', livro: 'Cavaquinho do Zero ao Avançado', curso: '/music/curso/cavaquinho' },
  { instr: 'ukulele', nome: 'Ukulele', livro: 'Ukulele: do Zero ao Avançado', curso: '/music/curso/ukulele' },
  { instr: 'bandolim', nome: 'Bandolim', livro: 'Bandolim do Zero ao Avançado', curso: '/music/curso/bandolim' },
];

// Estilo próprio das páginas (o do livro entra escopado em .mus-corpo, em cima disto).
const CSS_BLOG = `
.mus{max-width:780px;margin:0 auto;padding:24px 18px 56px;color:#1d2433;font-family:Inter,system-ui,sans-serif;line-height:1.6}
.mus-trilha{font-size:.9rem;color:#5b6474;margin-bottom:10px}
.mus-trilha a{color:#1B2A4A}
.mus h1{font-size:2rem;line-height:1.2;color:#1B2A4A;margin:.2em 0 .3em}
.mus-sub{font-size:1.1rem;color:#3d4556;margin:0 0 .6em}
.mus-info{font-size:.9rem;color:#5b6474;display:flex;flex-wrap:wrap;gap:4px 16px;margin:0}
.mus-resumo,.mus-indice,.mus-cta{background:#f4f6fa;border-left:4px solid #1B2A4A;border-radius:6px;padding:14px 18px;margin:22px 0}
.mus-resumo h2,.mus-indice h2,.mus-cta h2{font-size:1.05rem;margin:0 0 8px;color:#1B2A4A}
.mus-resumo ul,.mus-resumo ol{margin:0;padding-left:20px}
.mus-indice ol{margin:0;padding-left:20px;columns:2}
.mus-indice a{color:#1B2A4A}
.mus-cta p{margin:0 0 10px}
.mus-btn{display:inline-block;background:#1B2A4A;color:#fff;padding:10px 16px;border-radius:6px;text-decoration:none;font-weight:600}
.mus-corpo{margin-top:24px;text-align:left}
.mus-corpo h2{color:#1B2A4A;font-family:Inter,system-ui,sans-serif;font-size:1.4rem;margin:1.8em 0 .5em;scroll-margin-top:90px}
.mus-corpo svg{max-width:100%;height:auto}
.mus-irmaos{display:grid;grid-template-columns:1fr 1fr 1fr;gap:12px;margin:32px 0 20px}
.mus-irmao{border:1px solid #d7dde8;border-radius:8px;padding:12px;text-decoration:none;color:#1B2A4A;display:flex;flex-direction:column;gap:2px}
.mus-irmao .rot{font-size:.8rem;color:#5b6474}
.mus-irmao .tit{font-weight:600;font-size:.95rem}
.mus-rodape{font-size:.85rem;color:#5b6474;border-top:1px solid #e3e7ef;padding-top:14px}
.mus-lista{margin:26px 0}
.mus-lista h2{font-size:1.2rem;color:#1B2A4A;margin:0 0 8px}
.mus-lista ol{list-style:none;margin:0;padding:0}
.mus-lista li{border-bottom:1px solid #eef1f6;padding:10px 0}
.mus-lista li a{color:#1d2433;text-decoration:none;font-weight:600}
.mus-lista .num{color:#1B2A4A;margin-right:6px}
.mus-lista .min{font-size:.85rem;color:#5b6474;margin-left:8px}
.mus-lista li p{margin:4px 0 0;font-size:.95rem;color:#3d4556}
@media (max-width:600px){.mus-irmaos{grid-template-columns:1fr}.mus-indice ol{columns:1}.mus h1{font-size:1.6rem}}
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

// Coloca id em cada <h2> (âncora do "Neste capítulo") e devolve a lista de seções.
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

function ctaCurso(s) {
  return `<aside class="mus-cta"><h2>A versão completa está no Musique</h2>
    <p>Este texto é gratuito. O curso completo, no Musique, reúne o livro, as videoaulas, as ferramentas de música e os outros instrumentos.</p>
    <a class="mus-btn" href="${MUSIQUE}${s.curso}">Conhecer o curso de ${esc(s.nome)} no Musique</a>
  </aside>`;
}

function gerarBlogMusique({ layout, img, serieImagem, SITE_URL, ORG_ID, outDir, contentDir }) {
  const hoje = new Date().toISOString().slice(0, 10);
  const linkCss = '<link rel="stylesheet" href="/musique-blog.css">';

  const origemCss = path.join(contentDir, 'musique-blog', 'estilo-livro.css');
  if (!fs.existsSync(origemCss)) throw new Error('[musique] falta content/musique-blog/estilo-livro.css (rode exportar_site.py --gratuito)');
  fs.writeFileSync(path.join(outDir, 'musique-blog.css'), `${escoparCss(fs.readFileSync(origemCss, 'utf8'))}\n${CSS_BLOG}`);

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

    // Página de cada capítulo
    artigos.forEach((a, i) => {
      const ant = artigos[i - 1];
      const prox = artigos[i + 1];
      const url = `${SITE_URL}${a.caminho}`;
      const resumo = a.meta.resumo_html
        ? `<aside class="mus-resumo"><h2>Objetivos deste capítulo</h2>${a.meta.resumo_html}</aside>`
        : '';
      const indice = a.secoes.length
        ? `<nav class="mus-indice" aria-label="Neste capítulo"><h2>Neste capítulo</h2><ol>${a.secoes.map(t => `<li><a href="#${t.id}">${esc(t.texto)}</a></li>`).join('')}</ol></nav>`
        : '';
      const irmaos = `<nav class="mus-irmaos" aria-label="Capítulos">
    ${ant ? `<a class="mus-irmao" href="${ant.caminho}"><span class="rot">← Capítulo ${ant.n}</span><span class="tit">${esc(ant.tituloTexto)}</span></a>` : '<span></span>'}
    <a class="mus-irmao" href="/${slug}/"><span class="rot">☰ Índice</span><span class="tit">Todos os ${total} capítulos</span></a>
    ${prox ? `<a class="mus-irmao" href="${prox.caminho}"><span class="rot">Capítulo ${prox.n} →</span><span class="tit">${esc(prox.tituloTexto)}</span></a>` : '<span></span>'}
  </nav>`;
      const corpo = `
<article class="mus">
  <header class="mus-cab">
    <nav class="mus-trilha" aria-label="Trilha"><a href="/blog.html">Blog</a> › <a href="/${slug}/">${esc(s.livro)}</a> › Capítulo ${a.n} de ${total}</nav>
    <h1>${a.meta.titulo}</h1>
    ${a.meta.subtitulo ? `<p class="mus-sub">${a.meta.subtitulo}</p>` : ''}
    <p class="mus-info">${a.meta.meta || ''}</p>
  </header>
  ${resumo}
  ${indice}
  <div class="mus-corpo">${a.corpoHtml}</div>
  ${ctaCurso(s)}
  ${irmaos}
  <footer class="mus-rodape">Texto gratuito do livro <strong>${esc(s.livro)}</strong>, de Augusto Villela. Conteúdo educacional: não habilita profissionalmente.</footer>
</article>`;
      const lds = [{
        '@context': 'https://schema.org', '@type': 'BlogPosting', headline: a.tituloTexto, description: a.descricao,
        ...serieImagem(slug).ld, abstract: a.subtituloTexto, url, mainEntityOfPage: url, inLanguage: 'pt-BR',
        datePublished: hoje, dateModified: hoje,
        author: { '@type': 'Person', name: 'Augusto Villela' }, publisher: { '@id': ORG_ID },
        isPartOf: { '@type': 'Blog', '@id': `${SITE_URL}/${slug}/#serie` }, articleSection: s.nome,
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

    // Índice da série, agrupado pelas partes do livro
    const partes = [];
    for (const a of artigos) {
      let p = partes.find(x => x.nome === a.parte);
      if (!p) { p = { nome: a.parte, caps: [] }; partes.push(p); }
      p.caps.push(a);
    }
    const hubCorpo = `
<div class="mus">
  <nav class="mus-trilha" aria-label="Trilha"><a href="/blog.html">Blog</a> › <span>${esc(s.livro)}</span></nav>
  <h1>${esc(s.livro)}</h1>
  <p class="mus-sub">${total} capítulos do livro, de graça, na ordem do livro.</p>
  ${ctaCurso(s)}
  ${partes.map(p => `<section class="mus-lista"><h2>${esc(p.nome)}</h2><ol>${p.caps.map(a => `<li><a href="${a.caminho}"><span class="num">${a.n}</span>${esc(a.tituloTexto)}</a><span class="min">${a.min} min</span><p>${esc(a.descricao)}</p></li>`).join('')}</ol></section>`).join('')}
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
      <p>${total} capítulos do livro, de graça. A versão completa, com videoaulas e ferramentas, está no Musique.</p>
      <span class="blog-card-leia">Ver os ${total} capítulos →</span>
    </div>
  </a>`);

    llms.push(`## Blog gratuito: ${s.livro} (${total} capítulos, em português)
${s.nome}: os textos do livro ${s.livro}, de graça no blog. A versão completa, com videoaulas, ferramentas e os outros instrumentos, fica no Musique: ${MUSIQUE}${s.curso}
Índice da série: ${SITE_URL}/${slug}/
${artigos.map(a => `- [Capítulo ${a.n}: ${a.tituloTexto}](${SITE_URL}${a.caminho}): ${a.descricao}`).join('\n')}
`);
  }

  console.log(`[musique] blog gratuito: ${cards.length} série(s), ${totalCapitulos} capítulo(s), ${paths.length} rota(s)`);
  return { paths, llms: llms.join('\n'), cards };
}

module.exports = { gerarBlogMusique, SERIES, escoparCss };
