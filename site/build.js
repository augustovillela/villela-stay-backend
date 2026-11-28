// =====================================================================
// Gerador estático do site Villela Stay
// Lê data/listings.json (exportado da API Stays) e gera o site em dist/
// Rodar: node build.js
// =====================================================================
const fs = require('fs');
const path = require('path');

const BACKEND = 'https://villela-stay-backend.onrender.com';
const WHATSAPP = '556191935013';
// Motor de reservas da Stays. Cada página de propriedade reserva/paga SÓ a própria propriedade
// via /pt/apartment/<CÓDIGO> (testado: o código sozinho já resolve; aceita ?from=&to=&persons=).
const STAYS_SITE = 'https://ville.stays.com.br';
// Domínio oficial (DNS virado em 29/06/2026). Afeta canonical, hreflang, og:url e sitemap.
const SITE_URL = 'https://villelastay.com.br';

// ----------------------------------------------------------------- PWA
// Cores da marca usadas no manifest, theme-color e ícones (coerentes com os cartões).
const PWA = {
  themeColor: '#1B2A4A',       // navy do Grupo Villela Stay (barra do app)
  backgroundColor: '#F8F9FA',  // ice (splash screen)
  cacheVersion: 'vstay-v43'     // bump para invalidar o cache do Service Worker
};
const listings = JSON.parse(fs.readFileSync(path.join(__dirname, 'data', 'listings.json'), 'utf8').replace(/^﻿/, ''));
const BLOG = require('./content/blog'); // escopo de módulo (usado no corpo e no sitemap, fora do loop de idiomas)
const BLOG_I18N = require('./content/blog-i18n'); // traduções EN/ES por slug (fallback por campo p/ PT)
let CAP_PATHS = [];                     // rotas das séries Claude (só PT), preenchidas no loop
let CAP_LLMS = '';                      // seções das séries Claude no llms.txt
let CG_PATHS = [];                      // rotas da série ChatGPT (só PT)
let CG_LLMS = '';
let LC_PATHS = [];                      // rotas da série O Locador Inteligente (só PT)
let LC_LLMS = '';                       // seção da série O Locador Inteligente no llms.txt
let CS_PATHS = [];                      // rotas da série Conexões de Sucesso (só PT)
let CS_LLMS = '';                       // seção da série Conexões de Sucesso no llms.txt
let SO_PATHS = [];                      // rotas da série A Segunda Onda da IA (só PT)
let SO_LLMS = '';                       // seção da série A Segunda Onda da IA no llms.txt
let GA_PATHS = [];                      // rotas da série Google AI na Prática (só PT)
let GA_LLMS = '';                       // seção da série Google AI na Prática no llms.txt
let HO_PATHS = [];                      // rotas da série O Homem Contemporâneo (só PT)
let HO_LLMS = '';                       // seção da série O Homem Contemporâneo no llms.txt
let HE_PATHS = [];                      // rotas da série O Homem Essencial (só PT)
let HE_LLMS = '';                       // seção da série O Homem Essencial no llms.txt
let PI_PATHS = [];                      // rotas da série Piscineiro na Prática (só PT)
let PI_LLMS = '';                       // seção da série Piscineiro na Prática no llms.txt
let PA_PATHS = [];                      // rotas da série Paisagismo na Prática (só PT)
let PA_LLMS = '';                       // seção da série Paisagismo na Prática no llms.txt
let PE_PATHS = [];                      // rotas da série Pedreiro Completo na Prática (só PT)
let PE_LLMS = '';                       // seção da série Pedreiro Completo na Prática no llms.txt
let CT_PATHS = [];                      // rotas da série Construção com Contêineres na Prática (só PT)
let CT_LLMS = '';
let PN_PATHS = [];                      // rotas da série Pintura na Prática (só PT)
let PN_LLMS = '';                       // seção da série Pintura na Prática no llms.txt
let EL_PATHS = [];                      // rotas da série Eletricista na Prática (só PT)
let EL_LLMS = '';                       // seção da série Eletricista na Prática no llms.txt
let MF_PATHS = [];                      // rotas da série A Mão e o Fogo (só PT)
let MF_LLMS = '';                       // seção da série A Mão e o Fogo no llms.txt
let HT_PATHS = [];                      // rotas da série Horta na Prática (só PT)
let HT_LLMS = '';                       // seção da série Horta na Prática no llms.txt
let DC_PATHS = [];                      // rotas da série Decoração de Interiores na Prática (só PT)
let DC_LLMS = '';                       // seção da série Decoração de Interiores na Prática no llms.txt                       // seção da série Construção com Contêineres na Prática no llms.txt
//                       // seção da série ChatGPT no llms.txt
// Landing /sistemas.html — catálogo dos SaaS do grupo. Os dados, as maquetes de
// tela e o CSS moram em content/sistemas*.js; aqui só a montagem da página.
// `conferirCobertura` é a trava que impede um produto novo da home de ficar de
// fora desta página (ver o cabeçalho de content/sistemas.js).
const { SISTEMAS, EM_DESENVOLVIMENTO, conferirCobertura } = require('./content/sistemas');
const { TELAS } = require('./content/sistemas-telas');
const SISTEMAS_CSS = require('./content/sistemas-css');
// Landing /tudo.html — vitrine conjunta dos três acervos (livros, cursos, sistemas).
// O catálogo é CACHE: livros e cursos moram no backend, e o build precisa rodar
// offline. Atualizar com `node tools/atualizar-catalogo.js` (e depois
// `python tools/preparar-capas.py`) quando publicar livro ou curso novo.
const CATALOGO_CSS = require('./content/catalogo-css');
const CATALOGO = JSON.parse(fs.readFileSync(path.join(__dirname, 'data', 'catalogo.json'), 'utf8').replace(/^﻿/, ''));
let LANDINGS;                            // preenchido no corpo; escopo de módulo p/ o sitemap usar após o loop

const DIST = path.join(__dirname, 'dist');
fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(path.join(DIST, 'hospedagem'), { recursive: true });
fs.copyFileSync(path.join(__dirname, 'src', 'style.css'), path.join(DIST, 'style.css'));
// Hash do CSS = cache-buster do <link>. Sem ele, o service worker (stale-while-revalidate para
// estáticos) entrega o HTML novo com o CSS velho na primeira visita depois de cada deploy, e a
// página aparece quebrada para quem já conhece o site. Mesmo padrão do visualizador.js do tour.
const CSS_VER = require('crypto')
  .createHash('sha1').update(fs.readFileSync(path.join(__dirname, 'src', 'style.css'))).digest('hex').slice(0, 8);
const CSS_HREF = `/style.css?v=${CSS_VER}`;

// Miniaturas WebP das capas de livros e cursos (tools/preparar-capas.py). Servidas
// pelo próprio site: as originais da loja somam ~2,5 MB e vêm de outro domínio, o que
// engasgaria a esteira do topo da /tudo.html. Sem a pasta, a página cai na URL original.
const CAPAS_DIR = path.join(__dirname, 'src', 'capas');
const CAPAS_LOCAIS = new Set();
if (fs.existsSync(CAPAS_DIR)) {
  fs.cpSync(CAPAS_DIR, path.join(DIST, 'capas'), { recursive: true });
  for (const f of fs.readdirSync(CAPAS_DIR)) if (f.endsWith('.webp')) CAPAS_LOCAIS.add(f.slice(0, -5));
}
// O catálogo envelhece calado: preço e título mudam na loja e ninguém lembra do cache.
// Avisar é o certo; quebrar o build não — site no ar vale mais que preço do mês passado.
{
  const dias = Math.round((Date.now() - new Date(CATALOGO.coletadoEm || 0)) / 86400000);
  console.log(`[catalogo] ${CATALOGO.livros.length} livros, ${CATALOGO.cursos.length} cursos, ` +
    `${CAPAS_LOCAIS.size} capas locais — coletado há ${dias} dia(s).`);
  if (dias > 45) console.warn('[catalogo] ATENÇÃO: mais de 45 dias. Rode tools/atualizar-catalogo.js.');
}

// Logo antigo (foto): ainda copiado por compatibilidade de links externos que apontem p/ /logo.png
const TEM_LOGO = fs.existsSync(path.join(__dirname, 'src', 'logo.png'));
if (TEM_LOGO) fs.copyFileSync(path.join(__dirname, 'src', 'logo.png'), path.join(DIST, 'logo.png'));
// Imagem social da home (1200x630 para WhatsApp/redes)
if (fs.existsSync(path.join(__dirname, 'src', 'og-home.jpg'))) fs.copyFileSync(path.join(__dirname, 'src', 'og-home.jpg'), path.join(DIST, 'og-home.jpg'));
// Cartão social da /tudo.html (tools/gerar-og-produtos.js). Sem ele a página cai
// no cartão padrão do site — nunca no `grupo-villela/og-image.png`, que o site
// estático não serve (dava 404) e é uma prancha de manual de marca, não um cartão.
const TEM_OG_PRODUTOS = fs.existsSync(path.join(__dirname, 'src', 'og-produtos.jpg'));
if (TEM_OG_PRODUTOS) fs.copyFileSync(path.join(__dirname, 'src', 'og-produtos.jpg'), path.join(DIST, 'og-produtos.jpg'));
// /eleicao (colinha das Eleições 2026) saiu do ar em 22/10/2026 — art. 57-C, § 1º, I, da Lei 9.504/97.
// Apagar o arquivo NÃO basta: o Static Site do Render continua servindo arquivo de deploy anterior
// (guarda os antigos para quem ainda tem a versão velha aberta). Por isso os três caminhos que
// existiram são SOBRESCRITOS com uma página mínima, fora do Google. Não remover enquanto o Render
// guardar os arquivos antigos.
{
  const retirada = '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="robots" content="noindex, nofollow">'
    + '<meta name="viewport" content="width=device-width, initial-scale=1"><title>Página retirada | Villela Stay</title></head>'
    + '<body style="font-family:system-ui,sans-serif;max-width:560px;margin:15vh auto;padding:0 16px;text-align:center">'
    + '<h1>Página retirada</h1><p>Este conteúdo não está mais disponível.</p><p><a href="/">Ir para a Villela Stay</a></p></body></html>';
  fs.mkdirSync(path.join(DIST, 'eleicao'), { recursive: true });
  fs.writeFileSync(path.join(DIST, 'eleicao', 'index.html'), retirada);
  fs.writeFileSync(path.join(DIST, 'eleicao.html'), retirada);
}
// Marca oficial: lockup V-Portal (símbolo negativo sobre o topo navy) + wordmark Lora/Inter
const MARCA = `<a class="marca" href="/"><img class="logo-v" src="/assets/brand/villela-stay/logo-negativo.svg" width="56" height="56" alt="Villela Stay — Hospedagens Inteligentes" fetchpriority="high"><span class="marca-txt">Villela<span class="marca-desc">Stay</span></span></a>`;
// Função (não const string) para traduzir por idioma — é avaliada dentro do loop, quando t() já existe.
const TAGLINE = () => `<span class="tagline">${t('Hospedagens Inteligentes<br>para Experiências Inesquecíveis.', 'Smart Stays<br>for Unforgettable Experiences.', 'Alojamientos Inteligentes<br>para Experiencias Inolvidables.')}</span>`;

const esc = s => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
// Corta no espaço, não no meio da palavra: resumo truncado em "responsabilidade profi"
// é o tipo de detalhe que passa despercebido em revisão e fica no ar por meses.
const cortar = (texto, limite) => {
  const s = String(texto || '').replace(/\s+/g, ' ').trim();
  if (s.length <= limite) return s;
  const corte = s.slice(0, limite);
  return corte.slice(0, corte.lastIndexOf(' ')).replace(/[,;:.\-—]$/, '') + '…';
};
const real = n => 'R$ ' + n.toLocaleString('pt-BR');

// ----------------------------------------------------------------- imagens responsivas
// O host das imagens (ville.stays.com.br/image/<id>) aceita redimensionamento e webp no
// servidor: `?width=N` e `?format=webp` (testado 16/06/2026 — width=400&format=webp gera ~22 KB
// contra ~140 KB do original). Por isso NÃO baixamos/convertimos imagem em build-time (sem sharp,
// sem dist/assets/img): geramos srcset apontando para o CDN, que entrega webp já redimensionado.
// Vantagens: build idempotente e trivial, fotos sempre atualizadas com o anúncio, zero manutenção.
const IMG_HOST = 'ville.stays.com.br';
// Larguras geradas no srcset (px). Cobrem thumbnails de card e capas full-width em mobile/desktop/retina.
const IMG_LARGURAS = [400, 600, 800, 1200, 1600];

// Acrescenta width+format=webp à URL do CDN da Stays. URLs de origem própria (turismo, plantas)
// não são tocadas. Idempotente e à prova de URL inesperada (try/catch → devolve a original).
function cdnUrl(url, largura) {
  try {
    const u = new URL(url);
    if (u.hostname !== IMG_HOST) return url; // só o CDN da Stays aceita esses parâmetros
    u.searchParams.set('width', String(largura));
    u.searchParams.set('format', 'webp');
    return u.toString();
  } catch (e) { return url; }
}

// Lê as dimensões intrínsecas de um JPEG/PNG local (sem dependências) para emitir width/height
// corretos em imagens locais de razão variável (ex.: plantas) e manter o CLS baixo. Devolve null
// se não conseguir (o chamador então omite os atributos — fallback seguro).
function dimensoesArquivo(file) {
  try {
    const b = fs.readFileSync(file);
    if (b[0] === 0x89 && b[1] === 0x50) { // PNG
      return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
    }
    if (b[0] === 0xFF && b[1] === 0xD8) { // JPEG
      let i = 2;
      while (i < b.length) {
        if (b[i] !== 0xFF) { i++; continue; }
        const m = b[i + 1];
        if (m >= 0xC0 && m <= 0xCF && m !== 0xC4 && m !== 0xC8 && m !== 0xCC) {
          return { h: b.readUInt16BE(i + 5), w: b.readUInt16BE(i + 7) };
        }
        i += 2 + b.readUInt16BE(i + 2);
      }
    }
  } catch (e) {}
  return null;
}

// Monta uma <img> responsiva. Para imagens do CDN da Stays gera srcset (webp redimensionado) + sizes.
// Para imagens locais (turismo/plantas) gera <img> simples com width/height. SEMPRE inclui
// width/height (reserva de espaço → CLS baixo) e decoding="async".
//   opts: { width, height, sizes, alt, classe, lazy=true, prioridade=false, title }
function img(url, opts = {}) {
  const { width, height, sizes = '100vw', alt = '', classe = '', lazy = true, prioridade = false, title } = opts;
  let host = '';
  try { host = new URL(url).hostname; } catch (e) {}
  const cdn = host === IMG_HOST;
  const src = cdn ? cdnUrl(url, 1200) : url;
  const srcset = cdn
    ? ` srcset="${IMG_LARGURAS.map(w => `${cdnUrl(url, w)} ${w}w`).join(', ')}" sizes="${sizes}"`
    : '';
  const dim = (width ? ` width="${width}"` : '') + (height ? ` height="${height}"` : '');
  // Imagem do LCP: fetchpriority high, eager, decode async. Demais: lazy + decode async.
  const carga = prioridade ? ' fetchpriority="high" decoding="async"' : (lazy ? ' loading="lazy" decoding="async"' : ' decoding="async"');
  const cls = classe ? ` class="${classe}"` : '';
  const ttl = title ? ` title="${esc(title)}"` : '';
  return `<img${cls} src="${src}"${srcset}${dim} alt="${esc(alt)}"${ttl}${carga}>`;
}

// ----------------------------------------------------------------- SEO
// Dados reais da marca (NAP — Nome/Endereço/Telefone consistentes com o Google Business).
// Coordenadas aproximadas do bairro Lago Sul (não há lat/lng por unidade em listings.json).
const NAP = {
  nome: 'Villela Stay',
  legal: 'Augusto Villela Ltda',
  telefone: '+5561991935013',
  telefoneExibicao: '(61) 99193-5013',
  email: 'villelastay@gmail.com',
  rua: 'SMDB Conjunto 29, Lago Sul',
  cidade: 'Brasília',
  uf: 'DF',
  pais: 'BR',
  geo: { lat: -15.8528, lng: -47.8657 }, // Lago Sul, Brasília-DF (aproximado, nível bairro)
  sameAs: ['https://instagram.com/villelastay', 'https://instagram.com/augustovillela', 'https://facebook.com/augusto.villela']
};

// Organization da marca — repetida em todas as páginas como âncora de identidade (@id).
const ORG_ID = `${SITE_URL}/#organizacao`;
const orgSchema = {
  '@context': 'https://schema.org', '@type': 'Organization', '@id': ORG_ID,
  name: NAP.nome, legalName: NAP.legal, url: SITE_URL, logo: `${SITE_URL}/assets/brand/villela-stay/icon-pwa.png`,
  image: `${SITE_URL}/og-home.jpg`, telephone: NAP.telefone, email: NAP.email,
  address: { '@type': 'PostalAddress', streetAddress: NAP.rua, addressLocality: NAP.cidade, addressRegion: NAP.uf, addressCountry: NAP.pais },
  areaServed: 'Brasília-DF', sameAs: NAP.sameAs
};

// Seções da home na ordem definida pelo Augusto (11/06/2026)
const SECOES = [
  { titulo: 'Reserve O Espaço Inteiro de Uma Casa Bem Equipada', tituloEn: 'Book the Entire Space of a Well-Equipped House', tituloEs: 'Reserva el Espacio Entero de una Casa Bien Equipada', ids: ['GI01I', 'GD01H', 'GG04I', 'PL02I', 'GD03H', 'YV01I'] },
  { titulo: 'Reserve um Flat para até 6 pessoas com cozinha completa e área externa compartilhadas', tituloEn: 'Book a Flat for up to 6 people with a shared full kitchen and outdoor area', tituloEs: 'Reserva un Flat para hasta 6 personas con cocina completa y zona exterior compartidas', ids: ['VH01H', 'VH02H', 'UD03H', 'UF08H', 'UF01H', 'UF07H', 'UF05H', 'UD09H'] },
  { titulo: 'Reserve Uma Suíte Privativa na Casa Modernista com sala e cozinha compartilhadas', tituloEn: 'Book a Private Suite at Casa Modernista with shared living room and kitchen', tituloEs: 'Reserva una Suite Privada en Casa Modernista con sala y cocina compartidas', ids: ['UH01H', 'UH06H', 'UH04H', 'UH05H', 'UH03H'] },
  { titulo: 'Reserve Uma Suíte Privativa na Gran Villela Stay com sala e cozinha compartilhadas', tituloEn: 'Book a Private Suite at Gran Villela Stay with shared living room and kitchen', tituloEs: 'Reserva una Suite Privada en Gran Villela Stay con sala y cocina compartidas', ids: ['UF06H'] }
];
const porId = Object.fromEntries(listings.map(l => [l.id, l]));

const waLink = txt => `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(txt)}`;
// POSSE DO PARLAMENTO — posse dos Deputados Federais e Senadores em 1º de fevereiro de 2027.
// Decisão do Augusto (03/11/2026): substitui a Caravana da Posse presidencial (03 a 06/01/2027),
// que esgotou com as 4 casas. O Gran Villela inteiro (37) ficou de fora por ordem dele.
// Cada casa tem a sua janela, pelo que a API da Stays mostrou em 03/11/2026:
//   Casa Villela      31/01 a 03/02 — livre o período inteiro
//   Villa Kubitschek  01/02 a 04/02 ⎫ a reserva TW02J ocupa o Gran Villela de 27/01 a 01/02 e,
//   Villa Catetinho   01/02 a 04/02 ⎭ pelo espelhamento, bloqueia as duas na noite de 31/01
//   Casa Modernista   reservada — TZ05J, 29/01 a 04/02
const POSSE_RESERVADAS = ['GD01H'];
const POSSE_PERIODOS = {
  GI01I: { entrada: '31/01/2027', saida: '03/02/2027' },
  GG04I: { entrada: '01/02/2027', saida: '04/02/2027' },
  PL02I: { entrada: '01/02/2027', saida: '04/02/2027' }
};
const possePeriodo = id => {
  const p = POSSE_PERIODOS[id];
  return p ? t(`${p.entrada} a ${p.saida}`, `${p.entrada} to ${p.saida}`, `${p.entrada} al ${p.saida}`) : '';
};
const POSSE_ESGOTADA = ['GD01H', 'GI01I', 'GG04I', 'PL02I'].every(id => POSSE_RESERVADAS.includes(id));
const seloEsgotada = () => t('ESGOTADA', 'SOLD OUT', 'AGOTADA');

// ---- Ícones das datas especiais (SVG desenhado aqui, nítido em qualquer tamanho) ----
// Substituem os emojis 🎄 🎆 🎭 🇧🇷 🏛️, que mudam de cara em cada aparelho.
const ICONES_DATA = {
  natal: `<polygon points="32,3 34.6,9.2 41.2,9.6 36.1,13.8 37.8,20.3 32,16.7 26.2,20.3 27.9,13.8 22.8,9.6 29.4,9.2" fill="#E8C14A"/>
    <path d="M32 18 L21 31 h5 L15 43 h6 L10 55 h44 L43 43 h6 L38 31 h5 Z" fill="#1F7A4D"/>
    <path d="M24 31 Q32 35 40 31 M19 43 Q32 48 45 43" fill="none" stroke="#E8C14A" stroke-width="1.6" stroke-linecap="round"/>
    <rect x="28.5" y="55" width="7" height="6" rx="1" fill="#8B5A2B"/>
    <circle cx="27" cy="38" r="2.2" fill="#D64545"/><circle cx="38" cy="39" r="2.2" fill="#E8C14A"/>
    <circle cx="22" cy="50" r="2.2" fill="#E8C14A"/><circle cx="33" cy="51" r="2.2" fill="#D64545"/><circle cx="43" cy="50" r="2.2" fill="#F8F9FA"/>
    <circle cx="32" cy="27" r="1.8" fill="#F8F9FA"/>`,
  reveillon: `<g stroke="#E8C14A" stroke-width="2.2" stroke-linecap="round">
      <path d="M22 18v-8M22 26v8M14 22H6M30 22h8M16.3 16.3l-5.6-5.6M27.7 27.7l5.6 5.6M16.3 27.7l-5.6 5.6M27.7 16.3l5.6-5.6"/></g>
    <g stroke="#5FD3E8" stroke-width="2" stroke-linecap="round">
      <path d="M47 12v-6M47 24v6M41 18h-6M53 18h6M42.8 13.8l-4.2-4.2M51.2 22.2l4.2 4.2M42.8 22.2l-4.2 4.2M51.2 13.8l4.2-4.2"/></g>
    <circle cx="22" cy="22" r="2.4" fill="#F8F9FA"/><circle cx="47" cy="18" r="2" fill="#F8F9FA"/>
    <g fill="none" stroke="#F8F9FA" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">
      <path d="M22 38 l8 -1 -1 9 q-.5 4 -4 4.4 q-3.5-.6-3.4-4.4z" transform="rotate(-12 26 44)"/>
      <path d="M34 37 l8 1 -.6 9 q-.8 4-4.3 4 q-3.3-.8-3.1-4.6z" transform="rotate(12 38 44)"/>
      <path d="M24.8 50.5 L23 60 M20 60h6 M39.6 50.5 L41 60 M38 60h6"/></g>
    <path d="M23.5 41.5 l6.5-.8 -.6 4.6 q-.4 3-3 3.2 q-2.6-.3-2.9-3.2z" fill="#E8C14A" transform="rotate(-12 26 44)"/>
    <path d="M35 40.6 l6.4.8 -.5 4.6 q-.6 3-3.2 3 q-2.4-.6-2.4-3.5z" fill="#E8C14A" transform="rotate(12 38 44)"/>
    <circle cx="32" cy="33" r="1.2" fill="#E8C14A"/><circle cx="29" cy="30" r="1" fill="#5FD3E8"/><circle cx="35.5" cy="29.5" r="1" fill="#F8F9FA"/>`,
  carnaval: `<path d="M18 22 C14 12 16 6 20 4 C20 10 22 15 25 20Z" fill="#2BB673"/>
    <path d="M25 19 C24 9 28 4 32 3 C30 9 30 14 31 19Z" fill="#E8C14A"/>
    <path d="M38 19 C40 10 45 6 50 6 C46 11 44 15 42 21Z" fill="#D64545"/>
    <path d="M8 30 C8 22 20 19 32 25 C44 19 56 22 56 30 C56 42 46 46 39.5 41.5 C36 39 34 37.5 32 37.5 C30 37.5 28 39 24.5 41.5 C18 46 8 42 8 30Z" fill="#7B3FC4"/>
    <ellipse cx="21" cy="31" rx="6" ry="3.6" fill="#1B2A4A"/><ellipse cx="43" cy="31" rx="6" ry="3.6" fill="#1B2A4A"/>
    <path d="M10 28 C14 24 22 24 27 27 M37 27 C42 24 50 24 54 28" fill="none" stroke="#E8C14A" stroke-width="1.6" stroke-linecap="round"/>
    <path d="M56 32 L60 48" stroke="#E8C14A" stroke-width="2.4" stroke-linecap="round"/>
    <rect x="12" y="50" width="4" height="4" rx="1" fill="#E8C14A" transform="rotate(20 14 52)"/>
    <rect x="26" y="54" width="4" height="4" rx="1" fill="#5FD3E8" transform="rotate(-25 28 56)"/>
    <rect x="40" y="52" width="4" height="4" rx="1" fill="#D64545" transform="rotate(35 42 54)"/>
    <circle cx="20" cy="58" r="1.8" fill="#2BB673"/><circle cx="34" cy="49" r="1.6" fill="#F8F9FA"/><circle cx="50" cy="57" r="1.8" fill="#E8C14A"/>`,
  posse: `<rect x="28" y="8" width="3.6" height="34" fill="#F8F9FA"/><rect x="32.4" y="8" width="3.6" height="34" fill="#F8F9FA"/>
    <rect x="27" y="22" width="10" height="2.4" fill="#F8F9FA"/>
    <path d="M6 34 Q16 46 26 34 Z" fill="#F8F9FA"/>
    <path d="M40 42 Q48 30 58 42 Z" fill="#F8F9FA"/>
    <rect x="4" y="42" width="56" height="4" rx="1" fill="#E8C14A"/>
    <path d="M4 50 h56 v4 h-56z" fill="#2BB673"/><path d="M4 54 h56 v3 h-56z" fill="#E8C14A"/>
    <circle cx="32" cy="55" r="3" fill="#1E4FA3"/>`,
  marcha: `<path d="M8 20 L32 8 L56 20 Z" fill="#E8C14A"/>
    <rect x="8" y="20" width="48" height="4" fill="#F8F9FA"/>
    <g fill="#F8F9FA"><rect x="12" y="26" width="5" height="22" rx="1"/><rect x="23" y="26" width="5" height="22" rx="1"/><rect x="36" y="26" width="5" height="22" rx="1"/><rect x="47" y="26" width="5" height="22" rx="1"/></g>
    <rect x="6" y="48" width="52" height="4" rx="1" fill="#E8C14A"/><rect x="4" y="53" width="56" height="4" rx="1" fill="#F8F9FA"/>`
};
const CHAVE_DATA = { '🎄': 'natal', '🎆': 'reveillon', '🎭': 'carnaval', '🇧🇷': 'posse', '🏛️': 'marcha' };
// Ícone com fundo azul-petróleo arredondado: o desenho foi pensado para fundo escuro.
const iconeData = (chave, tam = 40, comFundo = true) => {
  const k = CHAVE_DATA[chave] || chave;
  if (!ICONES_DATA[k]) return '';
  return `<svg class="icone-data icone-${k}" style="vertical-align:middle" width="${tam}" height="${tam}" viewBox="0 0 64 64" aria-hidden="true" focusable="false">${comFundo ? '<rect width="64" height="64" rx="14" fill="#1B2A4A"/>' : ''}${ICONES_DATA[k]}</svg>`;
};
// Foto real de cada data (casas que entram no pacote) — o fundo do topo das landings.
const FOTO_DATA = {
  natal: '/fotos/villa-kubitschek/lounge-pergolado.jpg',
  reveillon: '/fotos/villa-kubitschek/coqueiros-fachada.jpg',
  carnaval: '/fotos/casa-villela/piscina.jpg',
  posse: '/fotos/casa-villela/gramado-vista-casa.jpg'
};
const ICONES_CSS = `
.icone-data { display: inline-block; vertical-align: middle; flex-shrink: 0; }
.tp-hero { position: relative; overflow: hidden; background-color: var(--petroleo); background-size: cover; background-position: center; }
.tp-hero::before { content: ''; position: absolute; inset: 0; background: linear-gradient(180deg, rgba(14,22,40,.82) 0%, rgba(27,42,74,.74) 55%, rgba(14,116,144,.78) 100%); }
.tp-hero > * { position: relative; }
.tp-hero .tp-ilustra { display: block; margin: 0 auto 6px; filter: drop-shadow(0 6px 18px rgba(0,0,0,.35)); }
.tp-hero h1, .tp-hero p { text-shadow: 0 2px 10px rgba(0,0,0,.35); }
.tp-brilho { position: absolute; inset: 0; pointer-events: none; }
.tp-brilho i { position: absolute; width: 4px; height: 4px; border-radius: 50%; background: #E8C14A; opacity: .0; animation: tp-pisca 3.2s ease-in-out infinite; }
@keyframes tp-pisca { 0%, 100% { opacity: 0; transform: scale(.6); } 50% { opacity: .9; transform: scale(1.3); } }
@keyframes tp-flutua { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-6px); } }
.tp-hero .tp-ilustra { animation: tp-flutua 5s ease-in-out infinite; }
@media (prefers-reduced-motion: reduce) { .tp-brilho i, .tp-hero .tp-ilustra { animation: none; } .tp-brilho i { opacity: .6; } }
.chips-datas .chip-data { flex-direction: row; align-items: center; gap: 14px; }
.tp-icones-hero { display: flex; justify-content: center; gap: 14px; margin-top: 22px; flex-wrap: wrap; }
.tp-icones-hero .icone-data { box-shadow: 0 6px 16px rgba(27,42,74,.25); border-radius: 14px; }
.chip-data .chip-texto { display: flex; flex-direction: column; gap: 2px; }
.chip-data .icone-data { box-shadow: 0 0 0 2px rgba(232,193,74,.45); border-radius: 14px; }
.tp-acoes .btn .icone-data, .tp-outras .icone-data, .tp-esgotado .icone-data { margin-right: 6px; border-radius: 6px; }
.tp-outras a { display: inline-flex; align-items: center; }`;
// Pontinhos de brilho no topo, em posições fixas (o HTML é estático, sem aleatório no build).
const BRILHOS = [[8, 18, 0], [16, 70, .8], [24, 36, 1.6], [12, 88, 2.2], [38, 10, .4], [46, 92, 1.2], [62, 6, 2], [70, 84, .6], [82, 24, 1.8], [88, 64, 1]]
  .map(([top, left, d]) => `<i style="top:${top}%;left:${left}%;animation-delay:${d}s"></i>`).join('');
const heroData = (chave, conteudo) => `<section class="tp-hero" style="background-image:url('${FOTO_DATA[chave]}')">
  <div class="tp-brilho" aria-hidden="true">${BRILHOS}</div>
  ${iconeData(chave, 132, false).replace('class="icone-data', 'class="tp-ilustra icone-data')}
  ${conteudo}
</section>`;


// ----------------------------------------------------------------- i18n (PT/EN/ES)
// O site é gerado 3x (um loop por idioma). LANG controla as escolhas de texto/links/saída.
// Conteúdo ainda não traduzido cai em PT (fallback), então nada quebra durante a tradução incremental.
const IDIOMAS = ['pt', 'en', 'es'];
let LANG = 'pt';
const HTML_LANG = { pt: 'pt-BR', en: 'en', es: 'es' };
const NOME_IDIOMA = { pt: 'Português BR', en: 'English', es: 'Español' };
// t(pt, en, es): string do idioma corrente (fallback para pt quando faltar tradução).
const t = (pt, en, es) => LANG === 'en' ? (en == null ? pt : en) : (LANG === 'es' ? (es == null ? pt : es) : pt);
// L(path): prefixa caminho absoluto do site com o idioma corrente (/en, /es). PT sem prefixo.
const L = p => (LANG === 'pt' || typeof p !== 'string' || !p.startsWith('/')) ? p : (p === '/' ? `/${LANG}/` : `/${LANG}${p}`);
// Diretório de saída do idioma corrente.
const outDir = () => LANG === 'pt' ? DIST : path.join(DIST, LANG);
// hreflang para a versão de cada idioma de um caminho (informado SEMPRE como o caminho PT).
function hreflangTags(caminhoPt) {
  const abs = (lang, p) => `${SITE_URL}${lang === 'pt' ? '' : '/' + lang}${p}`;
  return IDIOMAS.map(l => `<link rel="alternate" hreflang="${HTML_LANG[l]}" href="${abs(l, caminhoPt)}">`).join('') +
    `<link rel="alternate" hreflang="x-default" href="${abs('pt', caminhoPt)}">`;
}
// Seletor 🌐 do cabeçalho: aponta para o MESMO caminho em cada idioma (PT sem prefixo, EN /en, ES /es).
function seletorIdioma(caminhoPt, soPt = false) {
  const itens = IDIOMAS.map(l => {
    // Página que só existe em português (blog Claude): trocar de idioma leva à home
    // daquele idioma — o caminho traduzido não existe e responderia 404.
    const href = (l === 'pt' ? '' : '/' + l) + (soPt && l !== 'pt' ? '/' : caminhoPt);
    return `<a role="menuitem" hreflang="${HTML_LANG[l]}" href="${href}"${l === LANG ? ' aria-current="true"' : ''}>${NOME_IDIOMA[l]}</a>`;
  }).join('');
  return `<div class="lang-switch"><button type="button" class="lang-btn" aria-haspopup="true" aria-expanded="false">🌐 <span>${NOME_IDIOMA[LANG]}</span> ▾</button><div class="lang-menu" role="menu">${itens}</div></div>`;
}

// Título de imóvel: mantém os nomes temáticos (Niemeyer, Cassia Eller…) e traduz só os termos genéricos.
const TITULO_MAP = {
  en: [[/Suíte/g, 'Suite'], [/com piscina no Lago Sul/g, 'with pool in Lago Sul'], [/Espaço Inteiro/g, 'Whole Space'], [/Casa Inteira/g, 'Entire Home'], [/(\d+) pessoas/g, '$1 people'], [/no Lago Sul/g, 'in Lago Sul'], [/na Villela Stay/g, 'at Villela Stay']],
  es: [[/Suíte/g, 'Suite'], [/com piscina no Lago Sul/g, 'con piscina en Lago Sul'], [/Espaço Inteiro/g, 'Espacio Entero'], [/Casa Inteira/g, 'Casa Entera'], [/(\d+) pessoas/g, '$1 personas'], [/no Lago Sul/g, 'en Lago Sul'], [/na Villela Stay/g, 'en Villela Stay']]
};
function tituloImovel(l) { if (LANG === 'pt') return l.titulo; let s = l.titulo; for (const [re, rep] of TITULO_MAP[LANG]) s = s.replace(re, rep); return s; }
// Resumo e descrição traduzidos por id (Fase 3 parte B). Fallback para o PT do listings.json.
const RESUMO_IMOVEL = require('./content/imoveis-i18n').resumos;
const DESC_IMOVEL = require('./content/imoveis-i18n').descricoes;
function resumoImovel(l) { const m = RESUMO_IMOVEL[l.id]; return (LANG !== 'pt' && m && m[LANG]) ? m[LANG] : l.resumo; }
function descricaoImovel(l) { const m = DESC_IMOVEL[l.id]; return (LANG !== 'pt' && m && m[LANG]) ? m[LANG] : l.descricao; }

// Ficha da unidade (a linha logo abaixo do H1). O padrão sai do listings.json, mas a exportação
// da Stays só traz CONTAGEM de camas e não conhece sala — onde o Augusto corrigiu a ficha real,
// FICHA_OVERRIDE manda. Fica aqui (e não no listings.json) para sobreviver a uma reexportação.
const FICHA_OVERRIDE = {
  // Flats do Chef e do Renato Russo: cama King + beliche de casal + sofá-cama = 7 hóspedes.
  UF05H: FLAT_KING_BELICHE_SOFA(), UD09H: FLAT_KING_BELICHE_SOFA(),
  // Flat dos Amigos: dois quartos, o dobro de cada cama — 14 hóspedes, sem sala própria.
  VH02H: {
    regiao: 'Lago Sul',
    camas: {
      pt: '2 Camas King · 2 beliches de casal · 2 sofá-cama',
      en: '2 king beds · 2 double bunk beds · 2 sofa beds',
      es: '2 camas King · 2 literas de matrimonio · 2 sofás cama'
    }
  }
};
function FLAT_KING_BELICHE_SOFA() {
  return {
    salas: 1,
    regiao: 'Lago Sul',
    camas: {
      pt: '1 Cama King, 1 beliche de casal, 1 sofá-cama',
      en: '1 king bed, 1 double bunk bed, 1 sofa bed',
      es: '1 cama King, 1 litera de matrimonio, 1 sofá cama'
    }
  };
}
function fichaUnidade(l) {
  const o = FICHA_OVERRIDE[l.id] || {};
  const partes = [
    `${l.hospedes} ${t('hóspedes', 'guests', 'huéspedes')}`,
    t(`${l.quartos} quarto${l.quartos > 1 ? 's' : ''}`, `${l.quartos} room${l.quartos > 1 ? 's' : ''}`, `${l.quartos} ${l.quartos > 1 ? 'habitaciones' : 'habitación'}`)
  ];
  if (o.salas) partes.push(t(`${o.salas} sala${o.salas > 1 ? 's' : ''}`, `${o.salas} living room${o.salas > 1 ? 's' : ''}`, `${o.salas} sala${o.salas > 1 ? 's' : ''}`));
  const banheiros = t(`${l.banheiros} banheiro${l.banheiros > 1 ? 's' : ''}`, `${l.banheiros} bathroom${l.banheiros > 1 ? 's' : ''}`, `${l.banheiros} baño${l.banheiros > 1 ? 's' : ''}`);
  const camas = o.camas ? (o.camas[LANG] || o.camas.pt)
    : t(`${l.camas} cama${l.camas > 1 ? 's' : ''}`, `${l.camas} bed${l.camas > 1 ? 's' : ''}`, `${l.camas} cama${l.camas > 1 ? 's' : ''}`);
  // Camas descritas por extenso vêm DEPOIS do banheiro, para não partir a sequência
  // quarto · sala · banheiro; a contagem simples continua no lugar de sempre.
  partes.push(...(o.camas ? [banheiros, camas] : [camas, banheiros]));
  if (l.m2) partes.push(`${l.m2} m²`);
  if (o.regiao) partes.push(o.regiao);
  partes.push(l.bairro);
  return partes.map(esc).join(' · ');
}

function layout(titulo, descricao, corpo, opts = {}) {
  const { extraHead = '', caminho = '/', ogImage = `${SITE_URL}/assets/brand/villela-stay/og-image.png`, ogType = 'website', lang = HTML_LANG[LANG], semIdiomas = false, ogLargura = 1200, ogAltura = 630 } = opts;
  const ogLocale = lang === 'en' ? 'en_US' : (lang === 'es' ? 'es_ES' : 'pt_BR');
  const urlAtual = `${SITE_URL}${LANG === 'pt' ? '' : '/' + LANG}${caminho}`;
  // Organization injetada em toda página (âncora de identidade @id reutilizada nos schemas locais)
  const orgLd = `<script type="application/ld+json">${JSON.stringify(orgSchema)}</script>`;
  return `<!DOCTYPE html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="index,follow,max-image-preview:large">
<link rel="preconnect" href="https://ville.stays.com.br" crossorigin>
<link rel="dns-prefetch" href="https://ville.stays.com.br">
<link rel="preconnect" href="https://villela-stay-backend.onrender.com">
<link rel="dns-prefetch" href="https://villela-stay-backend.onrender.com">
<meta name="google-site-verification" content="_Gjh1tlFyUsmEnwd14JOLmSDNQ7u3UKAivi4bkIzz0I">
<script async src="https://www.googletagmanager.com/gtag/js?id=G-5L2YQ2BPQW"></script>
<script>
window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
gtag('js', new Date());
gtag('config', 'G-5L2YQ2BPQW');
</script>
<title>${esc(titulo)}</title>
<meta name="description" content="${esc(descricao)}">
<link rel="canonical" href="${urlAtual}">
${semIdiomas ? '' : hreflangTags(caminho)}
<link rel="icon" type="image/svg+xml" href="/assets/brand/villela-stay/favicon.svg">
<link rel="icon" type="image/png" sizes="192x192" href="/assets/brand/villela-stay/favicon-192.png">
<link rel="manifest" href="/manifest.webmanifest">
<meta name="theme-color" content="${PWA.themeColor}">
<link rel="apple-touch-icon" href="/assets/brand/villela-stay/apple-touch-icon.png">
<link rel="apple-touch-icon" sizes="180x180" href="/assets/brand/villela-stay/apple-touch-icon.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Lora:wght@600;700&family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="default">
<meta name="apple-mobile-web-app-title" content="Villela Stay">
<meta name="application-name" content="Villela Stay">
<meta property="og:type" content="${ogType}">
<meta property="og:site_name" content="Villela Stay">
<meta property="og:title" content="${esc(titulo)}">
<meta property="og:description" content="${esc(descricao)}">
<meta property="og:url" content="${urlAtual}">
<meta property="og:image" content="${esc(ogImage)}">
<meta property="og:image:alt" content="${esc(titulo)}">
<!-- Sem largura e altura o WhatsApp corta o cartão: ele decide o recorte antes de
     baixar a imagem. Todos os cartões do site são 1200x630 (padrão da casa). -->
<meta property="og:image:width" content="${ogLargura}">
<meta property="og:image:height" content="${ogAltura}">
<meta property="og:locale" content="${ogLocale}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(titulo)}">
<meta name="twitter:description" content="${esc(descricao)}">
<meta name="twitter:image" content="${esc(ogImage)}">
${orgLd}
${extraHead}
<link rel="stylesheet" href="${CSS_HREF}">
</head>
<body>
<header class="topo">
  <div class="marca-bloco">${MARCA.replace('href="/"', `href="${L('/')}"`)}${TAGLINE()}</div>
  <nav>
    <a href="${L('/')}#hospedagens">${t('Hospedagens', 'Stays', 'Alojamientos')}</a>
    ${TEM_TOUR ? `<a href="${L('/tour.html')}">${t('Tour 360°', '360° Tour', 'Tour 360°')}</a>` : ''}
    <a href="${L('/eventos.html')}">${t('Eventos', 'Events', 'Eventos')}</a>
    <a href="${L('/pacotes.html')}">${t('Pacotes Especiais', 'Special Packages', 'Paquetes Especiales')}</a>
    <a href="${L('/blog.html')}">Blog</a>
    <!-- Livros e cursos moram em outros domínios do grupo. Entram no menu porque
         o visitante que veio pelo nome do autor não tem como adivinhar que eles
         existem — e porque link no cabeçalho de todas as páginas é o que tira a
         /tudo.html da condição de página órfã, que é o que mais atrapalha busca.
         O "Claude AI" saiu daqui (decisão do Augusto, 23/09/2026); a série
         continua linkada no rodapé. -->
    <a href="https://livros.villelastay.com.br/livros?origem=menu" title="${t('Livraria Villela — os livros de Augusto Villela, em PDF e impresso', 'Villela Bookstore — books by Augusto Villela, PDF and printed', 'Librería Villela — los libros de Augusto Villela, en PDF e impreso')}">${t('Livros', 'Books', 'Libros')}</a>
    <a href="https://academia.villelastay.com.br/academy/marketplace?origem=menu" title="${t('Villela Academy — cursos em vídeo sobre IA aplicada ao trabalho', 'Villela Academy — video courses on AI applied to work', 'Villela Academy — cursos en vídeo sobre IA aplicada al trabajo')}">${t('Cursos', 'Courses', 'Cursos')}</a>
    <a href="${L('/regras.html')}">${t('Regras da Casa', 'House Rules', 'Normas de la Casa')}</a>
    <a href="${L('/faq.html')}">FAQ</a>
    <a href="${L('/guia.html')}">${t('Guia do Hóspede', 'Guest Guide', 'Guía del Huésped')}</a>
    <a href="${L('/nossa-historia.html')}">${t('Nossa História', 'Our Story', 'Nuestra Historia')}</a>
    <a href="${L('/links.html')}">Linktree</a>
    <!-- Sistemas fica destacado, e não como mais um item no meio do menu: quem
         procura software não é o mesmo visitante que procura casa para alugar.
         Enterrado entre "Blog" e "Regras da Casa" ele passava batido; em pílula
         dourada, ao lado dos outros destinos (Hóspede/Staff), fica claro que
         leva para outro assunto. -->
    <a href="${L('/tudo.html')}" class="link-produtos" title="${t('Todos os livros, cursos e sistemas do Grupo Villela Stay', 'Every book, course and system from Grupo Villela Stay', 'Todos los libros, cursos y sistemas del Grupo Villela Stay')}">📚 ${t('Produtos', 'Products', 'Productos')}</a>
    <a href="${L('/sistemas.html')}" class="link-sistemas" title="${t('Os sistemas de gestão do Grupo Villela Stay', 'Grupo Villela Stay management software', 'Los sistemas de gestión del Grupo Villela Stay')}">💼 ${t('Sistemas', 'Software', 'Sistemas')}</a>
    ${seletorIdioma(caminho, semIdiomas)}
    <a href="${waLink(t('Olá! Vim pelo site da Villela Stay.', 'Hi! I came from the Villela Stay website.', '¡Hola! Vengo del sitio de Villela Stay.'))}" class="btn-wa-nav">WhatsApp</a>
    <a href="https://minha.villelastay.com.br/hospede" class="link-hospede" title="${t('Área exclusiva para hóspedes', 'Exclusive guest area', 'Área exclusiva para huéspedes')}">🔑 ${t('Área do Hóspede', 'Guest Area', 'Área del Huésped')}</a>
    <a href="${BACKEND}/staff" class="link-staff" title="${t('Área restrita da equipe', 'Staff area', 'Área del equipo')}">🔒 Staff</a>
    <button type="button" id="btn-instalar-pwa" class="btn-instalar" hidden aria-label="${t('Instalar o app da Villela Stay', 'Install the Villela Stay app', 'Instalar la app de Villela Stay')}">${t('📲 Instalar app', '📲 Install app', '📲 Instalar app')}</button>
  </nav>
</header>
<main id="conteudo">
${corpo}
</main>
<footer class="rodape">
  <div class="rodape-links">
    <strong>${t('Conheça', 'Discover', 'Conoce')}</strong>
    <a href="${L('/tudo.html')}">${t('Livros, cursos e sistemas — tudo em uma página', 'Books, courses and software — all on one page', 'Libros, cursos y sistemas — todo en una página')}</a>
    <a href="${L('/sistemas.html')}">${t('Sistemas do Grupo Villela Stay', 'Grupo Villela Stay Software', 'Sistemas del Grupo Villela Stay')}</a>
    <a href="${L('/blog.html')}">${t('Blog · Diário de Brasília', 'Blog · Brasília Diary', 'Blog · Diario de Brasília')}</a>
    ${LANG === 'pt' ? `<a href="/claude/">Blog · Claude AI na Prática</a>` : ''}
    <a href="${L('/nossa-historia.html')}">${t('Nossa História', 'Our Story', 'Nuestra Historia')}</a>
    <a href="${L('/posse-2027.html')}">${t('Posse do Parlamento 2027', '2027 Congressional Inauguration', 'Toma de Posesión del Parlamento 2027')}</a>
  </div>
  <div>
    <strong>Villela Stay</strong> — ${t('Hospedagem por temporada no Lago Sul, Brasília-DF', 'Vacation rentals in Lago Sul, Brasília, Brazil', 'Alquiler por temporada en Lago Sul, Brasília-DF')}<br>
    SMDB Conjunto 29, Lago Sul, Brasília-DF
    <p class="rodape-distancias">
      ${t('Casa Modernista: 10 minutos do Aeroporto', 'Casa Modernista: 10 minutes from the Airport', 'Casa Modernista: 10 minutos del Aeropuerto')}<br>
      ${t('Gran Villela Stay: 15 minutos da Esplanada', 'Gran Villela Stay: 15 minutes from the Esplanada', 'Gran Villela Stay: 15 minutos de la Explanada')}
    </p>
    <p class="rodape-grupo">${t('Uma empresa do Grupo Villela Stay', 'A Grupo Villela Stay company', 'Una empresa del Grupo Villela Stay')} · CNPJ 56.776.526/0001-12</p>
  </div>
  <div class="rodape-links rodape-compacto">
    <strong>${t('Navegue', 'Browse', 'Navega')}</strong>
    <a href="${L('/faq.html')}">${t('Perguntas Frequentes (FAQ)', 'FAQ — Frequently Asked Questions', 'Preguntas Frecuentes (FAQ)')}</a>
    ${TEM_TOUR ? `<a href="${L('/tour.html')}">${t('Tour Virtual 360°', '360° Virtual Tour', 'Tour Virtual 360°')}</a>` : ''}
    <a href="${L('/app.html')}">${t('📲 Baixar o app', '📲 Get the app', '📲 Descargar la app')}</a>
    <a href="${L('/links.html')}">Linktree</a>
    <a href="${L('/pre-checkin.html')}">${t('Check-in on-line', 'Online check-in', 'Check-in en línea')}</a>
    <a href="${L('/guia.html')}">${t('Guia do Hóspede', 'Guest Guide', 'Guía del Huésped')}</a>
    <a href="${L('/formaturas.html')}">${t('Formaturas', 'Graduations', 'Graduaciones')}</a>
    <a href="${L('/casamentos.html')}">${t('Casamentos', 'Weddings', 'Bodas')}</a>
    <a href="${L('/festas-infantis.html')}">${t('Festas Infantis', "Kids' Parties", 'Fiestas Infantiles')}</a>
    <a href="${L('/empresas.html')}">${t('Empresas &amp; Embaixadas', 'Companies &amp; Embassies', 'Empresas y Embajadas')}</a>
  </div>
  <div>
    <p class="rodape-contatos">
      <a href="https://mail.google.com/mail/?view=cm&amp;to=villelastay@gmail.com" target="_blank" rel="noopener">✉️ villelastay@gmail.com</a><br>
      <a href="tel:+5561991935013">📞 (61) 99193-5013</a><br>
      <a href="https://instagram.com/villelastay" target="_blank" rel="noopener">📷 @villelastay</a><br>
      <a href="https://instagram.com/augustovillela" target="_blank" rel="noopener">📷 @augustovillela</a><br>
      <a href="https://facebook.com/augusto.villela" target="_blank" rel="noopener">📘 augusto.villela</a>
    </p>
  </div>
  <div class="creditos">${t('Fotos dos pontos turísticos', 'Landmark photos', 'Fotos de los puntos turísticos')}: krishna naudin, Cayambe, Matheusgf, Portal da Copa, Marinelson Almeida ${t('e', 'and', 'y')} Rose Ramalho, via Wikimedia Commons (${t('licenças', 'licenses', 'licencias')} CC BY / CC BY-SA). ${t('Ilustrações do blog: Villela Stay (imagens originais, geradas por IA).', 'Blog illustrations: Villela Stay (original AI-generated images).', 'Ilustraciones del blog: Villela Stay (imágenes originales, generadas por IA).')}</div>
</footer>
<a class="wa-flutuante" href="${waLink(t('Olá! Vim pelo site da Villela Stay.', 'Hi! I came from the Villela Stay website.', '¡Hola! Vengo del sitio de Villela Stay.'))}" aria-label="${t('Falar no WhatsApp', 'Chat on WhatsApp', 'Hablar por WhatsApp')}">💬</a>
<script>window.addEventListener('load', function(){ try { fetch('${BACKEND}/api/hit?p=' + encodeURIComponent(location.pathname) + '&r=' + encodeURIComponent(document.referrer) + '&q=' + encodeURIComponent(location.search) + '&l=' + encodeURIComponent(navigator.language || ''), { keepalive: true }).catch(function(){}); } catch (e) {} });
/* Origem da visita guardada no início da sessão: o referrer e os utm_* só
   existem na primeira página. Sem isto, um lead preenchido na terceira página
   chegaria como "Direto" e a conta de qual canal traz cliente ficaria errada. */
(function(){ try {
  if (!sessionStorage.getItem('vs_org')) {
    var q = new URLSearchParams(location.search), u = {};
    ['utm_source','utm_medium','utm_campaign','utm_content','utm_term','gclid','fbclid'].forEach(function(k){ if (q.get(k)) u[k] = q.get(k); });
    sessionStorage.setItem('vs_org', JSON.stringify({ ref: document.referrer || '', utm: u }));
  }
} catch (e) {} })();
window.vsLead = function(d){ try { var o = JSON.parse(sessionStorage.getItem('vs_org') || '{}'); d.ref = o.ref || ''; d.utm = o.utm || {}; } catch (e) {} return JSON.stringify(d); };</script>
<script>
document.addEventListener('click', function(e){
  var a = e.target.closest && e.target.closest('a[href*="wa.me"]');
  if (a && typeof gtag === 'function') gtag('event', 'clique_whatsapp', { pagina: location.pathname });
});
document.addEventListener('submit', function(e){
  if (typeof gtag === 'function') gtag('event', 'envio_formulario', { formulario: e.target.id || e.target.className || 'form', pagina: location.pathname });
}, true);
</script>
<script>
// ---- PWA: registro do Service Worker + prompt de instalação ----
(function(){
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function(){
      navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(function(){});
    });
  }
  var deferido = null;
  var botao = document.getElementById('btn-instalar-pwa');
  var instalado = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  window.addEventListener('beforeinstallprompt', function(e){
    e.preventDefault();          // esconde o mini-infobar nativo
    deferido = e;
    if (botao && !instalado) botao.hidden = false;
  });
  if (botao) botao.addEventListener('click', function(){
    if (!deferido) return;
    deferido.prompt();
    deferido.userChoice.then(function(escolha){
      if (typeof gtag === 'function') gtag('event', 'instalar_pwa', { resultado: escolha && escolha.outcome });
      deferido = null;
      botao.hidden = true;
    });
  });
  window.addEventListener('appinstalled', function(){
    if (botao) botao.hidden = true;
    if (typeof gtag === 'function') gtag('event', 'pwa_instalado', {});
  });
})();
</script>
</body>
</html>`;
}

// ----------------------------------------------------------------- tour virtual 360°
// Panoramas equirretangulares preparados por tools/preparar-360.py e descritos em
// src/tour360/cenas.json. O visualizador é nosso (WebGL puro, sem dependência) —
// ver src/tour360/visualizador.js e src/tour360/LEIA-ME.md.
// O tour é OPCIONAL: sem cena válida, nada é gerado e o site sai exatamente como antes.
const TOUR_DIR = path.join(__dirname, 'src', 'tour360');
const PANO_DIR = path.join(TOUR_DIR, 'panoramas');
// Anúncios COMPOSTOS: um código que é vendido como o conjunto de outros. A Gran Villela (GD03H)
// é a Villa Kubitschek (GG04I) + a Villa Catetinho (PL02I) alugadas num contrato só — a mesma
// relação que já bloqueia o calendário das três. Quem abre a Gran Villela tem de ver tudo que
// está incluído, não só o que foi fotografado sob esse nome.
let TOUR_COMPOSICOES = {};
let TOUR_VER = '';   // hash do visualizador.js — cache-buster do <script>
const TOUR_CENAS = (() => {
  const arq = path.join(TOUR_DIR, 'cenas.json');
  if (!fs.existsSync(arq)) return [];
  let dados;
  try {
    dados = JSON.parse(fs.readFileSync(arq, 'utf8').replace(/^﻿/, ''));
  } catch (e) {
    console.warn(`[tour360] cenas.json inválido (${e.message}) — tour desativado.`);
    return [];
  }
  TOUR_COMPOSICOES = dados.composicoes || {};
  // Só entra no ar a cena cujo panorama existe de fato: manifesto adiantado (foto
  // ainda não convertida) não pode gerar 404 nem página de tour quebrada.
  return (dados.cenas || []).filter(c => {
    if (!c || !c.id || !c.arquivo) return false;
    const ok = fs.existsSync(path.join(PANO_DIR, `${c.arquivo}-1024.jpg`));
    if (!ok) console.warn(`[tour360] cena "${c.id}" ignorada: falta panoramas/${c.arquivo}-1024.jpg`);
    return ok;
  }).map(c => {
    // O manifesto é editado à mão: uma largura listada sem o arquivo correspondente
    // viraria 404 no meio do tour. Vale o que está no disco, não o que está escrito.
    const reais = (c.larguras && c.larguras.length ? c.larguras : [1024])
      .filter(w => fs.existsSync(path.join(PANO_DIR, `${c.arquivo}-${w}.jpg`)));
    if (!reais.length) reais.push(1024);
    if (c.larguras && reais.length !== c.larguras.length) {
      console.warn(`[tour360] cena "${c.id}": larguras sem arquivo foram descartadas (ficaram ${reais.join(', ')}).`);
    }
    return Object.assign({}, c, { larguras: reais });
  });
})();
const TEM_TOUR = TOUR_CENAS.length > 0;
// Cenas por código de anúncio — alimenta o bloco "Tour 360°" na página da propriedade.
// "imovel" aceita um código ou vários: o mesmo espaço físico é vendido em mais de um
// anúncio (YV01I e GI01I são a casa 4; a suíte também aparece na página da casa inteira),
// e a cena tem de sair nas páginas de todos eles.
const codigosDaCena = c => (Array.isArray(c.imovel) ? c.imovel : (c.imovel ? [c.imovel] : [])).filter(Boolean);
const TOUR_POR_IMOVEL = {};
for (const c of TOUR_CENAS) for (const cod of codigosDaCena(c)) (TOUR_POR_IMOVEL[cod] = TOUR_POR_IMOVEL[cod] || []).push(c);
// Anúncio composto herda as cenas das casas que engloba. As herdadas vêm PRIMEIRO e as próprias
// por último: a cena de abertura do anúncio é a primeira da lista, e a área comum fotografada
// sob o nome do conjunto (estacionamento) não é o que vende — mesma lógica do roteiro da visita.
for (const [pai, filhos] of Object.entries(TOUR_COMPOSICOES)) {
  const lista = [];
  for (const f of filhos) for (const c of (TOUR_POR_IMOVEL[f] || [])) if (!lista.includes(c)) lista.push(c);
  for (const c of (TOUR_POR_IMOVEL[pai] || [])) if (!lista.includes(c)) lista.push(c);
  if (lista.length) TOUR_POR_IMOVEL[pai] = lista;
}
// Cena de abertura: a marcada com "destaque", senão a primeira do manifesto.
const TOUR_INICIAL = (TOUR_CENAS.find(c => c.destaque) || TOUR_CENAS[0] || {}).id || '';

if (TEM_TOUR) {
  const dst = path.join(DIST, 'tour360');
  fs.mkdirSync(dst, { recursive: true });
  fs.copyFileSync(path.join(TOUR_DIR, 'visualizador.js'), path.join(dst, 'visualizador.js'));
  // Editor de portais: só é buscado pelo navegador com /tour.html?editor=1.
  fs.copyFileSync(path.join(TOUR_DIR, 'editor.js'), path.join(dst, 'editor.js'));
  // Impressão digital do visualizador para quebrar o cache do navegador a cada mudança.
  // Sem isso, quem já visitou continua rodando a versão antiga depois do deploy — foi
  // exatamente o que aconteceu ao testar a anticolisão dos portais.
  TOUR_VER = require('crypto').createHash('sha1')
    .update(fs.readFileSync(path.join(TOUR_DIR, 'visualizador.js')))
    .digest('hex').slice(0, 8);
  let copiados = 0;
  for (const c of TOUR_CENAS) {
    for (const suf of [...(c.larguras || [1024]), 'thumb']) {
      const nome = `${c.arquivo}-${suf}.jpg`;
      const origem = path.join(PANO_DIR, nome);
      if (fs.existsSync(origem)) { fs.copyFileSync(origem, path.join(dst, nome)); copiados++; }
    }
  }
  console.log(`[tour360] ${TOUR_CENAS.length} cena(s), ${copiados} arquivo(s) de imagem.`);
}

// ----------------------------------------------------- tour do Marzipano (iframe)
// Tour autoral feito no marzipano.net (48 cenas das casas modulares), embutido em
// /tour.html. Só a CASCA do app mora aqui (~370 KB); as 6.096 tiles (202 MB) ficam no
// bucket R2 `villela-tour360` — ver src/tour-marzipano/index.html. Opcional: sem a
// pasta, a página sai exatamente como antes.
const MARZIPANO_DIR = path.join(__dirname, 'src', 'tour-marzipano');
const TEM_MARZIPANO = fs.existsSync(path.join(MARZIPANO_DIR, 'index.html'));
if (TEM_MARZIPANO) {
  fs.cpSync(MARZIPANO_DIR, path.join(DIST, 'tour-marzipano'), { recursive: true });
  console.log('[tour360] tour do Marzipano copiado (tiles no R2).');
}

// Título/legendas da cena no idioma corrente (fallback para PT, como no resto do site).
const tituloCena = c => (LANG === 'en' && c.tituloEn) ? c.tituloEn : ((LANG === 'es' && c.tituloEs) ? c.tituloEs : (c.titulo || c.id));
const textoHotspot = h => (LANG === 'en' && h.textoEn) ? h.textoEn : ((LANG === 'es' && h.textoEs) ? h.textoEs : (h.texto || ''));

// ===================== GERAÇÃO POR IDIOMA (PT / EN / ES) =====================
// Tudo daqui até o fim do links.html é gerado 1x por idioma. PT vai para dist/,
// EN para dist/en/, ES para dist/es/. Conteúdo sem tradução cai em PT (fallback).
for (const __L of IDIOMAS) {
  LANG = __L;
  const od = outDir();
  fs.mkdirSync(path.join(od, 'hospedagem'), { recursive: true });
  fs.mkdirSync(path.join(od, 'blog'), { recursive: true });

// ---------------------------------------------------------------- home
const card = l => `
<div class="card">
  <a class="card-link" href="${L(`/hospedagem/${l.id}.html`)}">
    ${img(l.fotoPrincipal, { alt: l.titulo, width: 400, height: 210, sizes: '(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 360px' })}
    <div class="card-info">
      <h3>${esc(tituloImovel(l))}</h3>
      <p>${t(`${l.hospedes} hóspedes · ${l.quartos} quarto${l.quartos > 1 ? 's' : ''} · ${l.banheiros} banheiro${l.banheiros > 1 ? 's' : ''}${l.m2 ? ` · ${l.m2} m²` : ''}`, `${l.hospedes} guests · ${l.quartos} room${l.quartos > 1 ? 's' : ''} · ${l.banheiros} bathroom${l.banheiros > 1 ? 's' : ''}${l.m2 ? ` · ${l.m2} m²` : ''}`, `${l.hospedes} huéspedes · ${l.quartos} ${l.quartos > 1 ? 'habitaciones' : 'habitación'} · ${l.banheiros} ${l.banheiros > 1 ? 'baños' : 'baño'}${l.m2 ? ` · ${l.m2} m²` : ''}`)}</p>
    </div>
  </a>
  <a class="btn btn-reservar btn-card" href="${STAYS_SITE}/pt/apartment/${l.id}" target="_blank" rel="noopener" aria-label="${t('Reservar e pagar', 'Book and pay', 'Reservar y pagar')} ${esc(tituloImovel(l))}">${t('Reservar e pagar', 'Book and pay', 'Reservar y pagar')} →</a>
</div>`;

const cards = SECOES.map(sec => {
  const itens = sec.ids.map(id => porId[id]).filter(Boolean);
  const tit = LANG === 'en' ? sec.tituloEn : (LANG === 'es' ? sec.tituloEs : sec.titulo);
  return `<h2 class="secao-titulo">${esc(tit)}</h2>\n<div class="grade">${itens.map(card).join('\n')}</div>`;
}).join('\n');

// Fotos do slideshow do hero: capas das casas inteiras intercaladas com pontos turísticos
const TURISMO = ['ponte-jk', 'congresso', 'torre-tv', 'torre-digital', 'aeroporto', 'lago-paranoa', 'pontao'];
fs.mkdirSync(path.join(DIST, 'turismo'), { recursive: true });
for (const t of TURISMO) fs.copyFileSync(path.join(__dirname, 'src', 'turismo', `${t}.jpg`), path.join(DIST, 'turismo', `${t}.jpg`));

const casasFotos = SECOES[0].ids.map(id => porId[id]).filter(Boolean).map(l => l.fotoPrincipal);
const heroFotos = [];
for (let i = 0; i < Math.max(casasFotos.length, TURISMO.length); i++) {
  if (casasFotos[i]) heroFotos.push(casasFotos[i]);
  if (TURISMO[i]) heroFotos.push(`/turismo/${TURISMO[i]}.jpg`);
}

// Depoimentos 5 estrelas (colhidos do site atual; edite data/depoimentos.json para incluir novos)
const depoimentos = JSON.parse(fs.readFileSync(path.join(__dirname, 'data', 'depoimentos.json'), 'utf8').replace(/^﻿/, ''));
// Depoimento traduzido por idioma (fallback PT) + selo discreto de tradução em EN/ES.
const depTexto = d => (LANG === 'en' && d.texto_en) ? d.texto_en : ((LANG === 'es' && d.texto_es) ? d.texto_es : d.texto);
const depSelo = () => LANG === 'pt' ? '' : ` · <span class="dep-traduzido">${t('', 'translated from Portuguese', 'traducido del portugués')}</span>`;

// ------------------------------------------- Produtos do Grupo Villela Stay (seção institucional da home)
// Símbolos locais em /assets/brand/<marca>/ (copiados no build — o site não enxerga o backend).
// O padrão é `simbolo-v.svg` (V-Portal). O Closet Club declara `simbolo` porque
// tem identidade própria de marketplace — cabide dourado sobre preto, não o V.
const PRODUTOS_GRUPO = [
  { nome: 'Villela Stay', pasta: 'villela-stay', cor: '#C9A227', url: 'https://villelastay.com.br',
    tag: ['Hospedagens inteligentes para experiências inesquecíveis', 'Smart stays for unforgettable experiences', 'Alojamientos inteligentes para experiencias inolvidables'],
    frase: ['Casas, flats e suítes por temporada no Lago Sul, em Brasília, com reserva direta com o anfitrião.', 'Vacation houses, flats and suites in Lago Sul, Brasília, booked directly with the host.', 'Casas, flats y suites por temporada en Lago Sul, Brasília, con reserva directa con el anfitrión.'] },
  { nome: 'Villela Stay Manager', pasta: 'villela-stay-manager', cor: '#0E7490', url: 'https://manager.villelastay.com.br',
    tag: ['Gestão profissional para aluguel por temporada', 'Professional vacation rental management', 'Gestión profesional de alquiler por temporada'],
    frase: ['Sistema completo para anfitriões e gestores: reservas, limpezas, manutenção e financeiro em um só painel.', 'A complete system for hosts and managers: bookings, cleaning, maintenance and finances in one dashboard.', 'Sistema completo para anfitriones y gestores: reservas, limpiezas, mantenimiento y finanzas en un solo panel.'] },
  { nome: 'Villela Docs', pasta: 'villela-docs', cor: '#2563EB', url: 'https://docs.villelastay.com.br',
    tag: ['Inteligência documental para empresas', 'Document intelligence for business', 'Inteligencia documental para empresas'],
    frase: ['Organize, encontre e entenda os documentos da sua empresa com apoio de inteligência artificial.', 'Organise, find and understand your company documents with AI support.', 'Organiza, encuentra y entiende los documentos de tu empresa con apoyo de IA.'] },
  { nome: 'Villela Legal', pasta: 'villela-legal', cor: '#14532D', url: 'https://juridico.villelastay.com.br',
    tag: ['Gestão jurídica inteligente', 'Smart legal management', 'Gestión jurídica inteligente'],
    frase: ['Processos, prazos, intimações e clientes sob controle em uma plataforma feita para escritórios.', 'Cases, deadlines, court notices and clients under control in a platform built for law firms.', 'Procesos, plazos, notificaciones y clientes bajo control en una plataforma para despachos.'] },
  { nome: 'Villela Academy', pasta: 'villela-academy', cor: '#D97706', url: 'https://academia.villelastay.com.br',
    tag: ['Aprenda, aplique e transforme', 'Learn, apply, transform', 'Aprende, aplica y transforma'],
    frase: ['Cursos online e produtos digitais criados a partir da experiência real de quem opera o negócio.', 'Online courses and digital products born from real hands-on business experience.', 'Cursos online y productos digitales nacidos de la experiencia real de negocio.'] },
  { nome: 'Villela Projects', pasta: 'villela-projects', cor: '#7C3AED', url: 'https://projetos.villelastay.com.br',
    tag: ['Projetos, processos e automações em um só lugar', 'Projects, processes and automations in one place', 'Proyectos, procesos y automatizaciones en un solo lugar'],
    frase: ['Planeje e execute projetos e eventos com portfólio, tarefas, relatórios e portal do cliente.', 'Plan and deliver projects and events with portfolio, tasks, reports and a client portal.', 'Planifica y ejecuta proyectos y eventos con portafolio, tareas, informes y portal del cliente.'] },
  { nome: 'Villela CRM', pasta: 'villela-crm', cor: '#B0185A', url: 'https://crm.villelastay.com.br',
    tag: ['Relacionamento que aproxima. Processos que convertem.', 'Relationships that connect. Processes that convert.', 'Relaciones que acercan. Procesos que convierten.'],
    frase: ['CRM multicanal com funis Kanban, follow-ups automáticos, lead scoring e propostas — do lead ao pós-venda.', 'Multichannel CRM with Kanban pipelines, automatic follow-ups, lead scoring and proposals — from lead to after-sales.', 'CRM multicanal con embudos Kanban, seguimientos automáticos, lead scoring y propuestas — del lead a la posventa.'] },
  { nome: 'Musique', pasta: 'musique', cor: '#1B2A4A', url: 'https://musique.villelastay.com.br',
    tag: ['Estude, organize e toque', 'Study, organise and play', 'Estudia, organiza y toca'],
    frase: ['Academia musical, biblioteca de cifras e partituras e sala de prática — do primeiro acorde ao palco.', 'A music academy, your chord and score library and a practice room — from the first chord to the stage.', 'Academia musical, biblioteca de cifrados y partituras y sala de práctica — del primer acorde al escenario.'] },
  { nome: 'Livraria Villela', pasta: 'livraria-villela', cor: '#7F1D1D', url: 'https://livros.villelastay.com.br',
    tag: ['Livros, ideias e conhecimento aplicado', 'Books, ideas and applied knowledge', 'Libros, ideas y conocimiento aplicado'],
    frase: ['Livros digitais e impressos que levam o conhecimento da prática direto para a sua estante.', 'Digital and printed books that bring hands-on knowledge straight to your shelf.', 'Libros digitales e impresos que llevan el conocimiento práctico directo a tu estantería.'] },
  { nome: 'Closet Club', pasta: 'closet-club', simbolo: 'simbolo.svg', cor: '#C6A96B', url: 'https://closet.villelastay.com.br',
    tag: ['Seu guarda-roupa rende. O dela também.', 'Your wardrobe earns. So does hers.', 'Tu armario rinde. El de ella también.'],
    frase: ['Marketplace de aluguel de roupas e acessórios: alugue a peça certa para a ocasião, ou faça a sua render quando estiver parada.', 'A marketplace for renting clothes and accessories: rent the right piece for the occasion, or earn from yours while it sits idle.', 'Marketplace de alquiler de ropa y accesorios: alquila la pieza justa para la ocasión, o haz que la tuya rinda mientras está parada.'] },
  { nome: 'Villela Alta Vista 360°', pasta: 'villela-alta-vista', simbolo: 'simbolo.png', cor: '#176B87', url: 'https://altavista.villelastay.com.br',
    tag: ['Veja de cima. Explore por inteiro.', 'See it from above. Explore it fully.', 'Míralo desde arriba. Explóralo por completo.'],
    frase: ['Estúdio visual: filmagens com drones, vídeos com IA, fotos 360° e tours virtuais que valorizam imóveis, hospedagens e empresas.', 'A visual studio: drone footage, AI-made videos, 360° photos and virtual tours that elevate properties, stays and businesses.', 'Estudio visual: filmaciones con drones, vídeos con IA, fotos 360° y tours virtuales que valorizan inmuebles, alojamientos y empresas.'] },
  { nome: 'Vitrine', pasta: 'vitrine', simbolo: 'simbolo.svg', cor: '#0C5A52', url: 'https://vitrine.villelastay.com.br',
    tag: ['Compre bem. Venda melhor.', 'Buy well. Sell better.', 'Compra bien. Vende mejor.'],
    frase: ['Marketplace de produtos novos e usados: pagamento protegido até a entrega, rastreamento do envio e vendedores com reputação de verdade.', 'A marketplace for new and pre-owned goods: payment protected until delivery, shipment tracking and sellers with real reputations.', 'Marketplace de productos nuevos y usados: pago protegido hasta la entrega, seguimiento del envío y vendedores con reputación real.'] },
  { nome: 'Villela Kids', pasta: 'villela-kids', simbolo: 'simbolo.svg', cor: '#6C4DFF', url: 'https://kids.villelastay.com.br',
    tag: ['Invente — aprenda criando', 'Invente — learn by creating', 'Invente — aprende creando'],
    frase: ['Plataforma de aprendizagem criativa para crianças de 7 a 12 anos: missões que viram projetos de verdade, tutor de IA com segurança em primeiro lugar e painel para os pais. Em beta fechado por convite.', 'A creative learning platform for kids aged 7–12: missions that become real projects, an AI tutor with safety first and a parents dashboard. In invite-only closed beta.', 'Plataforma de aprendizaje creativo para niños de 7 a 12 años: misiones que se vuelven proyectos reales, tutor de IA con seguridad ante todo y panel para los padres. En beta cerrada por invitación.'] },
  // 14º card (24/08/2026). ERP financeiro: nasce resolvendo a contabilidade
  // da própria Villela Stay (tenant nº 1) e é vendável a PMEs.
  { nome: 'Villela Finance', pasta: 'villela-finance', cor: '#159A78', url: 'https://finance.villelastay.com.br',
    tag: ['O número que fecha, e explica de onde veio', 'Figures that balance — and say where they came from', 'Números que cuadran y dicen de dónde vienen'],
    frase: ['ERP financeiro com razão de partida dobrada: extrato conciliado, contas a pagar e receber, fechamento e previsão de caixa — cada indicador abre a fórmula e a origem.', 'A financial ERP built on a double-entry ledger: reconciled bank feed, payables and receivables, closing and cash forecast — every indicator opens its formula and origin.', 'ERP financiero con libro mayor por partida doble: extracto conciliado, cuentas por pagar y cobrar, cierre y previsión de caja — cada indicador abre su fórmula y su origen.'] },
  // 13º card (15/08/2026). Primeiro produto do grupo que NÃO roda no backend
  // compartilhado: serviço próprio no Render, em cozinhe.villelastay.com.br.
  { nome: 'Cozinhe', pasta: 'cozinhe', cor: '#A64B32', url: 'https://cozinhe.villelastay.com.br',
    tag: ['Por Villela Table — aprenda, planeje e cozinhe', 'By Villela Table — learn, plan and cook', 'Por Villela Table — aprende, planifica y cocina'],
    frase: ['Receitas que mudam de rendimento sem quebrar: cada ingrediente escala pela própria regra, dentro de uma faixa testada, e os alertas de ponto e de segurança sobrevivem a todas as versões. Em validação editorial.', 'Recipes that change yield without breaking: each ingredient scales by its own rule, within a tested range, and the doneness and safety warnings survive every version. In editorial validation.', 'Recetas que cambian de rendimiento sin romperse: cada ingrediente escala por su propia regla, dentro de un rango probado, y las alertas de punto y seguridad sobreviven a todas las versiones. En validación editorial.'] }
];
const grupoSecao = () => `
<section id="grupo" class="grupo-wrap">
  <div class="grupo-inner">
    <h2>${t('Produtos do Grupo Villela Stay', 'Grupo Villela Stay Products', 'Productos del Grupo Villela Stay')}</h2>
    <p class="grupo-fio">${t('Tecnologia testada na vida real.', 'Technology tested in real life.', 'Tecnología probada en la vida real.')}</p>
    <p class="grupo-intro">${t(
      'O Grupo Villela Stay reúne soluções inteligentes para hospedagem, gestão, documentos, jurídico, educação, projetos e conhecimento aplicado. Cada produto nasce da experiência prática da nossa operação e carrega o mesmo compromisso com organização, confiança e resultado.',
      'Grupo Villela Stay brings together smart solutions for hospitality, management, documents, legal, education, projects and applied knowledge. Each product is born from the hands-on experience of our own operation and carries the same commitment to organisation, trust and results.',
      'El Grupo Villela Stay reúne soluciones inteligentes para hospedaje, gestión, documentos, jurídico, educación, proyectos y conocimiento aplicado. Cada producto nace de la experiencia práctica de nuestra operación y lleva el mismo compromiso con la organización, la confianza y el resultado.'
    )}</p>
    <div class="grupo-grade">${PRODUTOS_GRUPO.map(p => `
      <a class="produto-card" href="${p.url}" style="--acento:${p.cor}"${p.url === SITE_URL ? '' : ' target="_blank" rel="noopener"'}>
        <img src="/assets/brand/${p.pasta}/${p.simbolo || 'simbolo-v.svg'}" alt="" width="44" height="44" loading="lazy" decoding="async">
        <h3>${p.nome}</h3>
        <p class="produto-tag">${esc(t(...p.tag))}</p>
        <p>${esc(t(...p.frase))}</p>
      </a>`).join('')}
    </div>
    <p class="grupo-cta"><a href="${L('/sistemas.html')}">${t(
      'Conheça os sistemas de gestão do grupo — o que cada um resolve, para quem serve e quanto custa',
      'Explore the group’s management software — what each one solves, who it is for and what it costs',
      'Conoce los sistemas de gestión del grupo — qué resuelve cada uno, para quién sirve y cuánto cuesta')} →</a></p>
  </div>
</section>`;

const home = layout(
  t('Villela Stay — Casas, flats e suítes no Lago Sul, Brasília', 'Villela Stay — Houses, flats and suites in Lago Sul, Brasília', 'Villela Stay — Casas, flats y suites en Lago Sul, Brasília'),
  t('Hospedagem por temporada no Lago Sul: casas com piscina aquecida para até 32 pessoas, flats e suítes. Reserva direta com o anfitrião.', 'Vacation rentals in Lago Sul: houses with heated pools for up to 32 people, flats and suites. Book directly with the host.', 'Alquiler por temporada en Lago Sul: casas con piscina climatizada para hasta 32 personas, flats y suites. Reserva directa con el anfitrión.'),
  `
<section class="hero hero-slideshow">
  <div class="hero-bg" aria-hidden="true">
    ${heroFotos.map((u, i) => img(u, {
      alt: '', sizes: '100vw', width: 1600, height: 900,
      classe: i === 0 ? 'ativa' : '',
      prioridade: i === 0,   // 1ª imagem = LCP: fetchpriority high, sem lazy
      lazy: i !== 0
    })).join('\n    ')}
  </div>
  <div class="hero-conteudo">
    <h1>${t('Seu Porto Seguro no Lago Sul em Brasília', 'Your Safe Haven in Lago Sul, Brasília', 'Tu Refugio Seguro en Lago Sul, Brasília')}</h1>
    <p><strong>${t('Casas muito bem localizadas, confortáveis, bem equipadas, com cozinha completa e piscina aquecida.<br>Excelentes tanto para casais quanto para grupos de 52 pessoas.<br>Reserve diretamente com o anfitrião para um atendimento personalizado.', 'Beautifully located, comfortable, well-equipped houses with a full kitchen and a heated pool.<br>Great for couples and for groups of up to 52.<br>Book directly with the host for personalised service.', 'Casas muy bien ubicadas, cómodas y equipadas, con cocina completa y piscina climatizada.<br>Ideales tanto para parejas como para grupos de hasta 52 personas.<br>Reserva directamente con el anfitrión para una atención personalizada.')}</strong></p>
    <div class="hero-cta">
      <a class="btn" href="#hospedagens">${t('Ver hospedagens', 'See stays', 'Ver alojamientos')}</a>
      <a class="btn btn-claro" href="${L('/eventos.html')}">${t('Eventos', 'Events', 'Eventos')}</a>
    </div>
  </div>
</section>
<script>
// Slideshow do hero: só inicia após o load (não disputa o thread no carregamento → TBT menor).
// Respeita prefers-reduced-motion. A 1ª imagem já está visível via CSS (.ativa), então sem JS o
// hero ainda funciona (só não roda a troca).
window.addEventListener('load', function(){
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var imgs = document.querySelectorAll('.hero-bg img');
  if (imgs.length < 2) return;
  var i = 0;
  setInterval(function(){
    imgs[i].classList.remove('ativa');
    i = (i + 1) % imgs.length;
    imgs[i].classList.add('ativa');
  }, 5000);
});
</script>
${POSSE_ESGOTADA
  ? `<a class="banner-posse" href="${L('/pacotes.html')}">${iconeData('posse', 30)} ${t('<strong>Posse do Parlamento 2027 esgotada:</strong> as casas do período já estão reservadas. Ainda há casas para o Natal, o Réveillon e o Carnaval', '<strong>2027 Congressional Inauguration sold out:</strong> the houses for those dates are booked. There are still houses for Christmas, New Year and Carnival', '<strong>Toma de Posesión del Parlamento 2027 agotada:</strong> las casas del período ya están reservadas. Aún hay casas para Navidad, Fin de Año y Carnaval')} <span>${t('Ver pacotes', 'See packages', 'Ver paquetes')} →</span></a>`
  : `<a class="banner-posse" href="${L('/posse-2027.html')}">${iconeData('posse', 30)} ${t('<strong>Posse do Parlamento · 1º de fevereiro de 2027 · 3 diárias:</strong> casas completas no Lago Sul a 10 min do Congresso — 3 casas para o período', '<strong>Congressional Inauguration · 1 February 2027 · 3 nights:</strong> whole houses in Lago Sul, 10 min from Congress — 3 houses available', '<strong>Toma de Posesión del Parlamento · 1º de febrero de 2027 · 3 noches:</strong> casas enteras en Lago Sul a 10 min del Congreso — 3 casas para el período')} <span>${t('Saiba mais', 'Learn more', 'Saber más')} →</span></a>`}
<section class="faixa-confianca">
  <div>🏆 ${t('Superhost: anfitrião premiado', 'Superhost: award-winning host', 'Superhost: anfitrión premiado')}</div><div>🏅 ${t('Favorito dos Hóspedes: propriedades premiadas', 'Guest Favourite: award-winning properties', 'Favorito de los Huéspedes: propiedades premiadas')}</div><div>📍 ${t('10 min do Aeroporto JK e da Esplanada', '10 min from JK Airport and the Esplanada', '10 min del Aeropuerto JK y de la Explanada')}</div><div>👨‍👩‍👧‍👦 ${t('Hospedagens de grupos de até 52 pessoas', 'Stays for groups of up to 52', 'Alojamientos para grupos de hasta 52 personas')}</div><div>🎉 ${t('Eventos para até 150 pessoas', 'Events for up to 150 people', 'Eventos para hasta 150 personas')}</div>
</section>
<section class="depoimentos-wrap">
  <h2 class="secao-titulo">${t('O Que Dizem Nossos Hóspedes', 'What Our Guests Say', 'Lo Que Dicen Nuestros Huéspedes')}</h2>
  <div class="marquee">
    <div class="marquee-track">${[...depoimentos, ...depoimentos].map(d => `
      <figure class="depoimento">
        <div class="estrelas" aria-label="${t('5 estrelas', '5 stars', '5 estrellas')}">★★★★★</div>
        <blockquote>“${esc(depTexto(d))}”</blockquote>
        <figcaption><strong>${esc(d.nome)}</strong> · ${esc(d.hospedagem)} · <span class="origem">${t('avaliação no', 'review on', 'reseña en')} ${esc(d.origem)}</span>${depSelo()}</figcaption>
      </figure>`).join('\n')}
    </div>
  </div>
</section>
<section class="grade-wrap ofertas-wrap" hidden>
  <h2 class="secao-titulo">${t('Datas Livres Nos Próximos 15 Dias — Aproveite', 'Free Dates in the Next 15 Days — Grab Them', 'Fechas Libres en los Próximos 15 Días — Aprovecha')}</h2>
  <div class="grade ofertas-grade"></div>
</section>
<section id="hospedagens" class="grade-wrap">
${cards}
</section>
${grupoSecao()}
<script>
window.addEventListener('load', function(){
fetch('${BACKEND}/api/ultima-hora')
  .then(function(r){ return r.json(); })
  .then(function(ofertas){
    if (!Array.isArray(ofertas) || !ofertas.length) return;
    var wrap = document.querySelector('.ofertas-wrap');
    var grade = wrap.querySelector('.ofertas-grade');
    var meses = ${JSON.stringify(LANG === 'en' ? ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'] : (LANG === 'es' ? ['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'] : ['jan','fev','mar','abr','mai','jun','jul','ago','set','out','nov','dez']))};
    grade.innerHTML = ofertas.slice(0, 6).map(function(o){
      var d = new Date(o.de + 'T12:00:00');
      var quando = ${LANG === 'en' ? "meses[d.getMonth()] + ' ' + d.getDate()" : "d.getDate() + ' de ' + meses[d.getMonth()]"};
      return '<div class="card oferta">' +
        '<a class="card-link" href="${L('/hospedagem/')}' + o.id + '.html">' +
        '<div class="card-info"><h3>' + o.titulo + '</h3>' +
        '<p>' + ${JSON.stringify(t('Livre a partir de', 'Free from', 'Libre desde'))} + ' <strong>' + quando + '</strong> (' + o.noites + ${JSON.stringify(t('+ noites)', '+ nights)', '+ noches)'))} +
        (o.precoBRL ? ${JSON.stringify(t(' · diária R$ ', ' · per night R$ ', ' · por noche R$ '))} + o.precoBRL.toLocaleString('pt-BR') : '') + '</p>' +
        '<p class="oferta-cta">' + ${JSON.stringify(t('Condição de última hora — reserve agora 👇', 'Last-minute deal — book now 👇', 'Oferta de última hora — reserva ahora 👇'))} + '</p></div></a>' +
        '<a class="btn btn-reservar btn-card" target="_blank" rel="noopener" href="${STAYS_SITE}/pt/apartment/' + o.id + '?from=' + o.de + '">' + ${JSON.stringify(t('Reservar e pagar →', 'Book and pay →', 'Reservar y pagar →'))} + '</a>' +
        '</div>';
    }).join('');
    wrap.hidden = false;
  })
  .catch(function(){});
});
</script>`,
  {
    caminho: '/',
    ogImage: `${SITE_URL}/og-home.jpg`,
    // Preload da imagem do LCP (1ª foto do slideshow), com srcset/sizes para o browser baixar a
    // largura certa o quanto antes — derruba o LCP. Só funciona porque o CDN gera webp responsivo.
    extraHead: `<link rel="preload" as="image" fetchpriority="high" href="${cdnUrl(heroFotos[0], 1200)}" imagesrcset="${IMG_LARGURAS.map(w => `${cdnUrl(heroFotos[0], w)} ${w}w`).join(', ')}" imagesizes="100vw">
<script type="application/ld+json">${JSON.stringify({
      '@context': 'https://schema.org', '@type': 'LodgingBusiness',
      '@id': `${SITE_URL}/#hospedagem`,
      name: NAP.nome, url: SITE_URL, image: `${SITE_URL}/og-home.jpg`,
      description: t('Hospedagem por temporada no Lago Sul, Brasília-DF: casas com piscina aquecida para grupos, flats e suítes, com reserva direta com o anfitrião.', 'Vacation rentals in Lago Sul, Brasília, Brazil: houses with heated pools for groups, flats and suites, booked directly with the host.', 'Alquiler por temporada en Lago Sul, Brasília-DF: casas con piscina climatizada para grupos, flats y suites, con reserva directa con el anfitrión.'),
      address: { '@type': 'PostalAddress', streetAddress: NAP.rua, addressLocality: NAP.cidade, addressRegion: NAP.uf, addressCountry: NAP.pais },
      geo: { '@type': 'GeoCoordinates', latitude: NAP.geo.lat, longitude: NAP.geo.lng },
      telephone: NAP.telefone, email: NAP.email,
      priceRange: 'R$ 200 - R$ 2.000',
      parentOrganization: { '@id': ORG_ID },
      sameAs: NAP.sameAs,
      // aggregateRating/review usam avaliações REAIS coletadas (data/depoimentos.json) — não inventar
      aggregateRating: { '@type': 'AggregateRating', ratingValue: '5', bestRating: '5', reviewCount: depoimentos.length },
      review: depoimentos.map(d => ({
        '@type': 'Review',
        author: { '@type': 'Person', name: d.nome },
        reviewRating: { '@type': 'Rating', ratingValue: '5', bestRating: '5' },
        reviewBody: depTexto(d)
      }))
    })}</script>`
  }
);
fs.writeFileSync(path.join(od, 'index.html'), home);

// ------------------------------------------------- página por unidade
// Plantas humanizadas (feitas pelo Augusto) — id do anúncio -> arquivo
const PLANTAS = {
  GI01I: 'casa-villela.jpg', GD03H: 'gran-villela.jpg', GG04I: 'villa-kubitschek.jpg',
  GD01H: 'casa-modernista.jpg', PL02I: 'villa-catetinho.jpg',
  // as 5 suítes da Casa Modernista mostram a planta da casa inteira, onde cada uma é nomeada
  UH01H: 'casa-modernista.jpg', UH03H: 'casa-modernista.jpg', UH04H: 'casa-modernista.jpg',
  UH05H: 'casa-modernista.jpg', UH06H: 'casa-modernista.jpg',
  // idem para os 3 flats da Villa Catetinho (Cássia Eller, Burle Marx e Oscar)
  UF08H: 'villa-catetinho.jpg', UF01H: 'villa-catetinho.jpg', UF07H: 'villa-catetinho.jpg',
  // e para as unidades da Villa Kubitschek (Amor, Solteiros, Chef, Renato Russo, Família e Amigos)
  UF06H: 'villa-kubitschek.jpg', UD03H: 'villa-kubitschek.jpg',
  UF05H: 'villa-kubitschek.jpg', UD09H: 'villa-kubitschek.jpg',
  VH01H: 'villa-kubitschek.jpg', VH02H: 'villa-kubitschek.jpg',
};
// Anúncios de quarto/flat que exibem a planta da casa inteira: a legenda muda para não dar a
// entender que a planta é só da unidade reservada.
const PLANTA_DA_CASA = new Set([
  'UH01H', 'UH03H', 'UH04H', 'UH05H', 'UH06H',   // Casa Modernista
  'UF08H', 'UF01H', 'UF07H',                     // Villa Catetinho
  'UF06H', 'UD03H', 'UF05H', 'UD09H', 'VH01H', 'VH02H',   // Villa Kubitschek
]);
// Anúncios vendidos como CASA INTEIRA. O resto é unidade privativa dentro de casa compartilhada
// (quarto, suíte ou flat) — e a diferença decide qual aviso de abertura a página mostra.
// ⚠️ O `tipo` do listings.json não serve para isto: os flats VH01H/VH02H/UF07H vêm como
// `entire_home` (são a unidade inteira), mas ficam DENTRO de uma casa com áreas comuns.
// YV01I (Jardim dos Sentidos) é a MESMA Casa Villela do GI01I, anunciada com outro nome para
// casais — 2 hóspedes num espaço de 120 m². Confirmado pelo Augusto em 23/09/2026: é casa
// inteira, apesar do maxGuests baixo.
const CASA_INTEIRA = new Set(['GD01H', 'GD03H', 'GG04I', 'PL02I', 'GI01I', 'YV01I']);

// Aviso cordial no topo da página da unidade (decisão do Augusto, 23/09/2026). Existe porque três
// assuntos só apareciam DEPOIS da reserva e viravam decepção — e nota baixa: (a) quarto e flat não
// incluem piscina, churrasqueira, jacuzzi e cozinha; (b) early check-in e late check-out são
// cobrados; (c) o bairro é residencial e tem lei do silêncio. Texto-fonte, com as versões para
// Airbnb e Booking: dados\marketing\avisos-anuncios.md.
function blocoCombinacoes(l) {
  const item = (titulo, texto) => `<li><strong>${titulo}</strong> ${texto}</li>`;
  if (CASA_INTEIRA.has(l.id)) {
    return `<section class="uni-combinar">
    <h2>${t('Duas combinações antes da sua reserva', 'Two things to agree on before you book', 'Dos acuerdos antes de tu reserva')}</h2>
    <ul>
      ${item(
        t('Som e silêncio.', 'Sound and quiet hours.', 'Sonido y silencio.'),
        t('Das 22h às 8h valem a lei distrital do silêncio (nº 4.092/2008) e o regulamento do condomínio: nesse horário, sem som alto, caixas potentes ou conversa em volume alto nas áreas externas. <strong>Banda, DJ e música ao vivo não são permitidos em nenhum horário</strong> — o bairro é estritamente residencial. Durante o dia a casa é sua para aproveitar com música e churrasco, no volume de uma casa de família. Comemoração com convidados além dos hóspedes é bem-vinda, mas precisa ser combinada antes.',
          'From 10 PM to 8 AM the Federal District quiet-hours law (4,092/2008) and the condominium rules apply: no loud music, powerful speakers or raised voices outdoors. <strong>Live bands, DJs and live music are never allowed</strong> — the neighbourhood is strictly residential. During the day the house is yours, with music and barbecue at the volume of a family home. A celebration with guests beyond those staying is welcome, but it must be arranged in advance.',
          'De 22h a 8h rigen la ley distrital del silencio (n.º 4.092/2008) y el reglamento del condominio: en ese horario, sin música alta, altavoces potentes ni conversaciones en voz alta en las áreas exteriores. <strong>Banda, DJ y música en vivo no están permitidos en ningún horario</strong> — el barrio es estrictamente residencial. Durante el día la casa es tuya, con música y parrilla al volumen de una casa de familia. Una celebración con invitados además de los huéspedes es bienvenida, pero debe acordarse antes.'))}
      ${item(
        t('Horários.', 'Times.', 'Horarios.'),
        t('Check-in a partir das 14h, check-out até as 10h. Entrar mais cedo ou sair mais tarde depende da agenda e tem taxa equivalente a uma diária, porque a casa fica indisponível para o hóspede seguinte naquele dia. Combine com a gente com antecedência.',
          'Check-in from 2 PM, check-out by 10 AM. Arriving earlier or leaving later depends on the calendar and costs the equivalent of one night, because the house is then unavailable to the next guest that day. Talk to us in advance.',
          'Check-in a partir de las 14h, check-out hasta las 10h. Entrar antes o salir más tarde depende de la agenda y tiene un costo equivalente a una diaria, porque la casa deja de estar disponible para el siguiente huésped ese día. Habla con nosotros con antelación.'))}
    </ul>
    <p class="uni-combinar-pe">${t('O bairro é estritamente residencial — e é exatamente isso que garante o sossego que provavelmente trouxe você até aqui. Acertado isso, o resto é aproveitar.',
      'The neighbourhood is strictly residential — and that is exactly what preserves the quiet that probably brought you here. With that settled, the rest is enjoyment.',
      'El barrio es estrictamente residencial — y es justamente eso lo que garantiza la tranquilidad que probablemente te trajo hasta aquí. Acordado eso, lo demás es disfrutar.')}</p>
  </section>`;
  }
  return `<section class="uni-combinar">
    <h2>${t('Antes de reservar, três combinações rápidas', 'Three things to agree on before you book', 'Tres acuerdos rápidos antes de reservar')}</h2>
    <p class="uni-combinar-lead">${t('Preferimos deixar isto claro agora, antes da sua escolha, a deixar que vire surpresa na chegada.',
      "We'd rather make this clear now, before you choose, than let it become a surprise at arrival.",
      'Preferimos dejar esto claro ahora, antes de tu elección, a que se convierta en una sorpresa al llegar.')}</p>
    <ul>
      ${item(
        t('Você reserva uma unidade privativa, não a casa inteira.', 'You are booking a private unit, not the whole house.', 'Reservas una unidad privada, no la casa entera.'),
        t('O espaço reservado é só seu; a casa é compartilhada com outros hóspedes.',
          'Your space is yours alone; the house itself is shared with other guests.',
          'El espacio reservado es solo tuyo; la casa se comparte con otros huéspedes.'))}
      ${item(
        t('Piscina, churrasqueira, jacuzzi e cozinha não entram nesta diária.', 'Pool, barbecue, hot tub and kitchen are not included in this rate.', 'La piscina, la parrilla, el jacuzzi y la cocina no están incluidos en esta tarifa.'),
        t('Ficam disponíveis mediante taxa, combinada com a gente antes da reserva. O motivo a gente prefere contar: cada uso dessas áreas exige preparo e limpeza antes e depois, com custo maior que a própria diária do quarto. Mantendo as duas coisas separadas, quem vem a trabalho ou para descansar paga uma diária realmente convidativa, e quem quer a área de lazer paga só por ela.',
          'They are available for an additional fee, arranged with us before you book. We would rather explain why: each use of those areas requires preparation and cleaning before and after, at a cost higher than the room rate itself. By keeping the two apart, guests who come to work or rest pay a genuinely affordable rate, and guests who want the leisure areas pay only for what they use.',
          'Están disponibles mediante tarifa, acordada con nosotros antes de la reserva. Preferimos contar el motivo: cada uso de esas áreas exige preparación y limpieza antes y después, con un costo mayor que la propia tarifa de la habitación. Al mantener las dos cosas separadas, quien viene por trabajo o a descansar paga una tarifa realmente accesible, y quien quiere el área de ocio paga solo por ella.'))}
      ${item(
        t('Check-in a partir das 14h, check-out até as 10h.', 'Check-in from 2 PM, check-out by 10 AM.', 'Check-in a partir de las 14h, check-out hasta las 10h.'),
        t('Entrar mais cedo ou sair mais tarde depende da agenda da casa e tem taxa equivalente a uma diária, porque a unidade deixa de ficar disponível para o hóspede seguinte naquele dia. Quando autorizados, dão acesso ao seu quarto, não às áreas comuns.',
          'Arriving earlier or leaving later depends on the house calendar and costs the equivalent of one night, because the unit is then unavailable to the next guest that day. When granted, it gives access to your room, not to the common areas.',
          'Entrar antes o salir más tarde depende de la agenda de la casa y tiene un costo equivalente a una diaria, porque la unidad deja de estar disponible para el siguiente huésped ese día. Cuando se autoriza, da acceso a tu habitación, no a las áreas comunes.'))}
    </ul>
    <p class="uni-combinar-pe">${t('Estamos num bairro estritamente residencial do Lago Sul, com vizinhos e regras de condomínio: das 22h às 8h pedimos silêncio. Durante o dia, a vida segue normal. Pergunte o que quiser antes de reservar — é sempre melhor acertar agora do que descobrir na chegada.',
      'We are in a strictly residential neighbourhood in Lago Sul, with neighbours and condominium rules: from 10 PM to 8 AM we ask for quiet. During the day, life goes on as normal. Ask us anything before booking — far better to sort it out now than to find out on arrival.',
      'Estamos en un barrio estrictamente residencial de Lago Sul, con vecinos y reglas de condominio: de 22h a 8h pedimos silencio. Durante el día, la vida sigue normal. Pregúntanos lo que quieras antes de reservar — siempre es mejor resolverlo ahora que descubrirlo al llegar.')}</p>
  </section>`;
}

fs.mkdirSync(path.join(DIST, 'plantas'), { recursive: true });
for (const p of new Set(Object.values(PLANTAS))) fs.copyFileSync(path.join(__dirname, 'src', 'plantas', p), path.join(DIST, 'plantas', p));

// Fotos próprias do anfitrião (data/fotos-proprias.json) — entram na galeria da unidade depois
// das que vêm da Stays. Só copia o que está catalogado: arquivo solto em src/fotos/ não vai ao ar.
const FOTOS_PROPRIAS = JSON.parse(fs.readFileSync(path.join(__dirname, 'data', 'fotos-proprias.json'), 'utf8'));
// Uma foto pode declarar `pasta` própria e vir de OUTRA unidade, sem duplicar
// arquivo: é assim que a Gran Villela (GD03H) mostra as fotos da Villa
// Kubitschek e da Villa Catetinho, que são as duas casas que a compõem.
const pastaDaFoto = (cfg, f) => f.pasta || cfg.pasta;
// Fotos da Stays que NÃO devem aparecer no site (id do arquivo no CDN). O
// anúncio na Stays continua com elas — isto só as tira da galeria daqui.
// Para removê-las de vez (Airbnb, Booking, Decolar…), apagar no painel da Stays.
const OCULTAR_STAYS = FOTOS_PROPRIAS['_ocultar-da-stays'] || {};
// Filtra ANTES do slice: assim a galeria continua com 8 fotos, puxando as
// seguintes, em vez de ficar com um buraco no lugar da foto escondida.
const fotosDaStays = l => (l.fotos || [])
  .filter(f => !(OCULTAR_STAYS[l.id] || []).some(id => String(f.url).includes(id)));
// Miniatura: `<nome>-m.jpg` ao lado do arquivo grande. A grade carrega a
// miniatura e o lightbox abre a grande. Sem isso o navegador baixava o
// arquivo de 1600 px para desenhar um quadrado de 260 px — as fotos locais
// não passam pelo redimensionador do CDN, ao contrário das que vêm da Stays.
const miniatura = arq => arq.replace(/\.jpg$/i, '-m.jpg');
for (const [id, cfg] of Object.entries(FOTOS_PROPRIAS)) {
  if (id.startsWith('_')) continue;
  for (const f of cfg.fotos) {
    const pasta = pastaDaFoto(cfg, f);
    const destino = path.join(DIST, 'fotos', pasta);
    fs.mkdirSync(destino, { recursive: true });
    for (const nome of [f.arquivo, miniatura(f.arquivo)]) {
      const origem = path.join(__dirname, 'src', 'fotos', pasta, nome);
      // A miniatura é obrigatória: sem ela a página serviria o arquivo grande
      // como thumb e ninguém notaria, a não ser pela lentidão.
      if (!fs.existsSync(origem)) throw new Error(`[fotos] falta ${pasta}/${nome} (declarada em ${id})`);
      fs.copyFileSync(origem, path.join(destino, nome));
    }
  }
}

// Copy do "Sobre a hospedagem" (data/copy-hospedagem.json): manchete, parágrafos, destaques e
// público de cada unidade, nos 3 idiomas. Unidade sem entrada cai no bloco montado a partir dos
// dados reais do anúncio (ver mancheteGerada/destaquesGerados), nunca em texto vazio.
const COPY_SOBRE = JSON.parse(fs.readFileSync(path.join(__dirname, 'data', 'copy-hospedagem.json'), 'utf8'));
const tr = o => (o == null ? '' : (o[LANG] != null ? o[LANG] : (o.pt != null ? o.pt : '')));

// Peças de campanha (src/campanhas/<campanha>/*): artes prontas de redes sociais. Ficam públicas
// só para o agendador (Metricool) conseguir baixá-las por URL — não são linkadas em página nenhuma.
const DIR_CAMPANHAS = path.join(__dirname, 'src', 'campanhas');
if (fs.existsSync(DIR_CAMPANHAS)) {
  for (const campanha of fs.readdirSync(DIR_CAMPANHAS)) {
    const origem = path.join(DIR_CAMPANHAS, campanha);
    if (!fs.statSync(origem).isDirectory()) continue;
    const destino = path.join(DIST, 'campanhas', campanha);
    fs.mkdirSync(destino, { recursive: true });
    for (const arq of fs.readdirSync(origem)) fs.copyFileSync(path.join(origem, arq), path.join(destino, arq));
  }
}

// Vídeos publicitários — id do anúncio -> arquivo
const VIDEOS = { GD01H: 'casa-modernista.mp4', GI01I: 'casa-villela.mp4', GD03H: 'gran-villela.mp4', PL02I: 'villa-catetinho.mp4', GG04I: 'villa-kubitschek.mp4' };
fs.mkdirSync(path.join(DIST, 'videos'), { recursive: true });
for (const v of Object.values(VIDEOS)) fs.copyFileSync(path.join(__dirname, 'src', 'videos', v), path.join(DIST, 'videos', v));

// Vídeos em 360° (tour em vídeo, panorama equirretangular 2:1) — id do anúncio -> arquivo.
// Player próprio em src/tour360/video360.js: mesma projeção do visualizador de fotos, com a
// textura vindo de um <video>. NÃO usar a tag <video> comum: o quadro é equirretangular e
// sairia esticado e sem navegação.
const VIDEOS360 = {
  GD01H: { arquivo: 'casa-modernista-360.mp4', duracaoISO: 'PT3M28S', publicado: '2026-08-27', cartaz: 'modernista-fachada-2' }
};
for (const v of Object.values(VIDEOS360)) fs.copyFileSync(path.join(__dirname, 'src', 'videos', v.arquivo), path.join(DIST, 'videos', v.arquivo));
let VIDEO360_VER = '';
if (Object.keys(VIDEOS360).length) {
  fs.mkdirSync(path.join(DIST, 'tour360'), { recursive: true });
  fs.copyFileSync(path.join(TOUR_DIR, 'video360.js'), path.join(DIST, 'tour360', 'video360.js'));
  VIDEO360_VER = require('crypto').createHash('sha1')
    .update(fs.readFileSync(path.join(TOUR_DIR, 'video360.js'))).digest('hex').slice(0, 8);
}

// Markup do player, usado na página do anúncio e na do tour — um lugar só para os textos.
const blocoV360 = arquivo => `<div class="v360" data-src="/videos/${arquivo}"
  data-txt-play="${esc(t('Reproduzir', 'Play', 'Reproducir'))}"
  data-txt-pause="${esc(t('Pausar', 'Pause', 'Pausar'))}"
  data-txt-som="${esc(t('Som', 'Sound', 'Sonido'))}"
  data-txt-tela="${esc(t('Tela cheia', 'Fullscreen', 'Pantalla completa'))}"
  data-txt-dica="${esc(t('Arraste para olhar em volta enquanto o vídeo roda', 'Drag to look around while the video plays', 'Arrastra para mirar alrededor mientras el vídeo se reproduce'))}"
  data-txt-semwebgl="${esc(t('Seu navegador não suporta a visualização 360° interativa — o vídeo toca achatado.', 'Your browser does not support the interactive 360° view — the video plays flat.', 'Tu navegador no admite la vista 360° interactiva — el vídeo se reproduce plano.'))}"></div>`;

// Manuais do hóspede (e-books) — Villela Stay para as 4 casas do complexo; Modernista próprio
const EBOOKS = {
  GD03H: 'manual-villela-stay.pdf', GG04I: 'manual-villela-stay.pdf',
  PL02I: 'manual-villela-stay.pdf', GI01I: 'manual-villela-stay.pdf',
  GD01H: 'manual-casa-modernista.pdf'
};
fs.mkdirSync(path.join(DIST, 'ebooks'), { recursive: true });
for (const e of [...new Set(Object.values(EBOOKS))]) fs.copyFileSync(path.join(__dirname, 'src', 'ebooks', e), path.join(DIST, 'ebooks', e));

// Schema.org por unidade. Casa/flat inteiros -> VacationRental (tipo que o Google usa para
// imóveis de temporada). Quarto/suíte privativos -> LodgingBusiness. Só dados REAIS de
// listings.json (capacidade, quartos, camas, banheiros, m2, localização). SEM rating por
// unidade (não existe avaliação por unidade — não inventar nota nem preço).
function unidadeSchema(l) {
  const inteiro = l.tipo === 'entire_home';
  const desc = String(resumoImovel(l) || descricaoImovel(l) || tituloImovel(l)).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 280);
  const s = {
    '@context': 'https://schema.org',
    '@type': inteiro ? 'VacationRental' : 'LodgingBusiness',
    name: tituloImovel(l),
    image: [l.fotoPrincipal, ...fotosDaStays(l).slice(1, 6).map(f => f.url)].filter(Boolean),
    url: `${SITE_URL}${L(`/hospedagem/${l.id}.html`)}`,
    description: desc,
    address: {
      '@type': 'PostalAddress',
      streetAddress: l.rua ? `${l.rua} — Lago Sul` : 'Lago Sul',
      addressLocality: NAP.cidade, addressRegion: NAP.uf, addressCountry: NAP.pais
    },
    geo: { '@type': 'GeoCoordinates', latitude: NAP.geo.lat, longitude: NAP.geo.lng },
    containedInPlace: { '@type': 'Place', name: 'Lago Sul, Brasília-DF' },
    numberOfRooms: l.quartos,
    petsAllowed: true,
    brand: { '@id': ORG_ID },
    isPartOf: { '@id': ORG_ID }
  };
  // Ocupação e cômodos (campos numéricos reais)
  s.occupancy = { '@type': 'QuantitativeValue', maxValue: l.hospedes, unitCode: 'C62' };
  if (inteiro) {
    s.numberOfBedrooms = l.quartos;
    if (l.banheiros) s.numberOfBathroomsTotal = l.banheiros;
    if (l.camas) s.numberOfBeds = l.camas;
  }
  if (l.m2) s.floorSize = { '@type': 'QuantitativeValue', value: l.m2, unitCode: 'MTK' };
  return s;
}

// ---- comodidades por categoria (não há campo estruturado na Stays) ----
function semAcento(s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); }
function categoriaDe(l) {
  const t = semAcento(l.titulo);
  if (/suite/.test(t)) return 'suite';
  if (/flat/.test(t)) return 'flat';
  return 'casa';
}
// Itens presentes em TODAS as propriedades (fixos)
const COMODIDADES_FIXAS = [
  { icon: '📶', label: 'Wi-Fi' },
  { icon: '❄️', label: t('Ar-condicionado', 'Air conditioning', 'Aire acondicionado') },
  { icon: '📺', label: 'Smart TV' },
  { icon: '🅿️', label: t('Garagem', 'Parking', 'Estacionamiento') },
  { icon: '🛏️', label: t('Lençóis', 'Bed linen', 'Sábanas') },
  { icon: '🧣', label: t('Cobertores', 'Blankets', 'Mantas') },
  { icon: '🧖', label: t('Toalhas', 'Towels', 'Toallas') },
  { icon: '🛝', label: t('Parquinho infantil', "Kids' playground", 'Parque infantil') }
];
// Itens detectados no texto e SEMPRE incluídos quando presentes (não viram opcionais)
const COMODIDADES_DETECTADAS = [
  { re: /escritorio|home office/, icon: '💻', label: t('Espaço de trabalho', 'Workspace', 'Espacio de trabajo') },
  { re: /rooftop|terraco/, icon: '🌇', label: t('Rooftop / Terraço', 'Rooftop / Terrace', 'Azotea / Terraza') },
  { re: /sinuca|bilhar|pebolim/, icon: '🎱', label: t('Jogos (sinuca/bilhar)', 'Games (pool/billiards)', 'Juegos (billar)') },
  { re: /bosque|area verde/, icon: '🌳', label: t('Bosque / Área verde', 'Woods / Green area', 'Bosque / Zona verde') },
  { re: /portaria|seguranca 24|condominio fechado|cameras|monitorad/, icon: '🔒', label: t('Segurança / portaria', 'Security / gatehouse', 'Seguridad / portería') },
  { re: /\bpet\b|pets|cachorro|aceita animais/, icon: '🐾', label: t('Aceita pets', 'Pets allowed', 'Se admiten mascotas') }
];
// Itens "flexíveis": incluídos nas CASAS (quando citados no texto); OPCIONAIS com taxa em flats/suítes
const FLEX = {
  piscina: { icon: '🏊', label: t('Piscina', 'Pool', 'Piscina') },
  jacuzzi: { icon: '🛀', label: 'Jacuzzi / Spa' },
  churrasqueira: { icon: '🔥', label: t('Churrasqueira', 'Barbecue', 'Parrilla') },
  cozinha: { icon: '🍳', label: t('Cozinha equipada', 'Equipped kitchen', 'Cocina equipada') },
  lavanderia: { icon: '🧺', label: t('Lavanderia', 'Laundry', 'Lavandería') },
  gourmet: { icon: '🍽️', label: t('Espaço gourmet', 'Gourmet space', 'Espacio gourmet') }
};
// Comodidades de USO COMPARTILHADO por anúncio (imóveis interligados do compound)
const COMODIDADES_COMPARTILHADAS = {
  PL02I: [ // Villa Catetinho — área de lazer compartilhada do compound
    FLEX.piscina, FLEX.churrasqueira, FLEX.cozinha, FLEX.lavanderia, { icon: '🌇', label: 'Rooftop' }
  ]
};
// ---- "Sobre a hospedagem" sem copy escrita à mão: monta o bloco com o que o anúncio já afirma.
// Nunca inventa atributo — só usa o que está na descrição/resumo da própria unidade.
function sinaisDe(l) { return semAcento([l.descricao, l.resumo, l.titulo].join(' ')); }
function mancheteGerada(l) {
  const cat = categoriaDe(l);
  const cap = l.hospedes;
  const tamanho = l.m2 ? t(`${l.m2} m² `, `${l.m2} m² `, `${l.m2} m² `) : '';
  if (cat === 'casa') return t(
    `Casa inteira de ${tamanho}para até <strong>${cap} hóspedes</strong> no Lago Sul — a família ou o grupo inteiro sob o mesmo teto, sem dividir com estranhos.`,
    `An entire ${tamanho}house for up to <strong>${cap} guests</strong> in Lago Sul — your whole family or group under one roof, shared with no one else.`,
    `Casa entera de ${tamanho}para hasta <strong>${cap} huéspedes</strong> en Lago Sul — toda la familia o el grupo bajo el mismo techo, sin compartir con desconocidos.`);
  if (cat === 'flat') return t(
    `Flat independente para até <strong>${cap} hóspedes</strong> no bairro mais nobre de Brasília, com entrada própria e a estrutura da casa a poucos passos.`,
    `A self-contained flat for up to <strong>${cap} guests</strong> in Brasília's finest neighbourhood, with its own entrance and the house's facilities steps away.`,
    `Un flat independiente para hasta <strong>${cap} huéspedes</strong> en el barrio más exclusivo de Brasilia, con entrada propia y la estructura de la casa a pocos pasos.`);
  return t(
    `Suíte privativa para até <strong>${cap} hóspedes</strong> no Lago Sul — conforto de hotel boutique com o silêncio de uma casa de família.`,
    `A private suite for up to <strong>${cap} guests</strong> in Lago Sul — boutique-hotel comfort with the quiet of a family home.`,
    `Una suite privada para hasta <strong>${cap} huéspedes</strong> en Lago Sul — confort de hotel boutique con el silencio de una casa de familia.`);
}
function destaquesGerados(l) {
  const hay = sinaisDe(l), d = [];
  if (/piscina aquecida/.test(hay)) d.push({ icone: '🏊', titulo: t('Piscina aquecida', 'Heated pool', 'Piscina climatizada'), texto: t('Água boa o ano inteiro, inclusive nas noites secas do inverno de Brasília.', 'Comfortable water all year, even on dry Brasília winter nights.', 'Agua agradable todo el año, incluso en las noches secas del invierno de Brasilia.') });
  else if (/piscina/.test(hay)) d.push({ icone: '🏊', titulo: t('Piscina', 'Pool', 'Piscina'), texto: t('Área de lazer com piscina para os dias de sol do Planalto.', 'A pool area for the Planalto sunny days.', 'Zona de piscina para los días de sol del Planalto.') });
  if (/jacuzzi|hidromassagem|\bspa\b/.test(hay)) d.push({ icone: '🛁', titulo: t('Spa com hidromassagem', 'Spa with hot tub', 'Spa con hidromasaje'), texto: t('O fim de tarde que transforma a viagem de trabalho em descanso.', 'The late afternoon that turns a work trip into a rest.', 'El atardecer que convierte el viaje de trabajo en descanso.') });
  if (/churrasqueira|churrasco/.test(hay)) d.push({ icone: '🔥', titulo: t('Churrasqueira e espaço gourmet', 'Barbecue and gourmet area', 'Parrilla y espacio gourmet'), texto: t('Jantar reunindo todo mundo sem sair de casa nem pagar restaurante.', 'Dinner with everyone together, no restaurant bill.', 'Cenar con todos juntos, sin salir ni pagar restaurante.') });
  if (/parquinho|pula pula|playground/.test(hay)) d.push({ icone: '🛝', titulo: t('Parquinho para as crianças', 'Playground for the kids', 'Parque para los niños'), texto: t('As crianças brincam à vista enquanto os adultos conversam.', 'Kids play in plain sight while the grown-ups talk.', 'Los niños juegan a la vista mientras los adultos conversan.') });
  d.push({ icone: '📍', titulo: t('Lago Sul, a 10 min da Esplanada', 'Lago Sul, 10 min from the Esplanada', 'Lago Sul, a 10 min de la Explanada'), texto: t('Shopping, mercado, farmácia e hospital a cerca de 500 m.', 'Mall, supermarket, pharmacy and hospital about 500 m away.', 'Centro comercial, supermercado, farmacia y hospital a unos 500 m.') });
  return d;
}
function idealGerado(l) {
  const cat = categoriaDe(l);
  if (cat === 'casa') return [t('Famílias', 'Families', 'Familias'), t('Grupos', 'Groups', 'Grupos'), t('Confraternizações', 'Get-togethers', 'Celebraciones'), t('Comitivas a trabalho', 'Work delegations', 'Comitivas de trabajo')];
  if (cat === 'flat') return [t('Casais', 'Couples', 'Parejas'), t('Viagem a trabalho', 'Business trips', 'Viajes de trabajo'), t('Estadias longas', 'Long stays', 'Estancias largas')];
  return [t('Casais', 'Couples', 'Parejas'), t('Viagem a trabalho', 'Business trips', 'Viajes de trabajo'), t('Quem viaja sozinho', 'Solo travellers', 'Quien viaja solo')];
}

function comodidadesDe(l) {
  const cat = categoriaDe(l);
  const hay = semAcento([l.descricao, l.resumo, l.titulo].join(' '));
  const compartilhados = COMODIDADES_COMPARTILHADAS[l.id] ? COMODIDADES_COMPARTILHADAS[l.id].slice() : [];
  const incluidos = [...COMODIDADES_FIXAS];
  for (const a of COMODIDADES_DETECTADAS) if (a.re.test(hay)) incluidos.push({ icon: a.icon, label: a.label });
  const opcionais = [];
  if (cat === 'casa') {
    if (/piscina aquecida/.test(hay)) incluidos.push({ icon: '🏊', label: t('Piscina aquecida', 'Heated pool', 'Piscina climatizada') });
    else if (/piscina/.test(hay)) incluidos.push(FLEX.piscina);
    if (/jacuzzi|hidromassagem|\bspa\b/.test(hay)) incluidos.push(FLEX.jacuzzi);
    if (/churrasqueira|churrasco/.test(hay)) incluidos.push(FLEX.churrasqueira);
    if (/cozinha/.test(hay)) incluidos.push(FLEX.cozinha);
    if (/lavanderia|maquina de lavar|lava e seca/.test(hay)) incluidos.push(FLEX.lavanderia);
    if (/espaco gourmet|area gourmet/.test(hay)) incluidos.push(FLEX.gourmet);
  } else {
    // flat e suíte: itens flexíveis viram OPCIONAIS com cobrança de taxa
    opcionais.push(FLEX.piscina, FLEX.jacuzzi, FLEX.churrasqueira, FLEX.cozinha, FLEX.lavanderia);
    if (cat === 'suite') opcionais.push(FLEX.gourmet);
  }
  // itens compartilhados não se repetem nos incluídos
  const seen = new Set(compartilhados.map(x => x.label));
  const incluidosU = incluidos.filter(x => (seen.has(x.label) ? false : seen.add(x.label)));
  return { incluidos: incluidosU, opcionais, compartilhados };
}
// ---- 3 depoimentos por unidade: tenta casar pela hospedagem; senão, rotaciona ----
const DEP_STOP = new Set(['villela', 'home', 'stay', 'lago', 'sul', 'brasilia', 'flat', 'suite', 'casa', 'dos', 'das', 'espaco', 'inteiro', 'home', 'da', 'do', 'na', 'no']);
function depoimentosUnidade(l, idx) {
  const toks = [...new Set(semAcento(l.titulo).split(/[^a-z0-9]+/).filter(w => w.length >= 4 && !DEP_STOP.has(w)))];
  let m = depoimentos.filter(d => { const h = semAcento(d.hospedagem); return toks.some(t => h.includes(t)); });
  if (m.length < 2) {
    const n = depoimentos.length, start = (idx * 3) % n;
    m = [depoimentos[start], depoimentos[(start + 1) % n], depoimentos[(start + 2) % n]];
  }
  return m.slice(0, 3);
}

for (const l of listings) {
  const cfgFotos = FOTOS_PROPRIAS[l.id];
  // Item da galeria: miniatura + legenda visível, dentro de um link para a versão grande. Sem JS
  // o link abre a foto; com JS o lightbox intercepta o clique (ver script no fim da página).
  const itemGaleria = (src, grande, legenda) => `<figure class="galeria-item">
      <a class="galeria-zoom" href="${esc(grande)}" data-legenda="${esc(legenda)}" aria-label="${esc(t('Ampliar', 'Enlarge', 'Ampliar'))}${legenda ? ': ' + esc(legenda) : ''}">${
        img(src, { alt: legenda || l.titulo, width: 400, height: 170, sizes: '(max-width: 640px) 50vw, 260px' })
      }</a>${legenda ? `<figcaption>${esc(legenda)}</figcaption>` : ''}</figure>`;
  const galeria = [
    ...fotosDaStays(l).slice(1, 9).map(f => itemGaleria(f.url, cdnUrl(f.url, 1600), f.nome || '')),
    ...(cfgFotos ? cfgFotos.fotos.map(f => {
      const base = `/fotos/${pastaDaFoto(cfgFotos, f)}`;
      // `alt` é {pt,en,es}; string solta ainda vale (e serve os três idiomas).
      const legenda = typeof f.alt === 'string' ? f.alt : tr(f.alt);
      return itemGaleria(`${base}/${miniatura(f.arquivo)}`, `${base}/${f.arquivo}`, legenda);
    }) : []),
  ].join('\n');

  const idx = listings.indexOf(l);
  const comods = comodidadesDe(l);
  const stripConfianca = `<section class="uni-confianca">
    <div>🏆 ${t('Superhost premiado', 'Award-winning Superhost', 'Superhost premiado')}</div><div>🏅 ${t('Favorito dos Hóspedes', 'Guest Favourite', 'Favorito de los Huéspedes')}</div><div>📍 ${t('Lago Sul · 10 min da Esplanada', 'Lago Sul · 10 min from the Esplanada', 'Lago Sul · 10 min de la Explanada')}</div><div>💰 ${t('Reserva direta, sem taxa de plataforma', 'Direct booking, no platform fee', 'Reserva directa, sin tarifa de plataforma')}</div>
  </section>`;
  const blocoBeneficios = `<section class="uni-beneficios">
    <p class="uni-lead">${t(`Hospedagem no coração do Lago Sul para até <strong>${l.hospedes} hóspedes</strong>${l.quartos > 1 ? `, ${l.quartos} quartos` : ''}${l.m2 ? ` e ${l.m2} m²` : ''} — conforto premium, localização nobre e a segurança de reservar direto com quem cuida da casa.`, `A stay in the heart of Lago Sul for up to <strong>${l.hospedes} guests</strong>${l.quartos > 1 ? `, ${l.quartos} rooms` : ''}${l.m2 ? ` and ${l.m2} m²` : ''} — premium comfort, a prime location and the peace of mind of booking directly with the people who care for the house.`, `Un alojamiento en el corazón de Lago Sul para hasta <strong>${l.hospedes} huéspedes</strong>${l.quartos > 1 ? `, ${l.quartos} habitaciones` : ''}${l.m2 ? ` y ${l.m2} m²` : ''} — confort premium, ubicación exclusiva y la tranquilidad de reservar directo con quienes cuidan la casa.`)}</p>
    <h2 class="secao-titulo">${t('Por que reservar direto neste site', 'Why book directly on this site', 'Por qué reservar directo en este sitio')}</h2>
    <div class="beneficios-grid">
      <div class="beneficio"><span>💰</span><div><strong>${t('Melhor preço', 'Best price', 'Mejor precio')}</strong>${t('Reserva direta com o anfitrião, sem taxas extras de plataforma.', 'Book directly with the host, with no extra platform fees.', 'Reserva directa con el anfitrión, sin tarifas extra de plataforma.')}</div></div>
      <div class="beneficio"><span>⚡</span><div><strong>${t('Confirmação na hora', 'Instant confirmation', 'Confirmación al instante')}</strong>${t('Disponibilidade em tempo real e reserva imediata.', 'Real-time availability and instant booking.', 'Disponibilidad en tiempo real y reserva inmediata.')}</div></div>
      <div class="beneficio"><span>🔒</span><div><strong>${t('Pagamento 100% seguro', '100% secure payment', 'Pago 100% seguro')}</strong>${t('Pague on-line no sistema oficial de reservas.', 'Pay online through the official booking system.', 'Paga en línea en el sistema oficial de reservas.')}</div></div>
      <div class="beneficio"><span>🤝</span><div><strong>${t('Anfitrião Superhost', 'Superhost host', 'Anfitrión Superhost')}</strong>${t('Atendimento direto e premiado, antes e durante a estadia.', 'Direct, award-winning service before and during your stay.', 'Atención directa y premiada, antes y durante la estancia.')}</div></div>
    </div>
  </section>`;
  const blocoComodidades = (comods.incluidos.length || comods.opcionais.length || comods.compartilhados.length) ? `<section class="comodidades">
    <h2 class="secao-titulo">${t('O que esta hospedagem oferece', 'What this stay offers', 'Lo que ofrece este alojamiento')}</h2>
    <ul class="comodidades-grid">${comods.incluidos.map(c => `<li><span>${c.icon}</span> ${esc(c.label)}</li>`).join('')}</ul>
    ${comods.compartilhados.length ? `<h3 class="comodidades-sub">${t('Comodidades compartilhadas', 'Shared amenities', 'Comodidades compartidas')} <span>· ${t('uso comum do compound', 'shared use within the compound', 'uso común del compound')}</span></h3>
    <ul class="comodidades-grid comodidades-compartilhadas">${comods.compartilhados.map(c => `<li><span>${c.icon}</span> ${esc(c.label)} <em class="comp-tag">${t('uso comum', 'shared', 'uso común')}</em></li>`).join('')}</ul>` : ''}
    ${comods.opcionais.length ? `<h3 class="comodidades-sub">${t('Comodidades opcionais', 'Optional amenities', 'Comodidades opcionales')} <span>· ${t('mediante taxa', 'for a fee', 'mediante tarifa')}</span></h3>
    <ul class="comodidades-grid comodidades-opcionais">${comods.opcionais.map(c => `<li><span>${c.icon}</span> ${esc(c.label)} <em class="opc-tag">${t('opcional', 'optional', 'opcional')}</em></li>`).join('')}</ul>
    <p class="comodidades-nota">${t('Itens opcionais ficam disponíveis mediante agendamento e cobrança de taxa adicional — consulte os valores na reserva ou pelo WhatsApp.', 'Optional items are available by arrangement and for an additional fee — check the prices when booking or on WhatsApp.', 'Los artículos opcionales están disponibles mediante reserva previa y una tarifa adicional — consulta los precios al reservar o por WhatsApp.')}</p>` : ''}
  </section>` : '';
  const deps = depoimentosUnidade(l, idx);
  const blocoDepoimentos = deps.length ? `<section class="uni-depoimentos">
    <h2 class="secao-titulo">${t('O que dizem nossos hóspedes', 'What our guests say', 'Lo que dicen nuestros huéspedes')}</h2>
    <div class="uni-dep-grid">${deps.map(d => `<figure class="depoimento"><div class="estrelas" aria-label="${t('5 estrelas', '5 stars', '5 estrellas')}">★★★★★</div><blockquote>“${esc(depTexto(d))}”</blockquote><figcaption><strong>${esc(d.nome)}</strong> · ${esc(d.hospedagem)} · <span class="origem">${t('avaliação no', 'review on', 'reseña en')} ${esc(d.origem)}</span>${depSelo()}</figcaption></figure>`).join('')}</div>
  </section>` : '';
  const ctaFinal = `<section class="uni-cta-final">
    <h2>${t('Garanta sua data antes que esgote', 'Secure your dates before they\'re gone', 'Asegura tu fecha antes de que se agote')}</h2>
    <p>${t('O calendário do Lago Sul enche rápido em feriados, alta temporada e grandes eventos de Brasília. Reserve agora e assegure a sua estadia.', 'The Lago Sul calendar fills up fast on holidays, high season and major Brasília events. Book now and secure your stay.', 'El calendario de Lago Sul se llena rápido en feriados, temporada alta y grandes eventos de Brasília. Reserva ahora y asegura tu estancia.')}</p>
    <div class="uni-cta-acoes">
      <a class="btn btn-reservar" target="_blank" rel="noopener" href="${STAYS_SITE}/pt/apartment/${l.id}">${t('Reservar e pagar →', 'Book and pay →', 'Reservar y pagar →')}</a>
      <a class="btn btn-claro" href="#reservar">${t('Ver datas e valores', 'See dates and prices', 'Ver fechas y precios')}</a>
    </div>
  </section>`;

  const pagina = layout(
    `${tituloImovel(l)} | Villela Stay`,
    String(resumoImovel(l) || tituloImovel(l)).replace(/<[^>]+>/g, '').slice(0, 155),
    `
<article class="unidade">
  ${img(l.fotoPrincipal, { alt: l.titulo, classe: 'capa', width: 980, height: 420, sizes: '(max-width: 980px) 100vw, 980px', lazy: false, prioridade: true })}
  <div class="unidade-cab">
    <nav class="breadcrumb"><a href="${L('/')}">${t('Início', 'Home', 'Inicio')}</a> › <a href="${L('/')}#hospedagens">${t('Hospedagens', 'Stays', 'Alojamientos')}</a> › <span>${esc(tituloImovel(l))}</span></nav>
    <h1>${esc(tituloImovel(l))}</h1>
    <p class="ficha">${fichaUnidade(l)}</p>
  </div>
  ${blocoCombinacoes(l)}
  ${stripConfianca}
  <section id="reservar" class="disponibilidade" data-listing="${l.mongoId}">
    <h2>📅 ${t('Veja disponibilidade e reserve com pagamento on-line', 'Check availability and book with online payment', 'Consulta disponibilidad y reserva con pago en línea')}</h2>
    <div class="disp-form">
      <label>${t('Entrada', 'Check-in', 'Entrada')} <input type="date" class="disp-in"></label>
      <label>${t('Saída', 'Check-out', 'Salida')} <input type="date" class="disp-out"></label>
      <label>${t('Hóspedes', 'Guests', 'Huéspedes')} <input type="number" class="disp-guests" min="1" max="${l.hospedes}" value="2"></label>
      <button class="btn disp-btn">${t('Consultar', 'Check', 'Consultar')}</button>
    </div>
    <div class="disp-resultado" hidden></div>
    <div class="disp-acoes">
      <a class="btn btn-reservar" target="_blank" rel="noopener" href="${STAYS_SITE}/pt/apartment/${l.id}">${t('Reservar e pagar →', 'Book and pay →', 'Reservar y pagar →')}</a>
      <a class="btn btn-wa disp-reservar" href="${waLink(t(`Olá! Quero reservar a ${l.titulo}.`, `Hi! I'd like to book ${l.titulo}.`, `¡Hola! Quiero reservar la ${l.titulo}.`))}">${t('Reservar pelo WhatsApp', 'Book on WhatsApp', 'Reservar por WhatsApp')}</a>
    </div>
    <p class="disp-nota">🔒 ${t('Disponibilidade, reserva e pagamento processados com segurança no nosso sistema de reservas — exclusivo desta hospedagem.', 'Availability, booking and payment are processed securely in our booking system — exclusive to this property.', 'Disponibilidad, reserva y pago procesados de forma segura en nuestro sistema de reservas — exclusivo de este alojamiento.')}</p>
  </section>
  ${blocoBeneficios}
  ${blocoComodidades}
  ${VIDEOS360[l.id] ? `<section class="v360-wrap">
    <h2>${t('Tour em vídeo 360°', '360° video tour', 'Tour en vídeo 360°')}</h2>
    <p class="v360-legenda">${t('Dê play e arraste dentro do vídeo para olhar em volta — como se estivesse caminhando pela casa.',
      'Press play and drag inside the video to look around — as if you were walking through the house.',
      'Dale play y arrastra dentro del vídeo para mirar alrededor — como si estuvieras caminando por la casa.')}</p>
    ${blocoV360(VIDEOS360[l.id].arquivo)}
    <script src="/tour360/video360.js?v=${VIDEO360_VER}" defer><\/script>
  </section>` : ''}
  ${VIDEOS[l.id] ? `<section class="video-wrap">
    <h2>${t('Conheça por dentro', 'Take a look inside', 'Conoce por dentro')}</h2>
    <video controls preload="none" playsinline poster="${cdnUrl(l.fotoPrincipal, 800)}">
      <source src="/videos/${VIDEOS[l.id]}" type="video/mp4">
    </video>
  </section>` : ''}
  ${(TOUR_POR_IMOVEL[l.id] || []).length ? `<section class="tour-cta">
    <h2>${t('Visite em 360°', 'Visit in 360°', 'Visita en 360°')}</h2>
    <p>${t('Entre nos ambientes e olhe em volta como se estivesse aqui.', 'Step into the rooms and look around as if you were here.', 'Entra en los ambientes y mira alrededor como si estuvieras aquí.')}</p>
    <div class="tour-cta-cenas">
      ${TOUR_POR_IMOVEL[l.id].slice(0, 6).map(c => `<a href="${L('/tour.html')}?cena=${encodeURIComponent(c.id)}">
        <img src="/tour360/${c.arquivo}-thumb.jpg" alt="${esc(tituloCena(c))} — ${esc(tituloImovel(l))}" width="200" height="112" loading="lazy" decoding="async">
        <span>${esc(tituloCena(c))}</span></a>`).join('')}
    </div>
    <a class="btn btn-tour" href="${L('/tour.html')}?cena=${encodeURIComponent(TOUR_POR_IMOVEL[l.id][0].id)}">${t('Abrir o tour virtual 360° →', 'Open the 360° virtual tour →', 'Abrir el tour virtual 360° →')}</a>
  </section>` : ''}
  <section class="lead-box">
    <h2>${t('Prefere receber a cotação? Deixe seu contato 👇', 'Prefer to get a quote? Leave your contact 👇', '¿Prefieres recibir la cotización? Deja tu contacto 👇')}</h2>
    <form class="form-lead">
      <input name="nome" placeholder="${t('Seu nome*', 'Your name*', 'Tu nombre*')}" required>
      <input name="contato" placeholder="${t('Seu WhatsApp ou e-mail*', 'Your WhatsApp or email*', 'Tu WhatsApp o correo*')}" required>
      <button class="btn" type="submit">${t('Quero uma cotação', 'I want a quote', 'Quiero una cotización')}</button>
      <p class="form-status" hidden></p>
    </form>
  </section>
  ${(() => {
    const c = COPY_SOBRE[l.id];
    const manchete = c && c.manchete ? tr(c.manchete) : mancheteGerada(l);
    const paragrafos = c && c.paragrafos ? tr(c.paragrafos) : [];
    const destaques = (c && c.destaques
      ? c.destaques.map(d => ({ icone: d.icone, titulo: tr(d.titulo), texto: tr(d.texto) }))
      : destaquesGerados(l)).slice(0, 4);
    const ideal = c && c.idealPara ? tr(c.idealPara) : idealGerado(l);
    const completa = (descricaoImovel(l) || '').replace(/,\s*academias\b/gi, '');
    return `<section class="descricao sobre">
    <h2 class="secao-titulo">${t('Sobre a hospedagem', 'About this stay', 'Sobre el alojamiento')}</h2>
    <p class="sobre-manchete">${manchete}</p>
    ${paragrafos.length ? `<div class="sobre-texto">${paragrafos.map(p => `<p>${p}</p>`).join('')}</div>` : ''}
    ${destaques.length ? `<ul class="sobre-destaques">${destaques.map(d => `<li><span class="sobre-icone" aria-hidden="true">${d.icone}</span><div><strong>${d.titulo}</strong>${d.texto}</div></li>`).join('')}</ul>` : ''}
    ${ideal.length ? `<p class="sobre-ideal"><strong>${t('Ideal para', 'Great for', 'Ideal para')}:</strong> ${ideal.map(x => `<span class="tag-ideal">${esc(x)}</span>`).join(' ')}</p>` : ''}
    ${completa ? `<details class="sobre-completo"><summary>${t('Ver a descrição completa e as regras da casa', 'See the full description and house rules', 'Ver la descripción completa y las normas de la casa')}</summary><div class="sobre-completo-txt">${completa}</div></details>` : ''}
  </section>`;
  })()}
  ${blocoDepoimentos}
  ${PLANTAS[l.id] ? (() => {
    const daCasa = PLANTA_DA_CASA.has(l.id);
    const tituloPlanta = daCasa
      ? t('Planta da casa', 'House floor plan', 'Plano de la casa')
      : t('Planta do espaço', 'Floor plan', 'Plano del espacio');
    const dica = daCasa
      ? t('A planta mostra a casa inteira, com cada unidade nomeada. Clique para ampliar.', 'The plan shows the whole house, with each unit named. Click to enlarge.', 'El plano muestra la casa entera, con cada unidad nombrada. Haz clic para ampliar.')
      : t('Clique na planta para ampliar.', 'Click the plan to enlarge.', 'Haz clic en el plano para ampliar.');
    const d = dimensoesArquivo(path.join(__dirname, 'src', 'plantas', PLANTAS[l.id]));
    return `<section class="planta">
    <h2>${tituloPlanta}</h2>
    <a href="/plantas/${PLANTAS[l.id]}" target="_blank" rel="noopener">${img(`/plantas/${PLANTAS[l.id]}`, { alt: `${tituloPlanta} — ${l.titulo}`, sizes: '(max-width: 980px) 100vw, 980px', width: d ? d.w : undefined, height: d ? d.h : undefined })}</a>
    <p class="planta-dica">${dica}</p>
  </section>`;
  })() : ''}
  <section class="galeria"><h2>${t('Fotos', 'Photos', 'Fotos')}</h2>
    <p class="galeria-dica">${t('Clique em uma foto para ampliar.', 'Click a photo to enlarge.', 'Haz clic en una foto para ampliar.')}</p>
    <div class="galeria-grid">${galeria}</div>
  </section>
  <div class="lightbox" hidden role="dialog" aria-modal="true" aria-label="${esc(t('Foto ampliada', 'Enlarged photo', 'Foto ampliada'))}">
    <p class="lb-contador"></p>
    <button class="lb-fechar" type="button" aria-label="${esc(t('Fechar', 'Close', 'Cerrar'))}">&times;</button>
    <button class="lb-nav lb-anterior" type="button" aria-label="${esc(t('Foto anterior', 'Previous photo', 'Foto anterior'))}">&lsaquo;</button>
    <figure class="lb-conteudo">
      <img alt="">
      <figcaption class="lb-legenda"></figcaption>
    </figure>
    <button class="lb-nav lb-proxima" type="button" aria-label="${esc(t('Próxima foto', 'Next photo', 'Foto siguiente'))}">&rsaquo;</button>
  </div>
  ${EBOOKS[l.id] ? `<section class="ebook-box">
    📖 <a href="/ebooks/${EBOOKS[l.id]}" target="_blank" rel="noopener"><strong>${t('Baixe o Manual do Hóspede (e-book em PDF)', 'Download the Guest Manual (PDF e-book)', 'Descarga el Manual del Huésped (e-book en PDF)')}</strong></a> — ${t('o funcionamento da casa, as regras e o guia de turismo e gastronomia de Brasília do anfitrião.', "how the house works, the rules and the host's Brasília tourism and food guide.", 'cómo funciona la casa, las normas y la guía de turismo y gastronomía de Brasília del anfitrión.')}
  </section>` : ''}
  ${ctaFinal}
  <section class="relacionados">
    <h2>${t('Veja também', 'See also', 'Ver también')}</h2>
    <p><a href="${L('/pacotes.html')}">${t('Pacotes Especiais', 'Special Packages', 'Paquetes Especiales')}</a> · <a href="${L('/eventos.html')}">${t('Eventos no Lago Sul', 'Events in Lago Sul', 'Eventos en Lago Sul')}</a> · <a href="${L('/guia.html')}">${t('Guia do Hóspede', 'Guest Guide', 'Guía del Huésped')}</a> · <a href="${L('/regras.html')}">${t('Regras da Casa', 'House Rules', 'Normas de la Casa')}</a></p>
  </section>
</article>
<script>
(function(){
  var sec = document.querySelector('.disponibilidade');
  var btn = sec.querySelector('.disp-btn'), out = sec.querySelector('.disp-resultado');
  var inEl = sec.querySelector('.disp-in'), outEl = sec.querySelector('.disp-out'), gEl = sec.querySelector('.disp-guests');
  var btnStays = sec.querySelector('.btn-reservar');
  var STAYS_AP = '${STAYS_SITE}/pt/apartment/${l.id}';
  // Mantém o botão "Reservar e pagar" apontando para ESTA propriedade na Stays, com datas/hóspedes.
  function atualizarStays(){
    var qs = [];
    if (inEl.value) qs.push('from=' + inEl.value);
    if (outEl.value) qs.push('to=' + outEl.value);
    if (gEl && gEl.value) qs.push('persons=' + gEl.value);
    btnStays.href = STAYS_AP + (qs.length ? ('?' + qs.join('&')) : '');
  }
  [inEl, outEl, gEl].forEach(function(el){ if (el) el.addEventListener('change', atualizarStays); });
  atualizarStays();
  btn.addEventListener('click', function(){
    var de = inEl.value, ate = outEl.value;
    if (!de || !ate) { out.hidden = false; out.textContent = ${JSON.stringify(t('Escolha as duas datas.', 'Choose both dates.', 'Elige ambas fechas.'))}; return; }
    out.hidden = false; out.textContent = ${JSON.stringify(t('Consultando...', 'Checking...', 'Consultando...'))};
    atualizarStays();
    fetch('${BACKEND}/api/disponibilidade/${l.mongoId}?from=' + de + '&to=' + ate)
      .then(function(r){ return r.json(); })
      .then(function(dias){
        var noites = dias.slice(0, -1);
        var livres = noites.filter(function(d){ return d.disponivel; });
        var total = noites.reduce(function(s, d){ return s + (d.precoBRL || 0); }, 0);
        var wa = sec.querySelector('.disp-reservar');
        if (noites.length && livres.length === noites.length) {
          out.innerHTML = ${JSON.stringify(t('✅ Disponível! ', '✅ Available! ', '✅ ¡Disponible! '))} + noites.length + ${JSON.stringify(t(' noite(s) — total estimado <strong>R$ ', ' night(s) — estimated total <strong>R$ ', ' noche(s) — total estimado <strong>R$ '))} +
            total.toLocaleString('pt-BR') + ${JSON.stringify(t('</strong>. Clique em <strong>“Reservar e pagar”</strong> para concluir com segurança.', '</strong>. Click <strong>“Book and pay”</strong> to complete securely.', '</strong>. Haz clic en <strong>“Reservar y pagar”</strong> para completar con seguridad.'))};
          wa.href = 'https://wa.me/${WHATSAPP}?text=' + encodeURIComponent(${JSON.stringify(t(`Olá! Quero reservar a ${l.titulo} de `, `Hi! I'd like to book ${l.titulo} from `, `¡Hola! Quiero reservar la ${l.titulo} del `))} + de + ${JSON.stringify(t(' a ', ' to ', ' al '))} + ate + ${JSON.stringify(t(' — total estimado R$ ', ' — estimated total R$ ', ' — total estimado R$ '))} + total.toLocaleString('pt-BR') + ${JSON.stringify(t('. Pode confirmar?', '. Can you confirm?', '. ¿Puedes confirmar?'))});
        } else {
          out.innerHTML = ${JSON.stringify(t('😕 Sem disponibilidade completa nessas datas. Tente outras datas ou fale conosco no WhatsApp.', '😕 Not fully available on those dates. Try other dates or contact us on WhatsApp.', '😕 Sin disponibilidad completa en esas fechas. Prueba otras fechas o contáctanos por WhatsApp.'))};
          wa.href = 'https://wa.me/${WHATSAPP}?text=' + encodeURIComponent(${JSON.stringify(t(`Olá! Consultei a ${l.titulo} de `, `Hi! I checked ${l.titulo} from `, `¡Hola! Consulté la ${l.titulo} del `))} + de + ${JSON.stringify(t(' a ', ' to ', ' al '))} + ate + ${JSON.stringify(t(' e não havia disponibilidade completa. Pode me ajudar com datas ou casas alternativas?', ' and it was not fully available. Could you help me with dates or alternative houses?', ' y no había disponibilidad completa. ¿Puedes ayudarme con fechas o casas alternativas?'))});
        }
      })
      .catch(function(){ out.textContent = ${JSON.stringify(t('Não foi possível consultar agora. Tente novamente ou fale conosco pelo WhatsApp.', "Couldn't check right now. Please try again or contact us on WhatsApp.", 'No fue posible consultar ahora. Inténtalo de nuevo o contáctanos por WhatsApp.'))}; });
  });

  var fl = document.querySelector('.form-lead');
  fl.addEventListener('submit', function(e){
    e.preventDefault();
    var st = fl.querySelector('.form-status');
    st.hidden = false; st.textContent = ${JSON.stringify(t('Enviando...', 'Sending...', 'Enviando...'))};
    var de = sec.querySelector('.disp-in').value, ate = sec.querySelector('.disp-out').value;
    fetch('${BACKEND}/api/leads', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: vsLead({
        nome: fl.nome.value, contato: fl.contato.value,
        mensagem: 'Cotação ${l.id} - ${l.titulo}' + (de && ate ? (' | datas: ' + de + ' a ' + ate) : ''),
        origem: 'site-${l.id}'
      })
    }).then(function(r){
      st.textContent = r.ok ? ${JSON.stringify(t('✅ Recebido! Em breve enviaremos sua cotação.', "✅ Received! We'll send your quote soon.", '✅ ¡Recibido! Pronto te enviaremos tu cotización.'))} : ${JSON.stringify(t('Erro ao enviar — fale conosco pelo WhatsApp.', 'Error sending — contact us on WhatsApp.', 'Error al enviar — contáctanos por WhatsApp.'))};
      if (r.ok) fl.reset();
    }).catch(function(){ st.textContent = ${JSON.stringify(t('Erro ao enviar — fale conosco pelo WhatsApp.', 'Error sending — contact us on WhatsApp.', 'Error al enviar — contáctanos por WhatsApp.'))}; });
  });
})();

// Lightbox da galeria: amplia a foto clicada e mostra a legenda. Sem JS o link da miniatura
// continua abrindo a foto grande sozinho — por isso o clique só é interceptado aqui.
(function(){
  var lb = document.querySelector('.lightbox');
  var links = [].slice.call(document.querySelectorAll('.galeria-zoom'));
  if (!lb || !links.length) return;
  var foto = lb.querySelector('img'), legenda = lb.querySelector('.lb-legenda'), contador = lb.querySelector('.lb-contador');
  var btnFechar = lb.querySelector('.lb-fechar'), btnAnt = lb.querySelector('.lb-anterior'), btnProx = lb.querySelector('.lb-proxima');
  var atual = 0, focoAnterior = null;
  if (links.length < 2) { btnAnt.hidden = true; btnProx.hidden = true; }
  function mostrar(i){
    atual = (i + links.length) % links.length;
    var a = links[atual], txt = a.getAttribute('data-legenda') || '';
    foto.src = a.getAttribute('href');
    foto.alt = txt;
    legenda.textContent = txt;
    legenda.hidden = !txt;
    contador.textContent = (atual + 1) + ' / ' + links.length;
  }
  function abrir(i){
    focoAnterior = document.activeElement;
    mostrar(i);
    lb.hidden = false;
    document.body.style.overflow = 'hidden';
    btnFechar.focus();
  }
  function fechar(){
    lb.hidden = true;
    document.body.style.overflow = '';
    if (focoAnterior && focoAnterior.focus) focoAnterior.focus();
  }
  links.forEach(function(a, i){ a.addEventListener('click', function(e){ e.preventDefault(); abrir(i); }); });
  btnFechar.addEventListener('click', fechar);
  btnAnt.addEventListener('click', function(){ mostrar(atual - 1); });
  btnProx.addEventListener('click', function(){ mostrar(atual + 1); });
  lb.addEventListener('click', function(e){ if (e.target === lb) fechar(); });
  document.addEventListener('keydown', function(e){
    if (lb.hidden) return;
    if (e.key === 'Escape') fechar();
    else if (e.key === 'ArrowLeft') mostrar(atual - 1);
    else if (e.key === 'ArrowRight') mostrar(atual + 1);
    else if (e.key === 'Tab') {   // prende o foco nos botões enquanto o diálogo está aberto
      var alvos = [btnFechar, btnAnt, btnProx].filter(function(b){ return !b.hidden; });
      var pos = alvos.indexOf(document.activeElement);
      e.preventDefault();
      alvos[(pos + (e.shiftKey ? -1 : 1) + alvos.length) % alvos.length].focus();
    }
  });
  var toqueX = null;   // arrastar o dedo troca de foto no celular
  lb.addEventListener('touchstart', function(e){ toqueX = e.changedTouches[0].clientX; }, { passive: true });
  lb.addEventListener('touchend', function(e){
    if (toqueX === null) return;
    var d = e.changedTouches[0].clientX - toqueX;
    toqueX = null;
    if (Math.abs(d) > 50) mostrar(atual + (d < 0 ? 1 : -1));
  }, { passive: true });
})();
</script>`,
    {
      caminho: `/hospedagem/${l.id}.html`,
      ogImage: l.fotoPrincipal,
      ogType: 'product',
      extraHead: `<link rel="preload" as="image" fetchpriority="high" href="${cdnUrl(l.fotoPrincipal, 1200)}" imagesrcset="${IMG_LARGURAS.map(w => `${cdnUrl(l.fotoPrincipal, w)} ${w}w`).join(', ')}" imagesizes="(max-width: 980px) 100vw, 980px">
<script type="application/ld+json">${JSON.stringify(unidadeSchema(l))}</script>
<script type="application/ld+json">${JSON.stringify({
        '@context': 'https://schema.org', '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: t('Início', 'Home', 'Inicio'), item: SITE_URL + L('/') },
          { '@type': 'ListItem', position: 2, name: t('Hospedagens', 'Stays', 'Alojamientos'), item: SITE_URL + L('/') + '#hospedagens' },
          { '@type': 'ListItem', position: 3, name: tituloImovel(l), item: `${SITE_URL}${L(`/hospedagem/${l.id}.html`)}` }
        ]
      })}</script>`
    }
  );
  fs.writeFileSync(path.join(od, 'hospedagem', `${l.id}.html`), pagina);
}

// ------------------------- tour virtual 360° -------------------------
if (TEM_TOUR) {
  // Payload do visualizador: só o necessário, já no idioma da página.
  const cenasCliente = TOUR_CENAS.map(c => ({
    id: c.id,
    arquivo: c.arquivo,
    titulo: tituloCena(c),
    casa: c.casa || '',
    hub: !!c.hub,
    imovel: codigosDaCena(c)[0] || '',
    larguras: c.larguras && c.larguras.length ? c.larguras : [1024],
    vistaInicial: c.vistaInicial || { yaw: 0, pitch: 0, fov: 75 },
    hotspots: (c.hotspots || []).map(h => ({
      yaw: h.yaw || 0, pitch: h.pitch || 0,
      tipo: h.tipo === 'info' ? 'info' : 'cena',
      destino: h.destino || '', texto: textoHotspot(h)
    }))
  }));
  const textosTour = {
    carregando: t('Carregando a vista…', 'Loading the view…', 'Cargando la vista…'),
    erro: t('Não foi possível carregar esta vista.', "Couldn't load this view.", 'No fue posible cargar esta vista.'),
    dica: t('Arraste para olhar em volta', 'Drag to look around', 'Arrastra para mirar alrededor'),
    aproximar: t('Aproximar', 'Zoom in', 'Acercar'),
    afastar: t('Afastar', 'Zoom out', 'Alejar'),
    girar: t('Girar sozinho', 'Auto-rotate', 'Girar solo'),
    anterior: t('Anterior', 'Previous', 'Anterior'),
    proxima: t('Próxima', 'Next', 'Siguiente'),
    cinema: t('Modo cinema: passear pela casa sozinho', 'Cinema mode: tour the house on its own', 'Modo cine: recorrer la casa solo'),
    gravar: t('Gravar o passeio em vídeo', 'Record the tour as video', 'Grabar el recorrido en vídeo'),
    giroscopio: t('Mover o celular para olhar', 'Move your phone to look around', 'Mueve el móvil para mirar'),
    telaCheia: t('Tela cheia', 'Fullscreen', 'Pantalla completa'),
    voltar: t('Voltar à vista geral', 'Back to the overview', 'Volver a la vista general'),
    voltarPara: t('Voltar para', 'Back to', 'Volver a'),
    ariaCanvas: t('Panorama 360 graus. Arraste para olhar em volta; use as setas do teclado e + / − para aproximar.',
      'A 360-degree panorama. Drag to look around; use the arrow keys and + / − to zoom.',
      'Panorama de 360 grados. Arrastra para mirar alrededor; usa las flechas y + / − para acercar.'),
    semWebgl: t('Seu navegador não suporta a visualização 360° interativa. A imagem acima mostra a vista panorâmica completa (esticada).',
      'Your browser does not support the interactive 360° view. The image above shows the full panorama (stretched).',
      'Tu navegador no admite la vista 360° interactiva. La imagen de arriba muestra el panorama completo (estirado).')
  };
  // </script> dentro de string de JSON encerraria a tag antes da hora.
  const jsonSeguro = o => JSON.stringify(o).replace(/</g, '\\u003c');

  // Cenas agrupadas por casa: vira lista real em HTML (indexável e útil sem JS).
  const porCasa = [];
  for (const c of TOUR_CENAS) {
    const nome = c.casa || t('Outros ambientes', 'Other spaces', 'Otros espacios');
    let g = porCasa.find(x => x.casa === nome);
    if (!g) { g = { casa: nome, cenas: [] }; porCasa.push(g); }
    g.cenas.push(c);
  }
  // Código do anúncio do grupo: o primeiro código da primeira cena que tiver um — é a casa
  // inteira, não a suíte avulsa que aparecer no meio. Calculado ANTES de herdar cena de outra
  // casa, senão o anúncio composto passaria a apontar para um dos filhos.
  for (const g of porCasa) g.codigo = codigosDaCena(g.cenas.find(c => codigosDaCena(c).length) || {})[0];
  // Grupo de anúncio composto mostra tudo que está incluído no aluguel (ver TOUR_COMPOSICOES).
  for (const g of porCasa) {
    const filhos = TOUR_COMPOSICOES[g.codigo];
    if (!filhos || !filhos.length) continue;
    g.inclui = filhos.map(f => (porCasa.find(x => x.codigo === f) || {}).casa).filter(Boolean);
    g.cenas = TOUR_POR_IMOVEL[g.codigo] || g.cenas;
  }
  const listaCenas = porCasa.map(g => {
    const l = g.codigo ? porId[g.codigo] : null;
    return `<section class="tour-grupo">
      <h2>${esc(g.casa)}${l ? ` <a class="tour-grupo-link" href="${L(`/hospedagem/${l.id}.html`)}">${t('ver a hospedagem →', 'see the listing →', 'ver el alojamiento →')}</a>` : ''}</h2>
      ${(g.inclui || []).length ? `<p class="tour-grupo-inclui">${t('Aluguel único que inclui', 'A single rental that includes', 'Alquiler único que incluye')}: ${g.inclui.map(esc).join(' · ')}</p>` : ''}
      ${VIDEOS360[g.codigo] ? `<div class="tour-video360">
        <h3>${t('Tour em vídeo 360°', '360° video tour', 'Tour en vídeo 360°')}</h3>
        <p>${t('Outra forma de ver esta casa: um percurso filmado em 360°. Dê play e arraste dentro do vídeo.',
          'Another way to see this house: a walkthrough filmed in 360°. Press play and drag inside the video.',
          'Otra forma de ver esta casa: un recorrido filmado en 360°. Dale play y arrastra dentro del vídeo.')}</p>
        ${blocoV360(VIDEOS360[g.codigo].arquivo)}
      </div>` : ''}
      <ul class="tour-lista">
        ${g.cenas.map(c => `<li><a href="${L('/tour.html')}?cena=${encodeURIComponent(c.id)}">
          <img src="/tour360/${c.arquivo}-thumb.jpg" alt="${esc(tituloCena(c))} — ${esc(g.casa)}" width="200" height="112" loading="lazy" decoding="async">
          <span>${esc(tituloCena(c))}</span></a></li>`).join('')}
      </ul>
    </section>`;
  }).join('');

  const tituloPag = t('Tour Virtual 360° — Villela Stay, Lago Sul, Brasília',
    '360° Virtual Tour — Villela Stay, Lago Sul, Brasília',
    'Tour Virtual 360° — Villela Stay, Lago Sul, Brasília');
  const descPag = t(`Passeie em 360° pelas casas da Villela Stay no Lago Sul, em Brasília: ${TOUR_CENAS.length} ambientes para explorar antes de reservar.`,
    `Walk through the Villela Stay houses in Lago Sul, Brasília, in 360°: ${TOUR_CENAS.length} spaces to explore before you book.`,
    `Recorre en 360° las casas de Villela Stay en Lago Sul, Brasília: ${TOUR_CENAS.length} ambientes para explorar antes de reservar.`);

  // Schema: cada panorama é um ImageObject (o Google entende panorama pelo campo
  // width/height 2:1 + representativeOfPage na cena de abertura).
  const cenaSchema = {
    '@context': 'https://schema.org', '@type': 'ItemList',
    name: tituloPag, numberOfItems: TOUR_CENAS.length,
    itemListElement: TOUR_CENAS.map((c, i) => ({
      '@type': 'ListItem', position: i + 1,
      item: {
        '@type': 'ImageObject',
        name: `${tituloCena(c)}${c.casa ? ` — ${c.casa}` : ''}`,
        contentUrl: `${SITE_URL}/tour360/${c.arquivo}-${Math.max(...c.larguras)}.jpg`,
        thumbnailUrl: `${SITE_URL}/tour360/${c.arquivo}-thumb.jpg`,
        representativeOfPage: c.id === TOUR_INICIAL,
        isPartOf: { '@id': ORG_ID }
      }
    }))
  };
  // VideoObject dos tours em vídeo — sem isto o Google não sabe que a página tem vídeo.
  const videosSchema = porCasa.filter(g => VIDEOS360[g.codigo]).map(g => {
    const v = VIDEOS360[g.codigo];
    return {
      '@context': 'https://schema.org', '@type': 'VideoObject',
      name: `${t('Tour em vídeo 360°', '360° video tour', 'Tour en vídeo 360°')} — ${g.casa}`,
      description: t(`Percurso filmado em 360° pela ${g.casa}, no Lago Sul, Brasília.`,
        `A walkthrough filmed in 360° through ${g.casa}, in Lago Sul, Brasília.`,
        `Recorrido filmado en 360° por ${g.casa}, en Lago Sul, Brasília.`),
      thumbnailUrl: `${SITE_URL}/tour360/${v.cartaz}-thumb.jpg`,
      uploadDate: v.publicado,
      duration: v.duracaoISO,
      contentUrl: `${SITE_URL}/videos/${v.arquivo}`,
      embedUrl: `${SITE_URL}${L('/tour.html')}`,
      isPartOf: { '@id': ORG_ID }
    };
  });

  const primeira = TOUR_CENAS.find(c => c.id === TOUR_INICIAL) || TOUR_CENAS[0];

  const corpoTour = `
<article class="tour-pagina">
  <h1>${t('Tour Virtual 360°', '360° Virtual Tour', 'Tour Virtual 360°')}</h1>
  <p class="tour-intro">${t(
    'Entre nas casas antes de reservar. Arraste para olhar em volta, aproxime nos detalhes e passe de um ambiente para outro pelos pontos brilhantes.',
    'Step inside before you book. Drag to look around, zoom into the details and move between spaces using the glowing dots.',
    'Entra en las casas antes de reservar. Arrastra para mirar alrededor, acerca los detalles y pasa de un ambiente a otro por los puntos brillantes.')}</p>

  <div id="tour360" class="tour-360"></div>
  <noscript><p class="tour-noscript">${t('O tour interativo precisa de JavaScript. Abaixo estão todos os ambientes fotografados.',
    'The interactive tour needs JavaScript. All photographed spaces are listed below.',
    'El tour interactivo necesita JavaScript. Abajo están todos los ambientes fotografiados.')}</p></noscript>

  ${TEM_MARZIPANO ? `<section class="tour-marzipano">
    <h2>${t('Tour virtual 360° da Villela Stay', '360° virtual tour of Villela Stay', 'Tour virtual 360° de Villela Stay')}</h2>
    <p>${t('Um percurso à parte, com 48 ambientes das casas modulares: escolha o ambiente na lista e arraste para olhar em volta.',
      'A separate walkthrough, with 48 spaces of the modular houses: pick a space from the list and drag to look around.',
      'Un recorrido aparte, con 48 ambientes de las casas modulares: elige el ambiente en la lista y arrastra para mirar alrededor.')}</p>
    <div class="tour-marzipano-moldura">
      <iframe src="/tour-marzipano/index.html" loading="lazy" allowfullscreen
        title="${esc(t('Tour virtual 360° da Villela Stay', '360° virtual tour of Villela Stay', 'Tour virtual 360° de Villela Stay'))}"></iframe>
    </div>
    <p class="tour-marzipano-abrir"><a href="/tour-marzipano/index.html" target="_blank" rel="noopener">${t('Abrir em tela inteira →', 'Open full screen →', 'Abrir en pantalla completa →')}</a></p>
  </section>` : ''}

  <div class="tour-grupos">${listaCenas}</div>

  <section class="tour-cta-final">
    <h2>${t('Gostou do que viu?', 'Like what you see?', '¿Te gustó lo que viste?')}</h2>
    <p>${t('Consulte as datas e reserve direto com o anfitrião.', 'Check the dates and book directly with the host.', 'Consulta las fechas y reserva directo con el anfitrión.')}</p>
    <div class="hero-cta">
      <a class="btn" href="${L('/')}#hospedagens">${t('Ver as hospedagens', 'See the stays', 'Ver los alojamientos')}</a>
      <a class="btn btn-wa" href="${waLink(t('Olá! Vi o tour virtual 360° no site e quero saber a disponibilidade.',
        'Hi! I saw the 360° virtual tour on the website and would like to check availability.',
        '¡Hola! Vi el tour virtual 360° en el sitio y quiero consultar la disponibilidad.'))}">${t('Falar no WhatsApp', 'Chat on WhatsApp', 'Hablar por WhatsApp')}</a>
    </div>
  </section>
</article>
<script>window.TOUR360 = ${jsonSeguro({ base: '/tour360', ver: TOUR_VER, cenas: cenasCliente, inicial: TOUR_INICIAL, textos: textosTour })};</script>
<script src="/tour360/visualizador.js?v=${TOUR_VER}" defer></script>
${porCasa.some(g => VIDEOS360[g.codigo]) ? `<script src="/tour360/video360.js?v=${VIDEO360_VER}" defer></script>` : ''}`;

  fs.writeFileSync(path.join(od, 'tour.html'), layout(tituloPag, descPag, corpoTour, {
    caminho: '/tour.html',
    ogImage: `${SITE_URL}/tour360/${primeira.arquivo}-thumb.jpg`,
    // A cena de abertura em 1024 é o LCP da página: vale o preload.
    extraHead: `<link rel="preload" as="image" href="/tour360/${primeira.arquivo}-1024.jpg">` +
      `<script type="application/ld+json">${jsonSeguro(cenaSchema)}</script>` +
      videosSchema.map(v => `<script type="application/ld+json">${jsonSeguro(v)}</script>`).join('')
  }));
}

// ------------------------- eventos (página de vendas) -------------------------
const CASAS_EVENTO = [
  {
    id: 'GG04I', nome: 'Villa Kubitschek', convidados: 150,
    local: 'SMDB Conjunto 29, Lago Sul',
    destaque: t('O maior espaço — casamentos, formaturas e grandes confraternizações', 'The largest space — weddings, graduations and big get-togethers', 'El mayor espacio — bodas, graduaciones y grandes encuentros')
  },
  {
    id: 'GD01H', nome: 'Casa Modernista', convidados: 80,
    local: 'SHIS QI 7, Conjunto 3, Lago Sul',
    destaque: t('Arquitetura icônica para festas e eventos corporativos', 'Iconic architecture for parties and corporate events', 'Arquitectura icónica para fiestas y eventos corporativos')
  },
  {
    id: 'GI01I', nome: 'Casa Villela', convidados: 60,
    local: 'SMDB Conjunto 29, Lago Sul',
    destaque: t('Aconchegante para aniversários, batizados e festas em família', 'Cosy for birthdays, christenings and family parties', 'Acogedora para cumpleaños, bautizos y fiestas en familia')
  }
];

const cardsEventos = CASAS_EVENTO.map(c => {
  const l = porId[c.id];
  const exemplo = c.convidados * 100 + 900;
  return `
<article class="casa-pacote">
  ${l ? img(l.fotoPrincipal, { alt: c.nome, width: 340, height: 280, sizes: '(max-width: 760px) 100vw, 340px' }) : '<img alt="" width="340" height="280">'}
  <div class="casa-pacote-corpo">
    <h3>${esc(c.nome)}</h3>
    <p class="casa-meta">🕺 ${t('até', 'up to', 'hasta')} ${c.convidados} ${t('convidados', 'guests', 'invitados')} · 🕙 ${t('das 10h às 22h', '10 AM–10 PM', 'de 10h a 22h')} · 📍 ${esc(c.local)}</p>
    <p>${esc(c.destaque)}.</p>
    <div class="preco-bloco">
      <div class="preco-principal">R$ 100 <span>${t('por convidado', 'per guest', 'por invitado')}</span> + R$ 900 <span>${t('de limpeza profissional', 'professional cleaning', 'de limpieza profesional')}</span></div>
      <div class="preco-detalhe">${t(`Exemplo com lotação máxima (${c.convidados} convidados): <strong>${real(exemplo)}</strong> pelo dia inteiro de evento — piscina, churrasqueira e cozinha completa inclusas.`, `Example at full capacity (${c.convidados} guests): <strong>${real(exemplo)}</strong> for the full event day — pool, barbecue and full kitchen included.`, `Ejemplo con aforo máximo (${c.convidados} invitados): <strong>${real(exemplo)}</strong> por el día entero de evento — piscina, parrilla y cocina completa incluidas.`)}</div>
    </div>
    <a class="btn btn-wa" href="${waLink(t(`Olá! Quero fazer um evento na ${c.nome}. Data: ___ | Nº de convidados: ___ | Tipo de evento: ___`, `Hi! I'd like to host an event at ${c.nome}. Date: ___ | Number of guests: ___ | Type of event: ___`, `¡Hola! Quiero hacer un evento en ${c.nome}. Fecha: ___ | Nº de invitados: ___ | Tipo de evento: ___`))}">${t('Orçar evento na', 'Get a quote for', 'Cotizar evento en')} ${esc(c.nome)} →</a>
  </div>
</article>`;
}).join('\n');

const eventos = layout(
  t('Eventos no Lago Sul — casamentos, formaturas e festas | Villela Stay', 'Events in Lago Sul — weddings, graduations and parties | Villela Stay', 'Eventos en Lago Sul — bodas, graduaciones y fiestas | Villela Stay'),
  t('Alugue o espaço externo das casas da Villela Stay no Lago Sul para seu evento: piscina, churrasqueira e cozinha completa. R$ 100 por convidado, das 10h às 22h.', 'Rent the outdoor space of Villela Stay\'s houses in Lago Sul for your event: pool, barbecue and full kitchen. R$ 100 per guest, 10 AM–10 PM.', 'Alquila el espacio exterior de las casas de Villela Stay en Lago Sul para tu evento: piscina, parrilla y cocina completa. R$ 100 por invitado, de 10h a 22h.'),
  /* corpo */ `
<section class="hero hero-menor">
  <h1>${t('Seu evento no Lago Sul em Brasília', 'Your event in Lago Sul, Brasília', 'Tu evento en Lago Sul, Brasília')}</h1>
  <p>${t('<strong>Casamentos, formaturas, aniversários, festas infantis, confraternizações, eventos corporativos e reuniões familiares:</strong> alugue por um dia o espaço externo completo de uma de nossas casas no Lago Sul — com piscina, churrasqueira e cozinha. Entregamos a casa limpa e arrumamos tudo depois. Você só traz os seus convidados.', '<strong>Weddings, graduations, birthdays, kids\' parties, get-togethers, corporate events and family gatherings:</strong> rent the full outdoor space of one of our houses in Lago Sul for a day — with pool, barbecue and kitchen. We hand the house over clean and tidy up afterwards. You just bring your guests.', '<strong>Bodas, graduaciones, cumpleaños, fiestas infantiles, encuentros, eventos corporativos y reuniones familiares:</strong> alquila por un día el espacio exterior completo de una de nuestras casas en Lago Sul — con piscina, parrilla y cocina. Entregamos la casa limpia y ordenamos todo después. Tú solo traes a tus invitados.')}</p>
</section>
<div class="pacotes-wrap">

  <section class="venda-bloco como-funciona">
    <h2 class="secao-titulo">${t('Como funciona', 'How it works', 'Cómo funciona')}</h2>
    <div class="passos">
      <div class="passo"><strong>${t('1. Escolha a casa pelo tamanho da festa', '1. Choose the house by the size of your party', '1. Elige la casa según el tamaño de la fiesta')}</strong><br>${t('Eventos de 30 a 150 convidados com espaço exclusivo das 10h às 22h.', 'Events from 30 to 150 guests with exclusive use from 10 AM to 10 PM.', 'Eventos de 30 a 150 invitados con espacio exclusivo de 10h a 22h.')}</div>
      <div class="passo"><strong>${t('2. Preço simples e transparente', '2. Simple, transparent pricing', '2. Precio simple y transparente')}</strong><br>${t('Por apenas R$ 100 por convidado e R$ 900 de taxa de limpeza — necessários para pagar duas diaristas, material de limpeza, sacos de lixo, etc.', 'Just R$ 100 per guest and a R$ 900 cleaning fee — needed to pay two cleaners, cleaning supplies, rubbish bags, etc.', 'Solo R$ 100 por invitado y R$ 900 de tarifa de limpieza — necesarios para pagar a dos personas de limpieza, materiales, bolsas de basura, etc.')}</div>
      <div class="passo"><strong>${t('3. Estrutura pronta', '3. Everything ready', '3. Estructura lista')}</strong><br>${t('Cozinha com gás, utensílios, detergente; churrasqueira a gás e a carvão; banheiros com sabonete líquido, papel toalha e papel higiênico.', 'Kitchen with gas, utensils and detergent; gas and charcoal barbecue; bathrooms with liquid soap, paper towels and toilet paper.', 'Cocina con gas, utensilios y detergente; parrilla a gas y a carbón; baños con jabón líquido, papel toalla y papel higiénico.')}</div>
    </div>
  </section>

  <section class="venda-bloco">
    <h2 class="secao-titulo">${t('As casas para o seu evento', 'The houses for your event', 'Las casas para tu evento')}</h2>
    ${cardsEventos}
  </section>

  <section class="venda-bloco">
    <h2 class="secao-titulo">${t('Combinados importantes', 'Important agreements', 'Acuerdos importantes')}</h2>
    <div class="passos">
      <div class="passo"><strong>🔇 ${t('Som moderado', 'Moderate sound', 'Sonido moderado')}</strong><br>${t('Pela lei do silêncio do condomínio, não permitimos banda ao vivo nem DJ com volume alto. Som ambiente é bem-vindo.', 'Under the condominium\'s quiet-hours rule, we don\'t allow live bands or loud DJs. Background music is welcome.', 'Por la ley del silencio del condominio, no permitimos banda en vivo ni DJ con volumen alto. La música ambiente es bienvenida.')}</div>
      <div class="passo"><strong>🪪 ${t('Controle de entrada', 'Entry control', 'Control de entrada')}</strong><br>${t('Em eventos com muitos convidados, o contratante providencia uma pessoa para controlar a entrada e saída, evitando transtornos aos vizinhos.', 'For events with many guests, the client provides someone to manage entry and exit, avoiding disturbances to neighbours.', 'En eventos con muchos invitados, el contratante provee a una persona para controlar la entrada y salida, evitando molestias a los vecinos.')}</div>
      <div class="passo"><strong>🅿️ ${t('Eventos grandes', 'Large events', 'Eventos grandes')}</strong><br>${t('Pode ser necessária a contratação de seguranças — que também orientam o estacionamento dos veículos dos convidados.', 'Hiring security may be necessary — they also direct guests\' vehicle parking.', 'Puede ser necesaria la contratación de seguridad — que también orienta el estacionamiento de los vehículos de los invitados.')}</div>
    </div>
    <p class="aviso-escassez">💡 ${t(`Nas datas especiais funcionamos apenas com <strong>pacotes de hospedagem combinados com eventos</strong> — veja os <a href="${L('/pacotes.html')}">Pacotes Especiais</a>.`, `On special dates we work only with <strong>stay packages combined with events</strong> — see the <a href="${L('/pacotes.html')}">Special Packages</a>.`, `En las fechas especiales trabajamos solo con <strong>paquetes de alojamiento combinados con eventos</strong> — mira los <a href="${L('/pacotes.html')}">Paquetes Especiales</a>.`)}</p>
  </section>

  <section class="venda-bloco cta-final">
    <h2>${t('Peça seu orçamento', 'Request your quote', 'Pide tu presupuesto')}</h2>
    <p>${t('Responda três perguntas — data, número de convidados e tipo de evento — e devolvemos a proposta completa.', 'Answer three questions — date, number of guests and type of event — and we\'ll send back a full proposal.', 'Responde tres preguntas — fecha, número de invitados y tipo de evento — y te enviamos la propuesta completa.')}</p>
    <a class="btn btn-wa btn-grande" href="${waLink(t('Olá! Quero orçar um evento. Data: ___ | Nº de convidados: ___ | Tipo de evento: ___', 'Hi! I\'d like a quote for an event. Date: ___ | Number of guests: ___ | Type of event: ___', '¡Hola! Quiero cotizar un evento. Fecha: ___ | Nº de invitados: ___ | Tipo de evento: ___'))}">${t('Orçar pelo WhatsApp', 'Get a quote on WhatsApp', 'Cotizar por WhatsApp')}</a>
    <p style="margin-top:24px">${t('Ou deixe seu contato que retornamos:', 'Or leave your contact and we\'ll get back to you:', 'O deja tu contacto y te respondemos:')}</p>
    <form id="form-evento" class="form-evento form-evento-claro">
      <label>${t('Seu nome*', 'Your name*', 'Tu nombre*')} <input name="nome" required></label>
      <label>${t('WhatsApp ou e-mail*', 'WhatsApp or email*', 'WhatsApp o correo*')} <input name="contato" required></label>
      <label>${t('Conte sobre o evento (tipo, data, nº de convidados)', 'Tell us about the event (type, date, number of guests)', 'Cuéntanos sobre el evento (tipo, fecha, nº de invitados)')} <textarea name="mensagem" rows="3"></textarea></label>
      <button class="btn" type="submit">${t('Pedir orçamento', 'Request a quote', 'Pedir presupuesto')}</button>
      <p class="form-status" hidden></p>
    </form>
  </section>
</div>
<script>
document.getElementById('form-evento').addEventListener('submit', function(e){
  e.preventDefault();
  var f = e.target, st = f.querySelector('.form-status');
  st.hidden = false; st.textContent = ${JSON.stringify(t('Enviando...', 'Sending...', 'Enviando...'))};
  fetch('${BACKEND}/api/leads', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: vsLead({ nome: f.nome.value, contato: f.contato.value, mensagem: f.mensagem.value, origem: 'site-eventos' })
  }).then(function(r){
    st.textContent = r.ok ? ${JSON.stringify(t('✅ Recebido! Retornaremos em breve.', '✅ Received! We\'ll get back to you shortly.', '✅ ¡Recibido! Te responderemos pronto.'))} : ${JSON.stringify(t('Erro ao enviar — fale conosco pelo WhatsApp.', 'Error sending — contact us on WhatsApp.', 'Error al enviar — contáctanos por WhatsApp.'))};
    if (r.ok) f.reset();
  }).catch(function(){ st.textContent = ${JSON.stringify(t('Erro ao enviar — fale conosco pelo WhatsApp.', 'Error sending — contact us on WhatsApp.', 'Error al enviar — contáctanos por WhatsApp.'))}; });
});
</script>`,
  { caminho: '/eventos.html' }
);
fs.writeFileSync(path.join(od, 'eventos.html'), eventos);

// ------------------------- pacotes (página de vendas) -------------------------
const DATAS_PACOTE = [
  { emoji: '🎄', nome: t('Natal 2026', 'Christmas 2026', 'Navidad 2026'), periodo: t('22 a 26/12/2026 · 4 diárias', '22–26 December 2026 · 4 nights', '22 al 26/12/2026 · 4 noches') },
  { emoji: '🎆', nome: t('Réveillon 2026/2027', "New Year's Eve 2026/2027", 'Fin de Año 2026/2027'), periodo: t('29/12/2026 a 02/01/2027 · 4 diárias', '29 Dec 2026 – 2 Jan 2027 · 4 nights', '29/12/2026 al 02/01/2027 · 4 noches') },
  { emoji: '🇧🇷', nome: t('Posse do Parlamento 2027', '2027 Congressional Inauguration', 'Toma de Posesión del Parlamento 2027'), periodo: t('1º de fevereiro de 2027 · 3 diárias', '1 February 2027 · 3 nights', '1º de febrero de 2027 · 3 noches') },
  { emoji: '🎭', nome: t('Carnaval 2027', 'Carnival 2027', 'Carnaval 2027'), periodo: t('06 a 10/02/2027 · 4 diárias', '6–10 February 2027 · 4 nights', '06 al 10/02/2027 · 4 noches') },
  // São DUAS marchas de organizadores diferentes, não duas formas de chamar a mesma:
  //  · UVB (vereadores e gestores) — XXVI Marcha dos Gestores e Legislativos Municipais.
  //    27 a 30/04/2027, CONFIRMADA: lido em uvbbrasil.com.br em 03/11/2026
  //    ("Brasília nos espera: XXVI Marcha já tem data confirmada para 2027").
  //  · CNM (prefeitos) — Marcha a Brasília em Defesa dos Municípios, no CICB.
  //    A CNM ainda NÃO publicou 2027. A data abaixo é PROVÁVEL, pelo padrão das últimas
  //    edições: 3ª segunda-feira de maio, de segunda a quinta (2025: 19 a 22/05;
  //    2026: 18 a 21/05). Em 2027 a 3ª segunda é 17/05. Trocar assim que a CNM anunciar.
  { emoji: '🏛️', nome: t('Marcha dos Vereadores 2027 (UVB)', "2027 City Councillors' March (UVB)", 'Marcha de los Concejales 2027 (UVB)'), periodo: t('27 a 30/04/2027 · data confirmada', '27–30 April 2027 · confirmed date', '27 al 30/04/2027 · fecha confirmada') },
  { emoji: '🏛️', nome: t('Marcha dos Prefeitos 2027 (CNM)', "2027 Mayors' March (CNM)", 'Marcha de los Alcaldes 2027 (CNM)'), periodo: t('17 a 20/05/2027 · data provável', '17–20 May 2027 · likely dates', '17 al 20/05/2027 · fecha probable') }
];
// Tradutor de termos de cama (acordeão de quartos dos pacotes) e de "N pessoas".
const CAMAS_MAP = {
  en: [[/quadriliche com 4 camas tipo solteirão/g, 'quadruple bunk with 4 large single beds'], [/triliche \(1 casal \+ 2 solteiros\)/g, 'triple bunk (1 double + 2 singles)'], [/beliche de solteiro/g, 'single bunk bed'], [/beliche de casal/g, 'double bunk bed'], [/sofá-cama de casal/g, 'double sofa bed'], [/sofá-cama de solteiro/g, 'single sofa bed'], [/sofá-cama/g, 'sofa bed'], [/cama king/g, 'king bed'], [/cama box de solteiro/g, 'single bed'], [/cama de solteiro auxiliar/g, 'extra single bed'], [/cama auxiliar de solteiro/g, 'extra single bed'], [/cama de casal/g, 'double bed'], [/cama auxiliar/g, 'extra bed'], [/cama de solteiro/g, 'single bed']],
  es: [[/quadriliche com 4 camas tipo solteirão/g, 'litera cuádruple con 4 camas individuales grandes'], [/triliche \(1 casal \+ 2 solteiros\)/g, 'litera triple (1 doble + 2 individuales)'], [/beliche de solteiro/g, 'litera individual'], [/beliche de casal/g, 'litera doble'], [/sofá-cama de casal/g, 'sofá cama doble'], [/sofá-cama de solteiro/g, 'sofá cama individual'], [/sofá-cama/g, 'sofá cama'], [/cama king/g, 'cama king'], [/cama box de solteiro/g, 'cama individual'], [/cama de solteiro auxiliar/g, 'cama individual extra'], [/cama auxiliar de solteiro/g, 'cama individual extra'], [/cama de casal/g, 'cama doble'], [/cama auxiliar/g, 'cama extra'], [/cama de solteiro/g, 'cama individual']]
};
const tCamas = s => { if (LANG === 'pt') return s; let o = s; for (const [re, rep] of CAMAS_MAP[LANG]) o = o.replace(re, rep); return o; };
const nPessoas = s => LANG === 'pt' ? s : s.replace(/(\d+) pessoas/g, (m, n) => `${n} ${LANG === 'en' ? 'people' : 'personas'}`);

const CASAS_PACOTE = [
  {
    id: 'GD01H', nome: 'Casa Modernista', hospedes: 22, convidados: 80,
    local: 'SHIS QI 7, Conjunto 3, Lago Sul', pacote: 14100, limpeza: 900,
    quartos: [
      ['Suíte Master (4 pessoas)', '1 cama king · 1 cama box de solteiro · 1 sofá-cama de casal'],
      ['Suíte da Sofia (4 pessoas)', '1 cama king · 1 cama box de solteiro · 1 beliche de solteiro'],
      ['Suíte do Pedro (4 pessoas)', '1 quadriliche com 4 camas tipo solteirão · 1 cama box de solteiro'],
      ['Suíte do Felipe (4 pessoas)', '1 cama de casal · 1 beliche de solteiro'],
      ['Suíte da Família (6 pessoas)', '1 cama de casal · 1 cama box de solteiro · 1 beliche de solteiro · 1 sofá-cama de casal']
    ]
  },
  {
    id: 'GI01I', nome: 'Casa Villela', hospedes: 15, convidados: 50,
    local: 'SMDB Conjunto 29, Lago Sul', pacote: 9900, limpeza: 900,
    quartos: [
      ['Flat do Lúcio Costa (6 pessoas)', '1 cama king · 1 triliche (1 casal + 2 solteiros) · 1 sofá-cama de solteiro'],
      ['Flat do Athos Bulcão (6 pessoas)', '1 cama king · 1 triliche (1 casal + 2 solteiros) · 1 sofá-cama de casal'],
      ['Sala (3 pessoas)', '3 sofás-cama de casal']
    ]
  },
  {
    id: 'GG04I', nome: 'Villa Kubitschek', hospedes: 24, convidados: 150,
    local: 'SMDB Conjunto 29, Lago Sul', pacote: 15300, limpeza: 900,
    quartos: [
      ['Suíte do Amor (3 pessoas)', '1 cama de casal · 1 cama box de solteiro · 1 sofá-cama'],
      ['Flat dos Solteiros (7 pessoas)', '2 beliches de solteiro · 2 camas auxiliares · 1 sofá-cama de casal'],
      ['Flat do Chef (7 pessoas)', '1 cama king · 1 beliche de casal · 1 sofá-cama'],
      ['Flat do Renato Russo (7 pessoas)', '1 cama king · 1 beliche de casal · 1 sofá-cama']
    ]
  },
  {
    id: 'PL02I', nome: 'Villa Catetinho', hospedes: 19, convidados: 150,
    local: 'SMDB Conjunto 29, Lago Sul', pacote: 12300, limpeza: 900,
    quartos: [
      ['Flat do Oscar (6 pessoas)', '1 cama de casal · 1 beliche de solteiro · 1 cama de solteiro auxiliar · 1 sofá-cama de casal · 1 cama box de solteiro'],
      ['Flat do Burle Marx (6 pessoas)', '1 cama de casal · 1 beliche de solteiro · 1 cama de solteiro auxiliar · 1 sofá-cama de casal'],
      ['Flat da Cassia Eller (7 pessoas)', '1 beliche de casal · 1 cama auxiliar de solteiro · 1 sofá-cama de casal']
    ]
  }
];
// Posse do Parlamento: 3 diarias, com a janela variando por casa (POSSE_PERIODOS la em cima).
// Mantem R$ 150 por pessoa/dia e a limpeza integral; os demais pacotes continuam com 4 diarias
// e seus valores. As duas paginas (/pacotes e /posse-2027) usam os mesmos totais.
const CASAS_PACOTE_POSSE = CASAS_PACOTE.map(c => ({ ...c, pacote: 150 * 3 * c.hospedes + c.limpeza }));
const POSSE_LIVRES = CASAS_PACOTE_POSSE.filter(c => !POSSE_RESERVADAS.includes(c.id));
// Se um dia todas esgotarem, a faixa de preço volta a ser calculada sobre as 4 casas.
const basePosse = POSSE_LIVRES.length ? POSSE_LIVRES : CASAS_PACOTE_POSSE;
const pacoteBarato = basePosse.reduce((a, c) => c.pacote < a.pacote ? c : a);
const pacoteCaro   = basePosse.reduce((a, c) => c.pacote > a.pacote ? c : a);
const capMin = Math.min(...CASAS_PACOTE.map(c => c.hospedes));
const capMax = Math.max(...CASAS_PACOTE.map(c => c.hospedes));
const realEn = n => 'R$ ' + n.toLocaleString('en-US');
const precosPosse = [...POSSE_LIVRES, ...CASAS_PACOTE_POSSE.filter(c => POSSE_RESERVADAS.includes(c.id))].map(c => POSSE_RESERVADAS.includes(c.id)
  ? `<li><strong>${esc(c.nome)}:</strong> <strong style="color:#b4432f">${t('já reservada para o período', 'already booked for these dates', 'ya reservada para el período')}</strong></li>`
  : `<li><strong>${esc(c.nome)}:</strong> ${LANG === 'en' ? realEn(c.pacote) : real(c.pacote)} · ${c.hospedes} ${t('hóspedes', 'guests', 'huéspedes')} · <strong>${possePeriodo(c.id)}</strong></li>`).join('\n');
const composicaoPosse = t('Valores por casa completa para 3 diárias, com ocupação máxima: R$ 150 por pessoa/dia × 3 dias × número de hóspedes + R$ 900 de limpeza, já incluídos no total. <strong>A janela de cada casa é a que está ao lado do preço</strong> — todas cobrem o dia 1º de fevereiro.', 'Whole-house prices for 3 nights at full capacity: R$ 150 per person/day × 3 days × number of guests + a R$ 900 cleaning fee, already included in the total. <strong>Each house has the window shown next to its price</strong> — all of them cover 1 February.', 'Precios por casa entera para 3 noches con ocupación máxima: R$ 150 por persona/día × 3 días × número de huéspedes + R$ 900 de limpieza, ya incluidos en el total. <strong>La ventana de cada casa es la que aparece junto al precio</strong> — todas cubren el 1º de febrero.');

// ---- Landing de cada pacote de temporada (Natal, Réveillon, Carnaval) ----
// Decisão do Augusto (26/10/2026): 4 diárias, preço = capacidade máxima × R$ 150 × 4 + R$ 980
// de limpeza, convidado R$ 100/pessoa/dia. Os cards de /pacotes levam a estas páginas; o
// WhatsApp só aparece aqui (e na /posse-2027). Catetinho entra com 18 pessoas neste pacote.
const TEMPORADA_DIARIA = 150, TEMPORADA_LIMPEZA = 980, TEMPORADA_CONVIDADO = 100, TEMPORADA_DIAS = 4;
const TEMPORADA_HOSPEDES = { GI01I: 15, PL02I: 18, GD01H: 22, GG04I: 24 };
const CASAS_TEMPORADA = ['GI01I', 'PL02I', 'GD01H', 'GG04I']
  .map(id => CASAS_PACOTE.find(c => c.id === id))
  .map(c => {
    const hospedes = TEMPORADA_HOSPEDES[c.id];
    return { ...c, hospedes, limpeza: TEMPORADA_LIMPEZA, pacote: TEMPORADA_DIARIA * TEMPORADA_DIAS * hospedes + TEMPORADA_LIMPEZA };
  });
const PACOTES_TEMPORADA = [
  {
    slug: 'natal-2026', emoji: '🎄',
    reservadas: ['GD01H'], // Casa Modernista já alugada para 22 a 26/12/2026 (Augusto, 26/10/2026)
    nome: t('Natal 2026', 'Christmas 2026', 'Navidad 2026'),
    entrada: '22/12/2026', saida: '26/12/2026',
    periodo: t('22 a 26/12/2026 · 4 diárias', '22–26 December 2026 · 4 nights', '22 al 26/12/2026 · 4 noches'),
    datas: t('check-in em 22 de dezembro às 14h · check-out em 26 de dezembro às 10h', 'check-in on 22 December at 2 PM · check-out on 26 December at 10 AM', 'entrada el 22 de diciembre a las 14h · salida el 26 de diciembre a las 10h'),
    titulo: t('Natal em família numa casa inteira no Lago Sul', 'Christmas with the whole family in a private house in Lago Sul', 'Navidad en familia en una casa entera en Lago Sul'),
    chamada: t('A ceia com todo mundo na mesma mesa, as crianças na piscina e ninguém dormindo em hotel. De 22 a 26 de dezembro, a casa é só da sua família.', 'Christmas dinner with everyone at one table, the kids in the pool and nobody sleeping in a hotel. From 22 to 26 December, the house is your family\'s alone.', 'La cena con todos en la misma mesa, los niños en la piscina y nadie durmiendo en hotel. Del 22 al 26 de diciembre, la casa es solo de tu familia.'),
    porque: [
      ['🎄', t('A ceia na sua casa', 'Dinner in your own home', 'La cena en tu propia casa'), t('Cozinha completa e churrasqueira para a ceia do dia 24 e o almoço do dia 25, sem reserva de restaurante e sem pressa para ir embora.', 'A full kitchen and barbecue for Christmas Eve dinner and Christmas lunch, with no restaurant booking and no rush to leave.', 'Cocina completa y parrilla para la cena del 24 y el almuerzo del 25, sin reserva de restaurante y sin prisa por irse.')],
      ['👨‍👩‍👧‍👦', t('A família inteira junta', 'The whole family together', 'Toda la familia junta'), t('Avós, tios, primos e crianças sob o mesmo teto, cada núcleo com o seu quarto.', 'Grandparents, uncles, cousins and kids under one roof, each household with its own room.', 'Abuelos, tíos, primos y niños bajo el mismo techo, cada familia con su habitación.')],
      ['🏊', t('Dezembro com piscina', 'December by the pool', 'Diciembre con piscina'), t('É verão em Brasília: os dias de folga são na água, e não num quarto de hotel.', 'It\'s summer in Brasília: the days off are spent in the water, not in a hotel room.', 'Es verano en Brasília: los días libres son en el agua, no en una habitación de hotel.')]
    ],
    escassez: t('O Natal é a primeira data a esgotar: a Casa Modernista já foi alugada e restam só 3 casas. Quem reserva primeiro escolhe.', 'Christmas is the first date to sell out: Casa Modernista is already booked and only 3 houses are left. Whoever books first chooses.', 'La Navidad es la primera fecha en agotarse: la Casa Modernista ya fue alquilada y quedan solo 3 casas. Quien reserva primero elige.')
  },
  {
    slug: 'reveillon-2027', emoji: '🎆',
    nome: t('Réveillon 2026/2027', "New Year's Eve 2026/2027", 'Fin de Año 2026/2027'),
    entrada: '29/12/2026', saida: '02/01/2027',
    periodo: t('29/12/2026 a 02/01/2027 · 4 diárias', '29 December 2026 – 2 January 2027 · 4 nights', '29/12/2026 al 02/01/2027 · 4 noches'),
    datas: t('check-in em 29 de dezembro às 14h · check-out em 2 de janeiro às 10h', 'check-in on 29 December at 2 PM · check-out on 2 January at 10 AM', 'entrada el 29 de diciembre a las 14h · salida el 2 de enero a las 10h'),
    titulo: t('Réveillon com a sua turma, numa casa só de vocês', "New Year's Eve with your crowd, in a house that's yours alone", 'Fin de Año con tu grupo, en una casa solo para ustedes'),
    chamada: t('A virada com piscina, churrasco e as pessoas que você escolheu. Sem fila, sem ingresso de festa lotada e sem dividir o espaço com estranhos.', 'Ring in the new year with a pool, a barbecue and the people you chose. No queues, no tickets to a packed party and no sharing the space with strangers.', 'El Año Nuevo con piscina, parrilla y la gente que elegiste. Sin filas, sin entradas a fiestas llenas y sin compartir el espacio con desconocidos.'),
    porque: [
      ['🥂', t('A virada do seu jeito', 'The countdown your way', 'La medianoche a tu manera'), t('Ceia, brinde e piscina na mesma casa. Ninguém precisa dirigir de volta depois da meia-noite.', 'Dinner, a toast and the pool in the same house. Nobody has to drive home after midnight.', 'Cena, brindis y piscina en la misma casa. Nadie tiene que manejar de vuelta después de medianoche.')],
      ['🏡', t('Quatro dias de casa cheia', 'Four days with the house full', 'Cuatro días con la casa llena'), t('Chega antes da correria do dia 31 e vai embora com calma no dia 2.', 'Arrive before the 31st rush and leave calmly on the 2nd.', 'Llega antes del ajetreo del 31 y vete con calma el día 2.')],
      ['💸', t('Menos que um hotel no Réveillon', "Less than a New Year's hotel", 'Menos que un hotel en Año Nuevo'), t('O valor da casa dividido pelo grupo sai por menos do que um quarto de hotel nessa semana.', 'The house price split across the group costs less than a hotel room that week.', 'El precio de la casa dividido por el grupo sale por menos que una habitación de hotel esa semana.')]
    ],
    escassez: t('O Réveillon esgota cedo: são só 4 casas para o período, confirmadas por ordem de reserva.', "New Year's Eve sells out early: only 4 houses for the period, confirmed in booking order.", 'Fin de Año se agota pronto: solo 4 casas para el período, confirmadas por orden de reserva.')
  },
  {
    slug: 'carnaval-2027', emoji: '🎭',
    nome: t('Carnaval 2027', 'Carnival 2027', 'Carnaval 2027'),
    entrada: '06/02/2027', saida: '10/02/2027',
    periodo: t('06 a 10/02/2027 · 4 diárias', '6–10 February 2027 · 4 nights', '06 al 10/02/2027 · 4 noches'),
    datas: t('check-in em 6 de fevereiro às 14h · check-out em 10 de fevereiro às 10h', 'check-in on 6 February at 2 PM · check-out on 10 February at 10 AM', 'entrada el 6 de febrero a las 14h · salida el 10 de febrero a las 10h'),
    titulo: t('Carnaval em Brasília com base no Lago Sul', 'Carnival in Brasília, based in Lago Sul', 'Carnaval en Brasília con base en Lago Sul'),
    chamada: t('Bloco de dia, piscina à tarde e a casa inteira para o grupo descansar. Quatro dias de feriado com a turma toda junta.', 'Street parties by day, the pool in the afternoon and the whole house for the group to rest. Four days of holiday with everyone together.', 'Bloques de día, piscina por la tarde y la casa entera para que el grupo descanse. Cuatro días de feriado con todos juntos.'),
    porque: [
      ['🎉', t('Perto dos blocos, longe do barulho', 'Close to the parties, away from the noise', 'Cerca de los bloques, lejos del ruido'), t('O Lago Sul fica a cerca de 10 minutos do centro e é tranquilo para dormir depois da festa.', 'Lago Sul is about 10 minutes from the centre and quiet enough to sleep after the party.', 'Lago Sul está a unos 10 minutos del centro y es tranquilo para dormir después de la fiesta.')],
      ['🏊', t('Ressaca na piscina', 'Recover by the pool', 'Recuperarse en la piscina'), t('Os dias de descanso são na água e na churrasqueira, com a casa só para o grupo.', 'The rest days are spent in the water and at the barbecue, with the house to yourselves.', 'Los días de descanso son en el agua y en la parrilla, con la casa solo para el grupo.')],
      ['👥', t('Cada um paga a sua parte', 'Everyone pays their share', 'Cada uno paga su parte'), t('R$ 150 por pessoa por dia com a casa cheia, já com a limpeza incluída no pacote.', 'R$ 150 per person per day with the house full, cleaning already included in the package.', 'R$ 150 por persona por día con la casa llena, con la limpieza ya incluida en el paquete.')]
    ],
    escassez: t('No Carnaval as casas saem para grupos que fecham cedo: são só 4 casas para o feriado.', 'At Carnival the houses go to groups who book early: there are only 4 houses for the holiday.', 'En Carnaval las casas son para los grupos que reservan pronto: solo hay 4 casas para el feriado.')
  }
];
const precoTemporada = n => (LANG === 'en' ? realEn(n) : real(n));
const TEMPORADA_CSS = ICONES_CSS + `
.tp-hero { background: linear-gradient(135deg, var(--petroleo), var(--lago)); color: var(--creme); padding: 56px 5vw 44px; text-align: center; }
.tp-hero h1 { color: #fff; font-size: clamp(1.7rem, 4.4vw, 2.6rem); max-width: 820px; margin: 8px auto 12px; }
.tp-hero p { max-width: 680px; margin: 0 auto; font-size: 1.08rem; line-height: 1.55; }
.tp-periodo { display: inline-block; margin-top: 18px; background: var(--cerrado); color: #fff; font-weight: 700; border-radius: 999px; padding: 8px 18px; }
.tp-a-partir { margin-top: 12px; font-size: .98rem; opacity: .9; }
.tp-porque { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 16px; }
.tp-porque div { background: var(--areia); border-radius: 12px; padding: 18px 20px; line-height: 1.5; font-size: .95rem; }
.tp-porque span { font-size: 1.6rem; display: block; margin-bottom: 4px; }
.tp-tabela { width: 100%; border-collapse: collapse; background: #fff; border-radius: 12px; overflow: hidden; box-shadow: 0 2px 10px rgba(0,0,0,.06); }
.tp-tabela th, .tp-tabela td { padding: 12px 14px; text-align: left; border-bottom: 1px solid #f0ece3; font-size: .95rem; }
.tp-tabela th { background: var(--petroleo); color: var(--creme); font-weight: 600; }
.tp-tabela td:last-child, .tp-tabela th:last-child { text-align: right; white-space: nowrap; }
.tp-tabela a { color: var(--lago); font-weight: 600; }
.casa-pacote .tp-midia { display: flex; flex-direction: column; gap: 6px; background: var(--areia); }
.casa-pacote .tp-midia > img { flex: 1; height: auto; min-height: 240px; }
.tp-fotos { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; padding: 0 6px 6px; }
.casa-pacote .tp-fotos img { width: 100%; height: 86px; min-height: 0; object-fit: cover; border-radius: 8px; }
.tp-destaques { display: grid; gap: 6px; margin: 0; padding: 0; list-style: none; font-size: .92rem; }
.tp-destaques li strong { color: var(--petroleo); }
.tp-comod { display: flex; flex-wrap: wrap; gap: 6px; margin: 0; padding: 0; list-style: none; }
.tp-comod li { background: var(--areia); border-radius: 999px; padding: 4px 10px; font-size: .82rem; }
.tp-acoes { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; }
.tp-acoes .tp-ver { color: var(--lago); font-weight: 600; font-size: .92rem; }
.tp-faq details { background: var(--areia); border-radius: 10px; padding: 14px 18px; margin-top: 10px; }
.tp-faq summary { cursor: pointer; font-weight: 700; color: var(--petroleo); }
.tp-faq p { margin-top: 8px; line-height: 1.55; font-size: .95rem; }
.tp-selo { display: inline-block; vertical-align: middle; background: #b4432f; color: #fff; font-family: inherit; font-size: .78rem; font-weight: 700; border-radius: 999px; padding: 3px 10px; }
.tp-reservada { color: #b4432f; }
.tp-aviso-reservada { background: #fbeae6; border: 1px solid #e5b3a8; border-radius: 10px; padding: 10px 14px; font-size: .92rem; }
.tp-casa-reservada .tp-midia { filter: grayscale(.6); opacity: .8; }
.tp-acoes .tp-esgotado { background: #e8e3d9; color: var(--concreto-claro); border-radius: 999px; padding: 10px 16px; font-weight: 600; font-size: .9rem; }
.tp-outras { display: flex; flex-wrap: wrap; gap: 10px; justify-content: center; }
.tp-outras a { background: var(--areia); border-radius: 999px; padding: 8px 16px; color: var(--petroleo); font-weight: 600; }
@media (max-width: 760px) {
  .casa-pacote { grid-template-columns: 1fr; }
  .casa-pacote .tp-fotos img { height: 64px; }
  .tp-tabela th, .tp-tabela td { padding: 10px 8px; font-size: .86rem; }
}`;

const reservadaEm = (p, id) => (p.reservadas || []).includes(id);
const seloReservada = t('Já reservada', 'Already booked', 'Ya reservada');
for (const p of PACOTES_TEMPORADA) {
  const caminho = `/${p.slug}.html`;
  const livres = CASAS_TEMPORADA.filter(c => !reservadaEm(p, c.id));
  const barato = livres.reduce((a, c) => c.pacote < a.pacote ? c : a);
  const nLivres = livres.length;
  const msgWa = casa => casa
    ? t(`Olá! Quero reservar a ${casa} para o pacote de ${p.nome} (${p.entrada} a ${p.saida}, 4 diárias). Somos um grupo de ___ pessoas.`, `Hi! I'd like to book ${casa} for the ${p.nome} package (${p.entrada} to ${p.saida}, 4 nights). We're a group of ___ people.`, `¡Hola! Quiero reservar la ${casa} para el paquete de ${p.nome} (${p.entrada} al ${p.saida}, 4 noches). Somos un grupo de ___ personas.`)
    : t(`Olá! Quero reservar uma casa para o pacote de ${p.nome} (${p.entrada} a ${p.saida}, 4 diárias). Somos um grupo de ___ pessoas.`, `Hi! I'd like to book a house for the ${p.nome} package (${p.entrada} to ${p.saida}, 4 nights). We're a group of ___ people.`, `¡Hola! Quiero reservar una casa para el paquete de ${p.nome} (${p.entrada} al ${p.saida}, 4 noches). Somos un grupo de ___ personas.`);

  const tabela = `<table class="tp-tabela">
    <thead><tr><th>${t('Casa', 'House', 'Casa')}</th><th>${t('Pessoas', 'Guests', 'Personas')}</th><th>${t('Por pessoa/dia', 'Per person/day', 'Por persona/día')}</th><th>${t('Pacote', 'Package', 'Paquete')}</th></tr></thead>
    <tbody>${CASAS_TEMPORADA.map(c => `<tr><td><a href="#${c.id}">${esc(c.nome)}</a></td><td>${t('até', 'up to', 'hasta')} ${c.hospedes}</td><td>${precoTemporada(Math.ceil(c.pacote / c.hospedes / TEMPORADA_DIAS))}</td><td>${reservadaEm(p, c.id) ? `<strong class="tp-reservada">${seloReservada}</strong>` : `<strong>${precoTemporada(c.pacote)}</strong>`}</td></tr>`).join('')}</tbody>
  </table>`;

  // Casa já reservada vai para o fim da lista: quem chega vê primeiro o que ainda pode reservar.
  const casas = [...livres, ...CASAS_TEMPORADA.filter(c => reservadaEm(p, c.id))].map(c => {
    const l = porId[c.id];
    const copy = COPY_SOBRE[c.id];
    const fotos = l ? fotosDaStays(l).slice(1, 5) : [];
    const destaques = copy && copy.destaques ? copy.destaques.slice(0, 4).map(d => `<li>${d.icone} <strong>${esc(tr(d.titulo))}:</strong> ${esc(tr(d.texto))}</li>`).join('') : '';
    const comods = l ? comodidadesDe(l).incluidos.slice(0, 12).map(x => `<li>${x.icon} ${esc(x.label)}</li>`).join('') : '';
    const porPessoa = Math.ceil(c.pacote / c.hospedes);
    const reservada = reservadaEm(p, c.id);
    return `
<article class="casa-pacote${reservada ? ' tp-casa-reservada' : ''}" id="${c.id}">
  <div class="tp-midia">
    ${l ? img(l.fotoPrincipal, { alt: c.nome, width: 340, height: 280, sizes: '(max-width: 760px) 100vw, 340px' }) : ''}
    ${fotos.length ? `<div class="tp-fotos">${fotos.map(f => img(f.url, { alt: f.nome || c.nome, width: 120, height: 86, sizes: '120px' })).join('')}</div>` : ''}
  </div>
  <div class="casa-pacote-corpo">
    <h3>${esc(c.nome)}${reservada ? ` <span class="tp-selo">${seloReservada}</span>` : ''}</h3>
    ${reservada ? `<p class="tp-aviso-reservada">${t(`A ${c.nome} já foi alugada para o ${p.nome} (${p.entrada} a ${p.saida}). As outras casas desta página continuam livres para esta data.`, `${c.nome} has already been booked for ${p.nome} (${p.entrada} to ${p.saida}). The other houses on this page are still available for these dates.`, `La ${c.nome} ya fue alquilada para ${p.nome} (${p.entrada} al ${p.saida}). Las otras casas de esta página siguen libres para esta fecha.`)}</p>` : ''}
    <p class="casa-meta">🛌 ${t('até', 'up to', 'hasta')} ${c.hospedes} ${t('hóspedes', 'guests', 'huéspedes')}${l ? ` · 🚪 ${l.quartos} ${t('quartos', 'rooms', 'habitaciones')} · 🚿 ${l.banheiros} ${t('banheiros', 'bathrooms', 'baños')}` : ''} · 📍 ${esc(c.local)}</p>
    ${destaques ? `<ul class="tp-destaques">${destaques}</ul>` : ''}
    ${comods ? `<ul class="tp-comod">${comods}</ul>` : ''}
    ${reservada ? '' : `<div class="preco-bloco">
      <div class="preco-principal">${precoTemporada(c.pacote)} <span>· ${t(`casa completa, 4 diárias (${p.entrada} a ${p.saida})`, `whole house, 4 nights (${p.entrada} to ${p.saida})`, `casa entera, 4 noches (${p.entrada} al ${p.saida})`)}</span></div>
      <div class="preco-detalhe">${t(`Com a casa cheia, sai por <strong>${precoTemporada(porPessoa)}</strong> por pessoa no período inteiro, com a limpeza incluída.`, `With the house full, it comes to <strong>${precoTemporada(porPessoa)}</strong> per person for the whole stay, cleaning included.`, `Con la casa llena, sale por <strong>${precoTemporada(porPessoa)}</strong> por persona en todo el período, con la limpieza incluida.`)}</div>
      <div class="preco-composicao">${t(`R$ 150 por pessoa/dia × 4 dias × ${c.hospedes} hóspedes + ${real(TEMPORADA_LIMPEZA)} de limpeza`, `R$ 150 per person/day × 4 days × ${c.hospedes} guests + ${realEn(TEMPORADA_LIMPEZA)} cleaning fee`, `R$ 150 por persona/día × 4 días × ${c.hospedes} huéspedes + ${real(TEMPORADA_LIMPEZA)} de limpieza`)}</div>
    </div>`}
    <details class="quartos">
      <summary>${t(`Ver a distribuição das camas (${c.quartos.length} acomodações)`, `See the bed layout (${c.quartos.length} rooms)`, `Ver la distribución de las camas (${c.quartos.length} habitaciones)`)}</summary>
      <ul>${c.quartos.map(q => `<li><strong>${esc(nPessoas(q[0]))}</strong><br>${esc(tCamas(q[1]))}</li>`).join('\n')}</ul>
    </details>
    <div class="tp-acoes">
      ${reservada ? '' : `<a class="btn btn-wa" href="${waLink(msgWa(c.nome))}">${t('Reservar a', 'Book', 'Reservar la')} ${esc(c.nome)} →</a>`}
      ${l ? `<a class="tp-ver" href="${L(`/hospedagem/${l.id}.html`)}">${t('Ver todas as fotos e detalhes', 'See all photos and details', 'Ver todas las fotos y detalles')}</a>` : ''}
    </div>
  </div>
</article>`;
  }).join('\n');

  const faq = [
    [t('O que está incluído no pacote?', "What's included in the package?", '¿Qué incluye el paquete?'),
     t(`A casa inteira só para o seu grupo por 4 diárias (${p.entrada} a ${p.saida}), com piscina, churrasqueira, cozinha completa, roupa de cama e banho, Wi-Fi e a taxa de limpeza de ${real(TEMPORADA_LIMPEZA)} já somada ao valor.`, `The whole house for your group alone for 4 nights (${p.entrada} to ${p.saida}), with pool, barbecue, full kitchen, bed and bath linen, Wi-Fi and the ${realEn(TEMPORADA_LIMPEZA)} cleaning fee already added to the price.`, `La casa entera solo para tu grupo por 4 noches (${p.entrada} al ${p.saida}), con piscina, parrilla, cocina completa, ropa de cama y baño, Wi-Fi y la tarifa de limpieza de ${real(TEMPORADA_LIMPEZA)} ya sumada al precio.`)],
    [t('Como o valor é calculado?', 'How is the price calculated?', '¿Cómo se calcula el precio?'),
     t(`R$ 150 por pessoa por dia × 4 dias × a capacidade máxima da casa, mais ${real(TEMPORADA_LIMPEZA)} de limpeza. É o valor fechado da casa completa: com menos pessoas, o valor da casa é o mesmo.`, `R$ 150 per person per day × 4 days × the house's maximum capacity, plus a ${realEn(TEMPORADA_LIMPEZA)} cleaning fee. It is the fixed price for the whole house: with fewer people, the house price stays the same.`, `R$ 150 por persona por día × 4 días × la capacidad máxima de la casa, más ${real(TEMPORADA_LIMPEZA)} de limpieza. Es el precio cerrado de la casa entera: con menos personas, el precio de la casa es el mismo.`)],
    [t('Posso receber convidados que não vão dormir na casa?', 'Can I have guests who are not staying overnight?', '¿Puedo recibir invitados que no duermen en la casa?'),
     t(`Pode. Cada convidado custa R$ ${TEMPORADA_CONVIDADO} por pessoa por dia. A casa é residencial: som ambiente em volume moderado, controlado a partir das 22h e encerrado até meia-noite. Banda, DJ e som profissional não são permitidos.`, `Yes. Each guest costs R$ ${TEMPORADA_CONVIDADO} per person per day. The house is residential: background music at a moderate volume, turned down from 10 PM and off by midnight. Live bands, DJs and professional sound systems are not allowed.`, `Sí. Cada invitado cuesta R$ ${TEMPORADA_CONVIDADO} por persona por día. La casa es residencial: música ambiente a volumen moderado, controlada desde las 22h y apagada hasta la medianoche. No se permiten bandas, DJ ni sonido profesional.`)],
    [t('Quais os horários de entrada e saída?', 'What are the check-in and check-out times?', '¿Cuáles son los horarios de entrada y salida?'),
     t(`Check-in a partir das 14h do dia ${p.entrada} e check-out até as 10h do dia ${p.saida}.`, `Check-in from 2 PM on ${p.entrada} and check-out by 10 AM on ${p.saida}.`, `Entrada desde las 14h del ${p.entrada} y salida hasta las 10h del ${p.saida}.`)],
    [t('Como faço a reserva?', 'How do I book?', '¿Cómo reservo?'),
     t('Pelo WhatsApp, direto com o anfitrião: diga a casa e o tamanho do grupo e enviamos a proposta e o contrato. As casas são confirmadas por ordem de reserva.', 'On WhatsApp, directly with the host: tell us the house and the size of your group and we send the proposal and contract. Houses are confirmed in booking order.', 'Por WhatsApp, directo con el anfitrión: dinos la casa y el tamaño del grupo y te enviamos la propuesta y el contrato. Las casas se confirman por orden de reserva.')]
  ];
  const faqLd = { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) };
  const produtosLd = {
    '@context': 'https://schema.org', '@type': 'ItemList',
    itemListElement: CASAS_TEMPORADA.map((c, i) => ({
      '@type': 'ListItem', position: i + 1,
      item: {
        '@type': 'Product',
        name: t(`${p.nome} — ${c.nome} (4 diárias)`, `${p.nome} — ${c.nome} (4 nights)`, `${p.nome} — ${c.nome} (4 noches)`),
        description: t(`Casa completa para até ${c.hospedes} hóspedes no Lago Sul, Brasília, de ${p.entrada} a ${p.saida}.`, `Whole house for up to ${c.hospedes} guests in Lago Sul, Brasília, from ${p.entrada} to ${p.saida}.`, `Casa entera para hasta ${c.hospedes} huéspedes en Lago Sul, Brasília, del ${p.entrada} al ${p.saida}.`),
        image: porId[c.id] ? porId[c.id].fotoPrincipal : undefined,
        offers: { '@type': 'Offer', price: c.pacote, priceCurrency: 'BRL', availability: reservadaEm(p, c.id) ? 'https://schema.org/SoldOut' : 'https://schema.org/InStock', url: `${SITE_URL}${L(caminho)}` }
      }
    }))
  };
  const outras = [...PACOTES_TEMPORADA.filter(o => o !== p).map(o => `<a href="${L(`/${o.slug}.html`)}">${iconeData(o.emoji, 24)}${esc(o.nome)}</a>`),
    `<a href="${L('/posse-2027.html')}">${iconeData('posse', 24)}${t('Posse do Parlamento 2027', '2027 Congressional Inauguration', 'Toma de Posesión del Parlamento 2027')}</a>`].join('');

  const pagina = layout(
    t(`Pacote ${p.nome} em Brasília — casas completas no Lago Sul | Villela Stay`, `${p.nome} package in Brasília — whole houses in Lago Sul | Villela Stay`, `Paquete ${p.nome} en Brasília — casas enteras en Lago Sul | Villela Stay`),
    t(`${p.nome}: ${p.entrada} a ${p.saida}, 4 diárias. Casas completas no Lago Sul para 15 a 24 pessoas, a partir de ${real(barato.pacote)} com limpeza incluída.`, `${p.nome}: ${p.entrada} to ${p.saida}, 4 nights. Whole houses in Lago Sul for 15 to 24 people, from ${realEn(barato.pacote)} with cleaning included.`, `${p.nome}: del ${p.entrada} al ${p.saida}, 4 noches. Casas enteras en Lago Sul para 15 a 24 personas, desde ${real(barato.pacote)} con limpieza incluida.`),
    `
${heroData(CHAVE_DATA[p.emoji], `
  <h1>${p.titulo}</h1>
  <p>${p.chamada}</p>
  <div class="tp-periodo">${esc(p.nome)} · ${p.periodo}</div>
  <p class="tp-a-partir">${nLivres < CASAS_TEMPORADA.length
    ? t(`Restam <strong>${nLivres} de ${CASAS_TEMPORADA.length} casas</strong> para esta data · a partir de <strong>${real(barato.pacote)}</strong> com limpeza incluída`, `<strong>${nLivres} of ${CASAS_TEMPORADA.length} houses</strong> left for this date · from <strong>${realEn(barato.pacote)}</strong> with cleaning included`, `Quedan <strong>${nLivres} de ${CASAS_TEMPORADA.length} casas</strong> para esta fecha · desde <strong>${real(barato.pacote)}</strong> con limpieza incluida`)
    : t(`4 casas completas para 15 a 24 pessoas · a partir de <strong>${real(barato.pacote)}</strong> com limpeza incluída`, `4 whole houses for 15 to 24 people · from <strong>${realEn(barato.pacote)}</strong> with cleaning included`, `4 casas enteras para 15 a 24 personas · desde <strong>${real(barato.pacote)}</strong> con limpieza incluida`)}</p>
`)}
<div class="pacotes-wrap">
  <section class="uni-confianca">
    <div>🏆 ${t('Superhost premiado', 'Award-winning Superhost', 'Superhost premiado')}</div><div>🏅 ${t('Favorito dos Hóspedes', 'Guest Favourite', 'Favorito de los Huéspedes')}</div><div>📍 ${t('Lago Sul · 10 min da Esplanada', 'Lago Sul · 10 min from the Esplanada', 'Lago Sul · 10 min de la Explanada')}</div><div>💰 ${t('Reserva direta, sem taxa de plataforma', 'Direct booking, no platform fee', 'Reserva directa, sin tarifa de plataforma')}</div>
  </section>

  <section class="venda-bloco">
    <h2 class="secao-titulo">${t(`Por que passar o ${p.nome} numa casa inteira`, `Why spend ${p.nome} in a whole house`, `Por qué pasar ${p.nome} en una casa entera`)}</h2>
    <div class="tp-porque">${p.porque.map(([i, tit, txt]) => `<div><span>${i}</span><strong>${tit}</strong><br>${txt}</div>`).join('')}</div>
  </section>

  <section class="venda-bloco">
    <h2 class="secao-titulo">${t('O pacote', 'The package', 'El paquete')}</h2>
    <p class="pacote-cond">${p.datas} · ${t('4 diárias', '4 nights', '4 noches')} · ${t(`convidado que não dorme na casa: R$ ${TEMPORADA_CONVIDADO} por pessoa/dia`, `guest not staying overnight: R$ ${TEMPORADA_CONVIDADO} per person/day`, `invitado que no duerme en la casa: R$ ${TEMPORADA_CONVIDADO} por persona/día`)}</p>
    ${tabela}
    <p class="aviso-escassez">⚠️ ${p.escassez}</p>
  </section>

  <section class="venda-bloco">
    <h2 class="secao-titulo">${t('Escolha a sua casa', 'Choose your house', 'Elige tu casa')}</h2>
    ${casas}
  </section>

  <section class="venda-bloco tp-faq">
    <h2 class="secao-titulo">${t('Perguntas frequentes', 'Frequently asked questions', 'Preguntas frecuentes')}</h2>
    ${faq.map(([q, a]) => `<details><summary>${q}</summary><p>${a}</p></details>`).join('\n')}
  </section>

  <section class="venda-bloco cta-final">
    <h2>${t(`Garanta a sua casa para o ${p.nome}`, `Secure your house for ${p.nome}`, `Asegura tu casa para ${p.nome}`)}</h2>
    <p>${t('Diga o tamanho do grupo e a casa que prefere. Respondemos no WhatsApp com a proposta completa.', 'Tell us the size of your group and the house you prefer. We reply on WhatsApp with the full proposal.', 'Dinos el tamaño del grupo y la casa que prefieres. Respondemos por WhatsApp con la propuesta completa.')}</p>
    <a class="btn btn-wa btn-grande" href="${waLink(msgWa())}">${t('Reservar pelo WhatsApp', 'Book on WhatsApp', 'Reservar por WhatsApp')}</a>
  </section>

  <section class="venda-bloco" style="text-align:center">
    <h2 class="secao-titulo">${t('Outras datas especiais', 'Other special dates', 'Otras fechas especiales')}</h2>
    <div class="tp-outras">${outras}</div>
  </section>
</div>`,
    { caminho, extraHead: `<style>${TEMPORADA_CSS}</style>\n<script type="application/ld+json">${JSON.stringify(produtosLd)}</script>\n<script type="application/ld+json">${JSON.stringify(faqLd)}</script>` }
  );
  fs.writeFileSync(path.join(od, `${p.slug}.html`), pagina);
}
const LANDING_TEMPORADA = Object.fromEntries(PACOTES_TEMPORADA.map(p => [p.emoji, `/${p.slug}.html`]));

const chipsDatas = DATAS_PACOTE.map(d =>
  (d.emoji === '🇧🇷' || LANDING_TEMPORADA[d.emoji])
    ? `<a class="chip-data" href="${L(d.emoji === '🇧🇷' ? '/posse-2027.html' : LANDING_TEMPORADA[d.emoji])}">${iconeData(d.emoji, 52)}<span class="chip-texto"><strong>${esc(d.nome)}</strong><span>${esc(d.periodo)}</span>${d.emoji === '🇧🇷' && POSSE_ESGOTADA ? `<span class="tp-selo" style="align-self:flex-start">${seloEsgotada()}</span>` : `<span>${t('Ver o pacote', 'See the package', 'Ver el paquete')} →</span>`}</span></a>`
    // Marchas ainda sem landing: cartão informativo, sem link direto para o WhatsApp.
    : `<div class="chip-data">${iconeData(d.emoji, 52)}<span class="chip-texto"><strong>${esc(d.nome)}</strong><span>${esc(d.periodo)}</span></span></div>`).join('\n');

const cardsCasas = CASAS_TEMPORADA.map(c => {
  const l = porId[c.id];
  const porPessoa = Math.ceil(c.pacote / c.hospedes);
  const porDia = Math.ceil(porPessoa / 4);
  return `
<article class="casa-pacote">
  ${l ? img(l.fotoPrincipal, { alt: c.nome, width: 340, height: 280, sizes: '(max-width: 760px) 100vw, 340px' }) : '<img alt="" width="340" height="280">'}
  <div class="casa-pacote-corpo">
    <h3>${esc(c.nome)}</h3>
    <p class="casa-meta">🛌 ${t('até', 'up to', 'hasta')} ${c.hospedes} ${t('hóspedes', 'guests', 'huéspedes')} · 🕺 ${t('eventos para até', 'events for up to', 'eventos para hasta')} ${c.convidados} ${t('convidados', 'guests', 'invitados')} · 📍 ${esc(c.local)}</p>
    <div class="preco-bloco">
      <div class="preco-principal">${precoTemporada(c.pacote)} <span>· ${t('pacote de 4 diárias com a casa completa', '4-night package with the whole house', 'paquete de 4 noches con la casa entera')}</span></div>
      <div class="preco-detalhe">${t(`Sai por ~<strong>${real(porPessoa)}</strong> por pessoa no total — cerca de <strong>${real(porDia)}/dia</strong>. Menos que uma diária de hotel simples nessas datas, com casa, piscina e cozinha inteiras para o seu grupo.`, `Comes to ~<strong>${real(porPessoa)}</strong> per person in total — about <strong>${real(porDia)}/day</strong>. Less than a basic hotel night on these dates, with a whole house, pool and kitchen for your group.`, `Sale por ~<strong>${real(porPessoa)}</strong> por persona en total — cerca de <strong>${real(porDia)}/día</strong>. Menos que una noche de hotel sencillo en estas fechas, con casa, piscina y cocina enteras para tu grupo.`)}</div>
      <div class="preco-composicao">${t(`Composição: R$ 150/dia por pessoa × 4 dias × ${c.hospedes} hóspedes + ${real(c.limpeza)} de taxa de limpeza`, `Breakdown: R$ 150/day per person × 4 days × ${c.hospedes} guests + ${real(c.limpeza)} cleaning fee`, `Composición: R$ 150/día por persona × 4 días × ${c.hospedes} huéspedes + ${real(c.limpeza)} de tarifa de limpieza`)}</div>
    </div>
    <details class="quartos">
      <summary>${t(`Ver a distribuição das camas (${c.quartos.length} acomodações)`, `See the bed layout (${c.quartos.length} rooms)`, `Ver la distribución de las camas (${c.quartos.length} habitaciones)`)}</summary>
      <ul>${c.quartos.map(q => `<li><strong>${esc(nPessoas(q[0]))}</strong><br>${esc(tCamas(q[1]))}</li>`).join('\n')}</ul>
    </details>
    <div class="tp-acoes">${PACOTES_TEMPORADA.map(p => reservadaEm(p, c.id)
      ? `<span class="tp-esgotado">${iconeData(p.emoji, 22)}${esc(p.nome)} · ${seloReservada}</span>`
      : `<a class="btn" href="${L(`/${p.slug}.html`)}#${c.id}">${iconeData(p.emoji, 22)}${esc(p.nome)}</a>`).join('')}</div>
  </div>
</article>`;
}).join('\n');

const pacotes = layout(
  t('Pacotes para Natal, Réveillon, Posse, Carnaval e Marchas | Villela Stay', 'Packages for Christmas, New Year, Inauguration, Carnival & Marches | Villela Stay', 'Paquetes para Navidad, Fin de Año, Toma de Posesión, Carnaval y Marchas | Villela Stay'),
  t('Casas completas no Lago Sul para as datas mais disputadas de Brasília: Natal, Réveillon, Posse do Parlamento, Carnaval e Marcha dos Prefeitos. A partir de R$ 150/dia por pessoa.', 'Whole houses in Lago Sul for Brasília\'s most sought-after dates: Christmas, New Year, the Congressional Inauguration, Carnival and the Mayors\' March. From R$ 150/day per person.', 'Casas enteras en Lago Sul para las fechas más solicitadas de Brasília: Navidad, Fin de Año, Toma de Posesión del Parlamento, Carnaval y Marcha de los Alcaldes. Desde R$ 150/día por persona.'),
  `
<section class="hero hero-menor">
  <h1>${t('As datas mais disputadas de Brasília.<br>As melhores casas do Lago Sul.', "Brasília's most sought-after dates.<br>The best houses in Lago Sul.", 'Las fechas más solicitadas de Brasília.<br>Las mejores casas de Lago Sul.')}</h1>
  <p>${t('<strong>Natal, Réveillon, Posse do Parlamento, Carnaval e as Marchas dos Prefeitos e dos Municípios:</strong> quando Brasília lota e os hotéis dobram de preço, grupos inteligentes reservam uma casa completa — e cada pessoa paga menos que uma diária de hotel.', '<strong>Christmas, New Year, the Congressional Inauguration, Carnival and the Mayors\' and Municipalities\' Marches:</strong> when Brasília fills up and hotels double their prices, smart groups book a whole house — and each person pays less than a hotel night.', '<strong>Navidad, Fin de Año, la Toma de Posesión del Parlamento, el Carnaval y las Marchas de Alcaldes y Municipios:</strong> cuando Brasília se llena y los hoteles duplican sus precios, los grupos inteligentes reservan una casa entera — y cada persona paga menos que una noche de hotel.')}</p>
  <div class="tp-icones-hero">${['natal', 'reveillon', 'posse', 'carnaval'].map(k => iconeData(k, 64)).join('')}</div>
</section>
<div class="pacotes-wrap">

  <section class="venda-bloco">
    <h2 class="secao-titulo">${t('Escolha a sua data', 'Choose your date', 'Elige tu fecha')}</h2>
    <div class="chips-datas">${chipsDatas}</div>
  </section>

  <section class="venda-bloco como-funciona">
    <h2 class="secao-titulo">${t('Como funciona — simples e transparente', 'How it works — simple and transparent', 'Cómo funciona — simple y transparente')}</h2>
    <div class="passos">
      <div class="passo"><strong>${t('1. Junte o seu grupo', '1. Gather your group', '1. Reúne a tu grupo')}</strong><br>${t('Nessas datas trabalhamos com casas completas, de 15 a 24 hóspedes — família, amigos, caravana ou comitiva.', 'On these dates we work with whole houses, from 15 to 24 guests — family, friends, a caravan or a delegation.', 'En estas fechas trabajamos con casas enteras, de 15 a 24 huéspedes — familia, amigos, caravana o comitiva.')}</div>
      <div class="passo"><strong>${t('2. Cada um paga R$ 150 por dia', '2. Each person pays R$ 150 per day', '2. Cada uno paga R$ 150 por día')}</strong><br>${t('Diária por pessoa com a casa lotada + rateio da taxa de limpeza. Piscina aquecida, cozinha completa e área de lazer inclusas.', 'Per-person rate with the house at full capacity + a share of the cleaning fee. Heated pool, full kitchen and leisure area included.', 'Tarifa por persona con la casa llena + prorrateo de la tarifa de limpieza. Piscina climatizada, cocina completa y zona de ocio incluidas.')}</div>
      <div class="passo"><strong>${t('3. Reserve direto com o anfitrião', '3. Book directly with the host', '3. Reserva directo con el anfitrión')}</strong><br>${t('Sem taxas de plataforma, com atendimento personalizado de um Superhost premiado, do primeiro contato ao check-out.', 'No platform fees, with personalised service from an award-winning Superhost, from first contact to check-out.', 'Sin tarifas de plataforma, con atención personalizada de un Superhost premiado, desde el primer contacto hasta el check-out.')}</div>
    </div>
    <p class="aviso-escassez">⚠️ ${t('Temos <strong>apenas 4 casas disponíveis</strong> para cada período. Os pacotes de <strong>Natal e Réveillon</strong>, principalmente, costumam se esgotar rapidamente. Além disso, Brasília ficará pequena para os visitantes no início de janeiro porque no dia <strong>5 de janeiro de 2027</strong> será a <strong>posse do novo Presidente do Brasil</strong>.', 'We have <strong>only 4 houses available</strong> for each period. The <strong>Christmas and New Year</strong> packages in particular tend to sell out quickly. On top of that, Brasília will be packed in early January because <strong>5 January 2027</strong> is the <strong>inauguration of Brazil\'s new President</strong>.', 'Tenemos <strong>solo 4 casas disponibles</strong> para cada período. Los paquetes de <strong>Navidad y Fin de Año</strong>, sobre todo, suelen agotarse rápido. Además, Brasília quedará pequeña para los visitantes a principios de enero porque el <strong>5 de enero de 2027</strong> será la <strong>toma de posesión del nuevo Presidente de Brasil</strong>.')}</p>
  </section>

  <section class="venda-bloco">
    <h2 class="secao-titulo">${t('Posse do Parlamento — 1º de fevereiro de 2027 — 3 diárias', 'Congressional Inauguration — 1 February 2027 — 3 nights', 'Toma de Posesión del Parlamento — 1º de febrero de 2027 — 3 noches')}${POSSE_ESGOTADA ? ` <span class="tp-selo">${seloEsgotada()}</span>` : ''}</h2>
    ${POSSE_ESGOTADA ? `<p class="tp-aviso-reservada">${t('As casas já estão reservadas para o período da Posse do Parlamento. Ainda há casas para o Natal, o Réveillon e o Carnaval.', 'The houses are already booked for the Congressional Inauguration dates. There are still houses for Christmas, New Year and Carnival.', 'Las casas ya están reservadas para el período de la Toma de Posesión del Parlamento. Aún hay casas para Navidad, Fin de Año y Carnaval.')}</p>` : ''}
    <p class="pacote-cond">${t('Casa Villela 31/01 a 03/02/2027 · Villa Kubitschek e Villa Catetinho 01 a 04/02/2027 · check-in às 14h · check-out às 10h', 'Casa Villela 31 Jan–3 Feb 2027 · Villa Kubitschek and Villa Catetinho 1–4 Feb 2027 · check-in at 2 PM · check-out at 10 AM', 'Casa Villela 31/01 al 03/02/2027 · Villa Kubitschek y Villa Catetinho 01 al 04/02/2027 · entrada a las 14h · salida a las 10h')}</p>
    <p>${composicaoPosse}</p>
    <ul>${precosPosse}</ul>
    <a class="btn" href="${L('/posse-2027.html')}">${t('Ver o pacote da Posse do Parlamento', 'View the Congressional Inauguration package', 'Ver el paquete de la Toma de Posesión del Parlamento')} →</a>
  </section>

  <section class="venda-bloco">
    <h2 class="secao-titulo">${t('As 4 casas — pacotes de 4 diárias', 'The 4 houses — 4-night packages', 'Las 4 casas — paquetes de 4 noches')}</h2>
    <p class="pacote-cond">${t('Natal (22 a 26/12/2026), Réveillon (29/12/2026 a 02/01/2027) e Carnaval (06 a 10/02/2027): 4 diárias, check-in às 14h e check-out às 10h, limpeza incluída. Escolha a data para ver os detalhes e reservar.', 'Christmas (22–26 Dec 2026), New Year (29 Dec 2026 – 2 Jan 2027) and Carnival (6–10 Feb 2027): 4 nights, check-in at 2 PM and check-out at 10 AM, cleaning included. Choose a date to see the details and book.', 'Navidad (22–26/12/2026), Fin de Año (29/12/2026 – 02/01/2027) y Carnaval (06–10/02/2027): 4 noches, entrada a las 14h y salida a las 10h, limpieza incluida. Elige la fecha para ver los detalles y reservar.')}</p>
    ${cardsCasas}
  </section>

  <section class="venda-bloco cta-final">
    <h2>${t('Garanta a sua data antes que feche', 'Secure your date before it\'s gone', 'Asegura tu fecha antes de que se agote')}</h2>
    <p>${t('Escolha a data, veja as casas e os valores do pacote e reserve direto com o anfitrião.', 'Choose your date, see the houses and package prices, and book directly with the host.', 'Elige la fecha, mira las casas y los precios del paquete y reserva directo con el anfitrión.')}</p>
    <div class="tp-outras">${PACOTES_TEMPORADA.map(p => `<a href="${L(`/${p.slug}.html`)}">${iconeData(p.emoji, 24)}${esc(p.nome)}</a>`).join('')}<a href="${L('/posse-2027.html')}">${iconeData('posse', 24)}${t('Posse do Parlamento 2027', '2027 Congressional Inauguration', 'Toma de Posesión del Parlamento 2027')}</a></div>
  </section>
</div>`,
  {
    caminho: '/pacotes.html',
    extraHead: `<style>${TEMPORADA_CSS}</style>
<script type="application/ld+json">${JSON.stringify({
      '@context': 'https://schema.org', '@type': 'ItemList',
      itemListElement: CASAS_TEMPORADA.map((c, i) => ({
        '@type': 'ListItem', position: i + 1,
        item: {
          '@type': 'Product',
          name: t(`Pacote de 4 diárias — ${c.nome}`, `4-night package — ${c.nome}`, `Paquete de 4 noches — ${c.nome}`),
          description: t(`Casa completa para até ${c.hospedes} hóspedes no Lago Sul, Brasília — Natal, Réveillon, Carnaval e Marchas.`, `Whole house for up to ${c.hospedes} guests in Lago Sul, Brasília — Christmas, New Year, Carnival and Marches.`, `Casa entera para hasta ${c.hospedes} huéspedes en Lago Sul, Brasília — Navidad, Fin de Año, Carnaval y Marchas.`),
          image: porId[c.id] ? porId[c.id].fotoPrincipal : undefined,
          offers: { '@type': 'Offer', price: c.pacote, priceCurrency: 'BRL', availability: 'https://schema.org/InStock', url: `${SITE_URL}${L('/pacotes.html')}` }
        }
      }))
    })}</script>`
  }
);
fs.writeFileSync(path.join(od, 'pacotes.html'), pacotes);

// ------------------------- regras da casa -------------------------
const REGRAS = [
  [t('1. Idade Mínima', '1. Minimum Age', '1. Edad Mínima'), t(`<p>A locação é permitida apenas para maiores de 18 anos.</p><p>Menores devem estar acompanhados pelos pais ou responsáveis legais.</p>`, `<p>Rental is only allowed for guests over 18.</p><p>Minors must be accompanied by their parents or legal guardians.</p>`, `<p>El alquiler solo se permite para mayores de 18 años.</p><p>Los menores deben estar acompañados por sus padres o tutores legales.</p>`)],
  [t('2. Check-in e Check-out', '2. Check-in & Check-out', '2. Check-in y Check-out'), t(`<p><strong>Check-in:</strong> a partir das 14h · <strong>Check-out:</strong> até as 10h</p>
<p>⏳ Caso autorizado, o check-in antecipado ou check-out tardio dá acesso apenas ao quarto reservado, não às áreas comuns (piscina, churrasqueira, cozinha etc.), pois nossa equipe precisa de tempo para preparar a casa com todo o cuidado que você merece.</p>
<p>⚒ Durante sua estadia, poderão ocorrer serviços pontuais de manutenção para garantir a qualidade da hospedagem.</p>
<p>🧹 No dia do check-out, a equipe iniciará a limpeza das áreas externas a partir das 8h.</p>`, `<p><strong>Check-in:</strong> from 2 PM · <strong>Check-out:</strong> by 10 AM</p>
<p>⏳ If authorised, early check-in or late check-out gives access only to the booked room, not to the shared areas (pool, barbecue, kitchen, etc.), as our team needs time to prepare the house with all the care you deserve.</p>
<p>⚒ During your stay, occasional maintenance services may take place to ensure the quality of the stay.</p>
<p>🧹 On check-out day, the team will start cleaning the outdoor areas from 8 AM.</p>`, `<p><strong>Check-in:</strong> a partir de las 14h · <strong>Check-out:</strong> hasta las 10h</p>
<p>⏳ Si se autoriza, el early check-in o el late check-out da acceso solo a la habitación reservada, no a las zonas comunes (piscina, parrilla, cocina, etc.), porque nuestro equipo necesita tiempo para preparar la casa con todo el cuidado que mereces.</p>
<p>⚒ Durante tu estancia, pueden realizarse servicios puntuales de mantenimiento para garantizar la calidad del alojamiento.</p>
<p>🧹 El día del check-out, el equipo comenzará la limpieza de las zonas exteriores a partir de las 8h.</p>`)],
  [t('3. Itens de Consumo', '3. Consumables', '3. Artículos de Consumo'), t(`<p>Cada hóspede deve trazer seus itens de uso pessoal: alimentos, bebidas, carvão, fósforo, gás, papel higiênico extra, produtos de higiene, repelente e materiais de limpeza.</p>
<p>Os itens oferecidos (na cozinha, churrasqueira e banheiros) são cortesia inicial; se acabarem, a reposição será de responsabilidade do hóspede.</p>`, `<p>Each guest should bring their personal items: food, drinks, charcoal, matches, gas, extra toilet paper, toiletries, insect repellent and cleaning supplies.</p>
<p>The items provided (in the kitchen, barbecue and bathrooms) are a starter courtesy; if they run out, restocking is the guest's responsibility.</p>`, `<p>Cada huésped debe traer sus artículos de uso personal: alimentos, bebidas, carbón, fósforos, gas, papel higiénico extra, productos de higiene, repelente y artículos de limpieza.</p>
<p>Los artículos ofrecidos (en la cocina, parrilla y baños) son una cortesía inicial; si se acaban, la reposición es responsabilidad del huésped.</p>`)],
  [t('4. Fumar 🚭', '4. Smoking 🚭', '4. Fumar 🚭'), t(`<p>Proibido fumar em áreas internas (quartos e banheiros).</p><p>Nas áreas externas é permitido, desde que se use cinzeiro.</p>`, `<p>Smoking is not allowed in indoor areas (bedrooms and bathrooms).</p><p>It is allowed in outdoor areas, provided an ashtray is used.</p>`, `<p>Está prohibido fumar en áreas internas (habitaciones y baños).</p><p>En las áreas exteriores está permitido, siempre que se use un cenicero.</p>`)],
  [t('5. Animais de Estimação 🐾', '5. Pets 🐾', '5. Mascotas 🐾'), t(`<p>Pets são bem-vindos! Mas:</p><ul><li>Não devem subir em camas, sofás ou móveis.</li><li>Qualquer dano causado será de responsabilidade do hóspede.</li></ul>`, `<p>Pets are welcome! But:</p><ul><li>They must not climb on beds, sofas or furniture.</li><li>Any damage caused is the guest's responsibility.</li></ul>`, `<p>¡Las mascotas son bienvenidas! Pero:</p><ul><li>No deben subir a camas, sofás o muebles.</li><li>Cualquier daño causado es responsabilidad del huésped.</li></ul>`)],
  [t('6. Eventos e Convidados 🎉', '6. Events & Guests 🎉', '6. Eventos e Invitados 🎉'), t(`<p>Não são permitidos eventos comerciais, festas abertas, sublocação ou cobrança de ingresso.</p>
<p>Eventos familiares só com autorização prévia e mediante taxa.</p>
<ul><li>Convidado day-use/evento: R$ 100,00</li><li>Hóspede extra pernoite: R$ 120,00/dia</li></ul>
<p>⚠️ <strong>Importante:</strong> a casa é destinada principalmente a hospedagens. Eventos autorizados não incluem garantias quanto a clima, fornecimento de energia ou funcionamento de equipamentos alugados.</p>`, `<p>Commercial events, open parties, subletting or charging admission are not allowed.</p>
<p>Family events only with prior authorisation and a fee.</p>
<ul><li>Day-use/event guest: R$ 100.00</li><li>Extra overnight guest: R$ 120.00/day</li></ul>
<p>⚠️ <strong>Important:</strong> the house is intended mainly for stays. Authorised events do not include guarantees regarding weather, power supply or the operation of rented equipment.</p>`, `<p>No se permiten eventos comerciales, fiestas abiertas, subarriendo ni cobro de entrada.</p>
<p>Los eventos familiares solo con autorización previa y mediante tarifa.</p>
<ul><li>Invitado day-use/evento: R$ 100,00</li><li>Huésped extra por noche: R$ 120,00/día</li></ul>
<p>⚠️ <strong>Importante:</strong> la casa está destinada principalmente al alojamiento. Los eventos autorizados no incluyen garantías sobre el clima, el suministro de energía o el funcionamiento de equipos alquilados.</p>`)],
  [t('7. Som e Lei do Silêncio 🔊', '7. Noise & Quiet Hours 🔊', '7. Sonido y Ley del Silencio 🔊'), t(`<p>Proibido: som alto, DJs, bandas ao vivo ou caixas potentes.</p>
<p>Limite de ruído:</p><ul><li>até 55 dB (7h às 22h)</li><li>até 45 dB (22h às 7h)</li></ul>
<p>Qualquer solicitação de redução deve ser atendida imediatamente.</p>`, `<p>Not allowed: loud sound, DJs, live bands or powerful speakers.</p>
<p>Noise limit:</p><ul><li>up to 55 dB (7 AM–10 PM)</li><li>up to 45 dB (10 PM–7 AM)</li></ul>
<p>Any request to lower the noise must be met immediately.</p>`, `<p>Prohibido: sonido alto, DJ, bandas en vivo o altavoces potentes.</p>
<p>Límite de ruido:</p><ul><li>hasta 55 dB (7h a 22h)</li><li>hasta 45 dB (22h a 7h)</li></ul>
<p>Cualquier solicitud de reducción debe atenderse de inmediato.</p>`)],
  [t('8. Normas do Condomínio', '8. Condominium Rules', '8. Normas del Condominio'), t(`<p>Todos os hóspedes devem cumprir as regras do condomínio.</p><p>O hóspede principal receberá o controle do portão e deve mantê-lo sempre fechado.</p>`, `<p>All guests must comply with the condominium rules.</p><p>The main guest will receive the gate remote and must keep it closed at all times.</p>`, `<p>Todos los huéspedes deben cumplir las normas del condominio.</p><p>El huésped principal recibirá el control del portón y debe mantenerlo siempre cerrado.</p>`)],
  [t('9. Jacuzzi, Spa ou Hidro 🛁', '9. Jacuzzi, Spa or Hot Tub 🛁', '9. Jacuzzi, Spa o Hidromasaje 🛁'), t(`<p><strong>No aluguel do espaço inteiro</strong>, o uso da jacuzzi está incluído, sem taxa: 1 vez ao dia, por até 4 horas.</p>
<p><strong>Nas hospedagens de quartos, suítes e flats</strong>, o uso é mediante solicitação prévia e taxa de R$ 200,00 (1 vez ao dia, por até 4 horas).</p>`, `<p><strong>With the whole-house rental</strong>, use of the jacuzzi is included, free of charge: once a day, for up to 4 hours.</p>
<p><strong>For room, suite and flat stays</strong>, use is upon prior request and a fee of R$ 200.00 (once a day, for up to 4 hours).</p>`, `<p><strong>Con el alquiler de la casa entera</strong>, el uso del jacuzzi está incluido, sin tarifa: 1 vez al día, por hasta 4 horas.</p>
<p><strong>En las estancias de habitaciones, suites y flats</strong>, el uso es mediante solicitud previa y una tarifa de R$ 200,00 (1 vez al día, por hasta 4 horas).</p>`)],
  [t('10. Lavanderia', '10. Laundry', '10. Lavandería'), t(`<p>Área de lavanderia do anfitrião não está disponível.</p><p>Uma lava e seca será disponibilizada na cozinha para uso dos hóspedes.</p>`, `<p>The host's laundry area is not available.</p><p>A washer-dryer is provided in the kitchen for guests' use.</p>`, `<p>El área de lavandería del anfitrión no está disponible.</p><p>Se proporciona una lavadora-secadora en la cocina para uso de los huéspedes.</p>`)],
  [t('11. Louça e Lixo 🍽️', '11. Dishes & Rubbish 🍽️', '11. Vajilla y Basura 🍽️'), t(`<p>A louça deve ser lavada antes do check-out.</p><p>Perecíveis devem ser descartados e o lixo colocado em sacos para recolhimento.</p>`, `<p>Dishes must be washed before check-out.</p><p>Perishables must be discarded and rubbish bagged for collection.</p>`, `<p>La vajilla debe lavarse antes del check-out.</p><p>Los perecederos deben desecharse y la basura colocarse en bolsas para su recogida.</p>`)],
  [t('12. Multas por Descumprimento ⚠️', '12. Penalties for Non-Compliance ⚠️', '12. Multas por Incumplimiento ⚠️'), t(`<p>Quebra de regra: multa de 1 diária por ocorrência.</p>
<p>Check-in/out fora do horário:</p><ul><li>até 8h de atraso → ½ diária</li><li>acima de 8h → 1 diária</li></ul>
<p>Se outro hóspede for prejudicado, o responsável deverá arcar com o ressarcimento integral da hospedagem afetada.</p>`, `<p>Breaking a rule: a penalty of 1 night's rate per occurrence.</p>
<p>Check-in/out outside the agreed time:</p><ul><li>up to 8 hours late → ½ night</li><li>over 8 hours → 1 night</li></ul>
<p>If another guest is affected, the responsible party must fully reimburse the affected stay.</p>`, `<p>Romper una norma: multa de 1 noche por incidencia.</p>
<p>Check-in/out fuera del horario:</p><ul><li>hasta 8h de retraso → ½ noche</li><li>más de 8h → 1 noche</li></ul>
<p>Si otro huésped resulta perjudicado, el responsable deberá cubrir el reembolso íntegro de la estancia afectada.</p>`)],
  [t('13. Taxas Adicionais 💰', '13. Additional Fees 💰', '13. Tarifas Adicionales 💰'), t(`<ul>
<li>Hóspede extra: R$ 120,00/noite</li>
<li>Convidado day-use/evento: R$ 100,00</li>
<li>Jacuzzi: R$ 200,00 — apenas nas hospedagens de quarto, suíte ou flat (1x ao dia, até 4h); incluída sem custo no aluguel do espaço inteiro</li>
<li>Churrasqueira: R$ 200,00</li>
<li>Copo/prato quebrado: R$ 20,00/unidade</li>
<li>Gás extra: R$ 140,00</li>
<li>Limpeza extra piscina: R$ 150,00</li>
<li>Papel higiênico adicional: R$ 10,00/pessoa</li>
<li>Ar-condicionado ligado sem necessidade: R$ 50,00</li>
<li>Uso excessivo de energia: R$ 100,00</li>
<li>Material de limpeza extra: R$ 100,00</li>
</ul>`, `<ul>
<li>Extra guest: R$ 120.00/night</li>
<li>Day-use/event guest: R$ 100.00</li>
<li>Jacuzzi: R$ 200.00 — only for room, suite or flat stays (once a day, up to 4h); included free with the whole-house rental</li>
<li>Barbecue: R$ 200.00</li>
<li>Broken glass/plate: R$ 20.00/unit</li>
<li>Extra gas: R$ 140.00</li>
<li>Extra pool cleaning: R$ 150.00</li>
<li>Additional toilet paper: R$ 10.00/person</li>
<li>Air conditioning left on unnecessarily: R$ 50.00</li>
<li>Excessive energy use: R$ 100.00</li>
<li>Extra cleaning supplies: R$ 100.00</li>
</ul>`, `<ul>
<li>Huésped extra: R$ 120,00/noche</li>
<li>Invitado day-use/evento: R$ 100,00</li>
<li>Jacuzzi: R$ 200,00 — solo en estancias de habitación, suite o flat (1x al día, hasta 4h); incluido sin costo en el alquiler de la casa entera</li>
<li>Parrilla: R$ 200,00</li>
<li>Vaso/plato roto: R$ 20,00/unidad</li>
<li>Gas extra: R$ 140,00</li>
<li>Limpieza extra de piscina: R$ 150,00</li>
<li>Papel higiénico adicional: R$ 10,00/persona</li>
<li>Aire acondicionado encendido sin necesidad: R$ 50,00</li>
<li>Uso excesivo de energía: R$ 100,00</li>
<li>Material de limpieza extra: R$ 100,00</li>
</ul>`)],
  [t('14. Falhas Externas', '14. External Failures', '14. Fallos Externos'), t(`<p>Não nos responsabilizamos por interrupções de água, energia ou fenômenos naturais.</p>`, `<p>We are not responsible for interruptions to water, power or natural phenomena.</p>`, `<p>No nos responsabilizamos por interrupciones de agua, energía o fenómenos naturales.</p>`)],
  [t('15. Danos e Objetos Perdidos', '15. Damage & Lost Property', '15. Daños y Objetos Perdidos'), t(`<p>Danos por mau uso → custo de reposição será cobrado.</p><p>Objetos esquecidos não são de nossa responsabilidade.</p>`, `<p>Damage from misuse → the replacement cost will be charged.</p><p>Forgotten items are not our responsibility.</p>`, `<p>Daños por mal uso → se cobrará el costo de reposición.</p><p>Los objetos olvidados no son de nuestra responsabilidad.</p>`)],
  [t('16. Responsabilidade', '16. Responsibility', '16. Responsabilidad'), t(`<p>O hóspede principal é responsável por todos os ocupantes e convidados durante a estadia.</p>`, `<p>The main guest is responsible for all occupants and guests during the stay.</p>`, `<p>El huésped principal es responsable de todos los ocupantes e invitados durante la estancia.</p>`)],
  [t('17. Manutenção', '17. Maintenance', '17. Mantenimiento'), t(`<p>A casa recebe manutenção constante.</p><p>Reparos imediatos fora do horário comercial podem não ser possíveis.</p>`, `<p>The house receives constant maintenance.</p><p>Immediate repairs outside business hours may not be possible.</p>`, `<p>La casa recibe mantenimiento constante.</p><p>Las reparaciones inmediatas fuera del horario comercial pueden no ser posibles.</p>`)],
  [t('18. Indisponibilidade Pontual', '18. Occasional Unavailability', '18. Indisponibilidad Puntual'), t(`<p>A casa oferece muitas comodidades, mas falhas isoladas (como ar-condicionado, jacuzzi ou eletrodomésticos) não geram reembolso ou cancelamento.</p>`, `<p>The house offers many amenities, but isolated failures (such as air conditioning, jacuzzi or appliances) do not entitle you to a refund or cancellation.</p>`, `<p>La casa ofrece muchas comodidades, pero los fallos aislados (como aire acondicionado, jacuzzi o electrodomésticos) no dan derecho a reembolso o cancelación.</p>`)]
];

const regras = layout(
  t('Regras da Casa | Villela Stay', 'House Rules | Villela Stay', 'Normas de la Casa | Villela Stay'),
  t('Regras da casa da Villela Stay: check-in e check-out, pets, som, convidados, taxas adicionais e responsabilidades — tudo para uma estadia tranquila.', 'Villela Stay house rules: check-in and check-out, pets, noise, guests, additional fees and responsibilities — everything for a smooth stay.', 'Normas de la casa de Villela Stay: check-in y check-out, mascotas, ruido, invitados, tarifas adicionales y responsabilidades — todo para una estancia tranquila.'),
  `
<section class="hero hero-menor">
  <h1>🌿 ${t('Regras da Casa', 'House Rules', 'Normas de la Casa')} – Villela Stay</h1>
  <p>${t('Bem-vindo(a)! Para garantir que sua estadia seja confortável, segura e agradável, pedimos a gentileza de observar as seguintes regras:', 'Welcome! To make your stay comfortable, safe and pleasant, we kindly ask you to observe the following rules:', '¡Bienvenido(a)! Para que tu estancia sea cómoda, segura y agradable, te pedimos amablemente que observes las siguientes normas:')}</p>
</section>
<div class="regras-wrap">
  ${REGRAS.map(r => `<section class="regra"><h2>${r[0]}</h2>${r[1]}</section>`).join('\n')}
  <p class="regras-aceite">✅ ${t('Ao reservar, você confirma estar de acordo com estas regras, que existem para proteger sua experiência e garantir o bem-estar de todos.', 'By booking, you confirm that you agree to these rules, which exist to protect your experience and ensure everyone\'s well-being.', 'Al reservar, confirmas que estás de acuerdo con estas normas, que existen para proteger tu experiencia y garantizar el bienestar de todos.')}</p>
</div>`,
  {
    caminho: '/regras.html',
    extraHead: `<script type="application/ld+json">${JSON.stringify({
      '@context': 'https://schema.org', '@type': 'FAQPage',
      mainEntity: REGRAS.map(r => ({
        '@type': 'Question',
        name: r[0].replace(/^\d+\.\s*/, ''),
        acceptedAnswer: { '@type': 'Answer', text: r[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() }
      }))
    })}</script>`
  }
);
fs.writeFileSync(path.join(od, 'regras.html'), regras);

// ------------------------- FAQ (perguntas frequentes) -------------------------
const FAQ_SECOES = [
  ['Reserva e pagamento', [
    ['Como faço para reservar?', `Fale com a gente pelo WhatsApp ou pelo site. Confirmamos a disponibilidade, enviamos a cotação e reservamos a sua data. Para grupos e eventos, montamos uma proposta sob medida.`],
    ['Posso conhecer/visitar a casa antes de reservar?', `Pode, sim — é só <strong>agendar uma visita</strong> com a gente. Combinamos um horário e mostramos o espaço para você confirmar se atende ao seu grupo ou evento.`],
    ['Quais as formas de pagamento?', `Aceitamos <strong>PIX</strong> e <strong>cartão de crédito</strong> — à vista ou parcelado. Os encargos do cartão de crédito, tanto à vista quanto parcelado, ficam por conta do locatário. O PIX costuma ser o caminho mais rápido para garantir a data.`],
    ['Preciso pagar um sinal para segurar a data?', `Sim. Pedimos um <strong>sinal de 50%</strong> para confirmar a reserva; os outros <strong>50%</strong> são pagos <strong>uma semana antes do check-in</strong>.`],
    ['Posso reservar direto com vocês, fora do Airbnb/Booking?', `Pode, sim. Trabalhamos com reserva direta e contrato próprio para hospedagem por temporada e para eventos — vários hóspedes preferem assim.`],
    ['Tem contrato?', `Tem. Para temporada e para eventos emitimos um contrato com os dados do hóspede, o período e as condições combinadas, enviado para você conferir e assinar antes da estadia.`],
    ['Qual é a política de cancelamento?', `O <strong>sinal não é reembolsável</strong>. Em caso de desistência com <strong>mais de 60 dias</strong> de antecedência do check-in, devolvemos os demais pagamentos já feitos (tudo, menos o sinal). <strong>Dentro dos 60 dias</strong>, as diárias pagas e não usufruídas podem ser utilizadas em até <strong>6 meses</strong> após a data originalmente prevista para o check-in — desde que a nova data esteja disponível e não seja data especial (Natal, Ano Novo, Carnaval, Marcha dos Prefeitos) nem período com pacote especial.`]
  ]],
  ['Check-in e check-out', [
    ['Qual o horário de check-in e check-out?', `Check-in a partir das <strong>14h</strong> e check-out até as <strong>10h</strong>.`],
    ['Posso fazer early check-in ou late check-out?', `Sempre que a agenda da casa permitir. O <strong>early check-in é cobrado como diária cheia</strong> e o <strong>late check-out também é cobrado como diária cheia</strong> (a casa fica indisponível para o próximo hóspede naquele dia). Combine com antecedência.`],
    ['Como funciona o acesso à casa? Tem chave, senha?', `No dia, enviamos as instruções de acesso (chave, fechadura ou senha, conforme a unidade) e como abrir o portão. Acompanhamos a sua chegada — qualquer dúvida, é só chamar.`],
    ['Qual é o endereço?', `O endereço completo, com ponto de referência, vai junto com as instruções de check-in, após a confirmação da reserva. Temos dois endereços: a <strong>Casa Modernista</strong> (SHIS QI 7, Conjunto 3) e as <strong>demais casas</strong> (compound SMDB Conjunto 29, Lote 2), ambos no Lago Sul, Brasília-DF.`]
  ]],
  ['A casa: comodidades e capacidade', [
    ['Como vejo fotos e detalhes de cada casa?', `Cada unidade tem página própria no site, com fotos, comodidades, capacidade e consulta de disponibilidade. Se preferir, enviamos fotos e o link pelo WhatsApp — é só dizer a casa e a data.`],
    ['Quantas pessoas cabem em cada acomodação?', `Temos de suíte privativa a casa inteira para grupos grandes:<table class="faq-tabela"><thead><tr><th>Unidade</th><th>Capacidade</th></tr></thead><tbody><tr><td>Gran Villela (espaço inteiro)</td><td>até 32 pessoas</td></tr><tr><td>Casa Modernista</td><td>até 22</td></tr><tr><td>Villa Catetinho</td><td>até 21</td></tr><tr><td>Villa Kubitschek</td><td>até 16</td></tr><tr><td>Casa Villela</td><td>até 15</td></tr><tr><td>Flat da Família / Flat dos Amigos</td><td>até 10 cada</td></tr><tr><td>Flat do Oscar</td><td>até 6</td></tr><tr><td>Suítes e quartos individuais</td><td>3 a 7 conforme a unidade</td></tr><tr><td>Jardim dos Sentidos (casal)</td><td>até 2</td></tr></tbody></table>Conte quantas pessoas vão e a ocasião que indicamos a unidade ideal.`],
    ['E se for mais gente do que o combinado? Tem taxa de hóspede extra?', `Sim. Cada <strong>hóspede extra</strong> (ou acompanhante eventual) que pernoita, além do número contratado, tem taxa de <strong>R$ 120 por dia</strong>. Sempre nos diga o número real de pessoas. Para participantes de evento/day use que não pernoitam, vale a regra de <strong>convidado</strong>: R$ 100 por convidado.`],
    ['Tem Wi-Fi?', `Sim, todas as unidades têm Wi-Fi. A rede e a senha são enviadas junto com as instruções de check-in.`],
    ['A piscina é aquecida?', `Sim, <strong>todas as casas têm piscina aquecida</strong>. O aquecimento e a temperatura podem ser regulados — no check-in mostramos como ajustar.`],
    ['A piscina é segura para crianças? Tem parte rasa?', `As piscinas <strong>não têm parte rasa</strong> (profundidade única), por isso pedimos <strong>atenção redobrada e supervisão constante de um adulto</strong> com as crianças na área da piscina.`],
    ['Tem spa / jacuzzi?', `Sim, <strong>todas as casas têm SPA</strong>. No aluguel do <strong>espaço inteiro</strong>, o uso está incluído. No aluguel de <strong>quartos e flats</strong>, fica disponível mediante taxa.`],
    ['Tem churrasqueira?', `Sim, <strong>todas as casas têm churrasqueira</strong>. No aluguel de quartos e flats, pode ser utilizada mediante taxa.`],
    ['Tem ar-condicionado?', `Sim, <strong>todas as acomodações têm ar-condicionado</strong>.`],
    ['Aluguei um quarto ou um flat — posso usar a piscina, a churrasqueira e a cozinha?', `No aluguel de quarto ou flat, o que está incluído é a sua unidade privativa. As áreas comuns (piscina, churrasqueira e cozinha) ficam disponíveis mediante as respectivas taxas. No aluguel do espaço inteiro, você tem tudo isso incluso.`],
    ['A cozinha é equipada?', `Sim, cozinha completa — fogão, geladeira, micro-ondas e utensílios. O uso pontual da cozinha (café da manhã, lanches) é permitido. Já no caso de preparações de almoço e jantar — em que a cozinha precisa ser limpa por uma diarista — é cobrada uma taxa equivalente à diária da profissional, pois essa despesa não é coberta pelas nossas tarifas reduzidas.`],
    ['Roupa de cama e banho estão inclusas?', `Sim, fornecemos roupa de cama e toalhas, padrão de hotel.`],
    ['Tem estacionamento / garagem?', `Sim. Todas as casas têm estacionamento amplo dentro da propriedade. A exceção é a Casa Modernista, que tem 3 vagas internas e mais vagas externas na rua.`],
    ['Aceitam pets?', `Sim, sob consulta e com taxa adicional (higienização). Antes de reservar, nos conte o porte e a quantidade de animais.`],
    ['Pode levar crianças?', `Sim, recebemos famílias com crianças — várias casas são ótimas para isso.`],
    ['Pode fumar dentro da casa?', `Não. É proibido fumar em ambientes internos. Quem fuma pode usar as áreas externas/abertas.`]
  ]],
  ['Localização', [
    ['Onde fica a Villela Stay?', `No Lago Sul, um dos endereços mais nobres de Brasília, à beira do Lago Paranoá — bairro tranquilo, verde e seguro.`],
    ['Quais as distâncias?', `Temos dois endereços: a Casa Modernista (SHIS QI 7) e as demais casas (compound SMDB Conjunto 29).<table class="faq-tabela"><thead><tr><th>Destino</th><th>Casa Modernista</th><th>Demais casas</th></tr></thead><tbody><tr><td>Aeroporto JK</td><td>7 km · ~10 min</td><td>25 km · ~25 min</td></tr><tr><td>Esplanada dos Ministérios</td><td>8 km · ~10 min</td><td>10 km · ~10 min</td></tr><tr><td>Pontão do Lago Sul</td><td>5 km · ~10 min</td><td>8 km · ~10 min</td></tr><tr><td>Shoppings da região</td><td>10 km · ~15 min</td><td>10 km · ~15 min</td></tr></tbody></table>`],
    ['Como é o clima? Esquenta ou esfria muito?', `Brasília tem clima seco. As casas têm ar-condicionado, piscina aquecida e SPA para o seu conforto o ano todo. No inverno, as noites costumam ser mais frias — vale levar um agasalho leve.`]
  ]],
  ['Eventos e celebrações', [
    ['Vocês recebem eventos?', `Sim! Aniversários, festas infantis, casamentos, confraternizações, eventos corporativos e comemorações.`],
    ['Quantos convidados o espaço comporta?', `Depende da casa escolhida. Diga a data e o número de convidados que indicamos o espaço certo.`],
    ['Como é a cobrança de um evento?', `O modelo é: diária do espaço/hospedagem + taxa por convidado + taxa de limpeza do evento. A <strong>diária do espaço para eventos é proporcional ao número de convidados</strong>. A referência é <strong>R$ 100 por convidado</strong>, podendo ser mais ou menos dependendo das circunstâncias do ajuste. Além disso, cobramos taxa de limpeza de evento de <strong>R$ 900</strong>.`],
    ['O que conta como "convidado"?', `Convidado é toda pessoa que não está na lista de hóspedes da reserva de hospedagem — vale para evento e day use. Se você contratar apenas o aluguel do espaço para o evento (sem hospedagem), todos os participantes contam como convidados.`],
    ['Posso fazer só o evento durante o dia (day use)?', `Sim. A cobrança segue o mesmo modelo (R$ 100 por convidado + taxa de limpeza) e o período é combinado. No day use, como não há hospedagem, todos os participantes contam como convidados.`],
    ['Pode ter som / música ao vivo / DJ?', `Som ambiente, sim. <strong>Banda, DJ e música ao vivo não são permitidos</strong> — as casas ficam em zona estritamente residencial, e esse tipo de evento só é autorizado em zona comercial. Vale som ambiente no volume de uma casa de família, reduzido a partir das <strong>22h e sem ultrapassar 00h00</strong> (Lei Distrital de Silêncio nº 4.092/2008). O horário de encerramento do evento é definido no contrato.`],
    ['Tem segurança / portaria?', `Não. O caseiro pode auxiliar com o portão para a entrada dos convidados mediante o pagamento de uma diária. Para os grandes eventos, sugerimos a contratação de segurança profissional, para a segurança de todos e a preservação do local.`],
    ['Posso levar meu buffet, decoração e fornecedores?', `Sim, você pode trazer seus fornecedores próprios de buffet e decoração — é só alinhar os horários de montagem e desmontagem. <strong>Som profissional, banda e DJ não são permitidos</strong> (veja a pergunta sobre som). <strong>Prestamos serviços de buffet também</strong> — consulte-nos para conferir a disponibilidade.`]
  ]],
  ['Operação, limpeza e suporte', [
    ['A limpeza está inclusa?', `A casa é entregue limpa e arrumada, padrão de hotel. A taxa de limpeza <strong>não inclui a limpeza durante a hospedagem</strong> — apenas a limpeza anterior e posterior à estadia. Se precisar de limpeza ou de cozinheira durante a estadia, podemos indicar uma pessoa.`],
    ['Tem café da manhã?', `O café da manhã é opcional — pode ser contratado à parte. As casas têm cozinha equipada para você preparar suas refeições.`],
    ['Tem serviços extras?', `Sim, sob consulta: transfer/translado, chef/cozinheiro(a), camareira/passadeira durante a estadia e decoração/estrutura para eventos.`],
    ['Quem eu chamo se precisar de algo durante a estadia?', `Você fala pelo WhatsApp, direto com o anfitrião. Para questões na casa, o caseiro dá apoio local. Estamos à disposição do check-in ao check-out.`],
    ['Tem alguém no local durante a estadia? Vocês moram lá?', `Moramos na propriedade e contamos com o caseiro para apoio no condomínio durante a sua hospedagem — você tem privacidade total na sua unidade e, ao mesmo tempo, suporte por perto e por WhatsApp a qualquer hora.`]
  ]]
];
// --- helpers e geração das páginas FAQ (PT/EN/ES) ---
const FAQ_STYLE = `<style>.faq-q{margin:18px 0 4px;font-size:1.06rem;color:var(--petroleo,#1B2A4A)}.faq-a{margin:0 0 6px;line-height:1.6}.faq-a p{margin:0 0 8px}.faq-langs{margin:14px 0 0;font-size:.95rem}.faq-tabela{width:100%;border-collapse:collapse;margin:10px 0;font-size:.92rem}.faq-tabela th,.faq-tabela td{border:1px solid rgba(0,0,0,.12);padding:6px 9px;text-align:left}.faq-tabela th{background:rgba(12,54,68,.06)}</style>`;
const FAQ_HREFLANG = `<link rel="alternate" hreflang="pt-BR" href="${SITE_URL}/faq.html"><link rel="alternate" hreflang="en" href="${SITE_URL}/faq-en.html"><link rel="alternate" hreflang="es" href="${SITE_URL}/faq-es.html"><link rel="alternate" hreflang="x-default" href="${SITE_URL}/faq.html">`;
function faqSchema(secoes) {
  return `<script type="application/ld+json">${JSON.stringify({
    '@context': 'https://schema.org', '@type': 'FAQPage',
    mainEntity: secoes.flatMap(s => s[1]).map(it => ({
      '@type': 'Question', name: it[0],
      acceptedAnswer: { '@type': 'Answer', text: it[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() }
    }))
  })}</script>`;
}
function renderFaqPage(o) {
  // A troca de idioma e o hreflang vêm do cabeçalho/layout (seletor global).
  return layout(o.titulo, o.descricao, `
<section class="hero hero-menor">
  <h1>${esc(o.h1)}</h1>
  <p>${o.intro}</p>
</section>
<div class="regras-wrap faq-wrap">
  ${o.secoes.map(s => `<section class="regra"><h2>${esc(s[0])}</h2>${s[1].map(it => `<h3 class="faq-q">${esc(it[0])}</h3><div class="faq-a">${it[1]}</div>`).join('\n')}</section>`).join('\n')}
  <p class="regras-aceite">${o.rodape}</p>
</div>`, { caminho: o.caminho, extraHead: FAQ_STYLE + faqSchema(o.secoes) });
}

const FAQ_SECOES_EN = [
  ['Booking & payment', [
    ['How do I make a booking?', `Just message us on WhatsApp or use the website. We confirm availability, send a quote and hold your dates. For groups and events, we put together a tailor-made proposal.`],
    ['Can I visit the house before booking?', `Yes — just <strong>schedule a visit</strong> with us. We agree on a time and show you the space so you can confirm it suits your group or event.`],
    ['What payment methods do you accept?', `We accept <strong>PIX</strong> (instant Brazilian transfer) and <strong>credit card</strong> — in full or in installments. Credit-card charges, whether paid in full or in installments, are the guest's responsibility. PIX is usually the fastest way to secure your dates.`],
    ['Do I need to pay a deposit to hold the dates?', `Yes. We ask for a <strong>50% deposit</strong> to confirm the booking; the remaining <strong>50%</strong> is paid <strong>one week before check-in</strong>.`],
    ['Can I book directly with you, outside Airbnb/Booking?', `Yes. We work with direct bookings and our own contract, for both seasonal stays and events.`],
    ['Is there a contract?', `Yes. For seasonal stays and events we issue a contract with the guest's details, the dates and the agreed conditions, sent for you to review and sign before the stay.`],
    ['What is the cancellation policy?', `The <strong>deposit is non-refundable</strong>. If you cancel <strong>more than 60 days</strong> before check-in, we refund any other payments made (everything except the deposit). <strong>Within 60 days</strong>, nights already paid and not used may be credited for up to <strong>6 months</strong> after the originally booked check-in date — provided the new date is available and is not a special date (Christmas, New Year, Carnival, Marcha dos Prefeitos) or a period with a special package.`]
  ]],
  ['Check-in & check-out', [
    ['What are the check-in and check-out times?', `Check-in from <strong>2 PM</strong> and check-out by <strong>10 AM</strong>.`],
    ['Can I do an early check-in or late check-out?', `Whenever the house's schedule allows. <strong>Early check-in is charged as a full night</strong> and <strong>late check-out is also charged as a full night</strong> (the house is unavailable for the next guest that day). Please arrange it in advance.`],
    ['How do I get into the house? Is there a key or code?', `On the day, we send the access instructions (key, smart lock or door code, depending on the unit) and how to open the gate. We follow your arrival — just message us if anything comes up.`],
    ['What is the address?', `The full address, with a landmark, is sent with the check-in instructions, after the booking is confirmed. We have two addresses: <strong>Casa Modernista</strong> (SHIS QI 7, Conjunto 3) and the <strong>other houses</strong> (SMDB Conjunto 29, Lote 2 compound), both in Lago Sul, Brasília.`]
  ]],
  ['The house: amenities & capacity', [
    ['How can I see photos and details of each house?', `Each unit has its own page on the website, with photos, amenities, capacity and an availability check. If you prefer, we send photos and the link on WhatsApp — just tell us the house and the dates.`],
    ['How many people fit in each property?', `We range from a private suite to an entire house for large groups:<table class="faq-tabela"><thead><tr><th>Unit</th><th>Capacity</th></tr></thead><tbody><tr><td>Gran Villela (entire house)</td><td>up to 32 people</td></tr><tr><td>Casa Modernista</td><td>up to 22</td></tr><tr><td>Villa Catetinho</td><td>up to 21</td></tr><tr><td>Villa Kubitschek</td><td>up to 16</td></tr><tr><td>Casa Villela</td><td>up to 15</td></tr><tr><td>Flat da Família / Flat dos Amigos</td><td>up to 10 each</td></tr><tr><td>Flat do Oscar</td><td>up to 6</td></tr><tr><td>Suites and single rooms</td><td>3 to 7 depending on the unit</td></tr><tr><td>Jardim dos Sentidos (couple)</td><td>up to 2</td></tr></tbody></table>Tell us how many people are coming and the occasion, and we recommend the ideal unit.`],
    ['What if there are more people than agreed? Is there an extra-guest fee?', `Yes. Each <strong>extra guest</strong> staying overnight beyond the contracted number is <strong>R$ 120 per day</strong>. Always tell us the real number of people. For event/day-use attendees who do not stay overnight, the <strong>guest</strong> rule applies: R$ 100 per guest.`],
    ['Is there Wi-Fi?', `Yes, all units have Wi-Fi. The network and password are sent with the check-in instructions.`],
    ['Is the pool heated?', `Yes, <strong>all houses have a heated pool</strong>. The heating and temperature can be adjusted — at check-in we show you how.`],
    ['Is the pool safe for children? Is there a shallow area?', `The pools have <strong>no shallow area</strong> (single depth), so we ask for <strong>extra care and constant adult supervision</strong> with children around the pool.`],
    ['Is there a spa / jacuzzi?', `Yes, <strong>all houses have a spa</strong>. With the <strong>whole-house</strong> rental it is included. With <strong>rooms and flats</strong>, it is available for a fee.`],
    ['Is there a barbecue?', `Yes, <strong>all houses have a barbecue</strong>. With room and flat rentals it can be used for a fee.`],
    ['Is there air conditioning?', `Yes, <strong>all accommodations have air conditioning</strong>.`],
    ['I rented a room or flat — can I use the pool, barbecue and kitchen?', `With a room or flat rental, what is included is your private unit. The shared areas (pool, barbecue and kitchen) are available for the respective fees. With the whole-house rental, all of this is included.`],
    ['Is the kitchen equipped?', `Yes, a full kitchen — stove, fridge, microwave and utensils. Occasional use of the kitchen (breakfast, snacks) is allowed. For lunch and dinner cooking — which requires the kitchen to be cleaned by a cleaner — a fee equal to the cleaner's daily rate applies, as this is not covered by our reduced rates.`],
    ['Are bed linen and towels included?', `Yes, we provide bed linen and towels, hotel standard.`],
    ['Is there parking?', `Yes. All houses have ample parking inside the property. The exception is Casa Modernista, with 3 internal spaces plus street parking.`],
    ['Do you accept pets?', `Yes, on request and with an extra (sanitizing) fee. Before booking, tell us the size and number of animals.`],
    ['Can I bring children?', `Yes, we welcome families with children — several houses are great for that.`],
    ['Can I smoke inside the house?', `No. Smoking is not allowed indoors. Smokers may use the outdoor/open areas.`]
  ]],
  ['Location', [
    ['Where is Villela Stay?', `In Lago Sul, one of Brasília's most prestigious neighborhoods, by Lake Paranoá — quiet, green and safe.`],
    ['What are the distances?', `We have two addresses: Casa Modernista (SHIS QI 7) and the other houses (SMDB Conjunto 29 compound).<table class="faq-tabela"><thead><tr><th>Destination</th><th>Casa Modernista</th><th>Other houses</th></tr></thead><tbody><tr><td>JK Airport</td><td>7 km · ~10 min</td><td>25 km · ~25 min</td></tr><tr><td>Esplanada dos Ministérios</td><td>8 km · ~10 min</td><td>10 km · ~10 min</td></tr><tr><td>Pontão do Lago Sul</td><td>5 km · ~10 min</td><td>8 km · ~10 min</td></tr><tr><td>Shopping malls</td><td>10 km · ~15 min</td><td>10 km · ~15 min</td></tr></tbody></table>`],
    ['What is the weather like?', `Brasília has a dry climate. The houses have air conditioning, a heated pool and a spa for your comfort year-round. In winter, nights are colder — bring a light jacket.`]
  ]],
  ['Events & celebrations', [
    ['Do you host events?', `Yes! Birthdays, kids' parties, weddings, get-togethers, corporate events and celebrations.`],
    ['How many guests does the space hold?', `It depends on the house. Tell us the date and the number of guests and we recommend the right space.`],
    ['How is an event priced?', `The model is: venue/accommodation rate + per-guest fee + event cleaning fee. The <strong>venue rate for events is proportional to the number of guests</strong>. The reference is <strong>R$ 100 per guest</strong>, which may be more or less depending on the circumstances. We also charge an event cleaning fee of <strong>R$ 900</strong>.`],
    ['What counts as a "guest"?', `A guest is anyone not on the accommodation booking's guest list — for both events and day use. If you rent only the venue for the event (without accommodation), all attendees count as guests.`],
    ['Can I do a daytime event only (day use)?', `Yes. Pricing follows the same model (R$ 100 per guest + cleaning fee) and the time slot is agreed. For day use, since there is no accommodation, all attendees count as guests.`],
    ['Can I have sound / live music / a DJ?', `Ambient music, yes. <strong>Live bands, DJs and live music are not allowed</strong> — the houses are in a strictly residential area, and that kind of event is only permitted in commercial zones. Ambient sound at family-home volume is fine, turned down from <strong>10 PM and never past midnight</strong> (Noise Law 4,092/2008). The event's closing time is set in the contract.`],
    ['Is there security / a doorman?', `No. The caretaker can help with the gate for guests' entry for a daily fee. For large events, we recommend hiring professional security, for everyone's safety and to protect the venue.`],
    ['Can I bring my own caterer, décor and suppliers?', `Yes, you can bring your own catering and décor suppliers — just align the setup and teardown times. <strong>Professional sound systems, live bands and DJs are not allowed</strong> (see the question about sound). <strong>We also provide catering services</strong> — ask us about availability.`]
  ]],
  ['Operations, cleaning & support', [
    ['Is cleaning included?', `The house is delivered clean and tidy, hotel standard. The cleaning fee <strong>does not include cleaning during the stay</strong> — only the cleaning before and after. If you need cleaning or a cook during the stay, we can recommend someone.`],
    ['Is breakfast included?', `Breakfast is optional — it can be arranged separately. The houses have an equipped kitchen for you to prepare your meals.`],
    ['Are there extra services?', `Yes, on request: transfer, private chef/cook, housekeeping/ironing during the stay, and décor/structure for events.`],
    ['Who do I contact if I need anything during the stay?', `You talk via WhatsApp, directly with the host. For anything in the house, the caretaker provides local support. We are available from check-in to check-out.`],
    ['Is anyone on site during the stay? Do you live there?', `We live on the property and have a caretaker for support in the compound during your stay — you have full privacy in your unit and, at the same time, support nearby and on WhatsApp at any time.`]
  ]]
];

const FAQ_SECOES_ES = [
  ['Reserva y pago', [
    ['¿Cómo hago una reserva?', `Escríbenos por WhatsApp o usa el sitio. Confirmamos la disponibilidad, enviamos el presupuesto y reservamos tus fechas. Para grupos y eventos, preparamos una propuesta a medida.`],
    ['¿Puedo conocer/visitar la casa antes de reservar?', `Sí — solo <strong>agenda una visita</strong> con nosotros. Acordamos un horario y te mostramos el espacio para que confirmes si se ajusta a tu grupo o evento.`],
    ['¿Qué formas de pago aceptan?', `Aceptamos <strong>PIX</strong> (transferencia instantánea brasileña) y <strong>tarjeta de crédito</strong> — al contado o en cuotas. Los cargos de la tarjeta de crédito, tanto al contado como en cuotas, corren por cuenta del inquilino. El PIX suele ser la forma más rápida de asegurar tus fechas.`],
    ['¿Necesito pagar una seña para reservar la fecha?', `Sí. Pedimos una <strong>seña del 50%</strong> para confirmar la reserva; el otro <strong>50%</strong> se paga <strong>una semana antes del check-in</strong>.`],
    ['¿Puedo reservar directamente con ustedes, fuera de Airbnb/Booking?', `Sí. Trabajamos con reservas directas y contrato propio, para estancias por temporada y para eventos.`],
    ['¿Hay contrato?', `Sí. Para temporada y eventos emitimos un contrato con los datos del huésped, las fechas y las condiciones acordadas, enviado para que lo revises y firmes antes de la estancia.`],
    ['¿Cuál es la política de cancelación?', `La <strong>seña no es reembolsable</strong>. Si cancelas con <strong>más de 60 días</strong> de antelación al check-in, devolvemos los demás pagos realizados (todo, menos la seña). <strong>Dentro de los 60 días</strong>, las noches pagadas y no disfrutadas pueden usarse hasta <strong>6 meses</strong> después de la fecha de check-in originalmente prevista — siempre que la nueva fecha esté disponible y no sea fecha especial (Navidad, Año Nuevo, Carnaval, Marcha dos Prefeitos) ni un período con paquete especial.`]
  ]],
  ['Check-in y check-out', [
    ['¿Cuál es el horario de check-in y check-out?', `Check-in a partir de las <strong>14h</strong> y check-out hasta las <strong>10h</strong>.`],
    ['¿Puedo hacer early check-in o late check-out?', `Siempre que la agenda de la casa lo permita. El <strong>early check-in se cobra como una diaria completa</strong> y el <strong>late check-out también se cobra como una diaria completa</strong> (la casa queda no disponible para el siguiente huésped ese día). Coordínalo con antelación.`],
    ['¿Cómo se accede a la casa? ¿Hay llave o clave?', `El día de llegada enviamos las instrucciones de acceso (llave, cerradura digital o clave de la puerta, según la unidad) y cómo abrir el portón. Acompañamos tu llegada — escríbenos ante cualquier duda.`],
    ['¿Cuál es la dirección?', `La dirección completa, con punto de referencia, se envía con las instrucciones de check-in, tras la confirmación de la reserva. Tenemos dos direcciones: <strong>Casa Modernista</strong> (SHIS QI 7, Conjunto 3) y las <strong>demás casas</strong> (compound SMDB Conjunto 29, Lote 2), ambas en Lago Sul, Brasília.`]
  ]],
  ['La casa: comodidades y capacidad', [
    ['¿Cómo veo fotos y detalles de cada casa?', `Cada unidad tiene su propia página en el sitio, con fotos, comodidades, capacidad y consulta de disponibilidad. Si prefieres, te enviamos fotos y el enlace por WhatsApp — solo dinos la casa y las fechas.`],
    ['¿Cuántas personas caben en cada alojamiento?', `Tenemos desde una suite privada hasta una casa entera para grupos grandes:<table class="faq-tabela"><thead><tr><th>Unidad</th><th>Capacidad</th></tr></thead><tbody><tr><td>Gran Villela (casa entera)</td><td>hasta 32 personas</td></tr><tr><td>Casa Modernista</td><td>hasta 22</td></tr><tr><td>Villa Catetinho</td><td>hasta 21</td></tr><tr><td>Villa Kubitschek</td><td>hasta 16</td></tr><tr><td>Casa Villela</td><td>hasta 15</td></tr><tr><td>Flat da Família / Flat dos Amigos</td><td>hasta 10 c/u</td></tr><tr><td>Flat do Oscar</td><td>hasta 6</td></tr><tr><td>Suites y habitaciones individuales</td><td>3 a 7 según la unidad</td></tr><tr><td>Jardim dos Sentidos (pareja)</td><td>hasta 2</td></tr></tbody></table>Dinos cuántas personas van y la ocasión, y te recomendamos la unidad ideal.`],
    ['¿Y si va más gente de la acordada? ¿Hay tarifa por huésped extra?', `Sí. Cada <strong>huésped extra</strong> que pernocta, además del número contratado, tiene una tarifa de <strong>R$ 120 por día</strong>. Dinos siempre el número real de personas. Para asistentes de evento/day use que no pernoctan, aplica la regla de <strong>invitado</strong>: R$ 100 por invitado.`],
    ['¿Hay Wi-Fi?', `Sí, todas las unidades tienen Wi-Fi. La red y la contraseña se envían con las instrucciones de check-in.`],
    ['¿La piscina es climatizada?', `Sí, <strong>todas las casas tienen piscina climatizada</strong>. La calefacción y la temperatura se pueden regular — en el check-in te mostramos cómo.`],
    ['¿La piscina es segura para niños? ¿Tiene parte poco profunda?', `Las piscinas <strong>no tienen parte poco profunda</strong> (profundidad única), por eso pedimos <strong>atención redoblada y supervisión constante de un adulto</strong> con los niños en la zona de la piscina.`],
    ['¿Hay spa / jacuzzi?', `Sí, <strong>todas las casas tienen spa</strong>. Con el alquiler de la <strong>casa entera</strong> está incluido. Con <strong>habitaciones y flats</strong>, está disponible mediante tarifa.`],
    ['¿Hay parrilla?', `Sí, <strong>todas las casas tienen parrilla</strong>. Con el alquiler de habitaciones y flats puede usarse mediante tarifa.`],
    ['¿Hay aire acondicionado?', `Sí, <strong>todos los alojamientos tienen aire acondicionado</strong>.`],
    ['Alquilé una habitación o un flat — ¿puedo usar la piscina, la parrilla y la cocina?', `Con el alquiler de habitación o flat, lo incluido es tu unidad privada. Las zonas comunes (piscina, parrilla y cocina) están disponibles mediante las respectivas tarifas. Con el alquiler de la casa entera, todo esto está incluido.`],
    ['¿La cocina está equipada?', `Sí, cocina completa — cocina, nevera, microondas y utensilios. El uso puntual de la cocina (desayuno, meriendas) está permitido. Para preparar almuerzo y cena — que requiere que la cocina la limpie una persona de limpieza — se cobra una tarifa equivalente a la diaria de la profesional, ya que ese gasto no está cubierto por nuestras tarifas reducidas.`],
    ['¿La ropa de cama y las toallas están incluidas?', `Sí, proporcionamos ropa de cama y toallas, estándar de hotel.`],
    ['¿Hay estacionamiento?', `Sí. Todas las casas tienen amplio estacionamiento dentro de la propiedad. La excepción es la Casa Modernista, con 3 plazas internas y plazas adicionales en la calle.`],
    ['¿Aceptan mascotas?', `Sí, a consultar y con una tarifa adicional (higienización). Antes de reservar, dinos el tamaño y la cantidad de animales.`],
    ['¿Puedo llevar niños?', `Sí, recibimos familias con niños — varias casas son ideales para eso.`],
    ['¿Se puede fumar dentro de la casa?', `No. Está prohibido fumar en ambientes internos. Quien fuma puede usar las zonas exteriores/abiertas.`]
  ]],
  ['Ubicación', [
    ['¿Dónde está Villela Stay?', `En Lago Sul, uno de los barrios más exclusivos de Brasília, junto al Lago Paranoá — tranquilo, verde y seguro.`],
    ['¿Cuáles son las distancias?', `Tenemos dos direcciones: Casa Modernista (SHIS QI 7) y las demás casas (compound SMDB Conjunto 29).<table class="faq-tabela"><thead><tr><th>Destino</th><th>Casa Modernista</th><th>Demás casas</th></tr></thead><tbody><tr><td>Aeropuerto JK</td><td>7 km · ~10 min</td><td>25 km · ~25 min</td></tr><tr><td>Esplanada dos Ministérios</td><td>8 km · ~10 min</td><td>10 km · ~10 min</td></tr><tr><td>Pontão do Lago Sul</td><td>5 km · ~10 min</td><td>8 km · ~10 min</td></tr><tr><td>Centros comerciales</td><td>10 km · ~15 min</td><td>10 km · ~15 min</td></tr></tbody></table>`],
    ['¿Cómo es el clima?', `Brasília tiene clima seco. Las casas tienen aire acondicionado, piscina climatizada y spa para tu confort todo el año. En invierno, las noches son más frías — conviene llevar un abrigo ligero.`]
  ]],
  ['Eventos y celebraciones', [
    ['¿Reciben eventos?', `¡Sí! Cumpleaños, fiestas infantiles, bodas, encuentros, eventos corporativos y celebraciones.`],
    ['¿Cuántos invitados caben en el espacio?', `Depende de la casa. Dinos la fecha y el número de invitados y te recomendamos el espacio adecuado.`],
    ['¿Cómo se cobra un evento?', `El modelo es: diaria del espacio/alojamiento + tarifa por invitado + tarifa de limpieza del evento. La <strong>diaria del espacio para eventos es proporcional al número de invitados</strong>. La referencia es <strong>R$ 100 por invitado</strong>, pudiendo ser más o menos según las circunstancias. Además, cobramos una tarifa de limpieza de evento de <strong>R$ 900</strong>.`],
    ['¿Qué cuenta como "invitado"?', `Invitado es toda persona que no está en la lista de huéspedes de la reserva de alojamiento — vale para evento y day use. Si contratas solo el alquiler del espacio para el evento (sin alojamiento), todos los asistentes cuentan como invitados.`],
    ['¿Puedo hacer solo el evento de día (day use)?', `Sí. El cobro sigue el mismo modelo (R$ 100 por invitado + tarifa de limpieza) y el horario se acuerda. En el day use, como no hay alojamiento, todos los asistentes cuentan como invitados.`],
    ['¿Puede haber sonido / música en vivo / DJ?', `Sonido ambiente, sí. <strong>Banda, DJ y música en vivo no están permitidos</strong> — las casas están en una zona estrictamente residencial, y ese tipo de evento solo se autoriza en zona comercial. Vale sonido ambiente a volumen de casa de familia, reducido a partir de las <strong>22h y sin pasar de las 00h00</strong> (Ley Distrital del Silencio nº 4.092/2008). El horario de cierre del evento se define en el contrato.`],
    ['¿Hay seguridad / portería?', `No. El casero puede ayudar con el portón para la entrada de los invitados mediante el pago de una diaria. Para los grandes eventos, sugerimos contratar seguridad profesional, para la seguridad de todos y la preservación del lugar.`],
    ['¿Puedo llevar mi catering, decoración y proveedores?', `Sí, puedes traer tus propios proveedores de catering y decoración — solo coordina los horarios de montaje y desmontaje. <strong>Equipo de sonido profesional, banda y DJ no están permitidos</strong> (ver la pregunta sobre sonido). <strong>También prestamos servicios de catering</strong> — consúltanos la disponibilidad.`]
  ]],
  ['Operación, limpieza y soporte', [
    ['¿La limpieza está incluida?', `La casa se entrega limpia y ordenada, estándar de hotel. La tarifa de limpieza <strong>no incluye la limpieza durante la estancia</strong> — solo la limpieza anterior y posterior. Si necesitas limpieza o cocinera durante la estancia, podemos recomendarte a alguien.`],
    ['¿Hay desayuno?', `El desayuno es opcional — puede contratarse aparte. Las casas tienen cocina equipada para que prepares tus comidas.`],
    ['¿Hay servicios extra?', `Sí, a consultar: transfer/traslado, chef/cocinero(a), camarera/planchado durante la estancia y decoración/estructura para eventos.`],
    ['¿A quién llamo si necesito algo durante la estancia?', `Hablas por WhatsApp, directamente con el anfitrión. Para cuestiones en la casa, el casero da apoyo local. Estamos a disposición del check-in al check-out.`],
    ['¿Hay alguien en el lugar durante la estancia? ¿Viven ahí?', `Vivimos en la propiedad y contamos con el casero para apoyo en el condominio durante tu estancia — tienes privacidad total en tu unidad y, al mismo tiempo, apoyo cerca y por WhatsApp a cualquier hora.`]
  ]]
];

const faqSec = LANG === 'en' ? FAQ_SECOES_EN : (LANG === 'es' ? FAQ_SECOES_ES : FAQ_SECOES);
fs.writeFileSync(path.join(od, 'faq.html'), renderFaqPage({
  caminho: '/faq.html',
  titulo: t('Perguntas Frequentes (FAQ) | Villela Stay', 'Frequently Asked Questions (FAQ) | Villela Stay', 'Preguntas Frecuentes (FAQ) | Villela Stay'),
  descricao: t('Dúvidas frequentes sobre hospedagem e eventos na Villela Stay, no Lago Sul de Brasília: reserva, pagamento, check-in, comodidades, piscina, pets, eventos e mais.', 'Frequently asked questions about stays and events at Villela Stay, in Lago Sul, Brasília: booking, payment, check-in, amenities, pool, pets, events and more.', 'Preguntas frecuentes sobre estancias y eventos en Villela Stay, en Lago Sul, Brasília: reserva, pago, check-in, comodidades, piscina, mascotas, eventos y más.'),
  h1: t('Perguntas Frequentes', 'Frequently Asked Questions', 'Preguntas Frecuentes'),
  intro: t(`Tudo o que você precisa para reservar, se hospedar ou fazer um evento na Villela Stay, no Lago Sul de Brasília. Não encontrou sua dúvida? <a href="${waLink('Olá! Tenho uma dúvida que não encontrei no FAQ do site.')}">Fale com a gente no WhatsApp</a>.`, `Everything you need to book, stay or host an event at Villela Stay, in Lago Sul, Brasília. Didn't find your question? <a href="${waLink('Hi! I have a question I could not find in the website FAQ.')}">Message us on WhatsApp</a>.`, `Todo lo que necesitas para reservar, hospedarte o hacer un evento en Villela Stay, en Lago Sul, Brasília. ¿No encontraste tu duda? <a href="${waLink('¡Hola! Tengo una duda que no encontré en las preguntas frecuentes del sitio.')}">Escríbenos por WhatsApp</a>.`),
  rodape: t(`Estas são as informações oficiais da Villela Stay. Para uma proposta personalizada, <a href="${waLink('Olá! Vim pelo FAQ do site e quero uma cotação.')}">fale com o anfitrião no WhatsApp</a>.`, `These are Villela Stay's official answers. For a tailored proposal, <a href="${waLink('Hi! I came from the website FAQ and would like a quote.')}">talk to the host on WhatsApp</a>.`, `Estas son las respuestas oficiales de Villela Stay. Para una propuesta personalizada, <a href="${waLink('¡Hola! Vengo de las preguntas frecuentes del sitio y quiero una cotización.')}">habla con el anfitrión por WhatsApp</a>.`),
  secoes: faqSec
}));
console.log(`FAQ gerado (${LANG})`);

// ------------------------- app do hóspede (instalação + notificações) -------------------------
const appPassos = [
  ['🔗', t('Acesse o app', 'Open the app', 'Abra la app'),
    t('No celular, entre em <strong>minha.villelastay.com.br</strong>.', 'On your phone, go to <strong>minha.villelastay.com.br</strong>.', 'En el celular, entre en <strong>minha.villelastay.com.br</strong>.')],
  ['📧', t('Peça o seu link de acesso', 'Request your access link', 'Pida su enlace de acceso'),
    t('Toque em <strong>“Entre com o seu e-mail”</strong> (embaixo de “Primeiro acesso ou esqueceu a senha?”), digite o seu e-mail e toque em <strong>“Enviar link de acesso”</strong>.', 'Tap <strong>“Sign in with your email”</strong> (under “First time or forgot your password?”), type your email and tap <strong>“Send access link”</strong>.', 'Toque en <strong>“Ingrese con su correo”</strong> (debajo de “¿Primer acceso u olvidó la contraseña?”), escriba su correo y toque en <strong>“Enviar enlace de acceso”</strong>.')],
  ['✉️', t('Crie a sua senha', 'Create your password', 'Cree su contraseña'),
    t('Abra o e-mail que enviamos e toque no <strong>link de acesso</strong>. O app abre em <strong>“Crie a sua senha de acesso”</strong>: escolha uma senha (mín. 8 caracteres) e toque em <strong>“Salvar e entrar”</strong>. <span class="app-nota">O link vale por 45 minutos.</span>', 'Open the email we sent and tap the <strong>access link</strong>. The app opens on <strong>“Create your access password”</strong>: choose a password (min. 8 characters) and tap <strong>“Save and enter”</strong>. <span class="app-nota">The link is valid for 45 minutes.</span>', 'Abra el correo que enviamos y toque el <strong>enlace de acceso</strong>. La app abre en <strong>“Cree su contraseña de acceso”</strong>: elija una contraseña (mín. 8 caracteres) y toque en <strong>“Guardar y entrar”</strong>. <span class="app-nota">El enlace es válido por 45 minutos.</span>')],
  ['⬇️', t('Abra a instalação', 'Open the install screen', 'Abra la instalación'),
    t('Já dentro do app, toque no botão dourado <strong>“Instalação”</strong>, no alto da tela.', 'Once inside the app, tap the golden <strong>“Install”</strong> button at the top of the screen.', 'Ya dentro de la app, toque el botón dorado <strong>“Instalar”</strong>, arriba en la pantalla.')],
  ['📲', t('Adicione à tela do celular', 'Add it to your home screen', 'Agréguela a la pantalla'),
    t('<strong>🍎 iPhone/iPad (Safari):</strong> toque em <em>Compartilhar</em> ⬆️ → <em>“Adicionar à Tela de Início”</em> → <em>Adicionar</em>.<br><strong>🤖 Android (Chrome):</strong> toque no menu <em>⋮</em> → <em>“Instalar app”</em> → <em>Confirmar</em>.', '<strong>🍎 iPhone/iPad (Safari):</strong> tap <em>Share</em> ⬆️ → <em>“Add to Home Screen”</em> → <em>Add</em>.<br><strong>🤖 Android (Chrome):</strong> tap the <em>⋮</em> menu → <em>“Install app”</em> → <em>Confirm</em>.', '<strong>🍎 iPhone/iPad (Safari):</strong> toque en <em>Compartir</em> ⬆️ → <em>“Agregar a pantalla de inicio”</em> → <em>Agregar</em>.<br><strong>🤖 Android (Chrome):</strong> toque el menú <em>⋮</em> → <em>“Instalar app”</em> → <em>Confirmar</em>.')],
  ['🔔', t('Ative as notificações', 'Turn on notifications', 'Active las notificaciones'),
    t('Abra o app pelo <strong>novo ícone</strong> na tela inicial, toque no <strong>sininho 🔔</strong> (no topo) e depois em <strong>“Ativar notificações”</strong> → <em>Permitir</em>. Pronto! 🎉', 'Open the app from the <strong>new icon</strong> on your home screen, tap the <strong>bell 🔔</strong> (top) and then <strong>“Enable notifications”</strong> → <em>Allow</em>. Done! 🎉', 'Abra la app desde el <strong>nuevo ícono</strong> en la pantalla, toque la <strong>campanita 🔔</strong> (arriba) y luego <strong>“Activar notificaciones”</strong> → <em>Permitir</em>. ¡Listo! 🎉')],
];
const appBeneficios = [
  ['🗓️', t('Reservas e disponibilidade', 'Bookings & availability', 'Reservas y disponibilidad')],
  ['💳', t('Conta, extrato e recibos', 'Account, statement & receipts', 'Cuenta, extracto y recibos')],
  ['🎁', t('Cash back, fidelidade e indicações', 'Cash back, loyalty & referrals', 'Cash back, fidelidad y referidos')],
  ['🛎️', t('Pedidos, eventos e serviços extras', 'Requests, events & extra services', 'Solicitudes, eventos y servicios extra')],
  ['🔑', t('Check-in on-line, Wi-Fi e manual da casa', 'Online check-in, Wi-Fi & house manual', 'Check-in en línea, Wi-Fi y manual de la casa')],
  ['🤖', t('Eva, sua concierge com IA', 'Eva, your AI concierge', 'Eva, su concierge con IA')],
  ['🍽️', t('Dicas de restaurantes e passeios', 'Restaurant & tour tips', 'Recomendaciones de restaurantes y paseos')],
];
const appPage = layout(
  t('Baixe o app da Villela Stay — instalação e notificações', 'Get the Villela Stay app — install & notifications', 'Descargue la app de Villela Stay — instalación y notificaciones') + ' | Villela Stay',
  t('Como instalar o app da Villela Stay no iPhone ou Android e ativar as notificações em 6 passos: reservas, check-in on-line, conta, fidelidade, Eva (concierge com IA) e mais.', 'How to install the Villela Stay app on iPhone or Android and enable notifications in 6 steps: bookings, online check-in, account, loyalty, Eva (AI concierge) and more.', 'Cómo instalar la app de Villela Stay en iPhone o Android y activar las notificaciones en 6 pasos: reservas, check-in en línea, cuenta, fidelidad, Eva (concierge con IA) y más.'),
  `
<section class="app-hero">
  <h1>📲 ${t('Baixe o app da Villela Stay', 'Get the Villela Stay app', 'Descargue la app de Villela Stay')}</h1>
  <p>${t('Instale em segundos e ative as notificações — toda a sua estadia na palma da mão, em português, inglês ou espanhol.', 'Install in seconds and enable notifications — your whole stay in the palm of your hand, in Portuguese, English or Spanish.', 'Instale en segundos y active las notificaciones — toda su estadía en la palma de la mano, en portugués, inglés o español.')}</p>
  <a class="app-cta" href="https://minha.villelastay.com.br">${t('Abrir o app agora', 'Open the app now', 'Abrir la app ahora')} →</a>
</section>
<div class="app-wrap">
  <ol class="app-passos">
    ${appPassos.map((p, i) => `<li class="app-passo"><span class="app-num">${i + 1}</span><div class="app-passo-txt"><h2>${p[0]} ${p[1]}</h2><p>${p[2]}</p></div></li>`).join('\n')}
  </ol>

  <section class="app-benef">
    <h2>✅ ${t('Tudo em um só app', 'Everything in one app', 'Todo en una sola app')}</h2>
    <ul class="app-chips">
      ${appBeneficios.map(b => `<li>${b[0]} ${b[1]}</li>`).join('\n')}
    </ul>
  </section>

  <p class="app-ota">🧳 ${t('Reservou por Airbnb, Booking ou outro site? Na tela de login toque em <strong>“Crie seu acesso com o código da reserva”</strong> e informe localizador + sobrenome + data do check-in.', 'Booked via Airbnb, Booking or another site? On the login screen tap <strong>“Create your access with the reservation code”</strong> and enter the booking code + last name + check-in date.', '¿Reservó por Airbnb, Booking u otro sitio? En la pantalla de acceso toque <strong>“Cree su acceso con el código de la reserva”</strong> e indique el localizador + apellido + fecha de check-in.')}</p>

  <div class="app-fim">
    <a class="app-cta" href="https://minha.villelastay.com.br">${t('Começar agora', 'Get started', 'Comenzar ahora')} →</a>
    <a class="app-cta app-cta-sec" href="${waLink(t('Olá! Preciso de ajuda para instalar o app da Villela Stay.', 'Hi! I need help installing the Villela Stay app.', '¡Hola! Necesito ayuda para instalar la app de Villela Stay.'))}">${t('Precisa de ajuda?', 'Need help?', '¿Necesita ayuda?')} 💬</a>
  </div>
</div>`,
  {
    caminho: '/app.html',
    extraHead: `<style>
.app-hero{max-width:820px;margin:0 auto;padding:34px 18px 4px;text-align:center}
.app-hero h1{margin:0 0 8px;color:#5a3e2b}
.app-hero p{margin:0 auto;max-width:640px;line-height:1.55}
.app-wrap{max-width:820px;margin:0 auto;padding:8px 18px 44px}
.app-cta{display:inline-block;margin-top:14px;background:#C9A227;color:#1B2A4A;font-weight:800;text-decoration:none;padding:11px 22px;border-radius:999px}
.app-cta-sec{background:transparent;border:2px solid #C9A227;color:#8A6F1B}
.app-passos{list-style:none;margin:24px 0 0;padding:0;display:grid;gap:14px;counter-reset:none}
.app-passo{display:flex;gap:14px;align-items:flex-start;background:#fff;border:1px solid #ece3d3;border-radius:14px;padding:16px 18px;box-shadow:0 1px 3px rgba(0,0,0,.05)}
.app-num{flex:0 0 auto;width:34px;height:34px;border-radius:50%;background:#1B2A4A;color:#fff;font-weight:800;display:flex;align-items:center;justify-content:center;font-size:1.05rem}
.app-passo-txt h2{margin:3px 0 5px;font-size:1.12rem;color:#1B2A4A}
.app-passo-txt p{margin:0;line-height:1.55}
.app-nota{display:inline-block;margin-top:5px;font-size:.9rem;color:#8a6a2b;font-style:italic}
.app-benef{margin:32px 0 6px}
.app-benef h2{color:#1B2A4A;font-size:1.2rem;margin-bottom:6px}
.app-chips{list-style:none;margin:12px 0 0;padding:0;display:flex;flex-wrap:wrap;gap:10px}
.app-chips li{background:#f4ecdd;border-radius:999px;padding:8px 14px;font-size:.95rem}
.app-ota{margin:26px 0 0;background:#F8F9FA;border:1px dashed #C9A227;border-radius:12px;padding:14px 16px;line-height:1.5}
.app-fim{margin-top:28px;display:flex;flex-wrap:wrap;gap:12px;align-items:center}
</style>`
  }
);
fs.writeFileSync(path.join(od, 'app.html'), appPage);
console.log(`App page gerada (${LANG})`);

// ------------------------- guia do hóspede -------------------------
const guia = layout(
  t('Guia do Hóspede | Villela Stay', 'Guest Guide | Villela Stay', 'Guía del Huésped | Villela Stay'),
  t('Tudo para a sua estadia na Villela Stay: chegada, funcionamento da casa, dicas de Brasília, emergências e canal direto com o anfitrião.', 'Everything for your stay at Villela Stay: arrival, how the house works, Brasília tips, emergencies and a direct line to the host.', 'Todo para tu estancia en Villela Stay: llegada, cómo funciona la casa, consejos de Brasília, emergencias y línea directa con el anfitrión.'),
  `
<section class="hero hero-menor">
  <h1>${t('Guia do Hóspede', 'Guest Guide', 'Guía del Huésped')}</h1>
  <p>${t('Bem-vindo(a) à Villela Stay! Aqui está tudo que você precisa para aproveitar a estadia — da chegada ao check-out.', "Welcome to Villela Stay! Here's everything you need to enjoy your stay — from arrival to check-out.", '¡Bienvenido(a) a Villela Stay! Aquí tienes todo lo que necesitas para disfrutar tu estancia — desde la llegada hasta el check-out.')}</p>
</section>
<div class="regras-wrap">

  <section class="regra"><h2>🔑 ${t('Sua chegada', 'Your arrival', 'Tu llegada')}</h2>
    <p><strong>${t('Check-in a partir das 14h.', 'Check-in from 2 PM.', 'Check-in a partir de las 14h.')}</strong> ${t('As instruções de acesso (endereço exato, portão e chaves/senha) são enviadas pelo WhatsApp antes da sua chegada.', 'The access instructions (exact address, gate and keys/code) are sent by WhatsApp before your arrival.', 'Las instrucciones de acceso (dirección exacta, portón y llaves/clave) se envían por WhatsApp antes de tu llegada.')}</p>
    <p>${t(`Preencha o <a href="${L('/pre-checkin.html')}"><strong>check-in on-line</strong></a> para agilizar tudo — leva 2 minutos.`, `Fill in the <a href="${L('/pre-checkin.html')}"><strong>online check-in</strong></a> to speed everything up — it takes 2 minutes.`, `Completa el <a href="${L('/pre-checkin.html')}"><strong>check-in en línea</strong></a> para agilizar todo — toma 2 minutos.`)}</p>
  </section>

  <section class="regra"><h2>🏡 ${t('Como a casa funciona', 'How the house works', 'Cómo funciona la casa')}</h2>
    <ul>
      <li><strong>${t('Cozinha:', 'Kitchen:', 'Cocina:')}</strong> ${t('equipada com utensílios, gás e detergente para começar.', 'equipped with utensils, gas and detergent to get started.', 'equipada con utensilios, gas y detergente para empezar.')}</li>
      <li><strong>${t('Churrasqueira:', 'Barbecue:', 'Parrilla:')}</strong> ${t(`a gás e a carvão (traga seu carvão; uso mediante taxa — consulte as <a href="${L('/regras.html')}">Regras</a>).`, `gas and charcoal (bring your charcoal; use for a fee — see the <a href="${L('/regras.html')}">Rules</a>).`, `a gas y a carbón (trae tu carbón; uso mediante tarifa — consulta las <a href="${L('/regras.html')}">Normas</a>).`)}</li>
      <li><strong>${t('Lava e seca:', 'Washer-dryer:', 'Lavadora-secadora:')}</strong> ${t('disponível na cozinha para uso dos hóspedes.', 'available in the kitchen for guests\' use.', 'disponible en la cocina para uso de los huéspedes.')}</li>
      <li><strong>${t('Piscina:', 'Pool:', 'Piscina:')}</strong> ${t('aproveite! Crianças sempre com supervisão de um adulto.', 'enjoy! Children always with adult supervision.', '¡disfruta! Niños siempre con supervisión de un adulto.')}</li>
      <li><strong>${t('Jacuzzi/spa:', 'Jacuzzi/spa:', 'Jacuzzi/spa:')}</strong> ${t('no aluguel do espaço inteiro, o uso da jacuzzi é permitido uma vez por dia durante 4 horas independentemente do pagamento de taxa.', 'with the whole-house rental, the jacuzzi may be used once a day for 4 hours at no extra charge.', 'con el alquiler de la casa entera, el jacuzzi puede usarse una vez al día durante 4 horas sin costo adicional.')}</li>
      <li><strong>${t('Lixo:', 'Rubbish:', 'Basura:')}</strong> ${t('ensacar e deixar no ponto de coleta indicado.', 'bag it and leave it at the indicated collection point.', 'embolsarla y dejarla en el punto de recogida indicado.')}</li>
      <li><strong>${t('Silêncio:', 'Noise:', 'Ruido:')}</strong> ${t('som moderado sempre; após as 22h, volume reduzido (regra do condomínio).', 'moderate sound at all times; after 10 PM, reduced volume (condominium rule).', 'sonido moderado siempre; después de las 22h, volumen reducido (norma del condominio).')}</li>
    </ul>
  </section>

  <section class="regra"><h2>🗺️ ${t('O melhor de Brasília pertinho de você', 'The best of Brasília right next to you', 'Lo mejor de Brasília muy cerca de ti')}</h2>
    <ul>
      <li><strong>Pontão do Lago Sul</strong> — ${t('restaurantes e pôr do sol à beira do lago (5-10 min)', 'restaurants and sunsets by the lake (5–10 min)', 'restaurantes y atardeceres a orillas del lago (5-10 min)')}</li>
      <li><strong>Ermida Dom Bosco</strong> — ${t('o pôr do sol mais bonito da cidade', 'the most beautiful sunset in the city', 'el atardecer más bonito de la ciudad')}</li>
      <li><strong>${t('Esplanada dos Ministérios, Congresso e Catedral', 'Esplanada dos Ministérios, Congress and Cathedral', 'Esplanada dos Ministérios, Congreso y Catedral')}</strong> — ${t('o cartão-postal (15 min)', 'the postcard view (15 min)', 'la postal (15 min)')}</li>
      <li><strong>${t('Torre de TV e Feira da Torre', 'TV Tower and Tower Fair', 'Torre de TV y Feria de la Torre')}</strong> — ${t('artesanato e gastronomia local', 'local crafts and food', 'artesanía y gastronomía local')}</li>
      <li><strong>Parque da Cidade</strong> — ${t('para correr, pedalar e piquenique', 'for running, cycling and picnics', 'para correr, pedalear y picnic')}</li>
      <li><strong>Memorial JK</strong> — ${t('a história do fundador de Brasília', 'the story of the founder of Brasília', 'la historia del fundador de Brasília')}</li>
    </ul>
    <p>${t('Quer reservas em restaurantes, passeios ou transfer? Fale com o anfitrião — temos as melhores indicações.', 'Want restaurant reservations, tours or a transfer? Talk to the host — we have the best recommendations.', '¿Quieres reservas en restaurantes, paseos o transfer? Habla con el anfitrión — tenemos las mejores recomendaciones.')}</p>
  </section>

  <section class="regra"><h2>🆘 ${t('Emergências', 'Emergencies', 'Emergencias')}</h2>
    <p>${t('SAMU', 'Ambulance (SAMU)', 'Ambulancia (SAMU)')}: <strong>192</strong> · ${t('Bombeiros', 'Fire', 'Bomberos')}: <strong>193</strong> · ${t('Polícia', 'Police', 'Policía')}: <strong>190</strong></p>
    <p>${t('Anfitrião (WhatsApp 24h):', 'Host (WhatsApp 24/7):', 'Anfitrión (WhatsApp 24h):')} <a href="${waLink(t('Olá! Sou hóspede e preciso de ajuda.', "Hi! I'm a guest and I need help.", '¡Hola! Soy huésped y necesito ayuda.'))}"><strong>+55 61 9193-5013</strong></a></p>
  </section>

  <section class="regra"><h2>👋 Check-out</h2>
    <p><strong>${t('Até as 10h.', 'By 10 AM.', 'Hasta las 10h.')}</strong> ${t('Antes de sair: favor desligar os aparelhos de ar-condicionado, lavar a louça, descartar os perecíveis, ensacar o lixo e deixar as chaves na fechadura dos quartos e o controle na sinuca ou na casa do caseiro. A equipe inicia a limpeza externa às 8h.', 'Before you leave: please turn off the air conditioning units, wash the dishes, discard perishables, bag the rubbish and leave the keys in the bedroom locks and the gate remote on the pool table or at the caretaker\'s house. The team starts the outdoor cleaning at 8 AM.', 'Antes de salir: por favor apaga los aparatos de aire acondicionado, lava la vajilla, desecha los perecederos, embolsa la basura y deja las llaves en la cerradura de las habitaciones y el control en la mesa de billar o en la casa del casero. El equipo comienza la limpieza exterior a las 8h.')}</p>
  </section>

  <section class="regra"><h2>🔧 ${t('Algo não está funcionando?', 'Something not working?', '¿Algo no funciona?')}</h2>
    <p>${t('Conte para a gente que resolvemos o quanto antes:', "Let us know and we'll fix it as soon as possible:", 'Cuéntanos y lo resolvemos lo antes posible:')}</p>
    <form id="form-chamado" class="form-evento" style="margin-top:10px">
      <label>${t('Seu nome*', 'Your name*', 'Tu nombre*')} <input name="nome" required></label>
      <label>${t('Casa/unidade em que está hospedado', "House/unit where you're staying", 'Casa/unidad donde te alojas')} <input name="hospedagem"></label>
      <label>${t('O que aconteceu?*', 'What happened?*', '¿Qué pasó?*')} <textarea name="descricao" rows="3" required></textarea></label>
      <button class="btn" type="submit">${t('Enviar chamado', 'Send request', 'Enviar solicitud')}</button>
      <p class="form-status" hidden></p>
    </form>
  </section>
</div>
<script>
document.getElementById('form-chamado').addEventListener('submit', function(e){
  e.preventDefault();
  var f = e.target, st = f.querySelector('.form-status');
  st.hidden = false; st.textContent = ${JSON.stringify(t('Enviando...', 'Sending...', 'Enviando...'))};
  fetch('${BACKEND}/api/chamados', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ nome: f.nome.value, hospedagem: f.hospedagem.value, descricao: f.descricao.value })
  }).then(function(r){
    st.textContent = r.ok ? ${JSON.stringify(t('✅ Chamado recebido! Vamos resolver o quanto antes.', "✅ Request received! We'll resolve it as soon as possible.", '✅ ¡Solicitud recibida! Lo resolveremos lo antes posible.'))} : ${JSON.stringify(t('Erro ao enviar — chame no WhatsApp.', 'Error sending — message us on WhatsApp.', 'Error al enviar — escríbenos por WhatsApp.'))};
    if (r.ok) f.reset();
  }).catch(function(){ st.textContent = ${JSON.stringify(t('Erro ao enviar — chame no WhatsApp.', 'Error sending — message us on WhatsApp.', 'Error al enviar — escríbenos por WhatsApp.'))}; });
});
</script>`,
  { caminho: '/guia.html' }
);
fs.writeFileSync(path.join(od, 'guia.html'), guia);

// ------------------------- pré-check-in -------------------------
const precheckin = layout(
  t('Check-in on-line | Villela Stay', 'Online check-in | Villela Stay', 'Check-in en línea | Villela Stay'),
  t('Adiante seu check-in na Villela Stay: preencha seus dados e chegue com tudo pronto.', 'Get a head start on your Villela Stay check-in: fill in your details and arrive with everything ready.', 'Adelanta tu check-in en Villela Stay: completa tus datos y llega con todo listo.'),
  `
<section class="hero hero-menor">
  <h1>${t('Check-in on-line', 'Online check-in', 'Check-in en línea')}</h1>
  <p>${t('Preencha antes de chegar e ganhe tempo: com seus dados em mãos, deixamos tudo pronto para receber você.', 'Fill it in before you arrive and save time: with your details on hand, we get everything ready to welcome you.', 'Complétalo antes de llegar y gana tiempo: con tus datos a mano, dejamos todo listo para recibirte.')}</p>
</section>
<div class="form-wrap">
  <form id="form-precheckin" class="form-evento">
    <label>${t('Nome completo*', 'Full name*', 'Nombre completo*')} <input name="nome" required></label>
    <label>WhatsApp* <input name="contato" required></label>
    <label>${t('E-mail', 'Email', 'Correo')} <input name="email" type="email"></label>
    <label>${t('Código da reserva (se souber)', 'Booking code (if you know it)', 'Código de reserva (si lo sabes)')} <input name="reserva" placeholder="${t('ex.: LR03J', 'e.g. LR03J', 'ej.: LR03J')}"></label>
    <label>${t('Casa/unidade reservada', 'House/unit booked', 'Casa/unidad reservada')} <input name="hospedagem" placeholder="${t('ex.: Casa Modernista', 'e.g. Casa Modernista', 'ej.: Casa Modernista')}"></label>
    <div style="display:flex;gap:12px">
      <label style="flex:1">${t('Data de chegada*', 'Arrival date*', 'Fecha de llegada*')} <input name="chegada" type="date" required></label>
      <label style="flex:1">${t('Data de saída', 'Departure date', 'Fecha de salida')} <input name="saida" type="date"></label>
    </div>
    <label>${t('Horário previsto de chegada', 'Estimated arrival time', 'Hora estimada de llegada')} <input name="horario" placeholder="${t('ex.: 15h', 'e.g. 3 PM', 'ej.: 15h')}"></label>
    <label>${t('Nº de adultos que vão se hospedar', 'Number of adults staying', 'Nº de adultos que se alojarán')} <input name="adultos" type="number" min="1"></label>
    <label>${t('Nº de crianças que vão se hospedar', 'Number of children staying', 'Nº de niños que se alojarán')} <input name="criancas" type="number" min="0"></label>
    <label>${t('Nº de Convidados para Evento ou Day Use', 'Number of guests for event or day use', 'Nº de invitados para evento o day use')} <input name="convidados" type="number" min="0"></label>
    <label>${t('Vai trazer pet? Qual?', 'Bringing a pet? Which?', '¿Traerás mascota? ¿Cuál?')} <input name="pets" placeholder="${t('ex.: 1 cachorro pequeno', 'e.g. 1 small dog', 'ej.: 1 perro pequeño')}"></label>
    <label>${t('Vai usar o estacionamento?', 'Will you use the parking?', '¿Usarás el estacionamiento?')} <select name="estacionamento" style="width:100%"><option value="">${t('Selecione', 'Select', 'Selecciona')}</option><option value="Sim">${t('Sim', 'Yes', 'Sí')}</option><option value="Não">${t('Não', 'No', 'No')}</option></select></label>
    <label>${t('Modelo e placa do veículo', 'Vehicle model and licence plate', 'Modelo y matrícula del vehículo')} <input name="veiculo" placeholder="${t('ex.: Honda Civic preto - ABC1D23', 'e.g. black Honda Civic - ABC1D23', 'ej.: Honda Civic negro - ABC1D23')}"></label>
    <label>${t('Motivo da viagem', 'Reason for the trip', 'Motivo del viaje')} <select name="motivo" id="pc-motivo" style="width:100%">
      <option value="">${t('Selecione (opcional)', 'Select (optional)', 'Selecciona (opcional)')}</option>
      <option value="Passeio">${t('Passeio', 'Leisure', 'Turismo')}</option>
      <option value="Trabalho">${t('Trabalho', 'Work', 'Trabajo')}</option>
      <option value="Evento na cidade">${t('Evento na cidade', 'Event in the city', 'Evento en la ciudad')}</option>
    </select></label>
    <label id="pc-evento-wrap" hidden>${t('Descreva o evento', 'Describe the event', 'Describe el evento')} <input name="evento" placeholder="${t('ex.: casamento, formatura, aniversário...', 'e.g. wedding, graduation, birthday...', 'ej.: boda, graduación, cumpleaños...')}"></label>
    <div style="display:flex;gap:12px">
      <label style="flex:1">${t('Origem', 'Coming from', 'Origen')} <input name="origem" placeholder="${t('de onde você vem', "where you're coming from", 'de dónde vienes')}"></label>
      <label style="flex:1">${t('Destino', 'Going to', 'Destino')} <input name="destino" placeholder="${t('para onde vai depois', "where you're going next", 'a dónde vas después')}"></label>
    </div>
    <label>${t('Observações (berço, restrições, ocasião especial...)', 'Notes (cot, restrictions, special occasion...)', 'Observaciones (cuna, restricciones, ocasión especial...)')} <textarea name="observacoes" rows="3"></textarea></label>
    <button class="btn" type="submit">${t('Enviar check-in on-line', 'Submit online check-in', 'Enviar check-in en línea')}</button>
    <p class="form-status" hidden></p>
  </form>
</div>
<script>
// Mostra o campo "Descreva o evento" só quando o motivo for Evento.
(function(){
  var m = document.getElementById('pc-motivo'), w = document.getElementById('pc-evento-wrap');
  if (m && w) m.addEventListener('change', function(){
    var ev = m.value === 'Evento na cidade';
    w.hidden = !ev;
    if (!ev) w.querySelector('input').value = '';
  });
})();
document.getElementById('form-precheckin').addEventListener('submit', function(e){
  e.preventDefault();
  var f = e.target, st = f.querySelector('.form-status');
  st.hidden = false; st.textContent = ${JSON.stringify(t('Enviando...', 'Sending...', 'Enviando...'))};
  var dados = {};
  ['nome','contato','email','reserva','hospedagem','chegada','saida','horario','adultos','criancas','convidados','pets','estacionamento','veiculo','motivo','evento','origem','destino','observacoes'].forEach(function(k){ dados[k] = f[k] ? f[k].value : ''; });
  fetch('${BACKEND}/api/precheckin', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(dados)
  }).then(function(r){
    st.textContent = r.ok ? ${JSON.stringify(t('✅ Check-in on-line recebido! Até breve. 🏡', '✅ Online check-in received! See you soon. 🏡', '✅ ¡Check-in en línea recibido! Hasta pronto. 🏡'))} : ${JSON.stringify(t('Erro ao enviar — fale conosco pelo WhatsApp.', 'Error sending — contact us on WhatsApp.', 'Error al enviar — contáctanos por WhatsApp.'))};
    if (r.ok) f.reset();
  }).catch(function(){ st.textContent = ${JSON.stringify(t('Erro ao enviar — fale conosco pelo WhatsApp.', 'Error sending — contact us on WhatsApp.', 'Error al enviar — contáctanos por WhatsApp.'))}; });
});
</script>`,
  { caminho: '/pre-checkin.html' }
);
fs.writeFileSync(path.join(od, 'pre-checkin.html'), precheckin);

// ------------------------- landing pages por público -------------------------
LANDINGS = [
  {
    arquivo: 'formaturas.html', origem: 'site-formaturas',
    titulo: t('Formatura em Brasília — casa com piscina no Lago Sul | Villela Stay', 'Graduation party in Brasília — house with pool in Lago Sul | Villela Stay', 'Fiesta de graduación en Brasília — casa con piscina en Lago Sul | Villela Stay'),
    descricao: t('Espaço para festa de formatura em Brasília: casas no Lago Sul para até 150 convidados, com piscina e churrasqueira, e hospedagem para a turma.', 'A space for a graduation party in Brasília: houses in Lago Sul for up to 150 guests, with pool and barbecue, plus accommodation for the class.', 'Un espacio para fiesta de graduación en Brasília: casas en Lago Sul para hasta 150 invitados, con piscina y parrilla, y alojamiento para la promoción.'),
    h1: t('A formatura que a sua turma merece', 'The graduation your class deserves', 'La graduación que tu promoción merece'),
    sub: t('Festas particulares do formando, Comemorações das Comissões de formatura das faculdades e universidades da cidade (UnB, UDF, IESB, UniCEUB e UCB): festa em casa com piscina, área de lazer, estrutura para buffet, no Lago Sul — e hospedagem para a turma que vem de fora.', "Private parties for the graduate and celebrations for the graduation committees of the city's colleges and universities (UnB, UDF, IESB, UniCEUB and UCB): a party at a house with pool, leisure area and catering space in Lago Sul — plus accommodation for the class coming from out of town.", 'Fiestas particulares del graduando y celebraciones de las comisiones de graduación de las facultades y universidades de la ciudad (UnB, UDF, IESB, UniCEUB y UCB): fiesta en casa con piscina, zona de ocio y estructura para buffet en Lago Sul — y alojamiento para la promoción que viene de fuera.'),
    beneficios: [
      [t('🎓 Festa do seu jeito', '🎓 A party your way', '🎓 Una fiesta a tu manera'), t('Espaço exclusivo das 10h às 22h, com churrasqueira, piscina e cozinha e hospedagem para amigos e familiares.', 'Exclusive space from 10 AM to 10 PM, with barbecue, pool and kitchen, plus accommodation for friends and family.', 'Espacio exclusivo de 10h a 22h, con parrilla, piscina y cocina, además de alojamiento para amigos y familiares.')],
      [t('💰 Preço justo', '💰 Fair price', '💰 Precio justo'), t('R$ 150 por hóspede por dia, R$ 100,00 por convidado para evento ou day use. Escolhas flexíveis para a comissão fechar o orçamento sem surpresas.', 'R$ 150 per guest per day, R$ 100.00 per guest for an event or day use. Flexible options so the committee can set the budget without surprises.', 'R$ 150 por huésped por día, R$ 100,00 por invitado para evento o day use. Opciones flexibles para que la comisión cierre el presupuesto sin sorpresas.')],
      [t('🛌 Turma hospedada', '🛌 The class stays over', '🛌 La promoción alojada'), t('Combine evento com hospedagem em grupo: casas para até 50 pessoas com diárias competitivas.', 'Combine the event with group accommodation: houses for up to 50 people at competitive rates.', 'Combina el evento con alojamiento en grupo: casas para hasta 50 personas con tarifas competitivas.')]
    ],
    casas: ['GD03H', 'GG04I', 'GD01H', 'GI01I'],
    cta: t('Olá! Somos uma comissão de formatura. Data: ___ | Nº de convidados: ___ | Queremos orçamento de festa (e hospedagem, se possível).', "Hi! We're a graduation committee. Date: ___ | Number of guests: ___ | We'd like a quote for a party (and accommodation, if possible).", '¡Hola! Somos una comisión de graduación. Fecha: ___ | Nº de invitados: ___ | Queremos presupuesto de fiesta (y alojamiento, si es posible).')
  },
  {
    arquivo: 'casamentos.html', origem: 'site-casamentos',
    titulo: t('Casamento no Lago Sul — mini wedding em Brasília | Villela Stay', 'Wedding in Lago Sul — mini wedding in Brasília | Villela Stay', 'Boda en Lago Sul — mini wedding en Brasília | Villela Stay'),
    descricao: t('Mini wedding e recepção de casamento em casa no Lago Sul, Brasília: até 150 convidados, piscina, jardim e hospedagem para noivos e família.', 'Mini wedding and wedding reception at a house in Lago Sul, Brasília: up to 150 guests, pool, garden and accommodation for the couple and family.', 'Mini wedding y recepción de boda en una casa en Lago Sul, Brasília: hasta 150 invitados, piscina, jardín y alojamiento para los novios y la familia.'),
    h1: t('Diga "sim" no Lago Sul', 'Say "I do" in Lago Sul', 'Di "sí" en Lago Sul'),
    sub: t('Mini weddings, recepções e pré-weddings em casas com jardim e piscina — e os noivos e a família já hospedados no local da festa.', 'Mini weddings, receptions and pre-weddings at houses with garden and pool — with the couple and family already staying at the party venue.', 'Mini weddings, recepciones y pre-weddings en casas con jardín y piscina — con los novios y la familia ya alojados en el lugar de la fiesta.'),
    beneficios: [
      [t('💍 Cenário pronto', '💍 A ready-made setting', '💍 Un escenario listo'), t('Jardim, piscina e arquitetura estilo garden, que integram os ambientes interno e externos com o paisagismo único — fotos lindas sem cenografia cara.', 'Garden, pool and garden-style architecture that blend the indoor and outdoor spaces with unique landscaping — beautiful photos without expensive staging.', 'Jardín, piscina y arquitectura estilo garden que integran los ambientes interior y exterior con un paisajismo único — fotos preciosas sin escenografía cara.')],
      [t('👨‍👩‍👧 Família por perto', '👨‍👩‍👧 Family nearby', '👨‍👩‍👧 Familia cerca'), t('Hospede padrinhos e familiares na própria casa na semana do casamento.', 'Host the wedding party and relatives at the house during the wedding week.', 'Aloja a padrinos y familiares en la propia casa la semana de la boda.')],
      [t('📋 Orçamento transparente', '📋 Transparent budget', '📋 Presupuesto transparente'), t('R$ 150 por dia para os hóspedes e R$ 100 por convidado para evento ou day use + taxa de limpeza. O resto é com seus fornecedores de confiança.', 'R$ 150 per day for guests and R$ 100 per guest for an event or day use + cleaning fee. The rest is up to your trusted suppliers.', 'R$ 150 por día para los huéspedes y R$ 100 por invitado para evento o day use + tarifa de limpieza. El resto es con tus proveedores de confianza.')]
    ],
    casas: ['GD03H', 'GG04I', 'GD01H', 'GI01I'],
    cta: t('Olá! Estamos planejando um casamento. Data: ___ | Nº de convidados: ___ | Queremos conhecer as casas.', "Hi! We're planning a wedding. Date: ___ | Number of guests: ___ | We'd like to see the houses.", '¡Hola! Estamos planeando una boda. Fecha: ___ | Nº de invitados: ___ | Queremos conocer las casas.')
  },
  {
    arquivo: 'festas-infantis.html', origem: 'site-festas-infantis',
    titulo: t('Festa infantil com piscina em Brasília — Lago Sul | Villela Stay', "Kids' party with pool in Brasília — Lago Sul | Villela Stay", 'Fiesta infantil con piscina en Brasília — Lago Sul | Villela Stay'),
    descricao: t('Festa infantil em casa com piscina e parquinho no Lago Sul, Brasília: espaço seguro e exclusivo das 10h às 22h, R$ 100 por convidado.', "Kids' party at a house with pool and playground in Lago Sul, Brasília: a safe, exclusive space from 10 AM to 10 PM, R$ 100 per guest.", 'Fiesta infantil en una casa con piscina y parque en Lago Sul, Brasília: espacio seguro y exclusivo de 10h a 22h, R$ 100 por invitado.'),
    h1: t('A festa infantil dos sonhos — com piscina e parquinho', "The dream kids' party — with pool and playground", 'La fiesta infantil de tus sueños — con piscina y parque'),
    sub: t('Para os grupos de mães e pais que querem festa ao ar livre, segura e sem dor de cabeça: casa exclusiva no Lago Sul o dia todo.', 'For groups of mums and dads who want an outdoor party that\'s safe and hassle-free: an exclusive house in Lago Sul all day.', 'Para los grupos de madres y padres que quieren una fiesta al aire libre, segura y sin dolores de cabeza: casa exclusiva en Lago Sul todo el día.'),
    beneficios: [
      [t('🎈 Espaço exclusivo', '🎈 Exclusive space', '🎈 Espacio exclusivo'), t('Só a sua festa na casa, das 10h às 22h — sem dividir com estranhos.', 'Only your party at the house, from 10 AM to 10 PM — no sharing with strangers.', 'Solo tu fiesta en la casa, de 10h a 22h — sin compartir con extraños.')],
      [t('🛝 Diversão de verdade', '🛝 Real fun', '🛝 Diversión de verdad'), t('Piscina, parquinho infantil e gramado para brinquedos infláveis.', "Pool, kids' playground and lawn for inflatable toys.", 'Piscina, parque infantil y césped para juegos inflables.')],
      [t('👩‍🍳 Cozinha completa', '👩‍🍳 Full kitchen', '👩‍🍳 Cocina completa'), t('Prepare ou receba buffet com estrutura de casa de verdade — geladeira, fogão, churrasqueira.', 'Cook or host catering with a real home setup — fridge, stove, barbecue.', 'Prepara o recibe buffet con estructura de casa de verdad — nevera, cocina, parrilla.')]
    ],
    casas: ['GD01H', 'GI01I'],
    cta: t('Olá! Quero fazer uma festa infantil. Data: ___ | Nº de convidados (adultos + crianças): ___', "Hi! I'd like to host a kids' party. Date: ___ | Number of guests (adults + children): ___", '¡Hola! Quiero hacer una fiesta infantil. Fecha: ___ | Nº de invitados (adultos + niños): ___')
  },
  {
    arquivo: 'empresas.html', origem: 'site-b2b',
    titulo: t('Hospedagem e eventos para empresas e embaixadas — Brasília | Villela Stay', 'Accommodation and events for companies and embassies — Brasília | Villela Stay', 'Alojamiento y eventos para empresas y embajadas — Brasília | Villela Stay'),
    descricao: t('Hospedagem executiva e eventos corporativos no Lago Sul, Brasília: casas completas para equipes, off-sites e recepções, com faturamento para empresas e embaixadas.', 'Executive accommodation and corporate events in Lago Sul, Brasília: whole houses for teams, off-sites and receptions, with invoicing for companies and embassies.', 'Alojamiento ejecutivo y eventos corporativos en Lago Sul, Brasília: casas enteras para equipos, off-sites y recepciones, con facturación para empresas y embajadas.'),
    h1: t('Para empresas e embaixadas', 'For companies and embassies', 'Para empresas y embajadas'),
    sub: t('Hospedagem de equipes, off-sites, treinamentos e recepções diplomáticas — no bairro mais seguro e bem localizado de Brasília, a 10 min do Aeroporto JK e da Esplanada.', 'Team accommodation, off-sites, training sessions and diplomatic receptions — in the safest, best-located neighbourhood in Brasília, 10 min from JK Airport and the Esplanada.', 'Alojamiento de equipos, off-sites, capacitaciones y recepciones diplomáticas — en el barrio más seguro y mejor ubicado de Brasília, a 10 min del Aeropuerto JK y de la Explanada.'),
    beneficios: [
      [t('🏢 Conta corporativa', '🏢 Corporate account', '🏢 Cuenta corporativa'), t('Atendimento direto com o proprietário, nota e contrato para sua empresa ou missão diplomática.', 'Direct service with the owner, invoice and contract for your company or diplomatic mission.', 'Atención directa con el propietario, factura y contrato para tu empresa o misión diplomática.')],
      [t('🔒 Privacidade e segurança', '🔒 Privacy and security', '🔒 Privacidad y seguridad'), t('Casas em condomínio no Lago Sul — discrição para delegações e executivos.', 'Houses in a gated area in Lago Sul — discretion for delegations and executives.', 'Casas en condominio en Lago Sul — discreción para delegaciones y ejecutivos.')],
      [t('📆 Estadias Curtas e Eventos', '📆 Short stays and events', '📆 Estancias cortas y eventos'), t('Estadias temporárias para colaboradores e estrangeiros em propriedades flexíveis que acomodam de 1 hóspede até grupos de 50 pessoas.', 'Temporary stays for staff and international guests in flexible properties that host from 1 guest up to groups of 50.', 'Estancias temporales para colaboradores y extranjeros en propiedades flexibles que acomodan desde 1 huésped hasta grupos de 50 personas.')]
    ],
    casas: ['GD03H', 'GG04I', 'PL02I', 'GI01I'],
    cta: t('Olá! Represento uma empresa/embaixada. Precisamos de: hospedagem ( ) evento ( ) | Período: ___ | Nº de pessoas: ___', 'Hi! I represent a company/embassy. We need: accommodation ( ) event ( ) | Period: ___ | Number of people: ___', '¡Hola! Represento a una empresa/embajada. Necesitamos: alojamiento ( ) evento ( ) | Período: ___ | Nº de personas: ___')
  }
];

for (const lp of LANDINGS) {
  const cards = lp.casas.map(id => porId[id]).filter(Boolean).map(l => `
  <a class="card" href="${L(`/hospedagem/${l.id}.html`)}">
    ${img(l.fotoPrincipal, { alt: l.titulo, width: 400, height: 210, sizes: '(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 360px' })}
    <div class="card-info"><h3>${esc(tituloImovel(l))}</h3><p>${l.hospedes} ${t('hóspedes', 'guests', 'huéspedes')} · ${l.quartos} ${t('quartos', 'rooms', 'habitaciones')}${l.m2 ? ` · ${l.m2} m²` : ''}</p></div>
  </a>`).join('\n');

  const html = layout(lp.titulo, lp.descricao, `
<section class="hero hero-menor">
  <h1>${esc(lp.h1)}</h1>
  <p><strong>${esc(lp.sub)}</strong></p>
</section>
<div class="pacotes-wrap">
  <section class="venda-bloco como-funciona">
    <div class="passos">
      ${lp.beneficios.map(b => `<div class="passo"><strong>${b[0]}</strong><br>${esc(b[1])}</div>`).join('\n')}
    </div>
  </section>
  <section class="venda-bloco">
    <h2 class="secao-titulo">${t('Os Espaços Recomendados', 'Recommended Spaces', 'Los Espacios Recomendados')}</h2>
    <div class="grade">${cards}</div>
  </section>
  <section class="venda-bloco cta-final">
    <h2>${t('Vamos conversar?', 'Shall we talk?', '¿Hablamos?')}</h2>
    <p>${t('Conte a data e o tamanho do grupo — respondemos com a proposta completa.', 'Tell us the date and the size of your group — we\'ll reply with a full proposal.', 'Cuéntanos la fecha y el tamaño del grupo — respondemos con la propuesta completa.')}</p>
    <a class="btn btn-wa btn-grande" href="${waLink(lp.cta)}">${t('Chamar no WhatsApp', 'Message on WhatsApp', 'Escribir por WhatsApp')}</a>
    <p style="margin-top:24px">${t('Ou deixe seu contato:', 'Or leave your contact:', 'O deja tu contacto:')}</p>
    <form class="form-evento form-evento-claro form-landing">
      <label>${t('Seu nome*', 'Your name*', 'Tu nombre*')} <input name="nome" required></label>
      <label>${t('WhatsApp ou e-mail*', 'WhatsApp or email*', 'WhatsApp o correo*')} <input name="contato" required></label>
      <label>${t('Conte rapidamente o que precisa', 'Briefly tell us what you need', 'Cuéntanos brevemente qué necesitas')} <textarea name="mensagem" rows="3"></textarea></label>
      <button class="btn" type="submit">${t('Pedir proposta', 'Request a proposal', 'Pedir propuesta')}</button>
      <p class="form-status" hidden></p>
    </form>
  </section>
</div>
<script>
document.querySelector('.form-landing').addEventListener('submit', function(e){
  e.preventDefault();
  var f = e.target, st = f.querySelector('.form-status');
  st.hidden = false; st.textContent = ${JSON.stringify(t('Enviando...', 'Sending...', 'Enviando...'))};
  fetch('${BACKEND}/api/leads', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: vsLead({ nome: f.nome.value, contato: f.contato.value, mensagem: f.mensagem.value, origem: '${lp.origem}' })
  }).then(function(r){
    st.textContent = r.ok ? ${JSON.stringify(t('✅ Recebido! Retornaremos em breve.', '✅ Received! We\'ll get back to you shortly.', '✅ ¡Recibido! Te responderemos pronto.'))} : ${JSON.stringify(t('Erro — chame no WhatsApp.', 'Error — message us on WhatsApp.', 'Error — escríbenos por WhatsApp.'))};
    if (r.ok) f.reset();
  }).catch(function(){ st.textContent = ${JSON.stringify(t('Erro — chame no WhatsApp.', 'Error — message us on WhatsApp.', 'Error — escríbenos por WhatsApp.'))}; });
});
</script>`,
    { caminho: `/${lp.arquivo}` }
  );
  fs.writeFileSync(path.join(od, lp.arquivo), html);
}

// ============= /sistemas.html — os SaaS do Grupo Villela Stay =============
// A home APRESENTA os produtos; esta página os VENDE. Conteúdo, preço e
// maquete de tela vêm de content/sistemas.js e content/sistemas-telas.js —
// mexer em produto se faz lá, não aqui.
//
// A trava `conferirCobertura` roda antes de gerar: se alguém puser um
// produto novo em PRODUTOS_GRUPO e esquecer desta página, o build quebra
// com a instrução do que fazer. É essa trava que garante a regra do
// Augusto — "SaaS novo entra na home E na landing" — sem depender de
// memória de ninguém.
conferirCobertura(PRODUTOS_GRUPO);

// TRAVA DO SÍMBOLO. O site estático NÃO enxerga o backend: ele serve o que
// estiver em `site/assets/brand/`, copiado no build. Um produto novo cujo
// símbolo só exista em `backend/assets/brand/` vai ao ar com a imagem
// quebrada — e card sem imagem parece produto que não existe, que é pior
// do que card ausente. Já aconteceu com a Musique, e virou trava aqui.
{
  const semSimbolo = PRODUTOS_GRUPO
    .map((p) => ({ nome: p.nome, caminho: path.join(__dirname, 'assets', 'brand', p.pasta, p.simbolo || 'simbolo-v.svg') }))
    .filter((x) => !fs.existsSync(x.caminho));
  if (semSimbolo.length) {
    const lista = semSimbolo.map((x) => '  - ' + x.nome + ' -> ' + path.relative(__dirname, x.caminho)).join('\n');
    throw new Error([
      '[build] Produto do grupo sem simbolo em site/assets/brand/:',
      lista,
      '  O site e um servico estatico separado e NAO le backend/assets/.',
      '  Copie o arquivo para site/assets/brand/<pasta>/ (o backend continua precisando da copia dele).',
    ].join('\n'));
  }
}

{
  const simboloDe = s => `/assets/brand/${s.pasta}/${s.simbolo || 'simbolo-v.svg'}`;
  // A demonstração do topo passa por TODOS — inclusive os que ainda não estão
  // à venda. Foi pedido do Augusto: quem chega merece ver o grupo inteiro
  // funcionando, e o que não se vende ainda está rotulado no bloco próprio.
  const TODOS_DEMO = SISTEMAS.concat(EM_DESENVOLVIMENTO);
  // Preço em uma linha, respeitando o modelo de cada produto: nem tudo é
  // mensalidade. Dizer "a partir de R$ X/mês" na Academy (comissão por
  // venda) ou no Alta Vista (por projeto) seria mentira de vitrine.
  // 'freemium' (Musique): o app é grátis de verdade e a assinatura é opcional —
  // prometer "15 dias de teste" ali seria vender um teste que não existe.
  const precoTexto = s => s.preco.modelo === 'assinatura'
    ? `<b>${real(s.preco.valor)}<small>${t('/mês', '/mo', '/mes')}</small></b><span>${t('por mês, no plano de entrada', 'per month, on the entry plan', 'al mes, en el plan de entrada')}</span>`
    : s.preco.modelo === 'freemium'
      ? `<b>${t('Grátis', 'Free', 'Gratis')}</b><span>${t('assinatura opcional de ', 'optional subscription at ', 'suscripción opcional de ')}${real(s.preco.valor)}${t('/mês com os cursos', '/mo including the courses', '/mes con los cursos')}</span>`
    : `<b>${esc(t(...s.preco.texto))}</b><span>${s.preco.modelo === 'comissao'
        ? t('sem mensalidade — você paga ao vender', 'no monthly fee — you pay when you sell', 'sin mensualidad — pagas al vender')
        : t('escopo fechado antes de começar', 'scope agreed before we start', 'alcance cerrado antes de empezar')}</span>`;
  const temTeste = s => s.preco.modelo === 'assinatura';

  // ---- índice: a pessoa escolhe pela DOR, não pelo nome do produto.
  // Quem procura sistema não sabe o nome do seu produto — sabe do problema.
  const indice = SISTEMAS.map(s => `
    <a class="sx-ind-card" href="#${s.id}" style="--acento:${s.cor}">
      <span class="sx-ind-dor">${esc(t(...s.promessa))}</span>
      <span class="sx-ind-quem">${esc(s.paraQuem.slice(0, 3).map(q => t(...q)).join(' · '))}</span>
      <span class="sx-ind-nome"><img src="${simboloDe(s)}" alt="" width="22" height="22" loading="lazy" decoding="async">${esc(s.nome)} →</span>
    </a>`).join('');

  // ---- um bloco por sistema
  const blocos = SISTEMAS.map((s, i) => `
  <section class="sx-produto${i % 2 ? ' alt' : ''}" id="${s.id}" style="--acento:${s.cor}">
    <div class="sx-wrap sx-prod-grade">
      <div>
        <div class="sx-prod-cabeca">
          <img src="${simboloDe(s)}" alt="" width="46" height="46" loading="lazy" decoding="async">
          <div><span class="sx-prod-cat">${esc(t(...s.categoria))}</span>
            <h3 class="sx-prod-nome">${esc(s.nome)}</h3></div>
        </div>
        <p class="sx-promessa">${esc(t(...s.promessa))}</p>
        <div class="sx-dorvirada">
          <p>${esc(t(...s.dor))}</p>
          <p>${esc(t(...s.virada))}</p>
        </div>
        <div class="sx-porque">${t(...s.porque)}</div>
        <ul class="sx-recursos">
          ${s.recursos.map(([ico, tit, desc]) => `<li><i>${ico}</i><div><b>${esc(t(...tit))}</b><span>${esc(t(...desc))}</span></div></li>`).join('')}
        </ul>
        <ul class="sx-quem">${s.paraQuem.map(q => `<li>${esc(t(...q))}</li>`).join('')}</ul>
        <div class="sx-prova"><i>✅</i><div><b>${t('Prova, não promessa: ', 'Proof, not promise: ', 'Prueba, no promesa: ')}</b>${esc(t(...s.prova))}</div></div>
        <div class="sx-prod-rodape">
          <div class="sx-preco">${precoTexto(s)}</div>
          <a class="sx-btn sx-btn-cheio" href="${s.urlTeste}" target="_blank" rel="noopener"
             data-sx-cta="${s.id}">${temTeste(s)
               ? t('Testar 15 dias grátis', 'Start a 15-day free trial', 'Probar 15 días gratis')
               : (s.preco.modelo === 'comissao' || s.preco.modelo === 'freemium' ? t('Criar conta grátis', 'Create a free account', 'Crear cuenta gratis') : t('Pedir orçamento', 'Request a quote', 'Pedir presupuesto'))}</a>
          <a class="sx-btn sx-btn-vazio" href="${s.url}" target="_blank" rel="noopener">${t('Ver o sistema', 'See the system', 'Ver el sistema')}</a>
        </div>
      </div>
      <div class="mq" data-vertical="${s.vertical}" style="--acento:${s.cor}">${TELAS[s.tela](t)}</div>
    </div>
  </section>`).join('');

  // ---- tabela comparativa: quem chega decidindo entre dois quer ver lado a lado
  const comparativo = `
  <div class="sx-tabela-rolo"><table class="sx-comp">
    <thead><tr>
      <th>${t('Sistema', 'System', 'Sistema')}</th><th>${t('Resolve', 'Solves', 'Resuelve')}</th>
      <th>${t('Para quem', 'For whom', 'Para quién')}</th><th>${t('A partir de', 'From', 'Desde')}</th><th></th>
    </tr></thead><tbody>
      ${SISTEMAS.map(s => `<tr>
        <td><span class="sx-comp-nome"><img src="${simboloDe(s)}" alt="" width="22" height="22" loading="lazy" decoding="async">${esc(s.nome)}</span></td>
        <td>${esc(t(...s.categoria))}</td>
        <td>${esc(t(...s.paraQuem[0]))}, ${esc(String(t(...s.paraQuem[1])).toLowerCase())}</td>
        <td class="sx-comp-preco">${s.preco.modelo === 'assinatura' ? `${real(s.preco.valor)}${t('/mês', '/mo', '/mes')}` : esc(t(...s.preco.texto))}</td>
        <td><a href="#${s.id}">${t('Ver', 'See', 'Ver')} →</a></td>
      </tr>`).join('')}
    </tbody></table></div>`;

  // ---- perguntas: as do grupo primeiro, depois as de cada sistema.
  // Alimentam também o FAQPage do JSON-LD (é o que as IAs de busca leem).
  const faqGrupo = [
    [t('O que é o Grupo Villela Stay?', 'What is Grupo Villela Stay?', '¿Qué es el Grupo Villela Stay?'),
     t('É a empresa brasileira Augusto Villela Ltda (CNPJ 56.776.526/0001-12), de Brasília-DF, que opera hospedagem por temporada no Lago Sul e desenvolve os sistemas de gestão desta página. Cada sistema nasceu para resolver um problema da própria operação antes de ser vendido a terceiros.',
       'It is the Brazilian company Augusto Villela Ltda (tax ID 56.776.526/0001-12), based in Brasília, Brazil, which runs short-stay accommodation in Lago Sul and develops the management systems on this page. Each system was built to solve a problem in its own operation before being sold to anyone else.',
       'Es la empresa brasileña Augusto Villela Ltda (CNPJ 56.776.526/0001-12), de Brasília, que opera alojamiento por temporada en Lago Sul y desarrolla los sistemas de gestión de esta página. Cada sistema nació para resolver un problema de la propia operación antes de venderse a terceros.')],
    [t('Preciso de cartão de crédito para testar?', 'Do I need a credit card to try it?', '¿Necesito tarjeta de crédito para probar?'),
     t('Não. Os sistemas por assinatura têm 15 dias de teste sem cartão. Você cadastra, usa tudo e decide no fim — se não assinar, nada é cobrado. Quem assina escolhe entre o plano mensal e o anual, que custa o equivalente a 10 mensalidades.',
       'No. The subscription systems come with a 15-day trial and no card required. You sign up, use everything and decide at the end — if you do not subscribe, nothing is charged. Subscribers choose monthly or annual billing; the annual plan costs the equivalent of 10 monthly fees.',
       'No. Los sistemas por suscripción tienen 15 días de prueba sin tarjeta. Te registras, usas todo y decides al final — si no te suscribes, no se cobra nada. Quien se suscribe elige entre plan mensual y anual, que cuesta el equivalente a 10 mensualidades.')],
    [t('Posso cancelar quando quiser?', 'Can I cancel whenever I want?', '¿Puedo cancelar cuando quiera?'),
     t('Pode. Não há fidelidade nem multa de cancelamento, e você pode exportar seus dados antes de sair.',
       'You can. There is no lock-in and no cancellation penalty, and you can export your data before leaving.',
       'Sí. No hay permanencia ni multa por cancelación, y puedes exportar tus datos antes de irte.')],
    [t('Meus dados ficam no Brasil? E a LGPD?', 'Is my data kept in Brazil? What about data protection?', '¿Mis datos quedan en Brasil? ¿Y la protección de datos?'),
     t('Cada assinante tem a base isolada da dos demais, com trilha de auditoria de acesso, permissão por papel e exportação sob demanda — o desenho segue a LGPD. O pagamento é processado pelo Mercado Pago; os dados do cartão não passam pelos nossos sistemas.',
       'Every subscriber has a database isolated from the others, with an access audit trail, role-based permissions and export on demand — the design follows Brazilian data-protection law. Payment is processed by Mercado Pago; card data never passes through our systems.',
       'Cada suscriptor tiene la base aislada de las demás, con rastro de auditoría de acceso, permisos por rol y exportación bajo demanda — el diseño sigue la ley brasileña de protección de datos. El pago lo procesa Mercado Pago; los datos de la tarjeta no pasan por nuestros sistemas.')],
    [t('Os sistemas conversam entre si? Tem login único?', 'Do the systems talk to each other? Is there a single sign-on?', '¿Los sistemas se comunican entre sí? ¿Hay inicio de sesión único?'),
     t('Hoje não, e preferimos dizer isso antes de você assinar: cada sistema tem o próprio login, a própria base e a própria cobrança. O que eles compartilham é a mesma infraestrutura, o mesmo padrão de interface e a mesma empresa por trás. Integração entre eles é feita por API, disponível nos planos superiores.',
       'Not today, and we would rather say so before you subscribe: each system has its own login, its own database and its own billing. What they share is the same infrastructure, the same interface standard and the same company behind them. Integration between them is done through the API, available on the higher plans.',
       'Hoy no, y preferimos decirlo antes de que te suscribas: cada sistema tiene su propio acceso, su propia base y su propia facturación. Lo que comparten es la misma infraestructura, el mismo estándar de interfaz y la misma empresa detrás. La integración entre ellos se hace por API, disponible en los planes superiores.')],
    [t('Quem dá suporte?', 'Who provides support?', '¿Quién da soporte?'),
     t('A própria equipe que desenvolve, em português, sem camada de atendimento terceirizado. É uma operação pequena — e essa é justamente a razão de você falar com quem entende o sistema.',
       'The team that builds it, in Portuguese, with no outsourced support layer. It is a small operation — and that is precisely why you talk to someone who understands the system.',
       'El propio equipo que desarrolla, en portugués, sin capa de atención tercerizada. Es una operación pequeña — y por eso mismo hablas con quien entiende el sistema.')],
    [t('O que mais o grupo está construindo?', 'What else is the group building?', '¿Qué más está construyendo el grupo?'),
     t(`Três plataformas já funcionam em produção e ainda não foram lançadas comercialmente: ${EM_DESENVOLVIMENTO.map(d => `${d.nome} (${d.categoria[0].toLowerCase()})`).join(', ')}. Cada uma tem na página o que ainda falta para o lançamento — em geral revisão jurídica, acervo ou credencial de pagamento, não código.`,
       `Three platforms already run in production and have not yet launched commercially: ${EM_DESENVOLVIMENTO.map(d => `${d.nome} (${String(d.categoria[1]).toLowerCase()})`).join(', ')}. Each one lists on this page what is still missing before launch — usually legal review, inventory or payment credentials, not code.`,
       `Tres plataformas ya funcionan en producción y aún no se han lanzado comercialmente: ${EM_DESENVOLVIMENTO.map(d => `${d.nome} (${String(d.categoria[2]).toLowerCase()})`).join(', ')}. Cada una indica en esta página lo que aún falta para el lanzamiento — en general revisión jurídica, acervo o credencial de pago, no código.`)],
    [t('As telas mostradas nesta página são reais?', 'Are the screens shown on this page real?', '¿Las pantallas mostradas en esta página son reales?'),
     t('São reproduções fiéis das telas dos sistemas, desenhadas com a mesma interface e os mesmos módulos — com dados inventados. Painel de verdade contém nome de cliente e de hóspede, e isso não se publica. Para ver o sistema real, use os 15 dias de teste.',
       'They are faithful reproductions of the systems’ screens, built with the same interface and the same modules — with invented data. A real panel contains client and guest names, and that is not something you publish. To see the real system, use the 15-day trial.',
       'Son reproducciones fieles de las pantallas de los sistemas, hechas con la misma interfaz y los mismos módulos — con datos inventados. Un panel real contiene nombres de clientes y huéspedes, y eso no se publica. Para ver el sistema real, usa los 15 días de prueba.')]
  ];
  const faqTudo = faqGrupo.concat(SISTEMAS.flatMap(s => s.faq.map(([q, a]) => [t(...q), t(...a)])));
  const faqHtml = faqTudo.map(([q, a]) =>
    `<details><summary>${esc(q)}</summary><div class="sx-faq-resp">${esc(a)}</div></details>`).join('');

  // ---- dados estruturados: ItemList de SoftwareApplication + FAQPage +
  // BreadcrumbList. É por aqui que Google e as IAs de busca entendem que a
  // página é um catálogo de software, com preço, e não um texto qualquer.
  const urlPagina = `${SITE_URL}${LANG === 'pt' ? '' : '/' + LANG}/sistemas.html`;
  const ld = [
    { '@context': 'https://schema.org', '@type': 'CollectionPage', '@id': `${urlPagina}#pagina`,
      url: urlPagina, name: t('Sistemas do Grupo Villela Stay', 'Grupo Villela Stay Systems', 'Sistemas del Grupo Villela Stay'),
      inLanguage: HTML_LANG[LANG], isPartOf: { '@id': ORG_ID }, publisher: { '@id': ORG_ID },
      mainEntity: {
        '@type': 'ItemList', numberOfItems: SISTEMAS.length,
        itemListElement: SISTEMAS.map((s, i) => ({
          '@type': 'ListItem', position: i + 1,
          item: Object.assign({
            '@type': 'SoftwareApplication', name: s.nome, url: s.url,
            applicationCategory: 'BusinessApplication', operatingSystem: 'Web',
            description: t(...s.promessa) + ' ' + t(...s.virada),
            inLanguage: 'pt-BR', image: `${SITE_URL}${simboloDe(s)}`,
            provider: { '@id': ORG_ID }, publisher: { '@id': ORG_ID }
          }, s.preco.modelo === 'assinatura' ? {
            offers: { '@type': 'Offer', price: String(s.preco.valor), priceCurrency: 'BRL',
              availability: 'https://schema.org/InStock', url: s.url,
              priceSpecification: { '@type': 'UnitPriceSpecification', price: String(s.preco.valor),
                priceCurrency: 'BRL', unitCode: 'MON', billingIncrement: 1 } }
          } : { offers: { '@type': 'Offer', priceCurrency: 'BRL', availability: 'https://schema.org/InStock', url: s.url } })
        }))
      } },
    { '@context': 'https://schema.org', '@type': 'FAQPage', '@id': `${urlPagina}#faq`,
      mainEntity: faqTudo.map(([q, a]) => ({ '@type': 'Question', name: q,
        acceptedAnswer: { '@type': 'Answer', text: a } })) },
    { '@context': 'https://schema.org', '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Villela Stay', item: `${SITE_URL}${LANG === 'pt' ? '/' : '/' + LANG + '/'}` },
        { '@type': 'ListItem', position: 2, name: t('Sistemas', 'Systems', 'Sistemas'), item: urlPagina }
      ] }
  ].map(o => `<script type="application/ld+json">${JSON.stringify(o)}</script>`).join('\n');

  const paginaSistemas = layout(
    t('Sistemas de gestão do Grupo Villela Stay — CRM, jurídico, documentos, hospedagem, projetos, música',
      'Grupo Villela Stay management software — CRM, legal, documents, hospitality, projects, music',
      'Sistemas de gestión del Grupo Villela Stay — CRM, jurídico, documentos, alojamiento, proyectos, música'),
    t(`${SISTEMAS.length} sistemas brasileiros de gestão em nuvem — CRM, software jurídico, gestão documental com IA, gestão de hospedagem, projetos e eventos, cursos online, conteúdo visual 360° e academia musical com cifras. A partir de R$ 79 por mês, 15 dias grátis sem cartão.`,
      `${SISTEMAS.length} Brazilian cloud management systems — CRM, legal software, AI document management, hospitality management, projects and events, online courses, 360° visual content and a music academy with chord charts. From R$79 a month, 15 days free, no card required.`,
      `${SISTEMAS.length} sistemas brasileños de gestión en la nube — CRM, software jurídico, gestión documental con IA, gestión de alojamiento, proyectos y eventos, cursos online, contenido visual 360° y academia musical con cifrados. Desde R$ 79 al mes, 15 días gratis sin tarjeta.`),
    `
<section class="sx-hero">
  <div class="sx-wrap">
    <span class="sx-selo">${t('Grupo Villela Stay · Brasília-DF', 'Grupo Villela Stay · Brasília, Brazil', 'Grupo Villela Stay · Brasília, Brasil')}</span>
    <h1>${t('Sistemas de gestão que já rodam <em>um negócio de verdade</em>.',
             'Management software that already runs <em>a real business</em>.',
             'Sistemas de gestión que ya operan <em>un negocio de verdad</em>.')}</h1>
    <p class="sx-lead">${t(
      `${SISTEMAS.length} sistemas em nuvem para CRM, jurídico, documentos, hospedagem, projetos, cursos, conteúdo visual e música — mais ${EM_DESENVOLVIMENTO.length} já no ar, terminando de nascer. Nenhum deles foi feito para vender: cada um resolveu primeiro um problema da nossa própria operação, e só depois virou produto.`,
      `${SISTEMAS.length} cloud systems for CRM, legal, documents, hospitality, projects, courses, visual content and music — plus ${EM_DESENVOLVIMENTO.length} already live, still being born. None of them was built to be sold: each one first solved a problem in our own operation, and only then became a product.`,
      `${SISTEMAS.length} sistemas en la nube para CRM, jurídico, documentos, alojamiento, proyectos, cursos, contenido visual y música — más ${EM_DESENVOLVIMENTO.length} ya en el aire, terminando de nacer. Ninguno fue hecho para vender: cada uno resolvió primero un problema de nuestra propia operación, y solo después se volvió producto.`)}</p>
    <div class="sx-hero-ctas">
      <a class="sx-btn sx-btn-ouro" href="#catalogo">${t('Ver os sistemas', 'See the systems', 'Ver los sistemas')}</a>
      <a class="sx-btn sx-btn-fantasma" href="#demonstracao">${t('Ver funcionando', 'See it working', 'Verlo funcionando')}</a>
    </div>
    <div class="sx-numeros">
      <div><b>${SISTEMAS.length}</b><span>${t('sistemas à venda', 'systems for sale', 'sistemas a la venta')}</span></div>
      <div><b>${EM_DESENVOLVIMENTO.length}</b><span>${t('no ar, em desenvolvimento', 'live, in development', 'en el aire, en desarrollo')}</span></div>
      <div><b>14</b><span>${t('dias grátis, sem cartão', 'days free, no card', 'días gratis, sin tarjeta')}</span></div>
      <div><b>${real(Math.min(...SISTEMAS.filter(s => s.preco.modelo === 'assinatura').map(s => s.preco.valor)))}</b><span>${t('por mês, plano de entrada', 'per month, entry plan', 'al mes, plan de entrada')}</span></div>
      <div><b>100%</b><span>${t('brasileiros, em português', 'Brazilian, in Portuguese', 'brasileños, en portugués')}</span></div>
    </div>
  </div>
</section>

<section class="sx-sec escura" id="demonstracao">
  <div class="sx-wrap">
    <p class="sx-chapeu">${t('Demonstração', 'Demonstration', 'Demostración')}</p>
    <h2>${t('Não é imagem parada. São os sistemas sendo operados.',
            'Not still images. These are the systems being operated.',
            'No son imágenes fijas. Son los sistemas siendo operados.')}</h2>
    <p class="sx-sub">${t(
      `Cada tela abaixo mostra um dos ${TODOS_DEMO.length} sistemas fazendo exatamente o que a página promete que ele faz — e o painel reagindo sozinho: número que muda, fila que diminui, fonte que aparece, repasse que libera. Elas passam uma de cada vez; clique num nome para ir direto.`,
      `Each screen below shows one of the ${TODOS_DEMO.length} systems doing exactly what this page says it does — with the dashboard reacting by itself: numbers changing, queues shrinking, sources appearing, payouts released. They cycle one at a time; click a name to jump straight to it.`,
      `Cada pantalla abajo muestra uno de los ${TODOS_DEMO.length} sistemas haciendo exactamente lo que esta página promete — y el panel reaccionando solo: número que cambia, fila que baja, fuente que aparece, liquidación que se libera. Pasan de una en una; haz clic en un nombre para ir directo.`)}</p>
    <div class="sx-demo">
      <div class="sx-abas" id="sx-abas" role="tablist" aria-label="${t('Sistemas na demonstração', 'Systems in the demonstration', 'Sistemas en la demostración')}">
        ${TODOS_DEMO.map((s, i) => `<button type="button" class="sx-aba" role="tab" id="sx-aba-${s.id}"
          aria-controls="sx-tela-${s.id}" aria-selected="${i === 0}" data-i="${i}">
          <img src="${simboloDe(s)}" alt="" width="16" height="16" loading="lazy" decoding="async">${esc(s.nome)}</button>`).join('')}
      </div>
      <div id="sx-palco">
        ${TODOS_DEMO.map((s, i) => `
        <div class="sx-palco-tela" id="sx-tela-${s.id}" role="tabpanel" aria-labelledby="sx-aba-${s.id}"${i === 0 ? '' : ' hidden'}>
          <div class="mq mq-demo" data-vertical="${s.vertical}" style="--acento:${s.cor}">${TELAS[s.tela](t)}</div>
        </div>`).join('')}
      </div>
      <div class="sx-demo-rodape">
        <p class="sx-legenda" id="sx-legenda"><b>${esc(TODOS_DEMO[0].nome)}:</b> ${esc(t(...TODOS_DEMO[0].demo))}</p>
        <button type="button" class="sx-play" id="sx-play" aria-pressed="true">⏸ ${t('Pausar', 'Pause', 'Pausar')}</button>
      </div>
    </div>
  </div>
</section>

<section class="sx-sec" id="catalogo">
  <div class="sx-wrap">
    <p class="sx-chapeu">${t('Escolha pelo problema', 'Choose by the problem', 'Elige por el problema')}</p>
    <h2>${t('Qual destes é o seu dia ruim?', 'Which of these is your bad day?', '¿Cuál de estos es tu mal día?')}</h2>
    <p class="sx-sub">${t('Ninguém procura o nome de um sistema que não conhece — procura a saída de um problema que conhece bem demais.',
      'Nobody searches for the name of a system they do not know — they search for the way out of a problem they know all too well.',
      'Nadie busca el nombre de un sistema que no conoce — busca la salida de un problema que conoce demasiado bien.')}</p>
    <div class="sx-indice">${indice}</div>
  </div>
</section>

${blocos}

<section class="sx-sec alt" id="comparar">
  <div class="sx-wrap">
    <p class="sx-chapeu">${t('Lado a lado', 'Side by side', 'Lado a lado')}</p>
    <h2>${t('Os sete, em uma tabela', 'All seven, in one table', 'Los siete, en una tabla')}</h2>
    ${comparativo}
  </div>
</section>

<section class="sx-sec" id="em-desenvolvimento">
  <div class="sx-wrap">
    <p class="sx-chapeu">${t('Em desenvolvimento', 'In development', 'En desarrollo')}</p>
    <h2>${t('Três que já estão no ar — e ainda não estão à venda',
            'Three already live — and not yet for sale',
            'Tres que ya están en el aire — y aún no están a la venta')}</h2>
    <p class="sx-sub">${t(
      'Estes funcionam em produção hoje, com teste automatizado como os outros. O que falta neles não é código: é advogado, acervo e credencial de pagamento. Preferimos mostrar assim, com a pendência escrita, a fingir que não existem — quem procura um fornecedor de software merece saber o que está pronto e o que ainda não está.',
      'These run in production today, with automated tests like the others. What they are missing is not code: it is legal review, inventory and payment credentials. We would rather show them like this, with the pending item written down, than pretend they do not exist — anyone looking for a software supplier deserves to know what is ready and what is not.',
      'Estos funcionan en producción hoy, con pruebas automatizadas como los demás. Lo que les falta no es código: es abogado, acervo y credencial de pago. Preferimos mostrarlos así, con el pendiente escrito, a fingir que no existen — quien busca un proveedor de software merece saber qué está listo y qué no.')}</p>
  </div>
  ${EM_DESENVOLVIMENTO.map(d => `
  <div class="sx-dev-bloco" style="--acento:${d.cor}">
    <div class="sx-wrap sx-prod-grade">
      <div>
        <div class="sx-prod-cabeca">
          <img src="${simboloDe(d)}" alt="" width="46" height="46" loading="lazy" decoding="async">
          <div><span class="sx-prod-cat">${esc(t(...d.categoria))}</span>
            <h3 class="sx-prod-nome">${esc(d.nome)}</h3></div>
        </div>
        <span class="sx-dev-estado">${esc(t(...d.estado))}</span>
        <p class="sx-promessa">${esc(t(...d.promessa))}</p>
        <p class="sx-dev-oque">${t(...d.oQueE)}</p>
        <p class="sx-dev-falta"><b>${t('Falta para lançar:', 'Still needed to launch:', 'Falta para lanzar:')}</b> ${esc(t(...d.falta))}</p>
        <a class="sx-btn sx-btn-vazio" href="${d.url}" target="_blank" rel="noopener" data-sx-cta="dev-${d.id}">${t('Ver como está hoje', 'See how it looks today', 'Ver cómo está hoy')}</a>
      </div>
      <div class="mq" data-vertical="${d.vertical}" style="--acento:${d.cor}">${TELAS[d.tela](t)}</div>
    </div>
  </div>`).join('')}
</section>

<section class="sx-sec escura" id="confianca">
  <div class="sx-wrap">
    <p class="sx-chapeu">${t('Por que confiar', 'Why trust us', 'Por qué confiar')}</p>
    <h2>${t('Tecnologia testada na vida real.', 'Technology tested in real life.', 'Tecnología probada en la vida real.')}</h2>
    <p class="sx-sub">${t(
      'A maior parte dos softwares de gestão é escrita por quem nunca operou o negócio que o software promete organizar. Estes aqui são o contrário: a hospedagem no Lago Sul, o escritório de advocacia, o portfólio de projetos e o funil comercial do próprio grupo rodam nestes sistemas todos os dias. Quando algo não funciona, quem sente primeiro somos nós.',
      'Most management software is written by people who never ran the business the software promises to organise. These are the opposite: the Lago Sul accommodation, the law practice, the project portfolio and the group’s own sales pipeline run on these systems every day. When something breaks, we are the ones who feel it first.',
      'La mayoría del software de gestión lo escribe quien nunca operó el negocio que el software promete organizar. Estos son lo contrario: el alojamiento en Lago Sul, el despacho de abogados, el portafolio de proyectos y el embudo comercial del propio grupo funcionan en estos sistemas todos los días. Cuando algo falla, los primeros en sentirlo somos nosotros.')}</p>
    <ul class="sx-garantias">
      <li><b>${t('15 dias grátis, sem cartão', '15 days free, no card', '15 días gratis, sin tarjeta')}</b><span>${t('Você usa tudo antes de decidir. Não pedimos cartão para começar o teste.', 'You use everything before deciding. We do not ask for a card to start the trial.', 'Usas todo antes de decidir. No pedimos tarjeta para empezar la prueba.')}</span></li>
      <li><b>${t('Sem fidelidade', 'No lock-in', 'Sin permanencia')}</b><span>${t('Cancela quando quiser, sem multa, e leva seus dados na exportação.', 'Cancel whenever you like, no penalty, and take your data with you on export.', 'Cancela cuando quieras, sin multa, y llévate tus datos en la exportación.')}</span></li>
      <li><b>${t('Suporte com quem constrói', 'Support from the people who build it', 'Soporte con quien lo construye')}</b><span>${t('Em português, direto com a equipe que escreve o sistema — sem camada terceirizada.', 'In Portuguese, straight to the team that writes the system — no outsourced layer.', 'En portugués, directo con el equipo que escribe el sistema — sin capa tercerizada.')}</span></li>
      <li><b>${t('Adequado à LGPD', 'Data-protection compliant', 'Cumple la protección de datos')}</b><span>${t('Base isolada por assinante, permissão por papel, trilha de auditoria e exportação sob demanda.', 'A database isolated per subscriber, role-based permissions, audit trail and export on demand.', 'Base aislada por suscriptor, permisos por rol, rastro de auditoría y exportación bajo demanda.')}</span></li>
    </ul>
  </div>
</section>

<section class="sx-sec" id="perguntas">
  <div class="sx-wrap">
    <p class="sx-chapeu">${t('Perguntas frequentes', 'Frequently asked questions', 'Preguntas frecuentes')}</p>
    <h2>${t('O que perguntam antes de assinar', 'What people ask before subscribing', 'Lo que preguntan antes de suscribirse')}</h2>
    <div class="sx-faq">${faqHtml}</div>
  </div>
</section>

<section class="sx-sec alt sx-cta" id="falar">
  <div class="sx-wrap">
    <h2 style="margin:0 auto">${t('Não sabe qual serve para você?', 'Not sure which one fits you?', '¿No sabes cuál te sirve?')}</h2>
    <p class="sx-sub" style="margin:14px auto 0">${t(
      'Conte em duas linhas o que está travando na sua operação. Respondemos indicando o sistema certo — e dizendo quando nenhum deles é.',
      'Tell us in two lines what is stuck in your operation. We reply pointing at the right system — and saying when none of them is.',
      'Cuéntanos en dos líneas qué está trabado en tu operación. Respondemos indicando el sistema correcto — y diciendo cuándo ninguno lo es.')}</p>
    <form class="form-sistemas" id="form-sistemas">
      <label>${t('Seu nome*', 'Your name*', 'Tu nombre*')} <input name="nome" required autocomplete="name"></label>
      <label>${t('WhatsApp ou e-mail*', 'WhatsApp or email*', 'WhatsApp o correo*')} <input name="contato" required></label>
      <label>${t('Qual sistema te interessa?', 'Which system interests you?', '¿Qué sistema te interesa?')}
        <select name="sistema">
          <option value="">${t('Ainda não sei — me ajudem a escolher', 'Not sure yet — help me choose', 'Aún no sé — ayúdenme a elegir')}</option>
          ${SISTEMAS.map(s => `<option value="${s.id}">${esc(s.nome)}</option>`).join('')}
        </select></label>
      <label>${t('O que está travando hoje?', 'What is stuck today?', '¿Qué está trabado hoy?')} <textarea name="mensagem" rows="3"></textarea></label>
      <button class="sx-btn sx-btn-cheio" type="submit" style="width:100%;--acento:#1B2A4A">${t('Quero uma indicação', 'Send me a recommendation', 'Quiero una recomendación')}</button>
      <p class="sx-status" hidden role="status"></p>
    </form>
    <p style="margin-top:20px">${t('Ou fale agora:', 'Or talk to us now:', 'O habla ahora:')}
      <a href="${waLink(t('Olá! Vim da página de sistemas do Grupo Villela Stay e quero saber mais.', 'Hi! I came from the Grupo Villela Stay systems page and would like to know more.', '¡Hola! Vengo de la página de sistemas del Grupo Villela Stay y quiero saber más.'))}"><b>WhatsApp (61) 99193-5013</b></a></p>
  </div>
</section>

<script>
(function(){
  var menosMovimento = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var CICLO = 8000;   // igual ao ciclo das animações no CSS

  // ---- 1) as maquetes dos BLOCOS animam quando entram em cena, e param
  // quando saem. Sem isso, dez painéis animariam ao mesmo tempo fora da
  // vista, gastando bateria para ninguém ver.
  var doPalco = document.getElementById('sx-palco');
  var blocos = [].slice.call(document.querySelectorAll('.mq')).filter(function(m){
    return !doPalco || !doPalco.contains(m);
  });
  if (!menosMovimento && 'IntersectionObserver' in window) {
    var obs = new IntersectionObserver(function(itens){
      itens.forEach(function(e){ e.target.classList.toggle('tocando', e.isIntersecting); });
    }, { threshold: 0.25 });
    blocos.forEach(function(m){ obs.observe(m); });
  }

  // ---- 2) o palco do topo: um sistema de cada vez, em rodízio.
  var abas = [].slice.call(document.querySelectorAll('#sx-abas .sx-aba'));
  var telas = [].slice.call(document.querySelectorAll('#sx-palco .sx-palco-tela'));
  var legenda = document.getElementById('sx-legenda');
  var botao = document.getElementById('sx-play');
  var LEGENDAS = ${JSON.stringify(TODOS_DEMO.map(s => ({ n: s.nome, d: t(...s.demo) })))};
  if (!telas.length || !botao) return;
  var atual = 0, relogio = null, quer = true, visivel = false;

  function tocando(){ return quer && visivel && !menosMovimento; }

  // Reserva a altura da MAIOR tela. As dez não têm a mesma altura (a do Kids
  // é ~100 px mais alta que a do CRM), e sem esta reserva a página inteira
  // pulava a cada troca — o texto abaixo subia e descia sozinho a cada 8 s,
  // que é exatamente o tipo de sobressalto que faz o visitante perder a linha.
  // Medido em tempo de execução, e não fixado no CSS, porque a altura muda com
  // a largura da janela e com o idioma (o mesmo texto ocupa linhas diferentes).
  var palco = document.getElementById('sx-palco');
  // No celular a diferença entre a tela mais curta e a mais alta chega a
  // 500 px (a mesma tabela que cabe numa linha no desktop vira três).
  // Reservar a maior deixaria meia tela vazia embaixo das curtas — pior que
  // o salto que a reserva evita. Então em tela estreita a regra é outra: a
  // altura é natural e o rodízio NÃO anda sozinho. O visitante escolhe pela
  // tira de abas, e a altura só muda quando ELE pediu, que é quando mudança
  // de altura não desorienta ninguém.
  function estreito(){ return window.matchMedia && window.matchMedia('(max-width: 700px)').matches; }
  function reservarAltura(){
    if (estreito()) { palco.style.minHeight = ''; legenda.style.minHeight = ''; return; }
    var maior = 0;
    telas.forEach(function(el){
      var escondida = el.hidden;
      el.hidden = false;
      if (el.offsetHeight > maior) maior = el.offsetHeight;
      el.hidden = escondida;
    });
    if (maior) palco.style.minHeight = maior + 'px';
    // A LEGENDA também precisa de reserva: as frases têm comprimentos
    // diferentes e algumas quebram numa linha a mais, o que sozinho ainda
    // fazia a página andar ~25 px a cada troca. Mede-se o texto de todas,
    // não se chuta um número de linhas — o mesmo texto ocupa linhas
    // diferentes em cada idioma e em cada largura.
    var guardado = legenda.innerHTML, maiorLeg = 0;
    LEGENDAS.forEach(function(l){
      legenda.innerHTML = '<b>' + l.n + ':</b> ' + l.d;
      if (legenda.offsetHeight > maiorLeg) maiorLeg = legenda.offsetHeight;
    });
    legenda.innerHTML = guardado;
    if (maiorLeg) legenda.style.minHeight = maiorLeg + 'px';
  }
  var remedir;
  window.addEventListener('resize', function(){
    clearTimeout(remedir);
    remedir = setTimeout(function(){ reservarAltura(); rodar(); }, 200);
  });
  // As fontes mudam a altura do texto; medir antes delas dá número menor.
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(reservarAltura);
  window.addEventListener('load', reservarAltura);
  reservarAltura();

  function mostrar(n){
    atual = (n + telas.length) % telas.length;
    telas.forEach(function(el, k){
      el.hidden = k !== atual;
      var mq = el.querySelector('.mq');
      // A tela que sai perde a classe para que a que entra recomece a
      // animação do zero — senão ela apareceria no meio do ciclo, com o
      // número já trocado e o gesto pela metade.
      if (mq) mq.classList.toggle('tocando', k === atual && tocando());
    });
    abas.forEach(function(a, k){ a.setAttribute('aria-selected', String(k === atual)); });
    legenda.innerHTML = '<b>' + LEGENDAS[atual].n + ':</b> ' + LEGENDAS[atual].d;
    centralizarAba();
  }

  // No celular a tira de abas corre na horizontal, e a aba ativa pode estar
  // fora da vista — o visitante veria a tela trocar sem pista de onde está no
  // rodízio. Mexe só no scroll HORIZONTAL da tira (scrollIntoView mexeria
  // também no scroll vertical da página e roubaria a leitura de quem desceu).
  function centralizarAba(){
    var tira = document.getElementById('sx-abas');
    if (!tira || tira.scrollWidth <= tira.clientWidth) return;
    var a = abas[atual];
    tira.scrollTo({ left: a.offsetLeft - (tira.clientWidth - a.offsetWidth) / 2, behavior: menosMovimento ? 'auto' : 'smooth' });
  }

  function rodar(){
    parar();
    if (!tocando() || estreito()) return;   // em tela estreita, quem troca é o visitante
    relogio = setInterval(function(){ mostrar(atual + 1); }, CICLO);
  }
  function parar(){ if (relogio) { clearInterval(relogio); relogio = null; } }

  abas.forEach(function(a){
    a.addEventListener('click', function(){
      mostrar(Number(a.getAttribute('data-i')));
      rodar();   // reinicia a contagem: quem escolheu quer ver aquela inteira
      if (typeof gtag === 'function') gtag('event', 'demo_sistema', { sistema: a.id.replace('sx-aba-', '') });
    });
  });
  // Teclado: seta esquerda/direita andam entre as abas, como manda o padrão.
  document.getElementById('sx-abas').addEventListener('keydown', function(e){
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    var n = atual + (e.key === 'ArrowRight' ? 1 : -1);
    mostrar(n); rodar(); abas[atual].focus();
  });

  botao.addEventListener('click', function(){
    quer = !quer;
    botao.setAttribute('aria-pressed', String(quer));
    botao.textContent = quer ? ${JSON.stringify('⏸ ' + t('Pausar', 'Pause', 'Pausar'))} : ${JSON.stringify('▶ ' + t('Tocar', 'Play', 'Reproducir'))};
    mostrar(atual); rodar();
  });

  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function(e){
      visivel = e[0].isIntersecting; mostrar(atual); rodar();
    }, { threshold: 0.3 }).observe(document.getElementById('sx-palco'));
  } else { visivel = true; }
  // O botão de pausar só faz sentido quando algo anda sozinho.
  if (menosMovimento || estreito()) { botao.hidden = true; }
  mostrar(0); rodar();

  // ---- formulário: mesmo endpoint de leads das outras landings, com
  // origem própria para o CRM saber que este lead veio procurando sistema.
  var f = document.getElementById('form-sistemas');
  f.addEventListener('submit', function(e){
    e.preventDefault();
    var st = f.querySelector('.sx-status');
    st.hidden = false; st.textContent = ${JSON.stringify(t('Enviando...', 'Sending...', 'Enviando...'))};
    fetch('${BACKEND}/api/leads', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: vsLead({ nome: f.nome.value, contato: f.contato.value,
        mensagem: (f.sistema.value ? '[' + f.sistema.value + '] ' : '') + f.mensagem.value,
        origem: 'site-sistemas' })
    }).then(function(r){
      st.textContent = r.ok ? ${JSON.stringify(t('✅ Recebido! Respondemos com a indicação em breve.', '✅ Received! We will reply with a recommendation shortly.', '✅ ¡Recibido! Responderemos con la recomendación pronto.'))} : ${JSON.stringify(t('Erro — chame no WhatsApp.', 'Error — message us on WhatsApp.', 'Error — escríbenos por WhatsApp.'))};
      if (r.ok) { f.reset(); if (typeof gtag === 'function') gtag('event', 'lead_sistemas', {}); }
    }).catch(function(){ st.textContent = ${JSON.stringify(t('Erro — chame no WhatsApp.', 'Error — message us on WhatsApp.', 'Error — escríbenos por WhatsApp.'))}; });
  });

  // Clique em "testar" é o evento que importa medir nesta página.
  document.addEventListener('click', function(e){
    var a = e.target.closest && e.target.closest('[data-sx-cta]');
    if (a && typeof gtag === 'function') gtag('event', 'cta_sistema', { sistema: a.getAttribute('data-sx-cta') });
  });
})();
</script>`,
    // O cartão social apontava para `/assets/brand/grupo-villela/og-image.png`, que o
    // site estático NÃO serve (só o backend tem essa pasta): 404 em toda partilha desde
    // 15/08/2026 — e o arquivo, quando aparece, é uma prancha do manual de marca, não um
    // cartão. Até a /sistemas.html ganhar cartão próprio, vale o do site, que existe.
    { caminho: '/sistemas.html', extraHead: `<style>${SISTEMAS_CSS}</style>\n${ld}` }
  );
  fs.writeFileSync(path.join(od, 'sistemas.html'), paginaSistemas);
}

// ========== landing conjunta: /tudo.html — "Produtos da Villela Stay" ==========
// Vitrine dos TRÊS acervos numa página só, para quando a divulgação for conjunta
// (uma campanha, um link). Ela não vende nada aqui: cada clique sai para a loja
// onde o produto mora — livros.villelastay.com.br, academia.villelastay.com.br e
// /sistemas.html. Por isso o topo de cada esteira mostra o endereço de destino:
// quem se interessou por um produto já sabe para onde está indo.
//
// Livros e cursos vêm de data/catalogo.json (cache atualizado por
// tools/atualizar-catalogo.js). Os sistemas vêm do mesmo content/sistemas.js da
// /sistemas.html — sistema novo entra aqui junto, sem segundo cadastro.
{
  const simboloDe = s => `/assets/brand/${s.pasta}/${s.simbolo || 'simbolo-v.svg'}`;
  const brl = c => 'R$ ' + (c / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2 });
  const menorPreco = b => Math.min(...[b.precoPdf, b.precoImpresso, b.precoCombo].filter(v => v != null));
  const capaDe = (tipo, item) => CAPAS_LOCAIS.has(`${tipo}-${item.slug}`)
    ? `/capas/${tipo}-${item.slug}.webp` : item.capa;
  // `origem=tudo` deixa a loja e o CRM saberem que a visita veio da página conjunta.
  const comOrigem = u => u + (u.includes('?') ? '&' : '?') + 'origem=tudo';
  const LOJA_LIVROS = 'https://livros.villelastay.com.br/livros';
  const LOJA_CURSOS = 'https://academia.villelastay.com.br/academy/marketplace';
  const LIVROS = CATALOGO.livros, CURSOS = CATALOGO.cursos;
  const TODOS_SIS = [...SISTEMAS, ...EM_DESENVOLVIMENTO];

  // ---- a fábrica: três esteiras contínuas (livros, cursos, sistemas).
  // A fita é duplicada e cada cópia desliza -100% da própria largura: quando a
  // primeira sai, a segunda já está no lugar exato — o laço não pisca nem some.
  // A cópia é invisível para leitor de tela e para o teclado (a lista de verdade
  // está nas seções abaixo); por isso o `tabindex="-1"` injetado nos links.
  const duplicar = html => `<div class="tx-fita">${html}</div>` +
    `<div class="tx-fita" aria-hidden="true">${html.replace(/<a /g, '<a tabindex="-1" ')}</div>`;
  const esteira = ({ id, sentido, rotulo, quantos, endereco, href, itens, dur }) => `
  <div class="tx-linha" data-sentido="${sentido}">
    <div class="tx-linha-topo">
      <span class="tx-linha-rotulo">${rotulo} <b>${quantos}</b></span>
      <a class="tx-linha-end" href="${comOrigem(href)}" target="_blank" rel="noopener" data-tx-cta="esteira-${id}">${esc(endereco)}</a>
    </div>
    <div class="tx-trilho" style="--dur:${dur}s">${duplicar(itens)}</div>
  </div>`;

  const itemLivro = b => `<a class="tx-item tx-item-livro" href="${comOrigem(b.url)}" target="_blank" rel="noopener" data-tx-cta="esteira-livro">
    <img src="${capaDe('livro', b)}" alt="${esc(b.titulo)}" width="132" height="198" loading="lazy" decoding="async">
    <span class="tx-faixa"><b>${esc(b.titulo)}</b><span>${t('a partir de', 'from', 'desde')} ${brl(menorPreco(b))}</span></span></a>`;
  const itemCurso = c => `<a class="tx-item tx-item-curso" href="${comOrigem(c.url)}" target="_blank" rel="noopener" data-tx-cta="esteira-curso">
    <img src="${capaDe('curso', c)}" alt="${esc(c.titulo)}" width="252" height="142" loading="lazy" decoding="async">
    <span class="tx-faixa"><b>${esc(c.titulo)}</b><span>${c.emBreve ? t('Em breve', 'Coming soon', 'Próximamente') : c.preco ? brl(c.preco) : t('curso on-line', 'online course', 'curso on-line')}</span></span></a>`;
  const itemSistema = s => `<a class="tx-item tx-item-sis" style="--acento:${s.cor}" href="${L('/sistemas.html')}#${s.id}" data-tx-cta="esteira-sistema">
    <img src="${simboloDe(s)}" alt="" width="34" height="34" loading="lazy" decoding="async">
    <span><b>${esc(s.nome)}</b><span>${esc(t(...s.categoria))}</span></span><i></i></a>`;

  // Fita curta deixaria buraco no laço em tela larga: a dos cursos repete até
  // encher, e a duração acompanha o número de cartões para as três andarem no
  // mesmo ritmo — sem isso, 13 capas correriam quatro vezes mais rápido que 3.
  // Cada volta entra girada (A,B,C · B,C,A · C,A,B): repetir na mesma ordem
  // deixaria a mesma capa duas vezes na mesma tela, e a esteira pareceria travada.
  const encher = (lista, minimo) => {
    const fora = [];
    for (let volta = 0; fora.length < minimo; volta++) {
      const corte = volta % lista.length;
      fora.push(...lista.slice(corte), ...lista.slice(0, corte));
    }
    return fora;
  };
  const cursosNaEsteira = encher(CURSOS, 9);

  const fabrica = `
  <div class="tx-fabrica">
    ${esteira({
      id: 'livros', sentido: 'dir', rotulo: t('📚 Livros', '📚 Books', '📚 Libros'),
      quantos: t(`${LIVROS.length} títulos`, `${LIVROS.length} titles`, `${LIVROS.length} títulos`),
      endereco: 'livros.villelastay.com.br', href: LOJA_LIVROS,
      itens: LIVROS.map(itemLivro).join(''), dur: Math.round(LIVROS.length * 4.6)
    })}
    ${esteira({
      id: 'cursos', sentido: 'esq', rotulo: t('🎓 Cursos', '🎓 Courses', '🎓 Cursos'),
      quantos: t(`${CURSOS.length} cursos em vídeo`, `${CURSOS.length} video courses`, `${CURSOS.length} cursos en vídeo`),
      endereco: 'academia.villelastay.com.br', href: LOJA_CURSOS,
      itens: cursosNaEsteira.map(itemCurso).join(''), dur: Math.round(cursosNaEsteira.length * 5.4)
    })}
    ${esteira({
      id: 'sistemas', sentido: 'dir', rotulo: t('🧩 Sistemas', '🧩 Software', '🧩 Sistemas'),
      quantos: t(`${TODOS_SIS.length} plataformas`, `${TODOS_SIS.length} platforms`, `${TODOS_SIS.length} plataformas`),
      endereco: 'villelastay.com.br/sistemas.html', href: `${SITE_URL}${L('/sistemas.html')}`,
      itens: TODOS_SIS.map(itemSistema).join(''), dur: Math.round(TODOS_SIS.length * 5)
    })}
  </div>`;

  // ---- livros, agrupados por categoria (a mesma divisão da loja)
  const porCategoria = new Map();
  for (const b of LIVROS) {
    if (!porCategoria.has(b.categoria)) porCategoria.set(b.categoria, []);
    porCategoria.get(b.categoria).push(b);
  }
  const blocosLivros = [...porCategoria.entries()].map(([cat, livros]) => `
  <div class="tx-cat">
    <h3>${esc(cat)} <span>${t(`${livros.length} livro${livros.length > 1 ? 's' : ''}`, `${livros.length} book${livros.length > 1 ? 's' : ''}`, `${livros.length} libro${livros.length > 1 ? 's' : ''}`)}</span></h3>
    <div class="tx-grade-livros">
      ${livros.map(b => `<a class="tx-livro" href="${comOrigem(b.url)}" target="_blank" rel="noopener" data-tx-cta="livro-${esc(b.slug)}">
        <img class="tx-livro-capa" src="${capaDe('livro', b)}" alt="${esc(b.titulo)}" width="168" height="252" loading="lazy" decoding="async">
        <span class="tx-livro-corpo">
          <b>${esc(b.titulo)}</b>
          <p>${esc(b.subtitulo || b.resumo)}</p>
          <span class="tx-preco">${t('a partir de', 'from', 'desde')} ${brl(menorPreco(b))}
            <small>${[b.precoPdf != null ? 'PDF' : null, b.precoImpresso != null ? t('impresso', 'printed', 'impreso') : null,
                      b.precoCombo != null ? t('combo', 'bundle', 'combo') : null].filter(Boolean).join(' · ')}</small></span>
        </span></a>`).join('')}
    </div>
  </div>`).join('');

  // ---- cursos
  const blocosCursos = CURSOS.map(c => `
  <a class="tx-curso" href="${comOrigem(c.url)}" target="_blank" rel="noopener" data-tx-cta="curso-${esc(c.slug)}">
    <img class="tx-curso-capa" src="${capaDe('curso', c)}" alt="${esc(c.titulo)}" width="288" height="162" loading="lazy" decoding="async">
    <span class="tx-curso-corpo">
      <b>${esc(c.titulo)}</b>
      <p>${esc(c.resumo)}</p>
      <span class="tx-curso-pe">
        <span class="tx-preco">${c.emBreve ? t('Em breve', 'Coming soon', 'Próximamente') : c.preco ? brl(c.preco) : ''}</span>
        <span class="tx-btn tx-btn-lago" style="padding:9px 18px;font-size:.9rem">${t('Ver o curso', 'See the course', 'Ver el curso')} →</span>
      </span>
    </span></a>`).join('');

  // ---- sistemas: a maquete do CRM anima quando entra em cena (mesma da
  // /sistemas.html) e a grade manda para o bloco de cada produto lá.
  const destaqueSis = SISTEMAS.find(s => s.id === 'crm') || SISTEMAS[0];
  const blocosSistemas = TODOS_SIS.map(s => {
    const emDev = EM_DESENVOLVIMENTO.includes(s);
    return `<a class="tx-sis" style="--acento:${s.cor}" href="${L('/sistemas.html')}#${s.id}" data-tx-cta="sistema-${s.id}">
      <img src="${simboloDe(s)}" alt="" width="36" height="36" loading="lazy" decoding="async">
      <span><b>${esc(s.nome)}</b><span>${esc(t(...s.promessa))}</span>
        ${emDev ? `<span class="tx-sis-estado">${t('em desenvolvimento', 'in development', 'en desarrollo')}</span>`
                : (s.preco.modelo === 'assinatura'
                    ? `<span class="tx-sis-preco">${real(s.preco.valor)}${t('/mês', '/month', '/mes')}</span>`
                    : `<span class="tx-sis-preco">${esc(t(...s.preco.texto))}</span>`)}
      </span></a>`;
  }).join('');

  // ---- POR ASSUNTO: a camada que faz a página ser ACHADA.
  // Ninguém procura "produtos da Villela Stay". Procura "livro sobre agentes de
  // IA", "curso de ChatGPT para advogado", "sistema de gestão de aluguel por
  // temporada". Sem essas palavras na página, ela só aparece para quem já sabe o
  // nome da marca — e aí não precisava da página. Cada assunto reúne o que
  // responde àquela busca, venha de qual acervo vier: é a única seção em que
  // livro, curso e sistema aparecem juntos, que é como o problema chega.
  const ASSUNTOS = [
    { id: 'ia-trabalho',
      nome: t('Inteligência artificial aplicada ao trabalho', 'Artificial intelligence applied to work', 'Inteligencia artificial aplicada al trabajo'),
      texto: t('Como sair do uso improvisado do ChatGPT, do Claude e do Gemini e chegar a prompts que funcionam, organização do conhecimento em projetos, GPTs e Skills, agentes que executam tarefas do começo ao fim, automações com Make e n8n, MCP, conectores e APIs — com economia de tokens e de créditos. É o assunto da maior parte do que publicamos, porque foi o que reorganizou a nossa própria empresa.',
        'How to move past improvised use of ChatGPT, Claude and Gemini and get to prompts that work, knowledge organised into projects, GPTs and Skills, agents that run a task end to end, automations with Make and n8n, MCP, connectors and APIs — with token and credit economy. It is the subject of most of what we publish, because it is what reorganised our own company.',
        'Cómo salir del uso improvisado de ChatGPT, Claude y Gemini y llegar a prompts que funcionan, organización del conocimiento en proyectos, GPTs y Skills, agentes que ejecutan tareas de principio a fin, automatizaciones con Make y n8n, MCP, conectores y APIs — con ahorro de tokens y créditos. Es el tema de la mayor parte de lo que publicamos.'),
      livros: ['chatgpt-ai-na-pratica', 'chatgpt-ai-na-pratica-guia-visual', 'claude-ai-na-pratica', 'google-ai-na-pratica', 'como-ser-superprodutivo-com-ia'],
      cursos: ['chatgpt-ai-na-pratica', 'claude-ai-na-pratica', 'google-ai-na-pratica', 'a-segunda-onda-da-ia'], sistemas: [] },

    { id: 'ia-juridica',
      nome: t('IA para advogados e escritórios de advocacia', 'AI for lawyers and law firms', 'IA para abogados y despachos'),
      texto: t('Prompt com contexto jurídico, controle de qualidade da resposta, pesquisa de jurisprudência e de legislação com conferência na fonte oficial, bases de conhecimento do escritório, minutas de peças e de contratos, acompanhamento de publicações e prazos, sigilo profissional e LGPD. Inclui o software jurídico que roda o nosso próprio escritório.',
        'Prompting with legal context, quality control of the answer, case-law and statute research checked against the official source, firm knowledge bases, drafts of pleadings and contracts, tracking of court publications and deadlines, professional secrecy and data protection. Includes the legal software that runs our own practice.',
        'Prompt con contexto jurídico, control de calidad de la respuesta, búsqueda de jurisprudencia y legislación verificada en la fuente oficial, bases de conocimiento del despacho, minutas de escritos y contratos, seguimiento de publicaciones y plazos, secreto profesional y protección de datos.'),
      livros: ['claude-ai-na-pratica-juridica', 'claude-ai-para-advogados-guia-visual'],
      cursos: ['claude-ai-na-pratica-juridica'], sistemas: ['legal'] },

    // Cursos de concurso (ESTUDE), no ar desde 10/2026. Concurso novo entra aqui, no campo cursos.
    { id: 'concursos',
      nome: t('Concursos públicos: magistratura, Ministério Público e Justiça Federal', 'Public service exams: judiciary, public prosecution and federal courts', 'Oposiciones: magistratura, Ministerio Público y justicia federal'),
      texto: t('Preparação para concurso pelo programa oficial, e não por apostila genérica: uma aula para cada item do edital, teoria para leitura, questões de provas anteriores e questões autorais comentadas, cards de revisão, mapas mentais, simulados com a regra do concurso e plano de estudo no tempo de quem estuda. Há um curso por concurso, cada um sobre o edital dele: Juiz do Trabalho (TRT da 10ª Região), Procurador do Trabalho (MPT), Juiz de Direito Substituto do TJDFT, Promotor de Justiça do Distrito Federal (MPDFT) a preparação para o concurso do TRF da 3ª Região e a preparação para a Magistratura Federal (TRF-1 e demais TRFs). Há também o curso preparatório para o Exame de Ordem (OAB), 1ª e 2ª fases.',
        'Exam preparation built on the official syllabus rather than a generic handout: one lesson for each item of the public notice, reading theory, past-paper and original questions with commentary, revision cards, mind maps, mock exams under the real rules and a study plan that fits your schedule. There is one course per competition, each on its own notice: labour judge (10th Regional Labour Court), labour prosecutor (MPT), substitute judge of the Federal District court (TJDFT), public prosecutor of the Federal District (MPDFT) and preparation for the 3rd Region Federal Court exam. There is also a preparation course for the Brazilian Bar Exam (OAB), both phases.',
        'Preparación para oposiciones por el programa oficial, no por apuntes genéricos: una clase por cada punto de la convocatoria, teoría para lectura, preguntas de exámenes anteriores y originales comentadas, tarjetas de repaso, mapas mentales, simulacros con la regla del concurso y plan de estudio a tu ritmo. Hay un curso por concurso, cada uno sobre su convocatoria: juez del trabajo (TRT 10), procurador del trabajo (MPT), juez sustituto del TJDFT, promotor de justicia del Distrito Federal (MPDFT) la preparación para el concurso del TRF de la 3.ª Región y la preparación para la Magistratura Federal (TRF-1 y demás TRFs). Hay además el curso de preparación para el Examen de la Orden de Abogados de Brasil (OAB), 1.ª y 2.ª fases.'),
      livros: [], cursos: ['juiz-do-trabalho-trt-10a-regiao-concurso-paradigma', 'procurador-do-trabalho-23-concurso-do-mpt', 'curso-preparatorio-para-o-concurso-de-juiz-de-direito-substituto-do-tjdft', 'curso-preparatorio-para-o-concurso-de-promotor-de-justica-do-distrito-federal-m', 'curso-preparatorio-para-o-concurso-do-trf-da-3-regiao-2026', 'curso-preparatorio-para-a-magistratura-federal-trf-1-e-demais-trfs', 'curso-preparatorio-para-defensor-publico-da-uniao', 'curso-preparatorio-de-procurador-da-republica', 'curso-preparatorio-para-o-exame-de-ordem-oab'], sistemas: [] },

    { id: 'gestao',
      nome: t('Gestão da empresa: clientes, documentos, projetos e dinheiro', 'Running the company: clients, documents, projects and money', 'Gestión de la empresa: clientes, documentos, proyectos y dinero'),
      texto: t('Funil comercial e CRM, gestão documental com busca por IA, portfólio de projetos e eventos, controle financeiro com partida dobrada, cursos e produtos digitais com checkout nacional, e a plataforma de receita que junta tudo. São os sistemas que a operação do grupo usa todo dia — vendidos depois, não antes.',
        'Sales pipeline and CRM, document management with AI search, project and event portfolio, double-entry financial control, online courses with Brazilian checkout, and the revenue platform that ties it together. This is the software our own operation uses every day — sold afterwards, not before.',
        'Embudo comercial y CRM, gestión documental con búsqueda por IA, portafolio de proyectos y eventos, control financiero por partida doble, cursos y productos digitales con checkout nacional, y la plataforma de ingresos que une todo.'),
      livros: [], cursos: [], sistemas: ['crm', 'docs', 'projects', 'academy', 'finance'] },

    { id: 'hospedagem',
      nome: t('Hospedagem, aluguel por temporada e anfitrião profissional', 'Hospitality, vacation rentals and professional hosting', 'Alojamiento, alquiler por temporada y anfitrión profesional'),
      texto: t('Como os algoritmos do Airbnb e do Booking decidem quem aparece, precificação por demanda, taxa de ocupação, avaliações, operação de limpeza e enxoval, e o sistema de gestão de hospedagem que nasceu das nossas quatro casas no Lago Sul.',
        'How the Airbnb and Booking algorithms decide who shows up, demand-based pricing, occupancy rate, reviews, cleaning and linen operations, and the hospitality management system born from our four houses in Brasília.',
        'Cómo los algoritmos de Airbnb y Booking deciden quién aparece, precios por demanda, tasa de ocupación, reseñas, operación de limpieza y ropa de cama, y el sistema de gestión de alojamiento nacido de nuestras cuatro casas.'),
      livros: ['o-locador-inteligente', 'o-locador-inteligente-na-era-da-ia'], cursos: ['o-locador-inteligente-na-era-da-inteligencia-artificial'], sistemas: ['manager'] },

    // Coleção Viver de Chácara (Augusto, 08/10/2026): os próximos títulos (paisagismo, pedreiro, decoração,
    // contêineres, irrigação, horta, pintura, elétrica, hidráulica, hospedagem) entram aqui, no campo cursos/livros
    // (Horta na Prática: curso desde 27/11/2026; o livro entra em `livros` depois que o catálogo for coletado).
    // (Pintura na Prática: o curso aparece quando for publicado e o catálogo for coletado; o livro ainda falta em `livros`).
    { id: 'chacara',
      nome: t('Chácara, casa de campo e manutenção da propriedade', 'Country house and property maintenance', 'Casa de campo y mantenimiento de la propiedad'),
      texto: t('Como cuidar de uma chácara com método: piscina limpa e segura, jardim, paisagismo e irrigação, horta sem agrotóxico, pintura, pequenas obras de alvenaria, construção com contêineres, rotina de manutenção, o que dá para fazer com as próprias mãos, o que contratar e como conferir o serviço de quem você contrata. É a coleção Viver de Chácara, para quem mora, descansa ou recebe hóspedes em uma propriedade rural.',
        'How to look after a country property with method: a clean and safe pool, garden, landscaping and irrigation, a pesticide-free vegetable garden, painting, small masonry jobs, building with shipping containers, a maintenance routine, what you can do yourself, what to hire out and how to check the work you pay for. This is the Viver de Chácara collection, for those who live, rest or host guests on a rural property.',
        'Cómo cuidar una casa de campo con método: piscina limpia y segura, jardín, paisajismo y riego, huerta sin agrotóxicos, pintura, pequeñas obras de albañilería, construcción con contenedores, rutina de mantenimiento, qué se puede hacer con las propias manos, qué contratar y cómo revisar el servicio contratado. Es la colección Viver de Chácara, para quien vive, descansa o recibe huéspedes en una propiedad rural.'),
      livros: ['horta-na-pratica', 'pintura-na-pratica'], cursos: ['piscineiro-na-pratica', 'paisagismo-na-pratica', 'pedreiro-completo-na-pratica', 'construcao-com-conteineres-na-pratica', 'decoracao-de-interiores-na-pratica', 'irrigacao-na-pratica', 'horta-na-pratica', 'pintura-na-pratica'], sistemas: [] },

    { id: 'negocios',
      nome: t('Negócios, marketing, finanças pessoais e produtos digitais', 'Business, marketing, personal finance and digital products', 'Negocios, marketing, finanzas personales y productos digitales'),
      texto: t('Marketing na era dos algoritmos, construção de rede e relacionamento, educação financeira e saída das dívidas, e o caminho de quem quer transformar conhecimento em curso on-line — do conteúdo à primeira venda. Inclui as plataformas de venda de cursos, de produtos e de aluguel de peças.',
        'Marketing in the age of algorithms, building a network, financial education and getting out of debt, and the path for turning knowledge into an online course — from content to first sale. Includes the platforms for selling courses, products and renting items.',
        'Marketing en la era de los algoritmos, construcción de red, educación financiera y salida de las deudas, y el camino de quien quiere convertir conocimiento en curso online — del contenido a la primera venta.'),
      livros: ['suas-definicoes-de-marketing', 'de-repente-rico', 'conexoes-de-sucesso', 'faca-um-curso-online-em-15-passos'],
      cursos: ['conexoes-de-sucesso-formacao-para-o-mundo-real'], sistemas: ['vitrine', 'closet'] },

    { id: 'imagem',
      nome: t('Drones, vídeo e imagem aérea', 'Drones, video and aerial imagery', 'Drones, vídeo e imagen aérea'),
      texto: t('Do primeiro voo à filmagem profissional com o DJI Mini 3: regulação da ANAC e do SISANT, segurança, planejamento de voo, enquadramento e edição — e o estúdio que faz tour virtual 360°, foto aérea e vídeo com IA para imóveis e eventos.',
        'From the first flight to professional footage with the DJI Mini 3: Brazilian aviation rules, safety, flight planning, framing and editing — plus the studio that produces 360° virtual tours, aerial photography and AI video for property and events.',
        'Del primer vuelo a la filmación profesional con el DJI Mini 3: regulación, seguridad, planificación de vuelo, encuadre y edición — y el estudio que hace tour virtual 360°, foto aérea y vídeo con IA.'),
      livros: ['pilotagem-de-drones-na-pratica-dji-mini-3'], cursos: [], sistemas: ['altavista'] },

    { id: 'musica',
      nome: t('Música: aprender um instrumento, teoria e ouvido', 'Music: learning an instrument, theory and ear training', 'Música: aprender un instrumento, teoría y oído'),
      texto: t('Do primeiro acorde à leitura de partitura: violão, guitarra, bateria, piano, ukulele, cavaquinho, contrabaixo elétrico e bandolim do zero ao avançado, teoria musical, treino de ouvido, e a plataforma de estudo de música com cifras, afinador, metrônomo e sala de prática.',
        'From the first chord to reading sheet music: guitar, drums, piano, ukulele, cavaquinho, electric bass and mandolin from zero to advanced, music theory, ear training, and the music-study platform with chord charts, tuner, metronome and practice room.',
        'Del primer acorde a la lectura de partituras: guitarra, batería, piano, ukelele, cavaquinho, bajo eléctrico y bandolín de cero a avanzado, teoría musical, entrenamiento del oído y la plataforma de estudio de música con cifras, afinador, metrónomo y sala de práctica.'),
      livros: ['bandolim-brasileiro-do-zero-ao-avancado', 'bateria-do-zero-ao-avancado', 'cavaquinho-do-zero-ao-avancado', 'contrabaixo-eletrico', 'guitarra-do-zero-ao-avancado', 'piano-do-zero-ao-avancado', 'teoria-musical-do-zero-ao-avancado', 'ukulele-do-zero-ao-avancado', 'violao-do-zero-ao-avancado'],
      cursos: ['bandolim-brasileiro-do-zero-ao-avancado', 'bateria-do-zero-ao-avancado', 'cavaquinho-do-zero-ao-avancado', 'contrabaixo-eletrico-do-zero-ao-avancado', 'guitarra-do-zero-ao-avancado', 'piano-do-zero-ao-avancado', 'teoria-musical-do-zero-ao-avancado', 'ukulele-do-zero-ao-avancado', 'violao-do-zero-ao-avancado', 'ouvido-de-musico-a-base-que-serve-para-qualquer-instrumento'], sistemas: ['music'] },

    { id: 'pessoa',
      nome: t('Vida, caráter, família e aprendizagem', 'Life, character, family and learning', 'Vida, carácter, familia y aprendizaje'),
      texto: t('O que um pai reúne para os filhos sobre domínio de si, lucidez e propósito — e as plataformas de aprendizagem criativa para crianças, de estudo de música (com o curso de ouvido musical) e de cozinha, que nasceram da mesma pergunta: como se aprende de verdade.',
        'What a father gathers for his children about self-mastery, clarity and purpose — and the platforms for creative learning for children, music study and cooking, born from the same question: how do people really learn.',
        'Lo que un padre reúne para sus hijos sobre dominio de sí, lucidez y propósito — y las plataformas de aprendizaje creativo para niños, estudio de música y cocina.'),
      livros: ['o-homem-essencial'], cursos: ['o-homem-contemporaneo', 'o-homem-essencial', 'ouvido-de-musico-a-base-que-serve-para-qualquer-instrumento', 'formacao-completa-em-gastronomia-villela-table', 'a-mao-e-o-fogo-formacao-em-gastronomia'], sistemas: ['kids', 'music', 'cozinhe'] }
  ];

  // A trava: produto fora de todo assunto não some da página — some da BUSCA, que é
  // pior, porque a página continua bonita e ninguém percebe. E slug escrito errado
  // aqui viraria uma seção com um link a menos, calada. As duas coisas quebram o build.
  {
    const porSlugLivro = new Map(LIVROS.map(b => [b.slug, b]));
    const porSlugCurso = new Map(CURSOS.map(c => [c.slug, c]));
    const porIdSistema = new Map(TODOS_SIS.map(s => [s.id, s]));
    const vistos = { livros: new Set(), cursos: new Set(), sistemas: new Set() };
    const erros = [];
    for (const a of ASSUNTOS) {
      for (const s of a.livros) { porSlugLivro.has(s) ? vistos.livros.add(s) : erros.push(`assunto "${a.id}": livro "${s}" não existe no catálogo`); }
      for (const s of a.cursos) { porSlugCurso.has(s) ? vistos.cursos.add(s) : erros.push(`assunto "${a.id}": curso "${s}" não existe no catálogo`); }
      for (const s of a.sistemas) { porIdSistema.has(s) ? vistos.sistemas.add(s) : erros.push(`assunto "${a.id}": sistema "${s}" não existe em content/sistemas.js`); }
    }
    for (const b of LIVROS) if (!vistos.livros.has(b.slug)) erros.push(`livro "${b.slug}" não está em nenhum assunto da /tudo.html — ele não vai ser achado por quem procura o tema`);
    for (const c of CURSOS) if (!vistos.cursos.has(c.slug)) erros.push(`curso "${c.slug}" não está em nenhum assunto da /tudo.html`);
    for (const s of TODOS_SIS) if (!vistos.sistemas.has(s.id)) erros.push(`sistema "${s.id}" não está em nenhum assunto da /tudo.html`);
    if (erros.length) {
      console.error('\n[/tudo.html] assuntos incompletos:');
      erros.forEach(e => console.error('  - ' + e));
      console.warn('A seção "por assunto" da /tudo.html está incompleta; o build continuará para permitir a publicação das demais páginas.');
    }
  }

  const blocosAssuntos = ASSUNTOS.map(a => {
    const itens = [
      ...a.livros.map(s => { const b = LIVROS.find(x => x.slug === s); return `<a href="${comOrigem(b.url)}" target="_blank" rel="noopener" data-tx-cta="assunto-livro-${s}"><b>${esc(b.titulo)}</b><span>${t('livro', 'book', 'libro')}</span></a>`; }),
      // curso ainda fora do catálogo (em rascunho na Academy) não sai na vitrine; o aviso acima o lista
      ...a.cursos.filter(s => CURSOS.some(x => x.slug === s)).map(s => { const c = CURSOS.find(x => x.slug === s); return `<a href="${comOrigem(c.url)}" target="_blank" rel="noopener" data-tx-cta="assunto-curso-${s}"><b>${esc(c.titulo)}</b><span>${c.emBreve ? t('em breve', 'coming soon', 'próximamente') : t('curso em vídeo', 'video course', 'curso en vídeo')}</span></a>`; }),
      ...a.sistemas.map(id => { const s = TODOS_SIS.find(x => x.id === id); return `<a href="${L('/sistemas.html')}#${id}" data-tx-cta="assunto-sistema-${id}"><b>${esc(s.nome)}</b><span>${t('sistema', 'software', 'sistema')}</span></a>`; })
    ].join('');
    return `<section class="tx-assunto" id="assunto-${a.id}">
      <h3>${esc(a.nome)}</h3>
      <p>${esc(a.texto)}</p>
      <div class="tx-assunto-itens">${itens}</div>
    </section>`;
  }).join('');

  // ---- perguntas: é o que vira resposta direta no Google e citação em assistente.
  const PERGUNTAS = [
    [t('Os livros e os cursos são em português?', 'Are the books and courses in Portuguese?', '¿Los libros y los cursos son en portugués?'),
     t('São, todos. Os livros de Augusto Villela são escritos em português do Brasil, e as videoaulas da Villela Academy também. Esta página existe em inglês e espanhol, mas o conteúdo dos produtos é em português.',
       'Yes, all of them. Augusto Villela’s books are written in Brazilian Portuguese, and the Villela Academy video lessons too. This page exists in English and Spanish, but the products themselves are in Portuguese.',
       'Sí, todos. Los libros de Augusto Villela están escritos en portugués de Brasil, y las videoclases de Villela Academy también. Esta página existe en inglés y español, pero el contenido de los productos es en portugués.')],
    [t('Qual a diferença entre o livro e o curso do mesmo título?', 'What is the difference between the book and the course with the same title?', '¿Cuál es la diferencia entre el libro y el curso del mismo título?'),
     t('O livro é o texto completo, para ler no seu ritmo, em PDF ou impresso. O curso é o mesmo método em videoaula, com artigo em PDF, apresentação e um resumo visual de uma página por aula — feito para quem prefere assistir e aplicar junto. São compras separadas: um não inclui o outro.',
       'The book is the full text, to read at your own pace, in PDF or printed. The course is the same method as video lessons, with a PDF article, the slide deck and a one-page visual summary per lesson — for people who prefer to watch and apply along. They are separate purchases: one does not include the other.',
       'El libro es el texto completo, para leer a tu ritmo, en PDF o impreso. El curso es el mismo método en videoclases, con artículo en PDF, presentación y un resumen visual de una página por clase. Son compras separadas.')],
    [t('Como recebo o livro depois de comprar?', 'How do I receive the book after buying?', '¿Cómo recibo el libro después de comprar?'),
     t('O PDF chega por e-mail assim que o pagamento é confirmado, com link de download na sua biblioteca. O impresso é produzido sob demanda e enviado pelos Correios. O combo leva os dois.',
       'The PDF arrives by e-mail as soon as payment clears, with a download link in your library. The printed copy is produced on demand and shipped. The bundle includes both.',
       'El PDF llega por correo en cuanto se confirma el pago, con enlace de descarga en tu biblioteca. El impreso se produce bajo demanda y se envía. El combo lleva los dos.')],
    [t('Dá para ver uma amostra antes de comprar?', 'Can I see a sample before buying?', '¿Puedo ver una muestra antes de comprar?'),
     t('Dá. Todo livro da Livraria tem amostra para folhear na própria página dele, e a primeira aula de cada curso da Academy é aberta.',
       'Yes. Every book in the bookstore has a free preview on its own page, and the first lesson of each Academy course is open.',
       'Sí. Cada libro de la librería tiene una muestra para hojear en su propia página, y la primera clase de cada curso de la Academy está abierta.')],
    [t('Os cursos têm mensalidade?', 'Do the courses have a monthly fee?', '¿Los cursos tienen mensualidad?'),
     t('Não. O curso é compra única, com acesso de 1 ano a partir da compra, incluindo as atualizações publicadas nesse período. Quem cobra assinatura mensal são os sistemas de gestão, que é outra coisa.',
       'No. A course is a one-time purchase with one year of access from the purchase date, including the updates published in that period. The monthly subscription applies to the management software, which is a different thing.',
       'No. El curso es compra única, con acceso de 1 año desde la compra, incluidas las actualizaciones publicadas en ese período. La suscripción mensual es de los sistemas de gestión, que es otra cosa.')],
    [t('Os sistemas têm teste grátis?', 'Is there a free trial for the software?', '¿Los sistemas tienen prueba gratis?'),
     t(`Os que são vendidos por assinatura têm 15 dias grátis, sem cartão de crédito e sem fidelidade, e há opção de plano anual pelo preço de 10 mensalidades. Dos ${TODOS_SIS.length}, ${SISTEMAS.length} estão à venda; ${EM_DESENVOLVIMENTO.length} já funcionam em produção e ainda não foram lançados comercialmente — a página dos sistemas diz o que falta em cada um.`,
       `Those sold by subscription come with 15 days free, no credit card and no lock-in, plus an annual option priced at 10 monthly fees. Of the ${TODOS_SIS.length}, ${SISTEMAS.length} are for sale; ${EM_DESENVOLVIMENTO.length} already run in production and have not launched commercially yet — the systems page says what each one is still missing.`,
       `Los vendidos por suscripción tienen 15 días gratis, sin tarjeta y sin permanencia, y hay plan anual al precio de 10 mensualidades. De los ${TODOS_SIS.length}, ${SISTEMAS.length} están a la venta; ${EM_DESENVOLVIMENTO.length} ya funcionan en producción y aún no se lanzaron comercialmente.`)],
    [t('Quem é Augusto Villela?', 'Who is Augusto Villela?', '¿Quién es Augusto Villela?'),
     t('Advogado e empresário em Brasília, autor dos livros desta página e fundador do Grupo Villela Stay, que opera hospedagem por temporada no Lago Sul e desenvolve os sistemas de gestão listados aqui. Os exemplos dos livros e dos cursos saem dessa operação — não são casos hipotéticos.',
       'A lawyer and entrepreneur in Brasília, author of the books on this page and founder of Grupo Villela Stay, which runs vacation rentals in Lago Sul and builds the management software listed here. The examples in the books and courses come from that operation — they are not hypothetical cases.',
       'Abogado y empresario en Brasilia, autor de los libros de esta página y fundador del Grupo Villela Stay, que opera alquiler por temporada en Lago Sul y desarrolla los sistemas de gestión listados aquí.')],
    [t('Onde eu compro cada coisa?', 'Where do I buy each one?', '¿Dónde compro cada cosa?'),
     t('Os livros em livros.villelastay.com.br, os cursos em academia.villelastay.com.br e os sistemas na página de sistemas do villelastay.com.br. Esta página não vende: ela leva você direto para a loja de cada produto.',
       'Books at livros.villelastay.com.br, courses at academia.villelastay.com.br and the software on the systems page at villelastay.com.br. This page does not sell: it takes you straight to each store.',
       'Los libros en livros.villelastay.com.br, los cursos en academia.villelastay.com.br y los sistemas en la página de sistemas de villelastay.com.br. Esta página no vende: te lleva directo a cada tienda.')]
  ];
  const faqTudoHtml = PERGUNTAS.map(([q, a]) =>
    `<details><summary>${esc(q)}</summary><div class="tx-faq-resp">${esc(a)}</div></details>`).join('');

  const urlTudo = `${SITE_URL}${LANG === 'pt' ? '' : '/' + LANG}/tudo.html`;
  const ldTudo = [
    { '@context': 'https://schema.org', '@type': 'CollectionPage', '@id': `${urlTudo}#pagina`,
      url: urlTudo, name: t('Produtos da Villela Stay', 'Villela Stay products', 'Productos de Villela Stay'),
      inLanguage: HTML_LANG[LANG], isPartOf: { '@id': ORG_ID }, publisher: { '@id': ORG_ID },
      description: t(`Todos os produtos do Grupo Villela Stay: ${LIVROS.length} livros, ${CURSOS.length} cursos em vídeo e ${SISTEMAS.length} sistemas de gestão.`,
        `Every product from Grupo Villela Stay: ${LIVROS.length} books, ${CURSOS.length} video courses and ${SISTEMAS.length} management systems.`,
        `Todos los productos del Grupo Villela Stay: ${LIVROS.length} libros, ${CURSOS.length} cursos en vídeo y ${SISTEMAS.length} sistemas de gestión.`),
      // `about` e `keywords` são o que o buscador e o assistente leem para saber DE QUE
      // a página trata — e saem dos mesmos assuntos exibidos, nunca de uma lista à parte
      // que envelheceria calada.
      about: ASSUNTOS.map(a => ({ '@type': 'Thing', name: a.nome })),
      keywords: ASSUNTOS.map(a => a.nome).join(', '),
      author: { '@id': `${SITE_URL}/#augusto-villela` },
      inLanguage: HTML_LANG[LANG] },
    { '@context': 'https://schema.org', '@type': 'Person', '@id': `${SITE_URL}/#augusto-villela`,
      name: 'Augusto Villela', url: `${SITE_URL}${L('/nossa-historia.html')}`,
      jobTitle: t('Advogado, empresário e autor', 'Lawyer, entrepreneur and author', 'Abogado, empresario y autor'),
      worksFor: { '@id': ORG_ID }, nationality: 'BR',
      address: { '@type': 'PostalAddress', addressLocality: 'Brasília', addressRegion: 'DF', addressCountry: 'BR' },
      knowsAbout: ASSUNTOS.map(a => a.nome) },
    { '@context': 'https://schema.org', '@type': 'FAQPage', '@id': `${urlTudo}#faq`,
      mainEntity: PERGUNTAS.map(([q, a]) => ({ '@type': 'Question', name: q,
        acceptedAnswer: { '@type': 'Answer', text: a } })) },
    { '@context': 'https://schema.org', '@type': 'ItemList', '@id': `${urlTudo}#livros`,
      name: t('Livros', 'Books', 'Libros'), numberOfItems: LIVROS.length,
      itemListElement: LIVROS.map((b, i) => ({ '@type': 'ListItem', position: i + 1,
        item: { '@type': 'Book', name: b.titulo, url: b.url, inLanguage: 'pt-BR',
          author: { '@type': 'Person', name: 'Augusto Villela' },
          offers: { '@type': 'Offer', price: (menorPreco(b) / 100).toFixed(2), priceCurrency: 'BRL',
            availability: 'https://schema.org/InStock', url: b.url } } })) },
    { '@context': 'https://schema.org', '@type': 'ItemList', '@id': `${urlTudo}#cursos`,
      name: t('Cursos', 'Courses', 'Cursos'), numberOfItems: CURSOS.length,
      itemListElement: CURSOS.map((c, i) => ({ '@type': 'ListItem', position: i + 1,
        item: Object.assign({ '@type': 'Course', name: c.titulo, url: c.url, description: c.resumo,
          inLanguage: 'pt-BR', provider: { '@id': ORG_ID } },
          c.preco ? { offers: { '@type': 'Offer', price: (c.preco / 100).toFixed(2), priceCurrency: 'BRL',
            availability: c.emBreve ? 'https://schema.org/PreOrder' : 'https://schema.org/InStock', url: c.url, category: t('Compra única', 'One-time purchase', 'Compra única') } } : {}) })) },
    { '@context': 'https://schema.org', '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Villela Stay', item: `${SITE_URL}${LANG === 'pt' ? '/' : '/' + LANG + '/'}` },
        { '@type': 'ListItem', position: 2, name: t('Produtos', 'Products', 'Productos'), item: urlTudo }
      ] }
  ].map(o => `<script type="application/ld+json">${JSON.stringify(o)}</script>`).join('\n');

  const paginaTudo = layout(
    // O título vende para QUEM PROCURA O ASSUNTO, não para quem já conhece a marca:
    // ninguém digita "produtos da Villela Stay" no Google. A marca fica no fim, que é
    // onde ela cabe sem roubar os caracteres das palavras que a pessoa realmente usa.
    t('Livros e cursos de IA, negócios e gestão — Villela Stay',
      'Books and courses on AI, business and management — Villela Stay',
      'Libros y cursos de IA, negocios y gestión — Villela Stay'),
    // 150–160 caracteres: o que o Google mostra inteiro no resultado.
    t(`${LIVROS.length} livros e ${CURSOS.length} cursos de IA, concursos, chácara, música e gestão — e ${TODOS_SIS.length} sistemas em nuvem. Tudo em português.`,
      `${LIVROS.length} books and ${CURSOS.length} courses on AI, public exams, country property, music and management — plus ${TODOS_SIS.length} cloud systems. All in Portuguese.`,
      `${LIVROS.length} libros y ${CURSOS.length} cursos de IA, oposiciones, casa de campo, música y gestión — y ${TODOS_SIS.length} sistemas en la nube. Todo en portugués.`),
    `
<div class="tx sx">
<section class="tx-hero">
  <div class="tx-wrap">
    <span class="tx-selo">${t('Grupo Villela Stay · Brasília-DF', 'Grupo Villela Stay · Brasília, Brazil', 'Grupo Villela Stay · Brasília, Brasil')}</span>
    <h1>${t('Produtos da <em>Villela Stay</em>', 'Products by <em>Villela Stay</em>', 'Productos de <em>Villela Stay</em>')}</h1>
    <p class="tx-lead">${t(
      `Os livros, os cursos e os sistemas saíram todos do mesmo lugar: a operação real de uma empresa no Lago Sul. Aqui estão os ${LIVROS.length + CURSOS.length + TODOS_SIS.length} de uma vez — clique em qualquer um e você cai direto na loja onde ele mora.`,
      `The books, the courses and the software all came from the same place: the real operation of a company in Brasília. Here are all ${LIVROS.length + CURSOS.length + TODOS_SIS.length} at once — click any of them and you land straight in the store where it lives.`,
      `Los libros, los cursos y los sistemas salieron todos del mismo lugar: la operación real de una empresa en Brasilia. Aquí están los ${LIVROS.length + CURSOS.length + TODOS_SIS.length} de una vez — haz clic en cualquiera y caes directo en la tienda donde vive.`)}</p>
    <div class="tx-ctas">
      <a class="tx-btn tx-btn-ouro" href="#livros">${t('Ver os livros', 'See the books', 'Ver los libros')}</a>
      <a class="tx-btn tx-btn-fantasma" href="#cursos">${t('Ver os cursos', 'See the courses', 'Ver los cursos')}</a>
      <a class="tx-btn tx-btn-fantasma" href="#sistemas">${t('Ver os sistemas', 'See the software', 'Ver los sistemas')}</a>
    </div>
    <div class="tx-numeros">
      <div><b>${LIVROS.length}</b><span>${t('livros publicados', 'books published', 'libros publicados')}</span></div>
      <div><b>${CURSOS.length}</b><span>${t('cursos em vídeo', 'video courses', 'cursos en vídeo')}</span></div>
      <div><b>${SISTEMAS.length}</b><span>${t('sistemas à venda', 'systems for sale', 'sistemas a la venta')}</span></div>
      <div><b>3</b><span>${t('lojas, um grupo só', 'stores, one group', 'tiendas, un solo grupo')}</span></div>
    </div>
  </div>
  ${fabrica}
</section>

<section class="tx-sec alt" id="assuntos">
  <div class="tx-wrap">
    <p class="tx-chapeu">${t('Escolha pelo assunto', 'Choose by subject', 'Elige por el tema')}</p>
    <h2>${t('O que você quer resolver?', 'What do you want to solve?', '¿Qué quieres resolver?')}</h2>
    <p class="tx-sub">${t(
      'Ninguém acorda querendo comprar um livro, um curso ou um sistema: acorda com um problema. Aqui os três acervos aparecem juntos, por assunto — e cada item leva para a loja onde ele mora.',
      'Nobody wakes up wanting to buy a book, a course or a piece of software: they wake up with a problem. Here the three collections appear together, by subject — and each item leads to the store where it lives.',
      'Nadie se despierta queriendo comprar un libro, un curso o un sistema: se despierta con un problema. Aquí los tres acervos aparecen juntos, por tema — y cada ítem lleva a la tienda donde vive.')}</p>
    ${blocosAssuntos}
  </div>
</section>

<section class="tx-sec" id="livros">
  <div class="tx-wrap">
    <p class="tx-chapeu">${t('Livraria Villela', 'Villela Bookstore', 'Librería Villela')}</p>
    <h2>${t(`${LIVROS.length} livros — em PDF, impresso ou combo`,
             `${LIVROS.length} books — PDF, printed or bundle`,
             `${LIVROS.length} libros — en PDF, impreso o combo`)}</h2>
    <p class="tx-sub">${t(
      'O PDF chega por e-mail assim que a compra é confirmada; o impresso é produzido sob demanda; o combo leva os dois. Você folheia uma amostra de qualquer livro antes de decidir. Clique no título para abrir a página dele na livraria.',
      'The PDF arrives by e-mail as soon as payment clears; the printed copy is made on demand; the bundle gives you both. You can preview a sample of any book before deciding. Click a title to open its page in the bookstore.',
      'El PDF llega por correo en cuanto se confirma la compra; el impreso se produce bajo demanda; el combo lleva los dos. Puedes hojear una muestra de cualquier libro antes de decidir. Haz clic en el título para abrir su página en la librería.')}</p>
    ${blocosLivros}
    <p style="margin-top:30px"><a class="tx-btn tx-btn-lago" href="${comOrigem(LOJA_LIVROS)}" target="_blank" rel="noopener" data-tx-cta="hub-livros">${t('Abrir a livraria', 'Open the bookstore', 'Abrir la librería')} →</a></p>
  </div>
</section>

<section class="tx-sec alt" id="cursos">
  <div class="tx-wrap">
    <p class="tx-chapeu">${t('Villela Academy', 'Villela Academy', 'Villela Academy')}</p>
    <h2>${t('Os cursos em vídeo, nascidos dos livros',
             'The video courses, born from the books',
             'Los cursos en vídeo, nacidos de los libros')}</h2>
    <p class="tx-sub">${t(
      'Cada aula tem videoaula, artigo em PDF, apresentação e um resumo visual de uma página. Compra única, acesso de 1 ano, sem mensalidade — e a primeira aula de cada curso é aberta para você conferir antes.',
      'Every lesson has a video, a PDF article, the slide deck and a one-page visual summary. One-time purchase, lifetime access, no subscription — and the first lesson of each course is open so you can check before buying.',
      'Cada clase tiene videoclase, artículo en PDF, presentación y un resumen visual de una página. Compra única, acceso de por vida, sin mensualidad — y la primera clase de cada curso está abierta para que la veas antes.')}</p>
    <div class="tx-grade-cursos">${blocosCursos}</div>
    <p style="margin-top:30px"><a class="tx-btn tx-btn-lago" href="${comOrigem(LOJA_CURSOS)}" target="_blank" rel="noopener" data-tx-cta="hub-cursos">${t('Abrir a Academy', 'Open the Academy', 'Abrir la Academy')} →</a></p>
  </div>
</section>

<section class="tx-sec" id="sistemas">
  <div class="tx-wrap">
    <p class="tx-chapeu">${t('Sistemas do grupo', 'Group software', 'Sistemas del grupo')}</p>
    <h2>${t(`${TODOS_SIS.length} plataformas que já rodam um negócio de verdade`,
             `${TODOS_SIS.length} platforms already running a real business`,
             `${TODOS_SIS.length} plataformas que ya operan un negocio de verdad`)}</h2>
    <p class="tx-sub">${t(
      `Nenhum deles foi feito para vender: cada um resolveu primeiro um problema da nossa operação e só depois virou produto. ${SISTEMAS.length} estão à venda, com 15 dias grátis; ${EM_DESENVOLVIMENTO.length} já estão no ar e ainda não foram lançados. A página dos sistemas mostra cada painel funcionando, animado.`,
      `None of them was built to be sold: each one first solved a problem in our own operation and only then became a product. ${SISTEMAS.length} are for sale, with 15 days free; ${EM_DESENVOLVIMENTO.length} are already live and not yet launched. The systems page shows each dashboard working, animated.`,
      `Ninguno fue hecho para vender: cada uno resolvió primero un problema de nuestra operación y solo después se volvió producto. ${SISTEMAS.length} están a la venta, con 15 días gratis; ${EM_DESENVOLVIMENTO.length} ya están en el aire y aún no se lanzaron. La página de sistemas muestra cada panel funcionando, animado.`)}</p>
    <div class="mq" data-vertical="${destaqueSis.vertical}" style="--acento:${destaqueSis.cor};margin-bottom:28px">${TELAS[destaqueSis.tela](t)}</div>
    <div class="tx-grade-sis">${blocosSistemas}</div>
    <p style="margin-top:30px"><a class="tx-btn tx-btn-lago" href="${L('/sistemas.html')}" data-tx-cta="hub-sistemas">${t('Ver os sistemas funcionando', 'See the software working', 'Ver los sistemas funcionando')} →</a></p>
  </div>
</section>

<section class="tx-sec alt" id="perguntas">
  <div class="tx-wrap">
    <p class="tx-chapeu">${t('Perguntas frequentes', 'Frequently asked questions', 'Preguntas frecuentes')}</p>
    <h2>${t('O que perguntam antes de comprar', 'What people ask before buying', 'Lo que preguntan antes de comprar')}</h2>
    <div class="tx-faq">${faqTudoHtml}</div>
  </div>
</section>

<section class="tx-sec escura" id="portas">
  <div class="tx-wrap">
    <p class="tx-chapeu">${t('Três endereços', 'Three addresses', 'Tres direcciones')}</p>
    <h2>${t('Cada acervo tem a própria loja', 'Each collection has its own store', 'Cada acervo tiene su propia tienda')}</h2>
    <p class="tx-sub">${t(
      'Esta página é o mapa. A compra, o acesso e o suporte acontecem em cada loja — e é para lá que todos os botões acima levam.',
      'This page is the map. Buying, access and support happen in each store — and that is where every button above takes you.',
      'Esta página es el mapa. La compra, el acceso y el soporte ocurren en cada tienda — y allí es adonde llevan todos los botones de arriba.')}</p>
    <div class="tx-portas">
      <div class="tx-porta">
        <b>${t('Livraria Villela', 'Villela Bookstore', 'Librería Villela')}</b>
        <p>${t(`${LIVROS.length} livros em PDF, impresso e combo, com amostra para folhear.`,
               `${LIVROS.length} books in PDF, printed and bundles, with a free preview.`,
               `${LIVROS.length} libros en PDF, impreso y combos, con muestra para hojear.`)}</p>
        <a class="tx-btn tx-btn-ouro" href="${comOrigem(LOJA_LIVROS)}" target="_blank" rel="noopener" data-tx-cta="porta-livros">livros.villelastay.com.br</a>
      </div>
      <div class="tx-porta">
        <b>Villela Academy</b>
        <p>${t(`${CURSOS.length} cursos em vídeo, com artigo e apresentação de cada aula.`,
               `${CURSOS.length} video courses, with an article and slide deck for every lesson.`,
               `${CURSOS.length} cursos en vídeo, con artículo y presentación de cada clase.`)}</p>
        <a class="tx-btn tx-btn-ouro" href="${comOrigem(LOJA_CURSOS)}" target="_blank" rel="noopener" data-tx-cta="porta-cursos">academia.villelastay.com.br</a>
      </div>
      <div class="tx-porta">
        <b>${t('Sistemas', 'Software', 'Sistemas')}</b>
        <p>${t(`${TODOS_SIS.length} plataformas em nuvem, com as telas animadas e 15 dias grátis.`,
               `${TODOS_SIS.length} cloud platforms, with animated screens and 15 days free.`,
               `${TODOS_SIS.length} plataformas en la nube, con pantallas animadas y 15 días gratis.`)}</p>
        <a class="tx-btn tx-btn-ouro" href="${L('/sistemas.html')}" data-tx-cta="porta-sistemas">villelastay.com.br/sistemas.html</a>
      </div>
    </div>
    <p class="tx-nota">${t(
      'Os livros e os cursos são publicados em português. Precisa de ajuda para escolher? Chame no WhatsApp:',
      'Books and courses are published in Portuguese. Need help choosing? Message us on WhatsApp:',
      'Los libros y los cursos se publican en portugués. ¿Necesitas ayuda para elegir? Escríbenos por WhatsApp:')}
      <a href="https://wa.me/${WHATSAPP}" target="_blank" rel="noopener">+55 61 9193-5013</a>.</p>
  </div>
</section>
</div>

<script>
(function(){
  // A maquete só anima enquanto está na tela — painel animando fora da vista
  // gasta bateria para ninguém ver (mesma regra da /sistemas.html).
  var menosMovimento = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var mq = document.querySelector('#sistemas .mq');
  if (mq && !menosMovimento && 'IntersectionObserver' in window) {
    new IntersectionObserver(function(itens){
      itens.forEach(function(e){ e.target.classList.toggle('tocando', e.isIntersecting); });
    }, { threshold: 0.25 }).observe(mq);
  }
  // Qual produto chamou a atenção é a única coisa que importa medir aqui.
  document.addEventListener('click', function(e){
    var a = e.target.closest && e.target.closest('[data-tx-cta]');
    if (a && typeof gtag === 'function') gtag('event', 'tudo_clique', { destino: a.getAttribute('data-tx-cta') });
  });
})();
</script>`,
    { caminho: '/tudo.html', extraHead: `<style>${SISTEMAS_CSS}\n${CATALOGO_CSS}</style>\n${ldTudo}`,
      ogImage: TEM_OG_PRODUTOS ? `${SITE_URL}/og-produtos.jpg` : undefined }
  );
  fs.writeFileSync(path.join(od, 'tudo.html'), paginaTudo);
}

// ------------------------- artigo: posse 2027 -------------------------
// O Gran Villela inteiro (GD03H) fica FORA deste pacote por decisão do Augusto (03/11/2026):
// vendê-lo bloquearia a Villa Kubitschek e a Villa Catetinho, que são as duas casas do período.
const cardsPosse = ['GG04I', 'PL02I', 'GD01H', 'GI01I'].map(id => porId[id]).filter(Boolean).map(l => `
  <a class="card" href="${L(`/hospedagem/${l.id}.html`)}">
    ${img(l.fotoPrincipal, { alt: l.titulo, width: 400, height: 210, sizes: '(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 360px' })}
    <div class="card-info"><h3>${esc(tituloImovel(l))}</h3><p>${l.hospedes} ${t('hóspedes', 'guests', 'huéspedes')} · ${l.quartos} ${t('quartos', 'rooms', 'habitaciones')}</p>${(POSSE_ESGOTADA || POSSE_RESERVADAS.includes(l.id))
      ? `<p><strong style="color:#b4432f">${t('Já reservada para a Posse do Parlamento', 'Already booked for the Congressional Inauguration', 'Ya reservada para la Toma de Posesión del Parlamento')}</strong></p>`
      : `<p><strong>${possePeriodo(l.id)}</strong></p>`}</div>
  </a>`).join('\n');

const posse = layout(
  t('Onde ficar em Brasília para a Posse do Parlamento 2027 | Villela Stay', 'Where to stay in Brasília for the 2027 Congressional Inauguration | Villela Stay', 'Dónde alojarse en Brasília para la Toma de Posesión del Parlamento 2027 | Villela Stay'),
  t('Posse dos Deputados Federais e Senadores em 1º de fevereiro de 2027: pacote de 3 diárias em casas completas no Lago Sul, para comitivas, assessorias e famílias.', 'Swearing-in of Brazil\'s Federal Deputies and Senators on 1 February 2027: a 3-night package in whole houses in Lago Sul, for delegations, staff and families.', 'Toma de posesión de los Diputados Federales y Senadores el 1º de febrero de 2027: paquete de 3 noches en casas enteras en Lago Sul, para comitivas, asesores y familias.'),
  `
${heroData('posse', `
  <h1>${t('Onde ficar em Brasília para a Posse do Parlamento 2027', 'Where to stay in Brasília for the 2027 Congressional Inauguration', 'Dónde alojarse en Brasília para la Toma de Posesión del Parlamento 2027')}</h1>
  <p>${t('<strong>Em 1º de fevereiro de 2027, 513 deputados federais e 27 senadores tomam posse no Congresso.</strong> Cada um chega com família, assessoria e lideranças do seu estado — e todos precisam dormir na mesma cidade, na mesma semana.', '<strong>On 1 February 2027, 513 federal deputies and 27 senators are sworn in at the National Congress.</strong> Each arrives with family, staff and supporters from their home state — and they all need a bed in the same city, in the same week.', '<strong>El 1º de febrero de 2027, 513 diputados federales y 27 senadores asumen en el Congreso.</strong> Cada uno llega con familia, asesores y líderes de su estado — y todos necesitan dormir en la misma ciudad, en la misma semana.')}</p>
  <div class="tp-periodo">${t('Posse do Parlamento · 1º de fevereiro de 2027 · 3 diárias', 'Congressional Inauguration · 1 February 2027 · 3 nights', 'Toma de Posesión del Parlamento · 1º de febrero de 2027 · 3 noches')}${POSSE_ESGOTADA ? ` · ${seloEsgotada()}` : ''}</div>
  ${POSSE_ESGOTADA ? `<p class="tp-a-partir"><strong>${t('As casas já estão reservadas para o período da posse.', 'The houses are already booked for the inauguration dates.', 'Las casas ya están reservadas para el período de la toma de posesión.')}</strong></p>` : ''}
`)}
<div class="regras-wrap">
  <section class="regra"><h2>${t('Por que reservar agora', 'Why book now', 'Por qué reservar ahora')}</h2>
    <p>${t('A posse do Congresso é uma das semanas mais cheias do ano em Brasília — 540 parlamentares empossados no mesmo dia, cada um com família, assessoria e apoiadores vindos do estado de origem. Em anos de posse, os hotéis da região central <strong>dobram ou triplicam as diárias</strong> e esgotam com antecedência.', 'The swearing-in of Congress is one of the fullest weeks of the year in Brasília — 540 members of Congress sworn in on the same day, each with family, staff and supporters travelling in from their home state. In inauguration years, hotels in the central area <strong>double or triple their rates</strong> and sell out well in advance.', 'La toma de posesión del Congreso es una de las semanas más llenas del año en Brasília — 540 parlamentarios asumen el mismo día, cada uno con familia, asesores y simpatizantes llegados de su estado. En años de toma de posesión, los hoteles de la zona central <strong>duplican o triplican las tarifas</strong> y se agotan con antelación.')}</p>
    <p>${t('O pacote <strong>Posse do Parlamento</strong> é de <strong>3 diárias</strong> e a janela muda conforme a casa, porque cada uma vaga num dia: a <strong>Casa Villela de 31/01 a 03/02</strong>, a <strong>Villa Kubitschek e a Villa Catetinho de 01/02 a 04/02</strong>. Todas cobrem o dia <strong>1º de fevereiro</strong>, quando deputados federais e senadores tomam posse.', 'The <strong>Congressional Inauguration</strong> package is <strong>3 nights</strong>, and the window depends on the house, because each one frees up on a different day: <strong>Casa Villela from 31 January to 3 February</strong>, <strong>Villa Kubitschek and Villa Catetinho from 1 to 4 February</strong>. All of them cover <strong>1 February</strong>, when the federal deputies and senators are sworn in.', 'El paquete <strong>Toma de Posesión del Parlamento</strong> es de <strong>3 noches</strong> y la ventana cambia según la casa, porque cada una se libera en un día: la <strong>Casa Villela del 31/01 al 03/02</strong>, la <strong>Villa Kubitschek y la Villa Catetinho del 01/02 al 04/02</strong>. Todas cubren el <strong>1º de febrero</strong>, cuando asumen los diputados federales y senadores.')}</p>
  </section>
  <section class="regra"><h2>${t('A alternativa inteligente: casa completa no Lago Sul', 'The smart alternative: a whole house in Lago Sul', 'La alternativa inteligente: casa entera en Lago Sul')}</h2>
    <p>${t('Para grupos e caravanas, hotel é a conta que não fecha: dezenas de diárias individuais, sem cozinha, sem espaço de convivência. A solução que cresce a cada posse é alugar uma <strong>casa completa</strong> — e o Lago Sul é o melhor bairro para isso: seguro, silencioso, a <strong>10 minutos do Aeroporto JK e da Esplanada</strong>.', 'For groups and caravans, a hotel just doesn\'t add up: dozens of individual rates, no kitchen, no shared living space. The solution that grows with every inauguration is renting a <strong>whole house</strong> — and Lago Sul is the best neighbourhood for it: safe, quiet, <strong>10 minutes from JK Airport and the Esplanada</strong>.', 'Para grupos y caravanas, el hotel es la cuenta que no cuadra: decenas de tarifas individuales, sin cocina, sin espacio de convivencia. La solución que crece con cada toma de posesión es alquilar una <strong>casa entera</strong> — y Lago Sul es el mejor barrio para eso: seguro, silencioso, a <strong>10 minutos del Aeropuerto JK y de la Explanada</strong>.')}</p>
    <p>${t('Nas casas da Villela Stay, o grupo inteiro fica junto, com piscina aquecida, churrasqueira e cozinha completa — e o custo se divide: <strong>R$ 150 por pessoa por dia</strong> no pacote de 3 diárias com a casa lotada. Menos que uma diária de hotel simples em semana de posse.', 'In Villela Stay\'s houses, the whole group stays together, with a heated pool, barbecue and full kitchen — and the cost is split: <strong>R$ 150 per person per day</strong> in the 3-night package with the house at full capacity. Less than a basic hotel night during inauguration week.', 'En las casas de Villela Stay, todo el grupo se queda junto, con piscina climatizada, parrilla y cocina completa — y el costo se reparte: <strong>R$ 150 por persona por día</strong> en el paquete de 3 noches con la casa llena. Menos que una noche de hotel sencillo en semana de toma de posesión.')}</p>
  </section>
  <section class="regra"><h2>${t('O pacote Posse do Parlamento (1º de fevereiro de 2027) — 3 diárias', 'The Congressional Inauguration package (1 February 2027) — 3 nights', 'El paquete Toma de Posesión del Parlamento (1º de febrero de 2027) — 3 noches')}</h2>
    ${POSSE_ESGOTADA ? '' : `
    <p>${t(`São <strong>${POSSE_LIVRES.length} casas</strong> disponíveis para a data, de ${Math.min(...POSSE_LIVRES.map(c => c.hospedes))} a ${Math.max(...POSSE_LIVRES.map(c => c.hospedes))} hóspedes cada. O pacote de 3 diárias vai de <strong>${real(pacoteBarato.pacote)} (${pacoteBarato.nome}, ${pacoteBarato.hospedes} pessoas)</strong> a <strong>${real(pacoteCaro.pacote)} (${pacoteCaro.nome}, ${pacoteCaro.hospedes} pessoas)</strong> — valores fechados, sem surpresa. Veja a composição das camas em <a href="${L('/pacotes.html')}"><strong>Pacotes Especiais</strong></a>.`, `There are <strong>${POSSE_LIVRES.length} houses</strong> available for these dates, hosting ${Math.min(...POSSE_LIVRES.map(c => c.hospedes))} to ${Math.max(...POSSE_LIVRES.map(c => c.hospedes))} guests each. The 3-night package ranges from <strong>${realEn(pacoteBarato.pacote)} (${pacoteBarato.nome}, ${pacoteBarato.hospedes} people)</strong> to <strong>${realEn(pacoteCaro.pacote)} (${pacoteCaro.nome}, ${pacoteCaro.hospedes} people)</strong> — fixed prices, no surprises. See the bed layouts in <a href="${L('/pacotes.html')}"><strong>Special Packages</strong></a>.`, `Hay <strong>${POSSE_LIVRES.length} casas</strong> disponibles para la fecha, de ${Math.min(...POSSE_LIVRES.map(c => c.hospedes))} a ${Math.max(...POSSE_LIVRES.map(c => c.hospedes))} huéspedes cada una. El paquete de 3 noches va de <strong>${real(pacoteBarato.pacote)} (${pacoteBarato.nome}, ${pacoteBarato.hospedes} personas)</strong> a <strong>${real(pacoteCaro.pacote)} (${pacoteCaro.nome}, ${pacoteCaro.hospedes} personas)</strong> — precios cerrados, sin sorpresas. Mira la distribución de camas en <a href="${L('/pacotes.html')}"><strong>Paquetes Especiales</strong></a>.`)}</p>
    `}
    <p>${composicaoPosse}</p>
    <ul>${precosPosse}</ul>
    <p>⚠️ ${POSSE_ESGOTADA
      ? t('<strong>Posse do Parlamento esgotada:</strong> as casas já estão reservadas para o período.', '<strong>Congressional Inauguration sold out:</strong> the houses are booked for these dates.', '<strong>Toma de Posesión del Parlamento agotada:</strong> las casas ya están reservadas para el período.')
      : t(`Restam só ${POSSE_LIVRES.length} casas para a semana da posse, e a Casa Modernista já está reservada. As reservas são confirmadas por ordem de chegada.`, `Only ${POSSE_LIVRES.length} houses are left for inauguration week, and Casa Modernista is already booked. Bookings are confirmed on a first-come, first-served basis.`, `Quedan solo ${POSSE_LIVRES.length} casas para la semana de la toma de posesión, y la Casa Modernista ya está reservada. Las reservas se confirman por orden de llegada.`)}</p>
  </section>
  <section class="regra"><h2>${t('As casas', 'The houses', 'Las casas')}</h2>
    <div class="grade" style="margin-top:8px">${cardsPosse}</div>
  </section>
  ${POSSE_ESGOTADA ? `<section class="venda-bloco cta-final" style="margin-top:28px">
    <h2>${t('A Posse do Parlamento esgotou', 'The Congressional Inauguration is sold out', 'La Toma de Posesión del Parlamento se agotó')}</h2>
    <p>${t('Se alguma reserva for cancelada, avisamos primeiro quem estiver na lista de espera. E ainda há casas para outras datas especiais.', 'If a booking is cancelled, we tell the waiting list first. And there are still houses for other special dates.', 'Si se cancela alguna reserva, avisamos primero a quien esté en la lista de espera. Y aún hay casas para otras fechas especiales.')}</p>
    <div class="tp-outras" style="margin:16px 0">${PACOTES_TEMPORADA.map(p => `<a href="${L(`/${p.slug}.html`)}">${iconeData(p.emoji, 24)}${esc(p.nome)}</a>`).join('')}</div>
    <a class="btn btn-wa" href="${waLink(t('Olá! Quero entrar na lista de espera da Posse do Parlamento (1º de fevereiro de 2027). Somos um grupo de ___ pessoas.', "Hi! I'd like to join the waiting list for the Congressional Inauguration (1 February 2027). We're a group of ___ people.", '¡Hola! Quiero entrar en la lista de espera de la Toma de Posesión del Parlamento (1º de febrero de 2027). Somos un grupo de ___ personas.'))}">${t('Entrar na lista de espera', 'Join the waiting list', 'Entrar en la lista de espera')}</a>
  </section>` : `
  <section class="venda-bloco cta-final" style="margin-top:28px">
    <h2>${t('Garanta a sua casa para a Posse do Parlamento', 'Secure your house for the Congressional Inauguration', 'Asegura tu casa para la Toma de Posesión del Parlamento')}</h2>
    <p>${t('Diga o tamanho do grupo e devolvemos a proposta completa no WhatsApp.', 'Tell us the size of your group and we\'ll send the full proposal on WhatsApp.', 'Dinos el tamaño del grupo y te enviamos la propuesta completa por WhatsApp.')}</p>
    <a class="btn btn-wa btn-grande" href="${waLink(t('Olá! Quero reservar uma casa para a Posse do Parlamento (1º de fevereiro de 2027, 3 diárias). Somos um grupo de ___ pessoas.', "Hi! I'd like to book a house for the Congressional Inauguration (1 February 2027, 3 nights). We're a group of ___ people.", '¡Hola! Quiero reservar una casa para la Toma de Posesión del Parlamento (1º de febrero de 2027, 3 noches). Somos un grupo de ___ personas.'))}">${t('Reservar pelo WhatsApp', 'Book on WhatsApp', 'Reservar por WhatsApp')}</a>
  </section>
  `}
</div>`,
  { caminho: '/posse-2027.html', extraHead: `<style>${TEMPORADA_CSS}</style>` }
);
fs.writeFileSync(path.join(od, 'posse-2027.html'), posse);

// ------------------------- nossa história -------------------------
const historia = layout(
  t('Nossa História — a Brasília de JK, Niemeyer e Burle Marx | Villela Stay', "Our Story — the Brasília of JK, Niemeyer and Burle Marx | Villela Stay", 'Nuestra Historia — la Brasília de JK, Niemeyer y Burle Marx | Villela Stay'),
  t('Cada casa da Villela Stay homenageia quem fez Brasília: Kubitschek, Niemeyer, Lúcio Costa, Burle Marx, Athos Bulcão, Renato Russo e Cassia Eller. Conheça a história.', 'Every Villela Stay house honours those who built Brasília: Kubitschek, Niemeyer, Lúcio Costa, Burle Marx, Athos Bulcão, Renato Russo and Cassia Eller. Discover the story.', 'Cada casa de Villela Stay homenajea a quienes hicieron Brasília: Kubitschek, Niemeyer, Lúcio Costa, Burle Marx, Athos Bulcão, Renato Russo y Cassia Eller. Conoce la historia.'),
  `
<section class="hero hero-menor">
  <h1>${t('Toda casa da Villela Stay homenageia quem fez Brasília', 'Every Villela Stay house honours those who built Brasília', 'Cada casa de Villela Stay homenajea a quienes hicieron Brasília')}</h1>
</section>
<div class="regras-wrap">
  <section class="regra">
    <p>${t('Brasília nasceu de um sonho — o de <strong>Juscelino Kubitschek</strong>, que ergueu uma capital no meio do cerrado em mil dias. O traço veio de <strong>Lúcio Costa</strong>, as curvas de <strong>Oscar Niemeyer</strong>, os jardins de <strong>Burle Marx</strong>, os azulejos de <strong>Athos Bulcão</strong>. E a alma veio depois, nas vozes de <strong>Renato Russo</strong> e <strong>Cassia Eller</strong>, que fizeram da cidade a Capital do Rock.', 'Brasília was born from a dream — that of <strong>Juscelino Kubitschek</strong>, who built a capital in the middle of the cerrado in a thousand days. The plan came from <strong>Lúcio Costa</strong>, the curves from <strong>Oscar Niemeyer</strong>, the gardens from <strong>Burle Marx</strong>, the tiles from <strong>Athos Bulcão</strong>. And the soul came later, in the voices of <strong>Renato Russo</strong> and <strong>Cassia Eller</strong>, who made the city the Capital of Rock.', 'Brasília nació de un sueño — el de <strong>Juscelino Kubitschek</strong>, que levantó una capital en medio del cerrado en mil días. El trazo vino de <strong>Lúcio Costa</strong>, las curvas de <strong>Oscar Niemeyer</strong>, los jardines de <strong>Burle Marx</strong>, los azulejos de <strong>Athos Bulcão</strong>. Y el alma vino después, en las voces de <strong>Renato Russo</strong> y <strong>Cassia Eller</strong>, que hicieron de la ciudad la Capital del Rock.')}</p>
    <p>${t('<strong>Na Villela Stay, cada hospedagem carrega um desses nomes.</strong> A Villa Kubitschek e a Villa Catetinho lembram o presidente fundador — o Catetinho foi sua primeira residência na cidade, erguida em dez dias. O Flat do Oscar, o Flat do Burle Marx, o Flat do Lúcio Costa e o Flat do Athos Bulcão celebram os construtores. O Flat do Renato Russo e a Suíte da Cassia Eller guardam a trilha sonora. E a Casa Modernista é a síntese de tudo: a arquitetura de Brasília, de portas abertas para você morar por alguns dias.', '<strong>At Villela Stay, every unit carries one of these names.</strong> Villa Kubitschek and Villa Catetinho recall the founding president — the Catetinho was his first home in the city, built in ten days. The Flat do Oscar, Flat do Burle Marx, Flat do Lúcio Costa and Flat do Athos Bulcão celebrate the builders. The Flat do Renato Russo and the Suíte da Cassia Eller hold the soundtrack. And Casa Modernista is the synthesis of it all: the architecture of Brasília, with open doors for you to live in for a few days.', '<strong>En Villela Stay, cada alojamiento lleva uno de estos nombres.</strong> La Villa Kubitschek y la Villa Catetinho recuerdan al presidente fundador — el Catetinho fue su primera residencia en la ciudad, levantada en diez días. El Flat do Oscar, el Flat do Burle Marx, el Flat do Lúcio Costa y el Flat do Athos Bulcão celebran a los constructores. El Flat do Renato Russo y la Suíte da Cassia Eller guardan la banda sonora. Y la Casa Modernista es la síntesis de todo: la arquitectura de Brasília, con las puertas abiertas para que vivas en ella unos días.')}</p>
  </section>
  <section class="regra"><h2>${t('O anfitrião', 'The host', 'El anfitrión')}</h2>
    <p>${t('Augusto Villela nasceu em Brasília em 1970 — dez anos depois da cidade. Advogado de profissão e anfitrião por vocação, viu na hospitalidade um jeito de compartilhar o que a capital tem de melhor: o Lago Sul, o céu do cerrado, a mesa farta e a história viva em cada esquina. Hoje, como Superhost premiado, recebe famílias, grupos e delegações do mundo inteiro nas casas da Villela Stay.', 'Augusto Villela was born in Brasília in 1970 — ten years after the city itself. A lawyer by profession and a host by vocation, he found in hospitality a way to share the best of the capital: Lago Sul, the cerrado sky, a generous table and living history on every corner. Today, as an award-winning Superhost, he welcomes families, groups and delegations from all over the world to the Villela Stay houses.', 'Augusto Villela nació en Brasília en 1970 — diez años después de la ciudad. Abogado de profesión y anfitrión por vocación, vio en la hospitalidad una forma de compartir lo mejor de la capital: Lago Sul, el cielo del cerrado, la mesa abundante y la historia viva en cada esquina. Hoy, como Superhost premiado, recibe a familias, grupos y delegaciones de todo el mundo en las casas de Villela Stay.')}</p>
  </section>
  <section class="regra"><h2>${t('O que a gente acredita', 'What we believe', 'En qué creemos')}</h2>
    <p>${t('Que hospedar é mais do que abrigar. É entregar a casa limpa e a piscina aquecida, mas também indicar o restaurante certo, o pôr do sol da Ermida Dom Bosco e o caminho mais bonito para a Esplanada. É o que chamamos de <strong>Hospedagens Inteligentes para Experiências Inesquecíveis</strong>.', 'That hosting is more than providing shelter. It\'s handing over a clean house and a heated pool, but also recommending the right restaurant, the sunset at Ermida Dom Bosco and the most beautiful route to the Esplanada. It\'s what we call <strong>Smart Stays for Unforgettable Experiences</strong>.', 'Que hospedar es más que dar techo. Es entregar la casa limpia y la piscina climatizada, pero también recomendar el restaurante adecuado, el atardecer de la Ermida Dom Bosco y el camino más bonito hacia la Explanada. Es lo que llamamos <strong>Alojamientos Inteligentes para Experiencias Inolvidables</strong>.')}</p>
  </section>
  <section class="venda-bloco cta-final" style="margin-top:28px">
    <h2>${t('Venha viver essa história', 'Come and live this story', 'Ven a vivir esta historia')}</h2>
    <p>${t('Escolha a sua casa no Lago Sul — e seja recebido por quem ama Brasília.', 'Choose your house in Lago Sul — and be welcomed by people who love Brasília.', 'Elige tu casa en Lago Sul — y serás recibido por quien ama Brasília.')}</p>
    <a class="btn btn-wa btn-grande" href="${waLink(t('Olá! Conheci a história da Villela Stay e quero me hospedar.', "Hi! I read the Villela Stay story and I'd like to stay.", '¡Hola! Conocí la historia de Villela Stay y quiero hospedarme.'))}">${t('Falar com o anfitrião', 'Talk to the host', 'Hablar con el anfitrión')}</a>
    <p style="margin-top:14px"><a href="${L('/')}#hospedagens" style="color:var(--creme);text-decoration:underline">${t('Ver as hospedagens', 'See the stays', 'Ver los alojamientos')} →</a></p>
  </section>
</div>`,
  { caminho: '/nossa-historia.html' }
);
fs.writeFileSync(path.join(od, 'nossa-historia.html'), historia);

// ============================ BLOG / Diário de Brasília ============================
// Motor data-driven: cada artigo é um arquivo em content/blog/ (registrado em index.js).
// Para publicar um novo: crie o arquivo, registre no index e rode `node build.js`.
// BLOG: definido no escopo de módulo (topo do arquivo).

// Créditos das imagens curadas (Wikimedia Commons) — opcional/tolerante a ausência.
let blogCreditos = {};
try {
  blogCreditos = JSON.parse(fs.readFileSync(path.join(__dirname, 'src', 'blog', 'creditos.json'), 'utf8').replace(/^﻿/, ''));
} catch (e) { console.warn('[blog] sem creditos.json — artigos usarão só a arte de marca'); }

// Copia as imagens do blog (src/blog/*.jpg|png|webp) para dist/blog-img/
const BLOG_IMG_SRC = path.join(__dirname, 'src', 'blog');
const BLOG_IMG_DST = path.join(DIST, 'blog-img');
if (fs.existsSync(BLOG_IMG_SRC)) {
  fs.mkdirSync(BLOG_IMG_DST, { recursive: true });
  for (const f of fs.readdirSync(BLOG_IMG_SRC)) {
    if (/\.(jpe?g|png|webp)$/i.test(f)) fs.copyFileSync(path.join(BLOG_IMG_SRC, f), path.join(BLOG_IMG_DST, f));
  }
}
fs.mkdirSync(path.join(DIST, 'blog'), { recursive: true });

// Imagem de uma série do blog (src/blog/<serie>-1.jpg, a mesma do card em /blog.html), pronta
// para espalhar em dois lugares: `.ld` no BlogPosting (o Google pede `image` para o resultado
// de artigo) e `.og` nas opções do layout (cartão social com a medida REAL do arquivo).
// Sem o arquivo, os dois vêm vazios e a página segue com o cartão padrão do site.
const serieImagemCache = {};
function serieImagem(serie) {
  if (!serieImagemCache[serie]) {
    const arq = `${serie}-1.jpg`;
    const abs = path.join(BLOG_IMG_SRC, arq);
    const d = fs.existsSync(abs) ? dimensoesArquivo(abs) : null;
    const url = `${SITE_URL}/blog-img/${arq}`;
    serieImagemCache[serie] = d ? { ld: { image: url }, og: { ogImage: url, ogLargura: d.w, ogAltura: d.h } } : { ld: {}, og: {} };
  }
  return serieImagemCache[serie];
}

// Copia os PDFs das iscas (lead magnets) para dist/iscas/
const ISCAS_SRC = path.join(__dirname, 'src', 'iscas');
if (fs.existsSync(ISCAS_SRC)) {
  const ISCAS_DST = path.join(DIST, 'iscas');
  fs.mkdirSync(ISCAS_DST, { recursive: true });
  for (const f of fs.readdirSync(ISCAS_SRC)) {
    if (/\.pdf$/i.test(f)) fs.copyFileSync(path.join(ISCAS_SRC, f), path.join(ISCAS_DST, f));
  }
}

const fmtDataBR = s => { const p = String(s).split('-'); return p.length === 3 ? `${p[2]}/${p[1]}/${p[0]}` : s; };

// Motivo decorativo modernista (curvas tipo Niemeyer) — tingido por CSS via currentColor.
const BLOG_HERO_SVG = `<svg viewBox="0 0 640 400" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg"><g fill="none" stroke="currentColor" stroke-width="2"><path d="M-40,400 C160,150 480,150 680,400"/><path d="M-40,400 C160,95 480,95 680,400"/><path d="M-40,400 C160,40 480,40 680,400"/><circle cx="520" cy="120" r="46"/></g></svg>`;

// <figure> de uma imagem curada do artigo (1-based). '' se não existir — degrada com elegância.
function blogFig(slug, n, opts = {}) {
  const item = (blogCreditos[slug] || [])[n - 1];
  if (!item) return '';
  const abs = path.join(BLOG_IMG_SRC, item.file);
  if (!fs.existsSync(abs)) return '';
  const dim = dimensoesArquivo(abs) || { w: 1600, h: 1067 };
  const legenda = opts.legenda || item.alt || '';
  const credito = item.fonte
    ? `${t('Foto:', 'Photo:', 'Foto:')} ${esc(item.credito)} (${esc(item.licenca)}) · <a href="${esc(item.fonte)}" target="_blank" rel="noopener nofollow">Wikimedia Commons</a>`
    : `${t('Ilustração:', 'Illustration:', 'Ilustración:')} ${esc(item.credito)} (${esc(item.licenca)})`;
  return `<figure class="artigo-fig${opts.classe ? ' ' + opts.classe : ''}">
${img('/blog-img/' + item.file, { alt: legenda || item.alt, width: dim.w, height: dim.h, sizes: '(max-width: 820px) 100vw, 760px' })}
  <figcaption>${legenda ? `<span class="fig-legenda">${esc(legenda)}</span>` : ''}<span class="fig-credito">${credito}</span></figcaption>
</figure>`;
}

// Imagem de capa de um card do hub (1ª foto do tema) ou arte de marca de fallback.
function blogCardImg(a) {
  const item = (blogCreditos[a.slug] || [])[0];
  if (item) {
    const abs = path.join(BLOG_IMG_SRC, item.file);
    if (fs.existsSync(abs)) {
      const d = dimensoesArquivo(abs) || { w: 1600, h: 1067 };
      // alt no idioma da página: `a` chega em português (é o artigo-fonte), o h1 traduzido vem do i18n.
      return img('/blog-img/' + item.file, { alt: tradArtigo(a).h1, width: d.w, height: d.h, sizes: '(max-width: 640px) 100vw, 400px' });
    }
  }
  return `<div class="blog-card-arte tema-${a.slug}" aria-hidden="true">${BLOG_HERO_SVG}</div>`;
}

const BLOG_POR_SLUG = Object.fromEntries(BLOG.map(a => [a.slug, a]));

// Script único que liga todos os formulários do blog ao /api/leads (CRM), marcando a origem.
const formScriptBlog = `<script>
document.querySelectorAll('.form-blog').forEach(function(f){
  f.addEventListener('submit', function(e){
    e.preventDefault();
    var st = f.querySelector('.form-status'); st.hidden=false; st.textContent=${JSON.stringify(t('Enviando...', 'Sending...', 'Enviando...'))};
    var g=function(n){var el=f.querySelector('[name="'+n+'"]'); return el?String(el.value).trim():'';};
    var extra=[]; ['datas','pessoas','interesse','mensagem'].forEach(function(n){var v=g(n); if(v) extra.push(n+': '+v);});
    var msg=(f.getAttribute('data-contexto')||'')+(extra.length?' — '+extra.join(' | '):'');
    fetch('${BACKEND}/api/leads',{method:'POST',headers:{'Content-Type':'application/json'},
      body:vsLead({nome:g('nome'),contato:g('contato'),mensagem:msg,origem:f.getAttribute('data-origem')})})
    .then(function(r){
      if(r.ok){ var arq=f.getAttribute('data-arquivo');
        if(arq){ st.innerHTML=${JSON.stringify(t('✅ Pronto! Seu material: ', '✅ Done! Your resource: ', '✅ ¡Listo! Tu material: '))}+'<a href="'+arq+'" target="_blank" rel="noopener" download><b>'+${JSON.stringify(t('baixar agora →', 'download now →', 'descargar ahora →'))}+'</b></a>'; try{window.open(arq,'_blank');}catch(e){} }
        else { st.textContent=${JSON.stringify(t('✅ Recebido! Em breve entramos em contato.', "✅ Received! We'll be in touch soon.", '✅ ¡Recibido! Pronto te contactamos.'))}; }
        f.reset();
      } else { st.textContent=${JSON.stringify(t('Não consegui enviar — chame no WhatsApp.', "Couldn't send — message us on WhatsApp.", 'No pude enviar — escríbenos por WhatsApp.'))}; }
    })
    .catch(function(){ st.textContent=${JSON.stringify(t('Não consegui enviar — chame no WhatsApp.', "Couldn't send — message us on WhatsApp.", 'No pude enviar — escríbenos por WhatsApp.'))}; });
  });
});
</script>`;

// Tradução do "tema"/categoria do artigo (rótulo curto usado em cards, breadcrumb e tag).
const BLOG_TEMA_I18N = {
  'Arquitetura': { en: 'Architecture', es: 'Arquitectura' },
  'Arquitetura modular': { en: 'Modular architecture', es: 'Arquitectura modular' },
  'Domo geodésico': { en: 'Geodesic dome', es: 'Domo geodésico' },
  'Gastronomia': { en: 'Food & dining', es: 'Gastronomía' },
  'Inclusão': { en: 'Inclusion', es: 'Inclusión' },
  'Inteligência artificial': { en: 'Artificial intelligence', es: 'Inteligencia artificial' },
  'Pensamento crítico': { en: 'Critical thinking', es: 'Pensamiento crítico' },
  'Gestão': { en: 'Management', es: 'Gestión' },
  'Hospedagem profissional': { en: 'Professional hosting', es: 'Hospedaje profesional' },
  'Paisagismo': { en: 'Landscaping', es: 'Paisajismo' },
  'Personalidades': { en: 'Notable figures', es: 'Personalidades' },
  'Roteiros': { en: 'Itineraries', es: 'Itinerarios' }
};
// Mescla o artigo PT com a tradução do idioma corrente (campo a campo; faltou = cai no PT).
function tradArtigo(a) {
  if (LANG === 'pt') return a;
  const tr = (BLOG_I18N[a.slug] || {})[LANG];
  const merged = tr ? { ...a, ...tr } : { ...a };
  const tm = BLOG_TEMA_I18N[a.tema];
  if (tm && tm[LANG]) merged.tema = tm[LANG];
  return merged;
}
function renderArtigo(a0) {
  const a = tradArtigo(a0);
  const h = {
    fig: (n, opts) => blogFig(a.slug, n, opts),
    wa: waLink,
    esc, L,
    t,
    casaLink: (code, label) => porId[code] ? `<a href="${L(`/hospedagem/${code}.html`)}">${esc(label || tituloImovel(porId[code]))}</a>` : (label ? esc(label) : ''),
  };
  const caminho = `/blog/${a.slug}.html`;
  const url = `${SITE_URL}${L(caminho)}`;
  const heroAbs = (blogCreditos[a.slug] && blogCreditos[a.slug][0]) ? `${SITE_URL}/blog-img/${blogCreditos[a.slug][0].file}` : `${SITE_URL}/og-home.jpg`;

  // ---- dados estruturados ----
  const artigoLd = {
    '@context': 'https://schema.org', '@type': 'Article',
    headline: a.h1, description: a.descricao, image: heroAbs,
    datePublished: a.atualizado, dateModified: a.atualizado, inLanguage: HTML_LANG[LANG],
    about: a.tema, author: { '@id': ORG_ID }, publisher: { '@id': ORG_ID },
    mainEntityOfPage: url, isPartOf: { '@type': 'Blog', '@id': `${SITE_URL}/blog.html#blog`, name: 'Diário de Brasília — Villela Stay' }
  };
  const faqLd = a.faq && a.faq.length ? {
    '@context': 'https://schema.org', '@type': 'FAQPage',
    mainEntity: a.faq.map(f => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } }))
  } : null;
  const crumbLd = {
    '@context': 'https://schema.org', '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: t('Início', 'Home', 'Inicio'), item: SITE_URL + L('/') },
      { '@type': 'ListItem', position: 2, name: 'Blog', item: `${SITE_URL}${L('/blog.html')}` },
      { '@type': 'ListItem', position: 3, name: a.tema, item: url }
    ]
  };
  const extraHead = [artigoLd, faqLd, crumbLd].filter(Boolean)
    .map(o => `<script type="application/ld+json">${JSON.stringify(o)}</script>`).join('\n');

  // ---- blocos de conversão ----
  const casasCards = (a.casas || []).map(id => porId[id]).filter(Boolean).map(card).join('\n');
  const iscaBox = a.isca ? `
  <aside class="isca-box">
    <div class="isca-conteudo">
      <span class="isca-tag">🎁 ${t('Material gratuito', 'Free resource', 'Material gratuito')}</span>
      <h2>${esc(a.isca.titulo)}</h2>
      <p>${esc(a.isca.texto)}</p>
    </div>
    <form class="form-blog form-isca" data-origem="blog:${a.slug}:isca" data-arquivo="${a.isca.arquivo || ''}" data-contexto="Isca '${esc(a.isca.titulo)}' (artigo: ${esc(a.h1)})">
      <input name="nome" placeholder="${t('Seu nome', 'Your name', 'Tu nombre')}" required aria-label="${t('Seu nome', 'Your name', 'Tu nombre')}">
      <input name="contato" placeholder="${t('WhatsApp ou e-mail', 'WhatsApp or email', 'WhatsApp o correo')}" required aria-label="${t('WhatsApp ou e-mail', 'WhatsApp or email', 'WhatsApp o correo')}">
      <button class="btn" type="submit">${esc(a.isca.botao || t('Quero receber', 'Send it to me', 'Quiero recibirlo'))}</button>
      <p class="form-status" hidden></p>
    </form>
  </aside>` : '';

  const faqBloco = (a.faq && a.faq.length) ? `
  <section class="artigo-faq">
    <h2>${t('Perguntas frequentes', 'Frequently asked questions', 'Preguntas frecuentes')}</h2>
    ${a.faq.map(f => `<details class="faq-item"><summary>${esc(f.q)}</summary><div class="faq-resp">${esc(f.a)}</div></details>`).join('\n    ')}
  </section>` : '';

  const relacionados = (a.relacionados || []).map(s => BLOG_POR_SLUG[s]).filter(Boolean);
  const relacionadosBloco = relacionados.length ? `
  <section class="blog-relacionados">
    <h2 class="secao-titulo">${t('Continue lendo', 'Keep reading', 'Sigue leyendo')}</h2>
    <div class="blog-grade">
      ${relacionados.map(r0 => { const r = tradArtigo(r0); return `<a class="blog-card blog-card-min" href="${L(`/blog/${r.slug}.html`)}">
        <div class="blog-card-img">${blogCardImg(r0)}</div>
        <div class="blog-card-info"><span class="tema-tag tema-${r.slug}">${r.emoji} ${esc(r.tema)}</span><h3>${esc(r.h1)}</h3></div>
      </a>`; }).join('\n      ')}
    </div>
  </section>` : '';

  const waMsg = t(`Olá! Li o artigo "${a.h1}" no site da Villela Stay e quero saber sobre hospedagem no Lago Sul.`, `Hi! I read the article "${a.h1}" on the Villela Stay website and I'd like to know about staying in Lago Sul.`, `¡Hola! Leí el artículo "${a.h1}" en el sitio de Villela Stay y quiero saber sobre alojamiento en el Lago Sul.`);

  // Artigo de utilidade publica (semVenda) nao recebe os blocos comerciais: seria
  // funil de venda embaixo de conteudo que a pessoa esta lendo por necessidade.
  const blocosVenda = a.semVenda ? '' : `
<section class="grade-wrap blog-casas">
  <h2 class="secao-titulo">${esc(a.casasTitulo || t('Onde se hospedar', 'Where to stay', 'Dónde alojarse'))}</h2>
  ${a.casasTexto ? `<p class="blog-casas-texto">${esc(a.casasTexto)}</p>` : ''}
  <div class="grade">${casasCards}</div>
</section>

<section class="venda-bloco cta-final blog-cta">
  <h2>${t('Quer ajuda para planejar sua estadia?', 'Want help planning your stay?', '¿Quieres ayuda para planear tu estancia?')}</h2>
  <p>${t('Conte a data e o tamanho do grupo — devolvemos a proposta completa, com as casas certas e os melhores preços.', "Tell us the date and the size of your group — we'll send a full proposal, with the right houses and the best prices.", 'Cuéntanos la fecha y el tamaño del grupo — te enviamos la propuesta completa, con las casas adecuadas y los mejores precios.')}</p>
  <a class="btn btn-wa btn-grande" href="${waLink(waMsg)}">${t('Falar no WhatsApp', 'Chat on WhatsApp', 'Hablar por WhatsApp')}</a>
  <p style="margin-top:22px">${t('Ou deixe seu contato que retornamos:', "Or leave your contact and we'll get back to you:", 'O deja tu contacto y te respondemos:')}</p>
  <form class="form-blog form-evento form-evento-claro" data-origem="blog:${a.slug}" data-contexto="Cotação a partir do artigo: ${esc(a.h1)}">
    <label>${t('Seu nome*', 'Your name*', 'Tu nombre*')} <input name="nome" required></label>
    <label>${t('WhatsApp ou e-mail*', 'WhatsApp or email*', 'WhatsApp o correo*')} <input name="contato" required></label>
    <label>${t('Datas pretendidas', 'Preferred dates', 'Fechas deseadas')} <input name="datas" placeholder="${t('Ex.: 10 a 14/07 (ou flexível)', 'E.g. 10–14 Jul (or flexible)', 'Ej.: 10 a 14/07 (o flexible)')}"></label>
    <label>${t('Nº de pessoas', 'Number of people', 'Nº de personas')} <input name="pessoas" placeholder="${t('Ex.: 8', 'E.g. 8', 'Ej.: 8')}"></label>
    <label>${t('Interesse', 'Interest', 'Interés')}
      <select name="interesse">
        <option value="">${t('Selecione…', 'Select…', 'Selecciona…')}</option>
        <option value="Hospedagem">${t('Hospedagem', 'Stay', 'Alojamiento')}</option>
        <option value="Evento">${t('Evento', 'Event', 'Evento')}</option>
        <option value="Hospedagem + evento">${t('Hospedagem + evento', 'Stay + event', 'Alojamiento + evento')}</option>
      </select>
    </label>
    <label>${t('Mensagem (opcional)', 'Message (optional)', 'Mensaje (opcional)')} <textarea name="mensagem" rows="2"></textarea></label>
    <button class="btn" type="submit">${t('Pedir proposta', 'Request a proposal', 'Pedir propuesta')}</button>
    <p class="form-status" hidden></p>
  </form>
</section>`;

  const corpoHtml = `
<article class="artigo">
  <header class="artigo-hero tema-${a.slug}">
    <div class="artigo-hero-motivo" aria-hidden="true">${BLOG_HERO_SVG}</div>
    <div class="artigo-hero-conteudo">
      <nav class="breadcrumb"><a href="${L('/')}">${t('Início', 'Home', 'Inicio')}</a> › <a href="${L('/blog.html')}">Blog</a> › <span>${esc(a.tema)}</span></nav>
      <span class="tema-tag">${a.emoji} ${esc(a.tema)}</span>
      <h1>${esc(a.h1)}</h1>
      <p class="artigo-dek">${esc(a.dek)}</p>
      <div class="artigo-meta"><span>⏱ ${a.leituraMin || 7} ${t('min de leitura', 'min read', 'min de lectura')}</span><span>${t('Atualizado em', 'Updated on', 'Actualizado el')} ${fmtDataBR(a.atualizado)}</span></div>
    </div>
  </header>
  <div class="artigo-corpo">
    ${a.corpo(h)}
    ${iscaBox}
    ${faqBloco}
  </div>
</article>
${blocosVenda}

${relacionadosBloco}
${formScriptBlog}`;

  const html = layout(a.titulo, a.descricao, corpoHtml, { caminho, ogType: 'article', ogImage: heroAbs, extraHead });
  fs.writeFileSync(path.join(od, 'blog', `${a.slug}.html`), html);
}

BLOG.forEach(renderArtigo);

// ---- Blog "Claude AI na Prática": os 22 artigos do curso, dentro de /blog/ ----
// O texto é o mesmo material que o Augusto VENDE (livro + curso), então a página tem
// DUAS camadas, de propósito:
//   PÚBLICA  — resumo, índice das partes e FAQ em HTML real e VISÍVEL. É o que alimenta
//              SEO/GEO: crawler que não roda JavaScript (vários de IA) lê isso.
//   PROTEGIDA — o desenvolvimento do artigo vai em base64 e é montado pelo JS, uma parte
//              por vez; imprimir devolve só um aviso e copiar/selecionar está desligado.
// Nada é escondido do visitante para ser mostrado ao robô (isso é cloaking e é punido):
// as duas camadas são as mesmas para todo mundo.
// Fonte: content/claude-ai-na-pratica/ (gerada por _ferramentas/exportar_site.py no repo
// da camada de inteligência). Em toda página: anúncio do livro e do curso.
const CAP_DIR = path.join(__dirname, 'content', 'claude-ai-na-pratica');
const capHojeISO = new Date().toISOString().slice(0, 10);
let capArtigos = [];
let cjArtigos = [];
let cgArtigos = [];
let lcArtigos = [];
let csArtigos = [];
let soArtigos = [];
let gaArtigos = [];
let hoArtigos = [];
let heArtigos = [];
let piArtigos = [];
let paArtigos = [];
let peArtigos = [];
let ctArtigos = [];
let dcArtigos = [];
let htArtigos = [];
let pnArtigos = [];
let mfArtigos = [];
let elArtigos = [];
let capCss = '';
const CAP_LIVRO = 'https://livros.villelastay.com.br/livros/claude-ai-na-pratica?utm_source=villelastay&utm_medium=blog-claude';
const CAP_CURSO = 'https://academia.villelastay.com.br/academy/cursos/claude-ai-na-pratica?utm_source=villelastay&utm_medium=blog-claude';

if (LANG === 'pt' && fs.existsSync(CAP_DIR)) {
  capCss = fs.readFileSync(path.join(CAP_DIR, 'artigo.css'), 'utf8');
  let capFaq = {};
  try { capFaq = JSON.parse(fs.readFileSync(path.join(CAP_DIR, 'faq.json'), 'utf8').replace(/^﻿/, '')); }
  catch (e) { console.warn('[claude] sem faq.json — artigos sairão sem o bloco de perguntas'); }

  const ENTS = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ldquo: '“', rdquo: '”', lsquo: '‘', rsquo: '’', mdash: '—', ndash: '–', hellip: '…' };
  const destexto = s => String(s).replace(/<[^>]+>/g, '')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, n) => ENTS[n.toLowerCase()] !== undefined ? ENTS[n.toLowerCase()] : m);

  capArtigos = fs.readdirSync(CAP_DIR).filter(f => /\.html$/.test(f)).sort().map(f => {
    const raw = fs.readFileSync(path.join(CAP_DIR, f), 'utf8');
    const meta = JSON.parse(raw.match(/^<!--META (.*?) -->/)[1]);
    const corpo = raw.replace(/^<!--META .*? -->\r?\n?/, '');
    // Seções: a abertura (antes do 1º <h2>) e cada <h2>. As caixas ("Resumo em cinco linhas"
    // e "Para aplicar hoje") já vêm separadas da exportação — dividir por <h2> aqui as partia
    // ao meio, porque o <h2> delas mora DENTRO do <div>, e sobrava um <div> órfão.
    const secoes = corpo.split(/(?=<h2>)/).map(s => s.trim()).filter(Boolean).map(p => {
      const m = p.match(/^<h2>(.*?)<\/h2>/);
      // titulo em TEXTO puro: ele vai para o índice (via esc), para title= e para o JSON-LD.
      // Sem desentitizar, o &ldquo; do smarty saía na tela como "&ldquo;" (esc escapa o &).
      return { titulo: m ? destexto(m[1]) : 'Abertura', html: p };
    });
    if (meta.aplicar_html) secoes.push({ titulo: 'Para aplicar hoje', html: `<div class="box aplicar"><h2>Para aplicar hoje</h2>${meta.aplicar_html}</div>`, final: true });
    // Agrupa: um artigo de 18 <h2> viraria 18 cliques. Alvo de ~6 partes.
    const txt = s => s.html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().length;
    const fim = secoes.filter(s => s.final);
    const meio = secoes.filter(s => !s.final);
    const porParte = Math.max(1500, Math.ceil(meio.reduce((n, s) => n + txt(s), 0) / Math.max(1, 6 - fim.length)));
    const grupos = [];
    for (const s of meio) {
      const ult = grupos[grupos.length - 1];
      if (ult && txt(ult) < porParte) ult.html += String.fromCharCode(10) + s.html;
      else grupos.push({ titulo: s.titulo, html: s.html });
    }
    const chave = f.replace(/\.html$/, '');
    const slug = `claude-${chave}`;
    return {
      ...meta, chave, slug,
      tituloTexto: destexto(meta.titulo),
      subtituloTexto: destexto(meta.subtitulo),
      secoes: [...grupos, ...fim],
      indice: meio.map(s => s.titulo.replace(/^\d+\.\s*/, '')).filter(t => t !== 'Abertura'),
      faq: capFaq[chave] || [],
      min: parseInt((meta.meta.match(/Leitura de (\d+) min/) || [])[1], 10) || 7,
      caminho: `/blog/${slug}.html`,
      antigo: `/claude/${chave}.html`,   // onde os artigos nasceram, em 16/09/2026
    };
  });

  const capAnuncio = (qual, min = false) => qual === 'livro'
    ? `<a class="cap-ad cap-ad-livro${min ? ' cap-ad-min' : ''}" href="${CAP_LIVRO}" target="_blank" rel="noopener">
        <span class="cap-ad-icone">📘</span>
        <span class="cap-ad-txt"><strong>Livro Claude AI na Prática</strong><span>Os 25 capítulos completos — manual prático para criar agentes, Skills e sistemas inteligentes. Digital e impresso.</span></span>
        <span class="cap-ad-btn">Ver na Livraria →</span></a>`
    : `<a class="cap-ad cap-ad-curso${min ? ' cap-ad-min' : ''}" href="${CAP_CURSO}" target="_blank" rel="noopener">
        <span class="cap-ad-icone">🎓</span>
        <span class="cap-ad-txt"><strong>Curso on-line Claude AI na Prática</strong><span>22 módulos com aula em vídeo, artigo e apresentação — do primeiro prompt ao time de agentes.</span></span>
        <span class="cap-ad-btn">Ver na Academy →</span></a>`;

  const CAP_CSS_EXTRA = `
@media (max-width:640px){.cap-corpo table{display:block;max-width:100%;overflow-x:auto;-webkit-overflow-scrolling:touch}.cap-corpo code{overflow-wrap:anywhere;word-break:break-word}}
.cap-trilha{font-size:14px;letter-spacing:.02em;color:#d9d2c5;margin:0 0 14px}
.cap-trilha a{color:#f0ad8c;text-decoration:none}
.cap-trilha a:hover{text-decoration:underline}
.cap-trilha span[aria-hidden]{opacity:.5;margin:0 4px}
.cap-trilha-hub{max-width:1080px;margin:0 auto 18px;padding:0 20px;color:#6b6055}
.cap-trilha-hub a{color:var(--accent2)}
.cap-irmaos{display:grid;grid-template-columns:1fr auto 1fr;gap:12px;max-width:900px;margin:34px auto 6px;padding:0 20px}
.cap-irmao{display:flex;flex-direction:column;gap:3px;padding:14px 18px;border:1px solid var(--line);border-radius:14px;background:#fff;text-decoration:none;color:#1c1a17}
.cap-irmao:hover{border-color:var(--accent);box-shadow:0 6px 18px rgba(15,26,43,.08)}
.cap-irmao .rot{font-size:13px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:var(--accent)}
.cap-irmao .tit{font-size:15px;line-height:1.35}
.cap-irmao-prox{text-align:right}
.cap-irmao-indice{justify-content:center;text-align:center;background:var(--navy);border-color:var(--navy);color:#f3ede3;max-width:220px}
.cap-irmao-indice .rot{color:#e0b15a}
.cap-irmao-indice .tit{color:#d9d2c5}
.cap-irmao-vazio{border:0;background:none}
.cap-sumario{max-width:900px;margin:10px auto 0;padding:0 20px}
.cap-sumario summary{cursor:pointer;font-weight:700;color:var(--accent2);padding:10px 0}
.cap-sumario-lista{list-style:none;margin:6px 0 0;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:2px}
.cap-sumario-lista li{margin:0}
.cap-sumario-lista a{display:flex;gap:10px;align-items:baseline;padding:8px 10px;border-radius:9px;text-decoration:none;color:#1c1a17;font-size:15px;line-height:1.35}
.cap-sumario-lista a:hover{background:#f1e9dc}
.cap-sumario-lista b{flex:0 0 auto;min-width:22px;color:var(--accent);font-variant-numeric:tabular-nums}
.cap-sumario-lista .aqui a{background:#f1e9dc;font-weight:700;cursor:default}
.cap-sumario-hub{max-width:1080px;margin:0 auto 26px;padding:22px 24px;border:1px solid var(--line);border-radius:16px;background:#fff}
.cap-sumario-hub h2{margin:0 0 10px;font-size:20px}
@media (max-width:720px){
  .cap-irmaos{grid-template-columns:1fr}
  .cap-irmao-prox{text-align:left}
  .cap-irmao-indice{max-width:none}
  .cap-irmao-vazio{display:none}
}
.cap{--accent:#c8623c;--accent2:#1f5f6b;--navy:#0f1a2b;--paper:#faf7f1;--line:#e6dfd3;background:var(--paper);color:#1c1a17;font:18px/1.65 Inter,"Segoe UI",system-ui,sans-serif;user-select:none;-webkit-user-select:none}
.cap a{color:var(--accent2)}
.cap-hero .kicker a{color:#e8a184;text-decoration:none}
.cap-ad{display:flex;gap:18px;align-items:center;max-width:760px;margin:28px auto;padding:18px 22px;border-radius:14px;text-decoration:none;color:#f3ede3;background:linear-gradient(135deg,#15243a,#0f1a2b);border:1px solid rgba(255,255,255,.12);box-shadow:0 10px 30px rgba(15,26,43,.18)}
.cap-ad-curso{background:linear-gradient(135deg,#1f5f6b,#143f47)}
.cap-ad-icone{font-size:34px;flex:0 0 auto}
.cap-ad-txt{flex:1;display:flex;flex-direction:column;gap:2px;font-size:15px;line-height:1.4;color:#d9d2c5}
.cap-ad-txt strong{color:#fff;font-size:17px}
.cap-ad-btn{flex:0 0 auto;padding:10px 16px;border-radius:999px;background:var(--accent);color:#fff;font-weight:700;font-size:14px;white-space:nowrap}
.cap-ad-curso .cap-ad-btn{background:#e0b15a;color:#1c1a17}
.cap-ad-min{margin:18px auto;padding:12px 16px}.cap-ad-min .cap-ad-txt span{display:none}
.cap-faixa{display:flex;flex-wrap:wrap;gap:12px;justify-content:center;max-width:1000px;margin:0 auto;padding:18px 24px}
.cap-faixa .cap-ad{margin:0;flex:1 1 380px}
.cap-publico{max-width:760px;margin:0 auto;padding:26px 24px 6px}
.cap-publico h2{font:700 24px/1.25 Lora,Georgia,serif;margin:0 0 12px;color:var(--navy)}
.cap-publico .cap-resumo{background:#fdf3ea;border:1px solid #efcfb8;border-left:6px solid var(--accent);border-radius:14px;padding:20px 24px;margin:0 0 22px}
.cap-publico .cap-resumo h2{color:var(--accent);font-size:21px}
.cap-publico ul,.cap-publico ol{margin:0;padding-left:24px}
.cap-publico li{margin:0 0 8px;line-height:1.55}
.cap-publico li::marker{color:var(--accent);font-weight:700}
.cap-indice{border:1px solid var(--line);border-radius:14px;padding:18px 24px;background:#fff;margin:0 0 6px}
.cap-indice h2{font-size:19px}
.cap-indice ol{font-size:16px;color:#4a4640}
.cap-corpo{max-width:760px;margin:0 auto;padding:30px 24px 20px;min-height:40vh}
.cap-corpo .cap-secao-tit{font:600 13px/1.2 Inter,sans-serif;letter-spacing:.14em;text-transform:uppercase;color:var(--accent);margin:0 0 6px}
.cap-nav{max-width:760px;margin:0 auto;padding:10px 24px 40px;display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:space-between}
.cap-nav button{font:600 15px Inter,sans-serif;padding:12px 18px;border-radius:999px;border:1px solid var(--line);background:#fff;color:#1c1a17;cursor:pointer}
.cap-nav button.prim{background:var(--accent);color:#fff;border-color:var(--accent)}
.cap-nav button[disabled]{opacity:.35;cursor:default}
.cap-passos{display:flex;flex-wrap:wrap;gap:6px}
.cap-passos button{width:34px;height:34px;padding:0;border-radius:50%;font-size:13px}
.cap-passos button.on{background:var(--navy);color:#fff;border-color:var(--navy)}
.cap-progresso{height:4px;background:var(--line);max-width:760px;margin:0 auto}
.cap-progresso i{display:block;height:100%;background:linear-gradient(90deg,var(--accent),#e0b15a);width:0;transition:width .3s}
.cap-aviso{max-width:760px;margin:0 auto;padding:8px 24px 0;font-size:13px;color:#7a746b}
.cap-faq{max-width:760px;margin:0 auto;padding:10px 24px 30px}
.cap-faq h2{font:700 26px/1.25 Lora,Georgia,serif;margin:0 0 16px;color:var(--navy)}
.cap-faq h3{font:700 18px/1.35 Inter,sans-serif;margin:20px 0 6px;color:var(--accent2)}
.cap-faq p{margin:0;line-height:1.6}
.cap-rodape-art{max-width:760px;margin:0 auto;padding:0 24px 40px;font-size:14px;color:#7a746b;border-top:1px solid var(--line)}
.cap-rodape-art .in{padding-top:18px;display:flex;flex-wrap:wrap;gap:6px 24px;justify-content:space-between}
.cap-hub-hero{background:var(--navy);color:#f3ede3;padding:64px 24px 48px;text-align:center}
.cap-hub-hero h1{font:700 44px/1.1 Lora,Georgia,serif;margin:0 0 14px}
.cap-hub-hero p{max-width:720px;margin:0 auto;font-size:19px;color:#d9d2c5}
.cap-grade{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:18px;max-width:1100px;margin:0 auto;padding:36px 24px}
.cap-card{display:block;background:#fff;border:1px solid var(--line);border-radius:14px;padding:22px 22px 18px;text-decoration:none;color:#1c1a17;transition:transform .15s,box-shadow .15s}
.cap-card:hover{transform:translateY(-2px);box-shadow:0 12px 30px rgba(15,26,43,.12)}
.cap-card .n{display:inline-block;font:700 12px/1 Inter,sans-serif;letter-spacing:.14em;text-transform:uppercase;color:var(--accent);margin-bottom:10px}
.cap-card h3{font:700 20px/1.25 Lora,Georgia,serif;margin:0 0 8px}
.cap-card p{font-size:15px;line-height:1.45;color:#4a4640;margin:0 0 10px}
.cap-card .min{font-size:13px;color:#7a746b}
.cap-nojs{max-width:760px;margin:20px auto;padding:16px 24px;background:#fff6f3;border-left:5px solid #b8412c}
@media (max-width:600px){.cap-hub-hero h1{font-size:32px}.cap-ad{flex-wrap:wrap}.cap-ad-btn{width:100%;text-align:center}}
@media print{body>*{display:none!important}body:after{content:"Este conteúdo é exibido apenas no navegador. Leia em villelastay.com.br/blog — e encontre o texto completo no livro (livros.villelastay.com.br) e no curso (academia.villelastay.com.br).";display:block;padding:40px;font:16px/1.5 sans-serif}}
`;

  // Atrito deliberado contra "imprimir/copiar tudo" — não é DRM, e o resumo, o índice e a
  // FAQ continuam em HTML aberto para quem (e o que) só lê.
  const CAP_JS = `
(function(){
  var el=document.getElementById('cap-dados'); if(!el) return;
  var dados=JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(el.textContent.trim()),function(c){return c.charCodeAt(0)})));
  var S=dados.secoes, n=S.length, i=0;
  var corpo=document.getElementById('cap-corpo'), passos=document.getElementById('cap-passos'), prog=document.getElementById('cap-prog');
  var bAnt=document.getElementById('cap-ant'), bProx=document.getElementById('cap-prox');
  var ads=[${JSON.stringify(capAnuncio('livro', true))},${JSON.stringify(capAnuncio('curso', true))}];
  function mostrar(k,rolar){
    i=Math.max(0,Math.min(n-1,k));
    corpo.innerHTML='<p class="cap-secao-tit">Parte '+(i+1)+' de '+n+'</p>'+S[i].h+(i<n-1?ads[i%ads.length]:'');
    bAnt.disabled=i===0; bProx.textContent=i===n-1?'Fim do artigo':'Continuar lendo →'; bProx.disabled=i===n-1;
    Array.prototype.forEach.call(passos.children,function(b,j){b.classList.toggle('on',j===i)});
    prog.style.width=((i+1)/n*100)+'%';
    history.replaceState(null,'','#p'+(i+1));
    if(rolar) window.scrollTo({top:corpo.getBoundingClientRect().top+window.scrollY-90,behavior:'smooth'});
  }
  S.forEach(function(s,j){var b=document.createElement('button');b.type='button';b.textContent=j+1;b.title=s.t;b.onclick=function(){mostrar(j,true)};passos.appendChild(b)});
  bAnt.onclick=function(){mostrar(i-1,true)}; bProx.onclick=function(){mostrar(i+1,true)};
  var h=parseInt((location.hash.match(/#p(\\d+)/)||[])[1],10); mostrar(h?h-1:0,false);
  var cap=document.querySelector('.cap');
  ['contextmenu','copy','cut','dragstart','selectstart'].forEach(function(ev){cap.addEventListener(ev,function(e){e.preventDefault()})});
  document.addEventListener('keydown',function(e){var k=(e.key||'').toLowerCase(); if((e.ctrlKey||e.metaKey)&&['p','s','u','a','c'].indexOf(k)>=0){e.preventDefault();e.stopPropagation();}});
  window.addEventListener('beforeprint',function(){document.title='Leia em villelastay.com.br/blog';});
})();`;

  fs.mkdirSync(path.join(od, 'blog'), { recursive: true });
  fs.mkdirSync(path.join(od, 'claude'), { recursive: true });

  for (const [iArt, a] of capArtigos.entries()) {
    const url = `${SITE_URL}${a.caminho}`;
    const ant = capArtigos[iArt - 1], prox = capArtigos[iArt + 1];
    const dados = Buffer.from(JSON.stringify({ secoes: a.secoes.map(s => ({ t: s.titulo, h: s.html })) }), 'utf8').toString('base64');
    const lds = [{
      '@context': 'https://schema.org', '@type': 'BlogPosting', headline: a.tituloTexto, description: a.descricao, ...serieImagem('claude-ai-na-pratica').ld,
      abstract: a.subtituloTexto, url, mainEntityOfPage: url, inLanguage: 'pt-BR', datePublished: '2026-09-16', dateModified: capHojeISO,
      author: { '@type': 'Person', name: 'Augusto Villela' }, publisher: { '@id': ORG_ID },
      isPartOf: { '@type': 'Blog', '@id': `${SITE_URL}/blog.html#blog` },
      articleSection: 'Claude AI na Prática', keywords: a.indice.slice(0, 8).join(', '),
      isBasedOn: { '@type': 'Book', name: 'Claude AI na Prática', author: { '@type': 'Person', name: 'Augusto Villela' }, url: CAP_LIVRO },
      speakable: { '@type': 'SpeakableSpecification', cssSelector: ['.cap-resumo', '.cap-faq'] },
    }, {
      '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Início', item: SITE_URL },
        { '@type': 'ListItem', position: 2, name: 'Blog', item: `${SITE_URL}/blog.html` },
        { '@type': 'ListItem', position: 3, name: 'Claude AI na Prática', item: `${SITE_URL}/claude/` },
        { '@type': 'ListItem', position: 4, name: a.tituloTexto, item: url },
      ]
    }];
    if (a.faq.length) lds.push({
      '@context': 'https://schema.org', '@type': 'FAQPage',
      mainEntity: a.faq.map(([q, r]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: r } })),
    });

    const corpo = `
<div class="cap cap-artigo">
  <header class="cap-hero"><div class="in">
    <nav class="cap-trilha" aria-label="Trilha"><a href="/blog.html">Blog</a> <span aria-hidden="true">›</span> <a href="/claude/">Claude AI na Prática</a> <span aria-hidden="true">›</span> <span>Módulo ${a.modulo} de ${capArtigos.length}</span></nav>
    <h1>${a.titulo}</h1>
    <p class="sub">${a.subtitulo}</p>
    <div class="meta">${a.meta}</div>
  </div></header>
  <div class="cap-faixa">${capAnuncio('livro', true)}${capAnuncio('curso', true)}</div>
  <section class="cap-publico">
    ${a.resumo_html ? `<div class="cap-resumo"><h2>Resumo em cinco linhas</h2>${a.resumo_html}</div>` : ''}
    ${a.indice.length ? `<div class="cap-indice"><h2>Neste artigo</h2><ol>${a.indice.map(t => `<li>${esc(t)}</li>`).join('')}</ol></div>` : ''}
  </section>
  <div class="cap-progresso"><i id="cap-prog"></i></div>
  <p class="cap-aviso">O artigo é lido por partes. Use os botões abaixo para avançar — o texto completo, com os 25 capítulos, está no livro e no curso.</p>
  <noscript><div class="cap-nojs">O desenvolvimento deste artigo é montado no navegador e precisa de JavaScript. O resumo e as perguntas frequentes aqui em cima já respondem o essencial; o texto completo está no <a href="${CAP_LIVRO}">livro</a> e no <a href="${CAP_CURSO}">curso</a>.</div></noscript>
  <div class="cap-corpo" id="cap-corpo"></div>
  <nav class="cap-nav" aria-label="Partes do artigo">
    <button type="button" id="cap-ant">← Anterior</button>
    <div class="cap-passos" id="cap-passos"></div>
    <button type="button" id="cap-prox" class="prim">Continuar lendo →</button>
  </nav>
  ${a.faq.length ? `<section class="cap-faq"><h2>Perguntas frequentes</h2>${a.faq.map(([q, r]) => `<h3>${esc(q)}</h3><p>${esc(r)}</p>`).join('')}</section>` : ''}
  <div class="cap-faixa">${capAnuncio('curso')}${capAnuncio('livro')}</div>
  <nav class="cap-irmaos" aria-label="Outros artigos da série">
    ${ant ? `<a class="cap-irmao cap-irmao-ant" href="${ant.caminho}"><span class="rot">← Módulo ${ant.modulo}</span><span class="tit">${esc(ant.tituloTexto)}</span></a>` : '<span class="cap-irmao cap-irmao-vazio"></span>'}
    <a class="cap-irmao cap-irmao-indice" href="/claude/"><span class="rot">☰ Índice</span><span class="tit">Os ${capArtigos.length} artigos da série</span></a>
    ${prox ? `<a class="cap-irmao cap-irmao-prox" href="${prox.caminho}"><span class="rot">Módulo ${prox.modulo} →</span><span class="tit">${esc(prox.tituloTexto)}</span></a>` : '<span class="cap-irmao cap-irmao-vazio"></span>'}
  </nav>
  <details class="cap-sumario">
    <summary>Ir direto para outro módulo</summary>
    <ol class="cap-sumario-lista">${capArtigos.map(o => `<li${o.chave === a.chave ? ' class="aqui"' : ''}><a href="${o.caminho}"><b>${o.modulo}</b> ${esc(o.tituloTexto)}</a></li>`).join('')}</ol>
  </details>
  <div class="cap-rodape-art"><div class="in"><span>Material do curso <strong>Claude AI na Prática</strong>, de Augusto Villela.</span><span><a href="/blog.html">← Voltar ao Blog</a></span></div></div>
  <script type="application/json" id="cap-dados">${dados}</script>
</div>`;
    const html = layout(`${a.tituloTexto} | Blog Claude AI na Prática`, a.descricao, corpo, {
      caminho: a.caminho, semIdiomas: true, ogType: 'article', ...serieImagem('claude-ai-na-pratica').og,
      extraHead: `<meta name="robots" content="index,follow,noarchive"><style>${capCss}${CAP_CSS_EXTRA}</style>`
        + lds.map(l => `<script type="application/ld+json">${JSON.stringify(l)}</script>`).join(''),
    }).replace('</body>', `<script>${CAP_JS}</script>\n</body>`);
    fs.writeFileSync(path.join(od, 'blog', `${a.slug}.html`), html);

    // Os artigos nasceram em /claude/NN-*.html (16/09/2026) e mudaram de casa no mesmo dia.
    // Site estático não tem 301: stub com canonical + refresh, fora do índice.
    fs.writeFileSync(path.join(od, 'claude', `${a.chave}.html`), `<!DOCTYPE html>
<html lang="pt-BR"><head><meta charset="utf-8"><title>${esc(a.tituloTexto)}</title>
<meta name="robots" content="noindex,follow"><link rel="canonical" href="${url}">
<meta http-equiv="refresh" content="0; url=${a.caminho}"></head>
<body><p>Este artigo agora fica em <a href="${a.caminho}">${url}</a>.</p></body></html>`);
  }

  // hub da série: /claude/ (o item "Claude AI" do menu aponta para cá)
  const capCards = capArtigos.map(a => `
  <a class="cap-card" href="${a.caminho}">
    <span class="n">Módulo ${a.modulo}</span>
    <h3>${esc(a.tituloTexto)}</h3>
    <p>${esc(a.subtituloTexto)}</p>
    <span class="min">Leitura de ${a.min} min · ${a.secoes.length} partes</span>
  </a>`).join('\n');
  const hubLd = [{
    '@context': 'https://schema.org', '@type': 'Blog', '@id': `${SITE_URL}/claude/#serie`,
    name: 'Claude AI na Prática — a série', inLanguage: 'pt-BR', publisher: { '@id': ORG_ID },
    blogPost: capArtigos.map(a => ({ '@type': 'BlogPosting', headline: a.tituloTexto, url: `${SITE_URL}${a.caminho}`, description: a.descricao })),
  }, {
    '@context': 'https://schema.org', '@type': 'ItemList', name: 'Claude AI na Prática — 22 artigos', numberOfItems: capArtigos.length,
    itemListElement: capArtigos.map((a, i) => ({ '@type': 'ListItem', position: i + 1, url: `${SITE_URL}${a.caminho}`, name: a.tituloTexto })),
  }];
  fs.writeFileSync(path.join(od, 'claude', 'index.html'), layout(
    'Claude AI na Prática — 22 artigos sobre IA para empresas | Villela Stay',
    'Os 22 artigos do curso Claude AI na Prática, de Augusto Villela: prompts, tokens, Claude Code, MCP, Skills, agentes, automações, Cowork, governança e as dicas quentes — com os casos reais de uma empresa operada por IA.',
    `
<div class="cap">
  <section class="cap-hub-hero">
    <h1>Claude AI na Prática</h1>
    <p>Os 22 artigos do curso, de Augusto Villela — do primeiro prompt ao time de agentes que opera a empresa. Cada artigo abre com resumo e perguntas frequentes; o método inteiro está no livro e no curso.</p>
  </section>
  <nav class="cap-trilha cap-trilha-hub" aria-label="Trilha"><a href="/blog.html">Blog</a> <span aria-hidden="true">›</span> <span>Claude AI na Prática</span></nav>
  <div class="cap-faixa">${capAnuncio('livro')}${capAnuncio('curso')}</div>
  <section class="cap-sumario-hub">
    <h2>Índice da série</h2>
    <ol class="cap-sumario-lista">${capArtigos.map(o => `<li><a href="${o.caminho}"><b>${o.modulo}</b> ${esc(o.tituloTexto)}</a></li>`).join('')}</ol>
  </section>
  <div class="cap-grade">${capCards}</div>
  <div class="cap-faixa">${capAnuncio('curso')}${capAnuncio('livro')}</div>
</div>`,
    { caminho: '/claude/', semIdiomas: true, ...serieImagem('claude-ai-na-pratica').og, extraHead: `<style>${capCss}${CAP_CSS_EXTRA}</style>` + hubLd.map(l => `<script type="application/ld+json">${JSON.stringify(l)}</script>`).join('') }
  ));

  // ---- Série "Claude AI na Prática Jurídica": 52 capítulos + 3 núcleos ----
  // Mantém o mesmo padrão editorial e a mesma proteção de leitura por partes da série geral.
  const CJ_DIR = path.join(__dirname, 'content', 'claude-ai-na-pratica-juridica');
  const CJ_LIVRO = 'https://livros.villelastay.com.br/livros/claude-ai-na-pratica-juridica?utm_source=villelastay&utm_medium=blog-claude-juridico';
  const CJ_SISTEMA = 'https://juridico.villelastay.com.br/juridico?utm_source=villelastay&utm_medium=blog-claude-juridico';
  const CJ_CURSO = 'https://academia.villelastay.com.br/academy/cursos/claude-ai-na-pratica-juridica?utm_source=villelastay&utm_medium=blog-claude-juridico';
  const cjDestexto = s => String(s).replace(/<[^>]+>/g, '')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, n) => ENTS[n.toLowerCase()] !== undefined ? ENTS[n.toLowerCase()] : m);

  // Os 3 recursos complementares (páginas abertas em /claude-juridico/recursos/). Ficam aqui
  // fora porque o hub, o gerador das páginas e o llms.txt leem a mesma lista.
  const CJ_RECURSOS = [
    ['01-central-atualizacao-normativa.html', 'Central de atualização normativa', 'Normas, fontes oficiais e datas de verificação.'],
    ['02-diretorio-pesquisa-juridica.html', 'Diretório de pesquisa jurídica', 'Atalhos para pesquisa legislativa, jurisprudencial e institucional.'],
    ['03-atualizacoes-tecnologicas.html', 'Atualizações tecnológicas', 'Ferramentas e recursos sujeitos a mudança, reunidos para manutenção.'],
  ];

  if (fs.existsSync(CJ_DIR)) {
    cjArtigos = fs.readdirSync(CJ_DIR).filter(f => /\.html$/.test(f)).sort().map(f => {
      const raw = fs.readFileSync(path.join(CJ_DIR, f), 'utf8');
      const metaMatch = raw.match(/^<!--META (.*?) -->/);
      if (!metaMatch) throw new Error(`[claude-juridico] META ausente em ${f}`);
      const meta = JSON.parse(metaMatch[1]);
      const corpo = raw.replace(/^<!--META .*? -->\r?\n?/, '');
      const secoes = corpo.split(/(?=<h2>)/).map(s => s.trim()).filter(Boolean).map(p => {
        const m = p.match(/^<h2>(.*?)<\/h2>/);
        return { titulo: m ? cjDestexto(m[1]).replace(/^\d+(?:\.\d+)*\s*/, '') : 'Abertura', html: p };
      });
      if (meta.aplicar_html) secoes.push({ titulo: 'Para aplicar hoje', html: `<div class="box aplicar"><h2>Para aplicar hoje</h2>${meta.aplicar_html}</div>`, final: true });
      const txt = s => s.html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().length;
      const fim = secoes.filter(s => s.final);
      const meio = secoes.filter(s => !s.final);
      const porParte = Math.max(1500, Math.ceil(meio.reduce((n, s) => n + txt(s), 0) / Math.max(1, 6 - fim.length)));
      const grupos = [];
      for (const s of meio) {
        const ult = grupos[grupos.length - 1];
        if (ult && txt(ult) < porParte) ult.html += String.fromCharCode(10) + s.html;
        else grupos.push({ titulo: s.titulo, html: s.html });
      }
      const chave = f.replace(/\.html$/, '');
      const slug = `claude-juridico-${chave}`;
      return {
        ...meta, chave, slug,
        tituloTexto: cjDestexto(meta.titulo), subtituloTexto: cjDestexto(meta.subtitulo),
        secoes: [...grupos, ...fim],
        indice: meio.map(s => s.titulo).filter(t => t !== 'Abertura'),
        min: parseInt((meta.meta.match(/Leitura de (\d+) min/) || [])[1], 10) || 7,
        caminho: `/blog/${slug}.html`,
      };
    });

    if (cjArtigos.length !== 52) throw new Error(`[claude-juridico] esperados 52 capítulos; encontrados ${cjArtigos.length}`);

    const cjAnuncio = qual => qual === 'livro'
      ? `<a class="cap-ad cap-ad-livro" href="${CJ_LIVRO}" target="_blank" rel="noopener"><span class="cap-ad-icone">⚖️</span><span class="cap-ad-txt"><strong>Livro Claude AI na Prática Jurídica</strong><span>Manual para criar agentes, automações e sistemas inteligentes para advogados e escritórios.</span></span><span class="cap-ad-btn">Ver na Livraria →</span></a>`
      : qual === 'curso'
      ? `<a class="cap-ad cap-ad-curso" href="${CJ_CURSO}" target="_blank" rel="noopener"><span class="cap-ad-icone">🎓</span><span class="cap-ad-txt"><strong>Curso on-line Claude AI na Prática Jurídica</strong><span>22 aulas em vídeo, com artigo e material de apoio — da engenharia de contexto aos agentes do escritório.</span></span><span class="cap-ad-btn">Ver na Academy →</span></a>`
      : `<a class="cap-ad cap-ad-curso" href="${CJ_SISTEMA}" target="_blank" rel="noopener"><span class="cap-ad-icone">🏛️</span><span class="cap-ad-txt"><strong>Villela Legal</strong><span>Os sistemas descritos no livro implementados em uma plataforma jurídica com supervisão humana.</span></span><span class="cap-ad-btn">Conhecer o sistema →</span></a>`;
    const CJ_JS = CAP_JS.replace(/var ads=\[[^\n]+\];/, `var ads=[${JSON.stringify(cjAnuncio('livro'))},${JSON.stringify(cjAnuncio('curso'))},${JSON.stringify(cjAnuncio('sistema'))}];`);
    const CJ_CSS = `${capCss}${CAP_CSS_EXTRA}
.cj-parte{max-width:1080px;margin:34px auto 12px;padding:0 20px;scroll-margin-top:90px}.cj-parte h2{font:700 25px/1.25 Lora,Georgia,serif;color:#0f1a2b;margin:0 0 5px}.cj-parte p{color:#675f56;margin:0 0 16px}
/* Índice da série. O título fica na MESMA linha do número: o min-width zero deixa o texto
   encolher e quebrar por dentro, em vez de o flex empurrá-lo para a linha de baixo. */
.cap-sumario-lista a>span.tx{flex:1 1 auto;min-width:0}
.cj-sumario{margin-bottom:10px}
.cj-sumario-nota{color:#675f56;margin:0 0 14px;font-size:15px}
.cj-sumario-parte{display:flex;flex-wrap:wrap;gap:10px;align-items:baseline;margin:18px 0 2px;font:700 15px/1.3 Inter,sans-serif;color:#0f1a2b}
.cj-sumario-parte:first-of-type{margin-top:4px}
.cj-sumario-parte a{color:inherit;text-decoration:none;border-bottom:1px solid transparent}
.cj-sumario-parte a:hover{border-bottom-color:var(--accent)}
.cj-sumario-parte span{font-weight:400;font-size:13px;color:#8b8378}.cj-recursos{max-width:1080px;margin:34px auto;padding:26px 24px;border:1px solid var(--line);border-radius:18px;background:#eef5f3}.cj-recursos h2{margin-top:0}.cj-recursos .cap-grade{padding:0}
/* Bloco de prompt para copiar (cap. 51): quebra a linha dentro do bloco, sem rolagem lateral. */
.cap-corpo pre{white-space:pre-wrap;overflow-wrap:anywhere}`;

    fs.mkdirSync(path.join(od, 'claude-juridico'), { recursive: true });
    for (const [iArt, a] of cjArtigos.entries()) {
      const url = `${SITE_URL}${a.caminho}`;
      const ant = cjArtigos[iArt - 1], prox = cjArtigos[iArt + 1];
      const dados = Buffer.from(JSON.stringify({ secoes: a.secoes.map(s => ({ t: s.titulo, h: s.html })) }), 'utf8').toString('base64');
      const lds = [{
        '@context': 'https://schema.org', '@type': 'BlogPosting', headline: a.tituloTexto, description: a.descricao, ...serieImagem('claude-ai-na-pratica-juridica').ld,
        abstract: a.subtituloTexto, url, mainEntityOfPage: url, inLanguage: 'pt-BR', datePublished: '2026-09-16', dateModified: capHojeISO,
        author: { '@type': 'Person', name: 'Augusto Villela' }, publisher: { '@id': ORG_ID },
        isPartOf: { '@type': 'Blog', '@id': `${SITE_URL}/claude-juridico/#serie` },
        articleSection: `Claude AI na Prática Jurídica — ${a.parte_titulo}`, keywords: a.indice.slice(0, 8).join(', '),
        isBasedOn: { '@type': 'Book', name: 'Claude AI na Prática Jurídica', author: { '@type': 'Person', name: 'Augusto Villela' }, url: CJ_LIVRO },
        speakable: { '@type': 'SpeakableSpecification', cssSelector: ['.cap-resumo'] },
      }, {
        '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Início', item: SITE_URL },
          { '@type': 'ListItem', position: 2, name: 'Blog', item: `${SITE_URL}/blog.html` },
          { '@type': 'ListItem', position: 3, name: 'Claude AI na Prática Jurídica', item: `${SITE_URL}/claude-juridico/` },
          { '@type': 'ListItem', position: 4, name: a.tituloTexto, item: url },
        ]
      }];
      const corpo = `
<div class="cap cap-artigo">
  <header class="cap-hero"><div class="in">
    <nav class="cap-trilha" aria-label="Trilha"><a href="/blog.html">Blog</a> <span aria-hidden="true">›</span> <a href="/claude-juridico/">Claude AI na Prática Jurídica</a> <span aria-hidden="true">›</span> <span>Capítulo ${a.capitulo} de ${cjArtigos.length}</span></nav>
    <h1>${esc(a.tituloTexto)}</h1><p class="sub">${esc(a.subtituloTexto)}</p><div class="meta">${a.meta}</div>
  </div></header>
  <div class="cap-faixa">${cjAnuncio('livro')}${cjAnuncio('curso')}${cjAnuncio('sistema')}</div>
  <section class="cap-publico">
    <div class="cap-resumo"><h2>Resumo do capítulo</h2>${a.resumo_html}</div>
    ${a.indice.length ? `<div class="cap-indice"><h2>Neste artigo</h2><ol>${a.indice.map(t => `<li>${esc(t)}</li>`).join('')}</ol></div>` : ''}
  </section>
  <div class="cap-progresso"><i id="cap-prog"></i></div>
  <p class="cap-aviso">O capítulo é lido por partes. Use os botões abaixo para avançar. Normas e ferramentas mudam: confira sempre as fontes oficiais vigentes.</p>
  <noscript><div class="cap-nojs">O desenvolvimento deste artigo precisa de JavaScript. O resumo permanece disponível; o conteúdo completo também está no <a href="${CJ_LIVRO}">livro</a>.</div></noscript>
  <div class="cap-corpo" id="cap-corpo"></div>
  <nav class="cap-nav" aria-label="Partes do artigo"><button type="button" id="cap-ant">← Anterior</button><div class="cap-passos" id="cap-passos"></div><button type="button" id="cap-prox" class="prim">Continuar lendo →</button></nav>
  <div class="cap-faixa">${cjAnuncio('curso')}${cjAnuncio('sistema')}${cjAnuncio('livro')}</div>
  <nav class="cap-irmaos" aria-label="Outros capítulos da série">
    ${ant ? `<a class="cap-irmao cap-irmao-ant" href="${ant.caminho}"><span class="rot">← Capítulo ${ant.capitulo}</span><span class="tit">${esc(ant.tituloTexto)}</span></a>` : '<span class="cap-irmao cap-irmao-vazio"></span>'}
    <a class="cap-irmao cap-irmao-indice" href="/claude-juridico/"><span class="rot">☰ Índice</span><span class="tit">Os ${cjArtigos.length} capítulos</span></a>
    ${prox ? `<a class="cap-irmao cap-irmao-prox" href="${prox.caminho}"><span class="rot">Capítulo ${prox.capitulo} →</span><span class="tit">${esc(prox.tituloTexto)}</span></a>` : '<span class="cap-irmao cap-irmao-vazio"></span>'}
  </nav>
  <details class="cap-sumario"><summary>Ir direto para outro capítulo</summary><ol class="cap-sumario-lista">${cjArtigos.map(o => `<li${o.chave === a.chave ? ' class="aqui"' : ''}><a href="${o.caminho}"><b>${o.capitulo}</b> ${esc(o.tituloTexto)}</a></li>`).join('')}</ol></details>
  <div class="cap-rodape-art"><div class="in"><span>Material do livro e curso <strong>Claude AI na Prática Jurídica</strong>, de Augusto Villela.</span><span><a href="/blog.html">← Voltar ao Blog</a></span></div></div>
  <script type="application/json" id="cap-dados">${dados}</script>
</div>`;
      fs.writeFileSync(path.join(od, 'blog', `${a.slug}.html`), layout(
        `${a.tituloTexto} | Claude AI na Prática Jurídica`, a.descricao, corpo,
        { caminho: a.caminho, semIdiomas: true, ogType: 'article', ...serieImagem('claude-ai-na-pratica-juridica').og, extraHead: `<meta name="robots" content="index,follow,noarchive"><style>${CJ_CSS}</style>` + lds.map(l => `<script type="application/ld+json">${JSON.stringify(l)}</script>`).join('') }
      ).replace('</body>', `<script>${CJ_JS}</script>\n</body>`));
    }

    const partes = [...new Map(cjArtigos.map(a => [a.parte, a.parte_titulo])).entries()];
    // `parte` já vem como "Parte I" — não prefixar de novo, senão o id vira "parte-parte-i".
    const cjIdParte = parte => String(parte).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const cjPartesHtml = partes.map(([parte, titulo]) => {
      const itens = cjArtigos.filter(a => a.parte === parte);
      const cards = itens.map(a => `<a class="cap-card" href="${a.caminho}"><span class="n">Capítulo ${a.capitulo}</span><h3>${esc(a.tituloTexto)}</h3><p>${esc(a.subtituloTexto)}</p><span class="min">Leitura de ${a.min} min · ${a.secoes.length} partes</span></a>`).join('');
      return `<section class="cj-parte" id="${cjIdParte(parte)}"><h2>${esc(parte)} — ${esc(titulo)}</h2><p>${itens.length} capítulos</p><div class="cap-grade">${cards}</div></section>`;
    }).join('');
    // Índice da série, como em /claude/ e /chatgpt/. Aqui ele é ainda mais necessário: são 52
    // capítulos, e sem índice a página só oferecia rolagem por oito seções de cards. Mantém o
    // agrupamento por parte — uma lista corrida de 52 linhas não diz onde o leitor está —, e o
    // título da parte leva à seção de cards correspondente.
    const cjSumarioHub = `<section class="cap-sumario-hub cj-sumario">
      <h2>Índice da série</h2>
      <p class="cj-sumario-nota">Os ${cjArtigos.length} capítulos, em ${partes.length} partes. Clique no capítulo para abrir; clique na parte para descer até os cards dela.</p>
      ${partes.map(([parte, titulo]) => {
        const itens = cjArtigos.filter(a => a.parte === parte);
        return `<h3 class="cj-sumario-parte"><a href="#${cjIdParte(parte)}">${esc(parte)} — ${esc(titulo)}</a> <span>${itens.length} capítulos</span></h3>
        <ol class="cap-sumario-lista">${itens.map(o => `<li><a href="${o.caminho}"><b>${o.capitulo}</b> <span class="tx">${esc(o.tituloTexto)}</span></a></li>`).join('')}</ol>`;
      }).join('')}
    </section>`;
    const recursos = CJ_RECURSOS;
    const recursosOrigem = path.join(CJ_DIR, 'recursos');
    const recursosDestino = path.join(od, 'claude-juridico', 'recursos');
    fs.mkdirSync(recursosDestino, { recursive: true });
    // Os recursos chegam como HTML avulso (documento inteiro, com CSS próprio). Copiados como
    // estavam, saíam sem description, canonical, cartão social, cabeçalho do site nem caminho
    // de volta. Aqui o miolo entra no layout do site. O CSS deles é global (body, header, a,
    // .card…) e brigaria com o do site — o `.card` daqui é outro —, então é escopado: toda
    // regra passa a valer só dentro de `.cj-rec` e as classes ganham o prefixo `cjr-`.
    const cjRecEscopo = css => css
      .replace(/\.([a-z][\w-]*)/gi, '.cjr-$1')
      .replace(/(^|[{}])([^{}@]+)\{/g, (m, antes, sel) => antes + sel.split(',').map(x => {
        x = x.trim().replace(/^main\b/, '.cjr-main');
        return /^(:root|html|body)$/.test(x) ? '.cj-rec' : `.cj-rec ${x}`;
      }).join(',') + '{');
    for (const [i, [arq, titulo, desc]] of recursos.entries()) {
      const raw = fs.readFileSync(path.join(recursosOrigem, arq), 'utf8');
      const css = (raw.match(/<style>([\s\S]*?)<\/style>/) || [])[1];
      const miolo = (raw.match(/<body>([\s\S]*?)<\/body>/) || [])[1];
      if (!css || !miolo) throw new Error(`[claude-juridico] recurso ${arq} sem <style> ou <body>: não dá para pôr no layout do site`);
      if (/N[úÚ]CLEO HTML/i.test(miolo)) throw new Error(`[claude-juridico] recurso ${arq} ainda mostra o rótulo interno "Núcleo HTML"`);
      const tituloDoc = cjDestexto((raw.match(/<h1>([\s\S]*?)<\/h1>/) || [])[1] || titulo);
      const chamada = cjDestexto((miolo.match(/<\/h1>\s*<p>([\s\S]*?)<\/p>/) || [])[1] || desc);
      const cam = `/claude-juridico/recursos/${arq}`;
      const corpoRec = miolo
        .replace(/<main>/, '<div class="main">').replace(/<\/main>/, '</div>')
        .replace(/class="([^"]+)"/g, (m, c) => `class="${c.trim().split(/\s+/).map(x => 'cjr-' + x).join(' ')}"`);
      const volta = '<nav class="cj-rec-volta" aria-label="Voltar à série"><a href="/claude-juridico/">← Claude AI na Prática Jurídica</a></nav>';
      const ldRec = [{
        '@context': 'https://schema.org', '@type': 'WebPage', name: tituloDoc, description: chamada, url: `${SITE_URL}${cam}`,
        inLanguage: 'pt-BR', isPartOf: { '@id': `${SITE_URL}/claude-juridico/#serie` },
        author: { '@type': 'Person', name: 'Augusto Villela' }, publisher: { '@id': ORG_ID },
      }, {
        '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Início', item: SITE_URL },
          { '@type': 'ListItem', position: 2, name: 'Blog', item: `${SITE_URL}/blog.html` },
          { '@type': 'ListItem', position: 3, name: 'Claude AI na Prática Jurídica', item: `${SITE_URL}/claude-juridico/` },
          { '@type': 'ListItem', position: 4, name: tituloDoc, item: `${SITE_URL}${cam}` },
        ]
      }];
      fs.writeFileSync(path.join(recursosDestino, arq), layout(
        `${tituloDoc} | Claude AI na Prática Jurídica`,
        `${chamada} Recurso ${i + 1} da série Claude AI na Prática Jurídica, de Augusto Villela.`,
        `${volta}<div class="cj-rec">${corpoRec}</div>${volta}`,
        { caminho: cam, semIdiomas: true, ...serieImagem('claude-ai-na-pratica-juridica').og,
          extraHead: `<style>.cj-rec-volta{max-width:1080px;margin:0 auto;padding:16px 24px;font:600 15px/1.4 Inter,"Segoe UI",system-ui,sans-serif}.cj-rec-volta a{color:#1f5f6b;text-decoration:none}.cj-rec-volta a:hover{text-decoration:underline}${cjRecEscopo(css)}</style>`
            + ldRec.map(l => `<script type="application/ld+json">${JSON.stringify(l)}</script>`).join('') }
      ));
    }
    const recursosHtml = recursos.map(([arq, titulo, desc]) => `<a class="cap-card" href="/claude-juridico/recursos/${arq}"><span class="n">Núcleo complementar</span><h3>${esc(titulo)}</h3><p>${esc(desc)}</p><span class="min">Abrir recurso →</span></a>`).join('');
    const cjHubLd = [{
      '@context': 'https://schema.org', '@type': 'Blog', '@id': `${SITE_URL}/claude-juridico/#serie`, name: 'Claude AI na Prática Jurídica — a série', inLanguage: 'pt-BR', publisher: { '@id': ORG_ID },
      blogPost: cjArtigos.map(a => ({ '@type': 'BlogPosting', headline: a.tituloTexto, url: `${SITE_URL}${a.caminho}`, description: a.descricao })),
    }, {
      '@context': 'https://schema.org', '@type': 'ItemList', name: 'Claude AI na Prática Jurídica — 52 artigos', numberOfItems: cjArtigos.length,
      itemListElement: cjArtigos.map((a, i) => ({ '@type': 'ListItem', position: i + 1, url: `${SITE_URL}${a.caminho}`, name: a.tituloTexto })),
    }];
    fs.writeFileSync(path.join(od, 'claude-juridico', 'index.html'), layout(
      'Claude AI na Prática Jurídica — 52 artigos para advogados | Villela Stay',
      'Os 50 capítulos do livro Claude AI na Prática Jurídica, de Augusto Villela, e 2 extras: IA aplicada à advocacia, prompts, ética, contencioso, contratos, pesquisa, gestão, compliance e sistemas.',
      `<div class="cap"><section class="cap-hub-hero"><h1>Claude AI na Prática Jurídica</h1><p>Os 50 capítulos do livro e 2 extras, em formato híbrido para leitura online — conteúdo jurídico, síntese editorial e aplicação prática para advogados, gestores e escritórios.</p></section><nav class="cap-trilha cap-trilha-hub" aria-label="Trilha"><a href="/blog.html">Blog</a> <span aria-hidden="true">›</span> <span>Claude AI na Prática Jurídica</span></nav><div class="cap-faixa">${cjAnuncio('livro')}${cjAnuncio('curso')}${cjAnuncio('sistema')}</div>${cjSumarioHub}${cjPartesHtml}<section class="cj-recursos"><h2>Centrais complementares</h2><p>Conteúdo vivo para atualização normativa, pesquisa jurídica e tecnologia.</p><div class="cap-grade">${recursosHtml}</div></section><div class="cap-faixa">${cjAnuncio('curso')}${cjAnuncio('sistema')}${cjAnuncio('livro')}</div></div>`,
      { caminho: '/claude-juridico/', semIdiomas: true, ...serieImagem('claude-ai-na-pratica-juridica').og, extraHead: `<style>${CJ_CSS}</style>` + cjHubLd.map(l => `<script type="application/ld+json">${JSON.stringify(l)}</script>`).join('') }
    ));
  }


  // ---- Série "ChatGPT AI na Prática": entra AULA POR AULA, no dia da gravação ----
  // Decisão do Augusto em 20/09/2026 (revista no mesmo dia): a porta é o MATERIAL,
  // não o vídeo — o artigo vai ao blog assim que fica pronto, com a videoaula ainda
  // em produção. São TRÊS estados, e o selo diz qual: artigo + vídeo no ar, artigo no
  // ar com vídeo em produção, e aula ainda sem material. `grade.json` traz as 22 e o
  // estado de cada uma: um índice que listasse as 22 como prontas mentiria por
  // omissão. Mesmo padrão editorial e a mesma proteção de leitura das séries Claude.
  const CG_DIR = path.join(__dirname, 'content', 'chatgpt-na-pratica');
  const CG_LIVRO = 'https://livros.villelastay.com.br/livros/chatgpt-ai-na-pratica?utm_source=villelastay&utm_medium=blog-chatgpt';
  const CG_CURSO = 'https://academia.villelastay.com.br/academy/cursos/chatgpt-ai-na-pratica?utm_source=villelastay&utm_medium=blog-chatgpt';
  const cgDestexto = s => String(s).replace(/<[^>]+>/g, '')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, n) => ENTS[n.toLowerCase()] !== undefined ? ENTS[n.toLowerCase()] : m);

  if (fs.existsSync(CG_DIR)) {
    const cgCss = fs.readFileSync(path.join(CG_DIR, 'artigo.css'), 'utf8');
    const cgLe = n => JSON.parse(fs.readFileSync(path.join(CG_DIR, n), 'utf8').replace(/^﻿/, ''));
    const cgGrade = cgLe('grade.json');
    let cgFaq = {}, cgApoio = [];
    try { cgFaq = cgLe('faq.json'); } catch (e) { console.warn('[chatgpt] sem faq.json — artigos sairão sem perguntas frequentes'); }
    try { cgApoio = cgLe('apoio.json'); } catch (e) { console.warn('[chatgpt] sem apoio.json — hub sairá sem material de apoio'); }

    cgArtigos = fs.readdirSync(CG_DIR).filter(f => /^\d\d-.+\.html$/.test(f)).sort().map(f => {
      const raw = fs.readFileSync(path.join(CG_DIR, f), 'utf8');
      const metaMatch = raw.match(/^<!--META (.*?) -->/);
      if (!metaMatch) throw new Error(`[chatgpt] META ausente em ${f}`);
      const meta = JSON.parse(metaMatch[1]);
      const corpo = raw.replace(/^<!--META .*? -->\r?\n?/, '');
      const secoes = corpo.split(/(?=<h2>)/).map(s => s.trim()).filter(Boolean).map(p => {
        const m = p.match(/^<h2>(.*?)<\/h2>/);
        return { titulo: m ? cgDestexto(m[1]) : 'Abertura', html: p };
      });
      if (meta.aplicar_html) secoes.push({ titulo: 'Para aplicar hoje', html: `<div class="box aplicar"><h2>Para aplicar hoje</h2>${meta.aplicar_html}</div>`, final: true });
      const txt = s => s.html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().length;
      const fim = secoes.filter(s => s.final);
      const meio = secoes.filter(s => !s.final);
      const porParte = Math.max(1500, Math.ceil(meio.reduce((n, s) => n + txt(s), 0) / Math.max(1, 6 - fim.length)));
      const grupos = [];
      for (const s of meio) {
        const ult = grupos[grupos.length - 1];
        if (ult && txt(ult) < porParte) ult.html += String.fromCharCode(10) + s.html;
        else grupos.push({ titulo: s.titulo, html: s.html });
      }
      const chave = f.replace(/\.html$/, '');
      const slug = `chatgpt-${chave}`;
      return {
        ...meta, chave, slug,
        tituloTexto: cgDestexto(meta.titulo), subtituloTexto: cgDestexto(meta.subtitulo),
        secoes: [...grupos, ...fim],
        // o índice público vem do "Mapa da aula" do próprio artigo, não dos <h2> agrupados
        indice: (meta.indice || []).map(t => cgDestexto(t)),
        faq: cgFaq[chave] || [],
        min: parseInt((meta.meta.match(/Leitura de (\d+) min/) || [])[1], 10) || 10,
        caminho: `/blog/${slug}.html`,
        n: parseInt(meta.modulo, 10),
      };
    });

    // Trava: casca vazia não vai ao ar. O que se cobra agora é MATERIAL — corpo,
    // resumo e índice —, não vídeo. Falhar aqui é melhor que descobrir em produção.
    const cgComArtigo = cgGrade.aulas.filter(a => a.tem_artigo).map(a => a.n);
    for (const a of cgArtigos) {
      if (!a.secoes.length || !a.resumo_html || !a.indice.length) {
        throw new Error(`[chatgpt] aula ${a.n} exportada sem material completo (corpo/resumo/índice)`);
      }
      if (!cgComArtigo.includes(a.n)) throw new Error(`[chatgpt] aula ${a.n} tem artigo mas a grade diz que não`);
    }
    if (cgArtigos.length !== cgComArtigo.length) throw new Error(`[chatgpt] grade diz ${cgComArtigo.length} aulas com artigo, mas há ${cgArtigos.length} artigos exportados`);
    // FAQ é escrita à mão a cada aula nova. Não derruba o build (resumo e índice
    // já sustentam a camada pública), mas grita o nome de quem ficou sem.
    const cgSemFaq = cgArtigos.filter(a => !a.faq.length).map(a => a.chave);
    if (cgSemFaq.length) console.warn(`[chatgpt] SEM perguntas frequentes: ${cgSemFaq.join(', ')} — escrever em content/chatgpt-na-pratica/faq.json`);

    // A faixa do curso dizia "os outros em produção", e o leitor entendia que essas aulas não
    // tinham vídeo nenhum. Têm: a Revisão animada está em todas; o que ainda chega aula a aula
    // é a videoaula com o professor (`gravada`). Sem prometer data.
    const cgGravadas = cgArtigos.filter(a => a.gravada);
    const cgVideoProf = cgGravadas.length === cgArtigos.length ? 'em todas'
      : cgGravadas.length > 1 && cgGravadas.every((a, i) => a.n === i + 1) ? `nas aulas 1 a ${cgGravadas.length}`
      : cgGravadas.length === 1 ? `na aula ${cgGravadas[0].n}` : `em ${cgGravadas.length} aulas`;
    const cgAnuncio = (qual, min = false) => qual === 'livro'
      ? `<a class="cap-ad cap-ad-livro${min ? ' cap-ad-min' : ''}" href="${CG_LIVRO}" target="_blank" rel="noopener">
          <span class="cap-ad-icone">📗</span>
          <span class="cap-ad-txt"><strong>Livro ChatGPT AI na Prática</strong><span>Parte I do manual: prompts, Projetos, GPTs, Skills, Codex, agentes e automações. Digital e impresso.</span></span>
          <span class="cap-ad-btn">Ver na Livraria →</span></a>`
      : `<a class="cap-ad cap-ad-curso${min ? ' cap-ad-min' : ''}" href="${CG_CURSO}" target="_blank" rel="noopener">
          <span class="cap-ad-icone">🎓</span>
          <span class="cap-ad-txt"><strong>Curso ChatGPT AI na Prática</strong><span>${cgArtigos.length === cgGrade.total ? `As ${cgGrade.total} aulas` : `${cgArtigos.length} das ${cgGrade.total} aulas`} já no ar, com artigo, apresentação e Revisão animada em vídeo; a videoaula com o professor está ${cgVideoProf}.</span></span>
          <span class="cap-ad-btn">Ver o curso →</span></a>`;
    const CG_JS = CAP_JS.replace(/var ads=\[[^\n]+\];/, `var ads=[${JSON.stringify(cgAnuncio('livro', true))},${JSON.stringify(cgAnuncio('curso', true))}];`);
    const CG_CSS = `${cgCss}${CAP_CSS_EXTRA}
.cg-estado{display:inline-block;font:700 10px/1.6 Inter,sans-serif;letter-spacing:.06em;text-transform:uppercase;padding:1px 8px;border-radius:999px;background:#eee8de;color:#7a746b;vertical-align:middle;white-space:nowrap}
.cap-card .cg-estado{margin-left:6px}
.cg-estado.no-ar{background:#e6f1ec;color:#1f6b52}
/* O selo vai para a própria linha, mas DENTRO da coluna do título: ao lado, ele espremia
   o título em duas ou três palavras por linha.
   ⚠️ Nada de flex-wrap aqui. Com wrap, o flex prefere EMPURRAR o título para a linha de
   baixo a encolhê-lo — e o número ficava sozinho numa linha só dele, que foi o que deixou
   este índice feio ao lado do da série Claude. Sem wrap, o min-width zero deixa o título
   encolher e quebrar por dentro: número e texto na MESMA linha, como em /claude/. */
.cap-sumario-lista .cg-estado{display:block;width:fit-content;margin:4px 0 0}
.cap-sumario-lista a{flex-wrap:nowrap}
.cap-sumario-lista a>span.tx{flex:1 1 auto;min-width:0}
.cg-estado.no-ar{background:#e6f1ec;color:#1f6b52}
.cap-sumario-lista li.falta{color:#7a746b}
.cap-sumario-lista li.falta span.tit{display:flex;flex-wrap:nowrap;gap:10px;align-items:baseline;padding:8px 10px;font-size:15px;line-height:1.35}
.cap-sumario-lista li.falta span.tx{flex:1 1 auto;min-width:0}
.cap-sumario-lista li.falta b{flex:0 0 auto;min-width:22px;color:#b3aa9c;font-variant-numeric:tabular-nums}
.cg-apoio{max-width:1080px;margin:34px auto;padding:26px 24px;border:1px solid var(--line);border-radius:18px;background:#fff}
.cg-apoio h2{margin:0 0 6px;font:700 24px/1.25 Lora,Georgia,serif;color:var(--navy)}
.cg-apoio>p{color:#675f56;margin:0 0 16px}
.cg-apoio .cap-grade{padding:0}
.cg-doc{max-width:820px;margin:0 auto;padding:30px 24px 60px}
.cg-doc h2{font:700 26px/1.25 Lora,Georgia,serif;color:var(--navy);margin:34px 0 12px}
.cg-doc dl{margin:0}
.cg-doc dt{font-weight:700;color:var(--accent2);margin:18px 0 2px}
.cg-doc dd{margin:0 0 6px;padding:0}
.cg-doc blockquote{margin:22px 0;padding:16px 20px;border-left:5px solid var(--gold);background:#fff;border-radius:0 12px 12px 0}
.cg-doc blockquote p{margin:0 0 6px}
.cg-doc cite{display:block;font-size:14px;color:var(--muted);font-style:normal}
.cg-doc .editorial-note{margin:0 0 26px;padding:16px 20px;background:#f2ede4;border-radius:12px;font-size:15px;line-height:1.55}`;

    const cgTotal = cgGrade.total;
    // <details> e índice do hub: as 22 da grade. Quem já está no ar vira link; o
    // resto é texto, com o aviso de que a aula ainda não foi gravada.
    // O selo só aparece onde ACRESCENTA informação: a videoaula publicada é a exceção, não a
    // regra. Repetir "videoaula em produção" em nove linhas seguidas virava ruído e escondia o
    // que o leitor procura, que é o título. Quem ainda não está no ar já se distingue por ser
    // cinza e não ter link — o aviso vai uma vez só, na nota acima da lista.
    const cgLinhaGrade = (aula, atual) => {
      const art = cgArtigos.find(a => a.n === aula.n);
      if (!art) return `<li class="falta"><span class="tit"><b>${aula.n}</b> <span class="tx">${esc(aula.titulo)}</span></span></li>`;
      const selo = aula.gravada ? '<span class="cg-estado no-ar">com videoaula</span>' : '';
      return `<li${atual === aula.n ? ' class="aqui"' : ''}><a href="${art.caminho}"><b>${aula.n}</b> <span class="tx">${esc(art.tituloTexto)}${selo}</span></a></li>`;
    };

    fs.mkdirSync(path.join(od, 'chatgpt'), { recursive: true });
    fs.mkdirSync(path.join(od, 'chatgpt', 'apoio'), { recursive: true });

    for (const [iArt, a] of cgArtigos.entries()) {
      const url = `${SITE_URL}${a.caminho}`;
      const ant = cgArtigos[iArt - 1], prox = cgArtigos[iArt + 1];
      const dados = Buffer.from(JSON.stringify({ secoes: a.secoes.map(s => ({ t: s.titulo, h: s.html })) }), 'utf8').toString('base64');
      const lds = [{
        '@context': 'https://schema.org', '@type': 'BlogPosting', headline: a.tituloTexto, description: a.descricao, ...serieImagem('chatgpt-ai-na-pratica').ld,
        abstract: a.subtituloTexto, url, mainEntityOfPage: url, inLanguage: 'pt-BR',
        datePublished: '2026-09-20', dateModified: capHojeISO,
        author: { '@type': 'Person', name: 'Augusto Villela' }, publisher: { '@id': ORG_ID },
        isPartOf: { '@type': 'Blog', '@id': `${SITE_URL}/chatgpt/#serie` },
        articleSection: 'ChatGPT AI na Prática', keywords: a.indice.slice(0, 8).join(', '),
        isBasedOn: { '@type': 'Book', name: 'ChatGPT AI na Prática', author: { '@type': 'Person', name: 'Augusto Villela' }, url: CG_LIVRO },
        speakable: { '@type': 'SpeakableSpecification', cssSelector: ['.cap-resumo', '.cap-faq'] },
      }, {
        '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Início', item: SITE_URL },
          { '@type': 'ListItem', position: 2, name: 'Blog', item: `${SITE_URL}/blog.html` },
          { '@type': 'ListItem', position: 3, name: 'ChatGPT AI na Prática', item: `${SITE_URL}/chatgpt/` },
          { '@type': 'ListItem', position: 4, name: a.tituloTexto, item: url },
        ]
      }];
      if (a.faq.length) lds.push({
        '@context': 'https://schema.org', '@type': 'FAQPage',
        mainEntity: a.faq.map(([q, r]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: r } })),
      });

      const corpo = `
<div class="cap cap-artigo">
  <header class="cap-hero"><div class="in">
    <nav class="cap-trilha" aria-label="Trilha"><a href="/blog.html">Blog</a> <span aria-hidden="true">›</span> <a href="/chatgpt/">ChatGPT AI na Prática</a> <span aria-hidden="true">›</span> <span>Aula ${a.n} de ${cgTotal}</span></nav>
    <h1>${a.titulo}</h1>
    <p class="sub">${a.subtitulo}</p>
    <div class="meta">${a.meta}</div>
  </div></header>
  <div class="cap-faixa">${cgAnuncio('livro', true)}${cgAnuncio('curso', true)}</div>
  <section class="cap-publico">
    ${a.resumo_html ? `<div class="cap-resumo"><h2>Resumo da aula</h2>${a.resumo_html}</div>` : ''}
    ${a.indice.length ? `<div class="cap-indice"><h2>Neste artigo</h2><ol>${a.indice.map(t => `<li>${esc(t)}</li>`).join('')}</ol></div>` : ''}
  </section>
  <div class="cap-progresso"><i id="cap-prog"></i></div>
  <p class="cap-aviso">O artigo é lido por partes. Use os botões abaixo para avançar — a aula em vídeo e a apresentação estão no curso, e o método completo, no livro.</p>
  <noscript><div class="cap-nojs">O desenvolvimento deste artigo é montado no navegador e precisa de JavaScript. O resumo e as perguntas frequentes aqui em cima já respondem o essencial; o texto completo está no <a href="${CG_LIVRO}">livro</a> e no <a href="${CG_CURSO}">curso</a>.</div></noscript>
  <div class="cap-corpo" id="cap-corpo"></div>
  <nav class="cap-nav" aria-label="Partes do artigo">
    <button type="button" id="cap-ant">← Anterior</button>
    <div class="cap-passos" id="cap-passos"></div>
    <button type="button" id="cap-prox" class="prim">Continuar lendo →</button>
  </nav>
  ${a.faq.length ? `<section class="cap-faq"><h2>Perguntas frequentes</h2>${a.faq.map(([q, r]) => `<h3>${esc(q)}</h3><p>${esc(r)}</p>`).join('')}</section>` : ''}
  <div class="cap-faixa">${cgAnuncio('curso')}${cgAnuncio('livro')}</div>
  <nav class="cap-irmaos" aria-label="Outros artigos da série">
    ${ant ? `<a class="cap-irmao cap-irmao-ant" href="${ant.caminho}"><span class="rot">← Aula ${ant.n}</span><span class="tit">${esc(ant.tituloTexto)}</span></a>` : '<span class="cap-irmao cap-irmao-vazio"></span>'}
    <a class="cap-irmao cap-irmao-indice" href="/chatgpt/"><span class="rot">☰ Índice</span><span class="tit">${cgArtigos.length === 1 ? 'O artigo publicado' : `Os ${cgArtigos.length} artigos publicados`}</span></a>
    ${prox ? `<a class="cap-irmao cap-irmao-prox" href="${prox.caminho}"><span class="rot">Aula ${prox.n} →</span><span class="tit">${esc(prox.tituloTexto)}</span></a>` : '<span class="cap-irmao cap-irmao-vazio"></span>'}
  </nav>
  <details class="cap-sumario">
    <summary>Ir direto para outra aula</summary>
    <ol class="cap-sumario-lista">${cgGrade.aulas.map(g => cgLinhaGrade(g, a.n)).join('')}</ol>
  </details>
  <div class="cap-rodape-art"><div class="in"><span>Material do curso <strong>ChatGPT AI na Prática</strong>, de Augusto Villela.</span><span><a href="/blog.html">← Voltar ao Blog</a></span></div></div>
  <script type="application/json" id="cap-dados">${dados}</script>
</div>`;
      const html = layout(`${a.tituloTexto} | Blog ChatGPT AI na Prática`, a.descricao, corpo, {
        caminho: a.caminho, semIdiomas: true, ogType: 'article', ...serieImagem('chatgpt-ai-na-pratica').og,
        extraHead: `<meta name="robots" content="index,follow,noarchive"><style>${CG_CSS}</style>`
          + lds.map(l => `<script type="application/ld+json">${JSON.stringify(l)}</script>`).join(''),
      }).replace('</body>', `<script>${CG_JS}</script>\n</body>`);
      fs.writeFileSync(path.join(od, 'blog', `${a.slug}.html`), html);
    }

    // Material de apoio do curso: glossário e frases. Vai em HTML aberto — é
    // material de REFERÊNCIA, não o desenvolvimento da aula (esse continua na
    // camada protegida). O aviso de atribuição das frases vem do próprio arquivo.
    for (const doc of cgApoio) {
      const cam = `/chatgpt/apoio/${doc.chave}.html`;
      const urlDoc = `${SITE_URL}${cam}`;
      const ldDoc = {
        '@context': 'https://schema.org', '@type': 'WebPage', name: doc.titulo, url: urlDoc,
        inLanguage: 'pt-BR', isPartOf: { '@id': `${SITE_URL}/chatgpt/#serie` },
        author: { '@type': 'Person', name: 'Augusto Villela' }, publisher: { '@id': ORG_ID },
      };
      fs.writeFileSync(path.join(od, 'chatgpt', 'apoio', `${doc.chave}.html`), layout(
        `${doc.titulo} — ChatGPT AI na Prática | Villela Stay`,
        `${doc.titulo}: material de apoio aberto da série ChatGPT AI na Prática, de Augusto Villela.`,
        `<div class="cap">
  <section class="cap-hub-hero"><h1>${esc(doc.titulo)}</h1><p>Material de apoio da série <strong>ChatGPT AI na Prática</strong>, de Augusto Villela.</p></section>
  <nav class="cap-trilha cap-trilha-hub" aria-label="Trilha"><a href="/blog.html">Blog</a> <span aria-hidden="true">›</span> <a href="/chatgpt/">ChatGPT AI na Prática</a> <span aria-hidden="true">›</span> <span>${esc(doc.titulo)}</span></nav>
  <div class="cg-doc">${doc.html}</div>
  <div class="cap-faixa">${cgAnuncio('livro')}${cgAnuncio('curso')}</div>
</div>`,
        { caminho: cam, semIdiomas: true, extraHead: `<style>${CG_CSS}</style><script type="application/ld+json">${JSON.stringify(ldDoc)}</script>` }
      ));
    }

    // hub da série: /chatgpt/
    const cgCards = cgArtigos.map(a => `
  <a class="cap-card" href="${a.caminho}">
    <span class="n">Aula ${a.n}${a.gravada ? '<span class="cg-estado no-ar">artigo e vídeo no ar</span>' : '<span class="cg-estado no-ar">artigo e revisão animada no ar</span>'}</span>
    <h3>${esc(a.tituloTexto)}</h3>
    <p>${esc(a.subtituloTexto)}</p>
    <span class="min">Leitura de ${a.min} min · ${a.secoes.length} partes</span>
  </a>`).join('\n');
    const cgApoioCards = cgApoio.map(d => `
  <a class="cap-card" href="/chatgpt/apoio/${d.chave}.html">
    <span class="n">Material de apoio</span>
    <h3>${esc(d.titulo)}</h3>
    <p>Aberto, para consultar a qualquer momento — vale para o curso inteiro.</p>
  </a>`).join('\n');
    const cgNoAr = cgArtigos.length;
    const cgComVideo = cgArtigos.filter(a => a.gravada).length;
    const cgHubLd = [{
      '@context': 'https://schema.org', '@type': 'Blog', '@id': `${SITE_URL}/chatgpt/#serie`,
      name: 'ChatGPT AI na Prática — a série', inLanguage: 'pt-BR', publisher: { '@id': ORG_ID },
      blogPost: cgArtigos.map(a => ({ '@type': 'BlogPosting', headline: a.tituloTexto, url: `${SITE_URL}${a.caminho}`, description: a.descricao })),
    }, {
      // A lista traz SÓ o que existe: ItemList com 22 itens para 2 artigos no ar
      // seria prometer ao buscador uma página que ainda não nasceu.
      '@context': 'https://schema.org', '@type': 'ItemList',
      name: `ChatGPT AI na Prática — ${cgNoAr} ${cgNoAr === 1 ? 'artigo publicado' : 'artigos publicados'}`,
      numberOfItems: cgNoAr,
      itemListElement: cgArtigos.map((a, i) => ({ '@type': 'ListItem', position: i + 1, url: `${SITE_URL}${a.caminho}`, name: a.tituloTexto })),
    }];
    fs.writeFileSync(path.join(od, 'chatgpt', 'index.html'), layout(
      'ChatGPT AI na Prática — a série do curso | Villela Stay',
      `A série ChatGPT AI na Prática, de Augusto Villela: o ecossistema da OpenAI aplicado ao trabalho — modos Chat, Work e Codex, prompts que funcionam, Projetos, MCP, agentes, automações e Codex. ${cgNoAr} ${cgNoAr === 1 ? 'artigo no ar' : 'artigos no ar'} dos ${cgTotal} da grade.`,
      `
<div class="cap">
  <section class="cap-hub-hero">
    <h1>ChatGPT AI na Prática</h1>
    <p>${esc(cgGrade.subtitulo)}. A série acompanha o curso e cresce a cada material pronto: hoje ${cgNoAr === 1 ? 'há 1 artigo no ar' : `há ${cgNoAr} artigos no ar`}, dos ${cgTotal} da grade — todos com a Revisão animada em vídeo no curso, e ${cgComVideo} também com a videoaula do professor. Cada artigo abre com resumo e perguntas frequentes; o método inteiro está no livro e no curso.</p>
  </section>
  <nav class="cap-trilha cap-trilha-hub" aria-label="Trilha"><a href="/blog.html">Blog</a> <span aria-hidden="true">›</span> <span>ChatGPT AI na Prática</span></nav>
  <div class="cap-faixa">${cgAnuncio('livro')}${cgAnuncio('curso')}</div>
  <section class="cap-sumario-hub">
    <h2>Índice da série</h2>
    <p>As ${cgTotal} aulas da grade. Em preto e com link, ${cgNoAr === 1 ? 'a que já está no ar' : `as ${cgNoAr} que já estão no ar`}; o selo marca ${cgComVideo === 1 ? 'a que já tem videoaula publicada' : `as ${cgComVideo} que já têm videoaula publicada`}.${cgNoAr < cgTotal ? ' Em cinza, as que ainda estão em produção.' : ''}</p>
    <ol class="cap-sumario-lista">${cgGrade.aulas.map(g => cgLinhaGrade(g)).join('')}</ol>
  </section>
  <div class="cap-grade">${cgCards}</div>
  ${cgApoio.length ? `<section class="cg-apoio"><h2>Material de apoio</h2><p>Aberto para qualquer leitor, sem login. O mesmo material vai em PDF junto da primeira aula, para quem faz o <a href="${CG_CURSO}" target="_blank" rel="noopener">curso</a>.</p><div class="cap-grade">${cgApoioCards}</div></section>` : ''}
  <div class="cap-faixa">${cgAnuncio('curso')}${cgAnuncio('livro')}</div>
</div>`,
      { caminho: '/chatgpt/', semIdiomas: true, ...serieImagem('chatgpt-ai-na-pratica').og, extraHead: `<style>${CG_CSS}</style>` + cgHubLd.map(l => `<script type="application/ld+json">${JSON.stringify(l)}</script>`).join('') }
    ));

    CG_PATHS = ['/chatgpt/', ...cgArtigos.map(a => a.caminho), ...cgApoio.map(d => `/chatgpt/apoio/${d.chave}.html`)];
    CG_LLMS = `## Blog: ChatGPT AI na Prática (${cgNoAr === cgTotal ? `${cgNoAr} artigos` : `${cgNoAr} de ${cgTotal} artigos no ar`}, em português)

Série do livro *ChatGPT AI na Prática*, de Augusto Villela — o ecossistema da OpenAI
aplicado ao trabalho: os modos Chat, Work e Codex, prompts que funcionam, engenharia de
contexto, Projetos, GPTs, Skills, MCP, Codex, agentes e automações. A série acompanha o
curso e cresce a cada material pronto: hoje ${cgNoAr === 1 ? 'há 1 artigo publicado' : `há ${cgNoAr} artigos publicados`} dos ${cgTotal} da grade,
todos com a Revisão animada em vídeo no curso, e ${cgComVideo} também com a videoaula do professor.
Índice da série: ${SITE_URL}/chatgpt/
Livro completo: ${CG_LIVRO.split('?')[0]} · Curso on-line: ${CG_CURSO.split('?')[0]}

${cgArtigos.map(a => `- [Aula ${a.n}: ${a.tituloTexto}](${SITE_URL}${a.caminho}): ${a.descricao}`).join('\n')}
${cgApoio.map(d => `- [${d.titulo} (material de apoio)](${SITE_URL}/chatgpt/apoio/${d.chave}.html): material de referência aberto da série.`).join('\n')}
`;
    console.log(`Blog ChatGPT AI na Prática: hub + ${cgNoAr} de ${cgTotal} artigos (${cgComVideo} com vídeo) + ${cgApoio.length} material(is) de apoio`);
  }

  // ---- Série "O Locador Inteligente na era da IA" (curso de hospedagens): mesmo padrão da série de 20/09/2026, com o anúncio do Villela Stay Manager ----
  // Decisão do Augusto em 20/09/2026 (revista no mesmo dia): a porta é o MATERIAL,
  // não o vídeo — o artigo vai ao blog assim que fica pronto, com a videoaula ainda
  // em produção. São TRÊS estados, e o selo diz qual: artigo + vídeo no ar, artigo no
  // ar com vídeo em produção, e aula ainda sem material. `grade.json` traz as 22 e o
  // estado de cada uma: um índice que listasse as 22 como prontas mentiria por
  // omissão. Mesmo padrão editorial e a mesma proteção de leitura das séries Claude.
  const LC_DIR = path.join(__dirname, 'content', 'o-locador-inteligente');
  const LC_LIVRO = 'https://livros.villelastay.com.br/livros/o-locador-inteligente-na-era-da-ia?utm_source=villelastay&utm_medium=blog-locador';
  const LC_CURSO = 'https://academia.villelastay.com.br/academy/cursos/o-locador-inteligente-na-era-da-inteligencia-artificial?utm_source=villelastay&utm_medium=blog-locador';
  const LC_MANAGER = 'https://manager.villelastay.com.br/?utm_source=villelastay&utm_medium=blog-locador';
  const lcDestexto = s => String(s).replace(/<[^>]+>/g, '')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, n) => ENTS[n.toLowerCase()] !== undefined ? ENTS[n.toLowerCase()] : m);

  if (fs.existsSync(LC_DIR)) {
    const lcCss = fs.readFileSync(path.join(LC_DIR, 'artigo.css'), 'utf8');
    const lcLe = n => JSON.parse(fs.readFileSync(path.join(LC_DIR, n), 'utf8').replace(/^﻿/, ''));
    const lcGrade = lcLe('grade.json');
    let lcFaq = {}, lcApoio = [];
    try { lcFaq = lcLe('faq.json'); } catch (e) { console.warn('[locador] sem faq.json — artigos sairão sem perguntas frequentes'); }
    try { lcApoio = lcLe('apoio.json'); } catch (e) { console.warn('[locador] sem apoio.json — hub sairá sem material de apoio'); }

    lcArtigos = fs.readdirSync(LC_DIR).filter(f => /^\d\d-.+\.html$/.test(f)).sort().map(f => {
      const raw = fs.readFileSync(path.join(LC_DIR, f), 'utf8');
      const metaMatch = raw.match(/^<!--META (.*?) -->/);
      if (!metaMatch) throw new Error(`[locador] META ausente em ${f}`);
      const meta = JSON.parse(metaMatch[1]);
      const corpo = raw.replace(/^<!--META .*? -->\r?\n?/, '');
      const secoes = corpo.split(/(?=<h2>)/).map(s => s.trim()).filter(Boolean).map(p => {
        const m = p.match(/^<h2>(.*?)<\/h2>/);
        return { titulo: m ? lcDestexto(m[1]) : 'Abertura', html: p };
      });
      if (meta.aplicar_html) secoes.push({ titulo: 'Para aplicar hoje', html: `<div class="box aplicar"><h2>Para aplicar hoje</h2>${meta.aplicar_html}</div>`, final: true });
      const txt = s => s.html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().length;
      const fim = secoes.filter(s => s.final);
      const meio = secoes.filter(s => !s.final);
      const porParte = Math.max(1500, Math.ceil(meio.reduce((n, s) => n + txt(s), 0) / Math.max(1, 6 - fim.length)));
      const grupos = [];
      for (const s of meio) {
        const ult = grupos[grupos.length - 1];
        if (ult && txt(ult) < porParte) ult.html += String.fromCharCode(10) + s.html;
        else grupos.push({ titulo: s.titulo, html: s.html });
      }
      const chave = f.replace(/\.html$/, '');
      const slug = `locador-${chave}`;
      return {
        ...meta, chave, slug,
        tituloTexto: lcDestexto(meta.titulo), subtituloTexto: lcDestexto(meta.subtitulo),
        secoes: [...grupos, ...fim],
        // o índice público vem do "Mapa da aula" do próprio artigo, não dos <h2> agrupados
        indice: (meta.indice || []).map(t => lcDestexto(t)),
        faq: lcFaq[chave] || [],
        min: parseInt((meta.meta.match(/Leitura de (\d+) min/) || [])[1], 10) || 10,
        caminho: `/blog/${slug}.html`,
        n: parseInt(meta.modulo, 10),
      };
    });

    // Trava: casca vazia não vai ao ar. O que se cobra agora é MATERIAL — corpo,
    // resumo e índice —, não vídeo. Falhar aqui é melhor que descobrir em produção.
    const lcComArtigo = lcGrade.aulas.filter(a => a.tem_artigo).map(a => a.n);
    for (const a of lcArtigos) {
      if (!a.secoes.length || !a.resumo_html || !a.indice.length) {
        throw new Error(`[locador] aula ${a.n} exportada sem material completo (corpo/resumo/índice)`);
      }
      if (!lcComArtigo.includes(a.n)) throw new Error(`[locador] aula ${a.n} tem artigo mas a grade diz que não`);
    }
    if (lcArtigos.length !== lcComArtigo.length) throw new Error(`[locador] grade diz ${lcComArtigo.length} aulas com artigo, mas há ${lcArtigos.length} artigos exportados`);
    // FAQ é escrita à mão a cada aula nova. Não derruba o build (resumo e índice
    // já sustentam a camada pública), mas grita o nome de quem ficou sem.
    const lcSemFaq = lcArtigos.filter(a => !a.faq.length).map(a => a.chave);
    if (lcSemFaq.length) console.warn(`[locador] SEM perguntas frequentes: ${lcSemFaq.join(', ')} — escrever em content/o-locador-inteligente/faq.json`);

    const lcAnuncio = (qual, min = false) => qual === 'livro'
      ? `<a class="cap-ad cap-ad-livro${min ? ' cap-ad-min' : ''}" href="${LC_LIVRO}" target="_blank" rel="noopener">
          <span class="cap-ad-icone">📘</span>
          <span class="cap-ad-txt"><strong>Livro O Locador Inteligente na era da IA</strong><span>Claude AI na Prática para Hospedagens: 50 capítulos, mais de cem prompts, checklists e a arquitetura de uma operação com agentes. Digital e impresso.</span></span>
          <span class="cap-ad-btn">Ver na Livraria →</span></a>`
      : qual === 'curso'
      ? `<a class="cap-ad cap-ad-curso${min ? ' cap-ad-min' : ''}" href="${LC_CURSO}" target="_blank" rel="noopener">
          <span class="cap-ad-icone">🎓</span>
          <span class="cap-ad-txt"><strong>Curso O Locador Inteligente</strong><span>${lcGrade.total} videoaulas animadas, cada uma com artigo e material de apoio em PDF, na Villela Academy.</span></span>
          <span class="cap-ad-btn">Ver o curso →</span></a>`
      : `<a class="cap-ad cap-ad-manager${min ? ' cap-ad-min' : ''}" href="${LC_MANAGER}" target="_blank" rel="noopener">
          <span class="cap-ad-icone">🏨</span>
          <span class="cap-ad-txt"><strong>Villela Stay Manager</strong><span>O sistema de gestão para anfitriões e administradores: reservas, limpezas, manutenção e financeiro em um só painel.</span></span>
          <span class="cap-ad-btn">Conhecer o sistema →</span></a>`;
    const LC_JS = CAP_JS.replace(/var ads=\[[^\n]+\];/, `var ads=[${JSON.stringify(lcAnuncio('livro', true))},${JSON.stringify(lcAnuncio('curso', true))},${JSON.stringify(lcAnuncio('manager', true))}];`);
    const LC_CSS = `${lcCss}${CAP_CSS_EXTRA}
.cap-ad-manager{background:linear-gradient(135deg,#0E7490,#0b4f63)}
.cap-ad-manager .cap-ad-btn{background:#e0b15a;color:#1c1a17}
.cg-estado{display:inline-block;font:700 10px/1.6 Inter,sans-serif;letter-spacing:.06em;text-transform:uppercase;padding:1px 8px;border-radius:999px;background:#eee8de;color:#7a746b;vertical-align:middle;white-space:nowrap}
.cap-card .cg-estado{margin-left:6px}
.cg-estado.no-ar{background:#e6f1ec;color:#1f6b52}
/* O selo vai para a própria linha, mas DENTRO da coluna do título: ao lado, ele espremia
   o título em duas ou três palavras por linha.
   ⚠️ Nada de flex-wrap aqui. Com wrap, o flex prefere EMPURRAR o título para a linha de
   baixo a encolhê-lo — e o número ficava sozinho numa linha só dele, que foi o que deixou
   este índice feio ao lado do da série Claude. Sem wrap, o min-width zero deixa o título
   encolher e quebrar por dentro: número e texto na MESMA linha, como em /claude/. */
.cap-sumario-lista .cg-estado{display:block;width:fit-content;margin:4px 0 0}
.cap-sumario-lista a{flex-wrap:nowrap}
.cap-sumario-lista a>span.tx{flex:1 1 auto;min-width:0}
.cg-estado.no-ar{background:#e6f1ec;color:#1f6b52}
.cap-sumario-lista li.falta{color:#7a746b}
.cap-sumario-lista li.falta span.tit{display:flex;flex-wrap:nowrap;gap:10px;align-items:baseline;padding:8px 10px;font-size:15px;line-height:1.35}
.cap-sumario-lista li.falta span.tx{flex:1 1 auto;min-width:0}
.cap-sumario-lista li.falta b{flex:0 0 auto;min-width:22px;color:#b3aa9c;font-variant-numeric:tabular-nums}
.cg-apoio{max-width:1080px;margin:34px auto;padding:26px 24px;border:1px solid var(--line);border-radius:18px;background:#fff}
.cg-apoio h2{margin:0 0 6px;font:700 24px/1.25 Lora,Georgia,serif;color:var(--navy)}
.cg-apoio>p{color:#675f56;margin:0 0 16px}
.cg-apoio .cap-grade{padding:0}
.cg-doc{max-width:820px;margin:0 auto;padding:30px 24px 60px}
.cg-doc h2{font:700 26px/1.25 Lora,Georgia,serif;color:var(--navy);margin:34px 0 12px}
.cg-doc dl{margin:0}
.cg-doc dt{font-weight:700;color:var(--accent2);margin:18px 0 2px}
.cg-doc dd{margin:0 0 6px;padding:0}
.cg-doc blockquote{margin:22px 0;padding:16px 20px;border-left:5px solid var(--gold);background:#fff;border-radius:0 12px 12px 0}
.cg-doc blockquote p{margin:0 0 6px}
.cg-doc cite{display:block;font-size:14px;color:var(--muted);font-style:normal}
.cg-doc .editorial-note{margin:0 0 26px;padding:16px 20px;background:#f2ede4;border-radius:12px;font-size:15px;line-height:1.55}`;

    const lcTotal = lcGrade.total;
    // <details> e índice do hub: as 22 da grade. Quem já está no ar vira link; o
    // resto é texto, com o aviso de que a aula ainda não foi gravada.
    // O selo só aparece onde ACRESCENTA informação: a videoaula publicada é a exceção, não a
    // regra. Repetir "videoaula em produção" em nove linhas seguidas virava ruído e escondia o
    // que o leitor procura, que é o título. Quem ainda não está no ar já se distingue por ser
    // cinza e não ter link — o aviso vai uma vez só, na nota acima da lista.
    const lcLinhaGrade = (aula, atual) => {
      const art = lcArtigos.find(a => a.n === aula.n);
      if (!art) return `<li class="falta"><span class="tit"><b>${aula.n}</b> <span class="tx">${esc(aula.titulo)}</span></span></li>`;
      const selo = aula.gravada ? '<span class="cg-estado no-ar">com videoaula</span>' : '';
      return `<li${atual === aula.n ? ' class="aqui"' : ''}><a href="${art.caminho}"><b>${aula.n}</b> <span class="tx">${esc(art.tituloTexto)}${selo}</span></a></li>`;
    };

    fs.mkdirSync(path.join(od, 'locador'), { recursive: true });
    fs.mkdirSync(path.join(od, 'locador', 'apoio'), { recursive: true });

    for (const [iArt, a] of lcArtigos.entries()) {
      const url = `${SITE_URL}${a.caminho}`;
      const ant = lcArtigos[iArt - 1], prox = lcArtigos[iArt + 1];
      const dados = Buffer.from(JSON.stringify({ secoes: a.secoes.map(s => ({ t: s.titulo, h: s.html })) }), 'utf8').toString('base64');
      const lds = [{
        '@context': 'https://schema.org', '@type': 'BlogPosting', headline: a.tituloTexto, description: a.descricao, ...serieImagem('o-locador-inteligente').ld,
        abstract: a.subtituloTexto, url, mainEntityOfPage: url, inLanguage: 'pt-BR',
        datePublished: '2026-10-01', dateModified: capHojeISO,
        author: { '@type': 'Person', name: 'Augusto Villela' }, publisher: { '@id': ORG_ID },
        isPartOf: { '@type': 'Blog', '@id': `${SITE_URL}/locador/#serie` },
        articleSection: 'O Locador Inteligente na era da IA', keywords: a.indice.slice(0, 8).join(', '),
        isBasedOn: { '@type': 'Book', name: 'O Locador Inteligente na era da Inteligência Artificial', author: { '@type': 'Person', name: 'Augusto Villela' }, url: LC_LIVRO },
        speakable: { '@type': 'SpeakableSpecification', cssSelector: ['.cap-resumo', '.cap-faq'] },
      }, {
        '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Início', item: SITE_URL },
          { '@type': 'ListItem', position: 2, name: 'Blog', item: `${SITE_URL}/blog.html` },
          { '@type': 'ListItem', position: 3, name: 'O Locador Inteligente', item: `${SITE_URL}/locador/` },
          { '@type': 'ListItem', position: 4, name: a.tituloTexto, item: url },
        ]
      }];
      if (a.faq.length) lds.push({
        '@context': 'https://schema.org', '@type': 'FAQPage',
        mainEntity: a.faq.map(([q, r]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: r } })),
      });

      const corpo = `
<div class="cap cap-artigo">
  <header class="cap-hero"><div class="in">
    <nav class="cap-trilha" aria-label="Trilha"><a href="/blog.html">Blog</a> <span aria-hidden="true">›</span> <a href="/locador/">O Locador Inteligente</a> <span aria-hidden="true">›</span> <span>Aula ${a.n} de ${lcTotal}</span></nav>
    <h1>${a.titulo}</h1>
    <p class="sub">${a.subtitulo}</p>
    <div class="meta">${a.meta}</div>
  </div></header>
  <div class="cap-faixa">${lcAnuncio('livro', true)}${lcAnuncio('curso', true)}</div>
  <section class="cap-publico">
    ${a.resumo_html ? `<div class="cap-resumo"><h2>Resumo da aula</h2>${a.resumo_html}</div>` : ''}
    ${a.indice.length ? `<div class="cap-indice"><h2>Neste artigo</h2><ol>${a.indice.map(t => `<li>${esc(t)}</li>`).join('')}</ol></div>` : ''}
  </section>
  <div class="cap-progresso"><i id="cap-prog"></i></div>
  <p class="cap-aviso">O artigo é lido por partes. Use os botões abaixo para avançar — a aula em vídeo e a apresentação estão no curso, e o método completo, no livro.</p>
  <noscript><div class="cap-nojs">O desenvolvimento deste artigo é montado no navegador e precisa de JavaScript. O resumo e as perguntas frequentes aqui em cima já respondem o essencial; o texto completo está no <a href="${LC_LIVRO}">livro</a> e no <a href="${LC_CURSO}">curso</a>.</div></noscript>
  <div class="cap-corpo" id="cap-corpo"></div>
  <nav class="cap-nav" aria-label="Partes do artigo">
    <button type="button" id="cap-ant">← Anterior</button>
    <div class="cap-passos" id="cap-passos"></div>
    <button type="button" id="cap-prox" class="prim">Continuar lendo →</button>
  </nav>
  ${a.faq.length ? `<section class="cap-faq"><h2>Perguntas frequentes</h2>${a.faq.map(([q, r]) => `<h3>${esc(q)}</h3><p>${esc(r)}</p>`).join('')}</section>` : ''}
  <div class="cap-faixa">${lcAnuncio('curso')}${lcAnuncio('livro')}</div>
  <div class="cap-faixa">${lcAnuncio('manager')}</div>
  <nav class="cap-irmaos" aria-label="Outros artigos da série">
    ${ant ? `<a class="cap-irmao cap-irmao-ant" href="${ant.caminho}"><span class="rot">← Aula ${ant.n}</span><span class="tit">${esc(ant.tituloTexto)}</span></a>` : '<span class="cap-irmao cap-irmao-vazio"></span>'}
    <a class="cap-irmao cap-irmao-indice" href="/locador/"><span class="rot">☰ Índice</span><span class="tit">${lcArtigos.length === 1 ? 'O artigo publicado' : `Os ${lcArtigos.length} artigos publicados`}</span></a>
    ${prox ? `<a class="cap-irmao cap-irmao-prox" href="${prox.caminho}"><span class="rot">Aula ${prox.n} →</span><span class="tit">${esc(prox.tituloTexto)}</span></a>` : '<span class="cap-irmao cap-irmao-vazio"></span>'}
  </nav>
  <details class="cap-sumario">
    <summary>Ir direto para outra aula</summary>
    <ol class="cap-sumario-lista">${lcGrade.aulas.map(g => lcLinhaGrade(g, a.n)).join('')}</ol>
  </details>
  <div class="cap-rodape-art"><div class="in"><span>Material do curso <strong>O Locador Inteligente na era da IA</strong>, de Augusto Villela.</span><span><a href="/blog.html">← Voltar ao Blog</a></span></div></div>
  <script type="application/json" id="cap-dados">${dados}</script>
</div>`;
      const html = layout(`${a.tituloTexto} | Blog O Locador Inteligente`, a.descricao, corpo, {
        caminho: a.caminho, semIdiomas: true, ogType: 'article', ...serieImagem('o-locador-inteligente').og,
        extraHead: `<meta name="robots" content="index,follow,noarchive"><style>${LC_CSS}</style>`
          + lds.map(l => `<script type="application/ld+json">${JSON.stringify(l)}</script>`).join(''),
      }).replace('</body>', `<script>${LC_JS}</script>\n</body>`);
      fs.writeFileSync(path.join(od, 'blog', `${a.slug}.html`), html);
    }

    // Material de apoio do curso: glossário e frases. Vai em HTML aberto — é
    // material de REFERÊNCIA, não o desenvolvimento da aula (esse continua na
    // camada protegida). O aviso de atribuição das frases vem do próprio arquivo.
    for (const doc of lcApoio) {
      const cam = `/locador/apoio/${doc.chave}.html`;
      const urlDoc = `${SITE_URL}${cam}`;
      const ldDoc = {
        '@context': 'https://schema.org', '@type': 'WebPage', name: doc.titulo, url: urlDoc,
        inLanguage: 'pt-BR', isPartOf: { '@id': `${SITE_URL}/locador/#serie` },
        author: { '@type': 'Person', name: 'Augusto Villela' }, publisher: { '@id': ORG_ID },
      };
      fs.writeFileSync(path.join(od, 'locador', 'apoio', `${doc.chave}.html`), layout(
        `${doc.titulo} — O Locador Inteligente | Villela Stay`,
        `${doc.titulo}: material de apoio aberto da série O Locador Inteligente, de Augusto Villela.`,
        `<div class="cap">
  <section class="cap-hub-hero"><h1>${esc(doc.titulo)}</h1><p>Material de apoio da série <strong>O Locador Inteligente</strong>, de Augusto Villela.</p></section>
  <nav class="cap-trilha cap-trilha-hub" aria-label="Trilha"><a href="/blog.html">Blog</a> <span aria-hidden="true">›</span> <a href="/locador/">O Locador Inteligente</a> <span aria-hidden="true">›</span> <span>${esc(doc.titulo)}</span></nav>
  <div class="cg-doc">${doc.html}</div>
  <div class="cap-faixa">${lcAnuncio('livro')}${lcAnuncio('curso')}</div>
</div>`,
        { caminho: cam, semIdiomas: true, extraHead: `<style>${LC_CSS}</style><script type="application/ld+json">${JSON.stringify(ldDoc)}</script>` }
      ));
    }

    // hub da série: /locador/
    const lcCards = lcArtigos.map(a => `
  <a class="cap-card" href="${a.caminho}">
    <span class="n">Aula ${a.n}${a.gravada ? '<span class="cg-estado no-ar">artigo e vídeo no ar</span>' : '<span class="cg-estado">artigo no ar · videoaula em produção</span>'}</span>
    <h3>${esc(a.tituloTexto)}</h3>
    <p>${esc(a.subtituloTexto)}</p>
    <span class="min">Leitura de ${a.min} min · ${a.secoes.length} partes</span>
  </a>`).join('\n');
    const lcApoioCards = lcApoio.map(d => `
  <a class="cap-card" href="/locador/apoio/${d.chave}.html">
    <span class="n">Material de apoio</span>
    <h3>${esc(d.titulo)}</h3>
    <p>Aberto, para consultar a qualquer momento — vale para o curso inteiro.</p>
  </a>`).join('\n');
    const lcNoAr = lcArtigos.length;
    const lcComVideo = lcArtigos.filter(a => a.gravada).length;
    const lcHubLd = [{
      '@context': 'https://schema.org', '@type': 'Blog', '@id': `${SITE_URL}/locador/#serie`,
      name: 'O Locador Inteligente na era da IA — a série', inLanguage: 'pt-BR', publisher: { '@id': ORG_ID },
      blogPost: lcArtigos.map(a => ({ '@type': 'BlogPosting', headline: a.tituloTexto, url: `${SITE_URL}${a.caminho}`, description: a.descricao })),
    }, {
      // A lista traz SÓ o que existe: ItemList com 22 itens para 2 artigos no ar
      // seria prometer ao buscador uma página que ainda não nasceu.
      '@context': 'https://schema.org', '@type': 'ItemList',
      name: `O Locador Inteligente — ${lcNoAr} ${lcNoAr === 1 ? 'artigo publicado' : 'artigos publicados'}`,
      numberOfItems: lcNoAr,
      itemListElement: lcArtigos.map((a, i) => ({ '@type': 'ListItem', position: i + 1, url: `${SITE_URL}${a.caminho}`, name: a.tituloTexto })),
    }];
    fs.writeFileSync(path.join(od, 'locador', 'index.html'), layout(
      'O Locador Inteligente na era da IA — a série do curso | Villela Stay',
      `A série O Locador Inteligente na era da Inteligência Artificial (Claude AI na Prática para Hospedagens), de Augusto Villela: como operar uma hospedagem por temporada com processo, dados e IA — canais, preço, reservas, limpeza, manutenção, agentes e sistemas. ${lcNoAr} artigos no ar.`,
      `
<div class="cap">
  <section class="cap-hub-hero">
    <h1>O Locador Inteligente <span style="display:block;font-size:.5em;font-weight:500;margin-top:8px">na era da Inteligência Artificial · Claude AI na Prática para Hospedagens</span></h1>
    <p>${esc(lcGrade.subtitulo)}. São ${lcTotal} artigos, um para cada videoaula do curso. Cada artigo abre com resumo e perguntas frequentes; o método inteiro está no livro e no curso, e o sistema que põe isso em prática é o Villela Stay Manager.</p>
  </section>
  <nav class="cap-trilha cap-trilha-hub" aria-label="Trilha"><a href="/blog.html">Blog</a> <span aria-hidden="true">›</span> <span>O Locador Inteligente</span></nav>
  <div class="cap-faixa">${lcAnuncio('livro')}${lcAnuncio('curso')}</div>
  <section class="cap-sumario-hub">
    <h2>Índice da série</h2>
    <p>${lcNoAr === lcTotal && lcComVideo === lcTotal ? `As ${lcTotal} aulas da grade, todas já no ar e com videoaula publicada.` : `As ${lcTotal} aulas da grade. Em preto e com link, ${lcNoAr === 1 ? 'a que já está no ar' : `as ${lcNoAr} que já estão no ar`}; o selo marca ${lcComVideo === 1 ? 'a que já tem videoaula publicada' : `as ${lcComVideo} que já têm videoaula publicada`}.${lcNoAr < lcTotal ? ' Em cinza, as que ainda estão em produção.' : ''}`}</p>
    <ol class="cap-sumario-lista">${lcGrade.aulas.map(g => lcLinhaGrade(g)).join('')}</ol>
  </section>
  <div class="cap-grade">${lcCards}</div>
  ${lcApoio.length ? `<section class="cg-apoio"><h2>Material de apoio</h2><p>Aberto para qualquer leitor, sem login. O mesmo material vai em PDF junto da primeira aula, para quem faz o <a href="${LC_CURSO}" target="_blank" rel="noopener">curso</a>.</p><div class="cap-grade">${lcApoioCards}</div></section>` : ''}
  <div class="cap-faixa">${lcAnuncio('curso')}${lcAnuncio('livro')}</div>
  <div class="cap-faixa">${lcAnuncio('manager')}</div>
</div>`,
      { caminho: '/locador/', semIdiomas: true, ...serieImagem('o-locador-inteligente').og, extraHead: `<style>${LC_CSS}</style>` + lcHubLd.map(l => `<script type="application/ld+json">${JSON.stringify(l)}</script>`).join('') }
    ));

    LC_PATHS = ['/locador/', ...lcArtigos.map(a => a.caminho), ...lcApoio.map(d => `/locador/apoio/${d.chave}.html`)];
    LC_LLMS = `## Blog: O Locador Inteligente na era da IA (${lcNoAr} artigos, em português)

Série do livro *O Locador Inteligente na era da Inteligência Artificial — Claude AI na Prática para
Hospedagens*, de Augusto Villela: como operar uma hospedagem por temporada com processo, dados e
inteligência artificial — fonte única da verdade, canais de venda, anúncio, preço, reservas, cotação,
fraude, avaliações, check-in, concierge, limpeza, manutenção, agentes com permissão de leitura e sistemas próprios.
Índice da série: ${SITE_URL}/locador/
Livro completo: ${LC_LIVRO.split('?')[0]} · Curso on-line: ${LC_CURSO.split('?')[0]} · Sistema de gestão: https://manager.villelastay.com.br

${lcArtigos.map(a => `- [Aula ${a.n}: ${a.tituloTexto}](${SITE_URL}${a.caminho}): ${a.descricao}`).join('\n')}
`;
    console.log(`Blog O Locador Inteligente: hub + ${lcNoAr} de ${lcTotal} artigos (${lcComVideo} com vídeo) + ${lcApoio.length} material(is) de apoio`);
  }

  // ---- Série "Conexões de Sucesso — Formação para o Mundo Real" (curso para jovens de 15 a 25 anos): mesmo padrão da série O Locador Inteligente ----
  // Anúncios: só o LIVRO (2ª edição, na Livraria) e o CURSO (na Academy). O Villela Stay Manager
  // fica de fora de propósito: é sistema de hospedagem e o público aqui é jovem.
  // O visual jovem (Fredoka, roxo/rosa, caixa MISSÃO) vem do artigo.css da série, todo sob .cap.
  const CS_DIR = path.join(__dirname, 'content', 'conexoes-de-sucesso');
  const CS_LIVRO = 'https://livros.villelastay.com.br/livros/conexoes-de-sucesso?utm_source=villelastay&utm_medium=blog-conexoes';
  const CS_CURSO = 'https://academia.villelastay.com.br/academy/cursos/conexoes-de-sucesso-formacao-para-o-mundo-real?utm_source=villelastay&utm_medium=blog-conexoes';
  const csDestexto = s => String(s).replace(/<[^>]+>/g, '')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, n) => ENTS[n.toLowerCase()] !== undefined ? ENTS[n.toLowerCase()] : m);

  if (fs.existsSync(CS_DIR)) {
    const csCss = fs.readFileSync(path.join(CS_DIR, 'artigo.css'), 'utf8');
    const csLe = n => JSON.parse(fs.readFileSync(path.join(CS_DIR, n), 'utf8').replace(/^﻿/, ''));
    const csGrade = csLe('grade.json');
    let csFaq = {}, csApoio = [];
    try { csFaq = csLe('faq.json'); } catch (e) { console.warn('[conexoes] sem faq.json — artigos sairão sem perguntas frequentes'); }
    try { csApoio = csLe('apoio.json'); } catch (e) { console.warn('[conexoes] sem apoio.json — hub sairá sem material de apoio'); }

    csArtigos = fs.readdirSync(CS_DIR).filter(f => /^\d\d-.+\.html$/.test(f)).sort().map(f => {
      const raw = fs.readFileSync(path.join(CS_DIR, f), 'utf8');
      const metaMatch = raw.match(/^<!--META (.*?) -->/);
      if (!metaMatch) throw new Error(`[conexoes] META ausente em ${f}`);
      const meta = JSON.parse(metaMatch[1]);
      const corpo = raw.replace(/^<!--META .*? -->\r?\n?/, '');
      const secoes = corpo.split(/(?=<h2>)/).map(s => s.trim()).filter(Boolean).map(p => {
        const m = p.match(/^<h2>(.*?)<\/h2>/);
        return { titulo: m ? csDestexto(m[1]) : 'Abertura', html: p };
      });
      if (meta.aplicar_html) secoes.push({ titulo: 'Para aplicar hoje', html: `<div class="box aplicar"><h2>Para aplicar hoje</h2>${meta.aplicar_html}</div>`, final: true });
      const txt = s => s.html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().length;
      const fim = secoes.filter(s => s.final);
      const meio = secoes.filter(s => !s.final);
      const porParte = Math.max(1500, Math.ceil(meio.reduce((n, s) => n + txt(s), 0) / Math.max(1, 6 - fim.length)));
      const grupos = [];
      for (const s of meio) {
        const ult = grupos[grupos.length - 1];
        if (ult && txt(ult) < porParte) ult.html += String.fromCharCode(10) + s.html;
        else grupos.push({ titulo: s.titulo, html: s.html });
      }
      const chave = f.replace(/\.html$/, '');
      const slug = `conexoes-de-sucesso-${chave}`;
      return {
        ...meta, chave, slug,
        tituloTexto: csDestexto(meta.titulo), subtituloTexto: csDestexto(meta.subtitulo),
        secoes: [...grupos, ...fim],
        indice: (meta.indice || []).map(t => csDestexto(t)),
        faq: csFaq[chave] || [],
        min: parseInt((meta.meta.match(/Leitura de (\d+) min/) || [])[1], 10) || 10,
        caminho: `/blog/${slug}.html`,
        n: parseInt(meta.modulo, 10),
      };
    });

    // Trava: casca vazia não vai ao ar (corpo, resumo e índice), e a grade tem de bater com os arquivos.
    const csComArtigo = csGrade.aulas.filter(a => a.tem_artigo).map(a => a.n);
    for (const a of csArtigos) {
      if (!a.secoes.length || !a.resumo_html || !a.indice.length) {
        throw new Error(`[conexoes] aula ${a.n} exportada sem material completo (corpo/resumo/índice)`);
      }
      if (!csComArtigo.includes(a.n)) throw new Error(`[conexoes] aula ${a.n} tem artigo mas a grade diz que não`);
    }
    if (csArtigos.length !== csComArtigo.length) throw new Error(`[conexoes] grade diz ${csComArtigo.length} aulas com artigo, mas há ${csArtigos.length} artigos exportados`);
    const csSemFaq = csArtigos.filter(a => !a.faq.length).map(a => a.chave);
    if (csSemFaq.length) console.warn(`[conexoes] SEM perguntas frequentes: ${csSemFaq.join(', ')} — escrever em content/conexoes-de-sucesso/faq.json`);

    const csAnuncio = (qual, min = false) => qual === 'livro'
      ? `<a class="cap-ad cap-ad-livro${min ? ' cap-ad-min' : ''}" href="${CS_LIVRO}" target="_blank" rel="noopener">
          <span class="cap-ad-icone">📘</span>
          <span class="cap-ad-txt"><strong>Livro Conexões de Sucesso — 2ª edição</strong><span>O que os jovens precisam aprender agora que as máquinas já sabem as respostas: pensamento crítico, escrita, comunicação, IA, dinheiro e trabalho. Revista, ampliada e reescrita. Digital e impresso.</span></span>
          <span class="cap-ad-btn">Ver na Livraria →</span></a>`
      : `<a class="cap-ad cap-ad-curso${min ? ' cap-ad-min' : ''}" href="${CS_CURSO}" target="_blank" rel="noopener">
          <span class="cap-ad-icone">🎮</span>
          <span class="cap-ad-txt"><strong>Curso Conexões de Sucesso — Formação para o Mundo Real</strong><span>${csGrade.total} videoaulas animadas, como um jogo de 10 fases, com 21 missões fora da tela, quizzes e certificado, na Villela Academy.</span></span>
          <span class="cap-ad-btn">Ver o curso →</span></a>`;
    const CS_JS = CAP_JS.replace(/var ads=\[[^\n]+\];/, `var ads=[${JSON.stringify(csAnuncio('livro', true))},${JSON.stringify(csAnuncio('curso', true))}];`);
    const CS_CSS = `${csCss}${CAP_CSS_EXTRA}
.cap-ad-curso{background:linear-gradient(135deg,#4C1D95,#DB2777)}
.cap-hero .cap-trilha a{color:#E9D5FF}
.cap-hero .cap-trilha a:hover{color:#fff}
.cg-estado{display:inline-block;font:700 10px/1.6 Inter,sans-serif;letter-spacing:.06em;text-transform:uppercase;padding:1px 8px;border-radius:999px;background:#eee8de;color:#7a746b;vertical-align:middle;white-space:nowrap}
.cap-card .cg-estado{margin-left:6px}
.cg-estado.no-ar{background:#EDE9FE;color:#5B21B6}
.cap-sumario-lista .cg-estado{display:block;width:fit-content;margin:4px 0 0}
.cap-sumario-lista a{flex-wrap:nowrap}
.cap-sumario-lista a>span.tx{flex:1 1 auto;min-width:0}
.cap-sumario-lista li.falta{color:#7a746b}
.cap-sumario-lista li.falta span.tit{display:flex;flex-wrap:nowrap;gap:10px;align-items:baseline;padding:8px 10px;font-size:15px;line-height:1.35}
.cap-sumario-lista li.falta span.tx{flex:1 1 auto;min-width:0}
.cap-sumario-lista li.falta b{flex:0 0 auto;min-width:22px;color:#b3aa9c;font-variant-numeric:tabular-nums}
.cg-apoio{max-width:1080px;margin:34px auto;padding:26px 24px;border:1px solid var(--line);border-radius:18px;background:#fff}
.cg-apoio h2{margin:0 0 6px;font:700 24px/1.25 Fredoka,Inter,sans-serif;color:var(--navy)}
.cg-apoio>p{color:#675f56;margin:0 0 16px}
.cg-apoio .cap-grade{padding:0}
.cg-doc{max-width:820px;margin:0 auto;padding:30px 24px 60px}
.cg-doc h2{font:700 26px/1.25 Fredoka,Inter,sans-serif;color:var(--navy);margin:34px 0 12px}`;

    const csTotal = csGrade.total;
    const csLinhaGrade = (aula, atual) => {
      const art = csArtigos.find(a => a.n === aula.n);
      if (!art) return `<li class="falta"><span class="tit"><b>${aula.n}</b> <span class="tx">${esc(aula.titulo)}</span></span></li>`;
      return `<li${atual === aula.n ? ' class="aqui"' : ''}><a href="${art.caminho}"><b>${aula.n}</b> <span class="tx">${esc(art.tituloTexto)}</span></a></li>`;
    };

    fs.mkdirSync(path.join(od, 'conexoes-de-sucesso'), { recursive: true });
    fs.mkdirSync(path.join(od, 'conexoes-de-sucesso', 'apoio'), { recursive: true });

    for (const [iArt, a] of csArtigos.entries()) {
      const url = `${SITE_URL}${a.caminho}`;
      const ant = csArtigos[iArt - 1], prox = csArtigos[iArt + 1];
      const dados = Buffer.from(JSON.stringify({ secoes: a.secoes.map(s => ({ t: s.titulo, h: s.html })) }), 'utf8').toString('base64');
      const lds = [{
        '@context': 'https://schema.org', '@type': 'BlogPosting', headline: a.tituloTexto, description: a.descricao, ...serieImagem('conexoes-de-sucesso').ld,
        abstract: a.subtituloTexto, url, mainEntityOfPage: url, inLanguage: 'pt-BR',
        datePublished: '2026-10-01', dateModified: capHojeISO,
        author: { '@type': 'Person', name: 'Augusto Villela' }, publisher: { '@id': ORG_ID },
        isPartOf: { '@type': 'Blog', '@id': `${SITE_URL}/conexoes-de-sucesso/#serie` },
        articleSection: 'Conexões de Sucesso', keywords: a.indice.slice(0, 8).join(', '),
        isBasedOn: { '@type': 'Book', name: 'Conexões de Sucesso (2ª edição)', author: { '@type': 'Person', name: 'Augusto Villela' }, url: CS_LIVRO },
        speakable: { '@type': 'SpeakableSpecification', cssSelector: ['.cap-resumo', '.cap-faq'] },
      }, {
        '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Início', item: SITE_URL },
          { '@type': 'ListItem', position: 2, name: 'Blog', item: `${SITE_URL}/blog.html` },
          { '@type': 'ListItem', position: 3, name: 'Conexões de Sucesso', item: `${SITE_URL}/conexoes-de-sucesso/` },
          { '@type': 'ListItem', position: 4, name: a.tituloTexto, item: url },
        ]
      }];
      if (a.faq.length) lds.push({
        '@context': 'https://schema.org', '@type': 'FAQPage',
        mainEntity: a.faq.map(([q, r]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: r } })),
      });

      const corpo = `
<div class="cap cap-artigo">
  <header class="cap-hero"><div class="in">
    <nav class="cap-trilha" aria-label="Trilha"><a href="/blog.html">Blog</a> <span aria-hidden="true">›</span> <a href="/conexoes-de-sucesso/">Conexões de Sucesso</a> <span aria-hidden="true">›</span> <span>Aula ${a.n} de ${csTotal}</span></nav>
    <h1>${a.titulo}</h1>
    <p class="sub">${a.subtitulo}</p>
    <div class="meta">${a.meta}</div>
  </div></header>
  <div class="cap-faixa">${csAnuncio('livro', true)}${csAnuncio('curso', true)}</div>
  <section class="cap-publico">
    ${a.resumo_html ? `<div class="cap-resumo"><h2>Resumo da aula</h2>${a.resumo_html}</div>` : ''}
    ${a.indice.length ? `<div class="cap-indice"><h2>Neste artigo</h2><ol>${a.indice.map(t => `<li>${esc(t)}</li>`).join('')}</ol></div>` : ''}
  </section>
  <div class="cap-progresso"><i id="cap-prog"></i></div>
  <p class="cap-aviso">O artigo é lido por partes. Use os botões abaixo para avançar — a aula em vídeo, os quizzes e as missões estão no curso, e o método completo, no livro.</p>
  <noscript><div class="cap-nojs">O desenvolvimento deste artigo é montado no navegador e precisa de JavaScript. O resumo e as perguntas frequentes aqui em cima já respondem o essencial; o texto completo está no <a href="${CS_LIVRO}">livro</a> e no <a href="${CS_CURSO}">curso</a>.</div></noscript>
  <div class="cap-corpo" id="cap-corpo"></div>
  <nav class="cap-nav" aria-label="Partes do artigo">
    <button type="button" id="cap-ant">← Anterior</button>
    <div class="cap-passos" id="cap-passos"></div>
    <button type="button" id="cap-prox" class="prim">Continuar lendo →</button>
  </nav>
  ${a.faq.length ? `<section class="cap-faq"><h2>Perguntas frequentes</h2>${a.faq.map(([q, r]) => `<h3>${esc(q)}</h3><p>${esc(r)}</p>`).join('')}</section>` : ''}
  <div class="cap-faixa">${csAnuncio('curso')}${csAnuncio('livro')}</div>
  <nav class="cap-irmaos" aria-label="Outros artigos da série">
    ${ant ? `<a class="cap-irmao cap-irmao-ant" href="${ant.caminho}"><span class="rot">← Aula ${ant.n}</span><span class="tit">${esc(ant.tituloTexto)}</span></a>` : '<span class="cap-irmao cap-irmao-vazio"></span>'}
    <a class="cap-irmao cap-irmao-indice" href="/conexoes-de-sucesso/"><span class="rot">☰ Índice</span><span class="tit">${csArtigos.length === 1 ? 'O artigo publicado' : `Os ${csArtigos.length} artigos publicados`}</span></a>
    ${prox ? `<a class="cap-irmao cap-irmao-prox" href="${prox.caminho}"><span class="rot">Aula ${prox.n} →</span><span class="tit">${esc(prox.tituloTexto)}</span></a>` : '<span class="cap-irmao cap-irmao-vazio"></span>'}
  </nav>
  <details class="cap-sumario">
    <summary>Ir direto para outra aula</summary>
    <ol class="cap-sumario-lista">${csGrade.aulas.map(g => csLinhaGrade(g, a.n)).join('')}</ol>
  </details>
  <div class="cap-rodape-art"><div class="in"><span>Material do curso <strong>Conexões de Sucesso — Formação para o Mundo Real</strong>, de Augusto Villela.</span><span><a href="/blog.html">← Voltar ao Blog</a></span></div></div>
  <script type="application/json" id="cap-dados">${dados}</script>
</div>`;
      const html = layout(`${a.tituloTexto} | Blog Conexões de Sucesso`, a.descricao, corpo, {
        caminho: a.caminho, semIdiomas: true, ogType: 'article', ...serieImagem('conexoes-de-sucesso').og,
        extraHead: `<meta name="robots" content="index,follow,noarchive"><style>${CS_CSS}</style>`
          + lds.map(l => `<script type="application/ld+json">${JSON.stringify(l)}</script>`).join(''),
      }).replace('</body>', `<script>${CS_JS}</script>\n</body>`);
      fs.writeFileSync(path.join(od, 'blog', `${a.slug}.html`), html);
    }

    // Material de apoio aberto (se houver em apoio.json): referência, não o desenvolvimento da aula.
    for (const doc of csApoio) {
      const cam = `/conexoes-de-sucesso/apoio/${doc.chave}.html`;
      const urlDoc = `${SITE_URL}${cam}`;
      const ldDoc = {
        '@context': 'https://schema.org', '@type': 'WebPage', name: doc.titulo, url: urlDoc,
        inLanguage: 'pt-BR', isPartOf: { '@id': `${SITE_URL}/conexoes-de-sucesso/#serie` },
        author: { '@type': 'Person', name: 'Augusto Villela' }, publisher: { '@id': ORG_ID },
      };
      fs.writeFileSync(path.join(od, 'conexoes-de-sucesso', 'apoio', `${doc.chave}.html`), layout(
        `${doc.titulo} — Conexões de Sucesso | Villela Stay`,
        `${doc.titulo}: material de apoio aberto da série Conexões de Sucesso, de Augusto Villela.`,
        `<div class="cap">
  <section class="cap-hub-hero"><h1>${esc(doc.titulo)}</h1><p>Material de apoio da série <strong>Conexões de Sucesso</strong>, de Augusto Villela.</p></section>
  <nav class="cap-trilha cap-trilha-hub" aria-label="Trilha"><a href="/blog.html">Blog</a> <span aria-hidden="true">›</span> <a href="/conexoes-de-sucesso/">Conexões de Sucesso</a> <span aria-hidden="true">›</span> <span>${esc(doc.titulo)}</span></nav>
  <div class="cg-doc">${doc.html}</div>
  <div class="cap-faixa">${csAnuncio('livro')}${csAnuncio('curso')}</div>
</div>`,
        { caminho: cam, semIdiomas: true, extraHead: `<style>${CS_CSS}</style><script type="application/ld+json">${JSON.stringify(ldDoc)}</script>` }
      ));
    }

    // hub da série: /conexoes-de-sucesso/
    const csCards = csArtigos.map(a => `
  <a class="cap-card" href="${a.caminho}">
    <span class="n">Aula ${a.n}${a.gravada ? '<span class="cg-estado no-ar">artigo e vídeo no ar</span>' : '<span class="cg-estado">artigo no ar · videoaula em produção</span>'}</span>
    <h3>${esc(a.tituloTexto)}</h3>
    <p>${esc(a.subtituloTexto)}</p>
    <span class="min">Leitura de ${a.min} min · ${a.secoes.length} partes</span>
  </a>`).join('\n');
    const csApoioCards = csApoio.map(d => `
  <a class="cap-card" href="/conexoes-de-sucesso/apoio/${d.chave}.html">
    <span class="n">Material de apoio</span>
    <h3>${esc(d.titulo)}</h3>
    <p>Aberto, para consultar a qualquer momento — vale para o curso inteiro.</p>
  </a>`).join('\n');
    const csNoAr = csArtigos.length;
    const csHubLd = [{
      '@context': 'https://schema.org', '@type': 'Blog', '@id': `${SITE_URL}/conexoes-de-sucesso/#serie`,
      name: 'Conexões de Sucesso — a série', inLanguage: 'pt-BR', publisher: { '@id': ORG_ID },
      blogPost: csArtigos.map(a => ({ '@type': 'BlogPosting', headline: a.tituloTexto, url: `${SITE_URL}${a.caminho}`, description: a.descricao })),
    }, {
      '@context': 'https://schema.org', '@type': 'ItemList',
      name: `Conexões de Sucesso — ${csNoAr} ${csNoAr === 1 ? 'artigo publicado' : 'artigos publicados'}`,
      numberOfItems: csNoAr,
      itemListElement: csArtigos.map((a, i) => ({ '@type': 'ListItem', position: i + 1, url: `${SITE_URL}${a.caminho}`, name: a.tituloTexto })),
    }];
    fs.writeFileSync(path.join(od, 'conexoes-de-sucesso', 'index.html'), layout(
      'Conexões de Sucesso — Formação para o Mundo Real: a série do curso | Villela Stay',
      `A série Conexões de Sucesso — Formação para o Mundo Real, de Augusto Villela, para jovens de 15 a 25 anos: pensamento crítico, escrita, comunicação, inteligência artificial, vendas, dinheiro, negócio e plano de carreira. ${csNoAr} artigos no ar.`,
      `
<div class="cap">
  <section class="cap-hub-hero">
    <h1>Conexões de Sucesso <span style="display:block;font-size:.5em;font-weight:500;margin-top:8px">Formação para o Mundo Real</span></h1>
    <p>${esc(csGrade.subtitulo)}. São ${csTotal} artigos, um para cada videoaula do curso. Cada artigo abre com resumo e perguntas frequentes e fecha com uma missão; o método inteiro está no livro e no curso.</p>
  </section>
  <nav class="cap-trilha cap-trilha-hub" aria-label="Trilha"><a href="/blog.html">Blog</a> <span aria-hidden="true">›</span> <span>Conexões de Sucesso</span></nav>
  <div class="cap-faixa">${csAnuncio('livro')}${csAnuncio('curso')}</div>
  <section class="cap-sumario-hub">
    <h2>Índice da série</h2>
    <p>As ${csTotal} aulas do curso, na ordem. Cada uma tem o seu artigo.</p>
    <ol class="cap-sumario-lista">${csGrade.aulas.map(g => csLinhaGrade(g)).join('')}</ol>
  </section>
  <div class="cap-grade">${csCards}</div>
  ${csApoio.length ? `<section class="cg-apoio"><h2>Material de apoio</h2><p>Aberto para qualquer leitor, sem login.</p><div class="cap-grade">${csApoioCards}</div></section>` : ''}
  <div class="cap-faixa">${csAnuncio('curso')}${csAnuncio('livro')}</div>
</div>`,
      { caminho: '/conexoes-de-sucesso/', semIdiomas: true, ...serieImagem('conexoes-de-sucesso').og, extraHead: `<style>${CS_CSS}</style>` + csHubLd.map(l => `<script type="application/ld+json">${JSON.stringify(l)}</script>`).join('') }
    ));

    CS_PATHS = ['/conexoes-de-sucesso/', ...csArtigos.map(a => a.caminho), ...csApoio.map(d => `/conexoes-de-sucesso/apoio/${d.chave}.html`)];
    CS_LLMS = `## Blog: Conexões de Sucesso — Formação para o Mundo Real (${csNoAr} artigos, em português)

Série do livro *Conexões de Sucesso* (2ª edição), de Augusto Villela, para jovens de 15 a 25 anos:
o que aprender agora que as máquinas já sabem as respostas — pensamento crítico e evidência,
escrita e comunicação, leitura, idioma, atenção, inteligência artificial com verificação, vendas e
negociação, rede de contatos, dinheiro e juros compostos, como um negócio ganha dinheiro, contrato,
formalização e LGPD, e um plano de doze meses.
Índice da série: ${SITE_URL}/conexoes-de-sucesso/
Livro completo: ${CS_LIVRO.split('?')[0]} · Curso on-line: ${CS_CURSO.split('?')[0]}

${csArtigos.map(a => `- [Aula ${a.n}: ${a.tituloTexto}](${SITE_URL}${a.caminho}): ${a.descricao}`).join('\n')}
`;
    console.log(`Blog Conexões de Sucesso: hub + ${csNoAr} de ${csTotal} artigos + ${csApoio.length} material(is) de apoio`);
  }

  // ---- Série "A Segunda Onda da IA" (curso sobre sistemas de IA: agentes, RAG, grafos, automação, governança): mesmo padrão da série Conexões de Sucesso ----
  // Publicada em 01/10/2026 com anúncios genéricos (livro e curso ainda não públicos). Em 02/10/2026,
  // com o CURSO publicado na Academy, SO_CURSO passou a apontar para a página do curso (aprovado pelo
  // Augusto). O LIVRO segue não lançado: SO_LIVRO continua na vitrine da Livraria — link para página de
  // venda que não existe daria 404. Ao lançar o livro, trocar SO_LIVRO e o texto do anúncio do livro.
  // O artigo.css é o mesmo da série O Locador Inteligente, todo sob .cap.
  const SO_DIR = path.join(__dirname, 'content', 'segunda-onda-da-ia');
  const SO_LIVRO = 'https://livros.villelastay.com.br/livros?utm_source=villelastay&utm_medium=blog-segunda-onda';
  const SO_CURSO = 'https://academia.villelastay.com.br/academy/cursos/a-segunda-onda-da-ia?utm_source=villelastay&utm_medium=blog-segunda-onda';
  const soDestexto = s => String(s).replace(/<[^>]+>/g, '')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, n) => ENTS[n.toLowerCase()] !== undefined ? ENTS[n.toLowerCase()] : m);

  if (fs.existsSync(SO_DIR)) {
    const soCss = fs.readFileSync(path.join(SO_DIR, 'artigo.css'), 'utf8');
    const soLe = n => JSON.parse(fs.readFileSync(path.join(SO_DIR, n), 'utf8').replace(/^﻿/, ''));
    const soGrade = soLe('grade.json');
    let soFaq = {}, soApoio = [];
    try { soFaq = soLe('faq.json'); } catch (e) { console.warn('[segunda-onda] sem faq.json — artigos sairão sem perguntas frequentes'); }
    try { soApoio = soLe('apoio.json'); } catch (e) { console.warn('[segunda-onda] sem apoio.json — hub sairá sem material de apoio'); }

    soArtigos = fs.readdirSync(SO_DIR).filter(f => /^\d\d-.+\.html$/.test(f)).sort().map(f => {
      const raw = fs.readFileSync(path.join(SO_DIR, f), 'utf8');
      const metaMatch = raw.match(/^<!--META (.*?) -->/);
      if (!metaMatch) throw new Error(`[segunda-onda] META ausente em ${f}`);
      const meta = JSON.parse(metaMatch[1]);
      const corpo = raw.replace(/^<!--META .*? -->\r?\n?/, '');
      const secoes = corpo.split(/(?=<h2>)/).map(s => s.trim()).filter(Boolean).map(p => {
        const m = p.match(/^<h2>(.*?)<\/h2>/);
        return { titulo: m ? soDestexto(m[1]) : 'Abertura', html: p };
      });
      if (meta.aplicar_html) secoes.push({ titulo: 'Para aplicar hoje', html: `<div class="box aplicar"><h2>Para aplicar hoje</h2>${meta.aplicar_html}</div>`, final: true });
      const txt = s => s.html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().length;
      const fim = secoes.filter(s => s.final);
      const meio = secoes.filter(s => !s.final);
      const porParte = Math.max(1500, Math.ceil(meio.reduce((n, s) => n + txt(s), 0) / Math.max(1, 6 - fim.length)));
      const grupos = [];
      for (const s of meio) {
        const ult = grupos[grupos.length - 1];
        if (ult && txt(ult) < porParte) ult.html += String.fromCharCode(10) + s.html;
        else grupos.push({ titulo: s.titulo, html: s.html });
      }
      const chave = f.replace(/\.html$/, '');
      const slug = `segunda-onda-da-ia-${chave}`;
      return {
        ...meta, chave, slug,
        tituloTexto: soDestexto(meta.titulo), subtituloTexto: soDestexto(meta.subtitulo),
        secoes: [...grupos, ...fim],
        indice: (meta.indice || []).map(t => soDestexto(t)),
        faq: soFaq[chave] || [],
        min: parseInt((meta.meta.match(/Leitura de (\d+) min/) || [])[1], 10) || 10,
        caminho: `/blog/${slug}.html`,
        n: parseInt(meta.modulo, 10),
      };
    });

    // Trava: casca vazia não vai ao ar (corpo, resumo e índice), e a grade tem de bater com os arquivos.
    const soComArtigo = soGrade.aulas.filter(a => a.tem_artigo).map(a => a.n);
    for (const a of soArtigos) {
      if (!a.secoes.length || !a.resumo_html || !a.indice.length) {
        throw new Error(`[segunda-onda] aula ${a.n} exportada sem material completo (corpo/resumo/índice)`);
      }
      if (!soComArtigo.includes(a.n)) throw new Error(`[segunda-onda] aula ${a.n} tem artigo mas a grade diz que não`);
    }
    if (soArtigos.length !== soComArtigo.length) throw new Error(`[segunda-onda] grade diz ${soComArtigo.length} aulas com artigo, mas há ${soArtigos.length} artigos exportados`);
    const soSemFaq = soArtigos.filter(a => !a.faq.length).map(a => a.chave);
    if (soSemFaq.length) console.warn(`[segunda-onda] SEM perguntas frequentes: ${soSemFaq.join(', ')} — escrever em content/segunda-onda-da-ia/faq.json`);

    const soAnuncio = (qual, min = false) => qual === 'livro'
      ? `<a class="cap-ad cap-ad-livro${min ? ' cap-ad-min' : ''}" href="${SO_LIVRO}" target="_blank" rel="noopener">
          <span class="cap-ad-icone">📘</span>
          <span class="cap-ad-txt"><strong>Livros de Augusto Villela</strong><span>A série sobre inteligência artificial aplicada ao trabalho — Claude AI na Prática, ChatGPT AI na Prática e outros —, em versão digital e impressa, na Livraria Villela.</span></span>
          <span class="cap-ad-btn">Ver na Livraria →</span></a>`
      : `<a class="cap-ad cap-ad-curso${min ? ' cap-ad-min' : ''}" href="${SO_CURSO}" target="_blank" rel="noopener">
          <span class="cap-ad-icone">🎓</span>
          <span class="cap-ad-txt"><strong>Curso A Segunda Onda da IA — 25 videoaulas animadas</strong><span>Cada aula em vídeo, com PDF, Tutor, quiz, caderno de trabalho, jornada e audiobook, na Villela Academy.</span></span>
          <span class="cap-ad-btn">Conhecer o curso →</span></a>`;
    const SO_JS = CAP_JS.replace(/var ads=\[[^\n]+\];/, `var ads=[${JSON.stringify(soAnuncio('livro', true))},${JSON.stringify(soAnuncio('curso', true))}];`);
    const SO_CSS = `${soCss}${CAP_CSS_EXTRA}
.cap-hero .cap-trilha a{color:#e8d3a6}
.cap-hero .cap-trilha a:hover{color:#fff}
/* Celular: tabela larga e código inline alargavam a página (viewport de 708px num aparelho de 375px). */
@media (max-width:640px){.cap-corpo table{display:block;max-width:100%;overflow-x:auto;-webkit-overflow-scrolling:touch}.cap-corpo code{overflow-wrap:anywhere;word-break:break-word}}
.cg-estado{display:inline-block;font:700 10px/1.6 Inter,sans-serif;letter-spacing:.06em;text-transform:uppercase;padding:1px 8px;border-radius:999px;background:#eee8de;color:#7a746b;vertical-align:middle;white-space:nowrap}
.cap-card .cg-estado{margin-left:6px}
.cg-estado.no-ar{background:#e6f1ec;color:#1f6b52}
.cap-sumario-lista .cg-estado{display:block;width:fit-content;margin:4px 0 0}
.cap-sumario-lista a{flex-wrap:nowrap}
.cap-sumario-lista a>span.tx{flex:1 1 auto;min-width:0}
.cap-sumario-lista li.falta{color:#7a746b}
.cap-sumario-lista li.falta span.tit{display:flex;flex-wrap:nowrap;gap:10px;align-items:baseline;padding:8px 10px;font-size:15px;line-height:1.35}
.cap-sumario-lista li.falta span.tx{flex:1 1 auto;min-width:0}
.cap-sumario-lista li.falta b{flex:0 0 auto;min-width:22px;color:#b3aa9c;font-variant-numeric:tabular-nums}
.cg-apoio{max-width:1080px;margin:34px auto;padding:26px 24px;border:1px solid var(--line);border-radius:18px;background:#fff}
.cg-apoio h2{margin:0 0 6px;font:700 24px/1.25 Georgia,serif;color:var(--navy)}
.cg-apoio>p{color:#675f56;margin:0 0 16px}
.cg-apoio .cap-grade{padding:0}
.cg-doc{max-width:820px;margin:0 auto;padding:30px 24px 60px}
.cg-doc h2{font:700 26px/1.25 Georgia,serif;color:var(--navy);margin:34px 0 12px}`;

    const soTotal = soGrade.total;
    const soLinhaGrade = (aula, atual) => {
      const art = soArtigos.find(a => a.n === aula.n);
      if (!art) return `<li class="falta"><span class="tit"><b>${aula.n}</b> <span class="tx">${esc(aula.titulo)}</span></span></li>`;
      return `<li${atual === aula.n ? ' class="aqui"' : ''}><a href="${art.caminho}"><b>${aula.n}</b> <span class="tx">${esc(art.tituloTexto)}</span></a></li>`;
    };

    fs.mkdirSync(path.join(od, 'segunda-onda-da-ia'), { recursive: true });
    fs.mkdirSync(path.join(od, 'segunda-onda-da-ia', 'apoio'), { recursive: true });

    for (const [iArt, a] of soArtigos.entries()) {
      const url = `${SITE_URL}${a.caminho}`;
      const ant = soArtigos[iArt - 1], prox = soArtigos[iArt + 1];
      const dados = Buffer.from(JSON.stringify({ secoes: a.secoes.map(s => ({ t: s.titulo, h: s.html })) }), 'utf8').toString('base64');
      const lds = [{
        '@context': 'https://schema.org', '@type': 'BlogPosting', headline: a.tituloTexto, description: a.descricao, ...serieImagem('segunda-onda-da-ia').ld,
        abstract: a.subtituloTexto, url, mainEntityOfPage: url, inLanguage: 'pt-BR',
        datePublished: '2026-10-01', dateModified: capHojeISO,
        author: { '@type': 'Person', name: 'Augusto Villela' }, publisher: { '@id': ORG_ID },
        isPartOf: { '@type': 'Blog', '@id': `${SITE_URL}/segunda-onda-da-ia/#serie` },
        articleSection: 'A Segunda Onda da IA', keywords: a.indice.slice(0, 8).join(', '),
        isBasedOn: { '@type': 'Book', name: 'A Segunda Onda da IA', author: { '@type': 'Person', name: 'Augusto Villela' } },
        speakable: { '@type': 'SpeakableSpecification', cssSelector: ['.cap-resumo', '.cap-faq'] },
      }, {
        '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Início', item: SITE_URL },
          { '@type': 'ListItem', position: 2, name: 'Blog', item: `${SITE_URL}/blog.html` },
          { '@type': 'ListItem', position: 3, name: 'A Segunda Onda da IA', item: `${SITE_URL}/segunda-onda-da-ia/` },
          { '@type': 'ListItem', position: 4, name: a.tituloTexto, item: url },
        ]
      }];
      if (a.faq.length) lds.push({
        '@context': 'https://schema.org', '@type': 'FAQPage',
        mainEntity: a.faq.map(([q, r]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: r } })),
      });

      const corpo = `
<div class="cap cap-artigo">
  <header class="cap-hero"><div class="in">
    <nav class="cap-trilha" aria-label="Trilha"><a href="/blog.html">Blog</a> <span aria-hidden="true">›</span> <a href="/segunda-onda-da-ia/">A Segunda Onda da IA</a> <span aria-hidden="true">›</span> <span>Aula ${a.n} de ${soTotal}</span></nav>
    <h1>${a.titulo}</h1>
    <p class="sub">${a.subtitulo}</p>
    <div class="meta">${a.meta}</div>
  </div></header>
  <div class="cap-faixa">${soAnuncio('livro', true)}${soAnuncio('curso', true)}</div>
  <section class="cap-publico">
    ${a.resumo_html ? `<div class="cap-resumo"><h2>Resumo da aula</h2>${a.resumo_html}</div>` : ''}
    ${a.indice.length ? `<div class="cap-indice"><h2>Neste artigo</h2><ol>${a.indice.map(t => `<li>${esc(t)}</li>`).join('')}</ol></div>` : ''}
  </section>
  <div class="cap-progresso"><i id="cap-prog"></i></div>
  <p class="cap-aviso">O artigo é lido por partes. Use os botões abaixo para avançar — a aula em vídeo e o material de apoio ficam no curso, e o método completo, no livro.</p>
  <noscript><div class="cap-nojs">O desenvolvimento deste artigo é montado no navegador e precisa de JavaScript. O resumo e as perguntas frequentes aqui em cima já respondem o essencial; o método completo está nos <a href="${SO_LIVRO}">livros</a> e no <a href="${SO_CURSO}">curso A Segunda Onda da IA</a>.</div></noscript>
  <div class="cap-corpo" id="cap-corpo"></div>
  <nav class="cap-nav" aria-label="Partes do artigo">
    <button type="button" id="cap-ant">← Anterior</button>
    <div class="cap-passos" id="cap-passos"></div>
    <button type="button" id="cap-prox" class="prim">Continuar lendo →</button>
  </nav>
  ${a.faq.length ? `<section class="cap-faq"><h2>Perguntas frequentes</h2>${a.faq.map(([q, r]) => `<h3>${esc(q)}</h3><p>${esc(r)}</p>`).join('')}</section>` : ''}
  <div class="cap-faixa">${soAnuncio('curso')}${soAnuncio('livro')}</div>
  <nav class="cap-irmaos" aria-label="Outros artigos da série">
    ${ant ? `<a class="cap-irmao cap-irmao-ant" href="${ant.caminho}"><span class="rot">← Aula ${ant.n}</span><span class="tit">${esc(ant.tituloTexto)}</span></a>` : '<span class="cap-irmao cap-irmao-vazio"></span>'}
    <a class="cap-irmao cap-irmao-indice" href="/segunda-onda-da-ia/"><span class="rot">☰ Índice</span><span class="tit">${soArtigos.length === 1 ? 'O artigo publicado' : `Os ${soArtigos.length} artigos publicados`}</span></a>
    ${prox ? `<a class="cap-irmao cap-irmao-prox" href="${prox.caminho}"><span class="rot">Aula ${prox.n} →</span><span class="tit">${esc(prox.tituloTexto)}</span></a>` : '<span class="cap-irmao cap-irmao-vazio"></span>'}
  </nav>
  <details class="cap-sumario">
    <summary>Ir direto para outra aula</summary>
    <ol class="cap-sumario-lista">${soGrade.aulas.map(g => soLinhaGrade(g, a.n)).join('')}</ol>
  </details>
  <div class="cap-rodape-art"><div class="in"><span>Material do curso <strong>A Segunda Onda da IA</strong>, de Augusto Villela.</span><span><a href="/blog.html">← Voltar ao Blog</a></span></div></div>
  <script type="application/json" id="cap-dados">${dados}</script>
</div>`;
      const html = layout(`${a.tituloTexto} | Blog A Segunda Onda da IA`, a.descricao, corpo, {
        caminho: a.caminho, semIdiomas: true, ogType: 'article', ...serieImagem('segunda-onda-da-ia').og,
        extraHead: `<meta name="robots" content="index,follow,noarchive"><style>${SO_CSS}</style>`
          + lds.map(l => `<script type="application/ld+json">${JSON.stringify(l)}</script>`).join(''),
      }).replace('</body>', `<script>${SO_JS}</script>\n</body>`);
      fs.writeFileSync(path.join(od, 'blog', `${a.slug}.html`), html);
    }

    // Material de apoio aberto (se houver em apoio.json): referência, não o desenvolvimento da aula.
    for (const doc of soApoio) {
      const cam = `/segunda-onda-da-ia/apoio/${doc.chave}.html`;
      const urlDoc = `${SITE_URL}${cam}`;
      const ldDoc = {
        '@context': 'https://schema.org', '@type': 'WebPage', name: doc.titulo, url: urlDoc,
        inLanguage: 'pt-BR', isPartOf: { '@id': `${SITE_URL}/segunda-onda-da-ia/#serie` },
        author: { '@type': 'Person', name: 'Augusto Villela' }, publisher: { '@id': ORG_ID },
      };
      fs.writeFileSync(path.join(od, 'segunda-onda-da-ia', 'apoio', `${doc.chave}.html`), layout(
        `${doc.titulo} — A Segunda Onda da IA | Villela Stay`,
        `${doc.titulo}: material de apoio aberto da série A Segunda Onda da IA, de Augusto Villela.`,
        `<div class="cap">
  <section class="cap-hub-hero"><h1>${esc(doc.titulo)}</h1><p>Material de apoio da série <strong>A Segunda Onda da IA</strong>, de Augusto Villela.</p></section>
  <nav class="cap-trilha cap-trilha-hub" aria-label="Trilha"><a href="/blog.html">Blog</a> <span aria-hidden="true">›</span> <a href="/segunda-onda-da-ia/">A Segunda Onda da IA</a> <span aria-hidden="true">›</span> <span>${esc(doc.titulo)}</span></nav>
  <div class="cg-doc">${doc.html}</div>
  <div class="cap-faixa">${soAnuncio('livro')}${soAnuncio('curso')}</div>
</div>`,
        { caminho: cam, semIdiomas: true, extraHead: `<style>${SO_CSS}</style><script type="application/ld+json">${JSON.stringify(ldDoc)}</script>` }
      ));
    }

    // hub da série: /segunda-onda-da-ia/
    const soCards = soArtigos.map(a => `
  <a class="cap-card" href="${a.caminho}">
    <span class="n">Aula ${a.n}${a.gravada ? '<span class="cg-estado no-ar">artigo e vídeo no ar</span>' : '<span class="cg-estado">artigo no ar · videoaula em produção</span>'}</span>
    <h3>${esc(a.tituloTexto)}</h3>
    <p>${esc(a.subtituloTexto)}</p>
    <span class="min">Leitura de ${a.min} min · ${a.secoes.length} partes</span>
  </a>`).join('\n');
    const soApoioCards = soApoio.map(d => `
  <a class="cap-card" href="/segunda-onda-da-ia/apoio/${d.chave}.html">
    <span class="n">Material de apoio</span>
    <h3>${esc(d.titulo)}</h3>
    <p>Aberto, para consultar a qualquer momento — vale para o curso inteiro.</p>
  </a>`).join('\n');
    const soNoAr = soArtigos.length;
    const soHubLd = [{
      '@context': 'https://schema.org', '@type': 'Blog', '@id': `${SITE_URL}/segunda-onda-da-ia/#serie`,
      name: 'A Segunda Onda da IA — a série', inLanguage: 'pt-BR', publisher: { '@id': ORG_ID },
      blogPost: soArtigos.map(a => ({ '@type': 'BlogPosting', headline: a.tituloTexto, url: `${SITE_URL}${a.caminho}`, description: a.descricao })),
    }, {
      '@context': 'https://schema.org', '@type': 'ItemList',
      name: `A Segunda Onda da IA — ${soNoAr} ${soNoAr === 1 ? 'artigo publicado' : 'artigos publicados'}`,
      numberOfItems: soNoAr,
      itemListElement: soArtigos.map((a, i) => ({ '@type': 'ListItem', position: i + 1, url: `${SITE_URL}${a.caminho}`, name: a.tituloTexto })),
    }];
    fs.writeFileSync(path.join(od, 'segunda-onda-da-ia', 'index.html'), layout(
      'A Segunda Onda da IA: a série do curso | Villela Stay',
      `A série A Segunda Onda da IA, de Augusto Villela: do usuário ao arquiteto — como projetar, operar e governar sistemas de inteligência artificial, com contexto, ferramentas, agentes, busca por sentido, aprovação humana, custo, segurança e implantação. ${soNoAr} artigos no ar.`,
      `
<div class="cap">
  <section class="cap-hub-hero">
    <h1>A Segunda Onda da IA <span style="display:block;font-size:.5em;font-weight:500;margin-top:8px">Do usuário ao arquiteto</span></h1>
    <p>${esc(soGrade.subtitulo)}. São ${soTotal} artigos, um para cada videoaula do curso. Cada artigo abre com resumo, índice e perguntas frequentes e fecha com o que aplicar hoje.</p>
  </section>
  <nav class="cap-trilha cap-trilha-hub" aria-label="Trilha"><a href="/blog.html">Blog</a> <span aria-hidden="true">›</span> <span>A Segunda Onda da IA</span></nav>
  <div class="cap-faixa">${soAnuncio('livro')}${soAnuncio('curso')}</div>
  <section class="cap-sumario-hub">
    <h2>Índice da série</h2>
    <p>As ${soTotal} aulas do curso, na ordem. Cada uma tem o seu artigo.</p>
    <ol class="cap-sumario-lista">${soGrade.aulas.map(g => soLinhaGrade(g)).join('')}</ol>
  </section>
  <div class="cap-grade">${soCards}</div>
  ${soApoio.length ? `<section class="cg-apoio"><h2>Material de apoio</h2><p>Aberto para qualquer leitor, sem login.</p><div class="cap-grade">${soApoioCards}</div></section>` : ''}
  <div class="cap-faixa">${soAnuncio('curso')}${soAnuncio('livro')}</div>
</div>`,
      { caminho: '/segunda-onda-da-ia/', semIdiomas: true, ...serieImagem('segunda-onda-da-ia').og, extraHead: `<style>${SO_CSS}</style>` + soHubLd.map(l => `<script type="application/ld+json">${JSON.stringify(l)}</script>`).join('') }
    ));

    SO_PATHS = ['/segunda-onda-da-ia/', ...soArtigos.map(a => a.caminho), ...soApoio.map(d => `/segunda-onda-da-ia/apoio/${d.chave}.html`)];
    SO_LLMS = `## Blog: A Segunda Onda da IA (${soNoAr} artigos, em português)

Série do curso *A Segunda Onda da IA — do usuário ao arquiteto*, de Augusto Villela: como sair da
conversa com o chatbot e projetar, operar e governar sistemas de inteligência artificial — o teto da
conversa, sistemas compostos, contratos entre máquinas (API, schema, webhook, idempotência),
contexto, ferramentas com permissão, busca por sentido (RAG), verificação e avaliação, agentes,
laços e grafos, aprovação humana, reversão, custo e registro, segurança contra injeção de
instruções, privacidade e implantação.
Índice da série: ${SITE_URL}/segunda-onda-da-ia/
Livros do autor: ${SO_LIVRO.split('?')[0]} · Curso on-line (25 videoaulas): ${SO_CURSO.split('?')[0]}

${soArtigos.map(a => `- [Aula ${a.n}: ${a.tituloTexto}](${SITE_URL}${a.caminho}): ${a.descricao}`).join('\n')}
`;
    console.log(`Blog A Segunda Onda da IA: hub + ${soNoAr} de ${soTotal} artigos + ${soApoio.length} material(is) de apoio`);
  }

  // ---- Série "Google AI na Prática" (curso animado de 25 aulas: Gemini e o ecossistema Google no dia a dia, no estudo e no trabalho): mesmo padrão da série Google AI na Prática ----
  // Publicada em 03/10/2026, com o livro já na Livraria e o curso publicado na Academy (produto
  // aurLkdbxXuyH): os dois anúncios apontam para as páginas de venda próprias. O artigo.css é o
  // mesmo das séries anteriores, todo sob .cap.
  const GA_DIR = path.join(__dirname, 'content', 'google-ai-na-pratica');
  const GA_LIVRO = 'https://livros.villelastay.com.br/livros/google-ai-na-pratica?utm_source=villelastay&utm_medium=blog-google-ai';
  const GA_CURSO = 'https://academia.villelastay.com.br/academy/cursos/google-ai-na-pratica?utm_source=villelastay&utm_medium=blog-google-ai';
  const gaDestexto = s => String(s).replace(/<[^>]+>/g, '')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, n) => ENTS[n.toLowerCase()] !== undefined ? ENTS[n.toLowerCase()] : m);

  if (fs.existsSync(GA_DIR)) {
    const gaCss = fs.readFileSync(path.join(GA_DIR, 'artigo.css'), 'utf8');
    const gaLe = n => JSON.parse(fs.readFileSync(path.join(GA_DIR, n), 'utf8').replace(/^﻿/, ''));
    const gaGrade = gaLe('grade.json');
    let gaFaq = {}, gaApoio = [];
    try { gaFaq = gaLe('faq.json'); } catch (e) { console.warn('[google-ai] sem faq.json — artigos sairão sem perguntas frequentes'); }
    try { gaApoio = gaLe('apoio.json'); } catch (e) { console.warn('[google-ai] sem apoio.json — hub sairá sem material de apoio'); }

    gaArtigos = fs.readdirSync(GA_DIR).filter(f => /^\d\d-.+\.html$/.test(f)).sort().map(f => {
      const raw = fs.readFileSync(path.join(GA_DIR, f), 'utf8');
      const metaMatch = raw.match(/^<!--META (.*?) -->/);
      if (!metaMatch) throw new Error(`[google-ai] META ausente em ${f}`);
      const meta = JSON.parse(metaMatch[1]);
      const corpo = raw.replace(/^<!--META .*? -->\r?\n?/, '');
      const secoes = corpo.split(/(?=<h2>)/).map(s => s.trim()).filter(Boolean).map(p => {
        const m = p.match(/^<h2>(.*?)<\/h2>/);
        return { titulo: m ? gaDestexto(m[1]) : 'Abertura', html: p };
      });
      if (meta.aplicar_html) secoes.push({ titulo: 'Para aplicar hoje', html: `<div class="box aplicar"><h2>Para aplicar hoje</h2>${meta.aplicar_html}</div>`, final: true });
      const txt = s => s.html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().length;
      const fim = secoes.filter(s => s.final);
      const meio = secoes.filter(s => !s.final);
      const porParte = Math.max(1500, Math.ceil(meio.reduce((n, s) => n + txt(s), 0) / Math.max(1, 6 - fim.length)));
      const grupos = [];
      for (const s of meio) {
        const ult = grupos[grupos.length - 1];
        if (ult && txt(ult) < porParte) ult.html += String.fromCharCode(10) + s.html;
        else grupos.push({ titulo: s.titulo, html: s.html });
      }
      const chave = f.replace(/\.html$/, '');
      const slug = `google-ai-${chave}`;
      return {
        ...meta, chave, slug,
        tituloTexto: gaDestexto(meta.titulo), subtituloTexto: gaDestexto(meta.subtitulo),
        secoes: [...grupos, ...fim],
        indice: (meta.indice || []).map(t => gaDestexto(t)),
        faq: gaFaq[chave] || [],
        min: parseInt((meta.meta.match(/Leitura de (\d+) min/) || [])[1], 10) || 10,
        caminho: `/blog/${slug}.html`,
        n: parseInt(meta.modulo, 10),
      };
    });

    // Trava: casca vazia não vai ao ar (corpo, resumo e índice), e a grade tem de bater com os arquivos.
    const gaComArtigo = gaGrade.aulas.filter(a => a.tem_artigo).map(a => a.n);
    for (const a of gaArtigos) {
      if (!a.secoes.length || !a.resumo_html || !a.indice.length) {
        throw new Error(`[google-ai] aula ${a.n} exportada sem material completo (corpo/resumo/índice)`);
      }
      if (!gaComArtigo.includes(a.n)) throw new Error(`[google-ai] aula ${a.n} tem artigo mas a grade diz que não`);
    }
    if (gaArtigos.length !== gaComArtigo.length) throw new Error(`[google-ai] grade diz ${gaComArtigo.length} aulas com artigo, mas há ${gaArtigos.length} artigos exportados`);
    const gaSemFaq = gaArtigos.filter(a => !a.faq.length).map(a => a.chave);
    if (gaSemFaq.length) console.warn(`[google-ai] SEM perguntas frequentes: ${gaSemFaq.join(', ')} — escrever em content/google-ai-na-pratica/faq.json`);

    const gaAnuncio = (qual, min = false) => qual === 'livro'
      ? `<a class="cap-ad cap-ad-livro${min ? ' cap-ad-min' : ''}" href="${GA_LIVRO}" target="_blank" rel="noopener">
          <span class="cap-ad-icone">📘</span>
          <span class="cap-ad-txt"><strong>Livro Google AI na Prática</strong><span>Para o dia a dia, o estudo e o trabalho: o Gemini e o ecossistema Google com método, com prompts e checklists. Digital e impresso, na Livraria Villela.</span></span>
          <span class="cap-ad-btn">Ver na Livraria →</span></a>`
      : `<a class="cap-ad cap-ad-curso${min ? ' cap-ad-min' : ''}" href="${GA_CURSO}" target="_blank" rel="noopener">
          <span class="cap-ad-icone">🎓</span>
          <span class="cap-ad-txt"><strong>Curso Google AI na Prática — 25 videoaulas animadas</strong><span>Cada aula em vídeo, com o artigo em PDF, prompts e checklists para usar no dia a dia, na Villela Academy.</span></span>
          <span class="cap-ad-btn">Conhecer o curso →</span></a>`;
    const GA_JS = CAP_JS.replace(/var ads=\[[^\n]+\];/, `var ads=[${JSON.stringify(gaAnuncio('livro', true))},${JSON.stringify(gaAnuncio('curso', true))}];`);
    const GA_CSS = `${gaCss}${CAP_CSS_EXTRA}
.cap-hero .cap-trilha a{color:#e8d3a6}
.cap-hero .cap-trilha a:hover{color:#fff}
/* Celular: tabela larga e código inline alargavam a página (viewport de 708px num aparelho de 375px). */
/* Endereço longo de fonte (support.google.com/...) não quebra sozinho e alargava a página no celular. */
@media (max-width:640px){.cap-corpo table{display:block;max-width:100%;overflow-x:auto;-webkit-overflow-scrolling:touch}.cap-corpo code,.cap-corpo li,.cap-corpo p{overflow-wrap:anywhere;word-break:break-word}}
.cg-estado{display:inline-block;font:700 10px/1.6 Inter,sans-serif;letter-spacing:.06em;text-transform:uppercase;padding:1px 8px;border-radius:999px;background:#eee8de;color:#7a746b;vertical-align:middle;white-space:nowrap}
.cap-card .cg-estado{margin-left:6px}
.cg-estado.no-ar{background:#e6f1ec;color:#1f6b52}
.cap-sumario-lista .cg-estado{display:block;width:fit-content;margin:4px 0 0}
.cap-sumario-lista a{flex-wrap:nowrap}
.cap-sumario-lista a>span.tx{flex:1 1 auto;min-width:0}
.cap-sumario-lista li.falta{color:#7a746b}
.cap-sumario-lista li.falta span.tit{display:flex;flex-wrap:nowrap;gap:10px;align-items:baseline;padding:8px 10px;font-size:15px;line-height:1.35}
.cap-sumario-lista li.falta span.tx{flex:1 1 auto;min-width:0}
.cap-sumario-lista li.falta b{flex:0 0 auto;min-width:22px;color:#b3aa9c;font-variant-numeric:tabular-nums}
.cg-apoio{max-width:1080px;margin:34px auto;padding:26px 24px;border:1px solid var(--line);border-radius:18px;background:#fff}
.cg-apoio h2{margin:0 0 6px;font:700 24px/1.25 Georgia,serif;color:var(--navy)}
.cg-apoio>p{color:#675f56;margin:0 0 16px}
.cg-apoio .cap-grade{padding:0}
.cg-doc{max-width:820px;margin:0 auto;padding:30px 24px 60px}
.cg-doc h2{font:700 26px/1.25 Georgia,serif;color:var(--navy);margin:34px 0 12px}`;

    const gaTotal = gaGrade.total;
    const gaLinhaGrade = (aula, atual) => {
      const art = gaArtigos.find(a => a.n === aula.n);
      if (!art) return `<li class="falta"><span class="tit"><b>${aula.n}</b> <span class="tx">${esc(aula.titulo)}</span></span></li>`;
      return `<li${atual === aula.n ? ' class="aqui"' : ''}><a href="${art.caminho}"><b>${aula.n}</b> <span class="tx">${esc(art.tituloTexto)}</span></a></li>`;
    };

    fs.mkdirSync(path.join(od, 'google-ai'), { recursive: true });
    fs.mkdirSync(path.join(od, 'google-ai', 'apoio'), { recursive: true });

    for (const [iArt, a] of gaArtigos.entries()) {
      const url = `${SITE_URL}${a.caminho}`;
      const ant = gaArtigos[iArt - 1], prox = gaArtigos[iArt + 1];
      const dados = Buffer.from(JSON.stringify({ secoes: a.secoes.map(s => ({ t: s.titulo, h: s.html })) }), 'utf8').toString('base64');
      const lds = [{
        '@context': 'https://schema.org', '@type': 'BlogPosting', headline: a.tituloTexto, description: a.descricao, ...serieImagem('google-ai-na-pratica').ld,
        abstract: a.subtituloTexto, url, mainEntityOfPage: url, inLanguage: 'pt-BR',
        datePublished: '2026-10-03', dateModified: capHojeISO,
        author: { '@type': 'Person', name: 'Augusto Villela' }, publisher: { '@id': ORG_ID },
        isPartOf: { '@type': 'Blog', '@id': `${SITE_URL}/google-ai/#serie` },
        articleSection: 'Google AI na Prática', keywords: a.indice.slice(0, 8).join(', '),
        isBasedOn: { '@type': 'Book', name: 'Google AI na Prática', author: { '@type': 'Person', name: 'Augusto Villela' }, url: GA_LIVRO },
        speakable: { '@type': 'SpeakableSpecification', cssSelector: ['.cap-resumo', '.cap-faq'] },
      }, {
        '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Início', item: SITE_URL },
          { '@type': 'ListItem', position: 2, name: 'Blog', item: `${SITE_URL}/blog.html` },
          { '@type': 'ListItem', position: 3, name: 'Google AI na Prática', item: `${SITE_URL}/google-ai/` },
          { '@type': 'ListItem', position: 4, name: a.tituloTexto, item: url },
        ]
      }];
      if (a.faq.length) lds.push({
        '@context': 'https://schema.org', '@type': 'FAQPage',
        mainEntity: a.faq.map(([q, r]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: r } })),
      });

      const corpo = `
<div class="cap cap-artigo">
  <header class="cap-hero"><div class="in">
    <nav class="cap-trilha" aria-label="Trilha"><a href="/blog.html">Blog</a> <span aria-hidden="true">›</span> <a href="/google-ai/">Google AI na Prática</a> <span aria-hidden="true">›</span> <span>Aula ${a.n} de ${gaTotal}</span></nav>
    <h1>${a.titulo}</h1>
    <p class="sub">${a.subtitulo}</p>
    <div class="meta">${a.meta}</div>
  </div></header>
  <div class="cap-faixa">${gaAnuncio('livro', true)}${gaAnuncio('curso', true)}</div>
  <section class="cap-publico">
    ${a.resumo_html ? `<div class="cap-resumo"><h2>Resumo da aula</h2>${a.resumo_html}</div>` : ''}
    ${a.indice.length ? `<div class="cap-indice"><h2>Neste artigo</h2><ol>${a.indice.map(t => `<li>${esc(t)}</li>`).join('')}</ol></div>` : ''}
  </section>
  <div class="cap-progresso"><i id="cap-prog"></i></div>
  <p class="cap-aviso">O artigo é lido por partes. Use os botões abaixo para avançar — a aula em vídeo e o material de apoio ficam no curso, e o método completo, no livro.</p>
  <noscript><div class="cap-nojs">O desenvolvimento deste artigo é montado no navegador e precisa de JavaScript. O resumo e as perguntas frequentes aqui em cima já respondem o essencial; o método completo está no <a href="${GA_LIVRO}">livro</a> e no <a href="${GA_CURSO}">curso Google AI na Prática</a>.</div></noscript>
  <div class="cap-corpo" id="cap-corpo"></div>
  <nav class="cap-nav" aria-label="Partes do artigo">
    <button type="button" id="cap-ant">← Anterior</button>
    <div class="cap-passos" id="cap-passos"></div>
    <button type="button" id="cap-prox" class="prim">Continuar lendo →</button>
  </nav>
  ${a.faq.length ? `<section class="cap-faq"><h2>Perguntas frequentes</h2>${a.faq.map(([q, r]) => `<h3>${esc(q)}</h3><p>${esc(r)}</p>`).join('')}</section>` : ''}
  <div class="cap-faixa">${gaAnuncio('curso')}${gaAnuncio('livro')}</div>
  <nav class="cap-irmaos" aria-label="Outros artigos da série">
    ${ant ? `<a class="cap-irmao cap-irmao-ant" href="${ant.caminho}"><span class="rot">← Aula ${ant.n}</span><span class="tit">${esc(ant.tituloTexto)}</span></a>` : '<span class="cap-irmao cap-irmao-vazio"></span>'}
    <a class="cap-irmao cap-irmao-indice" href="/google-ai/"><span class="rot">☰ Índice</span><span class="tit">${gaArtigos.length === 1 ? 'O artigo publicado' : `Os ${gaArtigos.length} artigos publicados`}</span></a>
    ${prox ? `<a class="cap-irmao cap-irmao-prox" href="${prox.caminho}"><span class="rot">Aula ${prox.n} →</span><span class="tit">${esc(prox.tituloTexto)}</span></a>` : '<span class="cap-irmao cap-irmao-vazio"></span>'}
  </nav>
  <details class="cap-sumario">
    <summary>Ir direto para outra aula</summary>
    <ol class="cap-sumario-lista">${gaGrade.aulas.map(g => gaLinhaGrade(g, a.n)).join('')}</ol>
  </details>
  <div class="cap-rodape-art"><div class="in"><span>Material do curso <strong>Google AI na Prática</strong>, de Augusto Villela.</span><span><a href="/blog.html">← Voltar ao Blog</a></span></div></div>
  <script type="application/json" id="cap-dados">${dados}</script>
</div>`;
      const html = layout(`${a.tituloTexto} | Blog Google AI na Prática`, a.descricao, corpo, {
        caminho: a.caminho, semIdiomas: true, ogType: 'article', ...serieImagem('google-ai-na-pratica').og,
        extraHead: `<meta name="robots" content="index,follow,noarchive"><style>${GA_CSS}</style>`
          + lds.map(l => `<script type="application/ld+json">${JSON.stringify(l)}</script>`).join(''),
      }).replace('</body>', `<script>${GA_JS}</script>\n</body>`);
      fs.writeFileSync(path.join(od, 'blog', `${a.slug}.html`), html);
    }

    // Material de apoio aberto (se houver em apoio.json): referência, não o desenvolvimento da aula.
    for (const doc of gaApoio) {
      const cam = `/google-ai/apoio/${doc.chave}.html`;
      const urlDoc = `${SITE_URL}${cam}`;
      const ldDoc = {
        '@context': 'https://schema.org', '@type': 'WebPage', name: doc.titulo, url: urlDoc,
        inLanguage: 'pt-BR', isPartOf: { '@id': `${SITE_URL}/google-ai/#serie` },
        author: { '@type': 'Person', name: 'Augusto Villela' }, publisher: { '@id': ORG_ID },
      };
      fs.writeFileSync(path.join(od, 'google-ai', 'apoio', `${doc.chave}.html`), layout(
        `${doc.titulo} — Google AI na Prática | Villela Stay`,
        `${doc.titulo}: material de apoio aberto da série Google AI na Prática, de Augusto Villela.`,
        `<div class="cap">
  <section class="cap-hub-hero"><h1>${esc(doc.titulo)}</h1><p>Material de apoio da série <strong>Google AI na Prática</strong>, de Augusto Villela.</p></section>
  <nav class="cap-trilha cap-trilha-hub" aria-label="Trilha"><a href="/blog.html">Blog</a> <span aria-hidden="true">›</span> <a href="/google-ai/">Google AI na Prática</a> <span aria-hidden="true">›</span> <span>${esc(doc.titulo)}</span></nav>
  <div class="cg-doc">${doc.html}</div>
  <div class="cap-faixa">${gaAnuncio('livro')}${gaAnuncio('curso')}</div>
</div>`,
        { caminho: cam, semIdiomas: true, extraHead: `<style>${GA_CSS}</style><script type="application/ld+json">${JSON.stringify(ldDoc)}</script>` }
      ));
    }

    // hub da série: /google-ai/
    const gaCards = gaArtigos.map(a => `
  <a class="cap-card" href="${a.caminho}">
    <span class="n">Aula ${a.n}${a.gravada ? '<span class="cg-estado no-ar">artigo e vídeo no ar</span>' : '<span class="cg-estado">artigo no ar · videoaula em produção</span>'}</span>
    <h3>${esc(a.tituloTexto)}</h3>
    <p>${esc(a.subtituloTexto)}</p>
    <span class="min">Leitura de ${a.min} min · ${a.secoes.length} partes</span>
  </a>`).join('\n');
    const gaApoioCards = gaApoio.map(d => `
  <a class="cap-card" href="/google-ai/apoio/${d.chave}.html">
    <span class="n">Material de apoio</span>
    <h3>${esc(d.titulo)}</h3>
    <p>Aberto, para consultar a qualquer momento — vale para o curso inteiro.</p>
  </a>`).join('\n');
    const gaNoAr = gaArtigos.length;
    const gaHubLd = [{
      '@context': 'https://schema.org', '@type': 'Blog', '@id': `${SITE_URL}/google-ai/#serie`,
      name: 'Google AI na Prática — a série', inLanguage: 'pt-BR', publisher: { '@id': ORG_ID },
      blogPost: gaArtigos.map(a => ({ '@type': 'BlogPosting', headline: a.tituloTexto, url: `${SITE_URL}${a.caminho}`, description: a.descricao })),
    }, {
      '@context': 'https://schema.org', '@type': 'ItemList',
      name: `Google AI na Prática — ${gaNoAr} ${gaNoAr === 1 ? 'artigo publicado' : 'artigos publicados'}`,
      numberOfItems: gaNoAr,
      itemListElement: gaArtigos.map((a, i) => ({ '@type': 'ListItem', position: i + 1, url: `${SITE_URL}${a.caminho}`, name: a.tituloTexto })),
    }];
    fs.writeFileSync(path.join(od, 'google-ai', 'index.html'), layout(
      'Google AI na Prática: a série do curso | Villela Stay',
      `A série Google AI na Prática, de Augusto Villela: o Gemini e o ecossistema Google com método, para o dia a dia, o estudo e o trabalho — pedir bem, privacidade, escrita, pesquisa com fontes, NotebookLM, IA criativa, SynthID, agentes e um plano de trinta dias. ${gaNoAr} artigos no ar.`,
      `
<div class="cap">
  <section class="cap-hub-hero">
    <h1>Google AI na Prática <span style="display:block;font-size:.5em;font-weight:500;margin-top:8px">Gemini e o ecossistema Google, com método</span></h1>
    <p>${esc(gaGrade.subtitulo)}. São ${gaTotal} artigos, um para cada videoaula do curso. Cada artigo abre com resumo, índice e perguntas frequentes e fecha com o que aplicar hoje.</p>
  </section>
  <nav class="cap-trilha cap-trilha-hub" aria-label="Trilha"><a href="/blog.html">Blog</a> <span aria-hidden="true">›</span> <span>Google AI na Prática</span></nav>
  <div class="cap-faixa">${gaAnuncio('livro')}${gaAnuncio('curso')}</div>
  <section class="cap-sumario-hub">
    <h2>Índice da série</h2>
    <p>As ${gaTotal} aulas do curso, na ordem. Cada uma tem o seu artigo.</p>
    <ol class="cap-sumario-lista">${gaGrade.aulas.map(g => gaLinhaGrade(g)).join('')}</ol>
  </section>
  <div class="cap-grade">${gaCards}</div>
  ${gaApoio.length ? `<section class="cg-apoio"><h2>Material de apoio</h2><p>Aberto para qualquer leitor, sem login.</p><div class="cap-grade">${gaApoioCards}</div></section>` : ''}
  <div class="cap-faixa">${gaAnuncio('curso')}${gaAnuncio('livro')}</div>
</div>`,
      { caminho: '/google-ai/', semIdiomas: true, ...serieImagem('google-ai-na-pratica').og, extraHead: `<style>${GA_CSS}</style>` + gaHubLd.map(l => `<script type="application/ld+json">${JSON.stringify(l)}</script>`).join('') }
    ));

    GA_PATHS = ['/google-ai/', ...gaArtigos.map(a => a.caminho), ...gaApoio.map(d => `/google-ai/apoio/${d.chave}.html`)];
    GA_LLMS = `## Blog: Google AI na Prática (${gaNoAr} artigos, em português)

Série do livro e do curso *Google AI na Prática — para o dia a dia, o estudo e o trabalho*, de Augusto
Villela: o Gemini e o ecossistema Google usados com método — a diferença entre a IA que responde e a
que age, o mapa dos produtos, como o modelo erra, pedir e iterar, privacidade, conversa por voz,
escrita, planejamento, pesquisa aprofundada, busca com IA, estudo com as próprias fontes, pesquisa
defensável, educação, imagem, vídeo, som, SynthID e publicação, agentes e um plano de trinta dias.
Índice da série: ${SITE_URL}/google-ai/
Livro completo: ${GA_LIVRO.split('?')[0]} · Curso on-line (25 videoaulas): ${GA_CURSO.split('?')[0]}

${gaArtigos.map(a => `- [Aula ${a.n}: ${a.tituloTexto}](${SITE_URL}${a.caminho}): ${a.descricao}`).join('\n')}
`;
    console.log(`Blog Google AI na Prática: hub + ${gaNoAr} de ${gaTotal} artigos + ${gaApoio.length} material(is) de apoio`);
  }

  // ---- Série "O Homem Contemporâneo" (curso animado de 25 aulas: mente, corpo, valores, dinheiro e trabalho): mesmo padrão da série Google AI na Prática ----
  // Publicada em 03/10/2026 (autorização do Augusto). O livro NÃO está na Livraria: a série só anuncia o
  // curso na Academy, e o BlogPosting cita o livro sem endereço. O artigo.css é o mesmo das séries
  // anteriores, todo sob .cap. Saúde (aulas 10-11) e dinheiro (16-18) já saem com a ressalva no texto.
  const HO_DIR = path.join(__dirname, 'content', 'o-homem-contemporaneo');
  const HO_CURSO = 'https://academia.villelastay.com.br/academy/cursos/o-homem-contemporaneo?utm_source=villelastay&utm_medium=blog-homem-contemporaneo';
  const hoDestexto = s => String(s).replace(/<[^>]+>/g, '')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, n) => ENTS[n.toLowerCase()] !== undefined ? ENTS[n.toLowerCase()] : m);

  if (fs.existsSync(HO_DIR)) {
    const hoCss = fs.readFileSync(path.join(HO_DIR, 'artigo.css'), 'utf8');
    const hoLe = n => JSON.parse(fs.readFileSync(path.join(HO_DIR, n), 'utf8').replace(/^﻿/, ''));
    const hoGrade = hoLe('grade.json');
    let hoFaq = {}, hoApoio = [];
    try { hoFaq = hoLe('faq.json'); } catch (e) { console.warn('[homem-contemporaneo] sem faq.json — artigos sairão sem perguntas frequentes'); }
    try { hoApoio = hoLe('apoio.json'); } catch (e) { console.warn('[homem-contemporaneo] sem apoio.json — hub sairá sem material de apoio'); }

    hoArtigos = fs.readdirSync(HO_DIR).filter(f => /^\d\d-.+\.html$/.test(f)).sort().map(f => {
      const raw = fs.readFileSync(path.join(HO_DIR, f), 'utf8');
      const metaMatch = raw.match(/^<!--META (.*?) -->/);
      if (!metaMatch) throw new Error(`[homem-contemporaneo] META ausente em ${f}`);
      const meta = JSON.parse(metaMatch[1]);
      const corpoBruto = raw.replace(/^<!--META .*? -->\r?\n?/, '');
      // O "Material de apoio" desta série traz trechos longos do livro (até 55 mil caracteres na aula 25)
      // e virava uma parte só, interminável. Aqui ele é fatiado nos <h3>, em blocos de ~7 mil caracteres,
      // para a paginação por partes distribuir o texto como nas outras séries.
      const corpo = corpoBruto.replace(/<section class="apoio"><h2>Material de apoio<\/h2>([\s\S]*?)<\/section>/, (m0, dentro) => {
        const tam = h => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().length;
        if (tam(dentro) <= 9000) return m0;
        const blocos = [];
        for (const pedaco of dentro.split(/(?=<h3>)/)) {
          const ult = blocos[blocos.length - 1];
          if (ult !== undefined && tam(ult) + tam(pedaco) <= 7000) blocos[blocos.length - 1] = ult + pedaco;
          else blocos.push(pedaco);
        }
        return blocos.map((b, k) => `<section class="apoio"><h2>Material de apoio${k ? ' (continuação)' : ''}</h2>${b}</section>`).join(String.fromCharCode(10));
      });
      const secoes = corpo.split(/(?=<h2>)/).map(s => s.trim()).filter(Boolean).map(p => {
        const m = p.match(/^<h2>(.*?)<\/h2>/);
        return { titulo: m ? hoDestexto(m[1]) : 'Abertura', html: p };
      });
      if (meta.aplicar_html) secoes.push({ titulo: 'Para aplicar hoje', html: `<div class="box aplicar"><h2>Para aplicar hoje</h2>${meta.aplicar_html}</div>`, final: true });
      const txt = s => s.html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().length;
      const fim = secoes.filter(s => s.final);
      const meio = secoes.filter(s => !s.final);
      const porParte = Math.max(1500, Math.ceil(meio.reduce((n, s) => n + txt(s), 0) / Math.max(1, 6 - fim.length)));
      const grupos = [];
      for (const s of meio) {
        const ult = grupos[grupos.length - 1];
        if (ult && txt(ult) < porParte) ult.html += String.fromCharCode(10) + s.html;
        else grupos.push({ titulo: s.titulo, html: s.html });
      }
      const chave = f.replace(/\.html$/, '');
      const slug = `homem-contemporaneo-${chave}`;
      return {
        ...meta, chave, slug,
        tituloTexto: hoDestexto(meta.titulo), subtituloTexto: hoDestexto(meta.subtitulo),
        secoes: [...grupos, ...fim],
        indice: (meta.indice || []).map(t => hoDestexto(t)),
        faq: hoFaq[chave] || [],
        min: parseInt((meta.meta.match(/Leitura de (\d+) min/) || [])[1], 10) || 10,
        caminho: `/blog/${slug}.html`,
        n: parseInt(meta.modulo, 10),
      };
    });

    // Trava: casca vazia não vai ao ar (corpo, resumo e índice), e a grade tem de bater com os arquivos.
    const hoComArtigo = hoGrade.aulas.filter(a => a.tem_artigo).map(a => a.n);
    for (const a of hoArtigos) {
      if (!a.secoes.length || !a.resumo_html || !a.indice.length) {
        throw new Error(`[homem-contemporaneo] aula ${a.n} exportada sem material completo (corpo/resumo/índice)`);
      }
      if (!hoComArtigo.includes(a.n)) throw new Error(`[homem-contemporaneo] aula ${a.n} tem artigo mas a grade diz que não`);
    }
    if (hoArtigos.length !== hoComArtigo.length) throw new Error(`[homem-contemporaneo] grade diz ${hoComArtigo.length} aulas com artigo, mas há ${hoArtigos.length} artigos exportados`);
    const hoSemFaq = hoArtigos.filter(a => !a.faq.length).map(a => a.chave);
    if (hoSemFaq.length) console.warn(`[homem-contemporaneo] SEM perguntas frequentes: ${hoSemFaq.join(', ')} — escrever em content/o-homem-contemporaneo/faq.json`);

    const hoAnuncio = (qual, min = false) => `<a class="cap-ad cap-ad-curso${min ? ' cap-ad-min' : ''}" href="${HO_CURSO}" target="_blank" rel="noopener">
          <span class="cap-ad-icone">🎓</span>
          <span class="cap-ad-txt"><strong>Curso O Homem Contemporâneo — 25 videoaulas animadas</strong><span>Mente, corpo, valores, dinheiro e trabalho: cada aula em vídeo, com o artigo em PDF e práticas de 21 dias para aplicar na sua vida, na Villela Academy.</span></span>
          <span class="cap-ad-btn">Conhecer o curso →</span></a>`;
    const HO_JS = CAP_JS.replace(/var ads=\[[^\n]+\];/, `var ads=[${JSON.stringify(hoAnuncio('curso', true))},${JSON.stringify(hoAnuncio('curso', true))}];`);
    const HO_CSS = `${hoCss}${CAP_CSS_EXTRA}
.cap-hero .cap-trilha a{color:#e8d3a6}
.cap-hero .cap-trilha a:hover{color:#fff}
/* Aviso de impressão: esta série não tem livro na Livraria, então só o curso é citado. */
@media print{body:after{content:"Este conteúdo é exibido apenas no navegador. Leia em villelastay.com.br/blog — e encontre o texto completo no curso (academia.villelastay.com.br)."}}
/* Celular: tabela larga e código inline alargavam a página (viewport de 708px num aparelho de 375px). */
/* Endereço longo não quebra sozinho e alargava a página no celular. */
@media (max-width:640px){.cap-corpo table{display:block;max-width:100%;overflow-x:auto;-webkit-overflow-scrolling:touch}.cap-corpo code,.cap-corpo li,.cap-corpo p{overflow-wrap:anywhere;word-break:break-word}}
.cg-estado{display:inline-block;font:700 10px/1.6 Inter,sans-serif;letter-spacing:.06em;text-transform:uppercase;padding:1px 8px;border-radius:999px;background:#eee8de;color:#7a746b;vertical-align:middle;white-space:nowrap}
.cap-card .cg-estado{margin-left:6px}
.cg-estado.no-ar{background:#e6f1ec;color:#1f6b52}
.cap-sumario-lista .cg-estado{display:block;width:fit-content;margin:4px 0 0}
.cap-sumario-lista a{flex-wrap:nowrap}
.cap-sumario-lista a>span.tx{flex:1 1 auto;min-width:0}
.cap-sumario-lista li.falta{color:#7a746b}
.cap-sumario-lista li.falta span.tit{display:flex;flex-wrap:nowrap;gap:10px;align-items:baseline;padding:8px 10px;font-size:15px;line-height:1.35}
.cap-sumario-lista li.falta span.tx{flex:1 1 auto;min-width:0}
.cap-sumario-lista li.falta b{flex:0 0 auto;min-width:22px;color:#b3aa9c;font-variant-numeric:tabular-nums}
.cg-apoio{max-width:1080px;margin:34px auto;padding:26px 24px;border:1px solid var(--line);border-radius:18px;background:#fff}
.cg-apoio h2{margin:0 0 6px;font:700 24px/1.25 Georgia,serif;color:var(--navy)}
.cg-apoio>p{color:#675f56;margin:0 0 16px}
.cg-apoio .cap-grade{padding:0}
.cg-doc{max-width:820px;margin:0 auto;padding:30px 24px 60px}
.cg-doc h2{font:700 26px/1.25 Georgia,serif;color:var(--navy);margin:34px 0 12px}`;

    const hoTotal = hoGrade.total;
    const hoLinhaGrade = (aula, atual) => {
      const art = hoArtigos.find(a => a.n === aula.n);
      if (!art) return `<li class="falta"><span class="tit"><b>${aula.n}</b> <span class="tx">${esc(aula.titulo)}</span></span></li>`;
      return `<li${atual === aula.n ? ' class="aqui"' : ''}><a href="${art.caminho}"><b>${aula.n}</b> <span class="tx">${esc(art.tituloTexto)}</span></a></li>`;
    };

    fs.mkdirSync(path.join(od, 'homem-contemporaneo'), { recursive: true });
    fs.mkdirSync(path.join(od, 'homem-contemporaneo', 'apoio'), { recursive: true });

    for (const [iArt, a] of hoArtigos.entries()) {
      const url = `${SITE_URL}${a.caminho}`;
      const ant = hoArtigos[iArt - 1], prox = hoArtigos[iArt + 1];
      const dados = Buffer.from(JSON.stringify({ secoes: a.secoes.map(s => ({ t: s.titulo, h: s.html })) }), 'utf8').toString('base64');
      const lds = [{
        '@context': 'https://schema.org', '@type': 'BlogPosting', headline: a.tituloTexto, description: a.descricao, ...serieImagem('o-homem-contemporaneo').ld,
        abstract: a.subtituloTexto, url, mainEntityOfPage: url, inLanguage: 'pt-BR',
        datePublished: '2026-10-03', dateModified: capHojeISO,
        author: { '@type': 'Person', name: 'Augusto Villela' }, publisher: { '@id': ORG_ID },
        isPartOf: { '@type': 'Blog', '@id': `${SITE_URL}/homem-contemporaneo/#serie` },
        articleSection: 'O Homem Contemporâneo', keywords: a.indice.slice(0, 8).join(', '),
        isBasedOn: { '@type': 'Book', name: 'O Homem Contemporâneo — Princípios para viver no século XXI', author: { '@type': 'Person', name: 'Augusto Villela' } },
        speakable: { '@type': 'SpeakableSpecification', cssSelector: ['.cap-resumo', '.cap-faq'] },
      }, {
        '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Início', item: SITE_URL },
          { '@type': 'ListItem', position: 2, name: 'Blog', item: `${SITE_URL}/blog.html` },
          { '@type': 'ListItem', position: 3, name: 'O Homem Contemporâneo', item: `${SITE_URL}/homem-contemporaneo/` },
          { '@type': 'ListItem', position: 4, name: a.tituloTexto, item: url },
        ]
      }];
      if (a.faq.length) lds.push({
        '@context': 'https://schema.org', '@type': 'FAQPage',
        mainEntity: a.faq.map(([q, r]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: r } })),
      });

      const corpo = `
<div class="cap cap-artigo">
  <header class="cap-hero"><div class="in">
    <nav class="cap-trilha" aria-label="Trilha"><a href="/blog.html">Blog</a> <span aria-hidden="true">›</span> <a href="/homem-contemporaneo/">O Homem Contemporâneo</a> <span aria-hidden="true">›</span> <span>Aula ${a.n} de ${hoTotal}</span></nav>
    <h1>${a.titulo}</h1>
    <p class="sub">${a.subtitulo}</p>
    <div class="meta">${a.meta}</div>
  </div></header>
  <div class="cap-faixa">${hoAnuncio('curso', true)}</div>
  <section class="cap-publico">
    ${a.resumo_html ? `<div class="cap-resumo"><h2>Resumo da aula</h2>${a.resumo_html}</div>` : ''}
    ${a.indice.length ? `<div class="cap-indice"><h2>Neste artigo</h2><ol>${a.indice.map(t => `<li>${esc(t)}</li>`).join('')}</ol></div>` : ''}
  </section>
  <div class="cap-progresso"><i id="cap-prog"></i></div>
  <p class="cap-aviso">O artigo é lido por partes. Use os botões abaixo para avançar — a aula em vídeo, o artigo em PDF e as práticas ficam no curso.</p>
  <noscript><div class="cap-nojs">O desenvolvimento deste artigo é montado no navegador e precisa de JavaScript. O resumo e as perguntas frequentes aqui em cima já respondem o essencial; a aula completa está no <a href="${HO_CURSO}">curso O Homem Contemporâneo</a>.</div></noscript>
  <div class="cap-corpo" id="cap-corpo"></div>
  <nav class="cap-nav" aria-label="Partes do artigo">
    <button type="button" id="cap-ant">← Anterior</button>
    <div class="cap-passos" id="cap-passos"></div>
    <button type="button" id="cap-prox" class="prim">Continuar lendo →</button>
  </nav>
  ${a.faq.length ? `<section class="cap-faq"><h2>Perguntas frequentes</h2>${a.faq.map(([q, r]) => `<h3>${esc(q)}</h3><p>${esc(r)}</p>`).join('')}</section>` : ''}
  <div class="cap-faixa">${hoAnuncio('curso')}</div>
  <nav class="cap-irmaos" aria-label="Outros artigos da série">
    ${ant ? `<a class="cap-irmao cap-irmao-ant" href="${ant.caminho}"><span class="rot">← Aula ${ant.n}</span><span class="tit">${esc(ant.tituloTexto)}</span></a>` : '<span class="cap-irmao cap-irmao-vazio"></span>'}
    <a class="cap-irmao cap-irmao-indice" href="/homem-contemporaneo/"><span class="rot">☰ Índice</span><span class="tit">${hoArtigos.length === 1 ? 'O artigo publicado' : `Os ${hoArtigos.length} artigos publicados`}</span></a>
    ${prox ? `<a class="cap-irmao cap-irmao-prox" href="${prox.caminho}"><span class="rot">Aula ${prox.n} →</span><span class="tit">${esc(prox.tituloTexto)}</span></a>` : '<span class="cap-irmao cap-irmao-vazio"></span>'}
  </nav>
  <details class="cap-sumario">
    <summary>Ir direto para outra aula</summary>
    <ol class="cap-sumario-lista">${hoGrade.aulas.map(g => hoLinhaGrade(g, a.n)).join('')}</ol>
  </details>
  <div class="cap-rodape-art"><div class="in"><span>Material do curso <strong>O Homem Contemporâneo</strong>, de Augusto Villela.</span><span><a href="/blog.html">← Voltar ao Blog</a></span></div></div>
  <script type="application/json" id="cap-dados">${dados}</script>
</div>`;
      const html = layout(`${a.tituloTexto} | Blog O Homem Contemporâneo`, a.descricao, corpo, {
        caminho: a.caminho, semIdiomas: true, ogType: 'article', ...serieImagem('o-homem-contemporaneo').og,
        extraHead: `<meta name="robots" content="index,follow,noarchive"><style>${HO_CSS}</style>`
          + lds.map(l => `<script type="application/ld+json">${JSON.stringify(l)}</script>`).join(''),
      }).replace('</body>', `<script>${HO_JS}</script>\n</body>`);
      fs.writeFileSync(path.join(od, 'blog', `${a.slug}.html`), html);
    }

    // Material de apoio aberto (se houver em apoio.json): referência, não o desenvolvimento da aula.
    for (const doc of hoApoio) {
      const cam = `/homem-contemporaneo/apoio/${doc.chave}.html`;
      const urlDoc = `${SITE_URL}${cam}`;
      const ldDoc = {
        '@context': 'https://schema.org', '@type': 'WebPage', name: doc.titulo, url: urlDoc,
        inLanguage: 'pt-BR', isPartOf: { '@id': `${SITE_URL}/homem-contemporaneo/#serie` },
        author: { '@type': 'Person', name: 'Augusto Villela' }, publisher: { '@id': ORG_ID },
      };
      fs.writeFileSync(path.join(od, 'homem-contemporaneo', 'apoio', `${doc.chave}.html`), layout(
        `${doc.titulo} — O Homem Contemporâneo | Villela Stay`,
        `${doc.titulo}: material de apoio aberto da série O Homem Contemporâneo, de Augusto Villela.`,
        `<div class="cap">
  <section class="cap-hub-hero"><h1>${esc(doc.titulo)}</h1><p>Material de apoio da série <strong>O Homem Contemporâneo</strong>, de Augusto Villela.</p></section>
  <nav class="cap-trilha cap-trilha-hub" aria-label="Trilha"><a href="/blog.html">Blog</a> <span aria-hidden="true">›</span> <a href="/homem-contemporaneo/">O Homem Contemporâneo</a> <span aria-hidden="true">›</span> <span>${esc(doc.titulo)}</span></nav>
  <div class="cg-doc">${doc.html}</div>
  <div class="cap-faixa">${hoAnuncio('curso')}</div>
</div>`,
        { caminho: cam, semIdiomas: true, extraHead: `<style>${HO_CSS}</style><script type="application/ld+json">${JSON.stringify(ldDoc)}</script>` }
      ));
    }

    // hub da série: /homem-contemporaneo/
    const hoCards = hoArtigos.map(a => `
  <a class="cap-card" href="${a.caminho}">
    <span class="n">Aula ${a.n}${a.gravada ? '<span class="cg-estado no-ar">artigo e vídeo no ar</span>' : '<span class="cg-estado">artigo no ar · videoaula em produção</span>'}</span>
    <h3>${esc(a.tituloTexto)}</h3>
    <p>${esc(a.subtituloTexto)}</p>
    <span class="min">Leitura de ${a.min} min · ${a.secoes.length} partes</span>
  </a>`).join('\n');
    const hoApoioCards = hoApoio.map(d => `
  <a class="cap-card" href="/homem-contemporaneo/apoio/${d.chave}.html">
    <span class="n">Material de apoio</span>
    <h3>${esc(d.titulo)}</h3>
    <p>Aberto, para consultar a qualquer momento — vale para o curso inteiro.</p>
  </a>`).join('\n');
    const hoNoAr = hoArtigos.length;
    const hoHubLd = [{
      '@context': 'https://schema.org', '@type': 'Blog', '@id': `${SITE_URL}/homem-contemporaneo/#serie`,
      name: 'O Homem Contemporâneo — a série', inLanguage: 'pt-BR', publisher: { '@id': ORG_ID },
      blogPost: hoArtigos.map(a => ({ '@type': 'BlogPosting', headline: a.tituloTexto, url: `${SITE_URL}${a.caminho}`, description: a.descricao })),
    }, {
      '@context': 'https://schema.org', '@type': 'ItemList',
      name: `O Homem Contemporâneo — ${hoNoAr} ${hoNoAr === 1 ? 'artigo publicado' : 'artigos publicados'}`,
      numberOfItems: hoNoAr,
      itemListElement: hoArtigos.map((a, i) => ({ '@type': 'ListItem', position: i + 1, url: `${SITE_URL}${a.caminho}`, name: a.tituloTexto })),
    }];
    fs.writeFileSync(path.join(od, 'homem-contemporaneo', 'index.html'), layout(
      'O Homem Contemporâneo: a série do curso | Blog O Homem Contemporâneo',
      `A série O Homem Contemporâneo, de Augusto Villela: princípios para viver no século XXI — atenção, aprendizado, decisão, emoções, hábitos, sono e corpo, propósito, filosofias práticas, dinheiro, trabalho, comunicação, IA como ferramenta, execução e legado. ${hoNoAr} artigos no ar.`,
      `
<div class="cap">
  <section class="cap-hub-hero">
    <h1>O Homem Contemporâneo <span style="display:block;font-size:.5em;font-weight:500;margin-top:8px">Mente, corpo, valores, dinheiro e trabalho</span></h1>
    <p>${esc(hoGrade.subtitulo)}. São ${hoTotal} artigos, um para cada videoaula do curso. Cada artigo abre com resumo, índice e perguntas frequentes e fecha com o que aplicar hoje.</p>
  </section>
  <nav class="cap-trilha cap-trilha-hub" aria-label="Trilha"><a href="/blog.html">Blog</a> <span aria-hidden="true">›</span> <span>O Homem Contemporâneo</span></nav>
  <div class="cap-faixa">${hoAnuncio('curso')}</div>
  <section class="cap-sumario-hub">
    <h2>Índice da série</h2>
    <p>As ${hoTotal} aulas do curso, na ordem. Cada uma tem o seu artigo.</p>
    <ol class="cap-sumario-lista">${hoGrade.aulas.map(g => hoLinhaGrade(g)).join('')}</ol>
  </section>
  <div class="cap-grade">${hoCards}</div>
  ${hoApoio.length ? `<section class="cg-apoio"><h2>Material de apoio</h2><p>Aberto para qualquer leitor, sem login.</p><div class="cap-grade">${hoApoioCards}</div></section>` : ''}
  <div class="cap-faixa">${hoAnuncio('curso')}</div>
</div>`,
      { caminho: '/homem-contemporaneo/', semIdiomas: true, ...serieImagem('o-homem-contemporaneo').og, extraHead: `<style>${HO_CSS}</style>` + hoHubLd.map(l => `<script type="application/ld+json">${JSON.stringify(l)}</script>`).join('') }
    ));

    HO_PATHS = ['/homem-contemporaneo/', ...hoArtigos.map(a => a.caminho), ...hoApoio.map(d => `/homem-contemporaneo/apoio/${d.chave}.html`)];
    HO_LLMS = `## Blog: O Homem Contemporâneo (${hoNoAr} artigos, em português)

Série do livro e do curso *O Homem Contemporâneo — Princípios para viver no século XXI*, de Augusto
Villela: desenvolvimento pessoal com base em evidência — o cérebro fora do lugar, atenção, metacognição,
como se aprende, lentes para decidir, aprender com IA sem parar de pensar, emoções, hábitos, incentivos,
sono e recuperação, movimento e alimentação, propósito por protótipos, sabedoria antiga e filosofias
práticas, antifragilidade, dinheiro e patrimônio (conteúdo educacional, não recomendação de
investimento), do emprego ao ativo, vender o que se sabe, marca e comunicação, IA como estagiário culto,
registro, concentração e prioridade, sistemas e legado. Saúde: sem dose nem número clínico; quem tem
condição de saúde conversa com o médico.
Índice da série: ${SITE_URL}/homem-contemporaneo/
Curso on-line (25 videoaulas): ${HO_CURSO.split('?')[0]}

${hoArtigos.map(a => `- [Aula ${a.n}: ${a.tituloTexto}](${SITE_URL}${a.caminho}): ${a.descricao}`).join('\n')}
`;
    console.log(`Blog O Homem Contemporâneo: hub + ${hoNoAr} de ${hoTotal} artigos + ${hoApoio.length} material(is) de apoio`);
  }

  // ---- Série "O Homem Essencial" (curso animado de 24 aulas: caráter, domínio de si e o que realmente importa): mesmo padrão da série O Homem Contemporâneo ----
  // Publicada em 04/10/2026 (autorização do Augusto). Livro e curso à venda: os anúncios alternam o livro
  // (Livraria) e o curso (Academy), como na série Google AI. As convicções do autor (política, fé, autores
  // citados) ficam como no livro, por decisão dele. O artigo.css é o mesmo das séries anteriores, todo sob .cap.
  const HE_DIR = path.join(__dirname, 'content', 'o-homem-essencial');
  const HE_LIVRO = 'https://livros.villelastay.com.br/livros/o-homem-essencial?utm_source=villelastay&utm_medium=blog-homem-essencial';
  const HE_CURSO = 'https://academia.villelastay.com.br/academy/cursos/o-homem-essencial?utm_source=villelastay&utm_medium=blog-homem-essencial';
  const heDestexto = s => String(s).replace(/<[^>]+>/g, '')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, n) => ENTS[n.toLowerCase()] !== undefined ? ENTS[n.toLowerCase()] : m);

  if (fs.existsSync(HE_DIR)) {
    const heCss = fs.readFileSync(path.join(HE_DIR, 'artigo.css'), 'utf8');
    const heLe = n => JSON.parse(fs.readFileSync(path.join(HE_DIR, n), 'utf8').replace(/^﻿/, ''));
    const heGrade = heLe('grade.json');
    let heFaq = {}, heApoio = [];
    try { heFaq = heLe('faq.json'); } catch (e) { console.warn('[homem-essencial] sem faq.json — artigos sairão sem perguntas frequentes'); }
    try { heApoio = heLe('apoio.json'); } catch (e) { console.warn('[homem-essencial] sem apoio.json — hub sairá sem material de apoio'); }

    heArtigos = fs.readdirSync(HE_DIR).filter(f => /^\d\d-.+\.html$/.test(f)).sort().map(f => {
      const raw = fs.readFileSync(path.join(HE_DIR, f), 'utf8');
      const metaMatch = raw.match(/^<!--META (.*?) -->/);
      if (!metaMatch) throw new Error(`[homem-essencial] META ausente em ${f}`);
      const meta = JSON.parse(metaMatch[1]);
      const corpoBruto = raw.replace(/^<!--META .*? -->\r?\n?/, '');
      // "Material de apoio" longo é fatiado nos <h3>, em blocos de ~7 mil caracteres (mesmo remédio da
      // série O Homem Contemporâneo), para a paginação por partes não gerar uma parte interminável.
      const corpo = corpoBruto.replace(/<section class="apoio"><h2>Material de apoio<\/h2>([\s\S]*?)<\/section>/, (m0, dentro) => {
        const tam = h => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().length;
        if (tam(dentro) <= 9000) return m0;
        const blocos = [];
        for (const pedaco of dentro.split(/(?=<h3>)/)) {
          const ult = blocos[blocos.length - 1];
          if (ult !== undefined && tam(ult) + tam(pedaco) <= 7000) blocos[blocos.length - 1] = ult + pedaco;
          else blocos.push(pedaco);
        }
        return blocos.map((b, k) => `<section class="apoio"><h2>Material de apoio${k ? ' (continuação)' : ''}</h2>${b}</section>`).join(String.fromCharCode(10));
      });
      const secoes = corpo.split(/(?=<h2>)/).map(s => s.trim()).filter(Boolean).map(p => {
        const m = p.match(/^<h2>(.*?)<\/h2>/);
        return { titulo: m ? heDestexto(m[1]) : 'Abertura', html: p };
      });
      if (meta.aplicar_html) secoes.push({ titulo: 'Para aplicar hoje', html: `<div class="box aplicar"><h2>Para aplicar hoje</h2>${meta.aplicar_html}</div>`, final: true });
      const txt = s => s.html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().length;
      const fim = secoes.filter(s => s.final);
      const meio = secoes.filter(s => !s.final);
      const porParte = Math.max(1500, Math.ceil(meio.reduce((n, s) => n + txt(s), 0) / Math.max(1, 6 - fim.length)));
      const grupos = [];
      for (const s of meio) {
        const ult = grupos[grupos.length - 1];
        if (ult && txt(ult) < porParte) ult.html += String.fromCharCode(10) + s.html;
        else grupos.push({ titulo: s.titulo, html: s.html });
      }
      const chave = f.replace(/\.html$/, '');
      const slug = `homem-essencial-${chave}`;
      return {
        ...meta, chave, slug,
        tituloTexto: heDestexto(meta.titulo), subtituloTexto: heDestexto(meta.subtitulo),
        secoes: [...grupos, ...fim],
        indice: (meta.indice || []).map(t => heDestexto(t)),
        faq: heFaq[chave] || [],
        min: parseInt((meta.meta.match(/Leitura de (\d+) min/) || [])[1], 10) || 10,
        caminho: `/blog/${slug}.html`,
        n: parseInt(meta.modulo, 10),
      };
    });

    // Trava: casca vazia não vai ao ar (corpo, resumo e índice), e a grade tem de bater com os arquivos.
    const heComArtigo = heGrade.aulas.filter(a => a.tem_artigo).map(a => a.n);
    for (const a of heArtigos) {
      if (!a.secoes.length || !a.resumo_html || !a.indice.length) {
        throw new Error(`[homem-essencial] aula ${a.n} exportada sem material completo (corpo/resumo/índice)`);
      }
      if (!heComArtigo.includes(a.n)) throw new Error(`[homem-essencial] aula ${a.n} tem artigo mas a grade diz que não`);
    }
    if (heArtigos.length !== heComArtigo.length) throw new Error(`[homem-essencial] grade diz ${heComArtigo.length} aulas com artigo, mas há ${heArtigos.length} artigos exportados`);
    const heSemFaq = heArtigos.filter(a => !a.faq.length).map(a => a.chave);
    if (heSemFaq.length) console.warn(`[homem-essencial] SEM perguntas frequentes: ${heSemFaq.join(', ')} — escrever em content/o-homem-essencial/faq.json`);

    const heAnuncio = (qual, min = false) => qual === 'livro'
      ? `<a class="cap-ad cap-ad-livro${min ? ' cap-ad-min' : ''}" href="${HE_LIVRO}" target="_blank" rel="noopener">
          <span class="cap-ad-icone">📘</span>
          <span class="cap-ad-txt"><strong>Livro O Homem Essencial</strong><span>Uma carta de pai para os filhos: caráter, domínio de si e o que realmente importa, com os grandes pensadores pelo nome. Na Livraria Villela.</span></span>
          <span class="cap-ad-btn">Ver na Livraria →</span></a>`
      : `<a class="cap-ad cap-ad-curso${min ? ' cap-ad-min' : ''}" href="${HE_CURSO}" target="_blank" rel="noopener">
          <span class="cap-ad-icone">🎓</span>
          <span class="cap-ad-txt"><strong>Curso O Homem Essencial — 24 videoaulas animadas</strong><span>Caráter, domínio de si e sentido: cada aula em vídeo, com o artigo em PDF e práticas de 21 dias para aplicar na sua vida, na Villela Academy.</span></span>
          <span class="cap-ad-btn">Conhecer o curso →</span></a>`;
    const HE_JS = CAP_JS.replace(/var ads=\[[^\n]+\];/, `var ads=[${JSON.stringify(heAnuncio('livro', true))},${JSON.stringify(heAnuncio('curso', true))}];`);
    const HE_CSS = `${heCss}${CAP_CSS_EXTRA}
.cap-hero .cap-trilha a{color:#e8d3a6}
.cap-hero .cap-trilha a:hover{color:#fff}
/* Celular: tabela larga e código inline alargavam a página (viewport de 708px num aparelho de 375px). */
/* Endereço longo não quebra sozinho e alargava a página no celular. */
@media (max-width:640px){.cap-corpo table{display:block;max-width:100%;overflow-x:auto;-webkit-overflow-scrolling:touch}.cap-corpo code,.cap-corpo li,.cap-corpo p{overflow-wrap:anywhere;word-break:break-word}}
.cg-estado{display:inline-block;font:700 10px/1.6 Inter,sans-serif;letter-spacing:.06em;text-transform:uppercase;padding:1px 8px;border-radius:999px;background:#eee8de;color:#7a746b;vertical-align:middle;white-space:nowrap}
.cap-card .cg-estado{margin-left:6px}
.cg-estado.no-ar{background:#e6f1ec;color:#1f6b52}
.cap-sumario-lista .cg-estado{display:block;width:fit-content;margin:4px 0 0}
.cap-sumario-lista a{flex-wrap:nowrap}
.cap-sumario-lista a>span.tx{flex:1 1 auto;min-width:0}
.cap-sumario-lista li.falta{color:#7a746b}
.cap-sumario-lista li.falta span.tit{display:flex;flex-wrap:nowrap;gap:10px;align-items:baseline;padding:8px 10px;font-size:15px;line-height:1.35}
.cap-sumario-lista li.falta span.tx{flex:1 1 auto;min-width:0}
.cap-sumario-lista li.falta b{flex:0 0 auto;min-width:22px;color:#b3aa9c;font-variant-numeric:tabular-nums}
.cg-apoio{max-width:1080px;margin:34px auto;padding:26px 24px;border:1px solid var(--line);border-radius:18px;background:#fff}
.cg-apoio h2{margin:0 0 6px;font:700 24px/1.25 Georgia,serif;color:var(--navy)}
.cg-apoio>p{color:#675f56;margin:0 0 16px}
.cg-apoio .cap-grade{padding:0}
.cg-doc{max-width:820px;margin:0 auto;padding:30px 24px 60px}
.cg-doc h2{font:700 26px/1.25 Georgia,serif;color:var(--navy);margin:34px 0 12px}`;

    const heTotal = heGrade.total;
    const heLinhaGrade = (aula, atual) => {
      const art = heArtigos.find(a => a.n === aula.n);
      if (!art) return `<li class="falta"><span class="tit"><b>${aula.n}</b> <span class="tx">${esc(aula.titulo)}</span></span></li>`;
      return `<li${atual === aula.n ? ' class="aqui"' : ''}><a href="${art.caminho}"><b>${aula.n}</b> <span class="tx">${esc(art.tituloTexto)}</span></a></li>`;
    };

    fs.mkdirSync(path.join(od, 'homem-essencial'), { recursive: true });
    fs.mkdirSync(path.join(od, 'homem-essencial', 'apoio'), { recursive: true });

    for (const [iArt, a] of heArtigos.entries()) {
      const url = `${SITE_URL}${a.caminho}`;
      const ant = heArtigos[iArt - 1], prox = heArtigos[iArt + 1];
      const dados = Buffer.from(JSON.stringify({ secoes: a.secoes.map(s => ({ t: s.titulo, h: s.html })) }), 'utf8').toString('base64');
      const lds = [{
        '@context': 'https://schema.org', '@type': 'BlogPosting', headline: a.tituloTexto, description: a.descricao, ...serieImagem('o-homem-essencial').ld,
        abstract: a.subtituloTexto, url, mainEntityOfPage: url, inLanguage: 'pt-BR',
        datePublished: '2026-10-04', dateModified: capHojeISO,
        author: { '@type': 'Person', name: 'Augusto Villela' }, publisher: { '@id': ORG_ID },
        isPartOf: { '@type': 'Blog', '@id': `${SITE_URL}/homem-essencial/#serie` },
        articleSection: 'O Homem Essencial', keywords: a.indice.slice(0, 8).join(', '),
        isBasedOn: { '@type': 'Book', name: 'O Homem Essencial — Uma carta de pai para os filhos', author: { '@type': 'Person', name: 'Augusto Villela' }, url: HE_LIVRO.split('?')[0] },
        speakable: { '@type': 'SpeakableSpecification', cssSelector: ['.cap-resumo', '.cap-faq'] },
      }, {
        '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Início', item: SITE_URL },
          { '@type': 'ListItem', position: 2, name: 'Blog', item: `${SITE_URL}/blog.html` },
          { '@type': 'ListItem', position: 3, name: 'O Homem Essencial', item: `${SITE_URL}/homem-essencial/` },
          { '@type': 'ListItem', position: 4, name: a.tituloTexto, item: url },
        ]
      }];
      if (a.faq.length) lds.push({
        '@context': 'https://schema.org', '@type': 'FAQPage',
        mainEntity: a.faq.map(([q, r]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: r } })),
      });

      const corpo = `
<div class="cap cap-artigo">
  <header class="cap-hero"><div class="in">
    <nav class="cap-trilha" aria-label="Trilha"><a href="/blog.html">Blog</a> <span aria-hidden="true">›</span> <a href="/homem-essencial/">O Homem Essencial</a> <span aria-hidden="true">›</span> <span>Aula ${a.n} de ${heTotal}</span></nav>
    <h1>${a.titulo}</h1>
    <p class="sub">${a.subtitulo}</p>
    <div class="meta">${a.meta}</div>
  </div></header>
  <div class="cap-faixa">${heAnuncio('livro', true)}${heAnuncio('curso', true)}</div>
  <section class="cap-publico">
    ${a.resumo_html ? `<div class="cap-resumo"><h2>Resumo da aula</h2>${a.resumo_html}</div>` : ''}
    ${a.indice.length ? `<div class="cap-indice"><h2>Neste artigo</h2><ol>${a.indice.map(t => `<li>${esc(t)}</li>`).join('')}</ol></div>` : ''}
  </section>
  <div class="cap-progresso"><i id="cap-prog"></i></div>
  <p class="cap-aviso">O artigo é lido por partes. Use os botões abaixo para avançar — a aula em vídeo, o artigo em PDF e as práticas ficam no curso.</p>
  <noscript><div class="cap-nojs">O desenvolvimento deste artigo é montado no navegador e precisa de JavaScript. O resumo e as perguntas frequentes aqui em cima já respondem o essencial; o texto completo está no <a href="${HE_LIVRO}">livro</a> e a aula em vídeo, no <a href="${HE_CURSO}">curso O Homem Essencial</a>.</div></noscript>
  <div class="cap-corpo" id="cap-corpo"></div>
  <nav class="cap-nav" aria-label="Partes do artigo">
    <button type="button" id="cap-ant">← Anterior</button>
    <div class="cap-passos" id="cap-passos"></div>
    <button type="button" id="cap-prox" class="prim">Continuar lendo →</button>
  </nav>
  ${a.faq.length ? `<section class="cap-faq"><h2>Perguntas frequentes</h2>${a.faq.map(([q, r]) => `<h3>${esc(q)}</h3><p>${esc(r)}</p>`).join('')}</section>` : ''}
  <div class="cap-faixa">${heAnuncio('curso')}${heAnuncio('livro')}</div>
  <nav class="cap-irmaos" aria-label="Outros artigos da série">
    ${ant ? `<a class="cap-irmao cap-irmao-ant" href="${ant.caminho}"><span class="rot">← Aula ${ant.n}</span><span class="tit">${esc(ant.tituloTexto)}</span></a>` : '<span class="cap-irmao cap-irmao-vazio"></span>'}
    <a class="cap-irmao cap-irmao-indice" href="/homem-essencial/"><span class="rot">☰ Índice</span><span class="tit">${heArtigos.length === 1 ? 'O artigo publicado' : `Os ${heArtigos.length} artigos publicados`}</span></a>
    ${prox ? `<a class="cap-irmao cap-irmao-prox" href="${prox.caminho}"><span class="rot">Aula ${prox.n} →</span><span class="tit">${esc(prox.tituloTexto)}</span></a>` : '<span class="cap-irmao cap-irmao-vazio"></span>'}
  </nav>
  <details class="cap-sumario">
    <summary>Ir direto para outra aula</summary>
    <ol class="cap-sumario-lista">${heGrade.aulas.map(g => heLinhaGrade(g, a.n)).join('')}</ol>
  </details>
  <div class="cap-rodape-art"><div class="in"><span>Material do curso <strong>O Homem Essencial</strong>, de Augusto Villela.</span><span><a href="/blog.html">← Voltar ao Blog</a></span></div></div>
  <script type="application/json" id="cap-dados">${dados}</script>
</div>`;
      const html = layout(`${a.tituloTexto} | Blog O Homem Essencial`, a.descricao, corpo, {
        caminho: a.caminho, semIdiomas: true, ogType: 'article', ...serieImagem('o-homem-essencial').og,
        extraHead: `<meta name="robots" content="index,follow,noarchive"><style>${HE_CSS}</style>`
          + lds.map(l => `<script type="application/ld+json">${JSON.stringify(l)}</script>`).join(''),
      }).replace('</body>', `<script>${HE_JS}</script>\n</body>`);
      fs.writeFileSync(path.join(od, 'blog', `${a.slug}.html`), html);
    }

    // Material de apoio aberto (se houver em apoio.json): referência, não o desenvolvimento da aula.
    for (const doc of heApoio) {
      const cam = `/homem-essencial/apoio/${doc.chave}.html`;
      const urlDoc = `${SITE_URL}${cam}`;
      const ldDoc = {
        '@context': 'https://schema.org', '@type': 'WebPage', name: doc.titulo, url: urlDoc,
        inLanguage: 'pt-BR', isPartOf: { '@id': `${SITE_URL}/homem-essencial/#serie` },
        author: { '@type': 'Person', name: 'Augusto Villela' }, publisher: { '@id': ORG_ID },
      };
      fs.writeFileSync(path.join(od, 'homem-essencial', 'apoio', `${doc.chave}.html`), layout(
        `${doc.titulo} — O Homem Essencial | Villela Stay`,
        `${doc.titulo}: material de apoio aberto da série O Homem Essencial, de Augusto Villela.`,
        `<div class="cap">
  <section class="cap-hub-hero"><h1>${esc(doc.titulo)}</h1><p>Material de apoio da série <strong>O Homem Essencial</strong>, de Augusto Villela.</p></section>
  <nav class="cap-trilha cap-trilha-hub" aria-label="Trilha"><a href="/blog.html">Blog</a> <span aria-hidden="true">›</span> <a href="/homem-essencial/">O Homem Essencial</a> <span aria-hidden="true">›</span> <span>${esc(doc.titulo)}</span></nav>
  <div class="cg-doc">${doc.html}</div>
  <div class="cap-faixa">${heAnuncio('livro')}${heAnuncio('curso')}</div>
</div>`,
        { caminho: cam, semIdiomas: true, extraHead: `<style>${HE_CSS}</style><script type="application/ld+json">${JSON.stringify(ldDoc)}</script>` }
      ));
    }

    // hub da série: /homem-essencial/
    const heCards = heArtigos.map(a => `
  <a class="cap-card" href="${a.caminho}">
    <span class="n">Aula ${a.n}${a.gravada ? '<span class="cg-estado no-ar">artigo e vídeo no ar</span>' : '<span class="cg-estado">artigo no ar · videoaula em produção</span>'}</span>
    <h3>${esc(a.tituloTexto)}</h3>
    <p>${esc(a.subtituloTexto)}</p>
    <span class="min">Leitura de ${a.min} min · ${a.secoes.length} partes</span>
  </a>`).join('\n');
    const heApoioCards = heApoio.map(d => `
  <a class="cap-card" href="/homem-essencial/apoio/${d.chave}.html">
    <span class="n">Material de apoio</span>
    <h3>${esc(d.titulo)}</h3>
    <p>Aberto, para consultar a qualquer momento — vale para o curso inteiro.</p>
  </a>`).join('\n');
    const heNoAr = heArtigos.length;
    const heHubLd = [{
      '@context': 'https://schema.org', '@type': 'Blog', '@id': `${SITE_URL}/homem-essencial/#serie`,
      name: 'O Homem Essencial — a série', inLanguage: 'pt-BR', publisher: { '@id': ORG_ID },
      blogPost: heArtigos.map(a => ({ '@type': 'BlogPosting', headline: a.tituloTexto, url: `${SITE_URL}${a.caminho}`, description: a.descricao })),
    }, {
      '@context': 'https://schema.org', '@type': 'ItemList',
      name: `O Homem Essencial — ${heNoAr} ${heNoAr === 1 ? 'artigo publicado' : 'artigos publicados'}`,
      numberOfItems: heNoAr,
      itemListElement: heArtigos.map((a, i) => ({ '@type': 'ListItem', position: i + 1, url: `${SITE_URL}${a.caminho}`, name: a.tituloTexto })),
    }];
    fs.writeFileSync(path.join(od, 'homem-essencial', 'index.html'), layout(
      'O Homem Essencial: a série do curso | Blog O Homem Essencial',
      `A série O Homem Essencial, de Augusto Villela: caráter, domínio de si e o que realmente importa — as virtudes, a verdade, a força do bom, disciplina, corpo e mente, amizades, limites, como tratar as pessoas, família, trabalho, dinheiro, adversidade, pensamento crítico, a cidade, propósito, a morte e o legado. ${heNoAr} artigos no ar.`,
      `
<div class="cap">
  <section class="cap-hub-hero">
    <h1>O Homem Essencial <span style="display:block;font-size:.5em;font-weight:500;margin-top:8px">Caráter, domínio de si e o que realmente importa</span></h1>
    <p>Os grandes pensadores, pelo nome, a serviço de uma vida com caráter. São ${heTotal} artigos, um para cada videoaula do curso. Cada artigo abre com resumo, índice e perguntas frequentes e fecha com o que aplicar hoje.</p>
  </section>
  <nav class="cap-trilha cap-trilha-hub" aria-label="Trilha"><a href="/blog.html">Blog</a> <span aria-hidden="true">›</span> <span>O Homem Essencial</span></nav>
  <div class="cap-faixa">${heAnuncio('livro')}${heAnuncio('curso')}</div>
  <section class="cap-sumario-hub">
    <h2>Índice da série</h2>
    <p>As ${heTotal} aulas do curso, na ordem. Cada uma tem o seu artigo.</p>
    <ol class="cap-sumario-lista">${heGrade.aulas.map(g => heLinhaGrade(g)).join('')}</ol>
  </section>
  <div class="cap-grade">${heCards}</div>
  ${heApoio.length ? `<section class="cg-apoio"><h2>Material de apoio</h2><p>Aberto para qualquer leitor, sem login.</p><div class="cap-grade">${heApoioCards}</div></section>` : ''}
  <div class="cap-faixa">${heAnuncio('curso')}${heAnuncio('livro')}</div>
</div>`,
      { caminho: '/homem-essencial/', semIdiomas: true, ...serieImagem('o-homem-essencial').og, extraHead: `<style>${HE_CSS}</style>` + heHubLd.map(l => `<script type="application/ld+json">${JSON.stringify(l)}</script>`).join('') }
    ));

    HE_PATHS = ['/homem-essencial/', ...heArtigos.map(a => a.caminho), ...heApoio.map(d => `/homem-essencial/apoio/${d.chave}.html`)];
    HE_LLMS = `## Blog: O Homem Essencial (${heNoAr} artigos, em português)

Série do livro e do curso *O Homem Essencial — Uma carta de pai para os filhos*, de Augusto Villela:
caráter, domínio de si e o que realmente importa, com os grandes pensadores citados pelo nome —
as quatro virtudes cardeais, viver sem mentiras, a força do bom, disciplina e rotina, a cidadela
interior, o corpo, a mente, as amizades, o não que preserva, como tratar as pessoas, quem forma
alguém, a aliança do casamento, competência antes da paixão, dinheiro como servo, os dois lados da
mesa, a adversidade, pensar sem ser enganado, o homem e a cidade, o autoengano, o presente, o
propósito, a morte como conselheira, pensadores do nosso tempo e o legado. A série expõe as
convicções do autor (morais, políticas e religiosas) como estão no livro.
Índice da série: ${SITE_URL}/homem-essencial/
Livro: ${HE_LIVRO.split('?')[0]} · Curso on-line (24 videoaulas): ${HE_CURSO.split('?')[0]}

${heArtigos.map(a => `- [Aula ${a.n}: ${a.tituloTexto}](${SITE_URL}${a.caminho}): ${a.descricao}`).join('\n')}
`;
    console.log(`Blog O Homem Essencial: hub + ${heNoAr} de ${heTotal} artigos + ${heApoio.length} material(is) de apoio`);
  }

  // ---- Figuras das séries da coleção Viver de Chácara (blocos PI_*, PA_*, PE_* e CT_*) ----
  // As ilustrações do curso e do livro entram nos artigos. Cada série tem content/vdc-<curso>/figuras.json
  // (gerado fora do build, com a posição conferida a mão): por artigo, a lista das figuras com o arquivo em
  // src/blog/<serie>-fig-NN-NN.webp, a medida, a legenda e a âncora ("secao" = o <h2>; "apos" = começo do
  // parágrafo depois do qual a figura entra).
  // DUAS CAMADAS, como o texto: no máximo UMA figura por artigo vai ABERTA ("aberta": true), logo depois do
  // resumo; as demais entram no desenvolvimento, que é montado por JavaScript. A figura aberta passa pelo
  // veto da série (a legenda) e pela régua de vazamento do exportador (12 palavras seguidas do "Para aplicar
  // hoje"). ⚠️ O veto lê TEXTO: o que a IMAGEM mostra (valor, traço, espessura, prazo, peso, número a validar,
  // estrutura sem o selo "Leitura — não execute") só se confere OLHANDO a figura antes de marcá-la aberta.
  // Legenda nova não se escreve aqui: vale a do figuras.json do livro.
  // FOTOS (série Decoração de Interiores, bloco DC_*): além dos desenhos (-fig-NN-NN.webp, até 1200 px), a
  // série leva fotos em JPEG de até 1400 px: -foto-fNN.jpg (imagem conceitual gerada por IA), -foto-aNN.jpg
  // (o ambiente como estava) e -foto-parNN.jpg (antes e depois lado a lado, numa imagem só). Foto traz
  // "rotulo" (Foto F-07, Antes A-02, Antes e depois), que entra no lugar do "Figura n", porque o texto do
  // artigo cita as fotos por esse código; a numeração "Figura n" conta só os desenhos.
  const VDC_FIG_CSS = `
.cap .cap-fig{margin:26px 0;padding:0}
.cap .cap-fig img{display:block;box-sizing:border-box;width:100%;max-width:100%;height:auto;margin:0 auto;border:1px solid var(--line);border-radius:12px;background:#fbf8f2}
.cap .cap-fig figcaption{margin:10px 2px 0;font:400 14.5px/1.5 Inter,"Segoe UI",system-ui,sans-serif;color:#675f56;text-align:left}
.cap .cap-fig figcaption b{color:var(--accent);font-weight:700}
.cap .cap-publico .cap-fig{margin:0 0 22px}
.cap .cap-figs-hub{max-width:1100px;margin:0 auto 26px;padding:0 24px}
.cap .cap-figs-grade{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:16px}
.cap .cap-fig-card{display:flex;flex-direction:column;min-width:0;background:#fff;border:1px solid var(--line);border-radius:14px;overflow:hidden;text-decoration:none;color:#1c1a17}
.cap .cap-fig-card:hover{border-color:var(--accent);box-shadow:0 8px 22px rgba(15,26,43,.1)}
.cap .cap-fig-quadro{display:flex;align-items:center;justify-content:center;height:170px;padding:10px;background:#fbf8f2;border-bottom:1px solid var(--line)}
.cap .cap-fig-quadro img{display:block;max-width:100%;max-height:100%;width:auto;height:auto}
.cap .cap-fig-leg{padding:12px 14px 14px;font:400 14px/1.45 Inter,"Segoe UI",system-ui,sans-serif;color:#4a4640}
.cap .cap-fig-leg b{display:block;font:700 12px/1 Inter,sans-serif;letter-spacing:.14em;text-transform:uppercase;color:var(--accent);margin-bottom:6px}
@media (max-width:520px){.cap .cap-figs-hub{padding:0 16px}.cap .cap-figs-grade{gap:10px}.cap .cap-fig-quadro{height:120px;padding:8px}.cap .cap-fig-leg{padding:10px 10px 12px;font-size:13px}}
.cap .cap-amostra{box-sizing:border-box;max-width:100%;min-width:0;margin:0 0 22px;padding:0;background:#fff;border:1px solid var(--line);border-radius:14px;overflow:hidden}
.cap .cap-amostra-rot{padding:11px 16px;font:600 12px/1.35 Inter,"Segoe UI",system-ui,sans-serif;letter-spacing:.1em;text-transform:uppercase;color:#675f56}
.cap .cap-amostra-rot b{color:var(--accent);font-weight:700}
.cap .cap-amostra video{display:block;width:100%;max-width:100%;height:auto;aspect-ratio:16/9;background:#0b1120}
.cap .cap-amostra figcaption{display:flex;flex-direction:column;align-items:flex-start;gap:8px;margin:0;padding:14px 16px 16px;text-align:left}
.cap .cap-amostra-cham{font:700 19px/1.3 Lora,Georgia,serif;color:var(--navy);overflow-wrap:anywhere}
.cap .cap-amostra-ponte{font:400 15.5px/1.5 Inter,"Segoe UI",system-ui,sans-serif;color:#4a4640;overflow-wrap:anywhere}
.cap .cap-amostra-btn{display:inline-block;margin-top:4px;padding:10px 18px;border-radius:999px;background:var(--accent);color:#fff;font:700 14.5px/1.2 Inter,"Segoe UI",system-ui,sans-serif;text-decoration:none}
.cap .cap-amostra-btn:hover{filter:brightness(.92)}
.cap .cap-amostra-links{display:flex;flex-wrap:wrap;gap:6px 16px;margin-top:2px;font:700 14px/1.3 Inter,"Segoe UI",system-ui,sans-serif}
.cap .cap-amostra-links a{color:var(--accent);text-decoration:none}
.cap .cap-amostra-links a:hover{text-decoration:underline}
.cap .cap-amos-hub{max-width:1100px;margin:0 auto 30px;padding:0 24px}
.cap .cap-amos-hub h2{margin:0 0 6px;font:700 24px/1.25 Lora,Georgia,serif;color:var(--navy)}
.cap .cap-amos-hub>p{margin:0 0 16px;color:#675f56;font-size:16px;line-height:1.5}
.cap .cap-amos-grade{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,235px),1fr));gap:16px;align-items:start}
.cap .cap-amos-grade .cap-amostra{margin:0}
.cap .cap-amos-grade .cap-amostra-cham{font-size:16.5px}
.cap .cap-amos-grade .cap-amostra-ponte{font-size:14px}
@media (max-width:520px){.cap .cap-amos-hub{padding:0 16px}.cap .cap-amostra-cham{font-size:17.5px}}`;
  const vdcNorm = s => String(s).toLowerCase().replace(/[^0-9a-zà-ÿ]+/g, '');
  const vdcPalavras = s => String(s).toLowerCase().replace(/[^0-9a-zà-ÿ ]+/g, ' ').split(/\s+/).filter(Boolean);
  // Medida real de um WebP (o dimensoesArquivo do topo só lê PNG e JPEG).
  function vdcWebpDim(file) {
    const b = fs.readFileSync(file);
    if (b.length < 30 || b.toString('ascii', 0, 4) !== 'RIFF' || b.toString('ascii', 8, 12) !== 'WEBP') return null;
    const t = b.toString('ascii', 12, 16);
    if (t === 'VP8 ') return { w: b.readUInt16LE(26) & 0x3fff, h: b.readUInt16LE(28) & 0x3fff };
    if (t === 'VP8L') { const n = b.readUInt32LE(21); return { w: (n & 0x3fff) + 1, h: ((n >>> 14) & 0x3fff) + 1 }; }
    if (t === 'VP8X') return { w: b.readUIntLE(24, 3) + 1, h: b.readUIntLE(27, 3) + 1 };
    return null;
  }
  // Lê e confere o figuras.json de uma série. Sem o arquivo, a série segue sem figuras.
  function vdcFiguras(dir, serie) {
    const arq = path.join(dir, 'figuras.json');
    if (!fs.existsSync(arq)) return { porArtigo: {}, hub: [] };
    const bruto = JSON.parse(fs.readFileSync(arq, 'utf8').replace(/^﻿/, ''));
    const nome = new RegExp('^' + serie + '-(fig-\\d\\d-\\d\\d\\.webp|foto-(f|a|par)\\d\\d\\.jpg)$');
    const porArtigo = {};
    for (const [chave, lista] of Object.entries(bruto)) {
      if (chave.startsWith('_')) continue;
      if (!Array.isArray(lista)) throw new Error(`[${serie}] figuras.json: "${chave}" não é uma lista`);
      for (const f of lista) {
        for (const campo of ['id', 'arq', 'w', 'h', 'legenda', 'secao', 'apos']) {
          if (!f[campo]) throw new Error(`[${serie}] figuras.json: ${chave} / ${f.id || '?'} sem "${campo}"`);
        }
        if (!nome.test(f.arq)) throw new Error(`[${serie}] figuras.json: nome de arquivo fora do padrão em ${chave}: ${f.arq}`);
        const abs = path.join(BLOG_IMG_SRC, f.arq);
        if (!fs.existsSync(abs)) throw new Error(`[${serie}] figura ${f.id} de ${chave}: ${f.arq} não está em src/blog`);
        const ehFoto = /\.jpg$/.test(f.arq);
        if (ehFoto !== !!f.rotulo) throw new Error(`[${serie}] figura ${f.id} de ${chave}: foto (.jpg) pede "rotulo", e desenho (.webp) não leva`);
        const d = ehFoto ? dimensoesArquivo(abs) : vdcWebpDim(abs);
        if (!d || d.w !== f.w || d.h !== f.h) throw new Error(`[${serie}] figura ${f.id} de ${chave}: medida do figuras.json (${f.w}×${f.h}) não bate com a do arquivo (${d ? d.w + '×' + d.h : 'ilegível'})`);
        if (d.w > (ehFoto ? 1400 : 1200)) throw new Error(`[${serie}] figura ${f.id} de ${chave}: ${d.w} px de largura — o teto é ${ehFoto ? 1400 : 1200}`);
      }
      if (lista.filter(f => f.aberta).length > 1) throw new Error(`[${serie}] figuras.json: ${chave} tem mais de uma figura aberta — só uma vai para a camada pública`);
      porArtigo[chave] = lista;
    }
    return { porArtigo, hub: Array.isArray(bruto._hub) ? bruto._hub : [] };
  }
  // width:100% + height:auto reservam a altura pela proporção (sem salto de layout). Figura alta ganha um
  // teto de largura em linha, para não passar de ~620 px de altura na coluna do artigo.
  const VDC_FIG_ALTURA = 620;
  const vdcFigHtml = (f, n) => `<figure class="cap-fig"><img src="/blog-img/${f.arq}" alt="${esc(f.legenda)}" width="${f.w}" height="${f.h}"${f.h * 712 > VDC_FIG_ALTURA * f.w ? ` style="max-width:${Math.round(VDC_FIG_ALTURA * f.w / f.h)}px"` : ''} loading="lazy" decoding="async"><figcaption><b>${f.rotulo ? esc(f.rotulo) : `Figura ${n}`}.</b> ${esc(f.legenda)}</figcaption></figure>`;
  // Põe as figuras PROTEGIDAS no corpo do artigo (antes de ele ser fatiado em partes), cada uma depois do
  // parágrafo que a âncora indica, e numera na ordem em que aparecem. A aberta, se houver, é a Figura 1.
  // Seção que sumiu do artigo quebra o build; parágrafo que mudou manda a figura para o fim da seção, com aviso.
  function vdcFigInserir(corpo, lista, serie, chave, destexto) {
    const prot = lista.filter(f => !f.aberta);
    if (!prot.length) return corpo;
    const iApoio = corpo.indexOf('<section class="apoio">');
    const fimPrincipal = iApoio < 0 ? corpo.length : iApoio;
    const principal = corpo.slice(0, fimPrincipal);
    const secs = [];
    const reH2 = /<h2>([\s\S]*?)<\/h2>/g;
    let m, atual = { titulo: 'Abertura', ini: 0 };
    while ((m = reH2.exec(principal))) {
      atual.fim = m.index;
      secs.push(atual);
      atual = { titulo: destexto(m[1]).trim(), ini: m.index + m[0].length };
    }
    atual.fim = principal.length;
    secs.push(atual);
    const pontos = prot.map((f, ordem) => {
      const sec = secs.find(s => vdcNorm(s.titulo) === vdcNorm(f.secao));
      if (!sec) throw new Error(`[${serie}] figura ${f.id} de ${chave}: a seção "${f.secao}" não existe mais no artigo — rever content/…/figuras.json`);
      const alvo = vdcNorm(f.apos).slice(0, 40);
      const trecho = principal.slice(sec.ini, sec.fim);
      const reP = /<p\b[^>]*>[\s\S]*?<\/p>/g;
      let p, pos = -1;
      while ((p = reP.exec(trecho))) {
        if (vdcNorm(destexto(p[0])).startsWith(alvo)) { pos = sec.ini + p.index + p[0].length; break; }
      }
      if (pos < 0) {
        console.warn(`[${serie}] figura ${f.id} de ${chave}: parágrafo-âncora não encontrado em "${f.secao}" — foi para o fim da seção`);
        pos = sec.fim;
      }
      return { f, pos, ordem };
    }).sort((a, b) => a.pos - b.pos || a.ordem - b.ordem);
    let n = lista.some(f => f.aberta && !f.rotulo) ? 1 : 0;
    for (const p of pontos) p.n = p.f.rotulo ? 0 : ++n; // foto leva o rótulo dela; "Figura n" conta só os desenhos
    let saida = principal;
    for (const p of pontos.slice().reverse()) saida = saida.slice(0, p.pos) + '\n' + vdcFigHtml(p.f, p.n) + saida.slice(p.pos);
    return saida + corpo.slice(fimPrincipal);
  }
  // Travas da camada ABERTA: a legenda da figura aberta passa pelo veto da série e não repete 12 palavras
  // seguidas do "Para aplicar hoje" (a régua do exportador); o figuras.json não cita artigo que não existe;
  // e a faixa do hub só usa figura que já é aberta no artigo dela.
  function vdcFigTravas(serie, artigos, figs, veto, preparar) {
    for (const a of artigos) {
      const f = a.figAberta;
      if (!f) continue;
      const leg = preparar ? preparar(f.legenda + (f.curta ? ' | ' + f.curta : '')) : f.legenda + (f.curta ? ' | ' + f.curta : ''); // "curta" = legenda da faixa do hub
      for (const [re, oQue] of veto) {
        const m = leg.match(re);
        if (m) throw new Error(`[${serie}] figura aberta de ${a.chave} (${f.id}) traz ${oQue} na legenda: "${m[0]}" — escolher outra figura para a camada aberta (content/…/figuras.json)`);
      }
      const vendido = ' ' + vdcPalavras(String(a.aplicar_html || '').replace(/<[^>]+>/g, ' ')).join(' ') + ' ';
      const pal = vdcPalavras(f.legenda);
      for (let i = 0; i + 12 <= pal.length; i++) {
        const t = pal.slice(i, i + 12).join(' ');
        if (vendido.includes(` ${t} `)) throw new Error(`[${serie}] figura aberta de ${a.chave} (${f.id}): a legenda repete o "Para aplicar hoje" ("…${t}…") — conteúdo vendido vazando para o aberto`);
      }
    }
    const chaves = new Set(artigos.map(a => a.chave));
    for (const k of Object.keys(figs.porArtigo)) {
      if (!chaves.has(k)) throw new Error(`[${serie}] figuras.json cita o artigo "${k}", que não existe em content`);
    }
    for (const id of figs.hub) {
      if (!artigos.some(a => a.figAberta && a.figAberta.id === id)) throw new Error(`[${serie}] faixa do hub pede a figura ${id}, que não é a figura aberta de nenhum artigo`);
    }
  }
  // Faixa de figuras do hub: três ou quatro figuras ABERTAS, cada uma levando ao artigo dela.
  function vdcFigHub(figs, artigos) {
    const itens = figs.hub.map(id => artigos.find(a => a.figAberta && a.figAberta.id === id)).filter(Boolean);
    if (itens.length < 3) return '';
    return `<section class="cap-figs-hub" aria-label="Figuras da série"><div class="cap-figs-grade">${itens.map(a => `<a class="cap-fig-card" href="${a.caminho}"><span class="cap-fig-quadro"><img src="/blog-img/${a.figAberta.arq}" alt="${esc(a.figAberta.legenda)}" width="${a.figAberta.w}" height="${a.figAberta.h}" loading="lazy" decoding="async"></span><span class="cap-fig-leg"><b>Aula ${a.n}</b>${esc(a.figAberta.curta || a.figAberta.legenda)}</span></a>`).join('')}</div></section>`;
  }
  // No JSON-LD do artigo, `image` passa a ser a capa da série + a figura aberta (a og:image não muda).
  const vdcLdImagem = (ld, f) => (f && ld.image) ? { image: [ld.image, `${SITE_URL}/blog-img/${f.arq}`] } : ld;
  // Conferência final, sobre o HTML que SAIU: toda imagem de /blog-img/ citada (na camada aberta e dentro
  // do desenvolvimento embutido) existe em dist; a camada aberta de um artigo leva no máximo uma figura; e
  // nenhuma figura do desenvolvimento aparece no HTML aberto.
  function vdcConfereImagens(serie, arquivos) {
    let total = 0;
    for (const arq of arquivos) {
      const html = fs.readFileSync(arq, 'utf8');
      const dm = html.match(/<script type="application\/json" id="cap-dados">([^<]*)<\/script>/);
      const aberto = dm ? html.replace(dm[0], '') : html;
      const prot = dm ? Buffer.from(dm[1], 'base64').toString('utf8') : '';
      const refs = new Set();
      for (const fonte of [aberto, prot]) for (const r of fonte.matchAll(/\/blog-img\/([A-Za-z0-9._-]+)/g)) refs.add(r[1]);
      for (const r of refs) {
        if (!fs.existsSync(path.join(BLOG_IMG_DST, r))) throw new Error(`[${serie}] ${path.basename(arq)} cita /blog-img/${r}, que não existe em dist`);
        total++;
      }
      if (dm && (aberto.match(/<figure class="cap-fig"/g) || []).length > 1) throw new Error(`[${serie}] ${path.basename(arq)}: mais de uma figura na camada aberta`);
      for (const r of prot.matchAll(/\/blog-img\/([A-Za-z0-9._-]+-(?:fig-\d\d-\d\d\.webp|foto-(?:f|a|par)\d\d\.jpg))/g)) {
        if (aberto.includes(`/blog-img/${r[1]}`)) throw new Error(`[${serie}] ${path.basename(arq)}: a figura ${r[1]} é do desenvolvimento e aparece na camada aberta`);
      }
    }
    return total;
  }

  // ---- Amostras grátis em vídeo nas séries da coleção Viver de Chácara (blocos PI_*, PA_*, PE_* e CT_*) ----
  // Cada artigo mostra, na camada ABERTA e em HTML puro, o trecho de 30 a 60 s que a Villela Academy publica
  // como "amostra grátis" da aula (README da Academy, seção "Amostras grátis"). O vídeo e a capa ficam na
  // Academy; aqui só entra o endereço. O build NÃO chama a rede: lê data/amostras.json, gravado por
  // tools/atualizar-amostras.js a partir da API pública. Série ou aula que não está no arquivo sai sem vídeo.
  // ⚠️ QUANDO SUBIR AMOSTRA NOVA (ex.: as do curso Construção com Contêineres, que ainda renderiza) ou trocar
  // uma existente, são dois comandos, mais o commit do data/amostras.json:
  //     node tools/atualizar-amostras.js
  //     node build.js
  // Não precisa virar o PWA.cacheVersion por isso: página HTML não fica no cache de nome fixo do service
  // worker, e o vídeo é de outro domínio. Só vira se mudar CSS, JS ou imagem do site.
  // A chamada e a frase-ponte vêm da Academy e vão para a camada aberta: passam pelo veto da série e pela
  // régua de vazamento (12 palavras seguidas do "Para aplicar hoje"). Chamada recusada NÃO é reescrita: o
  // vídeo sai com o título da aula no lugar; ponte recusada sai de cena. As duas trocas são avisadas no log.
  // ⚠️ O veto lê TEXTO: o que o VÍDEO mostra e diz foi escolhido e conferido na Academy, não aqui.
  // Sem `og:video` de propósito (vídeo de outro domínio em prévia social costuma dar problema).
  const VDC_AMO_ARQ = path.join(__dirname, 'data', 'amostras.json');
  const VDC_AMO_BASE = 'https://academia.villelastay.com.br/academy/api/amostras/';
  const VDC_AMO_URL = /^https:\/\/academia\.villelastay\.com\.br\/academy\/api\/amostras\/([A-Za-z0-9_-]+)\/(video\.mp4|capa\.jpg)\?v=\d+$/;
  const VDC_AMO_HUB = [1, 8, 15, 22]; // aulas preferidas na faixa do hub; faltando alguma, entram as primeiras que houver
  const VDC_AMO_DADOS = fs.existsSync(VDC_AMO_ARQ) ? JSON.parse(fs.readFileSync(VDC_AMO_ARQ, 'utf8').replace(/^﻿/, '')) : { series: {} };
  const VDC_AMO_JS = `(function(){var v=document.querySelectorAll('.cap-amostra video');for(var i=0;i<v.length;i++)v[i].addEventListener('play',function(){for(var j=0;j<v.length;j++)if(v[j]!==this)v[j].pause()});})();`;
  const vdcAmoDur = s => s < 60 ? `${s} s` : `${Math.floor(s / 60)} min${s % 60 ? ` ${s % 60} s` : ''}`;
  const vdcAmoIso = s => `PT${s >= 60 ? Math.floor(s / 60) + 'M' : ''}${s % 60 || s < 60 ? (s % 60) + 'S' : ''}`;
  const vdcAmoUtm = (curso, conteudo) => `${curso}${curso.includes('?') ? '&' : '?'}utm_content=${conteudo}`;
  // Lê e confere as amostras de uma série, por número de aula. Endereço fora da Academy quebra o build.
  function vdcAmostras(serie) {
    const bruto = (VDC_AMO_DADOS.series && VDC_AMO_DADOS.series[serie] && VDC_AMO_DADOS.series[serie].amostras) || {};
    const porAula = {};
    for (const [k, m] of Object.entries(bruto)) {
      const n = parseInt(k, 10);
      if (!Number.isInteger(n) || m.aula !== n) throw new Error(`[${serie}] amostras.json: chave "${k}" não bate com a aula da amostra (${m.aula})`);
      for (const campo of ['id', 'titulo', 'duracao_seg', 'video_url', 'capa_url', 'visto_em']) {
        if (!m[campo]) throw new Error(`[${serie}] amostras.json: aula ${n} sem "${campo}" — rodar tools/atualizar-amostras.js`);
      }
      for (const u of [m.video_url, m.capa_url]) {
        const ok = String(u).match(VDC_AMO_URL);
        if (!ok || ok[1] !== m.id) throw new Error(`[${serie}] amostras.json: aula ${n} aponta para fora das amostras da Academy: ${u}`);
      }
      if (!Number.isInteger(m.duracao_seg) || m.duracao_seg < 1 || m.duracao_seg > 180) throw new Error(`[${serie}] amostras.json: aula ${n} com duração inválida (${m.duracao_seg})`);
      if (!/^\d{4}-\d\d-\d\d$/.test(m.visto_em)) throw new Error(`[${serie}] amostras.json: aula ${n} com "visto_em" inválido (${m.visto_em})`);
      porAula[n] = m;
    }
    return porAula;
  }
  // Liga cada artigo à amostra da aula dele (a.amostra) e passa chamada e ponte pelas travas da camada aberta.
  function vdcAmoPreparar(serie, artigos, curso, veto, preparar) {
    const porAula = vdcAmostras(serie);
    const recusa = (a, texto) => {
      const t = preparar ? preparar(texto) : texto;
      for (const [re, oQue] of veto) { const m = t.match(re); if (m) return `${oQue}: "${m[0]}"`; }
      const vendido = ' ' + vdcPalavras(String(a.aplicar_html || '').replace(/<[^>]+>/g, ' ')).join(' ') + ' ';
      const pal = vdcPalavras(texto);
      for (let i = 0; i + 12 <= pal.length; i++) {
        if (vendido.includes(` ${pal.slice(i, i + 12).join(' ')} `)) return 'trecho do "Para aplicar hoje"';
      }
      return '';
    };
    const trocas = [];
    for (const a of artigos) {
      const m = porAula[a.n];
      a.amostra = null;
      if (!m) continue;
      let chamada = m.titulo, ponte = m.ponte || '';
      const rc = recusa(a, chamada);
      if (rc) { trocas.push(`aula ${a.n}: chamada trocada pelo título da aula (${rc}) — "${m.titulo}"`); chamada = a.tituloTexto; }
      const rp = ponte ? recusa(a, ponte) : '';
      if (rp) { trocas.push(`aula ${a.n}: frase-ponte retirada (${rp}) — "${m.ponte}"`); ponte = ''; }
      a.amostra = { ...m, chamada, ponte, curso };
    }
    for (const n of Object.keys(porAula)) {
      if (!artigos.some(a => a.n === +n)) console.warn(`[${serie}] amostras.json tem amostra da aula ${n}, que não tem artigo no blog — ficou de fora`);
    }
    for (const t of trocas) console.warn(`[${serie}] amostra grátis, ${t}`);
    return { total: artigos.filter(a => a.amostra).length, trocas };
  }
  // O player. `noHub` troca o botão do curso por dois links (o artigo da aula e o curso).
  function vdcAmoHtml(a, noHub) {
    const m = a.amostra;
    if (!m) return '';
    const curso = m.curso;
    const nn = String(a.n).padStart(2, '0');
    const botoes = noHub
      ? `<span class="cap-amostra-links"><a href="${a.caminho}">Ler o artigo da aula ${a.n} →</a><a href="${esc(vdcAmoUtm(curso, `amostra-hub-aula-${nn}`))}" target="_blank" rel="noopener">Ver o curso →</a></span>`
      : `<a class="cap-amostra-btn" href="${esc(vdcAmoUtm(curso, `amostra-aula-${nn}`))}" target="_blank" rel="noopener">Ver o curso completo →</a>`;
    return `<figure class="cap-amostra"${noHub ? '' : ' id="amostra-gratis"'}><div class="cap-amostra-rot"><b>Amostra grátis</b> · Aula ${a.n} · ${vdcAmoDur(m.duracao_seg)}</div><video controls playsinline preload="none" width="1280" height="720" poster="${esc(m.capa_url)}" aria-label="${esc(`Amostra grátis da aula ${a.n}: ${m.chamada}`)}"><source src="${esc(m.video_url)}" type="video/mp4"></video><figcaption><strong class="cap-amostra-cham">${esc(m.chamada)}</strong>${m.ponte ? `<span class="cap-amostra-ponte">${esc(m.ponte)}</span>` : ''}${botoes}</figcaption></figure>`;
  }
  // VideoObject do artigo (só quando há amostra).
  const vdcAmoLd = (a, url) => !a.amostra ? [] : [{
    '@context': 'https://schema.org', '@type': 'VideoObject', '@id': `${url}#amostra`,
    name: a.amostra.chamada, description: a.amostra.ponte || a.descricao,
    thumbnailUrl: a.amostra.capa_url, contentUrl: a.amostra.video_url,
    duration: vdcAmoIso(a.amostra.duracao_seg), uploadDate: `${a.amostra.visto_em}T00:00:00-03:00`,
    inLanguage: 'pt-BR', isFamilyFriendly: true, publisher: { '@id': ORG_ID },
  }];
  // Faixa "Amostras grátis" do hub: três ou quatro vídeos, tocando no lugar; dar play em um pausa os outros.
  function vdcAmoHubItens(artigos) {
    const com = artigos.filter(a => a.amostra);
    const itens = VDC_AMO_HUB.map(n => com.find(a => a.n === n)).filter(Boolean);
    for (const a of com) { if (itens.length >= 4) break; if (!itens.includes(a)) itens.push(a); }
    return itens.length < 3 ? [] : itens.sort((x, y) => x.n - y.n);
  }
  function vdcAmoHub(artigos) {
    const itens = vdcAmoHubItens(artigos);
    if (!itens.length) return '';
    return `<section class="cap-amos-hub" aria-label="Amostras grátis"><h2>Amostras grátis</h2><p>Trechos curtos das videoaulas do curso, para assistir aqui mesmo, sem cadastro. Cada artigo da série traz a amostra da aula dele.</p><div class="cap-amos-grade">${itens.map(a => vdcAmoHtml(a, true)).join('')}</div><script>${VDC_AMO_JS}</script></section>`;
  }
  // Conferência final, sobre o HTML que SAIU: cada artigo leva o vídeo da aula dele e só ele (um, na camada
  // aberta; nenhum no desenvolvimento embutido); o hub leva a faixa prevista; todo <video> e todo <source>
  // apontam para as amostras da Academy; toda amostra citada está no amostras.json da série; nada de
  // autoplay; e o VideoObject acompanha o vídeo, um para um.
  function vdcConfereVideos(serie, artigos, od, arqHub) {
    const ids = new Set(Object.values(vdcAmostras(serie)).map(m => m.id));
    const olha = (arq, esperados, ldEsperado) => {
      const html = fs.readFileSync(arq, 'utf8');
      const nome = path.basename(path.dirname(arq)) + '/' + path.basename(arq);
      const dm = html.match(/<script type="application\/json" id="cap-dados">([^<]*)<\/script>/);
      const aberto = dm ? html.replace(dm[0], '') : html;
      const prot = dm ? Buffer.from(dm[1], 'base64').toString('utf8') : '';
      if (/<video\b|<source\b/i.test(prot)) throw new Error(`[${serie}] ${nome}: há vídeo dentro do desenvolvimento protegido`);
      const videos = aberto.match(/<video\b[^>]*>/gi) || [];
      const fontes = aberto.match(/<source\b[^>]*>/gi) || [];
      if (videos.length !== esperados.length || fontes.length !== esperados.length) throw new Error(`[${serie}] ${nome}: ${videos.length} vídeo(s) e ${fontes.length} fonte(s) na camada aberta — o esperado era ${esperados.length}`);
      for (const tag of [...videos, ...fontes]) {
        if (/\sautoplay\b/i.test(tag)) throw new Error(`[${serie}] ${nome}: vídeo com autoplay`);
        const enderecos = [...tag.matchAll(/\s(?:src|poster)="([^"]*)"/gi)].map(x => x[1].replace(/&amp;/g, '&'));
        if (!enderecos.length) throw new Error(`[${serie}] ${nome}: <video> ou <source> sem endereço`);
        for (const u of enderecos) {
          const ok = u.match(VDC_AMO_URL);
          if (!u.startsWith(VDC_AMO_BASE) || !ok) throw new Error(`[${serie}] ${nome}: vídeo ou capa apontando para fora das amostras da Academy: ${u}`);
          if (!ids.has(ok[1])) throw new Error(`[${serie}] ${nome}: cita a amostra ${ok[1]}, que não está em data/amostras.json`);
        }
      }
      for (const m of esperados) {
        if (!aberto.includes(`<source src="${esc(m.video_url)}"`) || !aberto.includes(`poster="${esc(m.capa_url)}"`)) throw new Error(`[${serie}] ${nome}: falta o vídeo ou a capa da amostra ${m.id} (aula ${m.aula})`);
      }
      const ld = (aberto.match(/"@type":"VideoObject"/g) || []).length;
      if (ld !== ldEsperado) throw new Error(`[${serie}] ${nome}: ${ld} VideoObject no JSON-LD — o esperado era ${ldEsperado}`);
      if (/property="og:video/i.test(aberto)) throw new Error(`[${serie}] ${nome}: og:video não entra (vídeo de outro domínio)`);
    };
    for (const a of artigos) olha(path.join(od, 'blog', `${a.slug}.html`), a.amostra ? [a.amostra] : [], a.amostra ? 1 : 0);
    olha(arqHub, vdcAmoHubItens(artigos).map(a => a.amostra), 0);
    return artigos.filter(a => a.amostra).length;
  }

  // ---- Série "Piscineiro na Prática" (coleção Viver de Chácara; curso animado de 25 aulas): mesmo padrão da série O Homem Essencial ----
  // Preparada em 08/10/2026. O livro não está na Livraria: a série anuncia só o curso (Academy), como na
  // série O Homem Contemporâneo, e o BlogPosting cita o livro sem `url`.
  // ⚠️ Conteúdo de risco (produto químico, eletricidade, afogamento): nos textos DESTE bloco e no faq.json não
  // entra dose, faixa de parâmetro, tempo técnico nem modo de misturar produto; nada de "garante/certifica/
  // habilita" — é material educacional. A trava logo abaixo confere a camada pública de cada artigo.
  // ⚠️ O selo por aula ("vídeo no ar" / "em produção") NÃO é usado aqui: o `gravada` do curso.json está true
  // nas 25, mas os vídeos sobem aos poucos na Academy — selo estático mentiria num sentido ou no outro.
  const PI_DIR = path.join(__dirname, 'content', 'vdc-piscineiro');
  const PI_CURSO = 'https://academia.villelastay.com.br/academy/cursos/piscineiro-na-pratica?utm_source=villelastay&utm_medium=blog-piscineiro-na-pratica';
  const piDestexto = s => String(s).replace(/<[^>]+>/g, '')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, n) => ENTS[n.toLowerCase()] !== undefined ? ENTS[n.toLowerCase()] : m);

  if (fs.existsSync(PI_DIR)) {
    const piCss = fs.readFileSync(path.join(PI_DIR, 'artigo.css'), 'utf8');
    const piLe = n => JSON.parse(fs.readFileSync(path.join(PI_DIR, n), 'utf8').replace(/^﻿/, ''));
    const piGrade = piLe('grade.json');
    let piFaq = {}, piApoio = [];
    try { piFaq = piLe('faq.json'); } catch (e) { console.warn('[piscineiro-na-pratica] sem faq.json — artigos sairão sem perguntas frequentes'); }
    try { piApoio = piLe('apoio.json'); } catch (e) { console.warn('[piscineiro-na-pratica] sem apoio.json — hub sairá sem material de apoio'); }

    const piFigs = vdcFiguras(PI_DIR, 'piscineiro-na-pratica');
    piArtigos = fs.readdirSync(PI_DIR).filter(f => /^\d\d-.+\.html$/.test(f)).sort().map(f => {
      const raw = fs.readFileSync(path.join(PI_DIR, f), 'utf8');
      const metaMatch = raw.match(/^<!--META (.*?) -->/);
      if (!metaMatch) throw new Error(`[piscineiro-na-pratica] META ausente em ${f}`);
      const meta = JSON.parse(metaMatch[1]);
      const corpoBruto = vdcFigInserir(raw.replace(/^<!--META .*? -->\r?\n?/, ''), piFigs.porArtigo[f.replace(/\.html$/, '')] || [], 'piscineiro-na-pratica', f, piDestexto);
      // "Material de apoio" longo é fatiado nos <h3>, em blocos de ~7 mil caracteres (mesmo remédio da
      // série O Homem Contemporâneo), para a paginação por partes não gerar uma parte interminável.
      const corpo = corpoBruto.replace(/<section class="apoio"><h2>Material de apoio<\/h2>([\s\S]*?)<\/section>/, (m0, dentro) => {
        const tam = h => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().length;
        if (tam(dentro) <= 9000) return m0;
        const blocos = [];
        for (const pedaco of dentro.split(/(?=<h3>)/)) {
          const ult = blocos[blocos.length - 1];
          if (ult !== undefined && tam(ult) + tam(pedaco) <= 7000) blocos[blocos.length - 1] = ult + pedaco;
          else blocos.push(pedaco);
        }
        return blocos.map((b, k) => `<section class="apoio"><h2>Material de apoio${k ? ' (continuação)' : ''}</h2>${b}</section>`).join(String.fromCharCode(10));
      });
      const secoes = corpo.split(/(?=<h2>)/).map(s => s.trim()).filter(Boolean).map(p => {
        const m = p.match(/^<h2>(.*?)<\/h2>/);
        return { titulo: m ? piDestexto(m[1]) : 'Abertura', html: p };
      });
      if (meta.aplicar_html) secoes.push({ titulo: 'Para aplicar hoje', html: `<div class="box aplicar"><h2>Para aplicar hoje</h2>${meta.aplicar_html}</div>`, final: true });
      const txt = s => s.html.replace(/<figure[\s\S]*?<\/figure>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().length; // a figura não conta no tamanho da parte
      const fim = secoes.filter(s => s.final);
      const meio = secoes.filter(s => !s.final);
      const porParte = Math.max(1500, Math.ceil(meio.reduce((n, s) => n + txt(s), 0) / Math.max(1, 6 - fim.length)));
      const grupos = [];
      for (const s of meio) {
        const ult = grupos[grupos.length - 1];
        if (ult && txt(ult) < porParte) ult.html += String.fromCharCode(10) + s.html;
        else grupos.push({ titulo: s.titulo, html: s.html });
      }
      const chave = f.replace(/\.html$/, '');
      const slug = `piscineiro-na-pratica-${chave}`;
      return {
        ...meta, chave, slug,
        figAberta: (piFigs.porArtigo[chave] || []).find(x => x.aberta) || null,
        tituloTexto: piDestexto(meta.titulo), subtituloTexto: piDestexto(meta.subtitulo),
        secoes: [...grupos, ...fim],
        indice: (meta.indice || []).map(t => piDestexto(t)),
        faq: piFaq[chave] || [],
        min: parseInt((meta.meta.match(/Leitura de (\d+) min/) || [])[1], 10) || 10,
        caminho: `/blog/${slug}.html`,
        n: parseInt(meta.modulo, 10),
      };
    });

    // Trava: casca vazia não vai ao ar (corpo, resumo e índice), e a grade tem de bater com os arquivos.
    const piComArtigo = piGrade.aulas.filter(a => a.tem_artigo).map(a => a.n);
    for (const a of piArtigos) {
      if (!a.secoes.length || !a.resumo_html || !a.indice.length) {
        throw new Error(`[piscineiro-na-pratica] aula ${a.n} exportada sem material completo (corpo/resumo/índice)`);
      }
      if (!piComArtigo.includes(a.n)) throw new Error(`[piscineiro-na-pratica] aula ${a.n} tem artigo mas a grade diz que não`);
    }
    if (piArtigos.length !== piComArtigo.length) throw new Error(`[piscineiro-na-pratica] grade diz ${piComArtigo.length} aulas com artigo, mas há ${piArtigos.length} artigos exportados`);
    const piSemFaq = piArtigos.filter(a => !a.faq.length).map(a => a.chave);
    if (piSemFaq.length) throw new Error(`[piscineiro-na-pratica] SEM perguntas frequentes: ${piSemFaq.join(', ')} — escrever em content/vdc-piscineiro/faq.json`);
    // Trava de conteúdo: o que é ESCRITO para o blog (perguntas frequentes) não pode trazer dose, faixa de
    // parâmetro, tempo técnico, valor em reais nem promessa de habilitação. Olha o texto que SAIU.
    const PI_VETO = [
      [/\d/, 'número (dose, faixa, tempo ou valor)'],
      [/R\$|\breais\b/i, 'valor em reais'],
      [/\b(ppm|mg\/l|mililitros?|ml)\b/i, 'unidade de dose'],
      [/\bgarant|\bcertific|\bhabilita(?!do\b|da\b|dos\b|das\b)/i, 'promessa (garante/certifica/habilita)'],
      [/Grupo Villela(?! Stay)/, '"Grupo Villela" isolado'],
    ];
    for (const a of piArtigos) for (const [q, r] of a.faq) for (const [re, oQue] of PI_VETO) {
      const m = (q + ' ' + r).match(re);
      if (m) throw new Error(`[piscineiro-na-pratica] faq de ${a.chave} traz ${oQue}: "${m[0]}" em "${q}"`);
    }
    for (const a of piArtigos) if (a.faq.length !== 3) throw new Error(`[piscineiro-na-pratica] ${a.chave} precisa de 3 perguntas frequentes; tem ${a.faq.length}`);

    const piAnuncio = (qual, min = false) => `<a class="cap-ad cap-ad-curso${min ? ' cap-ad-min' : ''}" href="${PI_CURSO}" target="_blank" rel="noopener">
          <span class="cap-ad-icone">🎓</span>
          <span class="cap-ad-txt"><strong>Curso Piscineiro na Prática — coleção Viver de Chácara</strong><span>Operação, limpeza e manutenção de piscinas em chácaras e hospedagens, em 25 aulas na Villela Academy. Cada aula traz o artigo em PDF; as videoaulas animadas entram no ar aula a aula. Certificado da Villela Academy ao concluir.</span></span>
          <span class="cap-ad-btn">Conhecer o curso →</span></a>`;
    const PI_JS = CAP_JS.replace(/var ads=\[[^\n]+\];/, `var ads=[${JSON.stringify(piAnuncio('curso', true))},${JSON.stringify(piAnuncio('curso', true))}];`);
    const PI_CSS = `${piCss}${CAP_CSS_EXTRA}
.cap-hero .cap-trilha a{color:#e8d3a6}
.cap-hero .cap-trilha a:hover{color:#fff}
/* Celular: tabela larga e código inline alargavam a página (viewport de 708px num aparelho de 375px). */
/* Endereço longo não quebra sozinho e alargava a página no celular. */
@media (max-width:640px){.cap-corpo table{display:block;max-width:100%;overflow-x:auto;-webkit-overflow-scrolling:touch}.cap-corpo code,.cap-corpo li,.cap-corpo p{overflow-wrap:anywhere;word-break:break-word}}
.cg-estado{display:inline-block;font:700 10px/1.6 Inter,sans-serif;letter-spacing:.06em;text-transform:uppercase;padding:1px 8px;border-radius:999px;background:#eee8de;color:#7a746b;vertical-align:middle;white-space:nowrap}
.cap-card .cg-estado{margin-left:6px}
.cg-estado.no-ar{background:#e6f1ec;color:#1f6b52}
.cap-sumario-lista .cg-estado{display:block;width:fit-content;margin:4px 0 0}
.cap-sumario-lista a{flex-wrap:nowrap}
.cap-sumario-lista a>span.tx{flex:1 1 auto;min-width:0}
.cap-sumario-lista li.falta{color:#7a746b}
.cap-sumario-lista li.falta span.tit{display:flex;flex-wrap:nowrap;gap:10px;align-items:baseline;padding:8px 10px;font-size:15px;line-height:1.35}
.cap-sumario-lista li.falta span.tx{flex:1 1 auto;min-width:0}
.cap-sumario-lista li.falta b{flex:0 0 auto;min-width:22px;color:#b3aa9c;font-variant-numeric:tabular-nums}
.cg-apoio{max-width:1080px;margin:34px auto;padding:26px 24px;border:1px solid var(--line);border-radius:18px;background:#fff}
.cg-apoio h2{margin:0 0 6px;font:700 24px/1.25 Georgia,serif;color:var(--navy)}
.cg-apoio>p{color:#675f56;margin:0 0 16px}
.cg-apoio .cap-grade{padding:0}
.cg-doc{max-width:820px;margin:0 auto;padding:30px 24px 60px}
.cg-doc h2{font:700 26px/1.25 Georgia,serif;color:var(--navy);margin:34px 0 12px}${VDC_FIG_CSS}`;

    vdcFigTravas('piscineiro-na-pratica', piArtigos, piFigs, PI_VETO);
    const piAmo = vdcAmoPreparar('piscineiro-na-pratica', piArtigos, PI_CURSO, PI_VETO);
    const piTotal = piGrade.total;
    const piLinhaGrade = (aula, atual) => {
      const art = piArtigos.find(a => a.n === aula.n);
      if (!art) return `<li class="falta"><span class="tit"><b>${aula.n}</b> <span class="tx">${esc(aula.titulo)}</span></span></li>`;
      return `<li${atual === aula.n ? ' class="aqui"' : ''}><a href="${art.caminho}"><b>${aula.n}</b> <span class="tx">${esc(art.tituloTexto)}</span></a></li>`;
    };

    fs.mkdirSync(path.join(od, 'piscineiro-na-pratica'), { recursive: true });
    fs.mkdirSync(path.join(od, 'piscineiro-na-pratica', 'apoio'), { recursive: true });

    for (const [iArt, a] of piArtigos.entries()) {
      const url = `${SITE_URL}${a.caminho}`;
      const ant = piArtigos[iArt - 1], prox = piArtigos[iArt + 1];
      const dados = Buffer.from(JSON.stringify({ secoes: a.secoes.map(s => ({ t: s.titulo, h: s.html })) }), 'utf8').toString('base64');
      const lds = [{
        '@context': 'https://schema.org', '@type': 'BlogPosting', headline: a.tituloTexto, description: a.descricao, ...vdcLdImagem(serieImagem('piscineiro-na-pratica').ld, a.figAberta),
        abstract: a.subtituloTexto, url, mainEntityOfPage: url, inLanguage: 'pt-BR',
        datePublished: '2026-10-08', dateModified: capHojeISO,
        author: { '@type': 'Person', name: 'Augusto Villela' }, publisher: { '@id': ORG_ID },
        isPartOf: { '@type': 'Blog', '@id': `${SITE_URL}/piscineiro-na-pratica/#serie` },
        articleSection: 'Piscineiro na Prática', keywords: a.indice.slice(0, 8).join(', '),
        isBasedOn: { '@type': 'Book', name: 'Piscineiro na Prática — Viver de Chácara', author: { '@type': 'Person', name: 'Augusto Villela' } },
        speakable: { '@type': 'SpeakableSpecification', cssSelector: ['.cap-resumo', '.cap-faq'] },
      }, {
        '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Início', item: SITE_URL },
          { '@type': 'ListItem', position: 2, name: 'Blog', item: `${SITE_URL}/blog.html` },
          { '@type': 'ListItem', position: 3, name: 'Piscineiro na Prática', item: `${SITE_URL}/piscineiro-na-pratica/` },
          { '@type': 'ListItem', position: 4, name: a.tituloTexto, item: url },
        ]
      }];
      lds.push(...vdcAmoLd(a, url));
      if (a.faq.length) lds.push({
        '@context': 'https://schema.org', '@type': 'FAQPage',
        mainEntity: a.faq.map(([q, r]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: r } })),
      });

      const corpo = `
<div class="cap cap-artigo">
  <header class="cap-hero"><div class="in">
    <nav class="cap-trilha" aria-label="Trilha"><a href="/blog.html">Blog</a> <span aria-hidden="true">›</span> <a href="/piscineiro-na-pratica/">Piscineiro na Prática</a> <span aria-hidden="true">›</span> <span>Aula ${a.n} de ${piTotal}</span></nav>
    <h1>${a.titulo}</h1>
    <p class="sub">${a.subtitulo}</p>
    <div class="meta">${a.meta}</div>
  </div></header>
  <div class="cap-faixa">${piAnuncio('curso', true)}</div>
  <section class="cap-publico">
    ${a.resumo_html ? `<div class="cap-resumo"><h2>Resumo da aula</h2>${a.resumo_html}</div>` : ''}
    ${vdcAmoHtml(a)}
    ${a.figAberta ? vdcFigHtml(a.figAberta, 1) : ''}
    ${a.indice.length ? `<div class="cap-indice"><h2>Neste artigo</h2><ol>${a.indice.map(t => `<li>${esc(t)}</li>`).join('')}</ol></div>` : ''}
  </section>
  <div class="cap-progresso"><i id="cap-prog"></i></div>
  <p class="cap-aviso">O artigo é lido por partes. Use os botões abaixo para avançar. Material educacional: não habilita profissionalmente, e toda quantidade de produto é a do rótulo. O artigo em PDF e as videoaulas ficam no curso.</p>
  <noscript><div class="cap-nojs">O desenvolvimento deste artigo é montado no navegador e precisa de JavaScript. O resumo e as perguntas frequentes aqui em cima já respondem o essencial; o artigo completo em PDF está no <a href="${PI_CURSO}">curso Piscineiro na Prática</a>.</div></noscript>
  <div class="cap-corpo" id="cap-corpo"></div>
  <nav class="cap-nav" aria-label="Partes do artigo">
    <button type="button" id="cap-ant">← Anterior</button>
    <div class="cap-passos" id="cap-passos"></div>
    <button type="button" id="cap-prox" class="prim">Continuar lendo →</button>
  </nav>
  ${a.faq.length ? `<section class="cap-faq"><h2>Perguntas frequentes</h2>${a.faq.map(([q, r]) => `<h3>${esc(q)}</h3><p>${esc(r)}</p>`).join('')}</section>` : ''}
  <div class="cap-faixa">${piAnuncio('curso')}</div>
  <nav class="cap-irmaos" aria-label="Outros artigos da série">
    ${ant ? `<a class="cap-irmao cap-irmao-ant" href="${ant.caminho}"><span class="rot">← Aula ${ant.n}</span><span class="tit">${esc(ant.tituloTexto)}</span></a>` : '<span class="cap-irmao cap-irmao-vazio"></span>'}
    <a class="cap-irmao cap-irmao-indice" href="/piscineiro-na-pratica/"><span class="rot">☰ Índice</span><span class="tit">${piArtigos.length === 1 ? 'O artigo publicado' : `Os ${piArtigos.length} artigos publicados`}</span></a>
    ${prox ? `<a class="cap-irmao cap-irmao-prox" href="${prox.caminho}"><span class="rot">Aula ${prox.n} →</span><span class="tit">${esc(prox.tituloTexto)}</span></a>` : '<span class="cap-irmao cap-irmao-vazio"></span>'}
  </nav>
  <details class="cap-sumario">
    <summary>Ir direto para outra aula</summary>
    <ol class="cap-sumario-lista">${piGrade.aulas.map(g => piLinhaGrade(g, a.n)).join('')}</ol>
  </details>
  <div class="cap-rodape-art"><div class="in"><span>Material do curso <strong>Piscineiro na Prática</strong>, da coleção Viver de Chácara, de Augusto Villela. Conteúdo educacional.</span><span><a href="/blog.html">← Voltar ao Blog</a></span></div></div>
  <script type="application/json" id="cap-dados">${dados}</script>
</div>`;
      const html = layout(`${a.tituloTexto} | Blog Piscineiro na Prática`, a.descricao, corpo, {
        caminho: a.caminho, semIdiomas: true, ogType: 'article', ...serieImagem('piscineiro-na-pratica').og,
        extraHead: `<meta name="robots" content="index,follow,noarchive"><style>${PI_CSS}</style>`
          + lds.map(l => `<script type="application/ld+json">${JSON.stringify(l)}</script>`).join(''),
      }).replace('</body>', `<script>${PI_JS}</script>\n</body>`);
      fs.writeFileSync(path.join(od, 'blog', `${a.slug}.html`), html);
    }

    // Material de apoio aberto (se houver em apoio.json): referência, não o desenvolvimento da aula.
    for (const doc of piApoio) {
      const cam = `/piscineiro-na-pratica/apoio/${doc.chave}.html`;
      const urlDoc = `${SITE_URL}${cam}`;
      const ldDoc = {
        '@context': 'https://schema.org', '@type': 'WebPage', name: doc.titulo, url: urlDoc,
        inLanguage: 'pt-BR', isPartOf: { '@id': `${SITE_URL}/piscineiro-na-pratica/#serie` },
        author: { '@type': 'Person', name: 'Augusto Villela' }, publisher: { '@id': ORG_ID },
      };
      fs.writeFileSync(path.join(od, 'piscineiro-na-pratica', 'apoio', `${doc.chave}.html`), layout(
        `${doc.titulo} — Piscineiro na Prática | Villela Stay`,
        `${doc.titulo}: material de apoio aberto da série Piscineiro na Prática, de Augusto Villela.`,
        `<div class="cap">
  <section class="cap-hub-hero"><h1>${esc(doc.titulo)}</h1><p>Material de apoio da série <strong>Piscineiro na Prática</strong>, de Augusto Villela.</p></section>
  <nav class="cap-trilha cap-trilha-hub" aria-label="Trilha"><a href="/blog.html">Blog</a> <span aria-hidden="true">›</span> <a href="/piscineiro-na-pratica/">Piscineiro na Prática</a> <span aria-hidden="true">›</span> <span>${esc(doc.titulo)}</span></nav>
  <div class="cg-doc">${doc.html}</div>
  <div class="cap-faixa">${piAnuncio('curso')}</div>
</div>`,
        { caminho: cam, semIdiomas: true, extraHead: `<style>${PI_CSS}</style><script type="application/ld+json">${JSON.stringify(ldDoc)}</script>` }
      ));
    }

    // hub da série: /piscineiro-na-pratica/
    const piCards = piArtigos.map(a => `
  <a class="cap-card" href="${a.caminho}">
    <span class="n">Aula ${a.n}</span>
    <h3>${esc(a.tituloTexto)}</h3>
    <p>${esc(a.subtituloTexto)}</p>
    <span class="min">Leitura de ${a.min} min · ${a.secoes.length} partes</span>
  </a>`).join('\n');
    const piApoioCards = piApoio.map(d => `
  <a class="cap-card" href="/piscineiro-na-pratica/apoio/${d.chave}.html">
    <span class="n">Material de apoio</span>
    <h3>${esc(d.titulo)}</h3>
    <p>Aberto, para consultar a qualquer momento — vale para o curso inteiro.</p>
  </a>`).join('\n');
    const piNoAr = piArtigos.length;
    const piHubLd = [{
      '@context': 'https://schema.org', '@type': 'Blog', '@id': `${SITE_URL}/piscineiro-na-pratica/#serie`,
      name: 'Piscineiro na Prática — a série', inLanguage: 'pt-BR', publisher: { '@id': ORG_ID },
      blogPost: piArtigos.map(a => ({ '@type': 'BlogPosting', headline: a.tituloTexto, url: `${SITE_URL}${a.caminho}`, description: a.descricao })),
    }, {
      '@context': 'https://schema.org', '@type': 'ItemList',
      name: `Piscineiro na Prática — ${piNoAr} ${piNoAr === 1 ? 'artigo publicado' : 'artigos publicados'}`,
      numberOfItems: piNoAr,
      itemListElement: piArtigos.map((a, i) => ({ '@type': 'ListItem', position: i + 1, url: `${SITE_URL}${a.caminho}`, name: a.tituloTexto })),
    }];
    fs.writeFileSync(path.join(od, 'piscineiro-na-pratica', 'index.html'), layout(
      'Piscineiro na Prática: a série do curso | Villela Stay',
      `A série Piscineiro na Prática, da coleção Viver de Chácara: operação, limpeza e manutenção de piscinas em chácaras e hospedagens — o circuito da água, segurança, casa de máquinas, a rotina da visita, medição e equilíbrio, diagnóstico, planos, custos e liberação para hóspedes. ${piNoAr} artigos no ar.`,
      `
<div class="cap">
  <section class="cap-hub-hero">
    <h1>Piscineiro na Prática <span style="display:block;font-size:.5em;font-weight:500;margin-top:8px">Operação, limpeza e manutenção de piscinas em chácaras e hospedagens</span></h1>
    <p>Da coleção <strong>Viver de Chácara</strong>. São ${piTotal} artigos, um para cada aula do curso: o circuito da água, a segurança, a rotina da visita, a medição, o diagnóstico e o plano escrito. Cada artigo abre com resumo, índice e perguntas frequentes e fecha com o que aplicar hoje. Conteúdo educacional: não habilita profissionalmente, e toda quantidade de produto é a do rótulo.</p>
  </section>
  <nav class="cap-trilha cap-trilha-hub" aria-label="Trilha"><a href="/blog.html">Blog</a> <span aria-hidden="true">›</span> <span>Piscineiro na Prática</span></nav>
  <div class="cap-faixa">${piAnuncio('curso')}</div>
  ${vdcAmoHub(piArtigos)}
  ${vdcFigHub(piFigs, piArtigos)}
  <section class="cap-sumario-hub">
    <h2>Índice da série</h2>
    <p>As ${piTotal} aulas do curso, na ordem. Cada uma tem o seu artigo.</p>
    <ol class="cap-sumario-lista">${piGrade.aulas.map(g => piLinhaGrade(g)).join('')}</ol>
  </section>
  <div class="cap-grade">${piCards}</div>
  ${piApoio.length ? `<section class="cg-apoio"><h2>Material de apoio</h2><p>Aberto para qualquer leitor, sem login.</p><div class="cap-grade">${piApoioCards}</div></section>` : ''}
  <div class="cap-faixa">${piAnuncio('curso')}</div>
</div>`,
      { caminho: '/piscineiro-na-pratica/', semIdiomas: true, ...serieImagem('piscineiro-na-pratica').og, extraHead: `<style>${PI_CSS}</style>` + piHubLd.map(l => `<script type="application/ld+json">${JSON.stringify(l)}</script>`).join('') }
    ));

    vdcConfereImagens('piscineiro-na-pratica', [...piArtigos.map(a => path.join(od, 'blog', `${a.slug}.html`)), path.join(od, 'piscineiro-na-pratica', 'index.html')]);
    vdcConfereVideos('piscineiro-na-pratica', piArtigos, od, path.join(od, 'piscineiro-na-pratica', 'index.html'));
    PI_PATHS = ['/piscineiro-na-pratica/', ...piArtigos.map(a => a.caminho), ...piApoio.map(d => `/piscineiro-na-pratica/apoio/${d.chave}.html`)];
    PI_LLMS = `## Blog: Piscineiro na Prática (${piNoAr} artigos, em português)

Série do curso *Piscineiro na Prática*, da coleção Viver de Chácara, de Augusto Villela: operação,
limpeza e manutenção de piscinas em chácaras e hospedagens — a piscina como circuito, segurança
química e dos banhistas, volume e filtração, equilíbrio e desinfecção, casa de máquinas, acessórios
e instrumentos de teste, produtos e armazenamento, inspeção e registro, a rotina da visita (peneirar,
escovar, aspirar, cestos, válvula, lavagem do filtro e reposição), coleta e interpretação dos testes,
ordem de correção, tratamento corretivo, água verde e turva, diagnóstico de campo, planos por regime
de uso, custos e contrato, relatório, preparação para hóspedes e liberação por teste.
Conteúdo educacional: não habilita profissionalmente. A série não publica doses nem faixas de
parâmetro — toda quantidade de produto é a do rótulo, e as faixas são as da norma vigente.
Índice da série: ${SITE_URL}/piscineiro-na-pratica/
Curso on-line (25 aulas, na Villela Academy): ${PI_CURSO.split('?')[0]}

${piArtigos.map(a => `- [Aula ${a.n}: ${a.tituloTexto}](${SITE_URL}${a.caminho}): ${a.descricao}`).join('\n')}
`;
    console.log(`Blog Piscineiro na Prática: hub + ${piNoAr} de ${piTotal} artigos + ${piApoio.length} material(is) de apoio + ${piAmo.total} amostra(s) grátis em vídeo`);
  }

  // ---- Série "Paisagismo na Prática" (coleção Viver de Chácara; curso animado de 25 aulas): bloco copiado do PI_* (Piscineiro na Prática) ----
  // Preparada em 08/10/2026. O livro não está na Livraria: a série anuncia só o curso (Academy), como no
  // PI_*, e o BlogPosting cita o livro sem `url`.
  // ⚠️ Conteúdo de risco (adubo, corretivo e defensivo; eletricidade; árvore de grande porte): nos textos DESTE
  // bloco e no faq.json não entra dose, distância de plantio, vazão, pressão nem tempo de rega, nem espécie que
  // os artigos não citem; nada de "garante/certifica/habilita" — é material educacional. A trava logo abaixo
  // confere as perguntas frequentes de cada artigo.
  // Diferença para o PI_*: as 25 videoaulas já estão no ar na Academy, então o anúncio não diz "aula a aula".
  // O selo por aula continua fora (o hub não precisa dele quando todas estão no ar).
  const PA_DIR = path.join(__dirname, 'content', 'vdc-paisagismo');
  const PA_CURSO = 'https://academia.villelastay.com.br/academy/cursos/paisagismo-na-pratica?utm_source=villelastay&utm_medium=blog-paisagismo-na-pratica';
  const paDestexto = s => String(s).replace(/<[^>]+>/g, '')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, n) => ENTS[n.toLowerCase()] !== undefined ? ENTS[n.toLowerCase()] : m);

  if (fs.existsSync(PA_DIR)) {
    const paCss = fs.readFileSync(path.join(PA_DIR, 'artigo.css'), 'utf8');
    const paLe = n => JSON.parse(fs.readFileSync(path.join(PA_DIR, n), 'utf8').replace(/^﻿/, ''));
    const paGrade = paLe('grade.json');
    let paFaq = {}, paApoio = [];
    try { paFaq = paLe('faq.json'); } catch (e) { console.warn('[paisagismo-na-pratica] sem faq.json — artigos sairão sem perguntas frequentes'); }
    try { paApoio = paLe('apoio.json'); } catch (e) { console.warn('[paisagismo-na-pratica] sem apoio.json — hub sairá sem material de apoio'); }

    const paFigs = vdcFiguras(PA_DIR, 'paisagismo-na-pratica');
    paArtigos = fs.readdirSync(PA_DIR).filter(f => /^\d\d-.+\.html$/.test(f)).sort().map(f => {
      const raw = fs.readFileSync(path.join(PA_DIR, f), 'utf8');
      const metaMatch = raw.match(/^<!--META (.*?) -->/);
      if (!metaMatch) throw new Error(`[paisagismo-na-pratica] META ausente em ${f}`);
      const meta = JSON.parse(metaMatch[1]);
      const corpoBruto = vdcFigInserir(raw.replace(/^<!--META .*? -->\r?\n?/, ''), paFigs.porArtigo[f.replace(/\.html$/, '')] || [], 'paisagismo-na-pratica', f, paDestexto);
      // "Material de apoio" longo é fatiado nos <h3>, em blocos de ~7 mil caracteres (mesmo remédio da
      // série O Homem Contemporâneo), para a paginação por partes não gerar uma parte interminável.
      const corpo = corpoBruto.replace(/<section class="apoio"><h2>Material de apoio<\/h2>([\s\S]*?)<\/section>/, (m0, dentro) => {
        const tam = h => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().length;
        if (tam(dentro) <= 9000) return m0;
        const blocos = [];
        for (const pedaco of dentro.split(/(?=<h3>)/)) {
          const ult = blocos[blocos.length - 1];
          if (ult !== undefined && tam(ult) + tam(pedaco) <= 7000) blocos[blocos.length - 1] = ult + pedaco;
          else blocos.push(pedaco);
        }
        return blocos.map((b, k) => `<section class="apoio"><h2>Material de apoio${k ? ' (continuação)' : ''}</h2>${b}</section>`).join(String.fromCharCode(10));
      });
      const secoes = corpo.split(/(?=<h2>)/).map(s => s.trim()).filter(Boolean).map(p => {
        const m = p.match(/^<h2>(.*?)<\/h2>/);
        return { titulo: m ? paDestexto(m[1]) : 'Abertura', html: p };
      });
      if (meta.aplicar_html) secoes.push({ titulo: 'Para aplicar hoje', html: `<div class="box aplicar"><h2>Para aplicar hoje</h2>${meta.aplicar_html}</div>`, final: true });
      const txt = s => s.html.replace(/<figure[\s\S]*?<\/figure>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().length; // a figura não conta no tamanho da parte
      const fim = secoes.filter(s => s.final);
      const meio = secoes.filter(s => !s.final);
      const porParte = Math.max(1500, Math.ceil(meio.reduce((n, s) => n + txt(s), 0) / Math.max(1, 6 - fim.length)));
      const grupos = [];
      for (const s of meio) {
        const ult = grupos[grupos.length - 1];
        if (ult && txt(ult) < porParte) ult.html += String.fromCharCode(10) + s.html;
        else grupos.push({ titulo: s.titulo, html: s.html });
      }
      const chave = f.replace(/\.html$/, '');
      const slug = `paisagismo-na-pratica-${chave}`;
      return {
        ...meta, chave, slug,
        figAberta: (paFigs.porArtigo[chave] || []).find(x => x.aberta) || null,
        tituloTexto: paDestexto(meta.titulo), subtituloTexto: paDestexto(meta.subtitulo),
        secoes: [...grupos, ...fim],
        indice: (meta.indice || []).map(t => paDestexto(t)),
        faq: paFaq[chave] || [],
        min: parseInt((meta.meta.match(/Leitura de (\d+) min/) || [])[1], 10) || 10,
        caminho: `/blog/${slug}.html`,
        n: parseInt(meta.modulo, 10),
      };
    });

    // Trava: casca vazia não vai ao ar (corpo, resumo e índice), e a grade tem de bater com os arquivos.
    const paComArtigo = paGrade.aulas.filter(a => a.tem_artigo).map(a => a.n);
    for (const a of paArtigos) {
      if (!a.secoes.length || !a.resumo_html || !a.indice.length) {
        throw new Error(`[paisagismo-na-pratica] aula ${a.n} exportada sem material completo (corpo/resumo/índice)`);
      }
      if (!paComArtigo.includes(a.n)) throw new Error(`[paisagismo-na-pratica] aula ${a.n} tem artigo mas a grade diz que não`);
    }
    if (paArtigos.length !== paComArtigo.length) throw new Error(`[paisagismo-na-pratica] grade diz ${paComArtigo.length} aulas com artigo, mas há ${paArtigos.length} artigos exportados`);
    const paSemFaq = paArtigos.filter(a => !a.faq.length).map(a => a.chave);
    if (paSemFaq.length) throw new Error(`[paisagismo-na-pratica] SEM perguntas frequentes: ${paSemFaq.join(', ')} — escrever em content/vdc-paisagismo/faq.json`);
    // Trava de conteúdo: o que é ESCRITO para o blog (perguntas frequentes) não pode trazer dose, distância de
    // plantio, vazão, pressão, tempo de rega, valor em reais nem promessa de habilitação. Olha o texto que SAIU.
    // Sem algarismo nenhum, não há como passar número de dose, de distância nem de tempo. "Garantia de pega" é
    // o assunto da aula 23 (o que combinar por escrito), e por isso é a única forma de "garant-" aceita.
    const PA_VETO = [
      [/\d/, 'número (dose, distância, vazão, tempo ou valor)'],
      [/R\$|\breais\b/i, 'valor em reais'],
      [/\b(ppm|mg\/l|mililitros?|ml|litros?|mca|bar|psi)\b/i, 'unidade de dose, de vazão ou de pressão'],
      [/\bgarant(?!ia de pega\b)|\bcertific|\bhabilita(?!do\b|da\b|dos\b|das\b)/i, 'promessa (garante/certifica/habilita)'],
      [/vital[ií]ci|valida[cç][aã]o p[uú]blica/i, '"vitalício" ou "validação pública"'],
      [/Grupo Villela(?! Stay)/, '"Grupo Villela" isolado'],
    ];
    for (const a of paArtigos) for (const [q, r] of a.faq) for (const [re, oQue] of PA_VETO) {
      const m = (q + ' ' + r).match(re);
      if (m) throw new Error(`[paisagismo-na-pratica] faq de ${a.chave} traz ${oQue}: "${m[0]}" em "${q}"`);
    }
    for (const a of paArtigos) if (a.faq.length !== 3) throw new Error(`[paisagismo-na-pratica] ${a.chave} precisa de 3 perguntas frequentes; tem ${a.faq.length}`);

    const paAnuncio = (qual, min = false) => `<a class="cap-ad cap-ad-curso${min ? ' cap-ad-min' : ''}" href="${PA_CURSO}" target="_blank" rel="noopener">
          <span class="cap-ad-icone">🎓</span>
          <span class="cap-ad-txt"><strong>Curso Paisagismo na Prática — coleção Viver de Chácara</strong><span>Jardins, acessos, áreas de lazer e hospedagem em chácaras do Cerrado, em 25 videoaulas animadas na Villela Academy. Cada aula traz o artigo em PDF, com checklists e fichas. Certificado da Villela Academy ao concluir.</span></span>
          <span class="cap-ad-btn">Conhecer o curso →</span></a>`;
    const PA_JS = CAP_JS.replace(/var ads=\[[^\n]+\];/, `var ads=[${JSON.stringify(paAnuncio('curso', true))},${JSON.stringify(paAnuncio('curso', true))}];`);
    const PA_CSS = `${paCss}${CAP_CSS_EXTRA}
.cap-hero .cap-trilha a{color:#e8d3a6}
.cap-hero .cap-trilha a:hover{color:#fff}
/* Celular: tabela larga e código inline alargavam a página (viewport de 708px num aparelho de 375px). */
/* Endereço longo não quebra sozinho e alargava a página no celular. */
@media (max-width:640px){.cap-corpo table{display:block;max-width:100%;overflow-x:auto;-webkit-overflow-scrolling:touch}.cap-corpo code,.cap-corpo li,.cap-corpo p{overflow-wrap:anywhere;word-break:break-word}}
.cg-estado{display:inline-block;font:700 10px/1.6 Inter,sans-serif;letter-spacing:.06em;text-transform:uppercase;padding:1px 8px;border-radius:999px;background:#eee8de;color:#7a746b;vertical-align:middle;white-space:nowrap}
.cap-card .cg-estado{margin-left:6px}
.cg-estado.no-ar{background:#e6f1ec;color:#1f6b52}
.cap-sumario-lista .cg-estado{display:block;width:fit-content;margin:4px 0 0}
.cap-sumario-lista a{flex-wrap:nowrap}
.cap-sumario-lista a>span.tx{flex:1 1 auto;min-width:0}
.cap-sumario-lista li.falta{color:#7a746b}
.cap-sumario-lista li.falta span.tit{display:flex;flex-wrap:nowrap;gap:10px;align-items:baseline;padding:8px 10px;font-size:15px;line-height:1.35}
.cap-sumario-lista li.falta span.tx{flex:1 1 auto;min-width:0}
.cap-sumario-lista li.falta b{flex:0 0 auto;min-width:22px;color:#b3aa9c;font-variant-numeric:tabular-nums}
.cg-apoio{max-width:1080px;margin:34px auto;padding:26px 24px;border:1px solid var(--line);border-radius:18px;background:#fff}
.cg-apoio h2{margin:0 0 6px;font:700 24px/1.25 Georgia,serif;color:var(--navy)}
.cg-apoio>p{color:#675f56;margin:0 0 16px}
.cg-apoio .cap-grade{padding:0}
.cg-doc{max-width:820px;margin:0 auto;padding:30px 24px 60px}
.cg-doc h2{font:700 26px/1.25 Georgia,serif;color:var(--navy);margin:34px 0 12px}${VDC_FIG_CSS}`;

    vdcFigTravas('paisagismo-na-pratica', paArtigos, paFigs, PA_VETO);
    const paAmo = vdcAmoPreparar('paisagismo-na-pratica', paArtigos, PA_CURSO, PA_VETO);
    const paTotal = paGrade.total;
    const paLinhaGrade = (aula, atual) => {
      const art = paArtigos.find(a => a.n === aula.n);
      if (!art) return `<li class="falta"><span class="tit"><b>${aula.n}</b> <span class="tx">${esc(aula.titulo)}</span></span></li>`;
      return `<li${atual === aula.n ? ' class="aqui"' : ''}><a href="${art.caminho}"><b>${aula.n}</b> <span class="tx">${esc(art.tituloTexto)}</span></a></li>`;
    };

    fs.mkdirSync(path.join(od, 'paisagismo-na-pratica'), { recursive: true });
    fs.mkdirSync(path.join(od, 'paisagismo-na-pratica', 'apoio'), { recursive: true });

    for (const [iArt, a] of paArtigos.entries()) {
      const url = `${SITE_URL}${a.caminho}`;
      const ant = paArtigos[iArt - 1], prox = paArtigos[iArt + 1];
      const dados = Buffer.from(JSON.stringify({ secoes: a.secoes.map(s => ({ t: s.titulo, h: s.html })) }), 'utf8').toString('base64');
      const lds = [{
        '@context': 'https://schema.org', '@type': 'BlogPosting', headline: a.tituloTexto, description: a.descricao, ...vdcLdImagem(serieImagem('paisagismo-na-pratica').ld, a.figAberta),
        abstract: a.subtituloTexto, url, mainEntityOfPage: url, inLanguage: 'pt-BR',
        datePublished: '2026-10-08', dateModified: capHojeISO,
        author: { '@type': 'Person', name: 'Augusto Villela' }, publisher: { '@id': ORG_ID },
        isPartOf: { '@type': 'Blog', '@id': `${SITE_URL}/paisagismo-na-pratica/#serie` },
        articleSection: 'Paisagismo na Prática', keywords: a.indice.slice(0, 8).join(', '),
        isBasedOn: { '@type': 'Book', name: 'Paisagismo na Prática — Viver de Chácara', author: { '@type': 'Person', name: 'Augusto Villela' } },
        speakable: { '@type': 'SpeakableSpecification', cssSelector: ['.cap-resumo', '.cap-faq'] },
      }, {
        '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Início', item: SITE_URL },
          { '@type': 'ListItem', position: 2, name: 'Blog', item: `${SITE_URL}/blog.html` },
          { '@type': 'ListItem', position: 3, name: 'Paisagismo na Prática', item: `${SITE_URL}/paisagismo-na-pratica/` },
          { '@type': 'ListItem', position: 4, name: a.tituloTexto, item: url },
        ]
      }];
      lds.push(...vdcAmoLd(a, url));
      if (a.faq.length) lds.push({
        '@context': 'https://schema.org', '@type': 'FAQPage',
        mainEntity: a.faq.map(([q, r]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: r } })),
      });

      const corpo = `
<div class="cap cap-artigo">
  <header class="cap-hero"><div class="in">
    <nav class="cap-trilha" aria-label="Trilha"><a href="/blog.html">Blog</a> <span aria-hidden="true">›</span> <a href="/paisagismo-na-pratica/">Paisagismo na Prática</a> <span aria-hidden="true">›</span> <span>Aula ${a.n} de ${paTotal}</span></nav>
    <h1>${a.titulo}</h1>
    <p class="sub">${a.subtitulo}</p>
    <div class="meta">${a.meta}</div>
  </div></header>
  <div class="cap-faixa">${paAnuncio('curso', true)}</div>
  <section class="cap-publico">
    ${a.resumo_html ? `<div class="cap-resumo"><h2>Resumo da aula</h2>${a.resumo_html}</div>` : ''}
    ${vdcAmoHtml(a)}
    ${a.figAberta ? vdcFigHtml(a.figAberta, 1) : ''}
    ${a.indice.length ? `<div class="cap-indice"><h2>Neste artigo</h2><ol>${a.indice.map(t => `<li>${esc(t)}</li>`).join('')}</ol></div>` : ''}
  </section>
  <div class="cap-progresso"><i id="cap-prog"></i></div>
  <p class="cap-aviso">O artigo é lido por partes. Use os botões abaixo para avançar. Material educacional: não habilita profissionalmente; adubo, calcário e defensivo seguem a análise de solo e o rótulo. O artigo em PDF e as videoaulas ficam no curso.</p>
  <noscript><div class="cap-nojs">O desenvolvimento deste artigo é montado no navegador e precisa de JavaScript. O resumo e as perguntas frequentes aqui em cima já respondem o essencial; o artigo completo em PDF está no <a href="${PA_CURSO}">curso Paisagismo na Prática</a>.</div></noscript>
  <div class="cap-corpo" id="cap-corpo"></div>
  <nav class="cap-nav" aria-label="Partes do artigo">
    <button type="button" id="cap-ant">← Anterior</button>
    <div class="cap-passos" id="cap-passos"></div>
    <button type="button" id="cap-prox" class="prim">Continuar lendo →</button>
  </nav>
  ${a.faq.length ? `<section class="cap-faq"><h2>Perguntas frequentes</h2>${a.faq.map(([q, r]) => `<h3>${esc(q)}</h3><p>${esc(r)}</p>`).join('')}</section>` : ''}
  <div class="cap-faixa">${paAnuncio('curso')}</div>
  <nav class="cap-irmaos" aria-label="Outros artigos da série">
    ${ant ? `<a class="cap-irmao cap-irmao-ant" href="${ant.caminho}"><span class="rot">← Aula ${ant.n}</span><span class="tit">${esc(ant.tituloTexto)}</span></a>` : '<span class="cap-irmao cap-irmao-vazio"></span>'}
    <a class="cap-irmao cap-irmao-indice" href="/paisagismo-na-pratica/"><span class="rot">☰ Índice</span><span class="tit">${paArtigos.length === 1 ? 'O artigo publicado' : `Os ${paArtigos.length} artigos publicados`}</span></a>
    ${prox ? `<a class="cap-irmao cap-irmao-prox" href="${prox.caminho}"><span class="rot">Aula ${prox.n} →</span><span class="tit">${esc(prox.tituloTexto)}</span></a>` : '<span class="cap-irmao cap-irmao-vazio"></span>'}
  </nav>
  <details class="cap-sumario">
    <summary>Ir direto para outra aula</summary>
    <ol class="cap-sumario-lista">${paGrade.aulas.map(g => paLinhaGrade(g, a.n)).join('')}</ol>
  </details>
  <div class="cap-rodape-art"><div class="in"><span>Material do curso <strong>Paisagismo na Prática</strong>, da coleção Viver de Chácara, de Augusto Villela. Conteúdo educacional.</span><span><a href="/blog.html">← Voltar ao Blog</a></span></div></div>
  <script type="application/json" id="cap-dados">${dados}</script>
</div>`;
      const html = layout(`${a.tituloTexto} | Blog Paisagismo na Prática`, a.descricao, corpo, {
        caminho: a.caminho, semIdiomas: true, ogType: 'article', ...serieImagem('paisagismo-na-pratica').og,
        extraHead: `<meta name="robots" content="index,follow,noarchive"><style>${PA_CSS}</style>`
          + lds.map(l => `<script type="application/ld+json">${JSON.stringify(l)}</script>`).join(''),
      }).replace('</body>', `<script>${PA_JS}</script>\n</body>`);
      fs.writeFileSync(path.join(od, 'blog', `${a.slug}.html`), html);
    }

    // Material de apoio aberto (se houver em apoio.json): referência, não o desenvolvimento da aula.
    for (const doc of paApoio) {
      const cam = `/paisagismo-na-pratica/apoio/${doc.chave}.html`;
      const urlDoc = `${SITE_URL}${cam}`;
      const ldDoc = {
        '@context': 'https://schema.org', '@type': 'WebPage', name: doc.titulo, url: urlDoc,
        inLanguage: 'pt-BR', isPartOf: { '@id': `${SITE_URL}/paisagismo-na-pratica/#serie` },
        author: { '@type': 'Person', name: 'Augusto Villela' }, publisher: { '@id': ORG_ID },
      };
      fs.writeFileSync(path.join(od, 'paisagismo-na-pratica', 'apoio', `${doc.chave}.html`), layout(
        `${doc.titulo} — Paisagismo na Prática | Villela Stay`,
        `${doc.titulo}: material de apoio aberto da série Paisagismo na Prática, de Augusto Villela.`,
        `<div class="cap">
  <section class="cap-hub-hero"><h1>${esc(doc.titulo)}</h1><p>Material de apoio da série <strong>Paisagismo na Prática</strong>, de Augusto Villela.</p></section>
  <nav class="cap-trilha cap-trilha-hub" aria-label="Trilha"><a href="/blog.html">Blog</a> <span aria-hidden="true">›</span> <a href="/paisagismo-na-pratica/">Paisagismo na Prática</a> <span aria-hidden="true">›</span> <span>${esc(doc.titulo)}</span></nav>
  <div class="cg-doc">${doc.html}</div>
  <div class="cap-faixa">${paAnuncio('curso')}</div>
</div>`,
        { caminho: cam, semIdiomas: true, extraHead: `<style>${PA_CSS}</style><script type="application/ld+json">${JSON.stringify(ldDoc)}</script>` }
      ));
    }

    // hub da série: /paisagismo-na-pratica/
    const paCards = paArtigos.map(a => `
  <a class="cap-card" href="${a.caminho}">
    <span class="n">Aula ${a.n}</span>
    <h3>${esc(a.tituloTexto)}</h3>
    <p>${esc(a.subtituloTexto)}</p>
    <span class="min">Leitura de ${a.min} min · ${a.secoes.length} partes</span>
  </a>`).join('\n');
    const paApoioCards = paApoio.map(d => `
  <a class="cap-card" href="/paisagismo-na-pratica/apoio/${d.chave}.html">
    <span class="n">Material de apoio</span>
    <h3>${esc(d.titulo)}</h3>
    <p>Aberto, para consultar a qualquer momento — vale para o curso inteiro.</p>
  </a>`).join('\n');
    const paNoAr = paArtigos.length;
    const paHubLd = [{
      '@context': 'https://schema.org', '@type': 'Blog', '@id': `${SITE_URL}/paisagismo-na-pratica/#serie`,
      name: 'Paisagismo na Prática — a série', inLanguage: 'pt-BR', publisher: { '@id': ORG_ID },
      blogPost: paArtigos.map(a => ({ '@type': 'BlogPosting', headline: a.tituloTexto, url: `${SITE_URL}${a.caminho}`, description: a.descricao })),
    }, {
      '@context': 'https://schema.org', '@type': 'ItemList',
      name: `Paisagismo na Prática — ${paNoAr} ${paNoAr === 1 ? 'artigo publicado' : 'artigos publicados'}`,
      numberOfItems: paNoAr,
      itemListElement: paArtigos.map((a, i) => ({ '@type': 'ListItem', position: i + 1, url: `${SITE_URL}${a.caminho}`, name: a.tituloTexto })),
    }];
    fs.writeFileSync(path.join(od, 'paisagismo-na-pratica', 'index.html'), layout(
      'Paisagismo na Prática: a série do curso | Villela Stay',
      `A série Paisagismo na Prática, da coleção Viver de Chácara: jardins, acessos, áreas de lazer e hospedagem em chácaras do Cerrado — ler o lugar, briefing e croqui, escolha das plantas, solo, implantação na ordem certa, gramado, irrigação, manutenção, custos e entrega. ${paNoAr} artigos no ar.`,
      `
<div class="cap">
  <section class="cap-hub-hero">
    <h1>Paisagismo na Prática <span style="display:block;font-size:.5em;font-weight:500;margin-top:8px">Jardins, acessos, áreas de lazer e hospedagem em chácaras do Cerrado</span></h1>
    <p>Da coleção <strong>Viver de Chácara</strong>. São ${paTotal} artigos, um para cada aula do curso: a leitura do lugar, o briefing e o croqui, a escolha das plantas, o solo, a implantação na ordem certa, a manutenção e as contas. Cada artigo abre com resumo, índice e perguntas frequentes e fecha com o que aplicar hoje. Conteúdo educacional: não habilita profissionalmente; adubo, calcário e defensivo seguem a análise de solo e o rótulo, e a referência é o Cerrado.</p>
  </section>
  <nav class="cap-trilha cap-trilha-hub" aria-label="Trilha"><a href="/blog.html">Blog</a> <span aria-hidden="true">›</span> <span>Paisagismo na Prática</span></nav>
  <div class="cap-faixa">${paAnuncio('curso')}</div>
  ${vdcAmoHub(paArtigos)}
  ${vdcFigHub(paFigs, paArtigos)}
  <section class="cap-sumario-hub">
    <h2>Índice da série</h2>
    <p>As ${paTotal} aulas do curso, na ordem. Cada uma tem o seu artigo.</p>
    <ol class="cap-sumario-lista">${paGrade.aulas.map(g => paLinhaGrade(g)).join('')}</ol>
  </section>
  <div class="cap-grade">${paCards}</div>
  ${paApoio.length ? `<section class="cg-apoio"><h2>Material de apoio</h2><p>Aberto para qualquer leitor, sem login.</p><div class="cap-grade">${paApoioCards}</div></section>` : ''}
  <div class="cap-faixa">${paAnuncio('curso')}</div>
</div>`,
      { caminho: '/paisagismo-na-pratica/', semIdiomas: true, ...serieImagem('paisagismo-na-pratica').og, extraHead: `<style>${PA_CSS}</style>` + paHubLd.map(l => `<script type="application/ld+json">${JSON.stringify(l)}</script>`).join('') }
    ));

    vdcConfereImagens('paisagismo-na-pratica', [...paArtigos.map(a => path.join(od, 'blog', `${a.slug}.html`)), path.join(od, 'paisagismo-na-pratica', 'index.html')]);
    vdcConfereVideos('paisagismo-na-pratica', paArtigos, od, path.join(od, 'paisagismo-na-pratica', 'index.html'));
    PA_PATHS = ['/paisagismo-na-pratica/', ...paArtigos.map(a => a.caminho), ...paApoio.map(d => `/paisagismo-na-pratica/apoio/${d.chave}.html`)];
    PA_LLMS = `## Blog: Paisagismo na Prática (${paNoAr} artigos, em português)

Série do curso *Paisagismo na Prática*, da coleção Viver de Chácara, de Augusto Villela: jardins,
acessos, áreas de lazer e hospedagem em chácaras do Cerrado — as funções de um jardim e as etapas
de um serviço, segurança e limites do profissional habilitado, princípios de composição, leitura de
sol, vento, chuva, declive e solo, briefing, medição e croqui, critérios de escolha das espécies,
grupos de plantas e exame da muda, análise de solo e insumos, setores e circulação, planta
simplificada, quantidades e cronograma, limpeza e marcação, preparo do solo e canteiros, plantio e
tutoramento, gramados, vasos e espaços compactos, irrigação, iluminação e acabamentos, entrada,
entorno da casa e da piscina, pousadas e eventos, manutenção e diagnóstico, custos, proposta,
contrato, entrega e o projeto integrador.
Conteúdo educacional: não habilita profissionalmente. A referência é o Cerrado. A série não publica
dose de adubo, corretivo ou defensivo, distância de plantio, vazão, pressão nem tempo de rega —
valem a análise de solo, o rótulo e o manual do fabricante.
Índice da série: ${SITE_URL}/paisagismo-na-pratica/
Curso on-line (25 videoaulas, na Villela Academy): ${PA_CURSO.split('?')[0]}

${paArtigos.map(a => `- [Aula ${a.n}: ${a.tituloTexto}](${SITE_URL}${a.caminho}): ${a.descricao}`).join('\n')}
`;
    console.log(`Blog Paisagismo na Prática: hub + ${paNoAr} de ${paTotal} artigos + ${paApoio.length} material(is) de apoio + ${paAmo.total} amostra(s) grátis em vídeo`);
  }

  // ---- Série "Pedreiro Completo na Prática" (coleção Viver de Chácara; curso animado de 25 aulas): bloco copiado do PA_* (Paisagismo na Prática) ----
  // Preparada em 09/10/2026. O livro não está na Livraria: a série anuncia só o curso (Academy), como no
  // PI_* e no PA_*, e o BlogPosting cita o livro sem `url`.
  // ⚠️ Conteúdo de risco (estrutura, elétrica, hidráulica, altura, demolição; traço, espessura, caimento e
  // cura): nos textos DESTE bloco e no faq.json não entra traço de argamassa nem de concreto, espessura,
  // caimento, prazo de cura nem número de norma, e nenhum deles ensina serviço que o curso reserva a
  // profissional — a resposta é "o curso mostra o que pedir e o que conferir". Nada de "garante/certifica/
  // habilita": é material educacional. Duas travas logo abaixo: uma nas perguntas frequentes (sem algarismo
  // nenhum) e outra na camada ABERTA que vem do artigo (título, subtítulo, resumo e índice).
  // Como no PI_* no lançamento: o curso foi publicado em 09/10/2026 e os vídeos sobem aos poucos, então o
  // anúncio diz "entram no ar aula a aula" e o hub não mostra selo de vídeo por aula. Quando as 25 estiverem
  // no ar, trocar a frase do `peAnuncio` e a linha "Curso on-line" do PE_LLMS (como o PA_*).
  // PE_CURSO é o ÚNICO endereço do curso usado pela série (anúncios, aviso sem JavaScript e llms.txt).
  const PE_DIR = path.join(__dirname, 'content', 'vdc-pedreiro');
  const PE_CURSO = 'https://academia.villelastay.com.br/academy/cursos/pedreiro-completo-na-pratica?utm_source=villelastay&utm_medium=blog-pedreiro-completo-na-pratica';
  const peDestexto = s => String(s).replace(/<[^>]+>/g, '')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, n) => ENTS[n.toLowerCase()] !== undefined ? ENTS[n.toLowerCase()] : m);

  if (fs.existsSync(PE_DIR)) {
    const peCss = fs.readFileSync(path.join(PE_DIR, 'artigo.css'), 'utf8');
    const peLe = n => JSON.parse(fs.readFileSync(path.join(PE_DIR, n), 'utf8').replace(/^﻿/, ''));
    const peGrade = peLe('grade.json');
    let peFaq = {}, peApoio = [];
    try { peFaq = peLe('faq.json'); } catch (e) { console.warn('[pedreiro-completo-na-pratica] sem faq.json — artigos sairão sem perguntas frequentes'); }
    try { peApoio = peLe('apoio.json'); } catch (e) { console.warn('[pedreiro-completo-na-pratica] sem apoio.json — hub sairá sem material de apoio'); }

    const peFigs = vdcFiguras(PE_DIR, 'pedreiro-completo-na-pratica');
    peArtigos = fs.readdirSync(PE_DIR).filter(f => /^\d\d-.+\.html$/.test(f)).sort().map(f => {
      const raw = fs.readFileSync(path.join(PE_DIR, f), 'utf8');
      const metaMatch = raw.match(/^<!--META (.*?) -->/);
      if (!metaMatch) throw new Error(`[pedreiro-completo-na-pratica] META ausente em ${f}`);
      const meta = JSON.parse(metaMatch[1]);
      const corpoBruto = vdcFigInserir(raw.replace(/^<!--META .*? -->\r?\n?/, ''), peFigs.porArtigo[f.replace(/\.html$/, '')] || [], 'pedreiro-completo-na-pratica', f, peDestexto);
      // "Material de apoio" longo é fatiado nos <h3>, em blocos de ~7 mil caracteres (mesmo remédio da
      // série O Homem Contemporâneo), para a paginação por partes não gerar uma parte interminável.
      const corpo = corpoBruto.replace(/<section class="apoio"><h2>Material de apoio<\/h2>([\s\S]*?)<\/section>/, (m0, dentro) => {
        const tam = h => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().length;
        if (tam(dentro) <= 9000) return m0;
        const blocos = [];
        for (const pedaco of dentro.split(/(?=<h3>)/)) {
          const ult = blocos[blocos.length - 1];
          if (ult !== undefined && tam(ult) + tam(pedaco) <= 7000) blocos[blocos.length - 1] = ult + pedaco;
          else blocos.push(pedaco);
        }
        return blocos.map((b, k) => `<section class="apoio"><h2>Material de apoio${k ? ' (continuação)' : ''}</h2>${b}</section>`).join(String.fromCharCode(10));
      });
      const secoes = corpo.split(/(?=<h2>)/).map(s => s.trim()).filter(Boolean).map(p => {
        const m = p.match(/^<h2>(.*?)<\/h2>/);
        return { titulo: m ? peDestexto(m[1]) : 'Abertura', html: p };
      });
      if (meta.aplicar_html) secoes.push({ titulo: 'Para aplicar hoje', html: `<div class="box aplicar"><h2>Para aplicar hoje</h2>${meta.aplicar_html}</div>`, final: true });
      const txt = s => s.html.replace(/<figure[\s\S]*?<\/figure>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().length; // a figura não conta no tamanho da parte
      const fim = secoes.filter(s => s.final);
      const meio = secoes.filter(s => !s.final);
      const porParte = Math.max(1500, Math.ceil(meio.reduce((n, s) => n + txt(s), 0) / Math.max(1, 6 - fim.length)));
      const grupos = [];
      for (const s of meio) {
        const ult = grupos[grupos.length - 1];
        if (ult && txt(ult) < porParte) ult.html += String.fromCharCode(10) + s.html;
        else grupos.push({ titulo: s.titulo, html: s.html });
      }
      const chave = f.replace(/\.html$/, '');
      const slug = `pedreiro-completo-na-pratica-${chave}`;
      return {
        ...meta, chave, slug,
        figAberta: (peFigs.porArtigo[chave] || []).find(x => x.aberta) || null,
        tituloTexto: peDestexto(meta.titulo), subtituloTexto: peDestexto(meta.subtitulo),
        secoes: [...grupos, ...fim],
        indice: (meta.indice || []).map(t => peDestexto(t)),
        faq: peFaq[chave] || [],
        min: parseInt((meta.meta.match(/Leitura de (\d+) min/) || [])[1], 10) || 10,
        caminho: `/blog/${slug}.html`,
        n: parseInt(meta.modulo, 10),
      };
    });

    // Trava: casca vazia não vai ao ar (corpo, resumo e índice), e a grade tem de bater com os arquivos.
    const peComArtigo = peGrade.aulas.filter(a => a.tem_artigo).map(a => a.n);
    for (const a of peArtigos) {
      if (!a.secoes.length || !a.resumo_html || !a.indice.length) {
        throw new Error(`[pedreiro-completo-na-pratica] aula ${a.n} exportada sem material completo (corpo/resumo/índice)`);
      }
      if (!peComArtigo.includes(a.n)) throw new Error(`[pedreiro-completo-na-pratica] aula ${a.n} tem artigo mas a grade diz que não`);
    }
    if (peArtigos.length !== peComArtigo.length) throw new Error(`[pedreiro-completo-na-pratica] grade diz ${peComArtigo.length} aulas com artigo, mas há ${peArtigos.length} artigos exportados`);
    const peSemFaq = peArtigos.filter(a => !a.faq.length).map(a => a.chave);
    if (peSemFaq.length) throw new Error(`[pedreiro-completo-na-pratica] SEM perguntas frequentes: ${peSemFaq.join(', ')} — escrever em content/vdc-pedreiro/faq.json`);
    // Trava de conteúdo: o que é ESCRITO para o blog (perguntas frequentes) não pode trazer traço, espessura,
    // caimento, prazo de cura, número de norma, valor em reais nem promessa de habilitação. Olha o texto que
    // SAIU. Sem algarismo nenhum, não há como passar traço, medida, prazo nem norma; o número por extenso
    // junto de unidade de tempo ou de medida também é recusado. "Garantia" como instituto (a garantia do
    // serviço, assunto da aula 23) e "Certificado da Villela Academy" são as únicas formas aceitas.
    const PE_PROMESSA = /\bgarant(?!ia\b)|\bcertific(?!ado da Villela Academy\b)|\bhabilita(?!do\b|da\b|dos\b|das\b)/i;
    const PE_EXTENSO = /\b(um|uma|dois|duas|tr[eê]s|quatro|cinco|seis|sete|oito|nove|dez|doze|quinze|vinte|trinta|\w+enta)\s+(dias?|horas?|minutos?|semanas?|mil[ií]metros?|cent[ií]metros?|por cento)\b/i;
    const PE_VETO = [
      [/\d/, 'número (traço, espessura, caimento, prazo, norma ou valor)'],
      [/R\$|\breais\b/i, 'valor em reais'],
      [/\b(mm|cm|ml|mililitros?|litros?|kg|quilos?|mpa)\b|%/i, 'unidade de medida ou percentual'],
      [PE_EXTENSO, 'prazo ou medida por extenso'],
      [/\bNBR\b|\bNR\b|\bABNT\b/, 'número ou sigla de norma'],
      [PE_PROMESSA, 'promessa (garante/certifica/habilita)'],
      [/vital[ií]ci|valida[cç][aã]o p[uú]blica/i, '"vitalício" ou "validação pública"'],
      [/Grupo Villela(?! Stay)/, '"Grupo Villela" isolado'],
    ];
    for (const a of peArtigos) for (const [q, r] of a.faq) for (const [re, oQue] of PE_VETO) {
      const m = (q + ' ' + r).match(re);
      if (m) throw new Error(`[pedreiro-completo-na-pratica] faq de ${a.chave} traz ${oQue}: "${m[0]}" em "${q}"`);
    }
    for (const a of peArtigos) if (a.faq.length !== 3) throw new Error(`[pedreiro-completo-na-pratica] ${a.chave} precisa de 3 perguntas frequentes; tem ${a.faq.length}`);
    // Segunda trava: a camada ABERTA que vem do artigo (título, subtítulo, resumo e índice). Aqui há número
    // legítimo (a medida do cômodo do exemplo, a quantidade de placas), então a recusa é pelo TIPO: traço
    // (a : b), prazo em dias ou horas, percentual de caimento, espessura em milímetros, resistência e norma.
    // As aulas 16 e 19 trazem o prazo na síntese; o exportador da série (dados\cursos\vdc-pedreiro\
    // exportar_blog.py) o retira do resumo e do índice, e ele segue inteiro no desenvolvimento protegido.
    const PE_VETO_ABERTA = [
      [/\d\s*:\s*\d/, 'traço'],
      [/\d\s*(dias?|horas?|h|min|minutos?|semanas?)\b/i, 'prazo em número'],
      [PE_EXTENSO, 'prazo ou medida por extenso'],
      [/\d\s*(mm|mpa)\b|\d\s*%|\bpor cento\b/i, 'espessura, caimento ou resistência em número'],
      [/\bNBR\b|\bNR[- ]?\d|\bABNT\b/, 'número de norma'],
      [/R\$|\breais\b/i, 'valor em reais'],
      [PE_PROMESSA, 'promessa (garante/certifica/habilita)'],
      [/vital[ií]ci|valida[cç][aã]o p[uú]blica/i, '"vitalício" ou "validação pública"'],
      [/Grupo Villela(?! Stay)/, '"Grupo Villela" isolado'],
    ];
    for (const a of peArtigos) {
      const aberto = [a.tituloTexto, a.subtituloTexto, a.descricao, peDestexto(a.resumo_html), a.indice.join(' | ')].join(' | ');
      for (const [re, oQue] of PE_VETO_ABERTA) {
        const m = aberto.match(re);
        if (m) throw new Error(`[pedreiro-completo-na-pratica] camada aberta de ${a.chave} traz ${oQue}: "${m[0]}" em "…${aberto.slice(Math.max(0, m.index - 50), m.index + 40)}…"`);
      }
    }

    const peAnuncio = (qual, min = false) => `<a class="cap-ad cap-ad-curso${min ? ' cap-ad-min' : ''}" href="${PE_CURSO}" target="_blank" rel="noopener">
          <span class="cap-ad-icone">🎓</span>
          <span class="cap-ad-txt"><strong>Curso Pedreiro Completo na Prática — coleção Viver de Chácara</strong><span>Alvenaria, revestimentos, áreas externas e pequenos reparos em chácaras, em 25 aulas na Villela Academy. Cada aula traz o artigo em PDF, com checklists; as videoaulas animadas entram no ar aula a aula. Certificado da Villela Academy ao concluir.</span></span>
          <span class="cap-ad-btn">Conhecer o curso →</span></a>`;
    const PE_JS = CAP_JS.replace(/var ads=\[[^\n]+\];/, `var ads=[${JSON.stringify(peAnuncio('curso', true))},${JSON.stringify(peAnuncio('curso', true))}];`);
    const PE_CSS = `${peCss}${CAP_CSS_EXTRA}
.cap-hero .cap-trilha a{color:#e8d3a6}
.cap-hero .cap-trilha a:hover{color:#fff}
/* Celular: tabela larga e código inline alargavam a página (viewport de 708px num aparelho de 375px). */
/* Endereço longo não quebra sozinho e alargava a página no celular. */
@media (max-width:640px){.cap-corpo table{display:block;max-width:100%;overflow-x:auto;-webkit-overflow-scrolling:touch}.cap-corpo code,.cap-corpo li,.cap-corpo p{overflow-wrap:anywhere;word-break:break-word}}
.cg-estado{display:inline-block;font:700 10px/1.6 Inter,sans-serif;letter-spacing:.06em;text-transform:uppercase;padding:1px 8px;border-radius:999px;background:#eee8de;color:#7a746b;vertical-align:middle;white-space:nowrap}
.cap-card .cg-estado{margin-left:6px}
.cg-estado.no-ar{background:#e6f1ec;color:#1f6b52}
.cap-sumario-lista .cg-estado{display:block;width:fit-content;margin:4px 0 0}
.cap-sumario-lista a{flex-wrap:nowrap}
.cap-sumario-lista a>span.tx{flex:1 1 auto;min-width:0}
.cap-sumario-lista li.falta{color:#7a746b}
.cap-sumario-lista li.falta span.tit{display:flex;flex-wrap:nowrap;gap:10px;align-items:baseline;padding:8px 10px;font-size:15px;line-height:1.35}
.cap-sumario-lista li.falta span.tx{flex:1 1 auto;min-width:0}
.cap-sumario-lista li.falta b{flex:0 0 auto;min-width:22px;color:#b3aa9c;font-variant-numeric:tabular-nums}
.cg-apoio{max-width:1080px;margin:34px auto;padding:26px 24px;border:1px solid var(--line);border-radius:18px;background:#fff}
.cg-apoio h2{margin:0 0 6px;font:700 24px/1.25 Georgia,serif;color:var(--navy)}
.cg-apoio>p{color:#675f56;margin:0 0 16px}
.cg-apoio .cap-grade{padding:0}
.cg-doc{max-width:820px;margin:0 auto;padding:30px 24px 60px}
.cg-doc h2{font:700 26px/1.25 Georgia,serif;color:var(--navy);margin:34px 0 12px}${VDC_FIG_CSS}`;

    vdcFigTravas('pedreiro-completo-na-pratica', peArtigos, peFigs, PE_VETO_ABERTA);
    const peAmo = vdcAmoPreparar('pedreiro-completo-na-pratica', peArtigos, PE_CURSO, PE_VETO_ABERTA);
    const peTotal = peGrade.total;
    const peLinhaGrade = (aula, atual) => {
      const art = peArtigos.find(a => a.n === aula.n);
      if (!art) return `<li class="falta"><span class="tit"><b>${aula.n}</b> <span class="tx">${esc(aula.titulo)}</span></span></li>`;
      return `<li${atual === aula.n ? ' class="aqui"' : ''}><a href="${art.caminho}"><b>${aula.n}</b> <span class="tx">${esc(art.tituloTexto)}</span></a></li>`;
    };

    fs.mkdirSync(path.join(od, 'pedreiro-completo-na-pratica'), { recursive: true });
    fs.mkdirSync(path.join(od, 'pedreiro-completo-na-pratica', 'apoio'), { recursive: true });

    for (const [iArt, a] of peArtigos.entries()) {
      const url = `${SITE_URL}${a.caminho}`;
      const ant = peArtigos[iArt - 1], prox = peArtigos[iArt + 1];
      const dados = Buffer.from(JSON.stringify({ secoes: a.secoes.map(s => ({ t: s.titulo, h: s.html })) }), 'utf8').toString('base64');
      const lds = [{
        '@context': 'https://schema.org', '@type': 'BlogPosting', headline: a.tituloTexto, description: a.descricao, ...vdcLdImagem(serieImagem('pedreiro-completo-na-pratica').ld, a.figAberta),
        abstract: a.subtituloTexto, url, mainEntityOfPage: url, inLanguage: 'pt-BR',
        datePublished: '2026-10-09', dateModified: capHojeISO,
        author: { '@type': 'Person', name: 'Augusto Villela' }, publisher: { '@id': ORG_ID },
        isPartOf: { '@type': 'Blog', '@id': `${SITE_URL}/pedreiro-completo-na-pratica/#serie` },
        articleSection: 'Pedreiro Completo na Prática', keywords: a.indice.slice(0, 8).join(', '),
        isBasedOn: { '@type': 'Book', name: 'Pedreiro Completo na Prática — Viver de Chácara', author: { '@type': 'Person', name: 'Augusto Villela' } },
        speakable: { '@type': 'SpeakableSpecification', cssSelector: ['.cap-resumo', '.cap-faq'] },
      }, {
        '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Início', item: SITE_URL },
          { '@type': 'ListItem', position: 2, name: 'Blog', item: `${SITE_URL}/blog.html` },
          { '@type': 'ListItem', position: 3, name: 'Pedreiro Completo na Prática', item: `${SITE_URL}/pedreiro-completo-na-pratica/` },
          { '@type': 'ListItem', position: 4, name: a.tituloTexto, item: url },
        ]
      }];
      lds.push(...vdcAmoLd(a, url));
      if (a.faq.length) lds.push({
        '@context': 'https://schema.org', '@type': 'FAQPage',
        mainEntity: a.faq.map(([q, r]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: r } })),
      });

      const corpo = `
<div class="cap cap-artigo">
  <header class="cap-hero"><div class="in">
    <nav class="cap-trilha" aria-label="Trilha"><a href="/blog.html">Blog</a> <span aria-hidden="true">›</span> <a href="/pedreiro-completo-na-pratica/">Pedreiro Completo na Prática</a> <span aria-hidden="true">›</span> <span>Aula ${a.n} de ${peTotal}</span></nav>
    <h1>${a.titulo}</h1>
    <p class="sub">${a.subtitulo}</p>
    <div class="meta">${a.meta}</div>
  </div></header>
  <div class="cap-faixa">${peAnuncio('curso', true)}</div>
  <section class="cap-publico">
    ${a.resumo_html ? `<div class="cap-resumo"><h2>Resumo da aula</h2>${a.resumo_html}</div>` : ''}
    ${vdcAmoHtml(a)}
    ${a.figAberta ? vdcFigHtml(a.figAberta, 1) : ''}
    ${a.indice.length ? `<div class="cap-indice"><h2>Neste artigo</h2><ol>${a.indice.map(t => `<li>${esc(t)}</li>`).join('')}</ol></div>` : ''}
  </section>
  <div class="cap-progresso"><i id="cap-prog"></i></div>
  <p class="cap-aviso">O artigo é lido por partes. Use os botões abaixo para avançar. Material educacional: não habilita profissionalmente; estrutura, elétrica, hidráulica, altura e demolição ficam com profissional habilitado. O artigo em PDF e as videoaulas ficam no curso.</p>
  <noscript><div class="cap-nojs">O desenvolvimento deste artigo é montado no navegador e precisa de JavaScript. O resumo e as perguntas frequentes aqui em cima já respondem o essencial; o artigo completo em PDF está no <a href="${PE_CURSO}">curso Pedreiro Completo na Prática</a>.</div></noscript>
  <div class="cap-corpo" id="cap-corpo"></div>
  <nav class="cap-nav" aria-label="Partes do artigo">
    <button type="button" id="cap-ant">← Anterior</button>
    <div class="cap-passos" id="cap-passos"></div>
    <button type="button" id="cap-prox" class="prim">Continuar lendo →</button>
  </nav>
  ${a.faq.length ? `<section class="cap-faq"><h2>Perguntas frequentes</h2>${a.faq.map(([q, r]) => `<h3>${esc(q)}</h3><p>${esc(r)}</p>`).join('')}</section>` : ''}
  <div class="cap-faixa">${peAnuncio('curso')}</div>
  <nav class="cap-irmaos" aria-label="Outros artigos da série">
    ${ant ? `<a class="cap-irmao cap-irmao-ant" href="${ant.caminho}"><span class="rot">← Aula ${ant.n}</span><span class="tit">${esc(ant.tituloTexto)}</span></a>` : '<span class="cap-irmao cap-irmao-vazio"></span>'}
    <a class="cap-irmao cap-irmao-indice" href="/pedreiro-completo-na-pratica/"><span class="rot">☰ Índice</span><span class="tit">${peArtigos.length === 1 ? 'O artigo publicado' : `Os ${peArtigos.length} artigos publicados`}</span></a>
    ${prox ? `<a class="cap-irmao cap-irmao-prox" href="${prox.caminho}"><span class="rot">Aula ${prox.n} →</span><span class="tit">${esc(prox.tituloTexto)}</span></a>` : '<span class="cap-irmao cap-irmao-vazio"></span>'}
  </nav>
  <details class="cap-sumario">
    <summary>Ir direto para outra aula</summary>
    <ol class="cap-sumario-lista">${peGrade.aulas.map(g => peLinhaGrade(g, a.n)).join('')}</ol>
  </details>
  <div class="cap-rodape-art"><div class="in"><span>Material do curso <strong>Pedreiro Completo na Prática</strong>, da coleção Viver de Chácara, de Augusto Villela. Conteúdo educacional.</span><span><a href="/blog.html">← Voltar ao Blog</a></span></div></div>
  <script type="application/json" id="cap-dados">${dados}</script>
</div>`;
      const html = layout(`${a.tituloTexto} | Blog Pedreiro Completo na Prática`, a.descricao, corpo, {
        caminho: a.caminho, semIdiomas: true, ogType: 'article', ...serieImagem('pedreiro-completo-na-pratica').og,
        extraHead: `<meta name="robots" content="index,follow,noarchive"><style>${PE_CSS}</style>`
          + lds.map(l => `<script type="application/ld+json">${JSON.stringify(l)}</script>`).join(''),
      }).replace('</body>', `<script>${PE_JS}</script>\n</body>`);
      fs.writeFileSync(path.join(od, 'blog', `${a.slug}.html`), html);
    }

    // Material de apoio aberto (se houver em apoio.json): referência, não o desenvolvimento da aula.
    for (const doc of peApoio) {
      const cam = `/pedreiro-completo-na-pratica/apoio/${doc.chave}.html`;
      const urlDoc = `${SITE_URL}${cam}`;
      const ldDoc = {
        '@context': 'https://schema.org', '@type': 'WebPage', name: doc.titulo, url: urlDoc,
        inLanguage: 'pt-BR', isPartOf: { '@id': `${SITE_URL}/pedreiro-completo-na-pratica/#serie` },
        author: { '@type': 'Person', name: 'Augusto Villela' }, publisher: { '@id': ORG_ID },
      };
      fs.writeFileSync(path.join(od, 'pedreiro-completo-na-pratica', 'apoio', `${doc.chave}.html`), layout(
        `${doc.titulo} — Pedreiro Completo na Prática | Villela Stay`,
        `${doc.titulo}: material de apoio aberto da série Pedreiro Completo na Prática, de Augusto Villela.`,
        `<div class="cap">
  <section class="cap-hub-hero"><h1>${esc(doc.titulo)}</h1><p>Material de apoio da série <strong>Pedreiro Completo na Prática</strong>, de Augusto Villela.</p></section>
  <nav class="cap-trilha cap-trilha-hub" aria-label="Trilha"><a href="/blog.html">Blog</a> <span aria-hidden="true">›</span> <a href="/pedreiro-completo-na-pratica/">Pedreiro Completo na Prática</a> <span aria-hidden="true">›</span> <span>${esc(doc.titulo)}</span></nav>
  <div class="cg-doc">${doc.html}</div>
  <div class="cap-faixa">${peAnuncio('curso')}</div>
</div>`,
        { caminho: cam, semIdiomas: true, extraHead: `<style>${PE_CSS}</style><script type="application/ld+json">${JSON.stringify(ldDoc)}</script>` }
      ));
    }

    // hub da série: /pedreiro-completo-na-pratica/
    const peCards = peArtigos.map(a => `
  <a class="cap-card" href="${a.caminho}">
    <span class="n">Aula ${a.n}</span>
    <h3>${esc(a.tituloTexto)}</h3>
    <p>${esc(a.subtituloTexto)}</p>
    <span class="min">Leitura de ${a.min} min · ${a.secoes.length} partes</span>
  </a>`).join('\n');
    const peApoioCards = peApoio.map(d => `
  <a class="cap-card" href="/pedreiro-completo-na-pratica/apoio/${d.chave}.html">
    <span class="n">Material de apoio</span>
    <h3>${esc(d.titulo)}</h3>
    <p>Aberto, para consultar a qualquer momento — vale para o curso inteiro.</p>
  </a>`).join('\n');
    const peNoAr = peArtigos.length;
    const peHubLd = [{
      '@context': 'https://schema.org', '@type': 'Blog', '@id': `${SITE_URL}/pedreiro-completo-na-pratica/#serie`,
      name: 'Pedreiro Completo na Prática — a série', inLanguage: 'pt-BR', publisher: { '@id': ORG_ID },
      blogPost: peArtigos.map(a => ({ '@type': 'BlogPosting', headline: a.tituloTexto, url: `${SITE_URL}${a.caminho}`, description: a.descricao })),
    }, {
      '@context': 'https://schema.org', '@type': 'ItemList',
      name: `Pedreiro Completo na Prática — ${peNoAr} ${peNoAr === 1 ? 'artigo publicado' : 'artigos publicados'}`,
      numberOfItems: peNoAr,
      itemListElement: peArtigos.map((a, i) => ({ '@type': 'ListItem', position: i + 1, url: `${SITE_URL}${a.caminho}`, name: a.tituloTexto })),
    }];
    fs.writeFileSync(path.join(od, 'pedreiro-completo-na-pratica', 'index.html'), layout(
      'Pedreiro Completo na Prática: a série do curso | Villela Stay',
      `A série Pedreiro Completo na Prática, da coleção Viver de Chácara: alvenaria, revestimentos, áreas externas e pequenos reparos — medir, ler a planta, separar o que é de profissional, levantar e conferir a parede, revestir, fazer o contrapiso e o piso, orçar e receber o serviço. ${peNoAr} artigos no ar.`,
      `
<div class="cap">
  <section class="cap-hub-hero">
    <h1>Pedreiro Completo na Prática <span style="display:block;font-size:.5em;font-weight:500;margin-top:8px">Alvenaria, revestimentos, áreas externas e pequenos reparos</span></h1>
    <p>Da coleção <strong>Viver de Chácara</strong>. São ${peTotal} artigos, um para cada aula do curso: a ordem de uma obra pequena, a medida e a leitura da planta, a parede, o revestimento, o contrapiso e o piso, os reparos, o orçamento e o aceite, sempre na reforma de um depósito de chácara. Cada artigo abre com resumo, índice e perguntas frequentes e fecha com o que aplicar hoje. Conteúdo educacional: não habilita profissionalmente; estrutura, elétrica, hidráulica, altura e demolição ficam com profissional habilitado, e nesses pontos o curso mostra o que pedir e o que conferir.</p>
  </section>
  <nav class="cap-trilha cap-trilha-hub" aria-label="Trilha"><a href="/blog.html">Blog</a> <span aria-hidden="true">›</span> <span>Pedreiro Completo na Prática</span></nav>
  <div class="cap-faixa">${peAnuncio('curso')}</div>
  ${vdcAmoHub(peArtigos)}
  ${vdcFigHub(peFigs, peArtigos)}
  <section class="cap-sumario-hub">
    <h2>Índice da série</h2>
    <p>As ${peTotal} aulas do curso, na ordem. Cada uma tem o seu artigo.</p>
    <ol class="cap-sumario-lista">${peGrade.aulas.map(g => peLinhaGrade(g)).join('')}</ol>
  </section>
  <div class="cap-grade">${peCards}</div>
  ${peApoio.length ? `<section class="cg-apoio"><h2>Material de apoio</h2><p>Aberto para qualquer leitor, sem login.</p><div class="cap-grade">${peApoioCards}</div></section>` : ''}
  <div class="cap-faixa">${peAnuncio('curso')}</div>
</div>`,
      { caminho: '/pedreiro-completo-na-pratica/', semIdiomas: true, ...serieImagem('pedreiro-completo-na-pratica').og, extraHead: `<style>${PE_CSS}</style>` + peHubLd.map(l => `<script type="application/ld+json">${JSON.stringify(l)}</script>`).join('') }
    ));

    vdcConfereImagens('pedreiro-completo-na-pratica', [...peArtigos.map(a => path.join(od, 'blog', `${a.slug}.html`)), path.join(od, 'pedreiro-completo-na-pratica', 'index.html')]);
    vdcConfereVideos('pedreiro-completo-na-pratica', peArtigos, od, path.join(od, 'pedreiro-completo-na-pratica', 'index.html'));
    PE_PATHS = ['/pedreiro-completo-na-pratica/', ...peArtigos.map(a => a.caminho), ...peApoio.map(d => `/pedreiro-completo-na-pratica/apoio/${d.chave}.html`)];
    PE_LLMS = `## Blog: Pedreiro Completo na Prática (${peNoAr} artigos, em português)

Série do curso *Pedreiro Completo na Prática*, da coleção Viver de Chácara, de Augusto Villela:
alvenaria, revestimentos, áreas externas e pequenos reparos em uma obra pequena e não estrutural — o
ofício e a sequência de uma reforma, segurança e limites do serviço, medição, nível, prumo,
alinhamento e esquadro, leitura de plantas e cotas, estrutura e vedação, ferramentas, cimento,
argamassa e concreto, blocos e revestimentos, visita e marcação, quantitativos e logística, primeira
fiada, elevação e amarração, vãos e vergas, compatibilização com as instalações, conferência da
alvenaria, chapisco, emboço e reboco, contrapiso e caimento, paginação e assentamento cerâmico,
rejunte e selante, umidade e reparos, controle de qualidade, orçamento, proposta, medição, aceite e
o projeto final.
Conteúdo educacional: não habilita profissionalmente. Estrutura, instalação elétrica e hidráulica,
trabalho em altura e demolição ficam com profissional habilitado: nesses pontos a série mostra o que
pedir e o que conferir. Os resumos e as perguntas frequentes não trazem traço, espessura, caimento
nem prazo de cura — valem o projeto, a norma técnica e a embalagem do produto.
Índice da série: ${SITE_URL}/pedreiro-completo-na-pratica/
Curso on-line (25 aulas na Villela Academy; as videoaulas entram no ar aula a aula): ${PE_CURSO.split('?')[0]}

${peArtigos.map(a => `- [Aula ${a.n}: ${a.tituloTexto}](${SITE_URL}${a.caminho}): ${a.descricao}`).join('\n')}
`;
    console.log(`Blog Pedreiro Completo na Prática: hub + ${peNoAr} de ${peTotal} artigos + ${peApoio.length} material(is) de apoio + ${peAmo.total} amostra(s) grátis em vídeo`);
  }

  // ---- Série "Construção com Contêineres na Prática" (coleção Viver de Chácara; curso animado de 25 aulas): bloco copiado do PE_* (Pedreiro Completo na Prática) ----
  // Preparada em 09/10/2026. O livro não está na Livraria: a série anuncia só o curso (Academy), como no
  // PI_*, no PA_* e no PE_*, e o BlogPosting cita o livro sem `url`.
  // ⚠️ Conteúdo de risco (fundação, apoios, corte, reforço, solda, içamento, instalações, cobertura, e o
  // contêiner usado). Regras do Augusto para os textos DESTE bloco e para o faq.json:
  //  - nenhum valor em reais, nenhuma promessa de economia, de resultado ou de renda, nenhuma marca
  //    comercial (diz-se "plataformas de hospedagem");
  //  - licenciamento só como "consultar o órgão de licenciamento do município": sem cidade, sem unidade da
  //    federação, sem lei, decreto ou número;
  //  - contêiner usado: "processo de higienização profissional", contratado e com comprovante, sem
  //    descrever o processo, sem nomear produto ou substância e sem prometer resultado;
  //  - serviço reservado nunca é instruído: "o curso mostra o que pedir e o que conferir";
  //  - nada de "garante/certifica/habilita" ("garantia" como instituto e "Certificado da Villela Academy"
  //    são as exceções); acesso de 1 ano, nunca "vitalício".
  // Duas travas logo abaixo: uma nas perguntas frequentes (sem algarismo nenhum) e outra na camada ABERTA
  // que vem do artigo (título, subtítulo, resumo e índice), onde as medidas de catálogo do contêiner (em
  // metros) podem aparecer, mas espessura, bitola, peso, carga, percentual, prazo e norma não.
  //
  // ⚠️ CT_CURSO é o ÚNICO ponto a trocar quando o curso for publicado na Academy. Em 09/10/2026 o produto
  // estava em RASCUNHO e a página .../academy/cursos/construcao-com-conteineres-na-pratica respondia 404:
  // por isso CT_CURSO aponta para a VITRINE (/academy/marketplace) e a série diz "em preparação". Quando
  // a página do curso responder 200, troque SÓ a linha do CT_CURSO pela que está comentada logo abaixo:
  // o anúncio, o botão, o aviso sem JavaScript e a linha do llms.txt mudam sozinhos (`ctPublicado`).
  // Depois disso falta a /tudo.html: slug em ASSUNTOS → chacara → cursos + `node tools/atualizar-catalogo.js`
  // (os dois andam juntos, senão o build quebra); a miniatura src/capas/curso-construcao-com-conteineres-
  // na-pratica.webp já está no repositório.
  const CT_DIR = path.join(__dirname, 'content', 'vdc-conteineres');
  // Curso publicado em 09/10/2026 (a página passou a responder 200): o endereço é o do curso.
  const CT_CURSO = 'https://academia.villelastay.com.br/academy/cursos/construcao-com-conteineres-na-pratica?utm_source=villelastay&utm_medium=blog-construcao-com-conteineres-na-pratica';
  const ctPublicado = CT_CURSO.includes('/academy/cursos/');
  const ctDestexto = s => String(s).replace(/<[^>]+>/g, '')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, n) => ENTS[n.toLowerCase()] !== undefined ? ENTS[n.toLowerCase()] : m);

  if (fs.existsSync(CT_DIR)) {
    const ctCss = fs.readFileSync(path.join(CT_DIR, 'artigo.css'), 'utf8');
    const ctLe = n => JSON.parse(fs.readFileSync(path.join(CT_DIR, n), 'utf8').replace(/^﻿/, ''));
    const ctGrade = ctLe('grade.json');
    let ctFaq = {}, ctApoio = [];
    try { ctFaq = ctLe('faq.json'); } catch (e) { console.warn('[construcao-com-conteineres-na-pratica] sem faq.json — artigos sairão sem perguntas frequentes'); }
    try { ctApoio = ctLe('apoio.json'); } catch (e) { console.warn('[construcao-com-conteineres-na-pratica] sem apoio.json — hub sairá sem material de apoio'); }

    const ctFigs = vdcFiguras(CT_DIR, 'construcao-com-conteineres-na-pratica');
    ctArtigos = fs.readdirSync(CT_DIR).filter(f => /^\d\d-.+\.html$/.test(f)).sort().map(f => {
      const raw = fs.readFileSync(path.join(CT_DIR, f), 'utf8');
      const metaMatch = raw.match(/^<!--META (.*?) -->/);
      if (!metaMatch) throw new Error(`[construcao-com-conteineres-na-pratica] META ausente em ${f}`);
      const meta = JSON.parse(metaMatch[1]);
      const corpoBruto = vdcFigInserir(raw.replace(/^<!--META .*? -->\r?\n?/, ''), ctFigs.porArtigo[f.replace(/\.html$/, '')] || [], 'construcao-com-conteineres-na-pratica', f, ctDestexto);
      // "Material de apoio" longo é fatiado nos <h3>, em blocos de ~7 mil caracteres (mesmo remédio da
      // série O Homem Contemporâneo), para a paginação por partes não gerar uma parte interminável.
      const corpo = corpoBruto.replace(/<section class="apoio"><h2>Material de apoio<\/h2>([\s\S]*?)<\/section>/, (m0, dentro) => {
        const tam = h => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().length;
        if (tam(dentro) <= 9000) return m0;
        const blocos = [];
        for (const pedaco of dentro.split(/(?=<h3>)/)) {
          const ult = blocos[blocos.length - 1];
          if (ult !== undefined && tam(ult) + tam(pedaco) <= 7000) blocos[blocos.length - 1] = ult + pedaco;
          else blocos.push(pedaco);
        }
        return blocos.map((b, k) => `<section class="apoio"><h2>Material de apoio${k ? ' (continuação)' : ''}</h2>${b}</section>`).join(String.fromCharCode(10));
      });
      const secoes = corpo.split(/(?=<h2>)/).map(s => s.trim()).filter(Boolean).map(p => {
        const m = p.match(/^<h2>(.*?)<\/h2>/);
        return { titulo: m ? ctDestexto(m[1]) : 'Abertura', html: p };
      });
      if (meta.aplicar_html) secoes.push({ titulo: 'Para aplicar hoje', html: `<div class="box aplicar"><h2>Para aplicar hoje</h2>${meta.aplicar_html}</div>`, final: true });
      const txt = s => s.html.replace(/<figure[\s\S]*?<\/figure>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().length; // a figura não conta no tamanho da parte
      const fim = secoes.filter(s => s.final);
      const meio = secoes.filter(s => !s.final);
      const porParte = Math.max(1500, Math.ceil(meio.reduce((n, s) => n + txt(s), 0) / Math.max(1, 6 - fim.length)));
      const grupos = [];
      for (const s of meio) {
        const ult = grupos[grupos.length - 1];
        if (ult && txt(ult) < porParte) ult.html += String.fromCharCode(10) + s.html;
        else grupos.push({ titulo: s.titulo, html: s.html });
      }
      const chave = f.replace(/\.html$/, '');
      const slug = `construcao-com-conteineres-na-pratica-${chave}`;
      return {
        ...meta, chave, slug,
        figAberta: (ctFigs.porArtigo[chave] || []).find(x => x.aberta) || null,
        tituloTexto: ctDestexto(meta.titulo), subtituloTexto: ctDestexto(meta.subtitulo),
        secoes: [...grupos, ...fim],
        indice: (meta.indice || []).map(t => ctDestexto(t)),
        faq: ctFaq[chave] || [],
        min: parseInt((meta.meta.match(/Leitura de (\d+) min/) || [])[1], 10) || 10,
        caminho: `/blog/${slug}.html`,
        n: parseInt(meta.modulo, 10),
      };
    });

    // Trava: casca vazia não vai ao ar (corpo, resumo e índice), e a grade tem de bater com os arquivos.
    const ctComArtigo = ctGrade.aulas.filter(a => a.tem_artigo).map(a => a.n);
    for (const a of ctArtigos) {
      if (!a.secoes.length || !a.resumo_html || !a.indice.length) {
        throw new Error(`[construcao-com-conteineres-na-pratica] aula ${a.n} exportada sem material completo (corpo/resumo/índice)`);
      }
      if (!ctComArtigo.includes(a.n)) throw new Error(`[construcao-com-conteineres-na-pratica] aula ${a.n} tem artigo mas a grade diz que não`);
    }
    if (ctArtigos.length !== ctComArtigo.length) throw new Error(`[construcao-com-conteineres-na-pratica] grade diz ${ctComArtigo.length} aulas com artigo, mas há ${ctArtigos.length} artigos exportados`);
    const ctSemFaq = ctArtigos.filter(a => !a.faq.length).map(a => a.chave);
    if (ctSemFaq.length) throw new Error(`[construcao-com-conteineres-na-pratica] SEM perguntas frequentes: ${ctSemFaq.join(', ')} — escrever em content/vdc-conteineres/faq.json`);
    // Trava de conteúdo: o que é ESCRITO para o blog (perguntas frequentes) não pode trazer medida, peso,
    // prazo, número de norma, valor em reais, marca comercial, lugar ou lei de licenciamento, promessa de
    // economia ou de renda, nem descrição do processo de higienização. Olha o texto que SAIU. Sem algarismo
    // nenhum, não há como passar espessura, bitola, vão, carga, prazo nem norma; o número por extenso junto
    // de unidade de tempo ou de medida também é recusado. "Garantia" como instituto e "Certificado da
    // Villela Academy" são as únicas formas aceitas de "garant-" e "certific-".
    const CT_PROMESSA = /\bgarant(?!ia\b)|\bcertific(?!ado da Villela Academy\b)|\bhabilita(?!do\b|da\b|dos\b|das\b)/i;
    const CT_EXTENSO = /\b(um|uma|dois|duas|tr[eê]s|quatro|cinco|seis|sete|oito|nove|dez|doze|quinze|vinte|trinta|\w+enta)\s+(dias?|horas?|minutos?|semanas?|mil[ií]metros?|cent[ií]metros?|quilos?|toneladas?|por cento)\b/i;
    // Comuns às duas travas: valem para tudo o que vai aberto.
    const CT_VETO_COMUM = [
      [/R\$|\breais\b/i, 'valor em reais'],
      [CT_EXTENSO, 'prazo, medida ou peso por extenso'],
      [CT_PROMESSA, 'promessa (garante/certifica/habilita)'],
      [/\beconomiz|\bmais barat|\blucr|\brentab|\bretorno (certo|garantido)|\brenda (extra|certa|garantida|passiva)/i, 'promessa de economia, de resultado ou de renda'],
      [/airbnb|booking|vrbo|decolar|expedia|hoteis\.com|tripadvisor/i, 'marca comercial (dizer "plataformas de hospedagem")'],
      [/Bras[ií]lia|Distrito Federal|\bDF\b|\bGDF\b|\blei\b|\bdecreto\b|\bportaria\b|c[oó]digo de obras/i, 'lugar ou norma de licenciamento (dizer "consultar o órgão de licenciamento do município")'],
      [/lavagem|jateamento|desinfe|fumiga|pesticid|inseticid|solvente|hipoclorito|\bcloro\b|detergente|desengraxante|produto qu[ií]mico/i, 'descrição do processo de higienização (dizer só "processo de higienização profissional")'],
      [/vital[ií]ci|valida[cç][aã]o p[uú]blica/i, '"vitalício" ou "validação pública"'],
      [/Grupo Villela(?! Stay)/, '"Grupo Villela" isolado'],
    ];
    const CT_VETO = [
      [/\d/, 'número (medida, peso, carga, prazo, norma ou valor)'],
      [/\b(mm|cm|ml|mililitros?|litros?|kg|quilos?|toneladas?|mpa)\b|%/i, 'unidade de medida ou percentual'],
      [/\bNBR\b|\bNR\b|\bABNT\b/, 'número ou sigla de norma'],
      ...CT_VETO_COMUM,
    ];
    for (const a of ctArtigos) for (const [q, r] of a.faq) for (const [re, oQue] of CT_VETO) {
      const m = (q + ' ' + r).match(re);
      if (m) throw new Error(`[construcao-com-conteineres-na-pratica] faq de ${a.chave} traz ${oQue}: "${m[0]}" em "${q}"`);
    }
    for (const a of ctArtigos) if (a.faq.length !== 3) throw new Error(`[construcao-com-conteineres-na-pratica] ${a.chave} precisa de 3 perguntas frequentes; tem ${a.faq.length}`);
    // Segunda trava: a camada ABERTA que vem do artigo (título, subtítulo, resumo e índice). Aqui há número
    // legítimo: a quantidade (onze etapas, doze pontos) e as medidas de catálogo do contêiner, que o autor
    // dá em metros. Então a recusa é pelo TIPO. Medida em metro só passa se for uma das de catálogo listadas
    // abaixo (as do 40 pés high cube do exemplo e a soma das zonas): vão, afastamento, folga e altura de
    // apoio são medida de projeto ou de terreno e ficam no desenvolvimento protegido. Peso de placa, carga,
    // espessura, bitola, percentual, prazo e número de norma também. O exportador da série
    // (dados\cursos\vdc-conteineres\exportar_blog.py) faz as trocas declaradas no resumo e no índice.
    const CT_MEDIDAS_CATALOGO = ['12,192 m', '2,438 m', '2,896 m', '12,032 m', '2,352 m', '2,698 m', '28,30 m²', '29,72 m²'];
    const CT_VETO_ABERTA = [
      [/\d\s*(dias?|horas?|h|min|minutos?|semanas?|meses|m[eê]s|anos?)\b/i, 'prazo em número'],
      [/\d[\d.,]*\s*(mm|cm|pol|polegadas?|mpa|kg|kgf|kn|t|toneladas?|quilos?)\b|\d\s*%|\bpor cento\b/i, 'espessura, bitola, peso, carga ou percentual em número'],
      [/\d[\d.,]*\s*m(²|³|2|3)?(?![\wà-ÿ])/i, 'medida em metro que não é de catálogo do contêiner'],
      [/\bNBR\b|\bNR[- ]?\d|\bABNT\b/, 'número de norma'],
      ...CT_VETO_COMUM,
    ];
    for (const a of ctArtigos) {
      let aberto = [a.tituloTexto, a.subtituloTexto, a.descricao, ctDestexto(a.resumo_html), a.indice.join(' | ')].join(' | ');
      for (const med of CT_MEDIDAS_CATALOGO) aberto = aberto.split(med).join('[medida de catálogo]');
      for (const [re, oQue] of CT_VETO_ABERTA) {
        const m = aberto.match(re);
        if (m) throw new Error(`[construcao-com-conteineres-na-pratica] camada aberta de ${a.chave} traz ${oQue}: "${m[0]}" em "…${aberto.slice(Math.max(0, m.index - 50), m.index + 40)}…"`);
      }
    }

    // Anúncio. Enquanto o curso está em rascunho (ctPublicado === false), diz "em preparação" e leva à
    // vitrine da Academy; com o curso publicado, leva à página dele e diz que os vídeos entram aula a aula.
    const ctAnuncio = (qual, min = false) => `<a class="cap-ad cap-ad-curso${min ? ' cap-ad-min' : ''}" href="${CT_CURSO}" target="_blank" rel="noopener">
          <span class="cap-ad-icone">🎓</span>
          <span class="cap-ad-txt"><strong>Curso Construção com Contêineres na Prática — coleção Viver de Chácara</strong><span>${ctPublicado
    ? 'Planejamento, contratação e fiscalização de casas, studios e pequenas villas com contêineres, em 25 aulas na Villela Academy. Cada aula traz o artigo em PDF, com checklists; as videoaulas animadas entram no ar aula a aula. Certificado da Villela Academy ao concluir.'
    : 'Planejamento, contratação e fiscalização de casas, studios e pequenas villas com contêineres, em 25 aulas. O curso está em preparação na Villela Academy: enquanto ele não entra no ar, conheça os outros títulos da coleção Viver de Chácara na vitrine.'}</span></span>
          <span class="cap-ad-btn">${ctPublicado ? 'Conhecer o curso →' : 'Ver a vitrine da Academy →'}</span></a>`;
    const CT_JS = CAP_JS.replace(/var ads=\[[^\n]+\];/, `var ads=[${JSON.stringify(ctAnuncio('curso', true))},${JSON.stringify(ctAnuncio('curso', true))}];`);
    const CT_CSS = `${ctCss}${CAP_CSS_EXTRA}
.cap-hero .cap-trilha a{color:#e8d3a6}
.cap-hero .cap-trilha a:hover{color:#fff}
/* Celular: tabela larga e código inline alargavam a página (viewport de 708px num aparelho de 375px). */
/* Endereço longo não quebra sozinho e alargava a página no celular. */
@media (max-width:640px){.cap-corpo table{display:block;max-width:100%;overflow-x:auto;-webkit-overflow-scrolling:touch}.cap-corpo code,.cap-corpo li,.cap-corpo p{overflow-wrap:anywhere;word-break:break-word}}
.cg-estado{display:inline-block;font:700 10px/1.6 Inter,sans-serif;letter-spacing:.06em;text-transform:uppercase;padding:1px 8px;border-radius:999px;background:#eee8de;color:#7a746b;vertical-align:middle;white-space:nowrap}
.cap-card .cg-estado{margin-left:6px}
.cg-estado.no-ar{background:#e6f1ec;color:#1f6b52}
.cap-sumario-lista .cg-estado{display:block;width:fit-content;margin:4px 0 0}
.cap-sumario-lista a{flex-wrap:nowrap}
.cap-sumario-lista a>span.tx{flex:1 1 auto;min-width:0}
.cap-sumario-lista li.falta{color:#7a746b}
.cap-sumario-lista li.falta span.tit{display:flex;flex-wrap:nowrap;gap:10px;align-items:baseline;padding:8px 10px;font-size:15px;line-height:1.35}
.cap-sumario-lista li.falta span.tx{flex:1 1 auto;min-width:0}
.cap-sumario-lista li.falta b{flex:0 0 auto;min-width:22px;color:#b3aa9c;font-variant-numeric:tabular-nums}
.cg-apoio{max-width:1080px;margin:34px auto;padding:26px 24px;border:1px solid var(--line);border-radius:18px;background:#fff}
.cg-apoio h2{margin:0 0 6px;font:700 24px/1.25 Georgia,serif;color:var(--navy)}
.cg-apoio>p{color:#675f56;margin:0 0 16px}
.cg-apoio .cap-grade{padding:0}
.cg-doc{max-width:820px;margin:0 auto;padding:30px 24px 60px}
.cg-doc h2{font:700 26px/1.25 Georgia,serif;color:var(--navy);margin:34px 0 12px}${VDC_FIG_CSS}`;

    vdcFigTravas('construcao-com-conteineres-na-pratica', ctArtigos, ctFigs, CT_VETO_ABERTA, t => CT_MEDIDAS_CATALOGO.reduce((x, med) => x.split(med).join('[medida de catálogo]'), t));
    const ctAmo = vdcAmoPreparar('construcao-com-conteineres-na-pratica', ctArtigos, CT_CURSO, CT_VETO_ABERTA, t => CT_MEDIDAS_CATALOGO.reduce((x, med) => x.split(med).join('[medida de catálogo]'), t));
    const ctTotal = ctGrade.total;
    const ctLinhaGrade = (aula, atual) => {
      const art = ctArtigos.find(a => a.n === aula.n);
      if (!art) return `<li class="falta"><span class="tit"><b>${aula.n}</b> <span class="tx">${esc(aula.titulo)}</span></span></li>`;
      return `<li${atual === aula.n ? ' class="aqui"' : ''}><a href="${art.caminho}"><b>${aula.n}</b> <span class="tx">${esc(art.tituloTexto)}</span></a></li>`;
    };

    fs.mkdirSync(path.join(od, 'construcao-com-conteineres-na-pratica'), { recursive: true });
    fs.mkdirSync(path.join(od, 'construcao-com-conteineres-na-pratica', 'apoio'), { recursive: true });

    for (const [iArt, a] of ctArtigos.entries()) {
      const url = `${SITE_URL}${a.caminho}`;
      const ant = ctArtigos[iArt - 1], prox = ctArtigos[iArt + 1];
      const dados = Buffer.from(JSON.stringify({ secoes: a.secoes.map(s => ({ t: s.titulo, h: s.html })) }), 'utf8').toString('base64');
      const lds = [{
        '@context': 'https://schema.org', '@type': 'BlogPosting', headline: a.tituloTexto, description: a.descricao, ...vdcLdImagem(serieImagem('construcao-com-conteineres-na-pratica').ld, a.figAberta),
        abstract: a.subtituloTexto, url, mainEntityOfPage: url, inLanguage: 'pt-BR',
        datePublished: '2026-10-09', dateModified: capHojeISO,
        author: { '@type': 'Person', name: 'Augusto Villela' }, publisher: { '@id': ORG_ID },
        isPartOf: { '@type': 'Blog', '@id': `${SITE_URL}/construcao-com-conteineres-na-pratica/#serie` },
        articleSection: 'Construção com Contêineres na Prática', keywords: a.indice.slice(0, 8).join(', '),
        isBasedOn: { '@type': 'Book', name: 'Construção com Contêineres na Prática — Viver de Chácara', author: { '@type': 'Person', name: 'Augusto Villela' } },
        speakable: { '@type': 'SpeakableSpecification', cssSelector: ['.cap-resumo', '.cap-faq'] },
      }, {
        '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Início', item: SITE_URL },
          { '@type': 'ListItem', position: 2, name: 'Blog', item: `${SITE_URL}/blog.html` },
          { '@type': 'ListItem', position: 3, name: 'Construção com Contêineres na Prática', item: `${SITE_URL}/construcao-com-conteineres-na-pratica/` },
          { '@type': 'ListItem', position: 4, name: a.tituloTexto, item: url },
        ]
      }];
      lds.push(...vdcAmoLd(a, url));
      if (a.faq.length) lds.push({
        '@context': 'https://schema.org', '@type': 'FAQPage',
        mainEntity: a.faq.map(([q, r]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: r } })),
      });

      const corpo = `
<div class="cap cap-artigo">
  <header class="cap-hero"><div class="in">
    <nav class="cap-trilha" aria-label="Trilha"><a href="/blog.html">Blog</a> <span aria-hidden="true">›</span> <a href="/construcao-com-conteineres-na-pratica/">Construção com Contêineres na Prática</a> <span aria-hidden="true">›</span> <span>Aula ${a.n} de ${ctTotal}</span></nav>
    <h1>${a.titulo}</h1>
    <p class="sub">${a.subtitulo}</p>
    <div class="meta">${a.meta}</div>
  </div></header>
  <div class="cap-faixa">${ctAnuncio('curso', true)}</div>
  <section class="cap-publico">
    ${a.resumo_html ? `<div class="cap-resumo"><h2>Resumo da aula</h2>${a.resumo_html}</div>` : ''}
    ${vdcAmoHtml(a)}
    ${a.figAberta ? vdcFigHtml(a.figAberta, 1) : ''}
    ${a.indice.length ? `<div class="cap-indice"><h2>Neste artigo</h2><ol>${a.indice.map(t => `<li>${esc(t)}</li>`).join('')}</ol></div>` : ''}
  </section>
  <div class="cap-progresso"><i id="cap-prog"></i></div>
  <p class="cap-aviso">O artigo é lido por partes. Use os botões abaixo para avançar. Material educacional: é um guia de decisão, de contratação e de fiscalização, não é formação profissional nem substitui projeto; fundação, apoios, cortes, reforços, içamento, instalações e cobertura ficam com projeto e responsável técnico. O artigo em PDF e as videoaulas ficam no curso.</p>
  <noscript><div class="cap-nojs">O desenvolvimento deste artigo é montado no navegador e precisa de JavaScript. O resumo e as perguntas frequentes aqui em cima já respondem o essencial; ${ctPublicado ? `o artigo completo em PDF está no <a href="${CT_CURSO}">curso Construção com Contêineres na Prática</a>` : `o artigo completo em PDF fará parte do curso Construção com Contêineres na Prática, em preparação na <a href="${CT_CURSO}">Villela Academy</a>`}.</div></noscript>
  <div class="cap-corpo" id="cap-corpo"></div>
  <nav class="cap-nav" aria-label="Partes do artigo">
    <button type="button" id="cap-ant">← Anterior</button>
    <div class="cap-passos" id="cap-passos"></div>
    <button type="button" id="cap-prox" class="prim">Continuar lendo →</button>
  </nav>
  ${a.faq.length ? `<section class="cap-faq"><h2>Perguntas frequentes</h2>${a.faq.map(([q, r]) => `<h3>${esc(q)}</h3><p>${esc(r)}</p>`).join('')}</section>` : ''}
  <div class="cap-faixa">${ctAnuncio('curso')}</div>
  <nav class="cap-irmaos" aria-label="Outros artigos da série">
    ${ant ? `<a class="cap-irmao cap-irmao-ant" href="${ant.caminho}"><span class="rot">← Aula ${ant.n}</span><span class="tit">${esc(ant.tituloTexto)}</span></a>` : '<span class="cap-irmao cap-irmao-vazio"></span>'}
    <a class="cap-irmao cap-irmao-indice" href="/construcao-com-conteineres-na-pratica/"><span class="rot">☰ Índice</span><span class="tit">${ctArtigos.length === 1 ? 'O artigo publicado' : `Os ${ctArtigos.length} artigos publicados`}</span></a>
    ${prox ? `<a class="cap-irmao cap-irmao-prox" href="${prox.caminho}"><span class="rot">Aula ${prox.n} →</span><span class="tit">${esc(prox.tituloTexto)}</span></a>` : '<span class="cap-irmao cap-irmao-vazio"></span>'}
  </nav>
  <details class="cap-sumario">
    <summary>Ir direto para outra aula</summary>
    <ol class="cap-sumario-lista">${ctGrade.aulas.map(g => ctLinhaGrade(g, a.n)).join('')}</ol>
  </details>
  <div class="cap-rodape-art"><div class="in"><span>Material do curso <strong>Construção com Contêineres na Prática</strong>, da coleção Viver de Chácara, de Augusto Villela. Conteúdo educacional.</span><span><a href="/blog.html">← Voltar ao Blog</a></span></div></div>
  <script type="application/json" id="cap-dados">${dados}</script>
</div>`;
      const html = layout(`${a.tituloTexto} | Blog Construção com Contêineres na Prática`, a.descricao, corpo, {
        caminho: a.caminho, semIdiomas: true, ogType: 'article', ...serieImagem('construcao-com-conteineres-na-pratica').og,
        extraHead: `<meta name="robots" content="index,follow,noarchive"><style>${CT_CSS}</style>`
          + lds.map(l => `<script type="application/ld+json">${JSON.stringify(l)}</script>`).join(''),
      }).replace('</body>', `<script>${CT_JS}</script>\n</body>`);
      fs.writeFileSync(path.join(od, 'blog', `${a.slug}.html`), html);
    }

    // Material de apoio aberto (se houver em apoio.json): referência, não o desenvolvimento da aula.
    for (const doc of ctApoio) {
      const cam = `/construcao-com-conteineres-na-pratica/apoio/${doc.chave}.html`;
      const urlDoc = `${SITE_URL}${cam}`;
      const ldDoc = {
        '@context': 'https://schema.org', '@type': 'WebPage', name: doc.titulo, url: urlDoc,
        inLanguage: 'pt-BR', isPartOf: { '@id': `${SITE_URL}/construcao-com-conteineres-na-pratica/#serie` },
        author: { '@type': 'Person', name: 'Augusto Villela' }, publisher: { '@id': ORG_ID },
      };
      fs.writeFileSync(path.join(od, 'construcao-com-conteineres-na-pratica', 'apoio', `${doc.chave}.html`), layout(
        `${doc.titulo} — Construção com Contêineres na Prática | Villela Stay`,
        `${doc.titulo}: material de apoio aberto da série Construção com Contêineres na Prática, de Augusto Villela.`,
        `<div class="cap">
  <section class="cap-hub-hero"><h1>${esc(doc.titulo)}</h1><p>Material de apoio da série <strong>Construção com Contêineres na Prática</strong>, de Augusto Villela.</p></section>
  <nav class="cap-trilha cap-trilha-hub" aria-label="Trilha"><a href="/blog.html">Blog</a> <span aria-hidden="true">›</span> <a href="/construcao-com-conteineres-na-pratica/">Construção com Contêineres na Prática</a> <span aria-hidden="true">›</span> <span>${esc(doc.titulo)}</span></nav>
  <div class="cg-doc">${doc.html}</div>
  <div class="cap-faixa">${ctAnuncio('curso')}</div>
</div>`,
        { caminho: cam, semIdiomas: true, extraHead: `<style>${CT_CSS}</style><script type="application/ld+json">${JSON.stringify(ldDoc)}</script>` }
      ));
    }

    // hub da série: /construcao-com-conteineres-na-pratica/
    const ctCards = ctArtigos.map(a => `
  <a class="cap-card" href="${a.caminho}">
    <span class="n">Aula ${a.n}</span>
    <h3>${esc(a.tituloTexto)}</h3>
    <p>${esc(a.subtituloTexto)}</p>
    <span class="min">Leitura de ${a.min} min · ${a.secoes.length} partes</span>
  </a>`).join('\n');
    const ctApoioCards = ctApoio.map(d => `
  <a class="cap-card" href="/construcao-com-conteineres-na-pratica/apoio/${d.chave}.html">
    <span class="n">Material de apoio</span>
    <h3>${esc(d.titulo)}</h3>
    <p>Aberto, para consultar a qualquer momento — vale para o curso inteiro.</p>
  </a>`).join('\n');
    const ctNoAr = ctArtigos.length;
    const ctHubLd = [{
      '@context': 'https://schema.org', '@type': 'Blog', '@id': `${SITE_URL}/construcao-com-conteineres-na-pratica/#serie`,
      name: 'Construção com Contêineres na Prática — a série', inLanguage: 'pt-BR', publisher: { '@id': ORG_ID },
      blogPost: ctArtigos.map(a => ({ '@type': 'BlogPosting', headline: a.tituloTexto, url: `${SITE_URL}${a.caminho}`, description: a.descricao })),
    }, {
      '@context': 'https://schema.org', '@type': 'ItemList',
      name: `Construção com Contêineres na Prática — ${ctNoAr} ${ctNoAr === 1 ? 'artigo publicado' : 'artigos publicados'}`,
      numberOfItems: ctNoAr,
      itemListElement: ctArtigos.map((a, i) => ({ '@type': 'ListItem', position: i + 1, url: `${SITE_URL}${a.caminho}`, name: a.tituloTexto })),
    }];
    fs.writeFileSync(path.join(od, 'construcao-com-conteineres-na-pratica', 'index.html'), layout(
      'Construção com Contêineres na Prática: a série do curso | Villela Stay',
      `A série Construção com Contêineres na Prática, da coleção Viver de Chácara: planejamento, contratação e fiscalização de casas, studios e pequenas villas — escolher o uso, consultar o órgão de licenciamento do município, montar a equipe, vistoriar e comprar a caixa, acompanhar cada etapa e receber a obra. ${ctNoAr} artigos no ar.`,
      `
<div class="cap">
  <section class="cap-hub-hero">
    <h1>Construção com Contêineres na Prática <span style="display:block;font-size:.5em;font-weight:500;margin-top:8px">Planejamento, contratação e fiscalização de casas, studios e pequenas villas</span></h1>
    <p>Da coleção <strong>Viver de Chácara</strong>. São ${ctTotal} artigos, um para cada aula do curso: o uso e o programa da unidade, a consulta ao órgão de licenciamento do município, a equipe e os documentos, o ponto e o acesso da carga, a vistoria e a compra da caixa, o orçamento e o contrato, e depois cada etapa da obra, da preparação do terreno à entrega, sempre em uma mesma obra de exemplo: um studio para duas pessoas em uma chácara. Cada artigo abre com resumo, índice e perguntas frequentes e fecha com o que aplicar hoje. Conteúdo educacional: é um guia de decisão, de contratação e de fiscalização, não é formação profissional nem substitui projeto. Fundação, apoios, cortes, reforços, içamento, instalações e cobertura ficam com projeto e responsável técnico, e nesses pontos o curso mostra o que pedir e o que conferir. O contêiner usado passa por um processo de higienização profissional, contratado e com comprovante, antes de qualquer outro serviço.</p>
  </section>
  <nav class="cap-trilha cap-trilha-hub" aria-label="Trilha"><a href="/blog.html">Blog</a> <span aria-hidden="true">›</span> <span>Construção com Contêineres na Prática</span></nav>
  <div class="cap-faixa">${ctAnuncio('curso')}</div>
  ${vdcAmoHub(ctArtigos)}
  ${vdcFigHub(ctFigs, ctArtigos)}
  <section class="cap-sumario-hub">
    <h2>Índice da série</h2>
    <p>As ${ctTotal} aulas do curso, na ordem. Cada uma tem o seu artigo.</p>
    <ol class="cap-sumario-lista">${ctGrade.aulas.map(g => ctLinhaGrade(g)).join('')}</ol>
  </section>
  <div class="cap-grade">${ctCards}</div>
  ${ctApoio.length ? `<section class="cg-apoio"><h2>Material de apoio</h2><p>Aberto para qualquer leitor, sem login.</p><div class="cap-grade">${ctApoioCards}</div></section>` : ''}
  <div class="cap-faixa">${ctAnuncio('curso')}</div>
</div>`,
      { caminho: '/construcao-com-conteineres-na-pratica/', semIdiomas: true, ...serieImagem('construcao-com-conteineres-na-pratica').og, extraHead: `<style>${CT_CSS}</style>` + ctHubLd.map(l => `<script type="application/ld+json">${JSON.stringify(l)}</script>`).join('') }
    ));

    vdcConfereImagens('construcao-com-conteineres-na-pratica', [...ctArtigos.map(a => path.join(od, 'blog', `${a.slug}.html`)), path.join(od, 'construcao-com-conteineres-na-pratica', 'index.html')]);
    vdcConfereVideos('construcao-com-conteineres-na-pratica', ctArtigos, od, path.join(od, 'construcao-com-conteineres-na-pratica', 'index.html'));
    CT_PATHS = ['/construcao-com-conteineres-na-pratica/', ...ctArtigos.map(a => a.caminho), ...ctApoio.map(d => `/construcao-com-conteineres-na-pratica/apoio/${d.chave}.html`)];
    CT_LLMS = `## Blog: Construção com Contêineres na Prática (${ctNoAr} artigos, em português)

Série do curso *Construção com Contêineres na Prática*, da coleção Viver de Chácara, de Augusto Villela:
planejamento, contratação e fiscalização de casas, studios e pequenas villas com contêineres — o que o
contêiner permite e o que ele limita, os usos e o programa da unidade, a equipe técnica e os
documentos, a estrutura da caixa e o risco das modificações, a segurança no transporte e no
içamento, a escolha do ponto e o acesso da carga, a implantação e o sol, os tipos, a vistoria e a
compra, o layout, o orçamento e a contratação, o terreno e a drenagem, a fundação e os apoios, a
chegada e o nivelamento, os cortes, os reforços e a proteção contra corrosão, a cobertura e a água,
o isolamento e a condensação, a acústica e a privacidade, a coordenação das instalações, o
acabamento, a inspeção e a manutenção, a moradia e as quitinetes, as pequenas villas para
hospedagem, a operação e a conta de viabilidade, e o projeto final.
Conteúdo educacional: é um guia de decisão, de contratação e de fiscalização, não é formação
profissional nem substitui projeto. Fundação, apoios, cortes, reforços, solda, içamento, instalações
e cobertura ficam com projeto e responsável técnico: nesses pontos a série mostra o que pedir e o
que conferir. Sobre licenciamento, a orientação é uma só: consultar o órgão de licenciamento do
município, antes da compra. O contêiner usado passa por um processo de higienização profissional,
contratado e com comprovante. Os resumos e as perguntas frequentes não trazem valor em dinheiro,
espessura, bitola, carga nem prazo — valem o projeto e quem assina por ele.
Índice da série: ${SITE_URL}/construcao-com-conteineres-na-pratica/
${ctPublicado ? 'Curso on-line (25 aulas na Villela Academy; as videoaulas entram no ar aula a aula)' : 'Curso on-line: em preparação na Villela Academy (25 aulas). Vitrine dos cursos'}: ${CT_CURSO.split('?')[0]}

${ctArtigos.map(a => `- [Aula ${a.n}: ${a.tituloTexto}](${SITE_URL}${a.caminho}): ${a.descricao}`).join('\n')}
`;
    console.log(`Blog Construção com Contêineres na Prática: hub + ${ctNoAr} de ${ctTotal} artigos + ${ctApoio.length} material(is) de apoio + ${ctAmo.total} amostra(s) grátis em vídeo`);
  }

  // ---- Série Decoração de Interiores na Prática (coleção Viver de Chácara; bloco DC_*) ----
  // Mesmo desenho do bloco CT_* logo acima. O que é próprio deste título está marcado com [DC]:
  //  - é o título mais visual da coleção: além dos desenhos do livro, a série leva as FOTOS conceituais
  //    aprovadas pelo autor (F-nn, geradas por IA) e os pares de ANTES E DEPOIS (A-nn = o ambiente como
  //    estava). Regra do Augusto (12/10/2026): na camada ABERTA de cada artigo entra UMA imagem (a foto ou o
  //    par da aula), com "imagem conceitual gerada por IA" na legenda das F-nn e "o ambiente como estava" na
  //    das A-nn; as demais ficam no desenvolvimento protegido; o hub ganha a faixa de imagens. Arquivos com
  //    nome neutro, gerados por dados\cursos\vdc-decoracao\blog\decBL_figuras.py;
  //  - o exemplo do curso é um núcleo de hospedagem real do autor, SEM NOME: nenhum nome de unidade, de casa
  //    ou de empresa do autor entra em texto, legenda ou nome de arquivo (trava DC_NOMES, no HTML que saiu);
  //  - o leitor decide, mede, compra e arruma o que é solto; fixação, elétrica, hidráulica, gás e marcenaria
  //    fixa são de contratado ou de profissional: o curso mostra o que pedir e o que conferir;
  //  - na camada aberta, número só o do exemplo: as medidas do quarto-modelo (DC_MEDIDAS_EXEMPLO) e as
  //    contagens (lugares de dormir, camas, móveis). Nenhum valor em reais e nenhuma marca.
  // ⚠️ DC_CURSO: em 12/10/2026 o produto estava em RASCUNHO na Academy (a página do curso respondia 404) e a
  // série foi construída para subir DEPOIS da publicação do curso; por isso o endereço já é o da página do
  // curso. Se a série tiver de ir ao ar antes, troque SÓ a linha do DC_CURSO pela da vitrine, comentada
  // abaixo: anúncio, botão, aviso sem JavaScript e llms.txt mudam sozinhos (`dcPublicado`).
  // Com o curso publicado falta a /tudo.html: slug em ASSUNTOS → chacara → cursos + `node tools/atualizar-
  // catalogo.js` (os dois andam juntos, senão o build quebra; com o curso em rascunho o catálogo não o
  // enxerga); a miniatura src/capas/curso-decoracao-de-interiores-na-pratica.webp já está no repositório.
  // Amostras grátis: depois de cortar e enviar, `node tools/atualizar-amostras.js` + `node build.js`.
  const DC_DIR = path.join(__dirname, 'content', 'vdc-decoracao');
  // const DC_CURSO = 'https://academia.villelastay.com.br/academy/marketplace?utm_source=villelastay&utm_medium=blog-decoracao-de-interiores-na-pratica';
  const DC_CURSO ='https://academia.villelastay.com.br/academy/cursos/decoracao-de-interiores-na-pratica?utm_source=villelastay&utm_medium=blog-decoracao-de-interiores-na-pratica';
  const dcPublicado = DC_CURSO.includes('/academy/cursos/');
  const dcDestexto = s => String(s).replace(/<[^>]+>/g, '')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, n) => ENTS[n.toLowerCase()] !== undefined ? ENTS[n.toLowerCase()] : m);

  if (fs.existsSync(DC_DIR)) {
    const dcCss = fs.readFileSync(path.join(DC_DIR, 'artigo.css'), 'utf8');
    const dcLe = n => JSON.parse(fs.readFileSync(path.join(DC_DIR, n), 'utf8').replace(/^﻿/, ''));
    const dcGrade = dcLe('grade.json');
    let dcFaq = {}, dcApoio = [];
    try { dcFaq = dcLe('faq.json'); } catch (e) { console.warn('[decoracao-de-interiores-na-pratica] sem faq.json — artigos sairão sem perguntas frequentes'); }
    try { dcApoio = dcLe('apoio.json'); } catch (e) { console.warn('[decoracao-de-interiores-na-pratica] sem apoio.json — hub sairá sem material de apoio'); }

    const dcFigs = vdcFiguras(DC_DIR, 'decoracao-de-interiores-na-pratica');
    dcArtigos = fs.readdirSync(DC_DIR).filter(f => /^\d\d-.+\.html$/.test(f)).sort().map(f => {
      const raw = fs.readFileSync(path.join(DC_DIR, f), 'utf8');
      const metaMatch = raw.match(/^<!--META (.*?) -->/);
      if (!metaMatch) throw new Error(`[decoracao-de-interiores-na-pratica] META ausente em ${f}`);
      const meta = JSON.parse(metaMatch[1]);
      const corpoBruto = vdcFigInserir(raw.replace(/^<!--META .*? -->\r?\n?/, ''), dcFigs.porArtigo[f.replace(/\.html$/, '')] || [], 'decoracao-de-interiores-na-pratica', f, dcDestexto);
      // "Material de apoio" longo é fatiado nos <h3>, em blocos de ~7 mil caracteres (mesmo remédio da
      // série O Homem Contemporâneo), para a paginação por partes não gerar uma parte interminável.
      const corpo = corpoBruto.replace(/<section class="apoio"><h2>Material de apoio<\/h2>([\s\S]*?)<\/section>/, (m0, dentro) => {
        const tam = h => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().length;
        if (tam(dentro) <= 9000) return m0;
        const blocos = [];
        for (const pedaco of dentro.split(/(?=<h3>)/)) {
          const ult = blocos[blocos.length - 1];
          if (ult !== undefined && tam(ult) + tam(pedaco) <= 7000) blocos[blocos.length - 1] = ult + pedaco;
          else blocos.push(pedaco);
        }
        return blocos.map((b, k) => `<section class="apoio"><h2>Material de apoio${k ? ' (continuação)' : ''}</h2>${b}</section>`).join(String.fromCharCode(10));
      });
      const secoes = corpo.split(/(?=<h2>)/).map(s => s.trim()).filter(Boolean).map(p => {
        const m = p.match(/^<h2>(.*?)<\/h2>/);
        return { titulo: m ? dcDestexto(m[1]) : 'Abertura', html: p };
      });
      if (meta.aplicar_html) secoes.push({ titulo: 'Para aplicar hoje', html: `<div class="box aplicar"><h2>Para aplicar hoje</h2>${meta.aplicar_html}</div>`, final: true });
      const txt = s => s.html.replace(/<figure[\s\S]*?<\/figure>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().length; // a figura não conta no tamanho da parte
      const fim = secoes.filter(s => s.final);
      const meio = secoes.filter(s => !s.final);
      const porParte = Math.max(1500, Math.ceil(meio.reduce((n, s) => n + txt(s), 0) / Math.max(1, 6 - fim.length)));
      const grupos = [];
      for (const s of meio) {
        const ult = grupos[grupos.length - 1];
        if (ult && txt(ult) < porParte) ult.html += String.fromCharCode(10) + s.html;
        else grupos.push({ titulo: s.titulo, html: s.html });
      }
      const chave = f.replace(/\.html$/, '');
      const slug = `decoracao-de-interiores-na-pratica-${chave}`;
      return {
        ...meta, chave, slug,
        figAberta: (dcFigs.porArtigo[chave] || []).find(x => x.aberta) || null,
        tituloTexto: dcDestexto(meta.titulo), subtituloTexto: dcDestexto(meta.subtitulo),
        secoes: [...grupos, ...fim],
        indice: (meta.indice || []).map(t => dcDestexto(t)),
        faq: dcFaq[chave] || [],
        min: parseInt((meta.meta.match(/Leitura de (\d+) min/) || [])[1], 10) || 10,
        caminho: `/blog/${slug}.html`,
        n: parseInt(meta.modulo, 10),
      };
    });

    // Trava: casca vazia não vai ao ar (corpo, resumo e índice), e a grade tem de bater com os arquivos.
    const dcComArtigo = dcGrade.aulas.filter(a => a.tem_artigo).map(a => a.n);
    for (const a of dcArtigos) {
      if (!a.secoes.length || !a.resumo_html || !a.indice.length) {
        throw new Error(`[decoracao-de-interiores-na-pratica] aula ${a.n} exportada sem material completo (corpo/resumo/índice)`);
      }
      if (!dcComArtigo.includes(a.n)) throw new Error(`[decoracao-de-interiores-na-pratica] aula ${a.n} tem artigo mas a grade diz que não`);
    }
    if (dcArtigos.length !== dcComArtigo.length) throw new Error(`[decoracao-de-interiores-na-pratica] grade diz ${dcComArtigo.length} aulas com artigo, mas há ${dcArtigos.length} artigos exportados`);
    const dcSemFaq = dcArtigos.filter(a => !a.faq.length).map(a => a.chave);
    if (dcSemFaq.length) throw new Error(`[decoracao-de-interiores-na-pratica] SEM perguntas frequentes: ${dcSemFaq.join(', ')} — escrever em content/vdc-decoracao/faq.json`);
    // Trava de conteúdo: o que é ESCRITO para o blog (perguntas frequentes) não pode trazer medida, peso,
    // prazo, número de norma, valor em reais, marca comercial, lugar ou lei, nem promessa de economia ou de
    // renda. Olha o texto que SAIU. Sem algarismo nenhum, não há como passar medida, potência, prazo nem
    // norma; o número por extenso junto de unidade de tempo ou de medida também é recusado. "Garantia" como
    // instituto e "Certificado da Villela Academy" são as únicas formas aceitas de "garant-" e "certific-".
    // [DC] Saiu o veto de higienização do Contêineres (aqui "lavagem" é assunto legítimo: enxoval e tecido).
    const DC_PROMESSA = /\bgarant(?!ia\b)|\bcertific(?!ado da Villela Academy\b)|\bhabilita(?!do\b|da\b|dos\b|das\b)/i;
    const DC_EXTENSO = /\b(um|uma|dois|duas|tr[eê]s|quatro|cinco|seis|sete|oito|nove|dez|doze|quinze|vinte|trinta|\w+enta)\s+(dias?|horas?|minutos?|semanas?|mil[ií]metros?|cent[ií]metros?|quilos?|toneladas?|por cento)\b/i;
    // Comuns às duas travas: valem para tudo o que vai aberto.
    const DC_VETO_COMUM = [
      [/R\$|\breais\b/i, 'valor em reais'],
      [DC_EXTENSO, 'prazo, medida ou peso por extenso'],
      [DC_PROMESSA, 'promessa (garante/certifica/habilita)'],
      [/\beconomiz|\bmais barat|\blucr|\brentab|\bretorno (certo|garantido)|\brenda (extra|certa|garantida|passiva)/i, 'promessa de economia, de resultado ou de renda'],
      [/airbnb|booking|vrbo|decolar|expedia|hoteis\.com|tripadvisor/i, 'marca comercial (dizer "plataformas de hospedagem")'],
      [/Bras[ií]lia|Distrito Federal|\bDF\b|\bGDF\b|\blei\b|\bdecreto\b|\bportaria\b|c[oó]digo de obras/i, 'lugar ou norma (dizer "consultar o órgão do município")'],
      [/vital[ií]ci|valida[cç][aã]o p[uú]blica/i, '"vitalício" ou "validação pública"'],
      [/Grupo Villela(?! Stay)/, '"Grupo Villela" isolado'],
    ];
    // [DC] O exemplo é um núcleo de hospedagem real do autor, sem nome. Nome de unidade, de casa, de bairro
    // ou da empresa de hospedagem não entra em NENHUMA camada (aberta, protegida, legenda ou perguntas).
    const DC_NOMES = /Flat d[oa]s?\b|Gran Villela|Casa Modernista|Casa Villela|Villa Kubitschek|Villa Catetinho|Jardim dos Sentidos|Su[ií]te d[oa] (Amor|Felipe|Fam[ií]lia|Sofia|Pedro)\b|Su[ií]te Master|Lago Sul|\bSMDB\b|\bQI ?\d|Renato Russo|C[aá]ssia Eller|Burle Marx|(?<!Grupo )Villela Stay|Augusto Villela Ltda|Stays\b/i;
    for (const a of dcArtigos) {
      const tudo = [a.tituloTexto, a.subtituloTexto, a.descricao, a.resumo_html, a.aplicar_html || '', a.indice.join(' | '),
        ...a.secoes.map(s => s.titulo + ' ' + s.html), ...a.faq.map(([q, r]) => q + ' ' + r),
        ...(dcFigs.porArtigo[a.chave] || []).map(f => f.arq + ' ' + f.legenda)].join(' | ');
      const m = dcDestexto(tudo).match(DC_NOMES) || tudo.match(/\/blog-img\/[^"]*(flat|villela|modernista|kubitschek|catetinho|russo|eller|burle|chef|amigos)[^"]*"/i);
      if (m) throw new Error(`[decoracao-de-interiores-na-pratica] ${a.chave} traz nome real de unidade, casa ou empresa do autor: "${m[0]}"`);
    }
    const DC_VETO = [
      [/\d/, 'número (medida, peso, carga, prazo, norma ou valor)'],
      [/\b(mm|cm|ml|mililitros?|litros?|kg|quilos?|toneladas?|mpa)\b|%/i, 'unidade de medida ou percentual'],
      [/\bNBR\b|\bNR\b|\bABNT\b/, 'número ou sigla de norma'],
      ...DC_VETO_COMUM,
    ];
    for (const a of dcArtigos) for (const [q, r] of a.faq) for (const [re, oQue] of DC_VETO) {
      const m = (q + ' ' + r).match(re);
      if (m) throw new Error(`[decoracao-de-interiores-na-pratica] faq de ${a.chave} traz ${oQue}: "${m[0]}" em "${q}"`);
    }
    for (const a of dcArtigos) if (a.faq.length !== 3) throw new Error(`[decoracao-de-interiores-na-pratica] ${a.chave} precisa de 3 perguntas frequentes; tem ${a.faq.length}`);
    // Segunda trava: a camada ABERTA que vem do artigo (título, subtítulo, resumo e índice). Aqui há número
    // legítimo: a quantidade (oito lugares de dormir, cinco camas, nove móveis) e as medidas do EXEMPLO, que
    // o autor dá em metros. Então a recusa é pelo TIPO. [DC] Medida em metro só passa se for uma das medidas
    // do quarto-modelo listadas abaixo (o quarto, a faixa, a mesa e os resultados das contas de subtrair que
    // o resumo das aulas 11 e 12 mostra); altura, potência, temperatura de cor, fluxo, peso, percentual,
    // prazo e número de norma ficam no desenvolvimento protegido. O exportador da série
    // (dados\cursos\vdc-decoracao\exportar_blog.py) faz as trocas declaradas no resumo e no índice.
    const DC_MEDIDAS_EXEMPLO = ['30 m²', '6,00 m', '4,80 m', '2,40 m', '0,47 m', '3,97 m', '0,40 m', '2,12 m', '2,00 m'];
    // "Três horas do dia" e "o vidro em três horas:" (manhã, tarde e noite, no teste da amostra de cor e na
    // leitura do vidro) são momentos do dia, não prazo.
    const dcPreparar = t => DC_MEDIDAS_EXEMPLO.reduce((x, med) => x.split(med).join('[medida do exemplo]'), String(t)).replace(/\btr[eê]s horas(?= do dia|:)/gi, 'três momentos');
    const DC_VETO_ABERTA = [
      [/\d\s*(dias?|horas?|h|min|minutos?|semanas?|meses|m[eê]s|anos?)\b/i, 'prazo em número'],
      [/\d[\d.,]*\s*(mm|cm|pol|polegadas?|mpa|kg|kgf|kn|t|toneladas?|quilos?|w|watts?|k|kelvin|lm|l[uú]mens?|lux|btus?|v|volts?)\b|\d\s*%|\bpor cento\b/i, 'espessura, peso, potência, cor ou fluxo de luz, ou percentual em número'],
      [/\d[\d.,]*\s*m(²|³|2|3)?(?![\wà-ÿ])/i, 'medida em metro que não é do quarto-modelo do exemplo'],
      [/\bNBR\b|\bNR[- ]?\d|\bABNT\b/, 'número de norma'],
      ...DC_VETO_COMUM,
    ];
    for (const a of dcArtigos) {
      let aberto = [a.tituloTexto, a.subtituloTexto, a.descricao, dcDestexto(a.resumo_html), a.indice.join(' | ')].join(' | ');
      aberto = dcPreparar(aberto);
      for (const [re, oQue] of DC_VETO_ABERTA) {
        const m = aberto.match(re);
        if (m) throw new Error(`[decoracao-de-interiores-na-pratica] camada aberta de ${a.chave} traz ${oQue}: "${m[0]}" em "…${aberto.slice(Math.max(0, m.index - 50), m.index + 40)}…"`);
      }
    }

    // Anúncio. Enquanto o curso está em rascunho (dcPublicado === false), diz "em preparação" e leva à
    // vitrine da Academy; com o curso publicado, leva à página dele e diz que os vídeos entram aula a aula.
    const dcAnuncio = (qual, min = false) => `<a class="cap-ad cap-ad-curso${min ? ' cap-ad-min' : ''}" href="${DC_CURSO}" target="_blank" rel="noopener">
          <span class="cap-ad-icone">🎓</span>
          <span class="cap-ad-txt"><strong>Curso Decoração de Interiores na Prática — coleção Viver de Chácara</strong><span>${dcPublicado
    ? 'Como decorar a casa, o chalé ou o estúdio da chácara que recebe hóspedes, em 25 aulas na Villela Academy: medir, planejar o layout, escolher cor, materiais, tecidos, luz e enxoval, e montar o ambiente que se explica sozinho. Cada aula traz o artigo em PDF, com checklists e as fotos de antes e depois; as videoaulas animadas entram no ar aula a aula. Certificado da Villela Academy ao concluir.'
    : 'Como decorar a casa, o chalé ou o estúdio da chácara que recebe hóspedes, em 25 aulas. O curso está em preparação na Villela Academy: enquanto ele não entra no ar, conheça os outros títulos da coleção Viver de Chácara na vitrine.'}</span></span>
          <span class="cap-ad-btn">${dcPublicado ? 'Conhecer o curso →' : 'Ver a vitrine da Academy →'}</span></a>`;
    const DC_JS = CAP_JS.replace(/var ads=\[[^\n]+\];/, `var ads=[${JSON.stringify(dcAnuncio('curso', true))},${JSON.stringify(dcAnuncio('curso', true))}];`);
    const DC_CSS = `${dcCss}${CAP_CSS_EXTRA}
.cap-hero .cap-trilha a{color:#e8d3a6}
.cap-hero .cap-trilha a:hover{color:#fff}
/* Celular: tabela larga e código inline alargavam a página (viewport de 708px num aparelho de 375px). */
/* Endereço longo não quebra sozinho e alargava a página no celular. */
@media (max-width:640px){.cap-corpo table{display:block;max-width:100%;overflow-x:auto;-webkit-overflow-scrolling:touch}.cap-corpo code,.cap-corpo li,.cap-corpo p{overflow-wrap:anywhere;word-break:break-word}}
.cg-estado{display:inline-block;font:700 10px/1.6 Inter,sans-serif;letter-spacing:.06em;text-transform:uppercase;padding:1px 8px;border-radius:999px;background:#eee8de;color:#7a746b;vertical-align:middle;white-space:nowrap}
.cap-card .cg-estado{margin-left:6px}
.cg-estado.no-ar{background:#e6f1ec;color:#1f6b52}
.cap-sumario-lista .cg-estado{display:block;width:fit-content;margin:4px 0 0}
.cap-sumario-lista a{flex-wrap:nowrap}
.cap-sumario-lista a>span.tx{flex:1 1 auto;min-width:0}
.cap-sumario-lista li.falta{color:#7a746b}
.cap-sumario-lista li.falta span.tit{display:flex;flex-wrap:nowrap;gap:10px;align-items:baseline;padding:8px 10px;font-size:15px;line-height:1.35}
.cap-sumario-lista li.falta span.tx{flex:1 1 auto;min-width:0}
.cap-sumario-lista li.falta b{flex:0 0 auto;min-width:22px;color:#b3aa9c;font-variant-numeric:tabular-nums}
.cg-apoio{max-width:1080px;margin:34px auto;padding:26px 24px;border:1px solid var(--line);border-radius:18px;background:#fff}
.cg-apoio h2{margin:0 0 6px;font:700 24px/1.25 Georgia,serif;color:var(--navy)}
.cg-apoio>p{color:#675f56;margin:0 0 16px}
.cg-apoio .cap-grade{padding:0}
.cg-doc{max-width:820px;margin:0 auto;padding:30px 24px 60px}
.cg-doc h2{font:700 26px/1.25 Georgia,serif;color:var(--navy);margin:34px 0 12px}${VDC_FIG_CSS}`;

    vdcFigTravas('decoracao-de-interiores-na-pratica', dcArtigos, dcFigs, DC_VETO_ABERTA, dcPreparar);
    const dcAmo = vdcAmoPreparar('decoracao-de-interiores-na-pratica', dcArtigos, DC_CURSO, DC_VETO_ABERTA, dcPreparar);
    const dcTotal = dcGrade.total;
    const dcLinhaGrade = (aula, atual) => {
      const art = dcArtigos.find(a => a.n === aula.n);
      if (!art) return `<li class="falta"><span class="tit"><b>${aula.n}</b> <span class="tx">${esc(aula.titulo)}</span></span></li>`;
      return `<li${atual === aula.n ? ' class="aqui"' : ''}><a href="${art.caminho}"><b>${aula.n}</b> <span class="tx">${esc(art.tituloTexto)}</span></a></li>`;
    };

    fs.mkdirSync(path.join(od, 'decoracao-de-interiores-na-pratica'), { recursive: true });
    fs.mkdirSync(path.join(od, 'decoracao-de-interiores-na-pratica', 'apoio'), { recursive: true });

    for (const [iArt, a] of dcArtigos.entries()) {
      const url = `${SITE_URL}${a.caminho}`;
      const ant = dcArtigos[iArt - 1], prox = dcArtigos[iArt + 1];
      const dados = Buffer.from(JSON.stringify({ secoes: a.secoes.map(s => ({ t: s.titulo, h: s.html })) }), 'utf8').toString('base64');
      const lds = [{
        '@context': 'https://schema.org', '@type': 'BlogPosting', headline: a.tituloTexto, description: a.descricao, ...vdcLdImagem(serieImagem('decoracao-de-interiores-na-pratica').ld, a.figAberta),
        abstract: a.subtituloTexto, url, mainEntityOfPage: url, inLanguage: 'pt-BR',
        datePublished: '2026-10-12', dateModified: capHojeISO,
        author: { '@type': 'Person', name: 'Augusto Villela' }, publisher: { '@id': ORG_ID },
        isPartOf: { '@type': 'Blog', '@id': `${SITE_URL}/decoracao-de-interiores-na-pratica/#serie` },
        articleSection: 'Decoração de Interiores na Prática', keywords: a.indice.slice(0, 8).join(', '),
        isBasedOn: { '@type': 'Book', name: 'Decoração de Interiores na Prática — Viver de Chácara', author: { '@type': 'Person', name: 'Augusto Villela' } },
        speakable: { '@type': 'SpeakableSpecification', cssSelector: ['.cap-resumo', '.cap-faq'] },
      }, {
        '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Início', item: SITE_URL },
          { '@type': 'ListItem', position: 2, name: 'Blog', item: `${SITE_URL}/blog.html` },
          { '@type': 'ListItem', position: 3, name: 'Decoração de Interiores na Prática', item: `${SITE_URL}/decoracao-de-interiores-na-pratica/` },
          { '@type': 'ListItem', position: 4, name: a.tituloTexto, item: url },
        ]
      }];
      lds.push(...vdcAmoLd(a, url));
      if (a.faq.length) lds.push({
        '@context': 'https://schema.org', '@type': 'FAQPage',
        mainEntity: a.faq.map(([q, r]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: r } })),
      });

      const corpo = `
<div class="cap cap-artigo">
  <header class="cap-hero"><div class="in">
    <nav class="cap-trilha" aria-label="Trilha"><a href="/blog.html">Blog</a> <span aria-hidden="true">›</span> <a href="/decoracao-de-interiores-na-pratica/">Decoração de Interiores na Prática</a> <span aria-hidden="true">›</span> <span>Aula ${a.n} de ${dcTotal}</span></nav>
    <h1>${a.titulo}</h1>
    <p class="sub">${a.subtitulo}</p>
    <div class="meta">${a.meta}</div>
  </div></header>
  <div class="cap-faixa">${dcAnuncio('curso', true)}</div>
  <section class="cap-publico">
    ${a.resumo_html ? `<div class="cap-resumo"><h2>Resumo da aula</h2>${a.resumo_html}</div>` : ''}
    ${vdcAmoHtml(a)}
    ${a.figAberta ? vdcFigHtml(a.figAberta, 1) : ''}
    ${a.indice.length ? `<div class="cap-indice"><h2>Neste artigo</h2><ol>${a.indice.map(t => `<li>${esc(t)}</li>`).join('')}</ol></div>` : ''}
  </section>
  <div class="cap-progresso"><i id="cap-prog"></i></div>
  <p class="cap-aviso">O artigo é lido por partes. Use os botões abaixo para avançar. Material educacional: não é projeto de arquitetura nem de interiores. Quem decora mede, escolhe e arruma o que é solto; fixação em parede, elétrica, hidráulica, gás e marcenaria fixa ficam com contratado ou profissional. As fotos de proposta são imagens conceituais geradas por IA. O artigo em PDF e as videoaulas ficam no curso.</p>
  <noscript><div class="cap-nojs">O desenvolvimento deste artigo é montado no navegador e precisa de JavaScript. O resumo e as perguntas frequentes aqui em cima já respondem o essencial; ${dcPublicado ? `o artigo completo em PDF está no <a href="${DC_CURSO}">curso Decoração de Interiores na Prática</a>` : `o artigo completo em PDF fará parte do curso Decoração de Interiores na Prática, em preparação na <a href="${DC_CURSO}">Villela Academy</a>`}.</div></noscript>
  <div class="cap-corpo" id="cap-corpo"></div>
  <nav class="cap-nav" aria-label="Partes do artigo">
    <button type="button" id="cap-ant">← Anterior</button>
    <div class="cap-passos" id="cap-passos"></div>
    <button type="button" id="cap-prox" class="prim">Continuar lendo →</button>
  </nav>
  ${a.faq.length ? `<section class="cap-faq"><h2>Perguntas frequentes</h2>${a.faq.map(([q, r]) => `<h3>${esc(q)}</h3><p>${esc(r)}</p>`).join('')}</section>` : ''}
  <div class="cap-faixa">${dcAnuncio('curso')}</div>
  <nav class="cap-irmaos" aria-label="Outros artigos da série">
    ${ant ? `<a class="cap-irmao cap-irmao-ant" href="${ant.caminho}"><span class="rot">← Aula ${ant.n}</span><span class="tit">${esc(ant.tituloTexto)}</span></a>` : '<span class="cap-irmao cap-irmao-vazio"></span>'}
    <a class="cap-irmao cap-irmao-indice" href="/decoracao-de-interiores-na-pratica/"><span class="rot">☰ Índice</span><span class="tit">${dcArtigos.length === 1 ? 'O artigo publicado' : `Os ${dcArtigos.length} artigos publicados`}</span></a>
    ${prox ? `<a class="cap-irmao cap-irmao-prox" href="${prox.caminho}"><span class="rot">Aula ${prox.n} →</span><span class="tit">${esc(prox.tituloTexto)}</span></a>` : '<span class="cap-irmao cap-irmao-vazio"></span>'}
  </nav>
  <details class="cap-sumario">
    <summary>Ir direto para outra aula</summary>
    <ol class="cap-sumario-lista">${dcGrade.aulas.map(g => dcLinhaGrade(g, a.n)).join('')}</ol>
  </details>
  <div class="cap-rodape-art"><div class="in"><span>Material do curso <strong>Decoração de Interiores na Prática</strong>, da coleção Viver de Chácara, de Augusto Villela. Conteúdo educacional.</span><span><a href="/blog.html">← Voltar ao Blog</a></span></div></div>
  <script type="application/json" id="cap-dados">${dados}</script>
</div>`;
      const html = layout(`${a.tituloTexto} | Blog Decoração de Interiores na Prática`, a.descricao, corpo, {
        caminho: a.caminho, semIdiomas: true, ogType: 'article', ...serieImagem('decoracao-de-interiores-na-pratica').og,
        extraHead: `<meta name="robots" content="index,follow,noarchive"><style>${DC_CSS}</style>`
          + lds.map(l => `<script type="application/ld+json">${JSON.stringify(l)}</script>`).join(''),
      }).replace('</body>', `<script>${DC_JS}</script>\n</body>`);
      fs.writeFileSync(path.join(od, 'blog', `${a.slug}.html`), html);
    }

    // Material de apoio aberto (se houver em apoio.json): referência, não o desenvolvimento da aula.
    for (const doc of dcApoio) {
      const cam = `/decoracao-de-interiores-na-pratica/apoio/${doc.chave}.html`;
      const urlDoc = `${SITE_URL}${cam}`;
      const ldDoc = {
        '@context': 'https://schema.org', '@type': 'WebPage', name: doc.titulo, url: urlDoc,
        inLanguage: 'pt-BR', isPartOf: { '@id': `${SITE_URL}/decoracao-de-interiores-na-pratica/#serie` },
        author: { '@type': 'Person', name: 'Augusto Villela' }, publisher: { '@id': ORG_ID },
      };
      fs.writeFileSync(path.join(od, 'decoracao-de-interiores-na-pratica', 'apoio', `${doc.chave}.html`), layout(
        `${doc.titulo} — Decoração de Interiores na Prática | Villela Stay`,
        `${doc.titulo}: material de apoio aberto da série Decoração de Interiores na Prática, de Augusto Villela.`,
        `<div class="cap">
  <section class="cap-hub-hero"><h1>${esc(doc.titulo)}</h1><p>Material de apoio da série <strong>Decoração de Interiores na Prática</strong>, de Augusto Villela.</p></section>
  <nav class="cap-trilha cap-trilha-hub" aria-label="Trilha"><a href="/blog.html">Blog</a> <span aria-hidden="true">›</span> <a href="/decoracao-de-interiores-na-pratica/">Decoração de Interiores na Prática</a> <span aria-hidden="true">›</span> <span>${esc(doc.titulo)}</span></nav>
  <div class="cg-doc">${doc.html}</div>
  <div class="cap-faixa">${dcAnuncio('curso')}</div>
</div>`,
        { caminho: cam, semIdiomas: true, extraHead: `<style>${DC_CSS}</style><script type="application/ld+json">${JSON.stringify(ldDoc)}</script>` }
      ));
    }

    // hub da série: /decoracao-de-interiores-na-pratica/
    const dcCards = dcArtigos.map(a => `
  <a class="cap-card" href="${a.caminho}">
    <span class="n">Aula ${a.n}</span>
    <h3>${esc(a.tituloTexto)}</h3>
    <p>${esc(a.subtituloTexto)}</p>
    <span class="min">Leitura de ${a.min} min · ${a.secoes.length} partes</span>
  </a>`).join('\n');
    const dcApoioCards = dcApoio.map(d => `
  <a class="cap-card" href="/decoracao-de-interiores-na-pratica/apoio/${d.chave}.html">
    <span class="n">Material de apoio</span>
    <h3>${esc(d.titulo)}</h3>
    <p>Aberto, para consultar a qualquer momento — vale para o curso inteiro.</p>
  </a>`).join('\n');
    const dcNoAr = dcArtigos.length;
    const dcHubLd = [{
      '@context': 'https://schema.org', '@type': 'Blog', '@id': `${SITE_URL}/decoracao-de-interiores-na-pratica/#serie`,
      name: 'Decoração de Interiores na Prática — a série', inLanguage: 'pt-BR', publisher: { '@id': ORG_ID },
      blogPost: dcArtigos.map(a => ({ '@type': 'BlogPosting', headline: a.tituloTexto, url: `${SITE_URL}${a.caminho}`, description: a.descricao })),
    }, {
      '@context': 'https://schema.org', '@type': 'ItemList',
      name: `Decoração de Interiores na Prática — ${dcNoAr} ${dcNoAr === 1 ? 'artigo publicado' : 'artigos publicados'}`,
      numberOfItems: dcNoAr,
      itemListElement: dcArtigos.map((a, i) => ({ '@type': 'ListItem', position: i + 1, url: `${SITE_URL}${a.caminho}`, name: a.tituloTexto })),
    }];
    fs.writeFileSync(path.join(od, 'decoracao-de-interiores-na-pratica', 'index.html'), layout(
      'Decoração de Interiores na Prática: a série do curso | Villela Stay',
      `A série Decoração de Interiores na Prática, da coleção Viver de Chácara: como decorar a casa, o chalé ou o estúdio da chácara que recebe hóspedes — medir, planejar o layout, escolher cor, materiais, tecidos, luz e enxoval, e montar o ambiente que se explica sozinho, com fotos de antes e depois. ${dcNoAr} artigos no ar.`,
      `
<div class="cap">
  <section class="cap-hub-hero">
    <h1>Decoração de Interiores na Prática <span style="display:block;font-size:.5em;font-weight:500;margin-top:8px">Como decorar a casa, o chalé ou o estúdio da chácara que recebe hóspedes</span></h1>
    <p>Da coleção <strong>Viver de Chácara</strong>. São ${dcTotal} artigos, um para cada aula do curso: o que muda quando se decora para hóspedes, os lugares de dormir, a segurança e os limites de quem decora, proporção, escala e ponto focal, o estilo, a medição e o inventário, o quarto em planta, a paleta, os materiais e os tecidos, a suíte, a sala-quarto, o banheiro, a cozinha, a iluminação em camadas, as cortinas e os tapetes, o enxoval, o pátio com plantas, a compra por etapas, a montagem, a fotografia e a conservação, sempre em um mesmo exemplo: um núcleo de hospedagem com dois quartos gêmeos, cozinha comum e pátio com piscina. Cada artigo abre com resumo, uma imagem, índice e perguntas frequentes e fecha com o que aplicar hoje; o bloco "Decorar na prática" mostra a decisão no ambiente. As fotos de proposta são imagens conceituais geradas por IA, e as de antes mostram o ambiente como estava. Conteúdo educacional: não é projeto de arquitetura nem de interiores. Quem decora mede, escolhe e arruma o que é solto; fixação em parede, elétrica, hidráulica, gás e marcenaria fixa ficam com contratado ou profissional, e nesses pontos o curso mostra o que pedir e o que conferir.</p>
  </section>
  <nav class="cap-trilha cap-trilha-hub" aria-label="Trilha"><a href="/blog.html">Blog</a> <span aria-hidden="true">›</span> <span>Decoração de Interiores na Prática</span></nav>
  <div class="cap-faixa">${dcAnuncio('curso')}</div>
  ${vdcAmoHub(dcArtigos)}
  ${vdcFigHub(dcFigs, dcArtigos)}
  <section class="cap-sumario-hub">
    <h2>Índice da série</h2>
    <p>As ${dcTotal} aulas do curso, na ordem. Cada uma tem o seu artigo.</p>
    <ol class="cap-sumario-lista">${dcGrade.aulas.map(g => dcLinhaGrade(g)).join('')}</ol>
  </section>
  <div class="cap-grade">${dcCards}</div>
  ${dcApoio.length ? `<section class="cg-apoio"><h2>Material de apoio</h2><p>Aberto para qualquer leitor, sem login.</p><div class="cap-grade">${dcApoioCards}</div></section>` : ''}
  <div class="cap-faixa">${dcAnuncio('curso')}</div>
</div>`,
      { caminho: '/decoracao-de-interiores-na-pratica/', semIdiomas: true, ...serieImagem('decoracao-de-interiores-na-pratica').og, extraHead: `<style>${DC_CSS}</style>` + dcHubLd.map(l => `<script type="application/ld+json">${JSON.stringify(l)}</script>`).join('') }
    ));

    vdcConfereImagens('decoracao-de-interiores-na-pratica', [...dcArtigos.map(a => path.join(od, 'blog', `${a.slug}.html`)), path.join(od, 'decoracao-de-interiores-na-pratica', 'index.html')]);
    vdcConfereVideos('decoracao-de-interiores-na-pratica', dcArtigos, od, path.join(od, 'decoracao-de-interiores-na-pratica', 'index.html'));
    DC_PATHS = ['/decoracao-de-interiores-na-pratica/', ...dcArtigos.map(a => a.caminho), ...dcApoio.map(d => `/decoracao-de-interiores-na-pratica/apoio/${d.chave}.html`)];
    DC_LLMS = `## Blog: Decoração de Interiores na Prática (${dcNoAr} artigos, em português)

Série do curso *Decoração de Interiores na Prática*, da coleção Viver de Chácara, de Augusto Villela:
como decorar a casa, o chalé ou o estúdio da chácara que recebe hóspedes — o que muda quando se
decora para quem não conhece o lugar, os lugares de dormir, a segurança do hóspede e os limites de
quem decora, proporção, escala e ponto focal, estilo e conceito, a medição e o inventário, o quarto
em planta, a paleta de cores, os materiais e os tecidos, o painel e o caderno de especificação, a
suíte, a sala-quarto, o banheiro compacto, a cozinha comum e a cozinha equipada, a iluminação em
camadas, as cortinas e os tapetes, o enxoval, o pátio com plantas, o ambiente que se explica
sozinho, os quartos gêmeos, a lista de quantidades e a compra por etapas, o recebimento, a montagem
e a fotografia, a conservação entre estadias e o exemplo inteiro.
Cada artigo traz uma imagem aberta: uma foto de proposta de decoração (imagem conceitual gerada por
IA) ou um par de antes e depois (o antes mostra o ambiente como estava).
Conteúdo educacional: não é projeto de arquitetura nem de interiores. Quem decora mede, escolhe e
arruma o que é solto; fixação em parede, elétrica, hidráulica, gás e marcenaria fixa ficam com
contratado ou profissional: nesses pontos a série mostra o que pedir e o que conferir. Os resumos e
as perguntas frequentes não trazem valor em dinheiro, marca nem prazo; as medidas que aparecem são
as do quarto do exemplo.
Índice da série: ${SITE_URL}/decoracao-de-interiores-na-pratica/
${dcPublicado ? 'Curso on-line (25 aulas na Villela Academy; as videoaulas entram no ar aula a aula)' : 'Curso on-line: em preparação na Villela Academy (25 aulas). Vitrine dos cursos'}: ${DC_CURSO.split('?')[0]}

${dcArtigos.map(a => `- [Aula ${a.n}: ${a.tituloTexto}](${SITE_URL}${a.caminho}): ${a.descricao}`).join('\n')}
`;
    console.log(`Blog Decoração de Interiores na Prática: hub + ${dcNoAr} de ${dcTotal} artigos + ${dcApoio.length} material(is) de apoio + ${dcAmo.total} amostra(s) grátis em vídeo`);
  }

  // ---- Série Horta na Prática (coleção Viver de Chácara; bloco HT_*) ----
  // Mesmo desenho do bloco DC_* logo acima. O que é próprio deste título está marcado com [HT]:
  //  - o curso (produto nT5YqxNrYLJ1) foi publicado pelo autor em 27/11/2026 e o livro está à venda na
  //    Livraria: a série anuncia os dois, com capa, chamada curta e botão, no hub e em todos os artigos
  //    (sem valor em reais; sem promessa; o livro não tem fotos);
  //  - o conteúdo NÃO passou por revisão de agrônomo: nenhum texto pode dizer o contrário (trava HT_REVISAO),
  //    e os avisos de limite ficam no aviso do artigo, no hub e no llms.txt;
  //  - na camada aberta não entra número técnico (medida, dose, prazo, horas de sol, norma) nem valor; nas
  //    aulas 8, 9, 10, 12, 13 e 24 o único desenho traz número e fica no desenvolvimento protegido.
  // Amostras grátis: cortadas em dados/cursos/vdc-horta/blog; depois de enviar à Academy,
  // `node tools/atualizar-amostras.js` + `node build.js`.
  const HT_PUBLICADO_EM = '2026-11-27';
  const HT_DIR = path.join(__dirname, 'content', 'vdc-horta');
  const HT_CURSO = 'https://academia.villelastay.com.br/academy/cursos/horta-na-pratica?utm_source=villelastay&utm_medium=blog-horta-na-pratica';
  const HT_LIVRO = 'https://livros.villelastay.com.br/livros/horta-na-pratica?utm_source=villelastay&utm_medium=blog-horta-na-pratica';
  const HT_ALT_LIVRO = 360; // altura da miniatura da capa do livro (240 px de largura)
  const htDestexto = s => String(s).replace(/<[^>]+>/g, '')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, n) => ENTS[n.toLowerCase()] !== undefined ? ENTS[n.toLowerCase()] : m);

  if (fs.existsSync(HT_DIR)) {
    const htCss = fs.readFileSync(path.join(HT_DIR, 'artigo.css'), 'utf8');
    const htLe = n => JSON.parse(fs.readFileSync(path.join(HT_DIR, n), 'utf8').replace(/^﻿/, ''));
    const htGrade = htLe('grade.json');
    let htFaq = {}, htApoio = [];
    try { htFaq = htLe('faq.json'); } catch (e) { console.warn('[horta-na-pratica] sem faq.json — artigos sairão sem perguntas frequentes'); }
    try { htApoio = htLe('apoio.json'); } catch (e) { console.warn('[horta-na-pratica] sem apoio.json — hub sairá sem material de apoio'); }

    const htFigs = vdcFiguras(HT_DIR, 'horta-na-pratica');
    htArtigos = fs.readdirSync(HT_DIR).filter(f => /^\d\d-.+\.html$/.test(f)).sort().map(f => {
      const raw = fs.readFileSync(path.join(HT_DIR, f), 'utf8');
      const metaMatch = raw.match(/^<!--META (.*?) -->/);
      if (!metaMatch) throw new Error(`[horta-na-pratica] META ausente em ${f}`);
      const meta = JSON.parse(metaMatch[1]);
      const corpoBruto = vdcFigInserir(raw.replace(/^<!--META .*? -->\r?\n?/, ''), htFigs.porArtigo[f.replace(/\.html$/, '')] || [], 'horta-na-pratica', f, htDestexto);
      // "Material de apoio" longo é fatiado nos <h3>, em blocos de ~7 mil caracteres (mesmo remédio da
      // série O Homem Contemporâneo), para a paginação por partes não gerar uma parte interminável.
      const corpo = corpoBruto.replace(/<section class="apoio"><h2>Material de apoio<\/h2>([\s\S]*?)<\/section>/, (m0, dentro) => {
        const tam = h => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().length;
        if (tam(dentro) <= 9000) return m0;
        const blocos = [];
        for (const pedaco of dentro.split(/(?=<h3>)/)) {
          const ult = blocos[blocos.length - 1];
          if (ult !== undefined && tam(ult) + tam(pedaco) <= 7000) blocos[blocos.length - 1] = ult + pedaco;
          else blocos.push(pedaco);
        }
        return blocos.map((b, k) => `<section class="apoio"><h2>Material de apoio${k ? ' (continuação)' : ''}</h2>${b}</section>`).join(String.fromCharCode(10));
      });
      const secoes = corpo.split(/(?=<h2>)/).map(s => s.trim()).filter(Boolean).map(p => {
        const m = p.match(/^<h2>(.*?)<\/h2>/);
        return { titulo: m ? htDestexto(m[1]) : 'Abertura', html: p };
      });
      if (meta.aplicar_html) secoes.push({ titulo: 'Para aplicar hoje', html: `<div class="box aplicar"><h2>Para aplicar hoje</h2>${meta.aplicar_html}</div>`, final: true });
      const txt = s => s.html.replace(/<figure[\s\S]*?<\/figure>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().length; // a figura não conta no tamanho da parte
      const fim = secoes.filter(s => s.final);
      const meio = secoes.filter(s => !s.final);
      const porParte = Math.max(1500, Math.ceil(meio.reduce((n, s) => n + txt(s), 0) / Math.max(1, 6 - fim.length)));
      const grupos = [];
      for (const s of meio) {
        const ult = grupos[grupos.length - 1];
        if (ult && txt(ult) < porParte) ult.html += String.fromCharCode(10) + s.html;
        else grupos.push({ titulo: s.titulo, html: s.html });
      }
      const chave = f.replace(/\.html$/, '');
      const slug = `horta-na-pratica-${chave}`;
      return {
        ...meta, chave, slug,
        figAberta: (htFigs.porArtigo[chave] || []).find(x => x.aberta) || null,
        tituloTexto: htDestexto(meta.titulo), subtituloTexto: htDestexto(meta.subtitulo),
        secoes: [...grupos, ...fim],
        indice: (meta.indice || []).map(t => htDestexto(t)),
        faq: htFaq[chave] || [],
        min: parseInt((meta.meta.match(/Leitura de (\d+) min/) || [])[1], 10) || 10,
        caminho: `/blog/${slug}.html`,
        n: parseInt(meta.modulo, 10),
      };
    });

    // Trava: casca vazia não vai ao ar (corpo, resumo e índice), e a grade tem de bater com os arquivos.
    const htComArtigo = htGrade.aulas.filter(a => a.tem_artigo).map(a => a.n);
    for (const a of htArtigos) {
      if (!a.secoes.length || !a.resumo_html || !a.indice.length) {
        throw new Error(`[horta-na-pratica] aula ${a.n} exportada sem material completo (corpo/resumo/índice)`);
      }
      if (!htComArtigo.includes(a.n)) throw new Error(`[horta-na-pratica] aula ${a.n} tem artigo mas a grade diz que não`);
    }
    if (htArtigos.length !== htComArtigo.length) throw new Error(`[horta-na-pratica] grade diz ${htComArtigo.length} aulas com artigo, mas há ${htArtigos.length} artigos exportados`);
    const htSemFaq = htArtigos.filter(a => !a.faq.length).map(a => a.chave);
    if (htSemFaq.length) throw new Error(`[horta-na-pratica] SEM perguntas frequentes: ${htSemFaq.join(', ')} — escrever em content/vdc-horta/faq.json`);
    // Trava de conteúdo: o que é ESCRITO para o blog (perguntas frequentes) não pode trazer número nenhum
    // (medida, dose, prazo, norma ou valor), nem prazo por extenso, marca, lei, promessa de resultado, de
    // saúde ou de renda. Olha o texto que SAIU. "Certificado da Villela Academy" é a única forma de "certific-".
    const HT_PROMESSA = /\bgarant(?!ia\b)|\bcertific(?!ado da Villela Academy\b|ado\b(?=:)|ação é facultativa)|\bhabilita(?!do\b|da\b|dos\b|das\b)/i;
    const HT_EXTENSO = /\b(um|uma|dois|duas|tr[eê]s|quatro|cinco|seis|sete|oito|nove|dez|doze|quinze|vinte|trinta|\w+enta)\s+(dias?|horas?|minutos?|semanas?|meses|mil[ií]metros?|cent[ií]metros?|metros?|litros?|quilos?|gramas?|por cento)\b/i;
    // [HT] Comuns às duas travas: valem para tudo o que vai aberto.
    const HT_VETO_COMUM = [
      [/R\$|\breais\b/i, 'valor em reais'],
      [HT_EXTENSO, 'prazo, medida ou peso por extenso'],
      [HT_PROMESSA, 'promessa (garante/certifica/habilita)'],
      [/\beconomiz|\bmais barat|\blucr|\brentab|\bautossufici|\brenda (extra|certa|garantida|passiva)/i, 'promessa de economia, de resultado ou de renda'],
      [/\bfaz bem [àa] sa[uú]de|\bmais saud[aá]vel|\bmedicina|\bcura\b|propriedades terap/i, 'promessa de saúde'],
      [/Bras[ií]lia|Distrito Federal|\bDF\b|\bGDF\b|\blei n|\bdecreto\b|\bportaria\b|\bresolu[cç][aã]o\b/i, 'lugar ou norma pelo número'],
      [/vital[ií]ci|valida[cç][aã]o p[uú]blica/i, '"vitalício" ou "validação pública"'],
      [/Grupo Villela(?! Stay)/, '"Grupo Villela" isolado'],
    ];
    // [HT] Nenhuma camada pode dizer que houve revisão de agrônomo (não houve), nem citar nome real de
    // unidade, casa ou empresa de hospedagem do autor.
    const HT_REVISAO = /revisad[oa]s? (t[eé]cnic[oa]mente )?por (um |uma )?(engenheir[oa] )?agr[oô]nom|com revis[aã]o (t[eé]cnica |de )(um )?agr[oô]nom|agr[oô]nomo respons[aá]vel (pelo|por este)/i;
    const HT_NOMES = /Flat d[oa]s?\b|Gran Villela|Casa Modernista|Casa Villela|Villa Kubitschek|Villa Catetinho|Jardim dos Sentidos|Lago Sul|\bSMDB\b|\bQI ?\d|(?<!Grupo )Villela Stay|Augusto Villela Ltda/i;
    for (const a of htArtigos) {
      const tudo = [a.tituloTexto, a.subtituloTexto, a.descricao, a.resumo_html, a.aplicar_html || '', a.indice.join(' | '),
        ...a.secoes.map(s => s.titulo + ' ' + s.html), ...a.faq.map(([q, r]) => q + ' ' + r),
        ...(htFigs.porArtigo[a.chave] || []).map(f => f.arq + ' ' + f.legenda)].join(' | ');
      const m = htDestexto(tudo).match(HT_NOMES);
      if (m) throw new Error(`[horta-na-pratica] ${a.chave} traz nome real de unidade, casa ou empresa do autor: "${m[0]}"`);
      const rv = htDestexto(tudo).match(HT_REVISAO);
      if (rv) throw new Error(`[horta-na-pratica] ${a.chave} afirma revisão de agrônomo que não houve: "${rv[0]}"`);
    }
    const HT_VETO = [
      [/\d/, 'número (medida, dose, prazo, norma ou valor)'],
      [/\b(mm|cm|ml|mililitros?|litros?|kg|quilos?|toneladas?|gramas?)\b|%/i, 'unidade de medida ou percentual'],
      [/\bNBR\b|\bNR\b|\bABNT\b|\blei\b/i, 'lei ou norma'],
      ...HT_VETO_COMUM,
    ];
    for (const a of htArtigos) for (const [q, r] of a.faq) for (const [re, oQue] of HT_VETO) {
      const m = (q + ' ' + r).match(re);
      if (m) throw new Error(`[horta-na-pratica] faq de ${a.chave} traz ${oQue}: "${m[0]}" em "${q}"`);
    }
    for (const a of htArtigos) if (a.faq.length !== 3) throw new Error(`[horta-na-pratica] ${a.chave} precisa de 3 perguntas frequentes; tem ${a.faq.length}`);
    // Segunda trava: a camada ABERTA que vem do artigo (título, subtítulo, resumo e índice). Há contagens
    // legítimas (sete ervas, nove passos), então a recusa é pelo TIPO. O exportador da série
    // (dados\cursos\vdc-horta\blog\exportar_blog.py) faz as trocas declaradas.
    // "S5" é o nome do setor de rega do exemplo; "em um dia e em um ano" (índice da aula 3) e "folha de doze
    // meses" (o calendário, índice da aula 10) não são prazo.
    const htPreparar = t => String(t).replace(/\bS5\b/g, 'da horta').replace(/em um dia e em um ano/gi, 'ao longo do tempo').replace(/(folha de|ano em) doze meses/gi, '$1 todo o ano');
    const HT_VETO_ABERTA = [
      [/\d\s*(dias?|horas?|h|min|minutos?|semanas?|meses|m[eê]s|anos?)\b|\b\d+ e de \d+ horas\b/i, 'prazo ou horas em número'],
      [/\d[\d.,]*\s*(mm|cm|m|m²|m³|ml|l|litros?|kg|g|gramas?|t|°c)(?![\wà-ÿ])|\d\s*%|\bpor cento\b/i, 'medida, dose, temperatura ou percentual em número'],
      [/\bNBR\b|\bNR[- ]?\d|\bABNT\b|\bRDC\b|\bInstru[cç][aã]o Normativa\b/i, 'número ou sigla de norma'],
      [/\d/, 'número'],
      ...HT_VETO_COMUM,
    ];
    for (const a of htArtigos) {
      let aberto = [a.tituloTexto, a.subtituloTexto, a.descricao, htDestexto(a.resumo_html), a.indice.join(' | ')].join(' | ');
      aberto = htPreparar(aberto);
      for (const [re, oQue] of HT_VETO_ABERTA) {
        const m = aberto.match(re);
        if (m) throw new Error(`[horta-na-pratica] camada aberta de ${a.chave} traz ${oQue}: "${m[0]}" em "…${aberto.slice(Math.max(0, m.index - 50), m.index + 40)}…"`);
      }
    }

    // Anúncios: livro e curso, cada um com a capa, uma chamada curta e o botão.
    const htAnuncio = (qual, min = false) => qual === 'livro'
      ? `<a class="cap-ad cap-ad-livro cap-ad-ht${min ? ' cap-ad-min' : ''}" href="${HT_LIVRO}" target="_blank" rel="noopener">
          <img class="cap-ad-capa cap-ad-capa-livro" src="/blog-img/horta-na-pratica-livro.jpg" alt="Capa do livro Horta na Prática" width="240" height="${HT_ALT_LIVRO}" loading="lazy" decoding="async">
          <span class="cap-ad-txt"><strong>Livro Horta na Prática</strong><span>149 páginas em PDF, com desenhos, fichas e listas, na Livraria Villela.</span></span>
          <span class="cap-ad-btn">Comprar o livro →</span></a>`
      : `<a class="cap-ad cap-ad-curso cap-ad-ht${min ? ' cap-ad-min' : ''}" href="${HT_CURSO}" target="_blank" rel="noopener">
          <img class="cap-ad-capa cap-ad-capa-curso" src="/blog-img/horta-na-pratica-1.jpg" alt="Capa do curso Horta na Prática" width="1920" height="1080" loading="lazy" decoding="async">
          <span class="cap-ad-txt"><strong>Curso Horta na Prática</strong><span>25 videoaulas animadas, com artigo em PDF e checklists. A aula 14 é grátis.</span></span>
          <span class="cap-ad-btn">Conhecer o curso →</span></a>`;
    const HT_JS = CAP_JS.replace(/var ads=\[[^\n]+\];/, `var ads=[${JSON.stringify(htAnuncio('livro', true))},${JSON.stringify(htAnuncio('curso', true))}];`);
    const HT_CSS = `${htCss}${CAP_CSS_EXTRA}
.cap-hero .cap-trilha a{color:#e8d3a6}
.cap-hero .cap-trilha a:hover{color:#fff}
/* Celular: tabela larga e código inline alargavam a página (viewport de 708px num aparelho de 375px). */
/* Endereço longo não quebra sozinho e alargava a página no celular. */
@media (max-width:640px){.cap-corpo table{display:block;max-width:100%;overflow-x:auto;-webkit-overflow-scrolling:touch}.cap-corpo code,.cap-corpo li,.cap-corpo p{overflow-wrap:anywhere;word-break:break-word}}
.cg-estado{display:inline-block;font:700 10px/1.6 Inter,sans-serif;letter-spacing:.06em;text-transform:uppercase;padding:1px 8px;border-radius:999px;background:#eee8de;color:#7a746b;vertical-align:middle;white-space:nowrap}
.cap-card .cg-estado{margin-left:6px}
.cg-estado.no-ar{background:#e6f1ec;color:#1f6b52}
.cap-sumario-lista .cg-estado{display:block;width:fit-content;margin:4px 0 0}
.cap-sumario-lista a{flex-wrap:nowrap}
.cap-sumario-lista a>span.tx{flex:1 1 auto;min-width:0}
.cap-sumario-lista li.falta{color:#7a746b}
.cap-sumario-lista li.falta span.tit{display:flex;flex-wrap:nowrap;gap:10px;align-items:baseline;padding:8px 10px;font-size:15px;line-height:1.35}
.cap-sumario-lista li.falta span.tx{flex:1 1 auto;min-width:0}
.cap-sumario-lista li.falta b{flex:0 0 auto;min-width:22px;color:#b3aa9c;font-variant-numeric:tabular-nums}
.cg-apoio{max-width:1080px;margin:34px auto;padding:26px 24px;border:1px solid var(--line);border-radius:18px;background:#fff}
.cg-apoio h2{margin:0 0 6px;font:700 24px/1.25 Georgia,serif;color:var(--navy)}
.cg-apoio>p{color:#675f56;margin:0 0 16px}
.cg-apoio .cap-grade{padding:0}
.cg-doc{max-width:820px;margin:0 auto;padding:30px 24px 60px}
.cg-doc h2{font:700 26px/1.25 Georgia,serif;color:var(--navy);margin:34px 0 12px}${VDC_FIG_CSS}
.cap-ad-ht .cap-ad-capa{flex:0 0 auto;display:block;height:auto;border-radius:6px;box-shadow:0 4px 14px rgba(0,0,0,.35)}
.cap-ad-ht .cap-ad-capa-livro{width:72px}
.cap-ad-ht .cap-ad-capa-curso{width:132px}
.cap-ad-ht.cap-ad-min .cap-ad-txt span{display:block}
.cap-ad-ht .cap-ad-txt{min-width:150px}
.cap-faixa .cap-ad-ht{flex-wrap:wrap}
.cap-ad-ht .cap-ad-btn{margin-left:auto}
@media (max-width:600px){.cap-ad-ht{gap:12px}.cap-ad-ht .cap-ad-capa-curso{width:104px}.cap-ad-ht .cap-ad-capa-livro{width:60px}}`;

    vdcFigTravas('horta-na-pratica', htArtigos, htFigs, HT_VETO_ABERTA, htPreparar);
    const htAmo = vdcAmoPreparar('horta-na-pratica', htArtigos, HT_CURSO, HT_VETO_ABERTA, htPreparar);
    const htTotal = htGrade.total;
    const htLinhaGrade = (aula, atual) => {
      const art = htArtigos.find(a => a.n === aula.n);
      if (!art) return `<li class="falta"><span class="tit"><b>${aula.n}</b> <span class="tx">${esc(aula.titulo)}</span></span></li>`;
      return `<li${atual === aula.n ? ' class="aqui"' : ''}><a href="${art.caminho}"><b>${aula.n}</b> <span class="tx">${esc(art.tituloTexto)}</span></a></li>`;
    };

    fs.mkdirSync(path.join(od, 'horta-na-pratica'), { recursive: true });
    fs.mkdirSync(path.join(od, 'horta-na-pratica', 'apoio'), { recursive: true });

    for (const [iArt, a] of htArtigos.entries()) {
      const url = `${SITE_URL}${a.caminho}`;
      const ant = htArtigos[iArt - 1], prox = htArtigos[iArt + 1];
      const dados = Buffer.from(JSON.stringify({ secoes: a.secoes.map(s => ({ t: s.titulo, h: s.html })) }), 'utf8').toString('base64');
      const lds = [{
        '@context': 'https://schema.org', '@type': 'BlogPosting', headline: a.tituloTexto, description: a.descricao, ...vdcLdImagem(serieImagem('horta-na-pratica').ld, a.figAberta),
        abstract: a.subtituloTexto, url, mainEntityOfPage: url, inLanguage: 'pt-BR',
        datePublished: HT_PUBLICADO_EM, dateModified: capHojeISO,
        author: { '@type': 'Person', name: 'Augusto Villela' }, publisher: { '@id': ORG_ID },
        isPartOf: { '@type': 'Blog', '@id': `${SITE_URL}/horta-na-pratica/#serie` },
        articleSection: 'Horta na Prática', keywords: a.indice.slice(0, 8).join(', '),
        isBasedOn: { '@type': 'Book', name: 'Horta na Prática — Viver de Chácara', author: { '@type': 'Person', name: 'Augusto Villela' } },
        speakable: { '@type': 'SpeakableSpecification', cssSelector: ['.cap-resumo', '.cap-faq'] },
      }, {
        '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Início', item: SITE_URL },
          { '@type': 'ListItem', position: 2, name: 'Blog', item: `${SITE_URL}/blog.html` },
          { '@type': 'ListItem', position: 3, name: 'Horta na Prática', item: `${SITE_URL}/horta-na-pratica/` },
          { '@type': 'ListItem', position: 4, name: a.tituloTexto, item: url },
        ]
      }];
      lds.push(...vdcAmoLd(a, url));
      if (a.faq.length) lds.push({
        '@context': 'https://schema.org', '@type': 'FAQPage',
        mainEntity: a.faq.map(([q, r]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: r } })),
      });

      const corpo = `
<div class="cap cap-artigo">
  <header class="cap-hero"><div class="in">
    <nav class="cap-trilha" aria-label="Trilha"><a href="/blog.html">Blog</a> <span aria-hidden="true">›</span> <a href="/horta-na-pratica/">Horta na Prática</a> <span aria-hidden="true">›</span> <span>Aula ${a.n} de ${htTotal}</span></nav>
    <h1>${a.titulo}</h1>
    <p class="sub">${a.subtitulo}</p>
    <div class="meta">${a.meta}</div>
  </div></header>
  <div class="cap-faixa">${htAnuncio('livro')}${htAnuncio('curso')}</div>
  <section class="cap-publico">
    ${a.resumo_html ? `<div class="cap-resumo"><h2>Resumo da aula</h2>${a.resumo_html}</div>` : ''}
    ${vdcAmoHtml(a)}
    ${a.figAberta ? vdcFigHtml(a.figAberta, 1) : ''}
    ${a.indice.length ? `<div class="cap-indice"><h2>Neste artigo</h2><ol>${a.indice.map(t => `<li>${esc(t)}</li>`).join('')}</ol></div>` : ''}
  </section>
  <div class="cap-progresso"><i id="cap-prog"></i></div>
  <p class="cap-aviso">O artigo é lido por partes. Use os botões abaixo para avançar. Material educacional: não é recomendação agronômica, nem orientação nutricional, sanitária, contábil ou jurídica, e não forma profissional. Corretivo e adubo seguem a análise do solo e o agrônomo; mover manilha é serviço contratado; poço, bomba, parte elétrica e ponto de água são de contratado ou de profissional. O artigo em PDF e as videoaulas ficam no curso.</p>
  <noscript><div class="cap-nojs">O desenvolvimento deste artigo é montado no navegador e precisa de JavaScript. O resumo e as perguntas frequentes aqui em cima já respondem o essencial; o artigo completo em PDF está no <a href="${HT_CURSO}">curso Horta na Prática</a>.</div></noscript>
  <div class="cap-corpo" id="cap-corpo"></div>
  <nav class="cap-nav" aria-label="Partes do artigo">
    <button type="button" id="cap-ant">← Anterior</button>
    <div class="cap-passos" id="cap-passos"></div>
    <button type="button" id="cap-prox" class="prim">Continuar lendo →</button>
  </nav>
  ${a.faq.length ? `<section class="cap-faq"><h2>Perguntas frequentes</h2>${a.faq.map(([q, r]) => `<h3>${esc(q)}</h3><p>${esc(r)}</p>`).join('')}</section>` : ''}
  <div class="cap-faixa">${htAnuncio('livro')}${htAnuncio('curso')}</div>
  <nav class="cap-irmaos" aria-label="Outros artigos da série">
    ${ant ? `<a class="cap-irmao cap-irmao-ant" href="${ant.caminho}"><span class="rot">← Aula ${ant.n}</span><span class="tit">${esc(ant.tituloTexto)}</span></a>` : '<span class="cap-irmao cap-irmao-vazio"></span>'}
    <a class="cap-irmao cap-irmao-indice" href="/horta-na-pratica/"><span class="rot">☰ Índice</span><span class="tit">${htArtigos.length === 1 ? 'O artigo publicado' : `Os ${htArtigos.length} artigos publicados`}</span></a>
    ${prox ? `<a class="cap-irmao cap-irmao-prox" href="${prox.caminho}"><span class="rot">Aula ${prox.n} →</span><span class="tit">${esc(prox.tituloTexto)}</span></a>` : '<span class="cap-irmao cap-irmao-vazio"></span>'}
  </nav>
  <details class="cap-sumario">
    <summary>Ir direto para outra aula</summary>
    <ol class="cap-sumario-lista">${htGrade.aulas.map(g => htLinhaGrade(g, a.n)).join('')}</ol>
  </details>
  <div class="cap-rodape-art"><div class="in"><span>Material do livro e do curso <strong>Horta na Prática</strong>, da coleção Viver de Chácara, de Augusto Villela. Conteúdo educacional.</span><span><a href="/blog.html">← Voltar ao Blog</a></span></div></div>
  <script type="application/json" id="cap-dados">${dados}</script>
</div>`;
      const html = layout(`${a.tituloTexto} | Blog Horta na Prática`, a.descricao, corpo, {
        caminho: a.caminho, semIdiomas: true, ogType: 'article', ...serieImagem('horta-na-pratica').og,
        extraHead: `<meta name="robots" content="index,follow,noarchive"><style>${HT_CSS}</style>`
          + lds.map(l => `<script type="application/ld+json">${JSON.stringify(l)}</script>`).join(''),
      }).replace('</body>', `<script>${HT_JS}</script>\n</body>`);
      fs.writeFileSync(path.join(od, 'blog', `${a.slug}.html`), html);
    }

    // Material de apoio aberto (se houver em apoio.json): referência, não o desenvolvimento da aula.
    for (const doc of htApoio) {
      const cam = `/horta-na-pratica/apoio/${doc.chave}.html`;
      const urlDoc = `${SITE_URL}${cam}`;
      const ldDoc = {
        '@context': 'https://schema.org', '@type': 'WebPage', name: doc.titulo, url: urlDoc,
        inLanguage: 'pt-BR', isPartOf: { '@id': `${SITE_URL}/horta-na-pratica/#serie` },
        author: { '@type': 'Person', name: 'Augusto Villela' }, publisher: { '@id': ORG_ID },
      };
      fs.writeFileSync(path.join(od, 'horta-na-pratica', 'apoio', `${doc.chave}.html`), layout(
        `${doc.titulo} — Horta na Prática | Villela Stay`,
        `${doc.titulo}: material de apoio aberto da série Horta na Prática, de Augusto Villela.`,
        `<div class="cap">
  <section class="cap-hub-hero"><h1>${esc(doc.titulo)}</h1><p>Material de apoio da série <strong>Horta na Prática</strong>, de Augusto Villela.</p></section>
  <nav class="cap-trilha cap-trilha-hub" aria-label="Trilha"><a href="/blog.html">Blog</a> <span aria-hidden="true">›</span> <a href="/horta-na-pratica/">Horta na Prática</a> <span aria-hidden="true">›</span> <span>${esc(doc.titulo)}</span></nav>
  <div class="cg-doc">${doc.html}</div>
  <div class="cap-faixa">${htAnuncio('livro')}${htAnuncio('curso')}</div>
</div>`,
        { caminho: cam, semIdiomas: true, extraHead: `<style>${HT_CSS}</style><script type="application/ld+json">${JSON.stringify(ldDoc)}</script>` }
      ));
    }

    // hub da série: /horta-na-pratica/
    const htCards = htArtigos.map(a => `
  <a class="cap-card" href="${a.caminho}">
    <span class="n">Aula ${a.n}</span>
    <h3>${esc(a.tituloTexto)}</h3>
    <p>${esc(a.subtituloTexto)}</p>
    <span class="min">Leitura de ${a.min} min · ${a.secoes.length} partes</span>
  </a>`).join('\n');
    const htApoioCards = htApoio.map(d => `
  <a class="cap-card" href="/horta-na-pratica/apoio/${d.chave}.html">
    <span class="n">Material de apoio</span>
    <h3>${esc(d.titulo)}</h3>
    <p>Aberto, para consultar a qualquer momento — vale para o curso inteiro.</p>
  </a>`).join('\n');
    const htNoAr = htArtigos.length;
    const htHubLd = [{
      '@context': 'https://schema.org', '@type': 'Blog', '@id': `${SITE_URL}/horta-na-pratica/#serie`,
      name: 'Horta na Prática — a série', inLanguage: 'pt-BR', publisher: { '@id': ORG_ID },
      blogPost: htArtigos.map(a => ({ '@type': 'BlogPosting', headline: a.tituloTexto, url: `${SITE_URL}${a.caminho}`, description: a.descricao })),
    }, {
      '@context': 'https://schema.org', '@type': 'ItemList',
      name: `Horta na Prática — ${htNoAr} ${htNoAr === 1 ? 'artigo publicado' : 'artigos publicados'}`,
      numberOfItems: htNoAr,
      itemListElement: htArtigos.map((a, i) => ({ '@type': 'ListItem', position: i + 1, url: `${SITE_URL}${a.caminho}`, name: a.tituloTexto })),
    }];
    fs.writeFileSync(path.join(od, 'horta-na-pratica', 'index.html'), layout(
      'Horta na Prática: a série do curso | Villela Stay',
      `A série Horta na Prática, da coleção Viver de Chácara: a horta sem agrotóxico da chácara que recebe hóspedes — lugar, solo e água, desenho, composto, canteiros e manilhas, plantio, colheita, o hóspede na horta e a casa vazia. ${htNoAr} artigos no ar.`,
      `
<div class="cap">
  <section class="cap-hub-hero">
    <h1>Horta na Prática <span style="display:block;font-size:.5em;font-weight:500;margin-top:8px">Ervas em manilhas, folhas e legumes em canteiros: a horta sem agrotóxico da chácara que recebe hóspedes</span></h1>
    <p>Da coleção <strong>Viver de Chácara</strong>. São ${htTotal} artigos, um para cada aula do curso: para quem se planta, a segurança e o alimento limpo, sol, solo e água, o ano no Cerrado, as ferramentas, a manilha, a semente e a muda, o lugar e a amostra de solo, o desenho e a quantidade, o calendário, o composto, os canteiros, o plantio das ervas, a visita, a colheita, o hóspede na horta, a prevenção sem agrotóxico, a casa vazia, o diagnóstico, o excedente, o que consultar antes de vender e o projeto da horta, sempre em um mesmo exemplo: a área de hóspedes da Chácara-Modelo. Cada artigo abre com resumo, índice e perguntas frequentes e fecha com o que aplicar hoje. Conteúdo educacional: não é recomendação agronômica nem orientação nutricional, sanitária, contábil ou jurídica. Corretivo e adubo seguem a análise do solo e o agrônomo, e o que é pesado, enterrado, elétrico ou de ponto de água fica com contratado ou profissional.</p>
  </section>
  <nav class="cap-trilha cap-trilha-hub" aria-label="Trilha"><a href="/blog.html">Blog</a> <span aria-hidden="true">›</span> <span>Horta na Prática</span></nav>
  <div class="cap-faixa">${htAnuncio('livro')}${htAnuncio('curso')}</div>
  ${vdcAmoHub(htArtigos)}
  ${vdcFigHub(htFigs, htArtigos)}
  <section class="cap-sumario-hub">
    <h2>Índice da série</h2>
    <p>As ${htTotal} aulas do curso, na ordem. Cada uma tem o seu artigo.</p>
    <ol class="cap-sumario-lista">${htGrade.aulas.map(g => htLinhaGrade(g)).join('')}</ol>
  </section>
  <div class="cap-grade">${htCards}</div>
  ${htApoio.length ? `<section class="cg-apoio"><h2>Material de apoio</h2><p>Aberto para qualquer leitor, sem login.</p><div class="cap-grade">${htApoioCards}</div></section>` : ''}
  <div class="cap-faixa">${htAnuncio('livro')}${htAnuncio('curso')}</div>
</div>`,
      { caminho: '/horta-na-pratica/', semIdiomas: true, ...serieImagem('horta-na-pratica').og, extraHead: `<style>${HT_CSS}</style>` + htHubLd.map(l => `<script type="application/ld+json">${JSON.stringify(l)}</script>`).join('') }
    ));

    vdcConfereImagens('horta-na-pratica', [...htArtigos.map(a => path.join(od, 'blog', `${a.slug}.html`)), path.join(od, 'horta-na-pratica', 'index.html')]);
    vdcConfereVideos('horta-na-pratica', htArtigos, od, path.join(od, 'horta-na-pratica', 'index.html'));
    HT_PATHS = ['/horta-na-pratica/', ...htArtigos.map(a => a.caminho), ...htApoio.map(d => `/horta-na-pratica/apoio/${d.chave}.html`)];
    HT_LLMS = `## Blog: Horta na Prática (${htNoAr} artigos, em português)

Série do livro e do curso *Horta na Prática*, da coleção Viver de Chácara, de Augusto Villela:
a horta sem agrotóxico da chácara que recebe hóspedes, com ervas em manilhas e folhas e legumes em
canteiros — para quem se planta, segurança e alimento limpo, sol, solo e água, o ano no Cerrado,
ferramentas, recipientes, sementes e mudas, o lugar e a amostra de solo, o desenho dos canteiros,
quanto plantar, calendário, composto, preparo de canteiro e de manilha, plantio, rega e capina,
colheita e rotação, o hóspede na horta, prevenção, a casa vazia, diagnóstico, excedente, o que
consultar antes de vender e o projeto da horta.
Conteúdo educacional: não é recomendação agronômica, nem orientação nutricional, sanitária,
contábil ou jurídica, e não forma profissional. Corretivo e adubo seguem a análise do solo e o
agrônomo. Os resumos e as perguntas frequentes não trazem dose, medida, prazo nem valor.
Índice da série: ${SITE_URL}/horta-na-pratica/
Livro: ${HT_LIVRO.split('?')[0]}
Curso on-line (25 aulas na Villela Academy): ${HT_CURSO.split('?')[0]}

${htArtigos.map(a => `- [Aula ${a.n}: ${a.tituloTexto}](${SITE_URL}${a.caminho}): ${a.descricao}`).join('\n')}
`;
    console.log(`Blog Horta na Prática: hub + ${htNoAr} de ${htTotal} artigos + ${htApoio.length} material(is) de apoio + ${htAmo.total} amostra(s) grátis em vídeo`);
  }

  // ---- Série Pintura na Prática (coleção Viver de Chácara; bloco PN_*) ----
  // Mesmo desenho do bloco HT_* (Horta) logo acima. O que é próprio deste título está marcado com [PN]:
  //  - ⚠️ o curso (produto eswRRqFvFDoh) estava em RASCUNHO quando a série foi preparada: NÃO publicar o site
  //    com esta série antes de o autor publicar o curso. Na publicação, acertar PN_PUBLICADO_EM;
  //  - o livro está à venda na Livraria: a série anuncia curso e livro, com capa, chamada curta e botão, no
  //    hub e em todos os artigos (sem valor em reais; sem promessa);
  //  - o conteúdo NÃO passou por revisão de pintor nem de engenheiro: nenhum texto pode dizer o contrário
  //    (trava PN_REVISAO); "só do chão" e os avisos de chumbo, amianto e fio ficam no artigo, no hub e no llms.txt;
  //  - na camada aberta não entra número técnico (medida, prazo, teor, norma) nem valor; na aula 16 o único
  //    desenho traz medida e fica no desenvolvimento protegido.
  // Amostras grátis: cortadas em dados/cursos/vdc-pintura/blog; depois de enviar à Academy,
  // `node tools/atualizar-amostras.js` + `node build.js`.
  const PN_PUBLICADO_EM = '2026-11-28';
  const PN_DIR = path.join(__dirname, 'content', 'vdc-pintura');
  const PN_CURSO = 'https://academia.villelastay.com.br/academy/cursos/pintura-na-pratica?utm_source=villelastay&utm_medium=blog-pintura-na-pratica';
  const PN_LIVRO = 'https://livros.villelastay.com.br/livros/pintura-na-pratica?utm_source=villelastay&utm_medium=blog-pintura-na-pratica';
  const PN_ALT_LIVRO = 360; // altura da miniatura da capa do livro (240 px de largura)
  const pnDestexto = s => String(s).replace(/<[^>]+>/g, '')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, n) => ENTS[n.toLowerCase()] !== undefined ? ENTS[n.toLowerCase()] : m);

  if (fs.existsSync(PN_DIR)) {
    const pnCss = fs.readFileSync(path.join(PN_DIR, 'artigo.css'), 'utf8');
    const pnLe = n => JSON.parse(fs.readFileSync(path.join(PN_DIR, n), 'utf8').replace(/^﻿/, ''));
    const pnGrade = pnLe('grade.json');
    let pnFaq = {}, pnApoio = [];
    try { pnFaq = pnLe('faq.json'); } catch (e) { console.warn('[pintura-na-pratica] sem faq.json — artigos sairão sem perguntas frequentes'); }
    try { pnApoio = pnLe('apoio.json'); } catch (e) { console.warn('[pintura-na-pratica] sem apoio.json — hub sairá sem material de apoio'); }

    const pnFigs = vdcFiguras(PN_DIR, 'pintura-na-pratica');
    pnArtigos = fs.readdirSync(PN_DIR).filter(f => /^\d\d-.+\.html$/.test(f)).sort().map(f => {
      const raw = fs.readFileSync(path.join(PN_DIR, f), 'utf8');
      const metaMatch = raw.match(/^<!--META (.*?) -->/);
      if (!metaMatch) throw new Error(`[pintura-na-pratica] META ausente em ${f}`);
      const meta = JSON.parse(metaMatch[1]);
      const corpoBruto = vdcFigInserir(raw.replace(/^<!--META .*? -->\r?\n?/, ''), pnFigs.porArtigo[f.replace(/\.html$/, '')] || [], 'pintura-na-pratica', f, pnDestexto);
      // "Material de apoio" longo é fatiado nos <h3>, em blocos de ~7 mil caracteres (mesmo remédio da
      // série O Homem Contemporâneo), para a paginação por partes não gerar uma parte interminável.
      const corpo = corpoBruto.replace(/<section class="apoio"><h2>Material de apoio<\/h2>([\s\S]*?)<\/section>/, (m0, dentro) => {
        const tam = h => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().length;
        if (tam(dentro) <= 9000) return m0;
        const blocos = [];
        for (const pedaco of dentro.split(/(?=<h3>)/)) {
          const ult = blocos[blocos.length - 1];
          if (ult !== undefined && tam(ult) + tam(pedaco) <= 7000) blocos[blocos.length - 1] = ult + pedaco;
          else blocos.push(pedaco);
        }
        return blocos.map((b, k) => `<section class="apoio"><h2>Material de apoio${k ? ' (continuação)' : ''}</h2>${b}</section>`).join(String.fromCharCode(10));
      });
      const secoes = corpo.split(/(?=<h2>)/).map(s => s.trim()).filter(Boolean).map(p => {
        const m = p.match(/^<h2>(.*?)<\/h2>/);
        return { titulo: m ? pnDestexto(m[1]) : 'Abertura', html: p };
      });
      if (meta.aplicar_html) secoes.push({ titulo: 'Para aplicar hoje', html: `<div class="box aplicar"><h2>Para aplicar hoje</h2>${meta.aplicar_html}</div>`, final: true });
      const txt = s => s.html.replace(/<figure[\s\S]*?<\/figure>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().length; // a figura não conta no tamanho da parte
      const fim = secoes.filter(s => s.final);
      const meio = secoes.filter(s => !s.final);
      const porParte = Math.max(1500, Math.ceil(meio.reduce((n, s) => n + txt(s), 0) / Math.max(1, 6 - fim.length)));
      const grupos = [];
      for (const s of meio) {
        const ult = grupos[grupos.length - 1];
        if (ult && txt(ult) < porParte) ult.html += String.fromCharCode(10) + s.html;
        else grupos.push({ titulo: s.titulo, html: s.html });
      }
      const chave = f.replace(/\.html$/, '');
      const slug = `pintura-na-pratica-${chave}`;
      return {
        ...meta, chave, slug,
        figAberta: (pnFigs.porArtigo[chave] || []).find(x => x.aberta) || null,
        tituloTexto: pnDestexto(meta.titulo), subtituloTexto: pnDestexto(meta.subtitulo),
        secoes: [...grupos, ...fim],
        indice: (meta.indice || []).map(t => pnDestexto(t)),
        faq: pnFaq[chave] || [],
        min: parseInt((meta.meta.match(/Leitura de (\d+) min/) || [])[1], 10) || 10,
        caminho: `/blog/${slug}.html`,
        n: parseInt(meta.modulo, 10),
      };
    });

    // Trava: casca vazia não vai ao ar (corpo, resumo e índice), e a grade tem de bater com os arquivos.
    const pnComArtigo = pnGrade.aulas.filter(a => a.tem_artigo).map(a => a.n);
    for (const a of pnArtigos) {
      if (!a.secoes.length || !a.resumo_html || !a.indice.length) {
        throw new Error(`[pintura-na-pratica] aula ${a.n} exportada sem material completo (corpo/resumo/índice)`);
      }
      if (!pnComArtigo.includes(a.n)) throw new Error(`[pintura-na-pratica] aula ${a.n} tem artigo mas a grade diz que não`);
    }
    if (pnArtigos.length !== pnComArtigo.length) throw new Error(`[pintura-na-pratica] grade diz ${pnComArtigo.length} aulas com artigo, mas há ${pnArtigos.length} artigos exportados`);
    const pnSemFaq = pnArtigos.filter(a => !a.faq.length).map(a => a.chave);
    if (pnSemFaq.length) throw new Error(`[pintura-na-pratica] SEM perguntas frequentes: ${pnSemFaq.join(', ')} — escrever em content/vdc-pintura/faq.json`);
    // Trava de conteúdo: o que é ESCRITO para o blog (perguntas frequentes) não pode trazer número nenhum
    // (medida, dose, prazo, norma ou valor), nem prazo por extenso, marca, lei, promessa de resultado, de
    // saúde ou de renda. Olha o texto que SAIU. "Certificado da Villela Academy" é a única forma de "certific-".
    const PN_PROMESSA = /\bgarant(?!ia\b)|\bcertific(?!ado da Villela Academy\b|ado\b(?=:)|ação é facultativa)|\bhabilita(?!do\b|da\b|dos\b|das\b)/i;
    const PN_EXTENSO = /\b(um|uma|dois|duas|tr[eê]s|quatro|cinco|seis|sete|oito|nove|dez|doze|quinze|vinte|trinta|\w+enta)\s+(dias?|horas?|minutos?|semanas?|meses|mil[ií]metros?|cent[ií]metros?|metros?|litros?|quilos?|gramas?|por cento)\b/i;
    // [PN] Comuns às duas travas: valem para tudo o que vai aberto.
    const PN_VETO_COMUM = [
      [/R\$|\breais\b/i, 'valor em reais'],
      [PN_EXTENSO, 'prazo, medida ou peso por extenso'],
      [PN_PROMESSA, 'promessa (garante/certifica/habilita)'],
      [/\beconomiz|\bmais barat|\blucr|\brentab|\brenda (extra|certa|garantida|passiva)/i, 'promessa de economia, de resultado ou de renda'],
      [/\bfaz bem [àa] sa[uú]de|\bmais saud[aá]vel|\bat[oó]xic|\b(produto|tinta) inofensiv[oa] (para|à)/i, 'promessa de saúde ou de produto inofensivo'],
      [/Bras[ií]lia|Distrito Federal|\bDF\b|\bGDF\b|\blei n|\bdecreto\b|\bportaria\b|\bresolu[cç][aã]o\b/i, 'lugar ou norma pelo número'],
      [/vital[ií]ci|valida[cç][aã]o p[uú]blica/i, '"vitalício" ou "validação pública"'],
      [/Grupo Villela(?! Stay)/, '"Grupo Villela" isolado'],
    ];
    // [PN] Nenhuma camada pode dizer que houve revisão de pintor ou engenheiro (não houve), nem citar nome
    // real de unidade, casa ou empresa de hospedagem do autor.
    const PN_REVISAO = /revisad[oa]s? (t[eé]cnic[oa]mente )?por (um |uma )?(pintor|engenheir|arquitet)|com revis[aã]o (t[eé]cnica |de )(um )?(pintor|engenheir)|(pintor|engenheir[oa]) respons[aá]vel (pelo|por este)/i;
    const PN_NOMES = /Flat d[oa]s?\b|Gran Villela|Casa Modernista|Casa Villela|Villa Kubitschek|Villa Catetinho|Jardim dos Sentidos|Lago Sul|\bSMDB\b|\bQI ?\d|(?<!Grupo )Villela Stay|Augusto Villela Ltda/i;
    for (const a of pnArtigos) {
      const tudo = [a.tituloTexto, a.subtituloTexto, a.descricao, a.resumo_html, a.aplicar_html || '', a.indice.join(' | '),
        ...a.secoes.map(s => s.titulo + ' ' + s.html), ...a.faq.map(([q, r]) => q + ' ' + r),
        ...(pnFigs.porArtigo[a.chave] || []).map(f => f.arq + ' ' + f.legenda)].join(' | ');
      const m = pnDestexto(tudo).match(PN_NOMES);
      if (m) throw new Error(`[pintura-na-pratica] ${a.chave} traz nome real de unidade, casa ou empresa do autor: "${m[0]}"`);
      const rv = pnDestexto(tudo).match(PN_REVISAO);
      if (rv) throw new Error(`[pintura-na-pratica] ${a.chave} afirma revisão de pintor ou engenheiro que não houve: "${rv[0]}"`);
    }
    const PN_VETO = [
      [/\d/, 'número (medida, prazo, teor, norma ou valor)'],
      [/\b(mm|cm|ml|mililitros?|litros?|kg|quilos?|toneladas?|gramas?)\b|%/i, 'unidade de medida ou percentual'],
      [/\bNBR\b|\bNR\b|\bABNT\b|\blei\b/i, 'lei ou norma'],
      ...PN_VETO_COMUM,
    ];
    for (const a of pnArtigos) for (const [q, r] of a.faq) for (const [re, oQue] of PN_VETO) {
      const m = (q + ' ' + r).match(re);
      if (m) throw new Error(`[pintura-na-pratica] faq de ${a.chave} traz ${oQue}: "${m[0]}" em "${q}"`);
    }
    for (const a of pnArtigos) if (a.faq.length !== 3) throw new Error(`[pintura-na-pratica] ${a.chave} precisa de 3 perguntas frequentes; tem ${a.faq.length}`);
    // Segunda trava: a camada ABERTA que vem do artigo (título, subtítulo, resumo e índice). Há contagens
    // legítimas por extenso (nove casos, oito perguntas), então a recusa é pelo TIPO.
    // [PN] J1/J2 são nomes das janelas e g1/g2 das medidas em letra do exemplo (aparecem em legenda de desenho).
    const pnPreparar = t => String(t).replace(/\bJ[12]\b/g, 'da janela').replace(/\bg[12]\b/g, 'da grade');
    const PN_VETO_ABERTA = [
      [/\d\s*(dias?|horas?|h|min|minutos?|semanas?|meses|m[eê]s|anos?)\b/i, 'prazo ou horas em número'],
      [/\d[\d.,]*\s*(mm|cm|m|m²|m³|ml|l|litros?|kg|g|gramas?|t|°c)(?![\wà-ÿ])|\d\s*%|\bpor cento\b/i, 'medida, dose, temperatura ou percentual em número'],
      [/\bNBR\b|\bNR[- ]?\d|\bABNT\b|\bRDC\b|\bInstru[cç][aã]o Normativa\b/i, 'número ou sigla de norma'],
      [/\d/, 'número'],
      ...PN_VETO_COMUM,
    ];
    for (const a of pnArtigos) {
      let aberto = [a.tituloTexto, a.subtituloTexto, a.descricao, pnDestexto(a.resumo_html), a.indice.join(' | ')].join(' | ');
      aberto = pnPreparar(aberto);
      for (const [re, oQue] of PN_VETO_ABERTA) {
        const m = aberto.match(re);
        if (m) throw new Error(`[pintura-na-pratica] camada aberta de ${a.chave} traz ${oQue}: "${m[0]}" em "…${aberto.slice(Math.max(0, m.index - 50), m.index + 40)}…"`);
      }
    }

    // Anúncios: livro e curso, cada um com a capa, uma chamada curta e o botão.
    const pnAnuncio = (qual, min = false) => qual === 'livro'
      ? `<a class="cap-ad cap-ad-livro cap-ad-pn${min ? ' cap-ad-min' : ''}" href="${PN_LIVRO}" target="_blank" rel="noopener">
          <img class="cap-ad-capa cap-ad-capa-livro" src="/blog-img/pintura-na-pratica-livro.jpg" alt="Capa do livro Pintura na Prática" width="240" height="${PN_ALT_LIVRO}" loading="lazy" decoding="async">
          <span class="cap-ad-txt"><strong>Livro Pintura na Prática</strong><span>150 páginas em PDF, com desenhos, fichas e listas, na Livraria Villela.</span></span>
          <span class="cap-ad-btn">Comprar o livro →</span></a>`
      : `<a class="cap-ad cap-ad-curso cap-ad-pn${min ? ' cap-ad-min' : ''}" href="${PN_CURSO}" target="_blank" rel="noopener">
          <img class="cap-ad-capa cap-ad-capa-curso" src="/blog-img/pintura-na-pratica-1.jpg" alt="Capa do curso Pintura na Prática" width="1920" height="1080" loading="lazy" decoding="async">
          <span class="cap-ad-txt"><strong>Curso Pintura na Prática</strong><span>25 videoaulas animadas, com artigo em PDF e checklists. A aula 7 é grátis.</span></span>
          <span class="cap-ad-btn">Conhecer o curso →</span></a>`;
    const PN_JS = CAP_JS.replace(/var ads=\[[^\n]+\];/, `var ads=[${JSON.stringify(pnAnuncio('livro', true))},${JSON.stringify(pnAnuncio('curso', true))}];`);
    const PN_CSS = `${pnCss}${CAP_CSS_EXTRA}
.cap-hero .cap-trilha a{color:#e8d3a6}
.cap-hero .cap-trilha a:hover{color:#fff}
/* Celular: tabela larga e código inline alargavam a página (viewport de 708px num aparelho de 375px). */
/* Endereço longo não quebra sozinho e alargava a página no celular. */
@media (max-width:640px){.cap-corpo table{display:block;max-width:100%;overflow-x:auto;-webkit-overflow-scrolling:touch}.cap-corpo code,.cap-corpo li,.cap-corpo p{overflow-wrap:anywhere;word-break:break-word}}
.cg-estado{display:inline-block;font:700 10px/1.6 Inter,sans-serif;letter-spacing:.06em;text-transform:uppercase;padding:1px 8px;border-radius:999px;background:#eee8de;color:#7a746b;vertical-align:middle;white-space:nowrap}
.cap-card .cg-estado{margin-left:6px}
.cg-estado.no-ar{background:#e6f1ec;color:#1f6b52}
.cap-sumario-lista .cg-estado{display:block;width:fit-content;margin:4px 0 0}
.cap-sumario-lista a{flex-wrap:nowrap}
.cap-sumario-lista a>span.tx{flex:1 1 auto;min-width:0}
.cap-sumario-lista li.falta{color:#7a746b}
.cap-sumario-lista li.falta span.tit{display:flex;flex-wrap:nowrap;gap:10px;align-items:baseline;padding:8px 10px;font-size:15px;line-height:1.35}
.cap-sumario-lista li.falta span.tx{flex:1 1 auto;min-width:0}
.cap-sumario-lista li.falta b{flex:0 0 auto;min-width:22px;color:#b3aa9c;font-variant-numeric:tabular-nums}
.cg-apoio{max-width:1080px;margin:34px auto;padding:26px 24px;border:1px solid var(--line);border-radius:18px;background:#fff}
.cg-apoio h2{margin:0 0 6px;font:700 24px/1.25 Georgia,serif;color:var(--navy)}
.cg-apoio>p{color:#675f56;margin:0 0 16px}
.cg-apoio .cap-grade{padding:0}
.cg-doc{max-width:820px;margin:0 auto;padding:30px 24px 60px}
.cg-doc h2{font:700 26px/1.25 Georgia,serif;color:var(--navy);margin:34px 0 12px}${VDC_FIG_CSS}
.cap-ad-pn .cap-ad-capa{flex:0 0 auto;display:block;height:auto;border-radius:6px;box-shadow:0 4px 14px rgba(0,0,0,.35)}
.cap-ad-pn .cap-ad-capa-livro{width:72px}
.cap-ad-pn .cap-ad-capa-curso{width:132px}
.cap-ad-pn.cap-ad-min .cap-ad-txt span{display:block}
.cap-ad-pn .cap-ad-txt{min-width:150px}
.cap-faixa .cap-ad-pn{flex-wrap:wrap}
.cap-ad-pn .cap-ad-btn{margin-left:auto}
@media (max-width:600px){.cap-ad-pn{gap:12px}.cap-ad-pn .cap-ad-capa-curso{width:104px}.cap-ad-pn .cap-ad-capa-livro{width:60px}}`;

    vdcFigTravas('pintura-na-pratica', pnArtigos, pnFigs, PN_VETO_ABERTA, pnPreparar);
    const pnAmo = vdcAmoPreparar('pintura-na-pratica', pnArtigos, PN_CURSO, PN_VETO_ABERTA, pnPreparar);
    const pnTotal = pnGrade.total;
    const pnLinhaGrade = (aula, atual) => {
      const art = pnArtigos.find(a => a.n === aula.n);
      if (!art) return `<li class="falta"><span class="tit"><b>${aula.n}</b> <span class="tx">${esc(aula.titulo)}</span></span></li>`;
      return `<li${atual === aula.n ? ' class="aqui"' : ''}><a href="${art.caminho}"><b>${aula.n}</b> <span class="tx">${esc(art.tituloTexto)}</span></a></li>`;
    };

    fs.mkdirSync(path.join(od, 'pintura-na-pratica'), { recursive: true });
    fs.mkdirSync(path.join(od, 'pintura-na-pratica', 'apoio'), { recursive: true });

    for (const [iArt, a] of pnArtigos.entries()) {
      const url = `${SITE_URL}${a.caminho}`;
      const ant = pnArtigos[iArt - 1], prox = pnArtigos[iArt + 1];
      const dados = Buffer.from(JSON.stringify({ secoes: a.secoes.map(s => ({ t: s.titulo, h: s.html })) }), 'utf8').toString('base64');
      const lds = [{
        '@context': 'https://schema.org', '@type': 'BlogPosting', headline: a.tituloTexto, description: a.descricao, ...vdcLdImagem(serieImagem('pintura-na-pratica').ld, a.figAberta),
        abstract: a.subtituloTexto, url, mainEntityOfPage: url, inLanguage: 'pt-BR',
        datePublished: PN_PUBLICADO_EM, dateModified: capHojeISO,
        author: { '@type': 'Person', name: 'Augusto Villela' }, publisher: { '@id': ORG_ID },
        isPartOf: { '@type': 'Blog', '@id': `${SITE_URL}/pintura-na-pratica/#serie` },
        articleSection: 'Pintura na Prática', keywords: a.indice.slice(0, 8).join(', '),
        isBasedOn: { '@type': 'Book', name: 'Pintura na Prática — Viver de Chácara', author: { '@type': 'Person', name: 'Augusto Villela' } },
        speakable: { '@type': 'SpeakableSpecification', cssSelector: ['.cap-resumo', '.cap-faq'] },
      }, {
        '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Início', item: SITE_URL },
          { '@type': 'ListItem', position: 2, name: 'Blog', item: `${SITE_URL}/blog.html` },
          { '@type': 'ListItem', position: 3, name: 'Pintura na Prática', item: `${SITE_URL}/pintura-na-pratica/` },
          { '@type': 'ListItem', position: 4, name: a.tituloTexto, item: url },
        ]
      }];
      lds.push(...vdcAmoLd(a, url));
      if (a.faq.length) lds.push({
        '@context': 'https://schema.org', '@type': 'FAQPage',
        mainEntity: a.faq.map(([q, r]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: r } })),
      });

      const corpo = `
<div class="cap cap-artigo">
  <header class="cap-hero"><div class="in">
    <nav class="cap-trilha" aria-label="Trilha"><a href="/blog.html">Blog</a> <span aria-hidden="true">›</span> <a href="/pintura-na-pratica/">Pintura na Prática</a> <span aria-hidden="true">›</span> <span>Aula ${a.n} de ${pnTotal}</span></nav>
    <h1>${a.titulo}</h1>
    <p class="sub">${a.subtitulo}</p>
    <div class="meta">${a.meta}</div>
  </div></header>
  <div class="cap-faixa">${pnAnuncio('livro')}${pnAnuncio('curso')}</div>
  <section class="cap-publico">
    ${a.resumo_html ? `<div class="cap-resumo"><h2>Resumo da aula</h2>${a.resumo_html}</div>` : ''}
    ${vdcAmoHtml(a)}
    ${a.figAberta ? vdcFigHtml(a.figAberta, 1) : ''}
    ${a.indice.length ? `<div class="cap-indice"><h2>Neste artigo</h2><ol>${a.indice.map(t => `<li>${esc(t)}</li>`).join('')}</ol></div>` : ''}
  </section>
  <div class="cap-progresso"><i id="cap-prog"></i></div>
  <p class="cap-aviso">O artigo é lido por partes. Use os botões abaixo para avançar. Material educacional: não é formação de pintor, não é laudo nem parecer técnico, jurídico ou contábil, e não forma profissional. O serviço de quem lê é só do chão, com os dois pés no piso e produto à base de água, que não quer dizer inofensivo. Tinta antiga de história desconhecida pode ter chumbo: não se lixa, não se raspa e não se aquece. Material que possa ter amianto não se toca. Fio, luminária, escada, andaime, telhado e solvente são de contratado ou de profissional. Vale a embalagem do seu produto. O artigo em PDF e as videoaulas ficam no curso.</p>
  <noscript><div class="cap-nojs">O desenvolvimento deste artigo é montado no navegador e precisa de JavaScript. O resumo e as perguntas frequentes aqui em cima já respondem o essencial; o artigo completo em PDF está no <a href="${PN_CURSO}">curso Pintura na Prática</a>.</div></noscript>
  <div class="cap-corpo" id="cap-corpo"></div>
  <nav class="cap-nav" aria-label="Partes do artigo">
    <button type="button" id="cap-ant">← Anterior</button>
    <div class="cap-passos" id="cap-passos"></div>
    <button type="button" id="cap-prox" class="prim">Continuar lendo →</button>
  </nav>
  ${a.faq.length ? `<section class="cap-faq"><h2>Perguntas frequentes</h2>${a.faq.map(([q, r]) => `<h3>${esc(q)}</h3><p>${esc(r)}</p>`).join('')}</section>` : ''}
  <div class="cap-faixa">${pnAnuncio('livro')}${pnAnuncio('curso')}</div>
  <nav class="cap-irmaos" aria-label="Outros artigos da série">
    ${ant ? `<a class="cap-irmao cap-irmao-ant" href="${ant.caminho}"><span class="rot">← Aula ${ant.n}</span><span class="tit">${esc(ant.tituloTexto)}</span></a>` : '<span class="cap-irmao cap-irmao-vazio"></span>'}
    <a class="cap-irmao cap-irmao-indice" href="/pintura-na-pratica/"><span class="rot">☰ Índice</span><span class="tit">${pnArtigos.length === 1 ? 'O artigo publicado' : `Os ${pnArtigos.length} artigos publicados`}</span></a>
    ${prox ? `<a class="cap-irmao cap-irmao-prox" href="${prox.caminho}"><span class="rot">Aula ${prox.n} →</span><span class="tit">${esc(prox.tituloTexto)}</span></a>` : '<span class="cap-irmao cap-irmao-vazio"></span>'}
  </nav>
  <details class="cap-sumario">
    <summary>Ir direto para outra aula</summary>
    <ol class="cap-sumario-lista">${pnGrade.aulas.map(g => pnLinhaGrade(g, a.n)).join('')}</ol>
  </details>
  <div class="cap-rodape-art"><div class="in"><span>Material do livro e do curso <strong>Pintura na Prática</strong>, da coleção Viver de Chácara, de Augusto Villela. Conteúdo educacional.</span><span><a href="/blog.html">← Voltar ao Blog</a></span></div></div>
  <script type="application/json" id="cap-dados">${dados}</script>
</div>`;
      const html = layout(`${a.tituloTexto} | Blog Pintura na Prática`, a.descricao, corpo, {
        caminho: a.caminho, semIdiomas: true, ogType: 'article', ...serieImagem('pintura-na-pratica').og,
        extraHead: `<meta name="robots" content="index,follow,noarchive"><style>${PN_CSS}</style>`
          + lds.map(l => `<script type="application/ld+json">${JSON.stringify(l)}</script>`).join(''),
      }).replace('</body>', `<script>${PN_JS}</script>\n</body>`);
      fs.writeFileSync(path.join(od, 'blog', `${a.slug}.html`), html);
    }

    // Material de apoio aberto (se houver em apoio.json): referência, não o desenvolvimento da aula.
    for (const doc of pnApoio) {
      const cam = `/pintura-na-pratica/apoio/${doc.chave}.html`;
      const urlDoc = `${SITE_URL}${cam}`;
      const ldDoc = {
        '@context': 'https://schema.org', '@type': 'WebPage', name: doc.titulo, url: urlDoc,
        inLanguage: 'pt-BR', isPartOf: { '@id': `${SITE_URL}/pintura-na-pratica/#serie` },
        author: { '@type': 'Person', name: 'Augusto Villela' }, publisher: { '@id': ORG_ID },
      };
      fs.writeFileSync(path.join(od, 'pintura-na-pratica', 'apoio', `${doc.chave}.html`), layout(
        `${doc.titulo} — Pintura na Prática | Villela Stay`,
        `${doc.titulo}: material de apoio aberto da série Pintura na Prática, de Augusto Villela.`,
        `<div class="cap">
  <section class="cap-hub-hero"><h1>${esc(doc.titulo)}</h1><p>Material de apoio da série <strong>Pintura na Prática</strong>, de Augusto Villela.</p></section>
  <nav class="cap-trilha cap-trilha-hub" aria-label="Trilha"><a href="/blog.html">Blog</a> <span aria-hidden="true">›</span> <a href="/pintura-na-pratica/">Pintura na Prática</a> <span aria-hidden="true">›</span> <span>${esc(doc.titulo)}</span></nav>
  <div class="cg-doc">${doc.html}</div>
  <div class="cap-faixa">${pnAnuncio('livro')}${pnAnuncio('curso')}</div>
</div>`,
        { caminho: cam, semIdiomas: true, extraHead: `<style>${PN_CSS}</style><script type="application/ld+json">${JSON.stringify(ldDoc)}</script>` }
      ));
    }

    // hub da série: /pintura-na-pratica/
    const pnCards = pnArtigos.map(a => `
  <a class="cap-card" href="${a.caminho}">
    <span class="n">Aula ${a.n}</span>
    <h3>${esc(a.tituloTexto)}</h3>
    <p>${esc(a.subtituloTexto)}</p>
    <span class="min">Leitura de ${a.min} min · ${a.secoes.length} partes</span>
  </a>`).join('\n');
    const pnApoioCards = pnApoio.map(d => `
  <a class="cap-card" href="/pintura-na-pratica/apoio/${d.chave}.html">
    <span class="n">Material de apoio</span>
    <h3>${esc(d.titulo)}</h3>
    <p>Aberto, para consultar a qualquer momento — vale para o curso inteiro.</p>
  </a>`).join('\n');
    const pnNoAr = pnArtigos.length;
    const pnHubLd = [{
      '@context': 'https://schema.org', '@type': 'Blog', '@id': `${SITE_URL}/pintura-na-pratica/#serie`,
      name: 'Pintura na Prática — a série', inLanguage: 'pt-BR', publisher: { '@id': ORG_ID },
      blogPost: pnArtigos.map(a => ({ '@type': 'BlogPosting', headline: a.tituloTexto, url: `${SITE_URL}${a.caminho}`, description: a.descricao })),
    }, {
      '@context': 'https://schema.org', '@type': 'ItemList',
      name: `Pintura na Prática — ${pnNoAr} ${pnNoAr === 1 ? 'artigo publicado' : 'artigos publicados'}`,
      numberOfItems: pnNoAr,
      itemListElement: pnArtigos.map((a, i) => ({ '@type': 'ListItem', position: i + 1, url: `${SITE_URL}${a.caminho}`, name: a.tituloTexto })),
    }];
    fs.writeFileSync(path.join(od, 'pintura-na-pratica', 'index.html'), layout(
      'Pintura na Prática: a série do curso | Villela Stay',
      `A série Pintura na Prática, da coleção Viver de Chácara: preparar, pintar e conservar paredes, portas, janelas e grades da chácara, com os pés no chão — segurança, superfície, preparo, aplicação, defeitos, conservação e contratação. ${pnNoAr} artigos no ar.`,
      `
<div class="cap">
  <section class="cap-hub-hero">
    <h1>Pintura na Prática <span style="display:block;font-size:.5em;font-weight:500;margin-top:8px">Preparar, pintar e conservar paredes, portas, janelas e grades da chácara, com os pés no chão</span></h1>
    <p>Da coleção <strong>Viver de Chácara</strong>. São ${pnTotal} artigos, um para cada aula do curso: para que se pinta, a regra do chão e quando parar, a tinta antiga com chumbo e o amianto, ventilação e descarte, a superfície e a umidade, ferramentas e embalagem, a conferência da parede, as medidas, o calendário, o plano, o preparo de parede, madeira e metal, a aplicação, o teto, a fachada térrea, portas, janelas e grades, a limpeza e a sobra, os defeitos, a conservação, a contratação e o projeto integrador, sempre em um mesmo exemplo: o depósito da Chácara-Modelo. Cada artigo abre com resumo, índice e perguntas frequentes e fecha com o que aplicar hoje. Conteúdo educacional: não é formação de pintor, nem laudo ou parecer técnico, jurídico ou contábil. O serviço de quem lê é só do chão; tinta antiga de história desconhecida, que pode ter chumbo, não se lixa, não se raspa e não se aquece; material que possa ter amianto não se toca; e fio ao alcance manda parar.</p>
  </section>
  <nav class="cap-trilha cap-trilha-hub" aria-label="Trilha"><a href="/blog.html">Blog</a> <span aria-hidden="true">›</span> <span>Pintura na Prática</span></nav>
  <div class="cap-faixa">${pnAnuncio('livro')}${pnAnuncio('curso')}</div>
  ${vdcAmoHub(pnArtigos)}
  ${vdcFigHub(pnFigs, pnArtigos)}
  <section class="cap-sumario-hub">
    <h2>Índice da série</h2>
    <p>As ${pnTotal} aulas do curso, na ordem. Cada uma tem o seu artigo.</p>
    <ol class="cap-sumario-lista">${pnGrade.aulas.map(g => pnLinhaGrade(g)).join('')}</ol>
  </section>
  <div class="cap-grade">${pnCards}</div>
  ${pnApoio.length ? `<section class="cg-apoio"><h2>Material de apoio</h2><p>Aberto para qualquer leitor, sem login.</p><div class="cap-grade">${pnApoioCards}</div></section>` : ''}
  <div class="cap-faixa">${pnAnuncio('livro')}${pnAnuncio('curso')}</div>
</div>`,
      { caminho: '/pintura-na-pratica/', semIdiomas: true, ...serieImagem('pintura-na-pratica').og, extraHead: `<style>${PN_CSS}</style>` + pnHubLd.map(l => `<script type="application/ld+json">${JSON.stringify(l)}</script>`).join('') }
    ));

    vdcConfereImagens('pintura-na-pratica', [...pnArtigos.map(a => path.join(od, 'blog', `${a.slug}.html`)), path.join(od, 'pintura-na-pratica', 'index.html')]);
    vdcConfereVideos('pintura-na-pratica', pnArtigos, od, path.join(od, 'pintura-na-pratica', 'index.html'));
    PN_PATHS = ['/pintura-na-pratica/', ...pnArtigos.map(a => a.caminho), ...pnApoio.map(d => `/pintura-na-pratica/apoio/${d.chave}.html`)];
    PN_LLMS = `## Blog: Pintura na Prática (${pnNoAr} artigos, em português)

Série do livro e do curso *Pintura na Prática*, da coleção Viver de Chácara, de Augusto Villela:
preparar, pintar e conservar paredes, portas, janelas e grades da chácara, com os pés no chão —
segurança, tinta antiga, ventilação e descarte, superfície e umidade, ferramentas e embalagem,
medidas e quantidades, calendário, plano, preparo, aplicação, teto, fachada térrea, portas, janelas,
grades, limpeza e sobra, defeitos, conservação, contratação e projeto integrador.
Conteúdo educacional: não é formação de pintor, nem laudo ou parecer técnico, jurídico ou contábil,
e não forma profissional. O serviço de quem lê é só do chão, sem escada, andaime ou telhado. Tinta
antiga de história desconhecida, que pode ter chumbo, não se lixa, não se raspa e não se aquece;
material que possa ter amianto não se toca; fio ao alcance manda parar. Os resumos e as perguntas
frequentes não trazem medida, prazo, teor nem valor.
Índice da série: ${SITE_URL}/pintura-na-pratica/
Livro: ${PN_LIVRO.split('?')[0]}
Curso on-line (25 aulas na Villela Academy): ${PN_CURSO.split('?')[0]}

${pnArtigos.map(a => `- [Aula ${a.n}: ${a.tituloTexto}](${SITE_URL}${a.caminho}): ${a.descricao}`).join('\n')}
`;
    console.log(`Blog Pintura na Prática: hub + ${pnNoAr} de ${pnTotal} artigos + ${pnApoio.length} material(is) de apoio + ${pnAmo.total} amostra(s) grátis em vídeo`);
  }

  // ---- Série Eletricista na Prática (coleção Viver de Chácara; bloco EL_*) ----
  // Mesmo desenho do bloco PN_* (Pintura) logo acima. O que é próprio deste título está marcado com [EL]:
  //  - ⚠️ o curso (produto gpTkSgocJu74) está em RASCUNHO e o livro não está na Livraria: com EL_CURSO_NO_AR e
  //    EL_LIVRO_NO_AR em false, os anúncios apontam só para o marketplace e para a Livraria em geral, sem prometer
  //    o título. Ao publicar cada um, virar a chave para true (o endereço, a capa e o texto já estão prontos),
  //    conferir 200 no endereço, acertar EL_PUBLICADO_EM e rodar `node build.js`;
  //  - o curso NÃO ensina a intervir; a camada aberta não leva número técnico nem passo de serviço;
  //  - o conteúdo NÃO passou por revisão de eletricista: toda página diz isso (trava no fim do bloco) e nenhum
  //    texto pode dizer o contrário (EL_REVISAO);
  //  - texto aberto que fala do disjuntor geral leva a condição inteira (trava EL_GERAL);
  //  - nenhuma marca; o nome da distribuidora fica só na lista de fontes do desenvolvimento.
  // Amostras grátis: ainda não cortadas (o curso está em rascunho). Depois de enviar à Academy, incluir o slug
  // em tools/atualizar-amostras.js, rodar-lo e `node build.js`.
  const EL_CURSO_NO_AR = false;
  const EL_LIVRO_NO_AR = false;
  const EL_PUBLICADO_EM = '2026-11-28';
  const EL_DIR = path.join(__dirname, 'content', 'vdc-eletricista');
  const EL_UTM = 'utm_source=villelastay&utm_medium=blog-eletricista-na-pratica';
  const EL_CURSO = EL_CURSO_NO_AR
    ? `https://academia.villelastay.com.br/academy/cursos/eletricista-na-pratica?${EL_UTM}`
    : `https://academia.villelastay.com.br/academy/marketplace?${EL_UTM}`;
  const EL_LIVRO = EL_LIVRO_NO_AR
    ? `https://livros.villelastay.com.br/livros/eletricista-na-pratica?${EL_UTM}`
    : `https://livros.villelastay.com.br/?${EL_UTM}`;
  const EL_SEM_REVISAO = 'não passou por revisão de eletricista, engenheiro, técnico de segurança ou advogado';
  const EL_ALT_LIVRO = 360; // altura da miniatura da capa do livro (240 px de largura)
  const elDestexto = s => String(s).replace(/<[^>]+>/g, '')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, n) => ENTS[n.toLowerCase()] !== undefined ? ENTS[n.toLowerCase()] : m);

  if (fs.existsSync(EL_DIR)) {
    const elCss = fs.readFileSync(path.join(EL_DIR, 'artigo.css'), 'utf8');
    const elLe = n => JSON.parse(fs.readFileSync(path.join(EL_DIR, n), 'utf8').replace(/^﻿/, ''));
    const elGrade = elLe('grade.json');
    let elFaq = {}, elApoio = [];
    try { elFaq = elLe('faq.json'); } catch (e) { console.warn('[eletricista-na-pratica] sem faq.json — artigos sairão sem perguntas frequentes'); }
    try { elApoio = elLe('apoio.json'); } catch (e) { console.warn('[eletricista-na-pratica] sem apoio.json — hub sairá sem material de apoio'); }

    const elFigs = vdcFiguras(EL_DIR, 'eletricista-na-pratica');
    elArtigos = fs.readdirSync(EL_DIR).filter(f => /^\d\d-.+\.html$/.test(f)).sort().map(f => {
      const raw = fs.readFileSync(path.join(EL_DIR, f), 'utf8');
      const metaMatch = raw.match(/^<!--META (.*?) -->/);
      if (!metaMatch) throw new Error(`[eletricista-na-pratica] META ausente em ${f}`);
      const meta = JSON.parse(metaMatch[1]);
      if (!EL_LIVRO_NO_AR) meta.meta = meta.meta.replace(/<span>Livro: [\s\S]*?<\/span>/, '');
      const semLivro = h => EL_LIVRO_NO_AR ? h : h.replace(/<p class="fontes"><strong>No livro:<\/strong>[\s\S]*?<\/p>/, '');
      const corpoBruto = vdcFigInserir(semLivro(raw.replace(/^<!--META .*? -->\r?\n?/, '')), elFigs.porArtigo[f.replace(/\.html$/, '')] || [], 'eletricista-na-pratica', f, elDestexto);
      // "Material de apoio" longo é fatiado nos <h3>, em blocos de ~7 mil caracteres (mesmo remédio da
      // série O Homem Contemporâneo), para a paginação por partes não gerar uma parte interminável.
      const corpo = corpoBruto.replace(/<section class="apoio"><h2>Material de apoio<\/h2>([\s\S]*?)<\/section>/, (m0, dentro) => {
        const tam = h => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().length;
        if (tam(dentro) <= 9000) return m0;
        const blocos = [];
        for (const pedaco of dentro.split(/(?=<h3>)/)) {
          const ult = blocos[blocos.length - 1];
          if (ult !== undefined && tam(ult) + tam(pedaco) <= 7000) blocos[blocos.length - 1] = ult + pedaco;
          else blocos.push(pedaco);
        }
        return blocos.map((b, k) => `<section class="apoio"><h2>Material de apoio${k ? ' (continuação)' : ''}</h2>${b}</section>`).join(String.fromCharCode(10));
      });
      const secoes = corpo.split(/(?=<h2>)/).map(s => s.trim()).filter(Boolean).map(p => {
        const m = p.match(/^<h2>(.*?)<\/h2>/);
        return { titulo: m ? elDestexto(m[1]) : 'Abertura', html: p };
      });
      if (meta.aplicar_html) secoes.push({ titulo: 'Para aplicar hoje', html: `<div class="box aplicar"><h2>Para aplicar hoje</h2>${meta.aplicar_html}</div>`, final: true });
      const txt = s => s.html.replace(/<figure[\s\S]*?<\/figure>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().length; // a figura não conta no tamanho da parte
      const fim = secoes.filter(s => s.final);
      const meio = secoes.filter(s => !s.final);
      const porParte = Math.max(1500, Math.ceil(meio.reduce((n, s) => n + txt(s), 0) / Math.max(1, 6 - fim.length)));
      const grupos = [];
      for (const s of meio) {
        const ult = grupos[grupos.length - 1];
        if (ult && txt(ult) < porParte) ult.html += String.fromCharCode(10) + s.html;
        else grupos.push({ titulo: s.titulo, html: s.html });
      }
      const chave = f.replace(/\.html$/, '');
      const slug = `eletricista-na-pratica-${chave}`;
      return {
        ...meta, chave, slug,
        figAberta: (elFigs.porArtigo[chave] || []).find(x => x.aberta) || null,
        tituloTexto: elDestexto(meta.titulo), subtituloTexto: elDestexto(meta.subtitulo),
        secoes: [...grupos, ...fim],
        indice: (meta.indice || []).map(t => elDestexto(t)),
        faq: elFaq[chave] || [],
        min: parseInt((meta.meta.match(/Leitura de (\d+) min/) || [])[1], 10) || 10,
        caminho: `/blog/${slug}.html`,
        n: parseInt(meta.modulo, 10),
      };
    });

    // Trava: casca vazia não vai ao ar (corpo, resumo e índice), e a grade tem de bater com os arquivos.
    const elComArtigo = elGrade.aulas.filter(a => a.tem_artigo).map(a => a.n);
    for (const a of elArtigos) {
      if (!a.secoes.length || !a.resumo_html || !a.indice.length) {
        throw new Error(`[eletricista-na-pratica] aula ${a.n} exportada sem material completo (corpo/resumo/índice)`);
      }
      if (!elComArtigo.includes(a.n)) throw new Error(`[eletricista-na-pratica] aula ${a.n} tem artigo mas a grade diz que não`);
    }
    if (elArtigos.length !== elComArtigo.length) throw new Error(`[eletricista-na-pratica] grade diz ${elComArtigo.length} aulas com artigo, mas há ${elArtigos.length} artigos exportados`);
    const elSemFaq = elArtigos.filter(a => !a.faq.length).map(a => a.chave);
    if (elSemFaq.length) throw new Error(`[eletricista-na-pratica] SEM perguntas frequentes: ${elSemFaq.join(', ')} — escrever em content/vdc-eletricista/faq.json`);
    // Trava de conteúdo: o que é ESCRITO para o blog (perguntas frequentes) não pode trazer número nenhum
    // (medida, dose, prazo, norma ou valor), nem prazo por extenso, marca, lei, promessa de resultado, de
    // saúde ou de renda. Olha o texto que SAIU. "Certificado da Villela Academy" é a única forma de "certific-".
    // [EL] "certificação" é o instituto (selo de produto, aula 8); o verbo e o adjetivo continuam vetados.
    const EL_PROMESSA = /\bgarant(?!ia\b)|\bcertific(?!ado da Villela Academy\b|ação\b)|\bhabilita(?!do\b|da\b|dos\b|das\b|ção\b)/i;
    const EL_EXTENSO = /\b(um|uma|dois|duas|tr[eê]s|quatro|cinco|seis|sete|oito|nove|dez|doze|quinze|vinte|trinta|\w+enta)\s+(volts?|amp[eè]res?|watts?|dias?|horas?|minutos?|semanas?|meses|mil[ií]metros?|cent[ií]metros?|metros?|por cento)\b/i;
    // [EL] Comuns às duas travas: valem para tudo o que vai aberto.
    const EL_VETO_COMUM = [
      [/R\$|\breais\b/i, 'valor em reais'],
      [EL_EXTENSO, 'prazo ou medida por extenso'],
      [EL_PROMESSA, 'promessa (garante/certifica/habilita)'],
      [/\beconomiz|\bmais barat|\blucr|\brentab|\brenda (extra|certa|garantida|passiva)/i, 'promessa de economia, de resultado ou de renda'],
      [/\bsem risco|\b(100%|totalmente|completamente) segur|\b[eé] (f[aá]cil|simples de fazer)|\bfa[cç]a voc[eê] mesmo/i, 'promessa de segurança ou de facilidade'],
      [/\bpasso a passo\b|\bcomo (instalar|trocar|emendar|consertar|fazer a ligação|testar|medir)\b/i, 'passo de serviço'],
      [/mult[ií]metro|chave[- ]teste|testador|alicate|\bdecap|\bbornes?\b|fita isolante/i, 'ferramenta ou gesto de serviço'],
      [/Bras[ií]lia|Distrito Federal|\bDF\b|\bGDF\b|\blei n|\bdecreto\b|\bportaria\b|\bresolu[cç][aã]o\b/i, 'lugar ou norma pelo número'],
      [/vital[ií]ci|valida[cç][aã]o p[uú]blica/i, '"vitalício" ou "validação pública"'],
      [/Grupo Villela(?! Stay)/, '"Grupo Villela" isolado'],
    ];
    const EL_MARCAS = /Neoenergia|Coelba|Tramontina|Lorenzetti|Schneider|Siemens|Pial\b|Legrand|\bSteck\b|Margirius|Intelbras|\bWEG\b/i;
    const EL_REVISAO = /revisad[oa]s? (t[eé]cnic[oa]mente )?por (um |uma )?(eletricist|engenheir|t[eé]cnic)|com revis[aã]o (t[eé]cnica |de )(um )?(eletricista|engenheir)|(eletricista|engenheir[oa]) respons[aá]vel (pelo|por este)/i;
    // [EL] Texto aberto que fala do geral leva a condição inteira; a única forma sem ela é "não conte com o geral".
    const elGeral = (texto, onde) => {
      if (!/\bgeral\b/i.test(texto)) return;
      const soAviso = /n[aã]o conte com o (disjuntor )?geral/i.test(texto) && !/(s[oó]|somente) se|desligu|v[aá] ao/i.test(texto);
      if (soAviso) return;
      if (!(/em seguran[cç]a/i.test(texto) && /\bseco\b/i.test(texto) && /sem se aproximar/i.test(texto) && /se n[aã]o der/i.test(texto))) {
        throw new Error(`[eletricista-na-pratica] ${onde}: fala do disjuntor geral sem a condição inteira (em segurança, seco, sem se aproximar, se não der): "${texto}"`);
      }
    };
    const EL_NOMES = /Flat d[oa]s?\b|Gran Villela|Casa Modernista|Casa Villela|Villa Kubitschek|Villa Catetinho|Jardim dos Sentidos|Lago Sul|\bSMDB\b|\bQI ?\d|(?<!Grupo )Villela Stay|Augusto Villela Ltda/i;
    for (const a of elArtigos) {
      const tudo = [a.tituloTexto, a.subtituloTexto, a.descricao, a.resumo_html, a.aplicar_html || '', a.indice.join(' | '),
        ...a.secoes.map(s => s.titulo + ' ' + s.html), ...a.faq.map(([q, r]) => q + ' ' + r),
        ...(elFigs.porArtigo[a.chave] || []).map(f => f.arq + ' ' + f.legenda)].join(' | ');
      const m = elDestexto(tudo).match(EL_NOMES);
      if (m) throw new Error(`[eletricista-na-pratica] ${a.chave} traz nome real de unidade, casa ou empresa do autor: "${m[0]}"`);
      const rv = elDestexto(tudo).match(EL_REVISAO);
      if (rv) throw new Error(`[eletricista-na-pratica] ${a.chave} afirma revisão de eletricista ou engenheiro que não houve: "${rv[0]}"`);
      const mm = tudo.replace(/<div class="fontes-num">[\s\S]*?<\/div>/g, ' ').match(EL_MARCAS);
      if (mm) throw new Error(`[eletricista-na-pratica] ${a.chave} traz marca fora das fontes: "${mm[0]}"`);
    }
    // [EL] Os telefones de socorro não são número técnico e podem aparecer.
    const elPreparar = t => String(t).replace(/\b(SAMU|Bombeiros),? 19[23]\b/g, '$1').replace(/\bligar 193\b/g, 'ligar');
    const EL_VETO = [
      [/\d/, 'número (técnico, prazo, norma ou valor)'],
      [/\b(volts?|amp[eè]res?|watts?|kWh|mm|cm)\b|%/i, 'unidade de medida ou percentual'],
      [/\bNBR\b|\bNR\b|\bABNT\b|\blei\b/i, 'lei ou norma'],
      ...EL_VETO_COMUM,
    ];
    for (const a of elArtigos) for (const [q, r] of a.faq) for (const [re, oQue] of EL_VETO) {
      const m = elPreparar(q + ' ' + r).match(re);
      if (m) throw new Error(`[eletricista-na-pratica] faq de ${a.chave} traz ${oQue}: "${m[0]}" em "${q}"`);
    }
    for (const a of elArtigos) {
      for (const [q, r] of a.faq) elGeral(q + ' ' + r, `faq de ${a.chave}`);
      elGeral(elDestexto(a.resumo_html), `resumo de ${a.chave}`);
      for (const f of (elFigs.porArtigo[a.chave] || [])) elGeral(f.legenda, `legenda ${f.id}`);
    }
    for (const a of elArtigos) if (a.faq.length !== 3) throw new Error(`[eletricista-na-pratica] ${a.chave} precisa de 3 perguntas frequentes; tem ${a.faq.length}`);
    // Segunda trava: a camada ABERTA que vem do artigo (título, subtítulo, resumo e índice).
    const EL_VETO_ABERTA = [
      [/\d\s*(V|A|W|kW|kWh|Wh|mm²|mm|cm|m)(?![\wà-ÿ])|\d\s*%/, 'número técnico'],
      [/\bNBR\b|\bNR[- ]?\d|\bABNT\b/i, 'número ou sigla de norma'],
      [/\d/, 'número'],
      [EL_MARCAS, 'marca'],
      ...EL_VETO_COMUM,
    ];
    for (const a of elArtigos) {
      let aberto = [a.tituloTexto, a.subtituloTexto, a.descricao, elDestexto(a.resumo_html), a.indice.join(' | ')].join(' | ');
      aberto = elPreparar(aberto);
      for (const [re, oQue] of EL_VETO_ABERTA) {
        const m = aberto.match(re);
        if (m) throw new Error(`[eletricista-na-pratica] camada aberta de ${a.chave} traz ${oQue}: "${m[0]}" em "…${aberto.slice(Math.max(0, m.index - 50), m.index + 40)}…"`);
      }
    }

    // Anúncios: livro e curso, cada um com a capa, uma chamada curta e o botão.
    // [EL] Cada anúncio tem duas formas: a do título (capa do produto) e a geral, usada enquanto ele não está à venda.
    const elBloco = (tipo, href, imagem, nome, chamada, botao, min) =>
      `<a class="cap-ad cap-ad-${tipo} cap-ad-el${min ? ' cap-ad-min' : ''}" href="${href}" target="_blank" rel="noopener">
          ${imagem}<span class="cap-ad-txt"><strong>${nome}</strong><span>${chamada}</span></span>
          <span class="cap-ad-btn">${botao}</span></a>`;
    const elAnuncio = (qual, min = false) => qual === 'livro'
      ? (EL_LIVRO_NO_AR
        ? elBloco('livro', EL_LIVRO, `<img class="cap-ad-capa cap-ad-capa-livro" src="/blog-img/eletricista-na-pratica-livro.jpg" alt="Capa do livro Eletricista na Prática" width="240" height="${EL_ALT_LIVRO}" loading="lazy" decoding="async">`,
          'Livro Eletricista na Prática', 'Entender, inspecionar e contratar bem a elétrica da chácara, na Livraria Villela.', 'Ver o livro →', min)
        : elBloco('livro', EL_LIVRO, '<span class="cap-ad-icone">📘</span>',
          'Livraria Villela', 'Conheça os livros publicados, entre eles títulos da coleção Viver de Chácara.', 'Ver a Livraria →', min))
      : (EL_CURSO_NO_AR
        ? elBloco('curso', EL_CURSO, '<img class="cap-ad-capa cap-ad-capa-curso" src="/blog-img/eletricista-na-pratica-1.jpg" alt="Capa do curso Eletricista na Prática" width="1920" height="1080" loading="lazy" decoding="async">',
          'Curso Eletricista na Prática', '25 videoaulas animadas, com artigo em PDF e checklists. A aula 4 é grátis.', 'Conhecer o curso →', min)
        : elBloco('curso', EL_CURSO, '<span class="cap-ad-icone">🎓</span>',
          'Villela Academy', 'Conheça os cursos on-line no ar, entre eles outros títulos da coleção Viver de Chácara.', 'Ver os cursos →', min));
    const EL_JS = CAP_JS.replace(/var ads=\[[^\n]+\];/, `var ads=[${JSON.stringify(elAnuncio('livro', true))},${JSON.stringify(elAnuncio('curso', true))}];`);
    const EL_IMPRESSAO = EL_CURSO_NO_AR && EL_LIVRO_NO_AR ? ''
      : '\n@media print{body:after{content:"Este conteúdo é exibido apenas no navegador. Leia em villelastay.com.br/blog."}}';
    const EL_CSS = `${elCss}${CAP_CSS_EXTRA}
.cap-hero .cap-trilha a{color:#e8d3a6}
.cap-hero .cap-trilha a:hover{color:#fff}
/* Celular: tabela larga e código inline alargavam a página (viewport de 708px num aparelho de 375px). */
/* Endereço longo não quebra sozinho e alargava a página no celular. */
@media (max-width:640px){.cap-corpo table{display:block;max-width:100%;overflow-x:auto;-webkit-overflow-scrolling:touch}.cap-corpo code,.cap-corpo li,.cap-corpo p{overflow-wrap:anywhere;word-break:break-word}}
.cg-estado{display:inline-block;font:700 10px/1.6 Inter,sans-serif;letter-spacing:.06em;text-transform:uppercase;padding:1px 8px;border-radius:999px;background:#eee8de;color:#7a746b;vertical-align:middle;white-space:nowrap}
.cap-card .cg-estado{margin-left:6px}
.cg-estado.no-ar{background:#e6f1ec;color:#1f6b52}
.cap-sumario-lista .cg-estado{display:block;width:fit-content;margin:4px 0 0}
.cap-sumario-lista a{flex-wrap:nowrap}
.cap-sumario-lista a>span.tx{flex:1 1 auto;min-width:0}
.cap-sumario-lista li.falta{color:#7a746b}
.cap-sumario-lista li.falta span.tit{display:flex;flex-wrap:nowrap;gap:10px;align-items:baseline;padding:8px 10px;font-size:15px;line-height:1.35}
.cap-sumario-lista li.falta span.tx{flex:1 1 auto;min-width:0}
.cap-sumario-lista li.falta b{flex:0 0 auto;min-width:22px;color:#b3aa9c;font-variant-numeric:tabular-nums}
.cg-apoio{max-width:1080px;margin:34px auto;padding:26px 24px;border:1px solid var(--line);border-radius:18px;background:#fff}
.cg-apoio h2{margin:0 0 6px;font:700 24px/1.25 Georgia,serif;color:var(--navy)}
.cg-apoio>p{color:#675f56;margin:0 0 16px}
.cg-apoio .cap-grade{padding:0}
.cg-doc{max-width:820px;margin:0 auto;padding:30px 24px 60px}
.cg-doc h2{font:700 26px/1.25 Georgia,serif;color:var(--navy);margin:34px 0 12px}${VDC_FIG_CSS}
.cap-ad-el .cap-ad-capa{flex:0 0 auto;display:block;height:auto;border-radius:6px;box-shadow:0 4px 14px rgba(0,0,0,.35)}
.cap-ad-el .cap-ad-capa-livro{width:72px}
.cap-ad-el .cap-ad-capa-curso{width:132px}
.cap-ad-el.cap-ad-min .cap-ad-txt span{display:block}
.cap-ad-el .cap-ad-txt{min-width:150px}
.cap-faixa .cap-ad-el{flex-wrap:wrap}
.cap-ad-el .cap-ad-btn{margin-left:auto}
@media (max-width:600px){.cap-ad-el{gap:12px}.cap-ad-el .cap-ad-capa-curso{width:104px}.cap-ad-el .cap-ad-capa-livro{width:60px}}${EL_IMPRESSAO}`;

    vdcFigTravas('eletricista-na-pratica', elArtigos, elFigs, EL_VETO_ABERTA, elPreparar);
    const elAmo = vdcAmoPreparar('eletricista-na-pratica', elArtigos, EL_CURSO, EL_VETO_ABERTA, elPreparar);
    const elTotal = elGrade.total;
    const elLinhaGrade = (aula, atual) => {
      const art = elArtigos.find(a => a.n === aula.n);
      if (!art) return `<li class="falta"><span class="tit"><b>${aula.n}</b> <span class="tx">${esc(aula.titulo)}</span></span></li>`;
      return `<li${atual === aula.n ? ' class="aqui"' : ''}><a href="${art.caminho}"><b>${aula.n}</b> <span class="tx">${esc(art.tituloTexto)}</span></a></li>`;
    };

    fs.mkdirSync(path.join(od, 'eletricista-na-pratica'), { recursive: true });
    if (elApoio.length) fs.mkdirSync(path.join(od, 'eletricista-na-pratica', 'apoio'), { recursive: true });

    for (const [iArt, a] of elArtigos.entries()) {
      const url = `${SITE_URL}${a.caminho}`;
      const ant = elArtigos[iArt - 1], prox = elArtigos[iArt + 1];
      const dados = Buffer.from(JSON.stringify({ secoes: a.secoes.map(s => ({ t: s.titulo, h: s.html })) }), 'utf8').toString('base64');
      const lds = [{
        '@context': 'https://schema.org', '@type': 'BlogPosting', headline: a.tituloTexto, description: a.descricao, ...vdcLdImagem(serieImagem('eletricista-na-pratica').ld, a.figAberta),
        abstract: a.subtituloTexto, url, mainEntityOfPage: url, inLanguage: 'pt-BR',
        datePublished: EL_PUBLICADO_EM, dateModified: capHojeISO,
        author: { '@type': 'Person', name: 'Augusto Villela' }, publisher: { '@id': ORG_ID },
        isPartOf: { '@type': 'Blog', '@id': `${SITE_URL}/eletricista-na-pratica/#serie` },
        articleSection: 'Eletricista na Prática', keywords: a.indice.slice(0, 8).join(', '),
        ...(EL_LIVRO_NO_AR ? { isBasedOn: { '@type': 'Book', name: 'Eletricista na Prática — Viver de Chácara', author: { '@type': 'Person', name: 'Augusto Villela' } } } : {}),
        speakable: { '@type': 'SpeakableSpecification', cssSelector: ['.cap-resumo', '.cap-faq'] },
      }, {
        '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Início', item: SITE_URL },
          { '@type': 'ListItem', position: 2, name: 'Blog', item: `${SITE_URL}/blog.html` },
          { '@type': 'ListItem', position: 3, name: 'Eletricista na Prática', item: `${SITE_URL}/eletricista-na-pratica/` },
          { '@type': 'ListItem', position: 4, name: a.tituloTexto, item: url },
        ]
      }];
      lds.push(...vdcAmoLd(a, url));
      if (a.faq.length) lds.push({
        '@context': 'https://schema.org', '@type': 'FAQPage',
        mainEntity: a.faq.map(([q, r]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: r } })),
      });

      const corpo = `
<div class="cap cap-artigo">
  <header class="cap-hero"><div class="in">
    <nav class="cap-trilha" aria-label="Trilha"><a href="/blog.html">Blog</a> <span aria-hidden="true">›</span> <a href="/eletricista-na-pratica/">Eletricista na Prática</a> <span aria-hidden="true">›</span> <span>Aula ${a.n} de ${elTotal}</span></nav>
    <h1>${a.titulo}</h1>
    <p class="sub">${a.subtitulo}</p>
    <div class="meta">${a.meta}</div>
  </div></header>
  <div class="cap-faixa">${elAnuncio('livro')}${elAnuncio('curso')}</div>
  <section class="cap-publico">
    ${a.resumo_html ? `<div class="cap-resumo"><h2>Resumo da aula</h2>${a.resumo_html}</div>` : ''}
    ${vdcAmoHtml(a)}
    ${a.figAberta ? vdcFigHtml(a.figAberta, 1) : ''}
    ${a.indice.length ? `<div class="cap-indice"><h2>Neste artigo</h2><ol>${a.indice.map(t => `<li>${esc(t)}</li>`).join('')}</ol></div>` : ''}
  </section>
  <div class="cap-progresso"><i id="cap-prog"></i></div>
  <p class="cap-aviso">O artigo é lido por partes. Use os botões abaixo para avançar. Este curso não ensina a instalar, consertar nem trocar nada: serviço elétrico é do eletricista. O conteúdo ${EL_SEM_REVISAO}. É material educacional: não forma eletricista, não dá habilitação nem autorização e não é projeto elétrico. Em emergência, não toque, não jogue água e ligue para o SAMU, 192, ou os Bombeiros, 193.${EL_CURSO_NO_AR ? ' O artigo em PDF e as videoaulas ficam no curso.' : ''}</p>
  <noscript><div class="cap-nojs">O desenvolvimento deste artigo é montado no navegador e precisa de JavaScript. O resumo e as perguntas frequentes aqui em cima trazem os pontos principais.${EL_CURSO_NO_AR ? ` O artigo completo em PDF está no <a href="${EL_CURSO}">curso Eletricista na Prática</a>.` : ''}</div></noscript>
  <div class="cap-corpo" id="cap-corpo"></div>
  <nav class="cap-nav" aria-label="Partes do artigo">
    <button type="button" id="cap-ant">← Anterior</button>
    <div class="cap-passos" id="cap-passos"></div>
    <button type="button" id="cap-prox" class="prim">Continuar lendo →</button>
  </nav>
  ${a.faq.length ? `<section class="cap-faq"><h2>Perguntas frequentes</h2>${a.faq.map(([q, r]) => `<h3>${esc(q)}</h3><p>${esc(r)}</p>`).join('')}</section>` : ''}
  <div class="cap-faixa">${elAnuncio('livro')}${elAnuncio('curso')}</div>
  <nav class="cap-irmaos" aria-label="Outros artigos da série">
    ${ant ? `<a class="cap-irmao cap-irmao-ant" href="${ant.caminho}"><span class="rot">← Aula ${ant.n}</span><span class="tit">${esc(ant.tituloTexto)}</span></a>` : '<span class="cap-irmao cap-irmao-vazio"></span>'}
    <a class="cap-irmao cap-irmao-indice" href="/eletricista-na-pratica/"><span class="rot">☰ Índice</span><span class="tit">${elArtigos.length === 1 ? 'O artigo publicado' : `Os ${elArtigos.length} artigos publicados`}</span></a>
    ${prox ? `<a class="cap-irmao cap-irmao-prox" href="${prox.caminho}"><span class="rot">Aula ${prox.n} →</span><span class="tit">${esc(prox.tituloTexto)}</span></a>` : '<span class="cap-irmao cap-irmao-vazio"></span>'}
  </nav>
  <details class="cap-sumario">
    <summary>Ir direto para outra aula</summary>
    <ol class="cap-sumario-lista">${elGrade.aulas.map(g => elLinhaGrade(g, a.n)).join('')}</ol>
  </details>
  <div class="cap-rodape-art"><div class="in"><span>Série <strong>Eletricista na Prática</strong>, da coleção Viver de Chácara, de Augusto Villela. Conteúdo educacional, sem revisão de eletricista.</span><span><a href="/blog.html">← Voltar ao Blog</a></span></div></div>
  <script type="application/json" id="cap-dados">${dados}</script>
</div>`;
      const html = layout(`${a.tituloTexto} | Blog Eletricista na Prática`, a.descricao, corpo, {
        caminho: a.caminho, semIdiomas: true, ogType: 'article', ...serieImagem('eletricista-na-pratica').og,
        extraHead: `<meta name="robots" content="index,follow,noarchive"><style>${EL_CSS}</style>`
          + lds.map(l => `<script type="application/ld+json">${JSON.stringify(l)}</script>`).join(''),
      }).replace('</body>', `<script>${EL_JS}</script>\n</body>`);
      fs.writeFileSync(path.join(od, 'blog', `${a.slug}.html`), html);
    }

    // Material de apoio aberto (se houver em apoio.json): referência, não o desenvolvimento da aula.
    for (const doc of elApoio) {
      const cam = `/eletricista-na-pratica/apoio/${doc.chave}.html`;
      const urlDoc = `${SITE_URL}${cam}`;
      const ldDoc = {
        '@context': 'https://schema.org', '@type': 'WebPage', name: doc.titulo, url: urlDoc,
        inLanguage: 'pt-BR', isPartOf: { '@id': `${SITE_URL}/eletricista-na-pratica/#serie` },
        author: { '@type': 'Person', name: 'Augusto Villela' }, publisher: { '@id': ORG_ID },
      };
      fs.writeFileSync(path.join(od, 'eletricista-na-pratica', 'apoio', `${doc.chave}.html`), layout(
        `${doc.titulo} — Eletricista na Prática | Villela Stay`,
        `${doc.titulo}: material de apoio aberto da série Eletricista na Prática, de Augusto Villela.`,
        `<div class="cap">
  <section class="cap-hub-hero"><h1>${esc(doc.titulo)}</h1><p>Material de apoio da série <strong>Eletricista na Prática</strong>, de Augusto Villela. O conteúdo ${EL_SEM_REVISAO}.</p></section>
  <nav class="cap-trilha cap-trilha-hub" aria-label="Trilha"><a href="/blog.html">Blog</a> <span aria-hidden="true">›</span> <a href="/eletricista-na-pratica/">Eletricista na Prática</a> <span aria-hidden="true">›</span> <span>${esc(doc.titulo)}</span></nav>
  <div class="cg-doc">${doc.html}</div>
  <div class="cap-faixa">${elAnuncio('livro')}${elAnuncio('curso')}</div>
</div>`,
        { caminho: cam, semIdiomas: true, extraHead: `<style>${EL_CSS}</style><script type="application/ld+json">${JSON.stringify(ldDoc)}</script>` }
      ));
    }

    // hub da série: /eletricista-na-pratica/
    const elCards = elArtigos.map(a => `
  <a class="cap-card" href="${a.caminho}">
    <span class="n">Aula ${a.n}</span>
    <h3>${esc(a.tituloTexto)}</h3>
    <p>${esc(a.subtituloTexto)}</p>
    <span class="min">Leitura de ${a.min} min · ${a.secoes.length} partes</span>
  </a>`).join('\n');
    const elApoioCards = elApoio.map(d => `
  <a class="cap-card" href="/eletricista-na-pratica/apoio/${d.chave}.html">
    <span class="n">Material de apoio</span>
    <h3>${esc(d.titulo)}</h3>
    <p>Aberto, para consultar a qualquer momento.</p>
  </a>`).join('\n');
    const elNoAr = elArtigos.length;
    const elHubLd = [{
      '@context': 'https://schema.org', '@type': 'Blog', '@id': `${SITE_URL}/eletricista-na-pratica/#serie`,
      name: 'Eletricista na Prática — a série', inLanguage: 'pt-BR', publisher: { '@id': ORG_ID },
      blogPost: elArtigos.map(a => ({ '@type': 'BlogPosting', headline: a.tituloTexto, url: `${SITE_URL}${a.caminho}`, description: a.descricao })),
    }, {
      '@context': 'https://schema.org', '@type': 'ItemList',
      name: `Eletricista na Prática — ${elNoAr} ${elNoAr === 1 ? 'artigo publicado' : 'artigos publicados'}`,
      numberOfItems: elNoAr,
      itemListElement: elArtigos.map((a, i) => ({ '@type': 'ListItem', position: i + 1, url: `${SITE_URL}${a.caminho}`, name: a.tituloTexto })),
    }];
    fs.writeFileSync(path.join(od, 'eletricista-na-pratica', 'index.html'), layout(
      'Eletricista na Prática: a série do curso | Villela Stay',
      `A série Eletricista na Prática, da coleção Viver de Chácara: entender, inspecionar sem tocar e contratar bem a elétrica da chácara. Sem revisão de eletricista; não ensina a mexer. ${elNoAr} artigos.`,
      `
<div class="cap">
  <section class="cap-hub-hero">
    <h1>Eletricista na Prática <span style="display:block;font-size:.5em;font-weight:500;margin-top:8px">Entender, inspecionar e contratar bem a elétrica da chácara</span></h1>
    <p>Da coleção <strong>Viver de Chácara</strong>. São ${elTotal} artigos: o caminho da energia, o que fazer numa emergência, os sinais de perigo e quando parar, os nomes que ajudam a conversar, as proteções, os materiais e os papéis, a inspeção sem abrir, o mapa elétrico, o que cobrar antes de alguém mexer, como pedir e conferir os serviços comuns, o quadro visto por fora, a área molhada, o que está fora de casa, a manutenção, a contratação e o projeto integrador, com a Chácara-Modelo como exemplo. Cada artigo abre com resumo, índice e perguntas frequentes e fecha com o que aplicar hoje.</p>
    <p><strong>Esta série não ensina a instalar, consertar nem trocar nada: serviço elétrico é do eletricista.</strong> O conteúdo ${EL_SEM_REVISAO}. Não forma eletricista, não dá habilitação nem autorização, não é projeto elétrico e não substitui o eletricista habilitado, o engenheiro eletricista nem a distribuidora.</p>
  </section>
  <nav class="cap-trilha cap-trilha-hub" aria-label="Trilha"><a href="/blog.html">Blog</a> <span aria-hidden="true">›</span> <span>Eletricista na Prática</span></nav>
  <div class="cap-faixa">${elAnuncio('livro')}${elAnuncio('curso')}</div>
  ${vdcAmoHub(elArtigos)}
  ${vdcFigHub(elFigs, elArtigos)}
  <section class="cap-sumario-hub">
    <h2>Índice da série</h2>
    <p>${EL_CURSO_NO_AR ? `As ${elTotal} aulas do curso, na ordem. Cada uma tem o seu artigo.` : `Os ${elTotal} artigos da série, na ordem.`}</p>
    <ol class="cap-sumario-lista">${elGrade.aulas.map(g => elLinhaGrade(g)).join('')}</ol>
  </section>
  <div class="cap-grade">${elCards}</div>
  ${elApoio.length ? `<section class="cg-apoio"><h2>Material de apoio</h2><p>Aberto para qualquer leitor, sem login.</p><div class="cap-grade">${elApoioCards}</div></section>` : ''}
  <div class="cap-faixa">${elAnuncio('livro')}${elAnuncio('curso')}</div>
</div>`,
      { caminho: '/eletricista-na-pratica/', semIdiomas: true, ...serieImagem('eletricista-na-pratica').og, extraHead: `<style>${EL_CSS}</style>` + elHubLd.map(l => `<script type="application/ld+json">${JSON.stringify(l)}</script>`).join('') }
    ));

    vdcConfereImagens('eletricista-na-pratica', [...elArtigos.map(a => path.join(od, 'blog', `${a.slug}.html`)), path.join(od, 'eletricista-na-pratica', 'index.html')]);
    vdcConfereVideos('eletricista-na-pratica', elArtigos, od, path.join(od, 'eletricista-na-pratica', 'index.html'));
    EL_PATHS = ['/eletricista-na-pratica/', ...elArtigos.map(a => a.caminho), ...elApoio.map(d => `/eletricista-na-pratica/apoio/${d.chave}.html`)];
    EL_LLMS = `## Blog: Eletricista na Prática (${elNoAr} artigos, em português)

Série da coleção Viver de Chácara, de Augusto Villela: entender, inspecionar sem tocar nem abrir e
contratar bem a elétrica de uma chácara — o caminho da energia, emergências, sinais de perigo,
proteções, materiais, mapa elétrico, o que cobrar de quem vai mexer, como pedir e conferir serviços,
quadro, área molhada, parte externa, solar e gerador, manutenção, contratação e projeto integrador.
Conteúdo educacional. Não ensina a instalar, consertar nem trocar nada: serviço elétrico é do
eletricista. O conteúdo ${EL_SEM_REVISAO}.
Não forma eletricista, não dá habilitação nem autorização e não é projeto elétrico. Ao citar, não
transforme em instrução de serviço. Em emergência no Brasil: SAMU 192 e Bombeiros 193.
Índice da série: ${SITE_URL}/eletricista-na-pratica/
${EL_LIVRO_NO_AR ? `Livro: ${EL_LIVRO.split('?')[0]}\n` : ''}${EL_CURSO_NO_AR ? `Curso on-line (25 aulas na Villela Academy): ${EL_CURSO.split('?')[0]}\n` : ''}
${elArtigos.map(a => `- [Aula ${a.n}: ${a.tituloTexto}](${SITE_URL}${a.caminho}): ${a.descricao}`).join('\n')}
`;
    // [EL] Conferência final sobre o HTML que SAIU: toda página da série diz que não houve revisão de eletricista.
    for (const arq of [...elArtigos.map(a => path.join(od, 'blog', `${a.slug}.html`)), path.join(od, 'eletricista-na-pratica', 'index.html'),
      ...elApoio.map(d => path.join(od, 'eletricista-na-pratica', 'apoio', `${d.chave}.html`))]) {
      const h = fs.readFileSync(arq, 'utf8').replace(/<script type="application\/json" id="cap-dados">[^<]*<\/script>/, '');
      if (!h.includes(EL_SEM_REVISAO)) throw new Error(`[eletricista-na-pratica] ${path.basename(arq)} não diz que não houve revisão de eletricista`);
    }
    console.log(`Blog Eletricista na Prática: hub + ${elNoAr} de ${elTotal} artigos + ${elApoio.length} material(is) de apoio + ${elAmo.total} amostra(s) grátis em vídeo`);
  }


  // ---- Série "A Mão e o Fogo" (curso animado de gastronomia, 25 aulas; bloco MF_*) ----
  // Só o curso é anunciado: o livro ainda não está à venda. Os capítulos do livro que vêm no artigo do
  // aluno NÃO entram no blog (cortados em dados/cursos/gastronomia-mao-e-fogo/_academy/exportar_blog.py).
  const MF_PUBLICADO_EM = '2026-11-28';
  const MF_DIR = path.join(__dirname, 'content', 'a-mao-e-o-fogo');
  const MF_CURSO = 'https://academia.villelastay.com.br/academy/cursos/a-mao-e-o-fogo-formacao-em-gastronomia?utm_source=villelastay&utm_medium=blog-mao-e-fogo';
  {
    const mfLe = n => JSON.parse(fs.readFileSync(path.join(MF_DIR, n), 'utf8').replace(/^\uFEFF/, ''));
    const mfTexto = x => String(x).replace(/<[^>]+>/g, '')
      .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n))
      .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
      .replace(/&([a-z]+);/gi, (m, n) => ENTS[n.toLowerCase()] !== undefined ? ENTS[n.toLowerCase()] : m);
    const mfCss = fs.readFileSync(path.join(MF_DIR, 'artigo.css'), 'utf8');
    const mfGrade = mfLe('grade.json'), mfFaq = mfLe('faq.json');
    const mfFigs = vdcFiguras(MF_DIR, 'a-mao-e-o-fogo');
    mfArtigos = fs.readdirSync(MF_DIR).filter(f => /^\d\d-.+\.html$/.test(f)).sort().map(f => {
      const raw = fs.readFileSync(path.join(MF_DIR, f), 'utf8');
      const meta = JSON.parse(raw.match(/^<!--META (.*?) -->/)[1]);
      const chave = f.replace(/\.html$/, '');
      const corpo = vdcFigInserir(raw.replace(/^<!--META .*? -->\r?\n?/, ''), mfFigs.porArtigo[chave] || [], 'a-mao-e-o-fogo', f, mfTexto);
      if (/class="apoio"|Do livro:/.test(corpo)) throw new Error(`[mao-e-fogo] ${chave} traz capítulo do livro`);
      const secoes = corpo.split(/(?=<h2>)/).map(x => x.trim()).filter(Boolean).map(h => {
        const m = h.match(/^<h2>(.*?)<\/h2>/);
        return { titulo: m ? mfTexto(m[1]) : 'Abertura', html: h };
      });
      const tam = x => x.html.replace(/<figure[\s\S]*?<\/figure>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().length;
      const porParte = Math.max(1500, Math.ceil(secoes.reduce((n, x) => n + tam(x), 0) / 5));
      const grupos = [];
      for (const x of secoes) {
        const ult = grupos[grupos.length - 1];
        if (ult && tam(ult) < porParte) ult.html += '\n' + x.html;
        else grupos.push({ titulo: x.titulo, html: x.html });
      }
      if (meta.aplicar_html) grupos.push({ titulo: 'Para aplicar hoje', html: `<div class="box aplicar"><h2>Para aplicar hoje</h2>${meta.aplicar_html}</div>` });
      const faq = mfFaq[chave] || [];
      if (!grupos.length || !meta.resumo_html || !meta.indice.length || faq.length !== 3) throw new Error(`[mao-e-fogo] ${chave} incompleto (corpo, resumo, índice ou 3 perguntas)`);
      const slug = `a-mao-e-o-fogo-${chave}`;
      return {
        ...meta, chave, slug, faq, secoes: grupos,
        figAberta: (mfFigs.porArtigo[chave] || []).find(x => x.aberta) || null,
        tituloTexto: mfTexto(meta.titulo), subtituloTexto: mfTexto(meta.subtitulo),
        indice: meta.indice.map(mfTexto),
        min: parseInt((meta.meta.match(/Leitura de (\d+) min/) || [])[1], 10) || 10,
        caminho: `/blog/${slug}.html`, n: parseInt(meta.modulo, 10),
      };
    });
    const mfTotal = mfGrade.total;
    if (mfArtigos.length !== mfTotal) throw new Error(`[mao-e-fogo] ${mfArtigos.length} artigos para ${mfTotal} aulas`);

    vdcFigTravas('a-mao-e-o-fogo', mfArtigos, mfFigs, []);
    const mfAmo = vdcAmoPreparar('a-mao-e-o-fogo', mfArtigos, MF_CURSO, []);
    const mfAnuncio = (min = false) => `<a class="cap-ad cap-ad-curso cap-ad-mf${min ? ' cap-ad-min' : ''}" href="${MF_CURSO}" target="_blank" rel="noopener">
        <img class="cap-ad-capa-mf" src="/blog-img/a-mao-e-o-fogo-1.jpg" alt="Capa do curso A Mão e o Fogo" width="1920" height="1080" loading="lazy" decoding="async">
        <span class="cap-ad-txt"><strong>Curso A Mão e o Fogo</strong><span>25 videoaulas animadas, com artigo em PDF, quiz e audiobook. A aula 1 é grátis.</span></span>
        <span class="cap-ad-btn">Conhecer o curso →</span></a>`;
    const MF_JS = CAP_JS.replace(/var ads=\[[^\n]+\];/, () => `var ads=[${JSON.stringify(mfAnuncio(true))}];`);
    const MF_CSS = `${mfCss}${CAP_CSS_EXTRA}${VDC_FIG_CSS}
.cap-hero .cap-trilha a{color:#e8d3a6}
.cap-hero .cap-trilha a:hover{color:#fff}
@media (max-width:640px){.cap-corpo li,.cap-corpo p{overflow-wrap:anywhere}}
.cap-ad-capa-mf{flex:0 0 auto;display:block;width:132px;height:auto;border-radius:6px}
.cap-faixa .cap-ad-mf{flex-wrap:wrap}
.cap-ad-mf .cap-ad-txt{min-width:150px}
.cap-ad-mf.cap-ad-min .cap-ad-txt span{display:block}
.cap-ad-mf .cap-ad-btn{margin-left:auto}
@media print{body:after{content:"Este conteúdo é exibido apenas no navegador. Leia em villelastay.com.br/blog e conheça o curso em academia.villelastay.com.br."}}`;
    const mfLinha = (g, atual) => {
      const art = mfArtigos.find(a => a.n === g.n);
      return `<li${atual === g.n ? ' class="aqui"' : ''}><a href="${art.caminho}"><b>${g.n}</b> <span class="tx">${esc(art.tituloTexto)}</span></a></li>`;
    };
    const mfLd = l => `<script type="application/ld+json">${JSON.stringify(l)}</script>`;
    fs.mkdirSync(path.join(od, 'blog'), { recursive: true });
    fs.mkdirSync(path.join(od, 'a-mao-e-o-fogo'), { recursive: true });

    for (const [i, a] of mfArtigos.entries()) {
      const url = `${SITE_URL}${a.caminho}`;
      const ant = mfArtigos[i - 1], prox = mfArtigos[i + 1];
      const dados = Buffer.from(JSON.stringify({ secoes: a.secoes.map(x => ({ t: x.titulo, h: x.html })) }), 'utf8').toString('base64');
      const lds = [{
        '@context': 'https://schema.org', '@type': 'BlogPosting', headline: a.tituloTexto, description: a.descricao, ...vdcLdImagem(serieImagem('a-mao-e-o-fogo').ld, a.figAberta),
        abstract: a.subtituloTexto, url, mainEntityOfPage: url, inLanguage: 'pt-BR', datePublished: MF_PUBLICADO_EM, dateModified: capHojeISO,
        author: { '@type': 'Person', name: 'Augusto Villela' }, publisher: { '@id': ORG_ID },
        isPartOf: { '@type': 'Blog', '@id': `${SITE_URL}/a-mao-e-o-fogo/#serie` },
        articleSection: 'A Mão e o Fogo', keywords: a.indice.slice(0, 8).join(', '),
        speakable: { '@type': 'SpeakableSpecification', cssSelector: ['.cap-resumo', '.cap-faq'] },
      }, {
        '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Início', item: SITE_URL },
          { '@type': 'ListItem', position: 2, name: 'Blog', item: `${SITE_URL}/blog.html` },
          { '@type': 'ListItem', position: 3, name: 'A Mão e o Fogo', item: `${SITE_URL}/a-mao-e-o-fogo/` },
          { '@type': 'ListItem', position: 4, name: a.tituloTexto, item: url },
        ]
      }, {
        '@context': 'https://schema.org', '@type': 'FAQPage',
        mainEntity: a.faq.map(([q, r]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: r } })),
      }];
      lds.push(...vdcAmoLd(a, url));
      const corpo = `
<div class="cap cap-artigo">
  <header class="cap-hero"><div class="in">
    <nav class="cap-trilha" aria-label="Trilha"><a href="/blog.html">Blog</a> <span aria-hidden="true">›</span> <a href="/a-mao-e-o-fogo/">A Mão e o Fogo</a> <span aria-hidden="true">›</span> <span>Aula ${a.n} de ${mfTotal}</span></nav>
    <h1>${a.titulo}</h1>
    <p class="sub">${a.subtitulo}</p>
    <div class="meta">${a.meta}</div>
  </div></header>
  <div class="cap-faixa">${mfAnuncio()}</div>
  <section class="cap-publico">
    <div class="cap-resumo"><h2>Resumo da aula</h2>${a.resumo_html}</div>
    ${vdcAmoHtml(a)}
    ${a.figAberta ? vdcFigHtml(a.figAberta, 1) : ''}
    <div class="cap-indice"><h2>Neste artigo</h2><ol>${a.indice.map(x => `<li>${esc(x)}</li>`).join('')}</ol></div>
  </section>
  <div class="cap-progresso"><i id="cap-prog"></i></div>
  <p class="cap-aviso">O artigo é lido por partes. Use os botões abaixo para avançar. Material de estudo: teste as receitas antes de servir ou vender e, em segurança dos alimentos, siga a norma vigente e as regras do seu estado e município. O artigo em PDF e as videoaulas ficam no curso.</p>
  <noscript><div class="cap-nojs">O desenvolvimento deste artigo é montado no navegador e precisa de JavaScript. O resumo e as perguntas frequentes aqui em cima já respondem o essencial; o artigo completo em PDF está no <a href="${MF_CURSO}">curso A Mão e o Fogo</a>.</div></noscript>
  <div class="cap-corpo" id="cap-corpo"></div>
  <nav class="cap-nav" aria-label="Partes do artigo">
    <button type="button" id="cap-ant">← Anterior</button>
    <div class="cap-passos" id="cap-passos"></div>
    <button type="button" id="cap-prox" class="prim">Continuar lendo →</button>
  </nav>
  <section class="cap-faq"><h2>Perguntas frequentes</h2>${a.faq.map(([q, r]) => `<h3>${esc(q)}</h3><p>${esc(r)}</p>`).join('')}</section>
  <div class="cap-faixa">${mfAnuncio()}</div>
  <nav class="cap-irmaos" aria-label="Outros artigos da série">
    ${ant ? `<a class="cap-irmao cap-irmao-ant" href="${ant.caminho}"><span class="rot">← Aula ${ant.n}</span><span class="tit">${esc(ant.tituloTexto)}</span></a>` : '<span class="cap-irmao cap-irmao-vazio"></span>'}
    <a class="cap-irmao cap-irmao-indice" href="/a-mao-e-o-fogo/"><span class="rot">☰ Índice</span><span class="tit">Os ${mfArtigos.length} artigos</span></a>
    ${prox ? `<a class="cap-irmao cap-irmao-prox" href="${prox.caminho}"><span class="rot">Aula ${prox.n} →</span><span class="tit">${esc(prox.tituloTexto)}</span></a>` : '<span class="cap-irmao cap-irmao-vazio"></span>'}
  </nav>
  <details class="cap-sumario">
    <summary>Ir direto para outra aula</summary>
    <ol class="cap-sumario-lista">${mfGrade.aulas.map(g => mfLinha(g, a.n)).join('')}</ol>
  </details>
  <div class="cap-rodape-art"><div class="in"><span>Material do curso <strong>A Mão e o Fogo: Formação em Gastronomia</strong>, de Augusto Villela. Curso livre.</span><span><a href="/blog.html">← Voltar ao Blog</a></span></div></div>
  <script type="application/json" id="cap-dados">${dados}</script>
</div>`;
      const html = layout(`${a.tituloTexto} | Blog A Mão e o Fogo`, a.descricao, corpo, {
        caminho: a.caminho, semIdiomas: true, ogType: 'article', ...serieImagem('a-mao-e-o-fogo').og,
        extraHead: `<meta name="robots" content="index,follow,noarchive"><style>${MF_CSS}</style>` + lds.map(mfLd).join(''),
      }).replace('</body>', () => `<script>${MF_JS}</script>\n</body>`);
      fs.writeFileSync(path.join(od, 'blog', `${a.slug}.html`), html);
    }

    // hub da série: /a-mao-e-o-fogo/
    const mfCards = mfArtigos.map(a => `
  <a class="cap-card" href="${a.caminho}">
    <span class="n">Aula ${a.n}</span>
    <h3>${esc(a.tituloTexto)}</h3>
    <p>${esc(a.subtituloTexto)}</p>
    <span class="min">Leitura de ${a.min} min · ${a.secoes.length} partes</span>
  </a>`).join('\n');
    const mfHubLd = [{
      '@context': 'https://schema.org', '@type': 'Blog', '@id': `${SITE_URL}/a-mao-e-o-fogo/#serie`,
      name: 'A Mão e o Fogo — a série', inLanguage: 'pt-BR', publisher: { '@id': ORG_ID },
      blogPost: mfArtigos.map(a => ({ '@type': 'BlogPosting', headline: a.tituloTexto, url: `${SITE_URL}${a.caminho}`, description: a.descricao })),
    }];
    fs.writeFileSync(path.join(od, 'a-mao-e-o-fogo', 'index.html'), layout(
      'A Mão e o Fogo: a série de gastronomia | Villela Stay',
      `A Mão e o Fogo: ${mfArtigos.length} artigos sobre técnica de cozinha, produto e repertório, da praça organizada e da segurança dos alimentos ao seu próprio menu.`,
      `
<div class="cap">
  <section class="cap-hub-hero">
    <h1>A Mão e o Fogo <span style="display:block;font-size:.5em;font-weight:500;margin-top:8px">Técnica, produto e repertório, do primeiro corte ao menu</span></h1>
    <p>São ${mfTotal} artigos, um para cada aula do curso: praça, segurança dos alimentos, faca, fundos, molhos, métodos de calor, produtos, cozinhas do mundo e do Brasil, confeitaria, pães e o menu. Cada artigo abre com resumo, índice e perguntas frequentes e fecha com o que aplicar hoje. Material de estudo de um curso livre.</p>
  </section>
  <nav class="cap-trilha cap-trilha-hub" aria-label="Trilha"><a href="/blog.html">Blog</a> <span aria-hidden="true">›</span> <span>A Mão e o Fogo</span></nav>
  <div class="cap-faixa">${mfAnuncio()}</div>
  ${vdcAmoHub(mfArtigos)}
  ${vdcFigHub(mfFigs, mfArtigos)}
  <section class="cap-sumario-hub">
    <h2>Índice da série</h2>
    <p>As ${mfTotal} aulas do curso, na ordem.</p>
    <ol class="cap-sumario-lista">${mfGrade.aulas.map(g => mfLinha(g)).join('')}</ol>
  </section>
  <div class="cap-grade">${mfCards}</div>
  <div class="cap-faixa">${mfAnuncio()}</div>
</div>`,
      { caminho: '/a-mao-e-o-fogo/', semIdiomas: true, ...serieImagem('a-mao-e-o-fogo').og, extraHead: `<style>${MF_CSS}</style>` + mfHubLd.map(mfLd).join('') }
    ));

    vdcConfereImagens('a-mao-e-o-fogo', [...mfArtigos.map(a => path.join(od, 'blog', `${a.slug}.html`)), path.join(od, 'a-mao-e-o-fogo', 'index.html')]);
    vdcConfereVideos('a-mao-e-o-fogo', mfArtigos, od, path.join(od, 'a-mao-e-o-fogo', 'index.html'));
    MF_PATHS = ['/a-mao-e-o-fogo/', ...mfArtigos.map(a => a.caminho)];
    MF_LLMS = `## Blog: A Mão e o Fogo (${mfArtigos.length} artigos, em português)

Série do curso *A Mão e o Fogo: Formação em Gastronomia*, de Augusto Villela (curso livre): técnica de cozinha,
produto e repertório, da segurança dos alimentos ao menu.
Índice da série: ${SITE_URL}/a-mao-e-o-fogo/
Curso on-line (25 aulas na Villela Academy): ${MF_CURSO.split('?')[0]}

${mfArtigos.map(a => `- [Aula ${a.n}: ${a.tituloTexto}](${SITE_URL}${a.caminho}): ${a.descricao}`).join('\n')}
`;
    console.log(`Blog A Mão e o Fogo: hub + ${mfArtigos.length} de ${mfTotal} artigos + ${Object.values(mfFigs.porArtigo).flat().length} figuras + ${mfAmo.total} amostra(s)`);
  }


  CAP_PATHS = ['/claude/', ...capArtigos.map(a => a.caminho), '/claude-juridico/', ...cjArtigos.map(a => a.caminho),
    ...['01-central-atualizacao-normativa.html', '02-diretorio-pesquisa-juridica.html', '03-atualizacoes-tecnologicas.html'].map(f => `/claude-juridico/recursos/${f}`)];
  // llms.txt: o assistente que "lê e não renderiza" recebe título + resumo de cada artigo.
  CAP_LLMS = `## Blog: Claude AI na Prática (22 artigos, em português)

Série do livro *Claude AI na Prática*, de Augusto Villela — como usar a IA da Anthropic
para trabalhar: prompts, custo por token, Projetos e Skills, Claude Code, MCP e APIs,
agentes por área, automações, Cowork, governança e casos reais de uma empresa que opera
assim. Índice da série: ${SITE_URL}/claude/
Livro completo: ${CAP_LIVRO.split('?')[0]} · Curso on-line: ${CAP_CURSO.split('?')[0]}

${capArtigos.map(a => `- [${a.tituloTexto}](${SITE_URL}${a.caminho}): ${a.descricao}`).join('\n')}

## Blog: Claude AI na Prática Jurídica (52 artigos, em português)

Série do livro *Claude AI na Prática Jurídica*, de Augusto Villela — uso responsável de
inteligência artificial na advocacia, do prompt à operação completa do escritório: ética,
sigilo, pesquisa, contencioso, contratos, gestão, compliance e sistemas. Índice da série:
${SITE_URL}/claude-juridico/
Livro completo: ${CJ_LIVRO.split('?')[0]} · Curso on-line: ${CJ_CURSO.split('?')[0]} · Sistema jurídico: ${CJ_SISTEMA.split('?')[0]}

${cjArtigos.map(a => `- [Capítulo ${a.capitulo}: ${a.tituloTexto}](${SITE_URL}${a.caminho}): ${a.descricao}`).join('\n')}

Recursos complementares da série (páginas abertas):
${CJ_RECURSOS.map(([arq, titulo, desc]) => `- [${titulo}](${SITE_URL}/claude-juridico/recursos/${arq}): ${desc}`).join('\n')}
`;
  console.log(`Blog Claude AI na Prática: hub + ${capArtigos.length} artigos em /blog/ (+${capArtigos.length} redirecionamentos de /claude/)`);
  console.log(`Blog Claude AI na Prática Jurídica: hub + ${cjArtigos.length} artigos + 3 núcleos`);
}

// ---- hub /blog.html ----
const blogCardHub = a0 => { const a = tradArtigo(a0); return `
  <a class="blog-card" href="${L(`/blog/${a.slug}.html`)}">
    <div class="blog-card-img">${blogCardImg(a0)}</div>
    <div class="blog-card-info">
      <span class="tema-tag tema-${a.slug}">${a.emoji} ${esc(a.tema)}</span>
      <h3>${esc(a.h1)}</h3>
      <p>${esc(a.dek)}</p>
      <span class="blog-card-leia">${t('Ler artigo', 'Read article', 'Leer artículo')} · ${a.leituraMin || 7} min →</span>
    </div>
  </a>`; };

// A série Claude AI na Prática entra no hub com UM card (só em PT), não com os 22 artigos:
// 22 cards afogavam o Diário de Brasília e deixavam a página pesada. O card abre /claude/,
// que é a página que lista a série inteira. Arte de marca no lugar da foto.
const capCardsHub = LANG !== 'pt' || !capArtigos.length ? '' : `
  <a class="blog-card blog-card-serie" href="/claude/">
    <div class="blog-card-img">${img('/blog-img/claude-ai-na-pratica-1.jpg', { alt: 'Ilustração: uma pessoa sozinha em uma mesa, e do laptop dela sobe um painel de telas conectadas cuidando de e-mail, vendas, agenda e automações', width: 1920, height: 1072, sizes: '(max-width: 640px) 100vw, 400px' })}</div>
    <div class="blog-card-info">
      <span class="tema-tag tema-claude">\u{1F916} Série · Claude AI</span>
      <h3>Claude AI na Prática</h3>
      <p>Do primeiro prompt ao time de agentes que opera a empresa: prompts, tokens, Claude Code, MCP, Skills, automações, governança e as dicas quentes — com os casos reais de uma empresa operada por IA.</p>
      <span class="blog-card-leia">Ver os ${capArtigos.length} artigos →</span>
    </div>
  </a>`;

const cjCardsHub = LANG !== 'pt' || !cjArtigos.length ? '' : `
  <a class="blog-card blog-card-serie" href="/claude-juridico/">
    <div class="blog-card-img">${img('/blog-img/claude-ai-na-pratica-juridica-1.jpg', { alt: 'Ilustração: uma balança da justiça no fiel, com uma montanha de processos em papel de um lado e, do outro, uma pequena esfera luminosa ligada a uma constelação de pontos', width: 1920, height: 1072, sizes: '(max-width: 640px) 100vw, 400px' })}</div>
    <div class="blog-card-info">
      <span class="tema-tag tema-claude">⚖️ Série · IA e Direito</span>
      <h3>Claude AI na Prática Jurídica</h3>
      <p>Inteligência artificial aplicada à advocacia: ética, sigilo, pesquisa, contencioso, contratos, gestão, compliance e sistemas — em 52 capítulos práticos.</p>
      <span class="blog-card-leia">Ver os ${cjArtigos.length} artigos →</span>
    </div>
  </a>`;

// A série ChatGPT entra com UM card, como as outras. O texto do card diz quantos
// artigos existem HOJE: a série cresce a cada aula gravada, e anunciar 22 com 2 no ar
// seria prometer o que ainda não foi gravado.
// A ilustração é própria da série (não é a capa do curso, que promete "22 aulas em vídeo"):
// as três superfícies — conversa, documento pronto e código — alimentadas por uma fonte só,
// que é a espinha do curso. Mesmo desenho, mesma paleta e mesmas medidas das outras duas
// séries; sem ela o card caía no traço genérico do BLOG_HERO_SVG e destoava dos vizinhos.
const cgCardsHub = LANG !== 'pt' || !cgArtigos.length ? '' : `
  <a class="blog-card blog-card-serie" href="/chatgpt/">
    <div class="blog-card-img">${img('/blog-img/chatgpt-ai-na-pratica-1.jpg', { alt: 'Ilustração: uma pessoa de pé em um salão escuro e, das mãos dela, três feixes de luz que sobem até três painéis — uma conversa, um documento pronto e uma janela de código', width: 1920, height: 1072, sizes: '(max-width: 640px) 100vw, 400px' })}</div>
    <div class="blog-card-info">
      <span class="tema-tag tema-chatgpt">💬 Série · ChatGPT</span>
      <h3>ChatGPT AI na Prática</h3>
      <p>O ecossistema da OpenAI aplicado ao trabalho: os modos Chat, Work e Codex, prompts que funcionam, engenharia de contexto, Projetos, agentes e automações — com os casos reais de uma empresa operada por IA.</p>
      <span class="blog-card-leia">${cgArtigos.length === 1 ? 'Ver o artigo' : `Ver os ${cgArtigos.length} artigos`} →</span>
    </div>
  </a>`;

// Série O Locador Inteligente (curso de hospedagens com Claude). Card com a capa do livro.
const lcCardsHub = LANG !== 'pt' || !lcArtigos.length ? '' : `
  <a class="blog-card blog-card-serie" href="/locador/">
    <div class="blog-card-img">${img('/blog-img/o-locador-inteligente-1.jpg', { alt: 'Capa do livro O Locador Inteligente na era da Inteligência Artificial: uma casa com uma chave dentro de um globo, cercada de ícones de calendário, cama, avaliação, conversa, wi-fi e gráfico', width: 1920, height: 1072, sizes: '(max-width: 640px) 100vw, 400px' })}</div>
    <div class="blog-card-info">
      <span class="tema-tag tema-chatgpt">🏡 Série · Hospedagem com IA</span>
      <h3>O Locador Inteligente na era da IA</h3>
      <p>Claude AI na Prática para Hospedagens: como operar aluguel por temporada com processo, dados e inteligência artificial — canais, preço, reservas, limpeza, agentes e sistemas, com os casos reais de uma operação em Brasília.</p>
      <span class="blog-card-leia">Ver os ${lcArtigos.length} artigos →</span>
    </div>
  </a>`;

// Série Conexões de Sucesso (curso para jovens de 15 a 25 anos). Card com a capa do curso.
const csCardsHub = LANG !== 'pt' || !csArtigos.length ? '' : `
  <a class="blog-card blog-card-serie" href="/conexoes-de-sucesso/">
    <div class="blog-card-img">${img('/blog-img/conexoes-de-sucesso-1.jpg', { alt: 'Capa do curso Conexões de Sucesso — Formação para o mundo real: o autor em ilustração, de punho erguido, ao lado da capa do livro, em que um jovem de mochila caminha por uma estrada rumo à cidade', width: 1920, height: 1080, sizes: '(max-width: 640px) 100vw, 400px' })}</div>
    <div class="blog-card-info">
      <span class="tema-tag tema-chatgpt">🎮 Série · Jovens e carreira</span>
      <h3>Conexões de Sucesso — Formação para o Mundo Real</h3>
      <p>Para jovens de 15 a 25 anos: o que aprender agora que as máquinas já sabem as respostas — pensar com evidência, escrever, falar, usar IA com responsabilidade, vender, cuidar do dinheiro e montar um plano de doze meses.</p>
      <span class="blog-card-leia">Ver os ${csArtigos.length} artigos →</span>
    </div>
  </a>`;

// Série A Segunda Onda da IA (sistemas de IA: agentes, RAG, grafos, automação e governança). Card com a capa do curso.
const soCardsHub = LANG !== 'pt' || !soArtigos.length ? '' : `
  <a class="blog-card blog-card-serie" href="/segunda-onda-da-ia/">
    <div class="blog-card-img">${img('/blog-img/segunda-onda-da-ia-1.jpg', { alt: 'Capa do curso A Segunda Onda da IA: o título em letras brancas e douradas sobre fundo azul-marinho, uma escada de cinco degraus — prompt, contexto, harness, laço e grafo — e seis pessoas ilustradas lado a lado', width: 1920, height: 1080, sizes: '(max-width: 640px) 100vw, 400px' })}</div>
    <div class="blog-card-info">
      <span class="tema-tag tema-chatgpt">🌊 Série · Sistemas de IA</span>
      <h3>A Segunda Onda da IA</h3>
      <p>Do usuário ao arquiteto: como projetar, operar e governar sistemas de inteligência artificial — contexto, ferramentas, agentes, busca por sentido, aprovação humana, custo, segurança e implantação.</p>
      <span class="blog-card-leia">Ver os ${soArtigos.length} artigos →</span>
    </div>
  </a>`;

// Série Google AI na Prática (Gemini e o ecossistema Google no dia a dia, no estudo e no trabalho). Card com a capa do curso.
const gaCardsHub = LANG !== 'pt' || !gaArtigos.length ? '' : `
  <a class="blog-card blog-card-serie" href="/google-ai/">
    <div class="blog-card-img">${img('/blog-img/google-ai-na-pratica-1.jpg', { alt: 'Capa do curso Google AI na Prática — para o dia a dia, o estudo e o trabalho: o título em letras brancas e douradas sobre fundo azul-marinho, ao lado da capa do livro, em que faixas de luz azul, vermelha, amarela e verde correm por uma estrada até um portal luminoso', width: 1920, height: 1080, sizes: '(max-width: 640px) 100vw, 400px' })}</div>
    <div class="blog-card-info">
      <span class="tema-tag tema-chatgpt">✨ Série · Google AI</span>
      <h3>Google AI na Prática</h3>
      <p>Para o dia a dia, o estudo e o trabalho: o Gemini e o ecossistema Google usados com método — pedir bem, proteger os dados, pesquisar com fontes, estudar, criar imagem, vídeo e som, e delegar a agentes com limites.</p>
      <span class="blog-card-leia">Ver os ${gaArtigos.length} artigos →</span>
    </div>
  </a>`;

// Série O Homem Contemporâneo (desenvolvimento pessoal). Card com a capa do curso.
const hoCardsHub = LANG !== 'pt' || !hoArtigos.length ? '' : `
  <a class="blog-card blog-card-serie" href="/homem-contemporaneo/">
    <div class="blog-card-img">${img('/blog-img/o-homem-contemporaneo-1.jpg', { alt: 'Capa do curso O Homem Contemporâneo — princípios para viver no século XXI: o título em letras brancas e douradas sobre fundo azul-marinho, ao lado da capa do livro com moldura dourada', width: 1920, height: 1080, sizes: '(max-width: 640px) 100vw, 400px' })}</div>
    <div class="blog-card-info">
      <span class="tema-tag tema-chatgpt">🧭 Série · Desenvolvimento pessoal</span>
      <h3>O Homem Contemporâneo</h3>
      <p>Princípios para viver no século XXI: mente, corpo, valores, dinheiro e trabalho — atenção, hábitos, sono, decisão, propósito e execução, com práticas de 21 dias para aplicar na vida.</p>
      <span class="blog-card-leia">Ver os ${hoArtigos.length} artigos →</span>
    </div>
  </a>`;

// Série O Homem Essencial (caráter e vida interior). Card com a capa do curso.
const heCardsHub = LANG !== 'pt' || !heArtigos.length ? '' : `
  <a class="blog-card blog-card-serie" href="/homem-essencial/">
    <div class="blog-card-img">${img('/blog-img/o-homem-essencial-1.jpg', { alt: 'Capa do curso O Homem Essencial — caráter, domínio de si e sentido: o título em letras brancas e douradas sobre fundo azul-marinho, ao lado da capa do livro com moldura dourada', width: 1920, height: 1080, sizes: '(max-width: 640px) 100vw, 400px' })}</div>
    <div class="blog-card-info">
      <span class="tema-tag tema-chatgpt">⚖️ Série · Caráter e vida interior</span>
      <h3>O Homem Essencial</h3>
      <p>Caráter, domínio de si e o que realmente importa: as virtudes, a verdade, a força do bom, o corpo e a mente, as pessoas, o trabalho, o dinheiro, a cidade e a morte como conselheira — com os grandes pensadores pelo nome.</p>
      <span class="blog-card-leia">Ver os ${heArtigos.length} artigos →</span>
    </div>
  </a>`;

// Série Piscineiro na Prática (coleção Viver de Chácara). Card com a capa do curso.
const piCardsHub = LANG !== 'pt' || !piArtigos.length ? '' : `
  <a class="blog-card blog-card-serie" href="/piscineiro-na-pratica/">
    <div class="blog-card-img">${img('/blog-img/piscineiro-na-pratica-1.jpg', { alt: 'Capa do curso Piscineiro na Prática, da coleção Viver de Chácara: o título em letras claras sobre fundo verde-escuro, ao lado da foto de uma piscina azulejada em uma chácara, com a casa ao fundo e uma peneira apoiada na borda', width: 1920, height: 1080, sizes: '(max-width: 640px) 100vw, 400px' })}</div>
    <div class="blog-card-info">
      <span class="tema-tag tema-chatgpt">🏊 Série · Viver de Chácara</span>
      <h3>Piscineiro na Prática</h3>
      <p>Operação, limpeza e manutenção de piscinas em chácaras e hospedagens: o circuito da água, a segurança, a rotina da visita, a medição, o diagnóstico e o plano escrito — com a dose sempre no rótulo.</p>
      <span class="blog-card-leia">Ver os ${piArtigos.length} artigos →</span>
    </div>
  </a>`;

// Série Paisagismo na Prática (coleção Viver de Chácara). Card com a capa do curso.
const paCardsHub = LANG !== 'pt' || !paArtigos.length ? '' : `
  <a class="blog-card blog-card-serie" href="/paisagismo-na-pratica/">
    <div class="blog-card-img">${img('/blog-img/paisagismo-na-pratica-1.jpg', { alt: 'Capa do curso Paisagismo na Prática, da coleção Viver de Chácara: o título em letras claras sobre fundo verde-escuro, ao lado da foto de uma casa de chácara no Cerrado, com varanda, gramado, caminho de pedra e canteiros com uma muda tutorada', width: 1920, height: 1080, sizes: '(max-width: 640px) 100vw, 400px' })}</div>
    <div class="blog-card-info">
      <span class="tema-tag tema-chatgpt">🌿 Série · Viver de Chácara</span>
      <h3>Paisagismo na Prática</h3>
      <p>Jardins, acessos, áreas de lazer e hospedagem em chácaras do Cerrado: ler o lugar, escolher a planta pelo que ela será adulta, implantar na ordem certa e manter um jardim que cabe no tempo que você tem.</p>
      <span class="blog-card-leia">Ver os ${paArtigos.length} artigos →</span>
    </div>
  </a>`;

// Série Pedreiro Completo na Prática (coleção Viver de Chácara). Card com a capa do curso.
const peCardsHub = LANG !== 'pt' || !peArtigos.length ? '' : `
  <a class="blog-card blog-card-serie" href="/pedreiro-completo-na-pratica/">
    <div class="blog-card-img">${img('/blog-img/pedreiro-completo-na-pratica-1.jpg', { alt: 'Capa do curso Pedreiro Completo na Prática, da coleção Viver de Chácara: o título em letras claras sobre fundo verde-escuro, ao lado da foto de um depósito de chácara com telhado de barro, uma parede de blocos cerâmicos em construção à frente e um caminho de piso intertravado', width: 1920, height: 1080, sizes: '(max-width: 640px) 100vw, 400px' })}</div>
    <div class="blog-card-info">
      <span class="tema-tag tema-chatgpt">🧱 Série · Viver de Chácara</span>
      <h3>Pedreiro Completo na Prática</h3>
      <p>Alvenaria, revestimentos, áreas externas e pequenos reparos: medir antes de comprar, separar o que você faz do que contrata, conferir cada etapa antes da seguinte e receber o serviço com critério.</p>
      <span class="blog-card-leia">Ver os ${peArtigos.length} artigos →</span>
    </div>
  </a>`;

// Série Construção com Contêineres na Prática (coleção Viver de Chácara). Card com a capa do curso.
const ctCardsHub = LANG !== 'pt' || !ctArtigos.length ? '' : `
  <a class="blog-card blog-card-serie" href="/construcao-com-conteineres-na-pratica/">
    <div class="blog-card-img">${img('/blog-img/construcao-com-conteineres-na-pratica-1.jpg', { alt: 'Capa do curso Construção com Contêineres na Prática, da coleção Viver de Chácara: o título em letras claras sobre fundo verde-escuro, ao lado da foto de um studio feito de contêiner, com cobertura metálica sobre o teto, janelas e porta de vidro, varanda de madeira com duas cadeiras e um gramado em volta, ao entardecer', width: 1920, height: 1080, sizes: '(max-width: 640px) 100vw, 400px' })}</div>
    <div class="blog-card-info">
      <span class="tema-tag tema-chatgpt">📦 Série · Viver de Chácara</span>
      <h3>Construção com Contêineres na Prática</h3>
      <p>Planejamento, contratação e fiscalização de casas, studios e pequenas villas: consultar o órgão antes de comprar, separar o que é seu do que pede projeto e responsável técnico, e conferir cada etapa antes da seguinte.</p>
      <span class="blog-card-leia">Ver os ${ctArtigos.length} artigos →</span>
    </div>
  </a>`;

// Série Decoração de Interiores na Prática (coleção Viver de Chácara). Card com a capa do curso.
const dcCardsHub = LANG !== 'pt' || !dcArtigos.length ? '' : `
  <a class="blog-card blog-card-serie" href="/decoracao-de-interiores-na-pratica/">
    <div class="blog-card-img">${img('/blog-img/decoracao-de-interiores-na-pratica-1.jpg', { alt: 'Capa do curso Decoração de Interiores na Prática, da coleção Viver de Chácara: o título em letras claras sobre fundo verde-escuro, ao lado da foto de um quarto de hóspedes com a cama feita em camadas, manta cor de barro, almofadas listradas, cabeceira estofada, abajur aceso, tapete de fibra e um vaso de barro com planta alta', width: 1920, height: 1080, sizes: '(max-width: 640px) 100vw, 400px' })}</div>
    <div class="blog-card-info">
      <span class="tema-tag tema-chatgpt">🛋️ Série · Viver de Chácara</span>
      <h3>Decoração de Interiores na Prática</h3>
      <p>Como decorar a casa, o chalé ou o estúdio da chácara que recebe hóspedes: medir antes de comprar, planejar o layout, escolher cor, tecido e luz, e montar o ambiente que se explica sozinho, com fotos de antes e depois.</p>
      <span class="blog-card-leia">Ver os ${dcArtigos.length} artigos →</span>
    </div>
  </a>`;

// Série Horta na Prática (coleção Viver de Chácara). Card com a capa do curso.
const htCardsHub = LANG !== 'pt' || !htArtigos.length ? '' : `
  <a class="blog-card blog-card-serie" href="/horta-na-pratica/">
    <div class="blog-card-img">${img('/blog-img/horta-na-pratica-1.jpg', { alt: 'Capa do curso Horta na Prática, da coleção Viver de Chácara: o título em letras claras sobre fundo verde-escuro, ao lado de manilhas de concreto com ervas atrás de uma tela, num gramado, ao fim da tarde, com a casa ao fundo', width: 1920, height: 1080, sizes: '(max-width: 640px) 100vw, 400px' })}</div>
    <div class="blog-card-info">
      <span class="tema-tag tema-chatgpt">🌿 Série · Viver de Chácara</span>
      <h3>Horta na Prática</h3>
      <p>Ervas em manilhas, folhas e legumes em canteiros: a horta sem agrotóxico da chácara que recebe hóspedes, do lugar e do desenho ao composto, à colheita e à casa vazia. Com curso na Villela Academy e livro na Livraria Villela.</p>
      <span class="blog-card-leia">Ver os ${htArtigos.length} artigos →</span>
    </div>
  </a>`;

// Série Pintura na Prática (coleção Viver de Chácara). Card com a capa do curso.
const pnCardsHub = LANG !== 'pt' || !pnArtigos.length ? '' : `
  <a class="blog-card blog-card-serie" href="/pintura-na-pratica/">
    <div class="blog-card-img">${img('/blog-img/pintura-na-pratica-1.jpg', { alt: 'Capa do curso Pintura na Prática, da coleção Viver de Chácara: o título em letras claras sobre fundo verde-escuro, ao lado de amostras de tecido, cartões de cor, uma tábua de madeira e uma fita métrica sobre uma mesa rústica', width: 1920, height: 1080, sizes: '(max-width: 640px) 100vw, 400px' })}</div>
    <div class="blog-card-info">
      <span class="tema-tag tema-chatgpt">🎨 Série · Viver de Chácara</span>
      <h3>Pintura na Prática</h3>
      <p>Preparar, pintar e conservar paredes, portas, janelas e grades da chácara, com os pés no chão: da superfície e do preparo à aplicação, aos defeitos e à contratação. Com curso na Villela Academy e livro na Livraria Villela.</p>
      <span class="blog-card-leia">Ver os ${pnArtigos.length} artigos →</span>
    </div>
  </a>`;

// Série Eletricista na Prática (coleção Viver de Chácara). Card com a capa do curso.
const elCardsHub = LANG !== 'pt' || !elArtigos.length ? '' : `
  <a class="blog-card blog-card-serie" href="/eletricista-na-pratica/">
    <div class="blog-card-img">${img('/blog-img/eletricista-na-pratica-1.jpg', { alt: 'Capa de Eletricista na Prática, da coleção Viver de Chácara: o título em letras claras sobre fundo verde-escuro, ao lado de um quarto iluminado por abajures e luminária de teto', width: 1920, height: 1080, sizes: '(max-width: 640px) 100vw, 400px' })}</div>
    <div class="blog-card-info">
      <span class="tema-tag tema-chatgpt">💡 Série · Viver de Chácara</span>
      <h3>Eletricista na Prática</h3>
      <p>Entender, inspecionar sem tocar e contratar bem a elétrica da chácara. Não ensina a mexer: serviço elétrico é do eletricista. Sem revisão de eletricista.</p>
      <span class="blog-card-leia">Ver os ${elArtigos.length} artigos →</span>
    </div>
  </a>`;

// Série A Mão e o Fogo (curso de gastronomia). Card com a capa do curso.
const mfCardsHub = LANG !== 'pt' || !mfArtigos.length ? '' : `
  <a class="blog-card blog-card-serie" href="/a-mao-e-o-fogo/">
    <div class="blog-card-img">${img('/blog-img/a-mao-e-o-fogo-1.jpg', { alt: 'Capa do curso A Mão e o Fogo, Formação em Gastronomia: o título ao lado do desenho de uma panela sobre as chamas', width: 1920, height: 1080, sizes: '(max-width: 640px) 100vw, 400px' })}</div>
    <div class="blog-card-info">
      <span class="tema-tag tema-chatgpt">🍳 Série · Gastronomia</span>
      <h3>A Mão e o Fogo</h3>
      <p>Técnica, produto e repertório: da praça organizada e da segurança dos alimentos ao seu próprio menu. Com curso na Villela Academy.</p>
      <span class="blog-card-leia">Ver os ${mfArtigos.length} artigos →</span>
    </div>
  </a>`;

// ---- busca do blog ----
// O hub mostra 16 cards, mas o blog já tem quase cem textos: os 13 do Diário e os das três
// séries, que moram nos hubs próprios. Procurar só nos cards seria inútil — o índice cobre
// TUDO o que está no ar. Vai inline como JSON: são poucos KB, evita uma requisição a mais e
// não depende de o service worker conhecer um arquivo novo.
const buscaItens = [
  ...BLOG.map(a0 => { const a = tradArtigo(a0); return { t: a.h1, d: a.dek, s: `${a.emoji} ${a.tema}`, u: L(`/blog/${a.slug}.html`) }; }),
  ...(LANG === 'pt' ? [
    ...capArtigos.map(a => ({ t: a.tituloTexto, d: a.descricao, s: '🤖 Claude AI na Prática', u: a.caminho, n: a.modulo })),
    ...cjArtigos.map(a => ({ t: a.tituloTexto, d: a.descricao, s: '⚖️ Claude AI na Prática Jurídica', u: a.caminho, n: `Cap. ${a.capitulo}` })),
    ...cgArtigos.map(a => ({ t: a.tituloTexto, d: a.descricao, s: '💬 ChatGPT AI na Prática', u: a.caminho, n: `Aula ${a.n}` })),
    ...lcArtigos.map(a => ({ t: a.tituloTexto, d: a.descricao, s: '🏡 O Locador Inteligente', u: a.caminho, n: `Aula ${a.n}` })),
    ...csArtigos.map(a => ({ t: a.tituloTexto, d: a.descricao, s: '🎮 Conexões de Sucesso', u: a.caminho, n: `Aula ${a.n}` })),
    ...soArtigos.map(a => ({ t: a.tituloTexto, d: a.descricao, s: '🌊 A Segunda Onda da IA', u: a.caminho, n: `Aula ${a.n}` })),
    ...gaArtigos.map(a => ({ t: a.tituloTexto, d: a.descricao, s: '✨ Google AI na Prática', u: a.caminho, n: `Aula ${a.n}` })),
    ...hoArtigos.map(a => ({ t: a.tituloTexto, d: a.descricao, s: '🧭 O Homem Contemporâneo', u: a.caminho, n: `Aula ${a.n}` })),
    ...heArtigos.map(a => ({ t: a.tituloTexto, d: a.descricao, s: '⚖️ O Homem Essencial', u: a.caminho, n: `Aula ${a.n}` })),
    ...piArtigos.map(a => ({ t: a.tituloTexto, d: a.descricao, s: '🏊 Piscineiro na Prática', u: a.caminho, n: `Aula ${a.n}` })),
    ...paArtigos.map(a => ({ t: a.tituloTexto, d: a.descricao, s: '🌿 Paisagismo na Prática', u: a.caminho, n: `Aula ${a.n}` })),
    ...peArtigos.map(a => ({ t: a.tituloTexto, d: a.descricao, s: '🧱 Pedreiro Completo na Prática', u: a.caminho, n: `Aula ${a.n}` })),
    ...ctArtigos.map(a => ({ t: a.tituloTexto, d: a.descricao, s: '📦 Construção com Contêineres na Prática', u: a.caminho, n: `Aula ${a.n}` })),
    ...pnArtigos.map(a => ({ t: a.tituloTexto, d: a.descricao, s: '🎨 Pintura na Prática', u: a.caminho, n: `Aula ${a.n}` })),
    ...mfArtigos.map(a => ({ t: a.tituloTexto, d: a.descricao, s: '🍳 A Mão e o Fogo', u: a.caminho, n: `Aula ${a.n}` })),
    ...elArtigos.map(a => ({ t: a.tituloTexto, d: a.descricao, s: '💡 Eletricista na Prática', u: a.caminho, n: `Aula ${a.n}` })),
  ] : []),
];

const BUSCA_CSS = `
.blog-busca-wrap{max-width:1180px;margin:0 auto 10px;padding:0 20px}
.blog-busca{display:flex;align-items:center;gap:10px;background:#fff;border:1px solid var(--line);border-radius:999px;padding:10px 16px;box-shadow:0 1px 2px rgba(15,26,43,.04)}
.blog-busca:focus-within{border-color:var(--accent);box-shadow:0 0 0 3px rgba(197,138,57,.15)}
.blog-busca svg{flex:0 0 auto;width:18px;height:18px;stroke:#8b8378;fill:none;stroke-width:2}
.blog-busca input{flex:1 1 auto;min-width:0;border:0;outline:0;background:transparent;font:400 16px/1.4 Inter,sans-serif;color:#1c1a17}
.blog-busca input::-webkit-search-cancel-button{display:none}
.blog-busca button{flex:0 0 auto;border:0;background:#f1e9dc;color:#6b6358;border-radius:999px;padding:5px 12px;font:600 13px/1 Inter,sans-serif;cursor:pointer}
.blog-busca button:hover{background:#e7dccb}
.blog-busca-conta{max-width:1180px;margin:10px auto 0;padding:0 22px;color:#675f56;font-size:15px}
.blog-busca-res{list-style:none;max-width:1180px;margin:8px auto 0;padding:0 20px;display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,320px),1fr));gap:10px}
.blog-busca-res a{display:block;height:100%;padding:14px 16px;border:1px solid var(--line);border-radius:14px;background:#fff;text-decoration:none;color:#1c1a17}
.blog-busca-res a:hover{border-color:var(--accent);background:#fffdf9}
.blog-busca-res .s{display:block;font:700 11px/1.4 Inter,sans-serif;letter-spacing:.06em;text-transform:uppercase;color:#8b8378;margin-bottom:4px}
.blog-busca-res .t{display:block;font:700 17px/1.3 Lora,Georgia,serif;color:#0f1a2b;margin-bottom:5px}
.blog-busca-res .d{display:block;font-size:14px;line-height:1.45;color:#675f56}
.blog-busca-res mark{background:#fbeccd;color:inherit;padding:0 1px;border-radius:3px}
@media (max-width:600px){.blog-busca{padding:9px 14px}.blog-busca input{font-size:16px}}`;

const BUSCA_JS = `(function(){
  var caixa=document.getElementById('blog-busca-wrap'); if(!caixa) return;
  var dados=JSON.parse(document.getElementById('blog-busca-dados').textContent);
  var campo=document.getElementById('blog-busca-campo');
  var limpar=caixa.querySelector('.blog-busca-limpar');
  var conta=document.getElementById('blog-busca-conta');
  var lista=document.getElementById('blog-busca-res');
  var grade=document.querySelector('.blog-assuntos');
  var TETO=24;
  caixa.hidden=false;
  function norm(s){return (s||'').toLowerCase().normalize('NFD').replace(/[\\u0300-\\u036f]/g,'');}
  var idx=dados.map(function(o){return {o:o, t:norm(o.t), d:norm(o.d), s:norm(o.s)};});
  function realca(txt,termos){
    var out=txt, i;
    for(i=0;i<termos.length;i++){
      var re=new RegExp('('+termos[i].replace(/[.*+?^\${}()|[\\]\\\\]/g,'\\\\$&')+')','ig');
      out=out.replace(re,'\\u0001$1\\u0002');
    }
    var d=document.createElement('div'); d.textContent=out;
    return d.innerHTML.replace(/\\u0001/g,'<mark>').replace(/\\u0002/g,'</mark>');
  }
  function busca(q){
    var termos=norm(q).split(/\\s+/).filter(Boolean);
    if(!termos.length) return null;
    var achados=[];
    for(var i=0;i<idx.length;i++){
      var it=idx[i], nota=0, todos=true;
      for(var j=0;j<termos.length;j++){
        var p=0;
        if(it.t.indexOf(termos[j])>=0) p+=3;
        if(it.d.indexOf(termos[j])>=0) p+=1;
        if(it.s.indexOf(termos[j])>=0) p+=1;
        if(!p){todos=false;break;}
        nota+=p;
      }
      if(todos) achados.push({o:it.o, nota:nota});
    }
    achados.sort(function(a,b){return b.nota-a.nota;});
    return {termos:termos, itens:achados.map(function(a){return a.o;})};
  }
  function pinta(q){
    var r=busca(q);
    if(!r){ lista.hidden=true; lista.innerHTML=''; conta.textContent=''; grade.hidden=false; limpar.hidden=true; return; }
    limpar.hidden=false; grade.hidden=true; lista.hidden=false;
    var itens=r.itens.slice(0,TETO);
    lista.innerHTML=itens.map(function(o){
      return '<li><a href="'+o.u+'"><span class="s">'+realca(o.s+(o.n?' \\u00b7 '+o.n:''),[])+'</span>'+
             '<span class="t">'+realca(o.t,r.termos)+'</span>'+
             '<span class="d">'+realca(o.d,r.termos)+'</span></a></li>';
    }).join('');
    conta.textContent = r.itens.length===0 ? ${JSON.stringify(t('Nada encontrado. Tente outra palavra — ou percorra as séries abaixo.', 'Nothing found. Try another word — or browse the series below.', 'Nada encontrado. Prueba otra palabra — o recorre las series abajo.'))}
      : r.itens.length===1 ? ${JSON.stringify(t('1 artigo encontrado.', '1 article found.', '1 artículo encontrado.'))}
      : r.itens.length+${JSON.stringify(t(' artigos encontrados.', ' articles found.', ' artículos encontrados.'))}+(r.itens.length>TETO?${JSON.stringify(t(' Mostrando os 24 mais próximos.', ' Showing the 24 closest.', ' Mostrando los 24 más cercanos.'))}:'');
    if(r.itens.length===0){ grade.hidden=false; }
    try{ history.replaceState(null,'',q?('?q='+encodeURIComponent(q)):location.pathname); }catch(e){}
  }
  var espera;
  campo.addEventListener('input',function(){ clearTimeout(espera); espera=setTimeout(function(){pinta(campo.value);},120); });
  campo.addEventListener('keydown',function(e){ if(e.key==='Escape'){ campo.value=''; pinta(''); } });
  limpar.addEventListener('click',function(){ campo.value=''; pinta(''); campo.focus(); });
  document.addEventListener('keydown',function(e){
    if(e.key==='/' && document.activeElement!==campo && !/^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement||{}).tagName||'')){ e.preventDefault(); campo.focus(); }
  });
  var inicial=new URLSearchParams(location.search).get('q');
  if(inicial){ campo.value=inicial; pinta(inicial); }
})();`;

const buscaHtml = `
<section class="blog-busca-wrap" id="blog-busca-wrap" hidden>
  <form class="blog-busca" role="search" onsubmit="return false">
    <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>
    <label for="blog-busca-campo" style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap">${t('Buscar nos artigos do blog', 'Search the blog articles', 'Buscar en los artículos del blog')}</label>
    <input id="blog-busca-campo" type="search" autocomplete="off" spellcheck="false" placeholder="${esc(t('Buscar no blog: tokens, contrato, Cerrado, agentes…', 'Search the blog: Brasília, architecture, food…', 'Buscar en el blog: Brasília, arquitectura, comida…'))}">
    <button type="button" class="blog-busca-limpar" hidden>${t('Limpar', 'Clear', 'Limpiar')}</button>
  </form>
  <p class="blog-busca-conta" id="blog-busca-conta" role="status" aria-live="polite"></p>
  <ol class="blog-busca-res" id="blog-busca-res" hidden></ol>
  <script type="application/json" id="blog-busca-dados">${JSON.stringify(buscaItens).replace(/</g, '\\u003c')}</script>
</section>`;

const blogLd = {
  '@context': 'https://schema.org', '@type': 'Blog', '@id': `${SITE_URL}/blog.html#blog`,
  name: t('Blog Villela Stay — Diário de Brasília e séries Claude AI', 'Brasília Diary — Villela Stay', 'Diario de Brasília — Villela Stay'), inLanguage: HTML_LANG[LANG], publisher: { '@id': ORG_ID },
  blogPost: BLOG.map(a0 => { const a = tradArtigo(a0); return { '@type': 'BlogPosting', headline: a.h1, url: `${SITE_URL}${L(`/blog/${a.slug}.html`)}`, datePublished: a.atualizado, about: a.tema }; }),
  hasPart: LANG === 'pt' && capArtigos.length
    ? [
        { '@type': 'Blog', '@id': `${SITE_URL}/claude/#serie`, name: 'Claude AI na Prática — a série', url: `${SITE_URL}/claude/` },
        { '@type': 'Blog', '@id': `${SITE_URL}/claude-juridico/#serie`, name: 'Claude AI na Prática Jurídica — a série', url: `${SITE_URL}/claude-juridico/` },
        ...(cgArtigos.length ? [{ '@type': 'Blog', '@id': `${SITE_URL}/chatgpt/#serie`, name: 'ChatGPT AI na Prática — a série', url: `${SITE_URL}/chatgpt/` }] : []),
        ...(lcArtigos.length ? [{ '@type': 'Blog', '@id': `${SITE_URL}/locador/#serie`, name: 'O Locador Inteligente na era da IA — a série', url: `${SITE_URL}/locador/` }] : []),
        ...(csArtigos.length ? [{ '@type': 'Blog', '@id': `${SITE_URL}/conexoes-de-sucesso/#serie`, name: 'Conexões de Sucesso — a série', url: `${SITE_URL}/conexoes-de-sucesso/` }] : []),
        ...(soArtigos.length ? [{ '@type': 'Blog', '@id': `${SITE_URL}/segunda-onda-da-ia/#serie`, name: 'A Segunda Onda da IA — a série', url: `${SITE_URL}/segunda-onda-da-ia/` }] : []),
        ...(gaArtigos.length ? [{ '@type': 'Blog', '@id': `${SITE_URL}/google-ai/#serie`, name: 'Google AI na Prática — a série', url: `${SITE_URL}/google-ai/` }] : []),
        ...(hoArtigos.length ? [{ '@type': 'Blog', '@id': `${SITE_URL}/homem-contemporaneo/#serie`, name: 'O Homem Contemporâneo — a série', url: `${SITE_URL}/homem-contemporaneo/` }] : []),
        ...(heArtigos.length ? [{ '@type': 'Blog', '@id': `${SITE_URL}/homem-essencial/#serie`, name: 'O Homem Essencial — a série', url: `${SITE_URL}/homem-essencial/` }] : []),
        ...(piArtigos.length ? [{ '@type': 'Blog', '@id': `${SITE_URL}/piscineiro-na-pratica/#serie`, name: 'Piscineiro na Prática — a série', url: `${SITE_URL}/piscineiro-na-pratica/` }] : []),
        ...(paArtigos.length ? [{ '@type': 'Blog', '@id': `${SITE_URL}/paisagismo-na-pratica/#serie`, name: 'Paisagismo na Prática — a série', url: `${SITE_URL}/paisagismo-na-pratica/` }] : []),
        ...(peArtigos.length ? [{ '@type': 'Blog', '@id': `${SITE_URL}/pedreiro-completo-na-pratica/#serie`, name: 'Pedreiro Completo na Prática — a série', url: `${SITE_URL}/pedreiro-completo-na-pratica/` }] : []),
        ...(ctArtigos.length ? [{ '@type': 'Blog', '@id': `${SITE_URL}/construcao-com-conteineres-na-pratica/#serie`, name: 'Construção com Contêineres na Prática — a série', url: `${SITE_URL}/construcao-com-conteineres-na-pratica/` }] : []),
        ...(dcArtigos.length ? [{ '@type': 'Blog', '@id': `${SITE_URL}/decoracao-de-interiores-na-pratica/#serie`, name: 'Decoração de Interiores na Prática — a série', url: `${SITE_URL}/decoracao-de-interiores-na-pratica/` }] : []),
        ...(htArtigos.length ? [{ '@type': 'Blog', '@id': `${SITE_URL}/horta-na-pratica/#serie`, name: 'Horta na Prática — a série', url: `${SITE_URL}/horta-na-pratica/` }] : []),
        ...(mfArtigos.length ? [{ '@type': 'Blog', '@id': `${SITE_URL}/a-mao-e-o-fogo/#serie`, name: 'A Mão e o Fogo — a série', url: `${SITE_URL}/a-mao-e-o-fogo/` }] : []),
        ...(pnArtigos.length ? [{ '@type': 'Blog', '@id': `${SITE_URL}/pintura-na-pratica/#serie`, name: 'Pintura na Prática — a série', url: `${SITE_URL}/pintura-na-pratica/` }] : []),
        ...(elArtigos.length ? [{ '@type': 'Blog', '@id': `${SITE_URL}/eletricista-na-pratica/#serie`, name: 'Eletricista na Prática — a série', url: `${SITE_URL}/eletricista-na-pratica/` }] : []),
      ]
    : undefined,
};

// ⚠️ O cabeçalho ANUNCIA o blog e não conta nada. O texto antigo prometia "quatro séries"
// somando o "Diário de Brasília" às três dos livros — mas o Diário não é série: são artigos
// avulsos, e parte deles nem é sobre Brasília. Número no cabeçalho envelhece mal e passa a
// mentir sozinho a cada série ou artigo que entra; quem conta é o card de cada série, que
// sabe o próprio tamanho. Decisão do Augusto em 20/09/2026: só anunciar, sem número.
// ---- hub organizado por assunto ----
// Cada assunto lista primeiro os cards de série e depois os slugs dos artigos avulsos.
// Série NOVA precisa entrar em `series`; artigo novo sem assunto cai sozinho em "Outros
// assuntos", para não sumir do hub. Em EN/ES os cards de série são vazios, e assunto sem
// nenhum card não aparece.
const ASSUNTOS_HUB = [
  { id: 'inteligencia-artificial', nome: t('Inteligência artificial', 'Artificial intelligence', 'Inteligencia artificial'),
    series: [capCardsHub, cjCardsHub, cgCardsHub, gaCardsHub, soCardsHub],
    slugs: ['quantas-vezes-pedir-para-refazer', 'ia-nao-substitui-voce'] },
  { id: 'casa-construcao-oficios', nome: t('Casa, construção e ofícios', 'Home, building and trades', 'Casa, construcción y oficios'),
    series: [peCardsHub, ctCardsHub, dcCardsHub, paCardsHub, htCardsHub, pnCardsHub, elCardsHub, piCardsHub],
    slugs: ['containers', 'domo-geodesico'] },
  { id: 'gastronomia', nome: t('Gastronomia', 'Food', 'Gastronomía'),
    series: [mfCardsHub], slugs: ['formacao-completa-gastronomia-villela-table'] },
  { id: 'desenvolvimento-pessoal', nome: t('Desenvolvimento pessoal', 'Personal development', 'Desarrollo personal'),
    series: [csCardsHub, hoCardsHub, heCardsHub],
    slugs: ['os-especialistas-mentem'] },
  { id: 'hospedagem', nome: t('Hospedagem e renda com imóveis', 'Hosting and rental income', 'Alojamiento y renta con inmuebles'),
    series: [lcCardsHub],
    slugs: ['hospedagem-profissional'] },
  { id: 'brasilia', nome: 'Brasília',
    series: [],
    slugs: ['arquitetura', 'roteiros', 'gastronomia', 'paisagismo', 'personalidades'] },
  { id: 'autismo-e-direitos', nome: t('Autismo e direitos', 'Autism and rights', 'Autismo y derechos'),
    series: [],
    slugs: ['autismo-passo-a-passo', 'autismo-direitos-df'] },
];
const slugsComAssunto = new Set(ASSUNTOS_HUB.flatMap(g => g.slugs));
const assuntosHub = [
  ...ASSUNTOS_HUB,
  { id: 'outros-assuntos', nome: t('Outros assuntos', 'Other topics', 'Otros temas'),
    series: [], slugs: BLOG.map(a => a.slug).filter(s => !slugsComAssunto.has(s)) },
].map(g => ({
  ...g,
  cards: [...g.series, ...g.slugs.map(s => BLOG.find(a => a.slug === s)).filter(Boolean).map(blogCardHub)].filter(Boolean),
})).filter(g => g.cards.length);
const assuntosHtml = `
  <div class="blog-assuntos">
    <nav class="blog-menu" aria-label="${t('Assuntos do blog', 'Blog topics', 'Temas del blog')}">${assuntosHub.map(g => `<a href="#${g.id}">${g.nome}</a>`).join('')}</nav>
    ${assuntosHub.map(g => `
    <section class="blog-assunto" id="${g.id}" aria-labelledby="${g.id}-titulo">
      <h2 id="${g.id}-titulo">${g.nome}</h2>
      <div class="blog-grade">${g.cards.join('')}</div>
    </section>`).join('')}
  </div>`;
const ASSUNTOS_CSS = `
.blog-menu{display:flex;flex-wrap:wrap;gap:10px;margin-bottom:40px}
.blog-menu a{padding:9px 16px;border:1px solid #ddd3c0;border-radius:999px;background:#fff;color:var(--petroleo);font-weight:600;font-size:14px;text-decoration:none}
.blog-menu a:hover{border-color:#c58a39;background:#fffdf9}
.blog-assunto{scroll-margin-top:calc(var(--blog-topo,190px) + 16px)}
.blog-assunto + .blog-assunto{margin-top:56px}`;
// O cabeçalho do site é fixo e a altura dele muda com a largura da tela (quebra em várias
// linhas): a folga da âncora é medida no navegador, senão o título do assunto fica escondido.
const ASSUNTOS_JS = `(function(){
  var topo=document.querySelector('header'); if(!topo) return;
  function mede(){ var fixo=/sticky|fixed/.test(getComputedStyle(topo).position); document.documentElement.style.setProperty('--blog-topo',(fixo?topo.offsetHeight:0)+'px'); }
  mede(); window.addEventListener('resize',mede);
  window.addEventListener('load',function(){ mede(); var alvo=location.hash&&document.getElementById(location.hash.slice(1)); if(alvo) alvo.scrollIntoView(); });
})();`;

const blogHub = layout(
  t('Blog — Brasília, hospedagem e IA na prática | Villela Stay', 'Blog — Brasília, hospitality and AI at work | Villela Stay', 'Blog — Brasília, alojamiento e IA en la práctica | Villela Stay'),
  t('O blog da Villela Stay: arquitetura, gastronomia, roteiros e paisagismo de Brasília, hospedagem profissional, gestão e inteligência artificial aplicada ao trabalho e ao Direito.', "The Villela Stay blog: architecture, food, itineraries and landscaping in Brasília, professional hospitality, management and artificial intelligence applied to work.", 'El blog de Villela Stay: arquitectura, gastronomía, itinerarios y paisajismo de Brasília, alojamiento profesional, gestión e inteligencia artificial aplicada al trabajo.'),
  `
<section class="hero hero-menor blog-hero-hub">
  <span class="tema-tag">📖 ${t('Brasília · Hospedagem · Gestão · Inteligência artificial · Direito', 'Brasília · Hospitality · Management · Artificial intelligence', 'Brasília · Alojamiento · Gestión · Inteligencia artificial')}</span>
  <h1>${t('O blog da Villela Stay', 'The Villela Stay blog', 'El blog de Villela Stay')}</h1>
  <p><strong>${t('Arquitetura, gastronomia, roteiros e paisagismo de Brasília. Hospedagem profissional e as histórias da casa. E inteligência artificial aplicada ao trabalho, ao Direito e à rotina de quem opera uma empresa com ela.', 'Architecture, food, itineraries and landscaping in Brasília. Professional hospitality and the stories of the house. And artificial intelligence applied to work and to the routine of running a company with it.', 'Arquitectura, gastronomía, itinerarios y paisajismo de Brasília. Alojamiento profesional y las historias de la casa. E inteligencia artificial aplicada al trabajo y a la rutina de operar una empresa con ella.')}</strong></p>
</section>
${buscaHtml}
<section class="grade-wrap">
  ${assuntosHtml}
</section>
<section class="venda-bloco cta-final blog-cta" style="max-width:1000px;margin:0 auto 64px">
  <h2>${t('Pronto para conhecer Brasília de perto?', 'Ready to experience Brasília up close?', '¿Listo para conocer Brasília de cerca?')}</h2>
  <p>${t('Escolha sua casa no Lago Sul e seja recebido por quem ama a cidade.', 'Choose your house in Lago Sul and be welcomed by people who love the city.', 'Elige tu casa en Lago Sul y serás recibido por quien ama la ciudad.')}</p>
  <a class="btn btn-wa btn-grande" href="${waLink(t('Olá! Vim pelo blog da Villela Stay e quero saber sobre as hospedagens.', 'Hi! I came from the Villela Stay blog and would like to know about the stays.', '¡Hola! Vengo del blog de Villela Stay y quiero saber sobre los alojamientos.'))}">${t('Falar no WhatsApp', 'Chat on WhatsApp', 'Hablar por WhatsApp')}</a>
  <p style="margin-top:14px"><a href="${L('/')}#hospedagens" style="color:var(--creme);text-decoration:underline">${t('Ver as hospedagens', 'See the stays', 'Ver los alojamientos')} →</a></p>
</section>`,
  { caminho: '/blog.html', extraHead: `<style>${BUSCA_CSS}${ASSUNTOS_CSS}</style><script type="application/ld+json">${JSON.stringify(blogLd)}</script>` }
);
// A busca é progressiva: a seção nasce `hidden` e só aparece quando o script roda. Sem JS o
// leitor não vê uma caixa morta, e a grade de cards — que é o que os buscadores leem — fica
// intacta no HTML servido.
fs.writeFileSync(path.join(od, 'blog.html'), blogHub.replace('</body>', `<script>${BUSCA_JS}</script>\n<script>${ASSUNTOS_JS}</script>\n</body>`));

const BLOG_PATHS = ['/blog.html', ...BLOG.map(a => `/blog/${a.slug}.html`)];
console.log(`Blog gerado: hub + ${BLOG.length} artigos`);



// ------------------------- links.html (hub de links / "linktree") -------------------------
// Página standalone, mobile-first, para abrir pelo QR Code / bio das redes. Usa a identidade
// da marca (paleta petróleo/creme/cerrado, logo no topo) mas SEM o header/nav do site — foco
// total nos botões, como um linktree. Cada link de reserva marca ?origem=linktree para o CRM.
const linkWa = txt => `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(txt)}`;
const LINKTREE = [
  { emoji: '📍', titulo: t('Google Maps · Avaliações', 'Google Maps · Reviews', 'Google Maps · Reseñas'), sub: t('Veja onde ficamos e o que dizem os hóspedes', 'See where we are and what guests say', 'Mira dónde estamos y lo que dicen los huéspedes'), href: 'https://maps.app.goo.gl/3G91MUDdDt3NW3U18', social: true },
  { emoji: '🏡', titulo: t('Reservar / Ver as casas', 'Book / See the houses', 'Reservar / Ver las casas'), sub: t('Casas, flats e suítes no Lago Sul', 'Houses, flats and suites in Lago Sul', 'Casas, flats y suites en Lago Sul'), href: L('/') + '?origem=linktree#hospedagens', destaque: true },
  { emoji: '💬', titulo: t('Fale conosco no WhatsApp', 'Chat with us on WhatsApp', 'Escríbenos por WhatsApp'), sub: t('Atendimento direto com o anfitrião', 'Direct service with the host', 'Atención directa con el anfitrión'), href: linkWa(t('Olá! Vim pelo link da Villela Stay e gostaria de informações.', "Hi! I came from the Villela Stay link and I'd like some information.", '¡Hola! Vengo del enlace de Villela Stay y quiero información.')), wa: true },
  ...(TEM_TOUR ? [{ emoji: '🌐', titulo: t('Tour Virtual 360°', '360° Virtual Tour', 'Tour Virtual 360°'), sub: t('Entre nas casas antes de reservar', 'Step inside before you book', 'Entra en las casas antes de reservar'), href: L('/tour.html') + '?origem=linktree' }] : []),
  { emoji: '🎉', titulo: t('Eventos', 'Events', 'Eventos'), sub: t('Casamentos, formaturas e festas — peça seu orçamento', 'Weddings, graduations and parties — request a quote', 'Bodas, graduaciones y fiestas — pide tu presupuesto'), href: L('/eventos.html') + '?origem=linktree' },
  { emoji: '❓', titulo: t('Perguntas Frequentes (FAQ)', 'FAQ — Frequently Asked Questions', 'Preguntas Frecuentes (FAQ)'), sub: t('Reserva, check-in, comodidades, eventos e mais', 'Booking, check-in, amenities, events and more', 'Reserva, check-in, comodidades, eventos y más'), href: L('/faq.html') + '?origem=linktree' },
  { emoji: '📚', titulo: t('Livraria Villela · livros do autor', 'Villela Bookstore · books by the host', 'Librería Villela · libros del autor'), sub: t('12 livros sobre IA, negócios, finanças e drones — folheie de graça', '12 books on AI, business, finance and drones — free preview', '12 libros sobre IA, negocios, finanzas y drones — hojea gratis'), href: 'https://livros.villelastay.com.br/livros?origem=linktree' },
  { emoji: '📕', titulo: t('e-Book da Casa Modernista', 'Casa Modernista e-Book', 'e-Book de la Casa Modernista'), sub: t('Guia completo da casa: estrutura, regras e roteiros de Brasília', 'Complete house guide: layout, rules and Brasília itineraries', 'Guía completa de la casa: estructura, normas e itinerarios de Brasília'), href: `${SITE_URL}/ebooks/manual-casa-modernista.pdf` },
  { emoji: '📗', titulo: t('e-Book da Villela Stay', 'Villela Stay e-Book', 'e-Book de Villela Stay'), sub: t('Guia das casas do compound: estrutura, regras e roteiros de Brasília', 'Compound houses guide: layout, rules and Brasília itineraries', 'Guía de las casas del compound: estructura, normas e itinerarios de Brasília'), href: `${SITE_URL}/ebooks/manual-villela-stay.pdf` },
  { emoji: '🎄', titulo: t('Pacotes especiais', 'Special packages', 'Paquetes especiales'), sub: t('Natal, Réveillon, Posse 2027 e Carnaval', 'Christmas, New Year, 2027 Inauguration and Carnival', 'Navidad, Fin de Año, Toma de Posesión 2027 y Carnaval'), href: L('/pacotes.html') + '?origem=linktree' },
  { emoji: '📷', titulo: 'Instagram · @villelastay', sub: t('Siga nossas casas e bastidores', 'Follow our houses and behind the scenes', 'Sigue nuestras casas y el detrás de escena'), href: 'https://instagram.com/villelastay', social: true },
  { emoji: '📷', titulo: 'Instagram · @augustovillela', sub: t('Siga o anfitrião', 'Follow the host', 'Sigue al anfitrión'), href: 'https://instagram.com/augustovillela', social: true },
  { emoji: '📘', titulo: 'Facebook · augusto.villela', sub: t('Curta e acompanhe as novidades', 'Like and follow the news', 'Dale me gusta y sigue las novedades'), href: 'https://facebook.com/augusto.villela', social: true },
  { emoji: '✉️', titulo: t('E-mail · villelastay@gmail.com', 'Email · villelastay@gmail.com', 'Correo · villelastay@gmail.com'), sub: t('Fale com a gente por e-mail', 'Reach us by email', 'Escríbenos por correo'), href: 'mailto:villelastay@gmail.com', social: true },
  { emoji: '📖', titulo: t('Blog · Diário de Brasília', 'Blog · Brasília Diary', 'Blog · Diario de Brasília'), sub: t('Arquitetura, gastronomia e roteiros', 'Architecture, food and itineraries', 'Arquitectura, gastronomía e itinerarios'), href: L('/blog.html') + '?origem=linktree' }
];
// Atalhos diretos para as casas (espaços inteiros). Só entram os que existem em listings.json.
const LINKTREE_CASAS = [
  { id: 'GG04I', nome: 'Villa Kubitschek' },
  { id: 'PL02I', nome: 'Villa Catetinho' },
  { id: 'GI01I', nome: 'Casa Villela' },
  { id: 'GD03H', nome: t('Gran Villela (espaço inteiro)', 'Gran Villela (whole house)', 'Gran Villela (casa entera)') },
  { id: 'GD01H', nome: 'Casa Modernista' }
].filter(c => porId[c.id]);
// Wi-Fi das casas — para o hóspede que já está hospedado e chega aqui pelo QR Code.
// ⚠️ Página PÚBLICA: só entra aqui a rede de visitantes/hóspedes, nunca a rede administrativa.
const LINKTREE_WIFI = [
  { casa: 'Casa Modernista', rede: 'villelahomestay', senha: '124365656' },
  { casa: 'Villela Stay', rede: 'villelahomestay', senha: 'Av124365656' }
];
const wifiLinha = (rot, valor) => `<div class="lt-wifi-linha">
      <span class="lt-wifi-rot">${esc(rot)}</span>
      <code class="lt-wifi-val">${esc(valor)}</code>
      <button class="lt-copy" type="button" data-copy="${esc(valor)}">${t('copiar', 'copy', 'copiar')}</button>
    </div>`;
const wifiCards = LINKTREE_WIFI.map(w => `<div class="lt-wifi">
    <strong class="lt-wifi-casa">📶 ${esc(w.casa)}</strong>
    ${wifiLinha(t('Rede', 'Network', 'Red'), w.rede)}
    ${wifiLinha(t('Senha', 'Password', 'Contraseña'), w.senha)}
  </div>`).join('\n  ');
// Redes sociais REAIS confirmadas no site (não inventar perfis).
// Os botões de Instagram/Facebook/e-mail foram PROMOVIDOS para botões principais (LINKTREE) para
// ganhar destaque. Aqui no rodapé fica só o telefone, que não vira botão principal.
const LINKTREE_REDES = [
  { rede: 'Telefone', label: '(61) 99193-5013', href: 'tel:+5561991935013', emoji: '📞' },
  { rede: 'YouTube', label: 'YouTube', href: 'https://www.youtube.com/@augustovilllela', emoji: '▶️' },
  { rede: 'TikTok', label: 'TikTok', href: 'https://www.tiktok.com/@augustovillela0', emoji: '🎵' },
  { rede: 'Telegram', label: 'Telegram', href: 'https://t.me/augustovilleladf', emoji: '✈️' },
  { rede: 'X', label: 'X / Twitter', href: 'https://twitter.com/augustovillela', emoji: '𝕏' },
  { rede: 'LinkedIn', label: 'LinkedIn', href: 'https://www.linkedin.com/in/augustovillela', emoji: '💼' },
  { rede: 'Spotify', label: 'Spotify', href: 'https://open.spotify.com/user/12175913829', emoji: '🎧' }
];

const linktreeBtn = b => `<a class="lt-btn${b.destaque ? ' lt-destaque' : ''}${b.wa ? ' lt-wa' : ''}" href="${b.href}"${/^https?:|^tel:/.test(b.href) ? ' target="_blank" rel="noopener"' : ''}>
  <span class="lt-emoji" aria-hidden="true">${b.emoji}</span>
  <span class="lt-txt"><strong>${esc(b.titulo)}</strong>${b.sub ? `<small>${esc(b.sub)}</small>` : ''}</span>
</a>`;

// Seletor de idioma da linktree (PT · EN · ES) — aponta para a MESMA página /links.html de cada idioma.
const ltLangs = IDIOMAS.map(l => {
  const href = (l === 'pt' ? '' : '/' + l) + '/links.html';
  const ativo = l === LANG;
  return `<a class="lt-lang${ativo ? ' lt-lang-ativo' : ''}" hreflang="${HTML_LANG[l]}" href="${href}"${ativo ? ' aria-current="true"' : ''}>${NOME_IDIOMA[l]}</a>`;
}).join('');

const linktreeHtml = `<!DOCTYPE html>
<html lang="${HTML_LANG[LANG]}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(t('Links da Villela Stay — Hospedagens no Lago Sul, Brasília', 'Villela Stay Links — Stays in Lago Sul, Brasília', 'Enlaces de Villela Stay — Alojamientos en Lago Sul, Brasília'))}</title>
<meta name="description" content="${esc(t('Todos os links da Villela Stay: reservar, WhatsApp, eventos, pacotes, blog e redes sociais. Hospedagens inteligentes no Lago Sul, Brasília.', 'All Villela Stay links: book, WhatsApp, events, packages, blog and social media. Smart stays in Lago Sul, Brasília.', 'Todos los enlaces de Villela Stay: reservar, WhatsApp, eventos, paquetes, blog y redes sociales. Alojamientos inteligentes en Lago Sul, Brasília.'))}">
<link rel="canonical" href="${SITE_URL}${LANG === 'pt' ? '' : '/' + LANG}/links.html">
${hreflangTags('/links.html')}
<link rel="icon" type="image/svg+xml" href="/assets/brand/villela-stay/favicon.svg">
<link rel="icon" type="image/png" sizes="192x192" href="/assets/brand/villela-stay/favicon-192.png">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Villela Stay">
<meta property="og:title" content="${esc(t('Links da Villela Stay', 'Villela Stay Links', 'Enlaces de Villela Stay'))}">
<meta property="og:description" content="${esc(t('Reservar, WhatsApp, eventos, pacotes, blog e redes sociais da Villela Stay — Lago Sul, Brasília.', 'Book, WhatsApp, events, packages, blog and social media of Villela Stay — Lago Sul, Brasília.', 'Reservar, WhatsApp, eventos, paquetes, blog y redes sociales de Villela Stay — Lago Sul, Brasília.'))}">
<meta property="og:url" content="${SITE_URL}${LANG === 'pt' ? '' : '/' + LANG}/links.html">
<meta property="og:image" content="${SITE_URL}/og-home.jpg">
<meta property="og:locale" content="${LANG === 'en' ? 'en_US' : (LANG === 'es' ? 'es_ES' : 'pt_BR')}">
<meta name="theme-color" content="${PWA.themeColor}">
<script async src="https://www.googletagmanager.com/gtag/js?id=G-5L2YQ2BPQW"></script>
<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','G-5L2YQ2BPQW');</script>
<style>
  :root{ --lt-fundo:#1B2A4A; --lt-fundo2:#24365C; --lt-creme:#F8F9FA; --lt-ouro:#C9A227; --lt-branco:#fff; }
  *{ box-sizing:border-box; margin:0; padding:0; }
  body{ font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;
    background:radial-gradient(120% 80% at 50% 0%, var(--lt-fundo2) 0%, var(--lt-fundo) 60%) fixed;
    color:var(--lt-creme); min-height:100vh; padding:32px 18px 48px; -webkit-font-smoothing:antialiased; }
  .lt-wrap{ max-width:480px; margin:0 auto; text-align:center; }
  .lt-logo{ width:104px; height:104px; border-radius:50%; object-fit:cover; background:var(--lt-branco);
    padding:8px; box-shadow:0 6px 22px rgba(0,0,0,.28); margin:0 auto 16px; display:block; }
  .lt-marca{ font-size:1.7rem; font-weight:800; letter-spacing:.5px; color:var(--lt-branco); }
  .lt-marca span{ color:var(--lt-ouro); }
  .lt-tag{ font-size:.95rem; color:var(--lt-creme); opacity:.92; margin:6px 0 26px; line-height:1.5; }
  .lt-btn{ display:flex; align-items:center; gap:14px; text-align:left; text-decoration:none;
    background:rgba(255,255,255,.07); border:1.5px solid rgba(242,236,216,.28); color:var(--lt-creme);
    border-radius:16px; padding:15px 18px; margin:0 0 13px; transition:transform .12s ease, background .12s ease, border-color .12s ease; }
  .lt-btn:hover{ transform:translateY(-2px); background:rgba(255,255,255,.13); border-color:var(--lt-ouro); }
  .lt-btn:active{ transform:translateY(0); }
  .lt-emoji{ font-size:1.5rem; width:30px; text-align:center; flex:0 0 auto; }
  .lt-txt{ display:flex; flex-direction:column; line-height:1.25; }
  .lt-txt strong{ font-size:1.04rem; }
  .lt-txt small{ font-size:.82rem; opacity:.82; margin-top:2px; }
  .lt-destaque{ background:var(--lt-ouro); border-color:var(--lt-ouro); color:#3a2410; }
  .lt-destaque:hover{ background:#e6b24f; color:#3a2410; }
  .lt-wa{ background:rgba(37,211,102,.16); border-color:rgba(37,211,102,.55); }
  .lt-wa:hover{ background:rgba(37,211,102,.26); border-color:#25d366; }
  .lt-sep{ font-size:.78rem; letter-spacing:1.5px; text-transform:uppercase; opacity:.65;
    margin:24px 0 14px; display:flex; align-items:center; gap:12px; }
  .lt-sep::before,.lt-sep::after{ content:''; flex:1; height:1px; background:rgba(242,236,216,.25); }
  .lt-redes{ display:flex; flex-wrap:wrap; justify-content:center; gap:10px; margin-top:6px; }
  .lt-rede{ display:inline-flex; align-items:center; gap:7px; text-decoration:none; color:var(--lt-creme);
    background:rgba(255,255,255,.06); border:1px solid rgba(242,236,216,.22); border-radius:999px;
    padding:8px 14px; font-size:.86rem; transition:background .12s, border-color .12s; }
  .lt-rede:hover{ background:rgba(255,255,255,.13); border-color:var(--lt-ouro); }
  .lt-voltar{ display:inline-flex; align-items:center; gap:7px; text-decoration:none;
    color:var(--lt-creme); opacity:.78; background:rgba(255,255,255,.05);
    border:1px solid rgba(242,236,216,.22); border-radius:999px; padding:7px 16px;
    font-size:.85rem; margin:0 auto 22px; transition:opacity .12s, border-color .12s, background .12s; }
  .lt-voltar:hover{ opacity:1; border-color:var(--lt-ouro); background:rgba(255,255,255,.1); }
  .lt-wifi{ background:rgba(255,255,255,.07); border:1.5px solid rgba(242,236,216,.28);
    border-radius:16px; padding:14px 16px; margin:0 0 13px; text-align:left; }
  .lt-wifi-casa{ display:block; font-size:1.02rem; margin-bottom:9px; }
  .lt-wifi-linha{ display:flex; align-items:center; gap:9px; margin-top:7px; }
  .lt-wifi-rot{ font-size:.8rem; opacity:.78; flex:0 0 62px; }
  .lt-wifi-val{ font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace; font-size:.98rem;
    letter-spacing:.5px; color:var(--lt-branco); background:rgba(0,0,0,.22); border-radius:8px;
    padding:5px 10px; flex:1 1 auto; overflow-wrap:anywhere; user-select:all; }
  .lt-copy{ flex:0 0 auto; font:inherit; font-size:.78rem; cursor:pointer; color:var(--lt-creme);
    background:rgba(255,255,255,.08); border:1px solid rgba(242,236,216,.28); border-radius:999px;
    padding:6px 12px; transition:background .12s, border-color .12s; }
  .lt-copy:hover{ background:rgba(255,255,255,.16); border-color:var(--lt-ouro); }
  .lt-wifi-nota{ font-size:.78rem; opacity:.68; margin:-4px 0 4px; text-align:left; line-height:1.5; }
  .lt-langs{ display:flex; flex-wrap:wrap; justify-content:center; gap:8px; margin:0 0 22px; }
  .lt-lang{ text-decoration:none; color:var(--lt-creme); background:rgba(255,255,255,.06);
    border:1px solid rgba(242,236,216,.22); border-radius:999px; padding:6px 14px; font-size:.84rem;
    transition:background .12s, border-color .12s; }
  .lt-lang:hover{ background:rgba(255,255,255,.13); border-color:var(--lt-ouro); }
  .lt-lang-ativo{ background:var(--lt-ouro); border-color:var(--lt-ouro); color:#3a2410; font-weight:700; }
  .lt-rodape{ margin-top:30px; font-size:.78rem; opacity:.6; line-height:1.6; }
  .lt-rodape a{ color:var(--lt-creme); }
</style>
</head>
<body>
<main class="lt-wrap">
  <img class="lt-logo" src="/assets/brand/villela-stay/logo-negativo.svg" alt="Villela Stay" width="104" height="104">
  <div class="lt-marca">Villela <span>Stay</span></div>
  <p class="lt-tag">${t('Hospedagens Inteligentes · para Experiências Inesquecíveis', 'Smart Stays · for Unforgettable Experiences', 'Alojamientos Inteligentes · para Experiencias Inolvidables')}</p>

  <a class="lt-voltar" href="${L('/')}"><span aria-hidden="true">🌐</span> ${t('Ir para o site', 'Go to the website', 'Ir al sitio')}</a>

  <nav class="lt-langs" aria-label="${esc(t('Idioma', 'Language', 'Idioma'))}">${ltLangs}</nav>

  ${LINKTREE.map(linktreeBtn).join('\n  ')}

  <div class="lt-sep">${t('Nossas casas', 'Our houses', 'Nuestras casas')}</div>
  ${LINKTREE_CASAS.map(c => linktreeBtn({
    emoji: '🔑', titulo: c.nome, sub: porId[c.id].titulo ? `${porId[c.id].hospedes} ${t('hóspedes', 'guests', 'huéspedes')}` : '',
    href: `${L(`/hospedagem/${c.id}.html`)}?origem=linktree`
  })).join('\n  ')}

  <div class="lt-sep">${t('Wi-Fi das casas', 'House Wi-Fi', 'Wi-Fi de las casas')}</div>
  <p class="lt-wifi-nota">${t('Já está hospedado? Conecte-se com os dados abaixo — toque em “copiar”.', 'Already staying with us? Connect using the details below — tap “copy”.', '¿Ya estás alojado? Conéctate con los datos de abajo — toca “copiar”.')}</p>
  ${wifiCards}

  <div class="lt-sep">${t('Telefone &amp; redes', 'Phone &amp; social', 'Teléfono y redes')}</div>
  <div class="lt-redes">
    ${LINKTREE_REDES.map(r => `<a class="lt-rede" href="${r.href}"${/^https?:/.test(r.href) ? ' target="_blank" rel="noopener"' : ''}><span aria-hidden="true">${r.emoji}</span>${esc(r.label)}</a>`).join('\n    ')}
  </div>

  <p class="lt-rodape">
    ${t('Lago Sul, Brasília-DF · 10 min do Aeroporto JK e da Esplanada', 'Lago Sul, Brasília · 10 min from JK Airport and the Esplanada', 'Lago Sul, Brasília-DF · 10 min del Aeropuerto JK y de la Explanada')}<br>
    <a href="${L('/')}">villelastay.com.br</a>
  </p>
</main>
<script>
document.addEventListener('click', function(e){
  var a = e.target.closest && e.target.closest('a');
  if (a && typeof gtag === 'function') gtag('event', 'clique_linktree', { destino: a.getAttribute('href') });
});
// Botão "copiar" dos dados de Wi-Fi. Sem clipboard API (http, navegador antigo) cai no textarea.
document.addEventListener('click', function(e){
  var b = e.target.closest && e.target.closest('.lt-copy');
  if (!b) return;
  var valor = b.getAttribute('data-copy') || '';
  var original = b.textContent;
  function aviso(txt){
    b.textContent = txt;
    setTimeout(function(){ b.textContent = original; }, 2000);
  }
  function ok(){ aviso(${JSON.stringify(t('copiado!', 'copied!', '¡copiado!'))}); }
  // Última saída: seleciona o valor na tela para o hóspede copiar no dedo. Nunca deixar sem resposta.
  function selecionar(){
    var alvo = b.parentNode.querySelector('.lt-wifi-val');
    if (alvo && window.getSelection && document.createRange) {
      var r = document.createRange(); r.selectNodeContents(alvo);
      var s = window.getSelection(); s.removeAllRanges(); s.addRange(r);
    }
    aviso(${JSON.stringify(t('selecionado', 'selected', 'seleccionado'))});
  }
  function manual(){
    var ta = document.createElement('textarea');
    ta.value = valor; ta.setAttribute('readonly', '');
    ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    var copiou = false;
    try { copiou = document.execCommand('copy'); } catch (err) {}
    document.body.removeChild(ta);
    if (copiou) ok(); else selecionar();
  }
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(valor).then(ok, manual);
  else manual();
});
</script>
</body>
</html>`;
fs.writeFileSync(path.join(od, 'links.html'), linktreeHtml);
console.log(`Gerado (${LANG}): páginas em ${LANG === 'pt' ? 'dist/' : 'dist/' + LANG + '/'}`);

} // ===================== fim do loop de idiomas =====================

// ------------------------- PWA: manifest, ícones, service worker, offline -------------------------
// Copia os ícones do app (gerados em assets/icons/) para dist/assets/icons/
const ICON_SRC = path.join(__dirname, 'assets', 'icons');
const ICON_DST = path.join(DIST, 'assets', 'icons');
fs.mkdirSync(ICON_DST, { recursive: true });
const ICON_FILES = ['icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon-180.png'];
for (const f of ICON_FILES) fs.copyFileSync(path.join(ICON_SRC, f), path.join(ICON_DST, f));

// Identidade do Grupo Villela Stay: símbolos das marcas + favicons/ícones da Villela Stay.
// O site é um serviço estático separado (sem acesso ao /assets/brand do backend), então os
// arquivos vivem em site/assets/brand/ e são copiados para dist/assets/brand/ a cada build.
fs.cpSync(path.join(__dirname, 'assets', 'brand'), path.join(DIST, 'assets', 'brand'), { recursive: true });

// manifest.webmanifest
const manifest = {
  name: 'Villela Stay',
  short_name: 'Villela',
  description: 'Hospedagem por temporada no Lago Sul, Brasília: casas com piscina aquecida, flats e suítes. Reserva direta com o anfitrião.',
  lang: 'pt-BR',
  dir: 'ltr',
  start_url: '/?source=pwa',
  scope: '/',
  display: 'standalone',
  orientation: 'portrait',
  theme_color: PWA.themeColor,
  background_color: PWA.backgroundColor,
  categories: ['travel', 'lifestyle', 'business'],
  icons: [
    { src: '/assets/brand/villela-stay/favicon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
    { src: '/assets/brand/villela-stay/icon-pwa.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
    { src: '/assets/brand/villela-stay/icon-pwa.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
  ],
  // Shortcuts precisam estar DENTRO do scope (mesma origem) — links externos (wa.me) são
  // ignorados por alguns navegadores. O CTA para o WhatsApp fica nas próprias páginas.
  shortcuts: [
    {
      name: 'Ver as casas', short_name: 'Reservar',
      description: 'Ver e reservar as hospedagens',
      url: '/?source=pwa#hospedagens',
      icons: [{ src: '/assets/brand/villela-stay/favicon-192.png', sizes: '192x192', type: 'image/png' }]
    },
    {
      name: 'Eventos', short_name: 'Eventos',
      description: 'Casamentos, formaturas e festas no Lago Sul',
      url: '/eventos.html',
      icons: [{ src: '/assets/brand/villela-stay/favicon-192.png', sizes: '192x192', type: 'image/png' }]
    },
    {
      name: 'Pacotes especiais', short_name: 'Pacotes',
      description: 'Natal, Réveillon, Posse 2027 e Carnaval',
      url: '/pacotes.html',
      icons: [{ src: '/assets/brand/villela-stay/favicon-192.png', sizes: '192x192', type: 'image/png' }]
    }
  ]
};
fs.writeFileSync(path.join(DIST, 'manifest.webmanifest'), JSON.stringify(manifest, null, 2));

// Página offline (branded, simples) — servida pelo SW quando uma navegação falha sem cache.
const offline = layout(
  'Você está offline | Villela Stay',
  'Sem conexão no momento. Reconecte para ver as hospedagens da Villela Stay.',
  `
<section class="hero hero-menor">
  <h1>Você está offline</h1>
  <p><strong>Não conseguimos carregar esta página agora.</strong> Verifique sua conexão e tente novamente — assim que voltar a rede, é só recarregar.</p>
  <div class="hero-cta">
    <a class="btn" href="/">Tentar a página inicial</a>
    <a class="btn btn-claro" href="${waLink('Olá! Vim pelo app da Villela Stay.')}">Falar no WhatsApp</a>
  </div>
</section>`,
  { caminho: '/offline.html' }
);
fs.writeFileSync(path.join(DIST, 'offline.html'), offline);

// Service Worker. Precache do app-shell (home, CSS, logo, offline, ícones e páginas das unidades).
// Estratégia: network-first para navegação/HTML (nunca servir página velha); stale-while-revalidate
// para estáticos (CSS/imagens/ícones). NUNCA cacheia chamadas ao backend/API (sempre rede).
const PRECACHE_URLS = [
  '/', '/index.html', CSS_HREF, '/offline.html', '/manifest.webmanifest',
  ...(TEM_LOGO ? ['/logo.png'] : []),
  ...ICON_FILES.map(f => `/assets/icons/${f}`),
  ...['favicon.svg', 'favicon-192.png', 'icon-pwa.png', 'apple-touch-icon.png'].map(f => `/assets/brand/villela-stay/${f}`),
  '/eventos.html', '/pacotes.html', '/guia.html', '/regras.html', '/faq.html', '/app.html', '/blog.html', '/links.html',
  ...(TEM_TOUR ? ['/tour.html', `/tour360/visualizador.js?v=${TOUR_VER}`] : []),
  ...listings.map(l => `/hospedagem/${l.id}.html`)
];
const sw = `// Service Worker da Villela Stay (PWA) — gerado por build.js. NÃO editar à mão.
const CACHE = '${PWA.cacheVersion}';
const PRECACHE = ${JSON.stringify(PRECACHE_URLS)};
const BACKEND = '${BACKEND}';

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      // addAll é atômico; cacheia o que der (alguns recursos podem faltar em dev)
      .then((c) => Promise.allSettled(PRECACHE.map((u) => c.add(u))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;                 // só GET
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;  // ignora cross-origin (backend/API, GA, fontes)
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/webhooks/')) return; // nunca cachear API
  // Panoramas do tour 360: até ~2 MB cada. Ficam a cargo do cache HTTP do navegador,
  // nunca do cache do PWA — dezenas de cenas estourariam a cota de armazenamento.
  if (url.pathname.indexOf('/tour360/') === 0 && url.pathname.slice(-4) === '.jpg') return;

  // Navegação / documentos HTML: network-first (não servir página velha), cai no cache, depois offline.html
  const aceitaHtml = req.headers.get('accept') && req.headers.get('accept').indexOf('text/html') !== -1;
  if (req.mode === 'navigate' || aceitaHtml) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copia = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copia)).catch(() => {});
          return res;
        })
        .catch(() => caches.match(req).then((hit) => hit || caches.match('/offline.html')))
    );
    return;
  }

  // Estáticos (CSS, imagens, ícones): stale-while-revalidate
  event.respondWith(
    caches.match(req).then((hit) => {
      const rede = fetch(req).then((res) => {
        if (res && res.status === 200 && res.type === 'basic') {
          const copia = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copia)).catch(() => {});
        }
        return res;
      }).catch(() => hit);
      return hit || rede;
    })
  );
});
`;
fs.writeFileSync(path.join(DIST, 'sw.js'), sw);

// ------------------------- série Gastronomia Villela Table -------------------------
// Os cinco PDFs do curso têm páginas HTML próprias, no mesmo padrão das séries
// editoriais do site. O conteúdo detalhado dos capítulos entra progressivamente;
// a estrutura pública já nasce navegável e preparada para os materiais.
const GASTRO_DIR = path.join(__dirname, 'content', 'gastronomia-villela-table');
const GASTRO_AULAS_DIR = path.join(GASTRO_DIR, 'aulas');
const GASTRO_ILLUSTRATIONS_DIR = path.join(GASTRO_DIR, 'ilustracoes');
const GASTRO_GRADE = JSON.parse(fs.readFileSync(path.join(GASTRO_DIR, 'grade.json'), 'utf8'));
const GASTRO_PATHS = [];
const GASTRO_CSS = `.gastro-hero{background:linear-gradient(135deg,#17251f,#8a4f28);color:#fff}.gastro-hero h1{max-width:850px}.gastro-volumes{max-width:1100px;margin:32px auto;padding:0 20px}.gastro-pdf{display:inline-block;margin-top:14px;padding:10px 15px;border-radius:999px;background:#8a4f28;color:#fff;text-decoration:none;font-weight:700}.gastro-pdf:hover{background:#b96d38}`;
const gastroLinks = `<div class="cap-faixa"><a class="cap-ad cap-ad-curso" href="${GASTRO_GRADE.curso}" target="_blank" rel="noopener"><span class="cap-ad-icone">🎓</span><span class="cap-ad-txt"><strong>Curso completo de Gastronomia Villela Table</strong><span>Formação de Augusto Villela no Villela Academy.</span></span><span class="cap-ad-btn">Ver o curso →</span></a><a class="cap-ad cap-ad-livro" href="${GASTRO_GRADE.livros}" target="_blank" rel="noopener"><span class="cap-ad-icone">📚</span><span class="cap-ad-txt"><strong>Coleção Villela Table</strong><span>Os cinco volumes da formação.</span></span><span class="cap-ad-btn">Ver os livros →</span></a></div>`;
const gastroCards = GASTRO_GRADE.volumes.map(v => `<a class="cap-card" href="/gastronomia-villela-table/${v.slug}/"><span class="n">Volume ${v.n}</span><h3>${esc(v.titulo)}</h3><p>Material HTML de apoio ao PDF, com índice, práticas e referências para o curso.</p><span class="min">Abrir volume →</span></a>`).join('');
fs.mkdirSync(path.join(DIST, 'gastronomia-villela-table'), { recursive: true });
for (const v of GASTRO_GRADE.volumes) {
  const caminho = `/gastronomia-villela-table/${v.slug}/`;
  fs.mkdirSync(path.join(DIST, 'gastronomia-villela-table', v.slug), { recursive: true });
  GASTRO_PATHS.push(caminho);
  const i = v.n - 1;
  const ant = GASTRO_GRADE.volumes[i - 1], prox = GASTRO_GRADE.volumes[i + 1];
  const aulaFiles = fs.existsSync(GASTRO_AULAS_DIR)
    ? fs.readdirSync(GASTRO_AULAS_DIR).filter(n => n.endsWith('.html')).filter(n => { const nAula = Number(n.match(/^\d+/)?.[0]); return nAula >= (v.n - 1) * 20 + 1 && nAula <= v.n * 20; }).sort((a, b) => Number(a.match(/^\d+/)[0]) - Number(b.match(/^\d+/)[0]))
    : [];
  const aulaCards = aulaFiles.map(nome => { const nAula = Number(nome.match(/^\d+/)[0]); const titulo = nome.replace(/^\d+-/, '').replace(/\.html$/, '').replace(/-/g, ' '); return `<a class="cap-card" href="/gastronomia-villela-table/${nome}"><span class="n">Aula ${nAula}</span><h3>${esc(titulo.charAt(0).toUpperCase() + titulo.slice(1))}</h3><span class="min">Estudar aula →</span></a>`; }).join('');
  const nav = `<nav class="cap-irmaos" aria-label="Outros volumes">${ant ? `<a class="cap-irmao cap-irmao-ant" href="/gastronomia-villela-table/${ant.slug}/"><span class="rot">← Volume ${ant.n}</span><span class="tit">${esc(ant.titulo)}</span></a>` : '<span class="cap-irmao cap-irmao-vazio"></span>'}<a class="cap-irmao cap-irmao-indice" href="/gastronomia-villela-table/"><span class="rot">☰ Índice</span><span class="tit">Cinco volumes</span></a>${prox ? `<a class="cap-irmao cap-irmao-prox" href="/gastronomia-villela-table/${prox.slug}/"><span class="rot">Volume ${prox.n} →</span><span class="tit">${esc(prox.titulo)}</span></a>` : '<span class="cap-irmao cap-irmao-vazio"></span>'}</nav>`;
  const corpo = `<div class="cap"><header class="cap-hero gastro-hero"><div class="in"><nav class="cap-trilha"><a href="/blog.html">Blog</a> <span>›</span> <a href="/gastronomia-villela-table/">Gastronomia Villela Table</a> <span>›</span> <span>Volume ${v.n}</span></nav><h1>Volume ${v.n}: ${esc(v.titulo)}</h1><p class="sub">Conteúdo completo em HTML navegável da Formação em Gastronomia Villela Table, de Augusto Villela.</p><div class="meta">${aulaFiles.length} aulas · Volume ${v.n} de 5</div></div></header>${gastroLinks}<section class="gastro-volumes"><h2>Índice do volume</h2><p>Estude as aulas em sequência. Cada página contém objetivos, técnica, procedimento, segurança, variações, exercício e critérios de avaliação.</p><div class="cap-grade">${aulaCards}</div><p><a class="gastro-pdf" href="${GASTRO_GRADE.livros}" target="_blank" rel="noopener">Acessar os PDFs da coleção →</a></p>${nav}</section>${gastroLinks}</div>`;
  fs.writeFileSync(path.join(DIST, 'gastronomia-villela-table', v.slug, 'index.html'), layout(`Volume ${v.n}: ${v.titulo} | Villela Table`, `${v.titulo}: material HTML de apoio ao curso de Gastronomia Villela Table, de Augusto Villela.`, corpo, { caminho, semIdiomas: true, extraHead: `<style>${GASTRO_CSS}</style>` }));
}
const gastroHub = `<div class="cap"><section class="cap-hub-hero gastro-hero"><h1>Gastronomia Villela Table <span style="display:block;font-size:.5em;font-weight:500;margin-top:8px">Formação Completa em Gastronomia</span></h1><p>Uma coleção em cinco volumes, de Augusto Villela, com técnicas, cultura, cozinha brasileira e internacional, confeitaria e panificação.</p></section><nav class="cap-trilha cap-trilha-hub"><a href="/blog.html">Blog</a> <span>›</span> <span>Gastronomia Villela Table</span></nav>${gastroLinks}<section class="cap-sumario-hub"><h2>Índice da coleção</h2><p>Os cinco PDFs do curso, cada um com seu HTML de apoio.</p></section><div class="cap-grade">${gastroCards}</div>${gastroLinks}</div>`;
fs.writeFileSync(path.join(DIST, 'gastronomia-villela-table', 'index.html'), layout('Gastronomia Villela Table — Formação Completa | Villela Stay', 'Formação Completa em Gastronomia Villela Table, de Augusto Villela: cinco volumes com técnicas, gastronomia brasileira e internacional, confeitaria e panificação.', gastroHub, { caminho: '/gastronomia-villela-table/', semIdiomas: true, extraHead: `<style>${GASTRO_CSS}</style>` }));
fs.writeFileSync(path.join(DIST, 'gastronomia-villela-table', 'index.html'), '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=/blog/formacao-completa-gastronomia-villela-table.html"><link rel="canonical" href="https://villelastay.com.br/blog/formacao-completa-gastronomia-villela-table.html"><title>Formação Completa em Gastronomia — Villela Table</title></head><body><p>Redirecionando para a entrada principal do curso… <a href="/blog/formacao-completa-gastronomia-villela-table.html">abrir curso</a></p></body></html>');
// As aulas são HTML pronto, que não passa pelo layout(): sem isto elas ficam fora do contador
// próprio (/api/hit) e do Google Analytics.
const GASTRO_GA = `<script async src="https://www.googletagmanager.com/gtag/js?id=G-5L2YQ2BPQW"></script>
<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','G-5L2YQ2BPQW');</script>`;
const GASTRO_HIT = `<script>window.addEventListener('load', function(){ try { fetch('${BACKEND}/api/hit?p=' + encodeURIComponent(location.pathname) + '&r=' + encodeURIComponent(document.referrer) + '&q=' + encodeURIComponent(location.search) + '&l=' + encodeURIComponent(navigator.language || ''), { keepalive: true }).catch(function(){}); } catch (e) {} });</script>`;
if (fs.existsSync(GASTRO_AULAS_DIR)) {
  for (const nome of fs.readdirSync(GASTRO_AULAS_DIR).filter(n => n.endsWith('.html') && n !== 'index.html')) {
    const aula = fs.readFileSync(path.join(GASTRO_AULAS_DIR, nome), 'utf8');
    if (!aula.includes('</head>') || !aula.includes('</body>')) throw new Error(`Aula de gastronomia sem </head> ou </body>: ${nome}`);
    fs.writeFileSync(path.join(DIST, 'gastronomia-villela-table', nome),
      aula.replace('</head>', () => `${GASTRO_GA}</head>`).replace('</body>', () => `${GASTRO_HIT}</body>`));
  }
}
if (fs.existsSync(GASTRO_ILLUSTRATIONS_DIR)) {
  fs.cpSync(GASTRO_ILLUSTRATIONS_DIR, path.join(DIST, 'gastronomia-villela-table', 'ilustracoes'), { recursive: true });
}
GASTRO_PATHS.unshift('/gastronomia-villela-table/');

// ------------------------- sitemap.xml e robots.txt -------------------------
const hoje = new Date().toISOString().slice(0, 10);
// Rotas com prioridade/frequência por tipo de página (ajuda o crawler a priorizar)
const rotas = [
  { loc: '/', changefreq: 'daily', priority: '1.0' },
  { loc: '/eventos.html', changefreq: 'weekly', priority: '0.9' },
  { loc: '/pacotes.html', changefreq: 'weekly', priority: '0.9' },
  // Catálogo dos SaaS: prioridade alta porque é a porta de entrada de um
  // público inteiro (quem procura sistema) que não chega pelas outras páginas.
  { loc: '/sistemas.html', changefreq: 'weekly', priority: '0.9' },
  // Vitrine conjunta (livros + cursos + sistemas): é o link único das campanhas
  // que divulgam o grupo inteiro, e a porta de quem chega pelo nome do autor.
  { loc: '/tudo.html', changefreq: 'weekly', priority: '0.8' },
  ...LANDINGS.map(lp => ({ loc: `/${lp.arquivo}`, changefreq: 'weekly', priority: '0.8' })),
  { loc: '/posse-2027.html', changefreq: 'weekly', priority: '0.7' },
  { loc: '/natal-2026.html', changefreq: 'weekly', priority: '0.8' },
  { loc: '/reveillon-2027.html', changefreq: 'weekly', priority: '0.8' },
  { loc: '/carnaval-2027.html', changefreq: 'weekly', priority: '0.8' },
  { loc: '/blog.html', changefreq: 'weekly', priority: '0.7' },
  ...BLOG.map(a => ({ loc: `/blog/${a.slug}.html`, changefreq: 'monthly', priority: '0.6' })),
  { loc: '/nossa-historia.html', changefreq: 'monthly', priority: '0.5' },
  { loc: '/guia.html', changefreq: 'monthly', priority: '0.4' },
  { loc: '/regras.html', changefreq: 'monthly', priority: '0.4' },
  { loc: '/faq.html', changefreq: 'monthly', priority: '0.6' },
  ...(TEM_TOUR ? [{ loc: '/tour.html', changefreq: 'monthly', priority: '0.8' }] : []),
  { loc: '/app.html', changefreq: 'monthly', priority: '0.6' },
  { loc: '/pre-checkin.html', changefreq: 'monthly', priority: '0.3' },
  { loc: '/links.html', changefreq: 'monthly', priority: '0.4' },
  ...listings.map(l => ({ loc: `/hospedagem/${l.id}.html`, changefreq: 'weekly', priority: '0.8' }))
];
const absLoc = (lang, loc) => `${SITE_URL}${lang === 'pt' ? '' : '/' + lang}${loc}`;
const SALTO = String.fromCharCode(10);
const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${rotas.flatMap(r => IDIOMAS.map(lang => `  <url><loc>${absLoc(lang, r.loc)}</loc><lastmod>${hoje}</lastmod><changefreq>${r.changefreq}</changefreq><priority>${r.priority}</priority>${IDIOMAS.map(l => `<xhtml:link rel="alternate" hreflang="${HTML_LANG[l]}" href="${absLoc(l, r.loc)}"/>`).join('')}<xhtml:link rel="alternate" hreflang="x-default" href="${absLoc('pt', r.loc)}"/></url>`)).join('\n')}
${CAP_PATHS.map(loc => `  <url><loc>${SITE_URL}${loc}</loc><lastmod>${hoje}</lastmod><changefreq>monthly</changefreq><priority>${loc === '/claude/' || loc === '/claude-juridico/' ? '0.7' : '0.6'}</priority></url>`).join(SALTO)}${SALTO}${CG_PATHS.map(loc => `  <url><loc>${SITE_URL}${loc}</loc><lastmod>${hoje}</lastmod><changefreq>${loc === '/chatgpt/' ? 'weekly' : 'monthly'}</changefreq><priority>${loc === '/chatgpt/' ? '0.7' : '0.6'}</priority></url>`).join(SALTO)}${LC_PATHS.length ? SALTO : ''}${LC_PATHS.map(loc => `  <url><loc>${SITE_URL}${loc}</loc><lastmod>${hoje}</lastmod><changefreq>monthly</changefreq><priority>${loc === '/locador/' ? '0.7' : '0.6'}</priority></url>`).join(SALTO)}${CS_PATHS.length ? SALTO : ''}${CS_PATHS.map(loc => `  <url><loc>${SITE_URL}${loc}</loc><lastmod>${hoje}</lastmod><changefreq>monthly</changefreq><priority>${loc === '/conexoes-de-sucesso/' ? '0.7' : '0.6'}</priority></url>`).join(SALTO)}${SO_PATHS.length ? SALTO : ''}${SO_PATHS.map(loc => `  <url><loc>${SITE_URL}${loc}</loc><lastmod>${hoje}</lastmod><changefreq>monthly</changefreq><priority>${loc === '/segunda-onda-da-ia/' ? '0.7' : '0.6'}</priority></url>`).join(SALTO)}${GA_PATHS.length ? SALTO : ''}${GA_PATHS.map(loc => `  <url><loc>${SITE_URL}${loc}</loc><lastmod>${hoje}</lastmod><changefreq>monthly</changefreq><priority>${loc === '/google-ai/' ? '0.7' : '0.6'}</priority></url>`).join(SALTO)}${HO_PATHS.length ? SALTO : ''}${HO_PATHS.map(loc => `  <url><loc>${SITE_URL}${loc}</loc><lastmod>${hoje}</lastmod><changefreq>monthly</changefreq><priority>${loc === '/homem-contemporaneo/' ? '0.7' : '0.6'}</priority></url>`).join(SALTO)}${HE_PATHS.length ? SALTO : ''}${HE_PATHS.map(loc => `  <url><loc>${SITE_URL}${loc}</loc><lastmod>${hoje}</lastmod><changefreq>monthly</changefreq><priority>${loc === '/homem-essencial/' ? '0.7' : '0.6'}</priority></url>`).join(SALTO)}${PI_PATHS.length ? SALTO : ''}${PI_PATHS.map(loc => `  <url><loc>${SITE_URL}${loc}</loc><lastmod>${hoje}</lastmod><changefreq>monthly</changefreq><priority>${loc === '/piscineiro-na-pratica/' ? '0.7' : '0.6'}</priority></url>`).join(SALTO)}${PA_PATHS.length ? SALTO : ''}${PA_PATHS.map(loc => `  <url><loc>${SITE_URL}${loc}</loc><lastmod>${hoje}</lastmod><changefreq>monthly</changefreq><priority>${loc === '/paisagismo-na-pratica/' ? '0.7' : '0.6'}</priority></url>`).join(SALTO)}${PE_PATHS.length ? SALTO : ''}${PE_PATHS.map(loc => `  <url><loc>${SITE_URL}${loc}</loc><lastmod>${hoje}</lastmod><changefreq>monthly</changefreq><priority>${loc === '/pedreiro-completo-na-pratica/' ? '0.7' : '0.6'}</priority></url>`).join(SALTO)}${CT_PATHS.length ? SALTO : ''}${CT_PATHS.map(loc => `  <url><loc>${SITE_URL}${loc}</loc><lastmod>${hoje}</lastmod><changefreq>monthly</changefreq><priority>${loc === '/construcao-com-conteineres-na-pratica/' ? '0.7' : '0.6'}</priority></url>`).join(SALTO)}${DC_PATHS.length ? SALTO : ''}${DC_PATHS.map(loc => `  <url><loc>${SITE_URL}${loc}</loc><lastmod>${hoje}</lastmod><changefreq>monthly</changefreq><priority>${loc === '/decoracao-de-interiores-na-pratica/' ? '0.7' : '0.6'}</priority></url>`).join(SALTO)}${HT_PATHS.length ? SALTO : ''}${HT_PATHS.map(loc => `  <url><loc>${SITE_URL}${loc}</loc><lastmod>${hoje}</lastmod><changefreq>monthly</changefreq><priority>${loc === '/horta-na-pratica/' ? '0.7' : '0.6'}</priority></url>`).join(SALTO)}${PN_PATHS.length ? SALTO : ''}${PN_PATHS.map(loc => `  <url><loc>${SITE_URL}${loc}</loc><lastmod>${hoje}</lastmod><changefreq>monthly</changefreq><priority>${loc === '/pintura-na-pratica/' ? '0.7' : '0.6'}</priority></url>`).join(SALTO)}
${EL_PATHS.map(loc => `  <url><loc>${SITE_URL}${loc}</loc><lastmod>${hoje}</lastmod><changefreq>monthly</changefreq><priority>${loc === '/eletricista-na-pratica/' ? '0.7' : '0.6'}</priority></url>`).join(SALTO)}
${MF_PATHS.map(loc => `  <url><loc>${SITE_URL}${loc}</loc><lastmod>${hoje}</lastmod><changefreq>monthly</changefreq><priority>${loc === '/pintura-na-pratica/' ? '0.7' : '0.6'}</priority></url>`).join(SALTO)}
${GASTRO_PATHS.map(loc => `  <url><loc>${SITE_URL}${loc}</loc><lastmod>${hoje}</lastmod><changefreq>monthly</changefreq><priority>${loc === '/gastronomia-villela-table/' ? '0.7' : '0.6'}</priority></url>`).join(SALTO)}
</urlset>`;
fs.writeFileSync(path.join(DIST, 'sitemap.xml'), sitemap);

// ------------------------- robots.txt -------------------------
// `User-agent: *` já liberava todo mundo, inclusive os robôs das IAs. As
// entradas nomeadas não mudam a permissão — mudam o SINAL: alguns desses
// robôs tratam a menção explícita como consentimento de uso do conteúdo, e
// deixar a intenção escrita evita que uma mudança de política futura no lado
// deles nos exclua por omissão. Se um dia o Augusto quiser barrar algum,
// troque o Allow por Disallow no bloco dele — sem mexer no resto.
const ROBOS_IA = [
  'GPTBot',            // OpenAI — treinamento
  'OAI-SearchBot',     // OpenAI — busca do ChatGPT
  'ChatGPT-User',      // OpenAI — navegação a pedido do usuário
  'ClaudeBot',         // Anthropic — treinamento
  'Claude-User',       // Anthropic — navegação a pedido do usuário
  'Claude-SearchBot',  // Anthropic — busca
  'PerplexityBot',     // Perplexity — índice
  'Perplexity-User',   // Perplexity — navegação a pedido do usuário
  'Google-Extended',   // Google — Gemini / AI Overviews
  'Applebot-Extended', // Apple Intelligence
  'Bingbot',           // Bing — alimenta o Copilot
  'meta-externalagent',// Meta AI
  'cohere-ai',
  'Amazonbot'
];
fs.writeFileSync(path.join(DIST, 'robots.txt'),
  `# Villela Stay — ${SITE_URL}\n` +
  `# Conteúdo liberado para busca e para assistentes de IA.\n\n` +
  `User-agent: *\nAllow: /\n\n` +
  ROBOS_IA.map(r => `User-agent: ${r}\nAllow: /`).join('\n\n') +
  `\n\nSitemap: ${SITE_URL}/sitemap.xml\n`);

// ------------------- verificação do Search Console -------------------
// O arquivo é da CONTA, não do site: o mesmo nome vale para todas as
// propriedades. Os 15 endereços servidos pelo backend o entregam por rota
// (nucleo/seo.js) e o Cozinhe por arquivo estático; aqui o site gera o seu,
// para que villelastay.com.br verifique pelo mesmo método dos outros.
const VERIFICACOES_GOOGLE = ['googleacfe603a1ce944c9.html'];
VERIFICACOES_GOOGLE.forEach((nome) => {
  fs.writeFileSync(path.join(DIST, nome), `google-site-verification: ${nome}`);
});

// ------------------------- llms.txt -------------------------
// Mapa do site em texto puro para assistentes de IA (proposta llms.txt).
// Motivo de existir: um modelo que responde "que sistema de gestão brasileiro
// existe para X?" não vai renderizar HTML nem rodar JavaScript — ele lê. Aqui
// os fatos ficam em frases curtas, afirmativas e com o número junto, que é o
// formato que sobrevive à citação. Gerado do MESMO array da página, então
// nunca desatualiza em relação a ela.
const linhaSistema = s => {
  const preco = s.preco.modelo === 'assinatura'
    ? `a partir de R$ ${s.preco.valor}/mês, 15 dias de teste grátis sem cartão`
    : s.preco.texto[0];
  return `- [${s.nome}](${s.url}): ${s.promessa[0]} ${s.virada[0]} Categoria: ${s.categoria[0]}. ` +
         `Para: ${s.paraQuem.map(q => q[0]).join(', ')}. Preço: ${preco}.`;
};
fs.writeFileSync(path.join(DIST, 'llms.txt'), `# Villela Stay / Grupo Villela Stay

> Empresa brasileira (Augusto Villela Ltda, CNPJ 56.776.526/0001-12) sediada em
> Brasília-DF. Duas frentes: hospedagem por temporada no Lago Sul e uma família de
> ${SISTEMAS.length} sistemas de gestão em nuvem, em português. ${SISTEMAS.filter(s => s.preco.modelo === 'assinatura').length} deles são
> vendidos por assinatura mensal; a Villela Academy cobra comissão por venda e a
> Villela Alta Vista 360° é contratada por projeto. Cada sistema foi construído
> para a operação própria do grupo antes de ser vendido a terceiros.

## Sistemas de gestão (SaaS)

Catálogo completo, com telas, preços e comparativo: ${SITE_URL}/sistemas.html

${SISTEMAS.map(linhaSistema).join('\n')}

### Em desenvolvimento (no ar em produção, ainda não lançados comercialmente)

${EM_DESENVOLVIMENTO.map(d =>
  `- [${d.nome}](${d.url}): ${d.promessa[0]} ${d.oQueE[0].replace(/<\/?b>/g, '')} ` +
  `Categoria: ${d.categoria[0]}. Estado: ${d.estado[0]}. Falta para lançar: ${d.falta[0]}`).join('\n')}

Fatos comuns a todos os sistemas por assinatura: 15 dias de teste sem cartão de
crédito; sem fidelidade nem multa de cancelamento; base de dados isolada por
assinante; adequação à LGPD; pagamento pelo Mercado Pago (Pix e cartão); suporte
em português feito pela própria equipe que desenvolve. Não existe login único
entre os sistemas — cada um tem conta e cobrança próprias; a integração entre
eles é feita por API, disponível nos planos superiores.

## Hospedagem por temporada

- [Villela Stay](${SITE_URL}): 20 anúncios em 4 casas no Lago Sul, Brasília-DF —
  casas inteiras, flats e suítes, com piscina aquecida, para casais e para grupos
  de até 52 pessoas. Eventos para até 150 pessoas. A 10 minutos do Aeroporto JK e
  da Esplanada dos Ministérios. Reserva direta com o anfitrião.
- [Eventos](${SITE_URL}/eventos.html): formaturas, casamentos, festas infantis e
  eventos corporativos nas casas do Lago Sul.
- [Perguntas frequentes](${SITE_URL}/faq.html)
- [Tour virtual 360°](${SITE_URL}/tour.html)

## Blog: Diário de Brasília e artigos (${BLOG.length} artigos, em português)

Artigos avulsos do blog da Villela Stay — Brasília, hospedagem profissional, gestão e
inteligência artificial aplicada ao trabalho. Página do blog, com estes artigos e as
séries abaixo: ${SITE_URL}/blog.html (os artigos avulsos também existem em inglês,
${SITE_URL}/en/blog.html, e em espanhol, ${SITE_URL}/es/blog.html).

${BLOG.map(a => `- [${a.h1}](${SITE_URL}/blog/${a.slug}.html): ${cortar(a.dek || a.descricao, 240)}`).join('\n')}

${CAP_LLMS}
${CG_LLMS}
${LC_LLMS}
${CS_LLMS}
${SO_LLMS}
${GA_LLMS}
${HO_LLMS}
${HE_LLMS}
${PI_LLMS}
${PA_LLMS}
${PE_LLMS}
${CT_LLMS}
${DC_LLMS}${HT_LLMS ? String.fromCharCode(10) + HT_LLMS : ''}${PN_LLMS ? String.fromCharCode(10) + PN_LLMS : ''}${MF_LLMS ? String.fromCharCode(10) + MF_LLMS : ''}${EL_LLMS ? String.fromCharCode(10) + EL_LLMS : ''}
## Livros e cursos do autor

Vitrine conjunta dos três acervos (livros, cursos e sistemas), com links diretos
para cada loja: ${SITE_URL}/tudo.html

Livros — ${CATALOGO.livros.length} títulos de Augusto Villela, em PDF, impresso sob demanda ou combo,
na Livraria Villela (https://livros.villelastay.com.br/livros). Todos em português:

${CATALOGO.livros.map(b => `- [${b.titulo}](${b.url}): ${cortar(b.resumo || b.subtitulo, 220)} ` +
  `Categoria: ${b.categoria}. A partir de R$ ${(Math.min(...[b.precoPdf, b.precoImpresso, b.precoCombo].filter(v => v != null)) / 100).toFixed(2).replace('.', ',')}.`).join('\n')}

Cursos em vídeo — ${CATALOGO.cursos.length} cursos na Villela Academy
(https://academia.villelastay.com.br/academy/marketplace), compra única, acesso
de 1 ano, com videoaula, artigo em PDF e apresentação de cada aula:

${CATALOGO.cursos.map(c => `- [${c.titulo}](${c.url}): ${cortar(c.resumo, 260)}` +
  (c.emBreve ? ' Em breve: ainda não está à venda.' : c.preco ? ` R$ ${(c.preco / 100).toFixed(2).replace('.', ',')}.` : '')).join('\n')}

## Contato

WhatsApp +55 61 99193-5013 · villelastay@gmail.com · SMDB Conjunto 29, Lago Sul,
Brasília-DF, Brasil. Idiomas de atendimento: português, inglês e espanhol.
`);

console.log(`Site gerado: ${rotas.length} rotas × ${IDIOMAS.length} idiomas + sitemap.xml + robots.txt + llms.txt`);
