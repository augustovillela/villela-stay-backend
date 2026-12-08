'use strict';
// Videoaula no capítulo dos cursos do Musique. O arquivo é o MESMO publicado no curso
// equivalente da Academia: aqui só se pergunta se ele existe e se pede um link temporário
// (a `fonte` é injetada pelo servidor; ver academy/ponte-musique.js, ADR-0011).
// A rota /<capítulo>/video herda o paywall de assinante pelo prefixo do curso (paginas.js).
// Sem `fonte`, sem vídeo publicado ou com a Academia fora, o capítulo sai como antes.

const CURSO_NA_ACADEMIA = {
  violao: 'violao-do-zero-ao-avancado',
  guitarra: 'guitarra-do-zero-ao-avancado',
  contrabaixo: 'contrabaixo-eletrico-do-zero-ao-avancado',
  piano: 'piano-do-zero-ao-avancado',
  bateria: 'bateria-do-zero-ao-avancado',
  cavaquinho: 'cavaquinho-do-zero-ao-avancado',
  bandolim: 'bandolim-brasileiro-do-zero-ao-avancado',
  ukulele: 'ukulele-do-zero-ao-avancado',
  teoria: 'teoria-musical-do-zero-ao-avancado',
};

function perguntar(fonte, metodo, curso, c) {
  const slug = CURSO_NA_ACADEMIA[curso];
  if (!fonte || !slug) return null;
  try { return fonte[metodo](slug, c.numero, c.titulo); }
  catch (e) { console.error('[music/videoaulas]', e.message); return null; }
}

/** HTML do player, ou '' quando o capítulo não tem vídeo. */
function player(fonte, curso, c, base, esc) {
  if (!perguntar(fonte, 'tem', curso, c)) return '';
  return `<figure class="cv-video" style="margin:0 0 1.2rem"><video controls playsinline preload="metadata" controlslist="nodownload" src="${base}/${esc(c.slug)}/video" aria-label="Videoaula: ${esc(c.titulo)}" style="width:100%;aspect-ratio:16/9;background:#0b1426;border-radius:8px"></video><figcaption>Videoaula deste capítulo</figcaption></figure>`;
}

/** GET <base>/<capítulo>/video → redireciona ao arquivo, com link que expira. */
function registrarRota(app, { opcional, fonte, curso, base, capitulos }) {
  app.get(`${base}/:slug/video`, opcional, (req, res, next) => {
    const c = capitulos.find((x) => x.slug === req.params.slug);
    const url = c && perguntar(fonte, 'link', curso, c);
    if (!url) return next();
    res.set('Cache-Control', 'no-store, private').redirect(302, url);
  });
}

module.exports = { player, registrarRota, CURSO_NA_ACADEMIA };
