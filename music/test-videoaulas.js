'use strict';
// Videoaula no capítulo: paywall do Musique + ponte com a Academia, em banco temporário.
// Rodar: node music/test-videoaulas.js
const fs = require('fs');
const os = require('os');
const path = require('path');
process.env.DATA_DIR = path.join(os.tmpdir(), 'music-videoaulas-' + Date.now());
process.env.NODE_ENV = 'development';
fs.mkdirSync(process.env.DATA_DIR, { recursive: true });

const assert = require('assert');
const express = require('express');
const { db, nowISO } = require('../academy/db');
const storage = require('../academy/storage');
const fonte = require('../academy/ponte-musique').videoaulas();
const ACESSO = require('./laboratorio/acesso');
const paginas = require('./laboratorio/paginas');
const CV = require('./laboratorio/curso-violao');
const COL = require('./laboratorio/cursos-colecao').COLECAO;

storage.configurar({ segredo: 'seg-videoaulas' });
const agora = nowISO();
db.prepare("INSERT INTO users (id, nome, email, criado_em) VALUES ('u1', 'P', 'p@t', ?)").run(agora);
db.prepare("INSERT INTO producer_profiles (user_id, nome_publico, slug, status, criado_em) VALUES ('u1', 'P', 'p', 'aprovado', ?)").run(agora);
const curso = (id, slug, status) => {
  db.prepare("INSERT INTO products (id, producer_id, titulo, slug, categoria, status, criado_em) VALUES (?, 'u1', ?, ?, 'musica', ?, ?)").run(id, id, slug, status, agora);
  db.prepare("INSERT INTO course_modules (id, product_id, titulo, criado_em) VALUES (?, ?, 'M', ?)").run('m-' + id, id, agora);
};
const aula = (produto, id, titulo, tipo, mime) => {
  db.prepare("INSERT INTO media_files (id, owner_user_id, nome, mime, file_path, criado_em) VALUES (?, 'u1', 'a', ?, ?, ?)").run('md-' + id, mime, id + '.bin', agora);
  db.prepare('INSERT INTO lessons (id, module_id, product_id, titulo, tipo, media_id, criado_em) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(id, 'm-' + produto, produto, titulo, tipo, 'md-' + id, agora);
};
const [c1, c2, c3] = CV.CAPS;
const g1 = COL.guitarra.caps[0];
curso('violao', 'violao-do-zero-ao-avancado', 'publicado');
curso('guitarra', 'guitarra-do-zero-ao-avancado', 'pausado');
aula('violao', 'a1', `01. ${c1.titulo}`, 'video', 'video/mp4');
aula('violao', 'a2', `02. ${c2.titulo}`, 'pdf', 'application/pdf');
aula('violao', 'a3', '03. Outro título qualquer', 'video', 'video/mp4');
aula('guitarra', 'g1', `01. ${g1.titulo}`, 'video', 'video/mp4');

const app = express();
const opcional = (req, res, next) => { if (req.headers['x-conta']) req.usuario = { id: req.headers['x-conta'] }; next(); };
const contextoDe = (req) => ACESSO.contexto({ usuario: req.usuario || null, acessoDaConta: (id) => ({ acesso: id === 'assina' }) });
paginas.registrar(app, { opcional, contextoDe, videoaulas: fonte });

(async () => {
  const srv = app.listen(0);
  await new Promise((r) => srv.once('listening', r));
  const base = 'http://127.0.0.1:' + srv.address().port;
  const pedir = async (caminho, conta) => {
    const r = await fetch(base + caminho, { redirect: 'manual', headers: conta ? { 'x-conta': conta } : {} });
    return { status: r.status, local: r.headers.get('location') || '', cache: r.headers.get('cache-control') || '', texto: await r.text() };
  };
  let ok = 0;
  const t = async (nome, fn) => { await fn(); ok++; console.log('  ok ' + nome); };
  try {
    const pag = `/music/curso-violao/${c1.slug}`;
    await t('assinante vê o player no capítulo com vídeo', async () => {
      const r = await pedir(pag, 'assina');
      assert.strictEqual(r.status, 200);
      assert.ok(r.texto.includes(`src="${pag}/video"`));
    });
    await t('a rota do vídeo redireciona a um link que expira, sem cache', async () => {
      const r = await pedir(pag + '/video', 'assina');
      assert.strictEqual(r.status, 302);
      assert.match(r.local, /^\/academy\/media-s\/md-a1\?u=musique&e=\d+&s=/);
      assert.match(r.cache, /no-store/);
    });
    await t('sem login (401) e sem assinatura (402) não há link', async () => {
      const a = await pedir(pag + '/video');
      const b = await pedir(pag + '/video', 'curioso');
      assert.deepStrictEqual([a.status, b.status, a.local, b.local], [401, 402, '', '']);
    });
    await t('aula ainda em PDF ou com outro título: capítulo sem player e rota 404', async () => {
      for (const c of [c2, c3]) {
        const r = await pedir(`/music/curso-violao/${c.slug}`, 'assina');
        assert.strictEqual(r.status, 200);
        assert.ok(!r.texto.includes('<video'));
        assert.strictEqual((await pedir(`/music/curso-violao/${c.slug}/video`, 'assina')).status, 404);
      }
    });
    await t('curso não publicado na Academia não entrega vídeo; paywall vale na coleção', async () => {
      const p = `/music/curso/guitarra/${g1.slug}`;
      assert.ok(!(await pedir(p, 'assina')).texto.includes('<video'));
      assert.strictEqual((await pedir(p + '/video', 'assina')).status, 404);
      assert.strictEqual((await pedir(p + '/video')).status, 401);
      db.prepare("UPDATE products SET status = 'publicado' WHERE id = 'guitarra'").run();
      assert.ok((await pedir(p, 'assina')).texto.includes(`src="${p}/video"`));
      assert.strictEqual((await pedir(p + '/video', 'assina')).status, 302);
    });
    console.log(`\n${ok} testes ok`);
  } catch (e) {
    console.error('FALHOU:', e.message);
    process.exitCode = 1;
  }
  srv.close();
  process.exit(process.exitCode || 0);
})();
