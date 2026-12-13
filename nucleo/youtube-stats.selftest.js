'use strict';
const assert = require('assert');
const fs = require('fs'), os = require('os'), path = require('path');
const { criar, normalizarCanal } = require('./youtube-stats');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'yt-'));
const yt = criar(dir);
const ID = 'UCwKlAo3BhrTjC0Xm77sxmUg';
const canal = (views, inscritos, videos) => ({ id: ID, nome: 'Viver de Chácara', inscritos, views, totalVideos: videos.length, videos });
const v = (id, views) => ({ id, titulo: 'Aula ' + id, views, likes: 1, comentarios: 0 });

assert.strictEqual(yt.relatorio(30).vazio, true, 'sem retrato = vazio');
assert.throws(() => yt.registrar({ canais: [{ id: 'x' }] }), /Nenhum canal/, 'canal inválido recusado');
assert.strictEqual(normalizarCanal({ id: 'nao-e-canal' }), null);

yt.registrar({ dia: '2026-12-01', canais: [canal(100, 10, [v('a', 60), v('b', 40)])] });
yt.registrar({ dia: '2026-12-08', canais: [canal(160, 14, [v('a', 90), v('b', 50), v('c', 20)])] });
yt.registrar({ dia: '2026-12-08', canais: [canal(170, 14, [v('a', 95), v('b', 50), v('c', 25)])] }); // substitui o do dia

const r = yt.relatorio(30);
const c = r.canais[0];
assert.strictEqual(r.periodo.ate, '2026-12-08');
assert.strictEqual(c.ganhoViews, 70, 'ganho = último − primeiro');
assert.strictEqual(c.ganhoInscritos, 4);
assert.strictEqual(c.ganhoVideos, 1);
assert.strictEqual(c.serie.length, 2, 'um retrato por dia');
assert.strictEqual(c.emAlta[0].id, 'a');
assert.ok(c.emAlta.find(x => x.id === 'c').novo, 'vídeo novo marcado');
assert.strictEqual(c.maisVistos[0].id, 'a');
console.log('youtube-stats: ok');
