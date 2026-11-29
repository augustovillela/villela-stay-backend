// =====================================================================
// Villela Academy — QUARENTENA ("Excluir curso", quarentena.js) · testes.
// Chamado pelo selftest (npm run test:academy). Curso próprio, criado
// aqui — nenhum curso de outro teste é tocado. A Maria é a produtora.
// =====================================================================
'use strict';
const assert = require('assert');

async function rodar({ t, req, emailProdutor }) {
  const { db } = require('./db');
  const R = require('./repo-conteudo');
  const repo = require('./repo');
  const Q = require('./quarentena');
  const P = '/academy/api/produtor';
  const S = '/staff/api/academy';
  const TITULO = 'Curso da Quarentena';
  const maria = repo.Usuarios.porEmail(emailProdutor);
  const jar = { jar: 'maria' };
  let prod, aula, aluno, outro;

  const novoUsuario = async (nome, email, apelido) => {
    const r = await req('POST', '/academy/api/signup', { corpo: { nome, email, senha: 'senha-forte-9', aceite_termos: true }, jar: apelido, ip: '10.7.7.7' });
    assert.equal(r.st, 200, r.texto);
    return repo.Usuarios.porEmail(email);
  };
  // tudo o que "como estava" quer dizer, lido direto do banco
  const retrato = () => {
    const todos = (sql) => db.prepare(sql).all(prod.id);
    return {
      produto: db.prepare('SELECT * FROM products WHERE id = ?').get(prod.id),
      modulos: todos('SELECT * FROM course_modules WHERE product_id = ? ORDER BY id'),
      aulas: todos('SELECT * FROM lessons WHERE product_id = ? ORDER BY id'),
      categorias: todos('SELECT * FROM product_categories WHERE product_id = ? ORDER BY slug'),
      matriculas: todos('SELECT * FROM enrollments WHERE product_id = ? ORDER BY id'),
      progresso: todos('SELECT * FROM student_progress WHERE product_id = ? ORDER BY lesson_id'),
    };
  };
  const excluirComoMaria = (confirmacao = TITULO) => req('POST', `${P}/produtos/${prod.id}/excluir`, { corpo: { confirmacao }, ...jar });
  const restaurarComoMaria = () => req('POST', `${P}/quarentena/${prod.id}/restaurar`, jar);
  const envelhecer = (dias) => db.prepare('UPDATE products SET excluido_em = ? WHERE id = ?').run(new Date(Date.now() - dias * 864e5).toISOString(), prod.id);
  const naVitrine = async () => {
    const [v, pag, mapa] = await Promise.all([
      req('GET', '/academy/marketplace'), req('GET', `/academy/cursos/${prod.slug}`), req('GET', '/academy/marketplace?q=quarentena')]);
    return { vitrine: v.texto.includes(`/academy/cursos/${prod.slug}`), busca: mapa.texto.includes(`/academy/cursos/${prod.slug}`), pagina: pag.st,
      sitemap: R.Marketplace.listar({ n: 200 }).some((c) => c.id === prod.id) }; // é a lista que o sitemap usa (index.js)
  };

  console.log('\n— quarentena: excluir curso, restaurar em 30 dias, permissão —');

  await t('QT0 prepara curso publicado com aula, matrícula e progresso', async () => {
    prod = R.Produtos.criar(maria.id, { titulo: TITULO, categoria: 'negocios', preco_centavos: 9900 });
    const mod = R.Conteudo.addModulo(prod.id, 'Módulo 1');
    aula = R.Conteudo.addAula(prod.id, mod, { titulo: 'Aula 1', tipo: 'texto', conteudo: 'corpo' });
    const dono = { comoPapel: 'produtor', producerId: maria.id };
    R.Produtos.transicionar(prod.id, 'em_revisao', dono);
    R.Produtos.transicionar(prod.id, 'aprovado', { comoPapel: 'admin' });
    R.Produtos.transicionar(prod.id, 'publicado', dono);
    aluno = await novoUsuario('Aluna Quarentena', 'aluna-qt@t.com', 'aluna-qt');
    outro = await novoUsuario('Outra Pessoa', 'outra-qt@t.com', 'outra-qt');
    R.Matriculas.criar(prod.id, aluno.email, 'teste', 'compra');
    const r = await req('POST', `/academy/api/aluno/aulas/${aula}/progresso`, { corpo: { concluida: true }, jar: 'aluna-qt' });
    if (r.st !== 200) db.prepare('INSERT INTO student_progress (user_id, lesson_id, product_id, concluida, atualizado_em) VALUES (?, ?, ?, 1, ?)').run(aluno.id, aula, prod.id, new Date().toISOString());
    assert.equal((await naVitrine()).vitrine, true);
  });

  await t('QT1 sem o nome certo não exclui', async () => {
    for (const c of ['', 'Curso', TITULO + ' x']) assert.equal((await excluirComoMaria(c)).st, 400, c);
    assert.equal(R.Produtos.obter(prod.id).status, 'publicado');
  });

  await t('QT2 permissão: sem sessão, aluno, outro produtor e PUBLISH_KEY não excluem', async () => {
    const corpo = { confirmacao: TITULO };
    assert.equal((await req('POST', `${P}/produtos/${prod.id}/excluir`, { corpo })).st, 401);
    assert.equal((await req('POST', `${P}/produtos/${prod.id}/excluir`, { corpo, jar: 'outra-qt' })).st, 403);
    assert.equal((await req('POST', `/academy/api/admin/produtos/${prod.id}/excluir`, { corpo, jar: 'aluna-qt' })).st, 403);
    assert.throws(() => Q.excluir(prod.id, { producerId: outro.id, confirmacao: TITULO }), /não encontrado/);
    assert.equal((await req('POST', `${S}/produtos/${prod.id}/excluir`, { corpo, semUser: true, chave: true })).st, 401);
    assert.equal((await req('POST', `${S}/produtos/${prod.id}/excluir`, { corpo, user: 'op' })).st, 403);
    assert.equal(R.Produtos.obter(prod.id).status, 'publicado');
  });

  let antes;
  await t('QT3 excluir (nome em outra caixa) tira da vitrine, busca, sitemap, página e listas', async () => {
    antes = retrato();
    const r = await excluirComoMaria('  curso  da quarentena ');
    assert.equal(r.st, 200, r.texto);
    assert.equal(r.json.status_anterior, 'publicado');
    assert.equal(r.json.matriculados, 1);
    assert.deepEqual(await naVitrine(), { vitrine: false, busca: false, pagina: 404, sitemap: false });
    const meus = (await req('GET', `${P}/produtos`, jar)).json.produtos;
    assert.ok(!meus.some((p) => p.id === prod.id), 'some de "meus produtos"');
    assert.ok(!(await req('GET', `${S}/produtos`)).json.produtos.some((p) => p.id === prod.id), 'some da lista do staff');
    assert.ok(!R.Marketplace.produtorPorSlug('cursos-da-maria').produtos.some((p) => p.id === prod.id), 'some da página do produtor');
    assert.equal((await excluirComoMaria()).st, 400, 'não exclui duas vezes');
  });

  await t('QT4 quarentena lista com a data limite de 30 dias', async () => {
    const x = (await req('GET', `${P}/quarentena`, jar)).json.produtos.find((p) => p.id === prod.id);
    assert.ok(x);
    assert.equal(Math.round((Date.parse(x.restaurar_ate) - Date.parse(x.excluido_em)) / 864e5), 30);
    assert.equal(x.dias_restantes, 30);
    assert.equal(x.pode_restaurar, true);
  });

  await t('QT5 quem comprou continua com acesso; quem não tinha não entra; ninguém compra', async () => {
    assert.ok(R.temAcesso(aluno.id, prod.id));
    assert.ok(R.Matriculas.doAlunoComAcesso(aluno.id).some((m) => m.product_id === prod.id), 'continua na biblioteca');
    assert.equal((await req('GET', `/academy/api/aluno/cursos/${prod.id}`, { jar: 'aluna-qt' })).st, 200);
    assert.equal((await req('GET', `/academy/api/aluno/cursos/${prod.id}`, { jar: 'outra-qt' })).st, 404);
    assert.equal((await req('POST', '/academy/api/checkout', { corpo: { product_id: prod.id }, jar: 'outra-qt' })).st >= 400, true);
    assert.ok(!R.temAcesso(outro.id, prod.id));
  });

  await t('QT6 em quarentena é somente leitura (produtor e staff)', async () => {
    assert.equal((await req('PATCH', `${P}/produtos/${prod.id}`, { corpo: { titulo: 'outro' }, ...jar })).st, 400);
    assert.equal((await req('POST', `${P}/produtos/${prod.id}/modulos`, { corpo: { titulo: 'm' }, ...jar })).st, 400);
    assert.equal((await req('POST', `${P}/produtos/${prod.id}/status`, { corpo: { status: 'publicado' }, ...jar })).st, 400);
    assert.equal((await req('POST', `${S}/produtos/${prod.id}/decidir`, { corpo: { status: 'aprovado' } })).st, 400);
    assert.equal((await req('POST', `${S}/produtos/${prod.id}/matricular`, { corpo: { email: outro.email } })).st, 400);
  });

  await t('QT7 outra pessoa não restaura', async () => {
    assert.equal((await req('POST', `${P}/quarentena/${prod.id}/restaurar`, { jar: 'outra-qt' })).st, 403);
    assert.throws(() => Q.restaurar(prod.id, { producerId: outro.id }), /não encontrado/);
    assert.equal((await req('POST', `${S}/produtos/${prod.id}/restaurar`, { semUser: true, chave: true })).st, 401);
  });

  await t('QT8 restaurar no 29º dia devolve tudo como estava, inclusive publicado', async () => {
    envelhecer(29);
    const r = await restaurarComoMaria();
    assert.equal(r.st, 200, r.texto);
    assert.deepEqual(retrato(), antes);
    assert.deepEqual(await naVitrine(), { vitrine: true, busca: true, pagina: 200, sitemap: true });
    assert.equal((await restaurarComoMaria()).st, 400, 'não está mais na quarentena');
  });

  await t('QT9 vencidos os 30 dias: produtor não restaura, nada é apagado, admin ainda restaura', async () => {
    assert.equal((await excluirComoMaria()).st, 200);
    envelhecer(31);
    const x = (await req('GET', `${P}/quarentena`, jar)).json.produtos.find((p) => p.id === prod.id);
    assert.equal(x.expirado, true);
    assert.equal(x.pode_restaurar, false);
    const r = await restaurarComoMaria();
    assert.equal(r.st, 400);
    assert.match(r.json.erro, /prazo/);
    const durante = retrato();
    assert.equal(durante.produto.status, 'excluido');
    assert.deepEqual(durante.aulas, antes.aulas);
    assert.deepEqual(durante.matriculas, antes.matriculas);
    assert.equal((await req('POST', `${S}/produtos/${prod.id}/restaurar`)).st, 200);
    assert.deepEqual(retrato(), antes);
  });

  await t('QT10 o que o admin exclui, o produtor não restaura; rascunho volta rascunho', async () => {
    R.Produtos.transicionar(prod.id, 'pausado', { comoPapel: 'produtor', producerId: maria.id });
    R.Produtos.transicionar(prod.id, 'rascunho', { comoPapel: 'produtor', producerId: maria.id });
    const r = await req('POST', `${S}/produtos/${prod.id}/excluir`, { corpo: { confirmacao: TITULO } });
    assert.equal(r.st, 200, r.texto);
    assert.equal((await restaurarComoMaria()).st, 400);
    assert.ok((await req('GET', `${S}/quarentena`)).json.produtos.some((p) => p.id === prod.id));
    assert.equal((await req('POST', `${S}/produtos/${prod.id}/restaurar`)).json.produto.status, 'rascunho');
  });

  await t('QT11 clube com assinatura ativa não pode ser excluído (seguiria cobrando)', async () => {
    const clube = R.Produtos.criar(maria.id, { titulo: 'Clube QT', tipo: 'clube', preco_centavos: 1000 });
    db.prepare(`INSERT INTO subscriptions (id, user_id, product_id, status, criado_em) VALUES ('sub-qt', ?, ?, 'ativa', ?)`)
      .run(aluno.id, clube.id, new Date().toISOString());
    assert.throws(() => Q.excluir(clube.id, { producerId: maria.id, confirmacao: 'Clube QT' }), /assinatura/);
    db.prepare("UPDATE subscriptions SET status = 'cancelada' WHERE id = 'sub-qt'").run();
    assert.equal(Q.excluir(clube.id, { producerId: maria.id, confirmacao: 'Clube QT' }).status_anterior, 'rascunho');
  });
}

module.exports = { rodar };
