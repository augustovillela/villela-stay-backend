// =====================================================================
// Comunicados — suíte.   npm run test:comunicados
//
// Quase todo teste VIOLA uma trava de propósito e exige que ela segure:
//   sql        todo segmento de todo produto compila contra o schema REAL
//   público    mesma pessoa em dois sistemas recebe uma vez; desmarcou
//              marketing sai de novidade mas fica em instabilidade;
//              conta excluída e de demonstração nunca entram
//   envio      a chave (PUBLISH_KEY) prepara rascunho mas NÃO dispara;
//              sem `confirmar: true` não sai; a fila respeita o teto do
//              dia; falha volta à fila e vira erro na 3ª; reinício não
//              duplica; cancelar para o que ainda não saiu
//   descadastro token adulterado não vale; "avisos" ≠ "tudo"
//   app        sino só com sessão válida DO PRÓPRIO produto; cookie de
//              outro produto não abre; central nativa (Academy) recebe
// =====================================================================
'use strict';
const path = require('path');
process.env.DATA_DIR = path.join(require('os').tmpdir(), 'comunicados-selftest-' + Date.now());
process.env.COMUNICADOS_FILA_OFF = '1';      // o teste gira a fila à mão
process.env.COMUNICADOS_EMAIL_DIA = '3';     // teto pequeno: a trava do dia fica barata de testar
process.env.COMUNICADOS_EMAIL_MIN = '50';
process.env.COMUNICADOS_WA_TEMPLATE = 'aviso_plataforma::pt_BR';
require('fs').mkdirSync(process.env.DATA_DIR, { recursive: true });

const assert = require('assert');
const express = require('express');
const cookieParser = require('cookie-parser');
const jwt = require('jsonwebtoken');

const SEGREDO = 'segredo-de-teste';
const CHAVE = 'chave-de-teste';
process.env.PUBLISH_KEY = CHAVE;

// ---- staff falso ----
function requireAuth(req, res, next) {
  if (req.headers['x-test-user'] === 'adm') { req.user = { id: 'adm', nome: 'Admin', email: 'adm@villela.test', papel: 'admin' }; return next(); }
  if (req.headers['x-test-user'] === 'op') { req.user = { id: 'op', nome: 'Op', email: 'op@t', papel: 'membro' }; return next(); }
  return res.status(401).json({ erro: 'não autenticado' });
}
const requireAdmin = (req, res, next) => req.user && req.user.papel === 'admin' ? next() : res.status(403).json({ erro: 'apenas administrador' });
function requirePublishOrAdmin(req, res, next) {
  if (req.headers['x-publish-key'] === CHAVE) { req.viaChave = true; return next(); }
  return requireAuth(req, res, () => requireAdmin(req, res, next));
}

// ---- canais falsos ----
const saidos = { email: [], whatsapp: [] };
let emailFalhaPara = null;
const enviarEmail = async (to, assunto, html) => { if (to === emailFalhaPara) return false; saidos.email.push({ to, assunto, html }); return true; };
const enviarWhatsAppTemplate = async (to, template, params) => { saidos.whatsapp.push({ to, template, params }); return true; };
const avisosStaff = [];
const avisarStaff = async (p) => { avisosStaff.push(p); return 1; };
// Área do Hóspede: contas num JSON, injetadas (como no server.js).
const HOSPEDES = [
  { id: 'h1', nome: 'Hóspede Um', email: 'h1@ex.com', telefone: '61999991111', ativo: true, criadoEm: new Date().toISOString(), ultimoLogin: new Date().toISOString() },
  { id: 'h2', nome: 'Hóspede Novo', email: 'h2@ex.com', telefone: '', ativo: true, criadoEm: new Date().toISOString(), ultimoLogin: '' },
  { id: 'h3', nome: 'Hóspede Inativo', email: 'h3@ex.com', telefone: '', ativo: false, criadoEm: new Date().toISOString() },
];
const pushHospede = [];
const alertasDono = [];
const alertaAugusto = async (r) => { alertasDono.push(r); return true; };

// ---- bases dos produtos (schema real, dados mínimos) ----
const agora = new Date().toISOString();
const acad = require('../academy/db').db;
const insU = acad.prepare('INSERT INTO users (id, nome, email, telefone, status, consentimentos, criado_em) VALUES (?, ?, ?, ?, ?, ?, ?)');
insU.run('a1', 'Ana Aluna', 'ana@ex.com', '61999990001', 'ativo', JSON.stringify({ marketing: true }), agora);
insU.run('a2', 'Beto Sem Mkt', 'beto@ex.com', '61999990002', 'ativo', JSON.stringify({ marketing: false }), agora);
insU.run('a3', 'Caio Excluído', 'caio@ex.com', '', 'excluido', '{}', agora);
insU.run('a4', 'Dora Sem Contato', 'invalido', '', 'ativo', '{}', agora);
acad.prepare('INSERT INTO sessions (id, user_id, criada_em, expira_em) VALUES (?, ?, ?, ?)').run('jti-a1', 'a1', agora, new Date(Date.now() + 864e5).toISOString());
const music = require('../music/db').db;
// Musique tem conta PRÓPRIA (ADR-0011): o destinatário vem de contas_music.
music.prepare(`INSERT INTO contas_music (id, nome, email, senha_hash, consentimentos, criado_em, atualizado_em)
  VALUES (?, ?, ?, ?, ?, ?, ?)`).run('m1', 'Ana Aluna', 'ana@ex.com', 'x', JSON.stringify({ marketing: true }), agora, agora);
const vsm = require('../vsm/db').db;
vsm.prepare('INSERT INTO tenants (id, slug, nome, telefone, status, criado_em) VALUES (?, ?, ?, ?, ?, ?)').run('t1', 'pousada', 'Pousada', '(61) 98888-0000', 'ativa', agora);
vsm.prepare('INSERT INTO tenants (id, slug, nome, telefone, status, criado_em) VALUES (?, ?, ?, ?, ?, ?)').run('t2', 'velha', 'Velha', '', 'cancelada', agora);
const insT = vsm.prepare('INSERT INTO tenant_users (id, tenant_id, nome, email, papel, ativo, criado_em) VALUES (?, ?, ?, ?, ?, ?, ?)');
insT.run('v1', 't1', 'Vera Dona', 'ANA@ex.com', 'admin', 1, agora);        // mesmo e-mail da Ana, em outro sistema
insT.run('v2', 't1', 'Vito Equipe', 'vito@ex.com', 'usuario', 1, agora);
insT.run('v3', 't2', 'Xavier Ex', 'xavier@ex.com', 'admin', 1, agora);

// ---- app ----
const com = require('./index');
const app = express();
app.use(cookieParser());
process.env.COMUNICADOS_ROTINAS_OFF = '1';   // o teste roda as rotinas à mão
com.montar(app, { express, requireAuth, requireAdmin, requirePublishOrAdmin, enviarEmail, enviarWhatsAppTemplate, avisarStaff, alertaAugusto, hospedes: { listar: () => HOSPEDES, push: async (id, p) => { pushHospede.push({ id, p }); return 1; } }, jwtSecret: SEGREDO, registrarAuditoria: () => {} });
const { motor, fontes } = com;
const { db } = require('./db');

let base;
async function req(metodo, url, { corpo, quem, chave, cookie } = {}) {
  const h = { 'content-type': 'application/json' };
  if (quem) h['x-test-user'] = quem;
  if (chave) h['x-publish-key'] = CHAVE;
  if (cookie) h.cookie = cookie;
  const r = await fetch(base + url, { method: metodo, headers: h, body: corpo ? JSON.stringify(corpo) : undefined });
  let json = null; try { json = await r.json(); } catch (_) {}
  return { status: r.status, json };
}

let ok = 0; const falhas = [];
async function t(nome, fn) {
  try { await fn(); ok++; console.log('  ok  ' + nome); }
  catch (e) { falhas.push({ nome, erro: e.message }); console.log(' FALHA ' + nome + '\n        ' + e.message); }
}
const rascunho = (extra = {}) => ({ titulo: 'Novo recurso', corpo: 'Linha 1\n\nLinha 2', categoria: 'novidade', alvos: [{ produto: 'academy', segmento: 'todos' }], canais: ['app', 'email'], ...extra });

(async () => {
  const srv = app.listen(0); base = 'http://127.0.0.1:' + srv.address().port;

  await t('sql: todo segmento de todo sistema roda contra o schema real', async () => {
    for (const f of fontes.todas()) {
      if (f.indisponivel) continue;
      for (const g of f.segmentos) {
        const r = await f.listar(g.id);
        assert.ok(Array.isArray(r), `${f.chave}/${g.id} não devolveu lista`);
      }
    }
  });

  await t('público: excluída fica fora; e-mail inválido não conta como e-mail', async () => {
    const p = await motor.previa(rascunho());
    assert.equal(p.canais.app.total, 3, 'app: a1, a2, a4 (a3 excluída)');
    assert.equal(p.canais.email.total, 1, 'e-mail: só a Ana — Beto desmarcou marketing, Dora não tem e-mail válido');
    assert.equal(p.fora.sem_consentimento, 1);
    assert.equal(p.fora.sem_email, 1);
  });

  // Este cabeçalho prometia "conta de demonstração nunca entra" desde o
  // primeiro dia — e NÃO havia teste nenhum disso. Dez das catorze fontes não
  // cumpriam a promessa: só closet, vitrine, kids e alta-vista filtravam, cada
  // uma com o próprio LIKE em SQL. Agora a regra é uma só, no `fontes.linhas()`,
  // e o resto da suíte vira canário: se ela falhar, as contagens abaixo mudam.
  await t('público: conta de demonstração nunca entra, em NENHUMA fonte', async () => {
    insU.run('a5', 'QA Teste', 'qa@academy.local', '61999990009', 'ativo', JSON.stringify({ marketing: true }), agora);
    insU.run('a6', 'Demo Docs', 'demo@example.com', '61999990010', 'ativo', JSON.stringify({ marketing: true }), agora);
    const p = await motor.previa(rascunho({ canais: ['app', 'email', 'whatsapp'] }));
    assert.equal(p.fora.demonstracao, 2, 'as duas contas de demonstração têm de ser contadas fora');
    assert.equal(p.canais.app.total, 3, 'app continua a1, a2, a4 — demonstração não entra nem no sino');
    assert.equal(p.canais.email.total, 1, 'e-mail continua só a Ana');
    assert.equal(p.canais.whatsapp.total, 1, 'WhatsApp continua só a Ana — o telefone da conta de teste não sai');
    assert.ok(fontes.ehContaDeDemonstracao('x@qualquer.local'), '.local é domínio reservado');
    assert.ok(fontes.ehContaDeDemonstracao('x@a.invalid') && fontes.ehContaDeDemonstracao('x@b.test'), '.invalid e .test também');
    assert.ok(!fontes.ehContaDeDemonstracao('ana@ex.com'), 'e-mail de gente não pode ser confundido com demonstração');
    assert.ok(!fontes.ehContaDeDemonstracao('local@dominio.com.br'), '"local" no NOME não é domínio reservado');
  });

  await t('telefone: o que está errado no número é dito antes do envio', async () => {
    const tel = require('./telefones');
    assert.deepEqual(tel.problemasDoNumero('(11) 95439-3361'), [], 'celular de São Paulo é válido');
    assert.deepEqual(tel.problemasDoNumero('61 3333-4444'), [], 'fixo de Brasília é válido');
    assert.equal(tel.problemasDoNumero('(20) 99999-1234')[0].tipo, 'ddd', 'DDD 20 não existe');
    assert.equal(tel.problemasDoNumero('11 85439-3361')[0].tipo, 'celular', 'nove dígitos sem começar com 9');
    assert.equal(tel.problemasDoNumero('61 8888-7777')[0].tipo, 'fixo', 'oito dígitos começando em 8: falta o 9');
    assert.equal(tel.problemasDoNumero('123')[0].tipo, 'tamanho');
    assert.ok(tel.problemasDoNumero('11 99999-9999').some((x) => x.tipo === 'inventado'), 'dígito repetido é cheiro de teste');
    // O achado que mais importa: o mesmo número em duas PESSOAS diferentes.
    const r = tel.analisar([
      { produto: 'academy', ref: 'a1', nome: 'Ana', telefone: '11954393361' },
      { produto: 'vsm', ref: 'v1', nome: 'Vera', telefone: '+55 (11) 95439-3361' },
      { produto: 'academy', ref: 'a1', nome: 'Ana', telefone: '11954393361' },
    ]);
    const dup = r.achados.filter((x) => x.tipo === 'duplicado');
    assert.equal(dup.length, 1, 'um achado de duplicidade');
    assert.equal(dup[0].pessoas.length, 2, 'duas pessoas — a linha repetida da MESMA pessoa não conta');
    assert.ok(!dup[0].numero.includes('954393'), 'o número volta mascarado');
  });

  await t('telefone: a varredura atravessa as bases sem quebrar e ignora demonstração', async () => {
    // Conta com número torto, criada e desfeita DENTRO do teste: a suíte inteira
    // conta gente da Academy, e deixar uma a mais aqui quebraria as contagens
    // seguintes — o defeito que a gente estaria "provando" seria o do teste.
    insU.run('a7', 'Zé Torto', 'ze@ex.com', '(11) 85439-3361', 'ativo', '{}', agora);
    try {
      const v = await motor.varreduraTelefones();
      assert.ok(Array.isArray(v.achados), 'a varredura devolve achados');
      assert.ok(v.por_produto.length >= 10, 'passou por todas as fontes disponíveis');
      assert.ok(!v.achados.some((x) => x.ref === 'a5' || x.ref === 'a6'), 'conta de demonstração fica fora da varredura');
      const dele = v.achados.find((x) => x.ref === 'a7');
      assert.ok(dele, 'o número torto tem de aparecer na varredura');
      assert.equal(dele.tipo, 'celular', 'nove dígitos sem começar com 9');
      assert.ok(!dele.numero.includes('85439'), 'o número volta mascarado');
    } finally {
      acad.prepare("DELETE FROM users WHERE id = 'a7'").run();
    }
  });

  await t('público: instabilidade ignora marketing desmarcado (é aviso operacional)', async () => {
    const p = await motor.previa(rascunho({ categoria: 'instabilidade' }));
    assert.equal(p.canais.email.total, 2);
  });

  await t('público: mesma pessoa em dois sistemas recebe UMA vez (e-mail normalizado)', async () => {
    const p = await motor.previa(rascunho({ categoria: 'instabilidade', alvos: [{ produto: 'academy', segmento: 'todos' }, { produto: 'vsm', segmento: 'todos' }, { produto: 'music', segmento: 'todos' }] }));
    assert.equal(p.canais.email.total, 3, 'ana, beto, vito — ANA@ do VSM e a Ana da Musique são a mesma');
    assert.ok(p.fora.repetido >= 2);
    assert.equal(p.canais.app.total, 6, 'no app cada sistema é uma caixa: 3 academy + 2 vsm + 1 music');
  });

  await t('público: WhatsApp do SaaS vai só ao dono, com o telefone da empresa', async () => {
    const p = await motor.previa(rascunho({ categoria: 'instabilidade', alvos: [{ produto: 'vsm', segmento: 'todos' }], canais: ['whatsapp'] }));
    assert.equal(p.canais.whatsapp.total, 1);
    assert.equal(p.canais.whatsapp.operacoes_make, 2);
  });

  await t('público: segmento de cancelados não se mistura com "todos"', async () => {
    const todos = await fontes.obter('vsm').listar('todos');
    assert.ok(!todos.some((x) => x.ref === 'v3'));
    assert.deepEqual((await fontes.obter('vsm').listar('cancelados')).map((x) => x.ref), ['v3']);
  });

  await t('público: sistema sem app (Livraria) não gera aviso no app', async () => {
    const lv = require('../livraria/db').db;
    lv.prepare("INSERT INTO customers (id, nome, email, whatsapp, created_at, updated_at) VALUES ('c1', 'Leitor', 'leitor@ex.com', '', ?, ?)").run(agora, agora);
    lv.prepare("INSERT INTO orders (id, customer_id, status, created_at, updated_at) VALUES ('o1', 'c1', 'pago', ?, ?)").run(agora, agora);
    const p = await motor.previa(rascunho({ categoria: 'instabilidade', alvos: [{ produto: 'livraria', segmento: 'compradores' }] }));
    assert.equal(p.canais.app.total, 0);
    assert.equal(p.canais.email.total, 1);
  });

  await t('app: a caixa mora sob /api (o service worker dos apps não guarda /api em cache)', async () => {
    const js = require('fs').readFileSync(path.join(__dirname, 'widget.js'), 'utf8');
    assert.ok(/'\/api\/comunicados'/.test(js) && !/'\/comunicados'\)/.test(js));
  });

  await t('validação: sistema não conectado (Cozinhe) é recusado com o motivo', async () => {
    const r = await req('POST', '/staff/api/comunicados', { quem: 'adm', corpo: rascunho({ alvos: [{ produto: 'cozinhe', segmento: 'todos' }] }) });
    assert.equal(r.status, 400); assert.ok(/Cozinhe/.test(r.json.erro));
  });

  await t('permissão: membro comum não vê a central', async () => {
    assert.equal((await req('GET', '/staff/api/comunicados', { quem: 'op' })).status, 403);
  });

  let idChave;
  await t('permissão: a CHAVE cria rascunho, mas NÃO dispara', async () => {
    const r = await req('POST', '/staff/api/comunicados', { chave: true, corpo: rascunho() });
    assert.equal(r.status, 201); idChave = r.json.comunicado.id;
    const e = await req('POST', `/staff/api/comunicados/${idChave}/enviar`, { chave: true, corpo: { confirmar: true } });
    assert.equal(e.status, 401, 'a chave que pede não pode aprovar');
  });

  await t('envio: sem confirmar:true não sai', async () => {
    const e = await req('POST', `/staff/api/comunicados/${idChave}/enviar`, { quem: 'adm', corpo: {} });
    assert.equal(e.status, 400);
    assert.equal(motor.obter(idChave).status, 'rascunho');
  });

  let id1;
  await t('envio: dispara, entra na central da Academy e o e-mail sai pela fila', async () => {
    const c = (await req('POST', '/staff/api/comunicados', { quem: 'adm', corpo: rascunho({ categoria: 'instabilidade', destaque: true }) })).json.comunicado;
    id1 = c.id;
    const e = await req('POST', `/staff/api/comunicados/${id1}/enviar`, { quem: 'adm', corpo: { confirmar: true } });
    assert.equal(e.status, 200, JSON.stringify(e.json)); assert.equal(e.json.comunicado.status, 'enviando');
    assert.equal(saidos.email.length, 0, 'o clique não envia — quem envia é a fila');
    await motor.processarLote();
    assert.equal(saidos.email.length, 2);
    assert.ok(/Villela Academy/.test(saidos.email[0].assunto));
    assert.ok(/comunicados\/descadastro\?t=/.test(saidos.email[0].html), 'todo e-mail leva o link de descadastro');
    assert.ok(saidos.email[0].html.includes('https://academia.villelastay.com.br/comunicados/descadastro'), 'descadastro no domínio do produto');
    const n = acad.prepare("SELECT COUNT(*) n FROM notifications WHERE titulo = 'Novo recurso'").get().n;
    assert.equal(n, 3, 'o sino da Academy recebeu (a1, a2, a4)');
    assert.equal(motor.obter(id1).status, 'enviado');
  });

  await t('envio: repetir a fila e rematerializar não duplica', async () => {
    const antes = saidos.email.length;
    await motor.processarLote();
    const c = motor.obter(id1);
    const r = db.prepare('SELECT COUNT(*) n FROM entregas WHERE comunicado_id = ?').get(c.id).n;
    assert.equal(saidos.email.length, antes);
    assert.equal(r, 5, '3 app + 2 e-mail');
  });

  await t('envio: teto do dia segura o excedente para amanhã', async () => {
    // teto = 3; 2 já saíram hoje. Um comunicado para 2 e-mails: sai 1, fica 1.
    const c = motor.criar(rascunho({ titulo: 'Teto', categoria: 'instabilidade', canais: ['email'] }), 'adm');
    await motor.disparar(c.id, { autor: 'adm' });
    await motor.processarLote();
    const st = db.prepare("SELECT status, COUNT(*) n FROM entregas WHERE comunicado_id = ? GROUP BY status").all(c.id);
    const m = Object.fromEntries(st.map((x) => [x.status, x.n]));
    assert.equal(m.enviado, 1); assert.equal(m.pendente, 1);
    assert.equal(motor.obter(c.id).status, 'enviando');
    // cancelar para o que ainda não saiu
    const can = motor.cancelar(c.id);
    assert.equal(can.cancelados, 1); assert.equal(can.status, 'cancelado');
  });

  await t('envio: falha volta à fila e vira erro na 3ª tentativa; "tentar de novo" reenfileira', async () => {
    process.env.COMUNICADOS_EMAIL_DIA = '100';
    emailFalhaPara = 'vito@ex.com';
    const c = motor.criar(rascunho({ titulo: 'Falha', categoria: 'instabilidade', canais: ['email'], alvos: [{ produto: 'vsm', segmento: 'equipe' }] }), 'adm');
    await motor.disparar(c.id, { autor: 'adm' });
    for (let i = 0; i < 3; i++) await motor.processarLote();
    const e = db.prepare('SELECT status, tentativas FROM entregas WHERE comunicado_id = ?').get(c.id);
    assert.equal(e.status, 'erro'); assert.equal(e.tentativas, 3);
    assert.equal(motor.obter(c.id).status, 'enviado');
    emailFalhaPara = null;
    assert.equal(motor.reenviarErros(c.id), 1);
    await motor.processarLote();
    assert.equal(db.prepare('SELECT status FROM entregas WHERE comunicado_id = ?').get(c.id).status, 'enviado');
  });

  await t('whatsapp: modelo com 3 variáveis, de uma linha só e nunca vazias', async () => {
    const c = motor.criar(rascunho({ titulo: 'Queda', corpo: 'Primeira linha\n\n\tSegunda    linha', categoria: 'instabilidade', canais: ['whatsapp'], alvos: [{ produto: 'academy', segmento: 'todos' }] }), 'adm');
    await motor.disparar(c.id, { autor: 'adm' });
    await motor.processarLote();
    const m = saidos.whatsapp.find((x) => x.params[2].includes('Queda'));
    assert.ok(m, 'não saiu');
    assert.equal(m.template, 'aviso_plataforma::pt_BR');
    assert.equal(m.params.length, 3);
    m.params.forEach((p) => { assert.ok(p && !/[\n\t]/.test(p) && !/\s{4,}/.test(p), 'variável inválida: ' + JSON.stringify(p)); });
    assert.ok(m.to.startsWith('55'));
  });

  await t('descadastro: "avisos" tira novidade mas mantém instabilidade; "tudo" tira os dois', async () => {
    motor.descadastrar('ana@ex.com', 'email', 'avisos');
    assert.equal((await motor.previa(rascunho())).canais.email.total, 0);
    assert.equal((await motor.previa(rascunho({ categoria: 'instabilidade' }))).canais.email.total, 2);
    motor.descadastrar('ana@ex.com', 'email', 'tudo');
    assert.equal((await motor.previa(rascunho({ categoria: 'instabilidade' }))).canais.email.total, 1);
    motor.recadastrar('ana@ex.com', 'email');
  });

  await t('descadastro: token adulterado não vale; o verdadeiro vale pelo link', async () => {
    const tok = motor.tokenDescadastro('beto@ex.com', 'email');
    assert.equal(motor.lerTokenDescadastro(tok.replace(/.$/, (c) => c === 'A' ? 'B' : 'A')), null);
    const outro = Buffer.from('email|ana@ex.com').toString('base64url') + '.' + tok.split('.')[1];
    assert.equal(motor.lerTokenDescadastro(outro), null, 'assinatura de um contato não serve para outro');
    const r = await fetch(base + '/comunicados/descadastro', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: 't=' + encodeURIComponent(tok) + '&escopo=tudo' });
    assert.equal(r.status, 200);
    assert.ok(motor.listarDescadastros().some((d) => d.contato === 'beto@ex.com' && d.escopo === 'tudo'));
  });

  await t('app: sem sessão o sino não desenha; cookie de OUTRO produto não abre', async () => {
    const anon = await req('GET', '/gestao/api/comunicados');
    assert.equal(anon.json.anonimo, true);
    const tokAcad = jwt.sign({ uid: 'a1', jti: 'jti-a1' }, SEGREDO);
    const cruzado = await req('GET', '/gestao/api/comunicados', { cookie: 'vsm_sess=' + tokAcad });
    assert.equal(cruzado.json.anonimo, true, 'uid da Academy não existe no VSM');
    const falso = await req('GET', '/gestao/api/comunicados', { cookie: 'vsm_sess=' + jwt.sign({ uid: 'v1' }, 'outro-segredo') });
    assert.equal(falso.json.anonimo, true, 'JWT com outro segredo');
  });

  await t('app: segmento congelado — só quem estava no público vê; "todos" vale para qualquer logado', async () => {
    const c = motor.criar(rascunho({ titulo: 'Só donos', categoria: 'novidade', canais: ['app'], alvos: [{ produto: 'vsm', segmento: 'donos' }] }), 'adm');
    await motor.disparar(c.id, { autor: 'adm' });
    const dono = await req('GET', '/gestao/api/comunicados', { cookie: 'vsm_sess=' + jwt.sign({ uid: 'v1' }, SEGREDO) });
    const equipe = await req('GET', '/gestao/api/comunicados', { cookie: 'vsm_sess=' + jwt.sign({ uid: 'v2' }, SEGREDO) });
    assert.ok(dono.json.itens.some((x) => x.titulo === 'Só donos'));
    assert.ok(!equipe.json.itens.some((x) => x.titulo === 'Só donos'));
    assert.ok(!equipe.json.itens.some((x) => x.titulo === 'Falha'), '"Falha" foi só por e-mail — não pode aparecer no sino');
  });

  await t('app: marcar lido zera o contador e arquivar tira do sino', async () => {
    const ck = 'vsm_sess=' + jwt.sign({ uid: 'v1' }, SEGREDO);
    const antes = (await req('GET', '/gestao/api/comunicados', { cookie: ck })).json;
    assert.ok(antes.nao_lidos >= 1);
    await req('POST', '/gestao/api/comunicados/todos/lido', { cookie: ck });
    assert.equal((await req('GET', '/gestao/api/comunicados', { cookie: ck })).json.nao_lidos, 0);
    const alvo = antes.itens[0].id;
    motor.arquivar(alvo);
    assert.ok(!(await req('GET', '/gestao/api/comunicados', { cookie: ck })).json.itens.some((x) => x.id === alvo));
  });

  await t('app: Academy resolve pela sessão da Academy (com revogação)', async () => {
    const ck = 'academy_sess=' + jwt.sign({ uid: 'a1', jti: 'jti-a1' }, SEGREDO);
    const r = await req('GET', '/academy/api/comunicados', { cookie: ck });
    assert.ok(!r.json.anonimo && r.json.itens.some((x) => x.destaque), 'a faixa de instabilidade devia vir');
    acad.prepare('UPDATE sessions SET revogada = 1 WHERE id = ?').run('jti-a1');
    assert.equal((await req('GET', '/academy/api/comunicados', { cookie: ck })).json.anonimo, true, 'sessão revogada ainda abria');
  });

  await t('widget: servido sob o caminho de cada produto', async () => {
    for (const p of ['/academy', '/gestao', '/vdocs', '/vpe', '/juridico', '/crm', '/finance', '/closet', '/vitrine', '/alta-vista', '/kids', '/music']) {
      const r = await fetch(base + p + '/comunicados.js');
      assert.equal(r.status, 200, p);
      assert.ok((await r.text()).includes('__vsComunicados'), p);
    }
  });

  // ======================= SUPORTE (chat de mão dupla) =======================
  const ckV1 = () => 'vsm_sess=' + jwt.sign({ uid: 'v1' }, SEGREDO);
  const ckV2 = () => 'vsm_sess=' + jwt.sign({ uid: 'v2' }, SEGREDO);
  let conv;
  await t('suporte: cliente abre conversa; a equipe é avisada; nome e e-mail vêm do sistema, não do cliente', async () => {
    const r = await req('POST', '/gestao/api/comunicados/suporte', { cookie: ckV1(), corpo: { assunto: 'Não consigo exportar', texto: 'O botão de exportar não faz nada.', nome: 'Forjado', email: 'forjado@x.com' } });
    assert.equal(r.status, 200, JSON.stringify(r.json));
    conv = r.json.conversa;
    assert.equal(conv.nome, 'Vera Dona'); assert.equal(conv.email.toLowerCase(), 'ana@ex.com');
    assert.equal(conv.mensagens.length, 1);
    assert.ok(avisosStaff.some((a) => /Novo pedido de suporte/.test(a.title)), 'staff não recebeu push');
  });

  await t('suporte: outro usuário do MESMO sistema não lê nem responde a conversa (id não basta)', async () => {
    assert.equal((await req('GET', `/gestao/api/comunicados/suporte/${conv.id}`, { cookie: ckV2() })).status, 404);
    assert.equal((await req('POST', `/gestao/api/comunicados/suporte/${conv.id}`, { cookie: ckV2(), corpo: { texto: 'invasão' } })).status, 404);
    assert.equal((await req('GET', '/gestao/api/comunicados/suporte', { cookie: ckV2() })).json.conversas.length, 0);
  });

  await t('suporte: sessão de OUTRO sistema com o mesmo id não abre a conversa', async () => {
    // Mesmo uid "v1" assinado como cookie do CRM: a conversa é do VSM.
    const r = await req('GET', `/crm/api/comunicados/suporte/${conv.id}`, { cookie: 'crm_sess=' + jwt.sign({ uid: 'v1' }, SEGREDO) });
    assert.ok([401, 404].includes(r.status), 'status ' + r.status);
  });

  await t('suporte: sem sessão é 401; escrita de outra origem é recusada', async () => {
    assert.equal((await req('POST', '/gestao/api/comunicados/suporte', { corpo: { texto: 'oi' } })).status, 401);
    const r = await fetch(base + '/gestao/api/comunicados/suporte', { method: 'POST', headers: { 'content-type': 'application/json', cookie: ckV1(), origin: 'https://site-malicioso.example' }, body: JSON.stringify({ texto: 'oi' }) });
    assert.equal(r.status, 403);
  });

  await t('suporte: equipe responde → cliente vê a resposta, badge e e-mail', async () => {
    const antes = saidos.email.length;
    const r = await req('POST', `/staff/api/suporte-sistemas/${conv.id}/responder`, { quem: 'adm', corpo: { texto: 'Corrigimos, pode tentar de novo.' } });
    assert.equal(r.status, 200, JSON.stringify(r.json));
    assert.equal(r.json.conversa.status, 'respondida');
    assert.equal(saidos.email.length, antes + 1);
    assert.ok(/respondemos a sua mensagem/.test(saidos.email[saidos.email.length - 1].assunto));
    const cx = (await req('GET', '/gestao/api/comunicados', { cookie: ckV1() })).json;
    assert.equal(cx.suporte_nao_lidas, 1);
    const aberta = (await req('GET', `/gestao/api/comunicados/suporte/${conv.id}`, { cookie: ckV1() })).json.conversa;
    assert.equal(aberta.mensagens[1].autor, 'staff');
    assert.equal((await req('GET', '/gestao/api/comunicados', { cookie: ckV1() })).json.suporte_nao_lidas, 0, 'abrir devia zerar');
  });

  await t('suporte: cliente escreve numa conversa resolvida e ela reabre', async () => {
    await req('POST', `/staff/api/suporte-sistemas/${conv.id}/status`, { quem: 'adm', corpo: { status: 'resolvida' } });
    const r = await req('POST', `/gestao/api/comunicados/suporte/${conv.id}`, { cookie: ckV1(), corpo: { texto: 'Voltou a dar erro.' } });
    assert.equal(r.json.conversa.status, 'aberta');
    assert.equal(com.suporte.resumoStaff().aguardando, 1);
  });

  await t('suporte: staff comum não acessa; texto vazio recusado; limite de conversas por dia', async () => {
    assert.equal((await req('GET', '/staff/api/suporte-sistemas', { quem: 'op' })).status, 403);
    assert.equal((await req('POST', '/gestao/api/comunicados/suporte', { cookie: ckV2(), corpo: { texto: '   ' } })).status, 400);
    for (let i = 0; i < 5; i++) await req('POST', '/gestao/api/comunicados/suporte', { cookie: ckV2(), corpo: { texto: 'msg ' + i } });
    assert.equal((await req('POST', '/gestao/api/comunicados/suporte', { cookie: ckV2(), corpo: { texto: 'sexta' } })).status, 429);
  });

  await t('suporte: resposta do staff chega ao celular onde o sistema tem push', async () => {
    const vsmDb = require('../vsm/db').db;
    vsmDb.prepare('INSERT INTO push_subs (endpoint, tenant_id, user_id, dados, criado_em) VALUES (?, ?, ?, ?, ?)')
      .run('https://push.example/v1', 't1', 'v1', JSON.stringify({ endpoint: 'https://push.example/v1', keys: {} }), agora);
    const r = await req('POST', `/staff/api/suporte-sistemas/${conv.id}/responder`, { quem: 'adm', corpo: { texto: 'Ok, ajustado.' } });
    assert.equal(r.json.conversa.avisos.push, true);
    assert.equal(await fontes.pushUsuario('vitrine', 'x', { title: 'x' }), 0, 'Vitrine não tem push: devia ser 0, sem erro');
  });

  // ======================= PREFERÊNCIAS =======================
  await t('preferências: o cliente escolhe "só importantes" e sai de novidades, fica em instabilidade', async () => {
    // Sessão nova da Ana (a anterior foi revogada no teste da Academy).
    acad.prepare('INSERT INTO sessions (id, user_id, criada_em, expira_em) VALUES (?, ?, ?, ?)').run('jti-a1b', 'a1', agora, new Date(Date.now() + 864e5).toISOString());
    const ckA = 'academy_sess=' + jwt.sign({ uid: 'a1', jti: 'jti-a1b' }, SEGREDO);
    const g = (await req('GET', '/academy/api/comunicados/preferencias', { cookie: ckA })).json.preferencias;
    assert.equal(g.email.valor, 'tudo'); assert.ok(!g.email.contato.includes('ana@'), 'e-mail devia vir mascarado');
    const s = await req('POST', '/academy/api/comunicados/preferencias', { cookie: ckA, corpo: { email: 'importantes' } });
    assert.equal(s.json.preferencias.email.valor, 'importantes');
    assert.equal((await motor.previa(rascunho())).canais.email.total, 0, 'novidade não devia ir para a Ana');
    // Instabilidade continua indo para ela (o Beto sai porque pediu "tudo" pelo link, num teste anterior).
    const inst = await motor.previa(rascunho({ categoria: 'instabilidade' }));
    assert.equal(inst.canais.email.total, 1); assert.ok(inst.canais.email.amostra[0].nome.startsWith('Ana'));
    await req('POST', '/academy/api/comunicados/preferencias', { cookie: ckA, corpo: { email: 'tudo' } });
    assert.equal((await motor.previa(rascunho())).canais.email.total, 1);
    assert.equal((await req('POST', '/academy/api/comunicados/preferencias', { cookie: ckA, corpo: { email: 'qualquer' } })).status, 400);
  });

  await t('descadastro em um clique (Gmail/Yahoo): POST com o token na query', async () => {
    const tok = motor.tokenDescadastro('vito@ex.com', 'email');
    const r = await fetch(base + '/comunicados/descadastro?t=' + encodeURIComponent(tok), { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: 'List-Unsubscribe=One-Click' });
    assert.equal(r.status, 200);
    assert.ok(motor.listarDescadastros().some((d) => d.contato === 'vito@ex.com' && d.escopo === 'tudo' && d.origem === 'um-clique'));
    motor.recadastrar('vito@ex.com', 'email');
  });

  // ======================= E-MAIL EM VOLUME (Resend) =======================
  await t('resend: com a chave, o comunicado sai pelo Resend com cabeçalho de descadastro', async () => {
    const fetchReal = global.fetch, chamadas = [];
    global.fetch = async (url, op) => {
      if (String(url).startsWith('https://api.resend.com')) { chamadas.push(JSON.parse(op.body)); return new Response('{"id":"x"}', { status: 200 }); }
      return fetchReal(url, op);
    };
    process.env.RESEND_API_KEY = 're_teste'; process.env.COMUNICADOS_EMAIL_FROM = 'Villela <avisos@villelastay.com.br>';
    try {
      assert.equal(motor.disponibilidade().email.provedor, 'resend');
      const antesGmail = saidos.email.length;
      const c = motor.criar(rascunho({ titulo: 'Via Resend', categoria: 'instabilidade', canais: ['email'], alvos: [{ produto: 'vsm', segmento: 'equipe' }] }), 'adm');
      await motor.disparar(c.id, { autor: 'adm' });
      await motor.processarLote();
      assert.equal(chamadas.length, 1, 'não chamou o Resend');
      assert.equal(saidos.email.length, antesGmail, 'não devia sair pelo Gmail');
      assert.ok(/comunicados\/descadastro\?t=/.test(chamadas[0].headers['List-Unsubscribe']));
      assert.equal(chamadas[0].headers['List-Unsubscribe-Post'], 'List-Unsubscribe=One-Click');
    } finally {
      global.fetch = fetchReal; delete process.env.RESEND_API_KEY; delete process.env.COMUNICADOS_EMAIL_FROM;
    }
    assert.equal(motor.disponibilidade().email.provedor, 'gmail', 'sem a chave volta ao Gmail');
  });

  await t('push de comunicado: aviso no app do Stay Manager passa pela fila (celular) e fica disponível', async () => {
    const c = motor.criar(rascunho({ titulo: 'Push VSM', categoria: 'novidade', canais: ['app'], alvos: [{ produto: 'vsm', segmento: 'donos' }] }), 'adm');
    await motor.disparar(c.id, { autor: 'adm' });
    assert.equal(db.prepare("SELECT status FROM entregas WHERE comunicado_id = ?").get(c.id).status, 'pendente');
    await motor.processarLote();
    assert.equal(db.prepare("SELECT status FROM entregas WHERE comunicado_id = ?").get(c.id).status, 'disponivel');
    assert.equal(motor.obter(c.id).status, 'enviado');
  });

  // ======================= ANEXOS =======================
  const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]), Buffer.alloc(64, 7)]).toString('base64');
  let convAnexo;
  await t('anexos: o cliente manda print; o tipo vem dos BYTES, não do nome', async () => {
    const r = await req('POST', '/gestao/api/comunicados/suporte', { cookie: ckV1(), corpo: { assunto: 'Com print', texto: 'Segue a tela.', anexos: [{ nome: 'tela.exe', dados: 'data:image/png;base64,' + PNG }] } });
    assert.equal(r.status, 200, JSON.stringify(r.json));
    convAnexo = r.json.conversa;
    const a = convAnexo.mensagens[0].anexos[0];
    assert.equal(a.mime, 'image/png'); assert.ok(a.nome.endsWith('.exe'), 'guarda o nome, mas não confia nele');
  });

  await t('anexos: arquivo de tipo proibido e arquivo grande demais são recusados', async () => {
    const zip = Buffer.from('PK\x03\x04' + 'x'.repeat(200)).toString('base64');
    const r1 = await req('POST', `/gestao/api/comunicados/suporte/${convAnexo.id}`, { cookie: ckV1(), corpo: { texto: 'zip', anexos: [{ nome: 'a.zip', dados: zip }] } });
    assert.equal(r1.status, 400); assert.ok(/imagem|PDF/i.test(r1.json.erro));
    const grande = Buffer.concat([Buffer.from([0x25, 0x50, 0x44, 0x46, 0x2D]), Buffer.alloc(6 * 1024 * 1024, 1)]).toString('base64');
    const r2 = await req('POST', `/gestao/api/comunicados/suporte/${convAnexo.id}`, { cookie: ckV1(), corpo: { texto: 'pdf', anexos: [{ nome: 'a.pdf', dados: grande }] } });
    assert.equal(r2.status, 400); assert.ok(/MB/.test(r2.json.erro));
  });

  await t('anexos: só o dono (ou o staff) abre o arquivo', async () => {
    const id = convAnexo.mensagens[0].anexos[0].id;
    const dono = await fetch(base + `/gestao/api/comunicados/suporte/anexo/${id}`, { headers: { cookie: ckV1() } });
    assert.equal(dono.status, 200); assert.equal(dono.headers.get('content-type'), 'image/png');
    assert.equal(dono.headers.get('x-content-type-options'), 'nosniff');
    const outro = await fetch(base + `/gestao/api/comunicados/suporte/anexo/${id}`, { headers: { cookie: ckV2() } });
    assert.equal(outro.status, 404, 'usuário de outra conversa abriu o anexo');
    const anonimo = await fetch(base + `/gestao/api/comunicados/suporte/anexo/${id}`);
    assert.equal(anonimo.status, 401);
    const staff = await fetch(base + `/staff/api/suporte-sistemas/anexo/${id}`, { headers: { 'x-test-user': 'adm' } });
    assert.equal(staff.status, 200);
  });

  // ======================= ALERTA DE CONVERSA ESQUECIDA =======================
  await t('alerta: conversa parada há mais de 24 h avisa UMA vez (push + WhatsApp do dono)', async () => {
    const { db: dbc } = require('./db');
    dbc.prepare("UPDATE conversas SET atualizado_em = ?, status = 'aberta', ultima_origem = 'usuario', alertado_em = NULL WHERE id = ?")
      .run(new Date(Date.now() - 30 * 3600e3).toISOString(), convAnexo.id);
    const antesDono = alertasDono.length, antesStaff = avisosStaff.length;
    const r1 = await com.suporte.alertarEsquecidas();
    assert.ok(r1.alertadas >= 1);
    assert.ok(alertasDono.length > antesDono && avisosStaff.length > antesStaff);
    assert.ok(/sem resposta/.test(alertasDono[alertasDono.length - 1]));
    const r2 = await com.suporte.alertarEsquecidas();
    assert.equal(r2.alertadas, 0, 'avisou de novo a mesma conversa');
    // Cliente escreve: a contagem recomeça.
    await req('POST', `/gestao/api/comunicados/suporte/${convAnexo.id}`, { cookie: ckV1(), corpo: { texto: 'algum retorno?' } });
    assert.equal(com.motor.obter ? true : true, true);
    assert.equal(dbc.prepare('SELECT alertado_em FROM conversas WHERE id = ?').get(convAnexo.id).alertado_em, null);
  });

  // ======================= LGPD =======================
  await t('lgpd: conta excluída no produto some da central (conversas, anexos, leituras) e a entrega vira anônima', async () => {
    const { db: dbc } = require('./db');
    const anexosMod = require('./anexos');
    const antesAnexo = anexosMod.porConversa(convAnexo.id).length;
    assert.ok(antesAnexo >= 1);
    // A Vera é excluída do Stay Manager (a linha some, como numa exclusão real).
    vsm.prepare('DELETE FROM tenant_users WHERE id = ?').run('v1');
    const r = await com.privacidade.rodar();
    assert.ok(r.exclusoes.esquecidas >= 1, JSON.stringify(r.exclusoes));
    assert.equal(dbc.prepare('SELECT COUNT(*) n FROM conversas WHERE produto = ? AND usuario_ref = ?').get('vsm', 'v1').n, 0);
    assert.equal(anexosMod.porConversa(convAnexo.id).length, 0, 'anexo continuou no banco');
    assert.equal(dbc.prepare("SELECT COUNT(*) n FROM entregas WHERE produto = 'vsm' AND usuario_ref = 'v1'").get().n, 0, 'sobrou entrega no nome da pessoa excluída');
    assert.ok(dbc.prepare("SELECT COUNT(*) n FROM entregas WHERE produto = 'vsm' AND usuario_ref = 'v2' AND nome IS NOT NULL").get().n >= 1, 'quem NÃO foi excluído não pode ser anonimizado junto');
    assert.ok(dbc.prepare("SELECT COUNT(*) n FROM entregas WHERE usuario_ref LIKE 'removido:%'").get().n >= 1, 'a entrega devia continuar, anônima');
    // O descadastro continua: quem pediu para não receber não pode voltar a receber.
    motor.descadastrar('quemsaiu@ex.com', 'email', 'tudo');
    await com.privacidade.rodar();
    assert.ok(motor.listarDescadastros().some((d) => d.contato === 'quemsaiu@ex.com'));
  });

  await t('lgpd: produto que não responde NÃO apaga nada (erro de leitura não é exclusão)', async () => {
    const { db: dbc } = require('./db');
    const fonteVit = fontes.obter('vitrine'), orig = fonteVit.situacao;
    dbc.prepare(`INSERT INTO conversas (id, produto, usuario_ref, nome, assunto, status, criado_em, atualizado_em) VALUES ('cx1', 'vitrine', 'u9', 'Zé', 'teste', 'aberta', ?, ?)`).run(agora, agora);
    fonteVit.situacao = () => { throw new Error('banco fora do ar'); };
    try {
      const r = await com.privacidade.rodar();
      assert.ok((r.exclusoes.produtos_sem_resposta || []).some((x) => x.produto === 'vitrine'));
      assert.equal(dbc.prepare("SELECT COUNT(*) n FROM conversas WHERE id = 'cx1'").get().n, 1, 'apagou por causa de um erro');
    } finally { fonteVit.situacao = orig; }
  });

  await t('lgpd: conversa encerrada há mais de 2 anos é apagada; a aberta fica', async () => {
    const { db: dbc } = require('./db');
    const velha = new Date(Date.now() - 800 * 864e5).toISOString();
    dbc.prepare(`INSERT INTO conversas (id, produto, usuario_ref, nome, assunto, status, criado_em, atualizado_em) VALUES ('cv1', 'vitrine', 'u9', 'Zé', 'antiga', 'resolvida', ?, ?)`).run(velha, velha);
    dbc.prepare(`INSERT INTO conversas (id, produto, usuario_ref, nome, assunto, status, criado_em, atualizado_em) VALUES ('cv2', 'vitrine', 'u9', 'Zé', 'antiga aberta', 'aberta', ?, ?)`).run(velha, velha);
    const r = await com.privacidade.aplicarRetencao();
    assert.ok(r.conversas >= 1);
    assert.equal(dbc.prepare("SELECT COUNT(*) n FROM conversas WHERE id = 'cv1'").get().n, 0);
    assert.equal(dbc.prepare("SELECT COUNT(*) n FROM conversas WHERE id = 'cv2'").get().n, 1, 'conversa ABERTA não se apaga por idade');
  });

  // ======================= WHATSAPP PELO NÚMERO PESSOAL =======================
  await t('whatsapp pessoal: sem ponte viva o canal fica indisponível', async () => {
    assert.equal(motor.modoWA(), 'business', 'com modelo configurado o modo é business');
    const tmpl = process.env.COMUNICADOS_WA_TEMPLATE;
    delete process.env.COMUNICADOS_WA_TEMPLATE;
    try {
      assert.equal(motor.modoWA(), 'pessoal');
      const d = motor.disponibilidade().whatsapp;
      assert.equal(d.ok, false); assert.ok(/ponte/.test(d.motivo));
    } finally { process.env.COMUNICADOS_WA_TEMPLATE = tmpl; }
  });

  await t('whatsapp pessoal: a fila do servidor não envia; a ponte pega o lote e devolve o resultado', async () => {
    const tmpl = process.env.COMUNICADOS_WA_TEMPLATE;
    delete process.env.COMUNICADOS_WA_TEMPLATE;
    try {
      const sinal = await req('POST', '/staff/api/comunicados/ponte-wa/sinal', { chave: true, corpo: { numero: '556192113000', conectado: true, teto_dia: 40 } });
      assert.equal(sinal.status, 200);
      const d = motor.disponibilidade().whatsapp;
      assert.equal(d.ok, true); assert.equal(d.modo, 'pessoal');
      const c = motor.criar(rascunho({ titulo: 'Pelo pessoal', categoria: 'instabilidade', canais: ['whatsapp'], alvos: [{ produto: 'academy', segmento: 'todos' }] }), 'adm');
      await motor.disparar(c.id, { autor: 'adm' });
      const antes = saidos.whatsapp.length;
      await motor.processarLote();
      assert.equal(saidos.whatsapp.length, antes, 'o servidor não pode enviar no modo pessoal');
      const lote = (await req('GET', '/staff/api/comunicados/ponte-wa/lote?n=5', { chave: true })).json.itens;
      assert.ok(lote.length >= 1);
      assert.ok(lote[0].texto.includes('Pelo pessoal') && lote[0].texto.includes('\n'), 'texto do canal pessoal tem quebra de linha');
      // Duas passadas da ponte não podem pegar a mesma mensagem.
      const lote2 = (await req('GET', '/staff/api/comunicados/ponte-wa/lote?n=5', { chave: true })).json.itens;
      assert.ok(!lote2.some((x) => x.id === lote[0].id), 'a mesma mensagem saiu em dois lotes');
      await req('POST', '/staff/api/comunicados/ponte-wa/resultado', { chave: true, corpo: { id: lote[0].id, ok: true } });
      const { db: dbc } = require('./db');
      assert.equal(dbc.prepare('SELECT status FROM entregas WHERE id = ?').get(lote[0].id).status, 'enviado');
    } finally { process.env.COMUNICADOS_WA_TEMPLATE = tmpl; }
  });

  await t('teste no app: o aviso entra SÓ na conta do admin e não aparece no histórico', async () => {
    const { db: dbc } = require('./db');
    const c = motor.criar(rascunho({ titulo: 'Teste no app', canais: ['app'], alvos: [{ produto: 'academy', segmento: 'todos' }] }), 'adm');
    const r = await req('POST', `/staff/api/comunicados/${c.id}/teste`, { quem: 'adm', corpo: { email_no_app: 'ana@ex.com' } });
    assert.ok(/Villela Academy/.test(r.json.resultado.app), JSON.stringify(r.json.resultado));
    const entregas = dbc.prepare("SELECT COUNT(*) n FROM entregas WHERE canal = 'app' AND usuario_ref = 'a1' AND comunicado_id <> ?").get(c.id).n;
    assert.ok(entregas >= 1, 'a cópia de teste devia ter uma entrega para a conta do admin');
    assert.equal(motor.obter(c.id).status, 'rascunho', 'o comunicado original tem de continuar rascunho');
    assert.ok(!motor.listar({ limite: 50 }).some((x) => x.teste === 1), 'cópia de teste não pode poluir o histórico');
    // e a conta de teste vê o aviso na caixa dela
    assert.ok(motor.caixa('academy', 'a1').itens.some((x) => x.titulo === 'Teste no app'));
    // conta que não existe no sistema: recusa com frase clara
    const r2 = await req('POST', `/staff/api/comunicados/${c.id}/teste`, { quem: 'adm', corpo: { email_no_app: 'ninguem@ex.com' } });
    assert.ok(/não achei a conta/.test(r2.json.resultado.app));
  });

  await t('staff: as telas de privacidade e descadastro não caem na rota de :id', async () => {
    // "/privacidade" e "/descadastros" parecem um id para o roteador: se forem
    // registradas depois de `/:id`, respondem "não encontrado" em silêncio.
    const p = await req('GET', '/staff/api/comunicados/privacidade', { quem: 'adm' });
    assert.equal(p.status, 200, JSON.stringify(p.json));
    assert.equal(p.json.retencao_dias, 730);
    assert.ok(p.json.whatsapp && p.json.anexos);
    assert.equal((await req('GET', '/staff/api/comunicados/descadastros', { quem: 'adm' })).status, 200);
  });

  // ======================= DICAS ("você sabia?") =======================
  await t('dicas: as sementes entram uma vez e só no sistema delas', async () => {
    assert.equal(com.dicas.semear(), 0, 'montar já semeou; a segunda passada não pode duplicar');
    const academy = com.dicas.listar('academy');
    assert.ok(academy.length >= 5, 'faltaram as dicas iniciais da Academy');
    assert.ok(academy.every((d) => d.produto === 'academy'));
    assert.ok(academy[0].passos.length >= 3, 'dica sem passo a passo não substitui manual');
    assert.equal(com.dicas.listar('closet').length, 0, 'dica da Academy não pode aparecer em outro sistema');
  });

  await t('dicas: uma por abertura, sem repetir, e a pessoa não vê dica de outro sistema', async () => {
    const ck = ckV2();   // Vito, do Stay Manager
    com.dicas.criar({ produto: 'vsm', titulo: 'Dica A do Manager', corpo: 'a', passos: ['passo 1'], ordem: 1 });
    com.dicas.criar({ produto: 'vsm', titulo: 'Dica B do Manager', corpo: 'b', passos: ['passo 1'], ordem: 2 });
    const p1 = (await req('GET', '/gestao/api/comunicados/dicas/proxima', { cookie: ck })).json.dica;
    const p2 = (await req('GET', '/gestao/api/comunicados/dicas/proxima', { cookie: ck })).json.dica;
    const p3 = (await req('GET', '/gestao/api/comunicados/dicas/proxima', { cookie: ck })).json;
    assert.equal(p1.titulo, 'Dica A do Manager');
    assert.equal(p2.titulo, 'Dica B do Manager', 'devia vir OUTRA dica na segunda abertura');
    assert.equal(p3.dica, null, 'acabaram as dicas: o post-it para de aparecer');
    const todas = (await req('GET', '/gestao/api/comunicados/dicas', { cookie: ck })).json;
    assert.equal(todas.itens.length, 2);
    assert.ok(todas.itens.every((d) => d.vista), 'o que já apareceu conta como visto');
    assert.ok(!todas.itens.some((d) => /Academy/i.test(d.titulo)));
  });

  await t('dicas: quem desliga o post-it para de receber, mas continua com a aba', async () => {
    // Vito: a Vera foi excluída no teste da LGPD, e conta excluída não tem sessão.
    const ck = ckV2();
    com.dicas.criar({ produto: 'vsm', titulo: 'Dica C do Manager', corpo: 'c', passos: ['passo'], ordem: 3 });
    assert.ok((await req('GET', '/gestao/api/comunicados/dicas/proxima', { cookie: ck })).json.dica, 'devia ter a dica C');
    await req('POST', '/gestao/api/comunicados/dicas/preferencia', { cookie: ck, corpo: { mostrar: false } });
    assert.equal((await req('GET', '/gestao/api/comunicados/dicas/proxima', { cookie: ck })).json.dica, null);
    const todas = (await req('GET', '/gestao/api/comunicados/dicas', { cookie: ck })).json;
    assert.ok(todas.itens.length >= 3 && todas.mostrar_post_it === false, 'a aba continua listando tudo');
    await req('POST', '/gestao/api/comunicados/dicas/preferencia', { cookie: ck, corpo: { mostrar: true } });
  });

  await t('dicas: staff cria, edita, desliga e exclui; dica sem passo nem texto é recusada', async () => {
    const nova = await req('POST', '/staff/api/comunicados/dicas', { quem: 'adm', corpo: { produto: 'vsm', titulo: 'Dica de teste', passos: ['um', 'dois'], ordem: 90 } });
    assert.equal(nova.status, 201);
    const id = nova.json.dica.id;
    assert.equal((await req('PUT', `/staff/api/comunicados/dicas/${id}`, { quem: 'adm', corpo: { ativa: false } })).json.dica.ativa, false);
    assert.ok(!com.dicas.listar('vsm', { incluirInativas: false }).some((d) => d.id === id), 'dica desligada não vai para o cliente');
    const ruim = await req('POST', '/staff/api/comunicados/dicas', { quem: 'adm', corpo: { produto: 'vsm', titulo: 'Só título' } });
    assert.equal(ruim.status, 400);
    const fora = await req('POST', '/staff/api/comunicados/dicas', { quem: 'adm', corpo: { produto: 'inexistente', titulo: 'x', corpo: 'y' } });
    assert.equal(fora.status, 400);
    assert.equal((await req('DELETE', `/staff/api/comunicados/dicas/${id}`, { quem: 'adm' })).json.ok, true);
    assert.equal((await req('GET', '/staff/api/comunicados/dicas?produto=vsm', { quem: 'op' })).status, 403);
    // A chave LÊ (para o carregador não duplicar) e ESCREVE, mas não apaga.
    assert.equal((await req('GET', '/staff/api/comunicados/dicas?produto=vsm', { chave: true })).status, 200);
    const pelaChave = await req('POST', '/staff/api/comunicados/dicas', { chave: true, corpo: { produto: 'vsm', titulo: 'Dica pela chave', corpo: 'x' } });
    assert.equal(pelaChave.status, 201);
    assert.equal((await req('DELETE', `/staff/api/comunicados/dicas/${pelaChave.json.dica.id}`, { chave: true })).status, 401);
  });

  await t('dicas: a rota /dicas não cai na rota de :id do comunicado', async () => {
    const r = await req('GET', '/staff/api/comunicados/dicas?produto=academy', { quem: 'adm' });
    assert.equal(r.status, 200);
    assert.ok(Array.isArray(r.json.dicas) && r.json.sistemas.length >= 5);
  });

  await t('teste: canal NÃO marcado diz isso, e o teste lembra que o comunicado segue rascunho', async () => {
    const c = motor.criar(rascunho({ titulo: 'Só app', canais: ['app'] }), 'adm');
    const r = (await req('POST', `/staff/api/comunicados/${c.id}/teste`, { quem: 'adm', corpo: {} })).json.resultado;
    assert.ok(/não está marcado/.test(r.whatsapp), JSON.stringify(r));
    assert.ok(/não está marcado/.test(r.email));
    assert.ok(/RASCUNHO/.test(r.lembrete));
  });

  await t('dicas por curso: só quem tem o curso vê; sorteio não repete e prioridade sai antes', async () => {
    // Um curso e uma matrícula de verdade no banco da Academy.
    acad.prepare("INSERT INTO products (id, producer_id, tipo, titulo, slug, status, criado_em) VALUES ('p1', 'a1', 'curso', 'Curso de Teste', 'curso-teste', 'publicado', ?)").run(agora);
    acad.prepare("INSERT INTO enrollments (id, user_id, product_id, status, criado_em) VALUES ('e1', 'a1', 'p1', 'ativa', ?)").run(agora);
    com.dicas.criar({ produto: 'academy', curso_id: 'p1', titulo: 'Dica do Curso de Teste', corpo: 'x', passos: ['passo'] });
    assert.throws(() => com.dicas.criar({ produto: 'academy', curso_id: 'nao-existe', titulo: 'x', corpo: 'y' }), /Curso desconhecido/);

    const doAluno = com.dicas.doUsuario('academy', 'a1', 'p1').itens.map((d) => d.titulo);
    const deOutro = com.dicas.doUsuario('academy', 'a2', 'p1').itens.map((d) => d.titulo);
    assert.ok(doAluno.includes('Dica do Curso de Teste'), 'quem tem o curso devia ver (dentro do curso)');
    assert.ok(!deOutro.includes('Dica do Curso de Teste'), 'quem NÃO tem o curso não pode ver, nem mandando ?curso=');
    assert.ok(deOutro.length >= 5, 'as dicas do sistema continuam valendo para todos');
    assert.ok(!com.dicas.doUsuario('academy', 'a1').itens.some((d) => d.titulo === 'Dica do Curso de Teste'), 'fora do curso, só as gerais');

    // O PRODUTOR vê as dicas do próprio curso mesmo sem matrícula nele (a1 é dono de p2, matriculado só em p1).
    acad.prepare("INSERT INTO products (id, producer_id, tipo, titulo, slug, status, criado_em) VALUES ('p2', 'a1', 'curso', 'Curso do Produtor', 'curso-produtor', 'publicado', ?)").run(agora);
    com.dicas.criar({ produto: 'academy', curso_id: 'p2', titulo: 'Dica do Curso do Produtor', corpo: 'x', passos: ['passo'] });
    assert.ok(com.dicas.doUsuario('academy', 'a1', 'p2').itens.map((d) => d.titulo).includes('Dica do Curso do Produtor'), 'o produtor devia ver a dica do próprio curso');
    assert.ok(!com.dicas.doUsuario('academy', 'a2', 'p2').itens.map((d) => d.titulo).includes('Dica do Curso do Produtor'), 'quem não é aluno nem produtor não vê');

    // Sorteio: esgota tudo sem repetir, e a prioridade (ordem < 100) vem antes.
    com.dicas.criar({ produto: 'academy', titulo: 'Boas-vindas', corpo: 'primeira', ordem: 1 });
    const vistas = [];
    for (let i = 0; i < 12; i++) { const d = com.dicas.proxima('academy', 'a2'); if (!d) break; vistas.push(d.titulo); com.dicas.marcarVista('academy', 'a2', d.id); }
    assert.equal(vistas[0], 'Boas-vindas', 'dica de prioridade tinha de vir primeiro');
    assert.equal(new Set(vistas).size, vistas.length, 'sorteio repetiu dica');
    assert.equal(com.dicas.proxima('academy', 'a2'), null, 'acabaram as dicas: o post-it para');
  });

  await t('dicas por curso: dono de 2 cursos, com o curso A aberto, NUNCA recebe dica do B (o defeito do Homem Essencial)', async () => {
    // a1 é dono de p2 e matriculado em p1 (teste anterior). Dono também de p3.
    acad.prepare("INSERT INTO products (id, producer_id, tipo, titulo, slug, status, criado_em) VALUES ('p3', 'a1', 'curso', 'Curso B', 'curso-b', 'publicado', ?)").run(agora);
    for (let i = 0; i < 6; i++) com.dicas.criar({ produto: 'academy', curso_id: 'p3', titulo: 'Dica do Curso B ' + i, corpo: 'b', passos: ['passo'] });
    for (let i = 0; i < 3; i++) com.dicas.criar({ produto: 'academy', curso_id: 'p2', titulo: 'Dica do Curso A ' + i, corpo: 'a', passos: ['passo'] });
    acad.prepare('INSERT INTO sessions (id, user_id, criada_em, expira_em) VALUES (?, ?, ?, ?)').run('jti-a1-dicas', 'a1', agora, new Date(Date.now() + 864e5).toISOString());
    const ck = 'academy_sess=' + jwt.sign({ uid: 'a1', jti: 'jti-a1-dicas' }, SEGREDO);
    const daB = new Set(com.dicas.listar('academy').filter((d) => d.curso_id === 'p3').map((d) => d.id));
    const daA = new Set(com.dicas.listar('academy').filter((d) => d.curso_id === 'p2').map((d) => d.id));
    const vistas = [];
    for (let i = 0; i < 40; i++) {
      const d = (await req('GET', '/academy/api/comunicados/dicas/proxima?curso=p2', { cookie: ck })).json.dica;
      if (!d) break;
      vistas.push(d.id);
    }
    assert.ok(vistas.length > 0, 'devia ter dica para mostrar');
    assert.ok(!vistas.some((id) => daB.has(id)), 'com o curso A aberto veio dica do curso B');
    assert.ok(vistas.some((id) => daA.has(id)), 'as dicas do curso A deviam aparecer dentro dele');
    assert.ok(vistas.every((id) => daA.has(id) || !com.dicas.obter(id).curso_id), 'só gerais ou do curso A');
    assert.equal(new Set(vistas).size, vistas.length, 'repetiu dica');
    // A aba, com o curso A aberto: gerais + A, nunca B; as do curso vêm primeiro.
    const aba = (await req('GET', '/academy/api/comunicados/dicas?curso=p2', { cookie: ck })).json;
    assert.equal(aba.curso, 'p2');
    assert.ok(!aba.itens.some((d) => daB.has(d.id)), 'a aba mostrou dica do curso B');
    assert.ok(aba.itens[0].do_curso, 'as do curso aberto vêm primeiro');
    // Fora de curso: só as gerais (e a aba avisa).
    const fora = (await req('GET', '/academy/api/comunicados/dicas', { cookie: ck })).json;
    assert.equal(fora.curso, '');
    assert.ok(fora.tem_cursos && fora.itens.every((d) => !d.do_curso), 'fora de curso só as gerais');
    // Curso que não é dele (nem matrícula nem produção) é ignorado: só as gerais.
    acad.prepare("INSERT INTO products (id, producer_id, tipo, titulo, slug, status, criado_em) VALUES ('p4', 'a2', 'curso', 'Curso alheio', 'curso-alheio', 'publicado', ?)").run(agora);
    com.dicas.criar({ produto: 'academy', curso_id: 'p4', titulo: 'Dica do curso alheio', corpo: 'x', passos: ['passo'] });
    const alheio = (await req('GET', '/academy/api/comunicados/dicas?curso=p4', { cookie: ck })).json;
    assert.equal(alheio.curso, '', 'curso alheio não pode valer');
    assert.ok(!alheio.itens.some((d) => d.titulo === 'Dica do curso alheio'));
  });

  await t('dicas SÓ do curso (a tela do Estude marca <html data-vs-so-curso>): as gerais não entram no sorteio nem são gastas como vistas', async () => {
    // um aluno novo (nada visto) matriculado num curso com duas dicas; no sistema há várias dicas gerais
    insU.run('a9', 'Aluna do Estude', 'a9@t.com', '', 'ativo', '{}', agora);
    acad.prepare("INSERT INTO products (id, producer_id, tipo, titulo, slug, status, criado_em) VALUES ('p9', 'a2', 'curso', 'Curso com Estude', 'curso-estude', 'publicado', ?)").run(agora);
    acad.prepare("INSERT INTO enrollments (id, user_id, product_id, status, criado_em) VALUES ('e9', 'a9', 'p9', 'ativa', ?)").run(agora);
    for (const n of [1, 2]) com.dicas.criar({ produto: 'academy', curso_id: 'p9', titulo: 'Dica do Estude ' + n, corpo: 'x', passos: ['passo'] });
    acad.prepare('INSERT INTO sessions (id, user_id, criada_em, expira_em) VALUES (?, ?, ?, ?)').run('jti-a9-dicas', 'a9', agora, new Date(Date.now() + 864e5).toISOString());
    const ck = 'academy_sess=' + jwt.sign({ uid: 'a9', jti: 'jti-a9-dicas' }, SEGREDO);
    const gerais = com.dicas.listar('academy', { incluirInativas: false }).filter((d) => !d.curso_id).length;
    assert.ok(gerais >= 5, 'o teste precisa de dicas gerais para provar que elas ficam de fora');
    const nVistas = () => db.prepare("SELECT COUNT(*) n FROM dicas_vistas WHERE produto = 'academy' AND usuario_ref = 'a9'").get().n;
    const vistas = [];
    for (let i = 0; i < 10; i++) {
      const d = (await req('GET', '/academy/api/comunicados/dicas/proxima?curso=p9&so_curso=1', { cookie: ck })).json.dica;
      if (!d) break;
      vistas.push(d.titulo);
    }
    assert.deepEqual(vistas.slice().sort(), ['Dica do Estude 1', 'Dica do Estude 2'], 'só as dicas do curso, e todas elas');
    assert.equal(nVistas(), 2, 'nenhuma dica geral foi "queimada" como vista');
    // a aba, na mesma tela: só as do curso
    const aba = (await req('GET', '/academy/api/comunicados/dicas?curso=p9&so_curso=1', { cookie: ck })).json;
    assert.deepEqual([aba.curso, aba.itens.length, aba.itens.every((d) => d.do_curso && d.vista)], ['p9', 2, true]);
    // pedido "só do curso" com curso que não é da pessoa (ou sem curso): não sorteia nada — e não gasta dica geral
    for (const qs of ['?curso=p2&so_curso=1', '?so_curso=1']) assert.equal((await req('GET', '/academy/api/comunicados/dicas/proxima' + qs, { cookie: ck })).json.dica, null, qs);
    assert.equal(nVistas(), 2);
    // saiu do Estude (sem a marca): as gerais continuam todas lá, por ver
    const fora = (await req('GET', '/academy/api/comunicados/dicas/proxima?curso=p9', { cookie: ck })).json.dica;
    assert.ok(fora && !com.dicas.obter(fora.id).curso_id, 'fora do Estude a dica geral aparece — ela não tinha sido gasta');
    // o widget: lê a marca que o app põe e a leva ao servidor, junto do curso
    const js = require('fs').readFileSync(path.join(__dirname, 'widget.js'), 'utf8');
    assert.ok(js.includes("hasAttribute('data-vs-so-curso')") && js.includes("(soDoCurso() ? '&so_curso=1' : '')"), 'o widget não leva a marca ao servidor');
  });

  // ---- segunda revisão do Estude, 11/10/2026 (D1, D2 e a exclusão das dicas) ----
  await t('dicas · D2: quem TEM o curso por cortesia, assinatura ou clube (sem linha de matrícula) recebe as dicas dele — pela mesma regra de acesso da Academy', async () => {
    const sub = (id, u, produto, status = 'ativa') => acad.prepare("INSERT INTO subscriptions (id, user_id, product_id, status, criado_em) VALUES (?, ?, ?, ?, ?)").run(id, u, produto, status, agora);
    acad.prepare("INSERT INTO products (id, producer_id, tipo, titulo, slug, status, criado_em) VALUES ('pc', 'a2', 'curso', 'Curso da Cortesia', 'curso-cortesia', 'publicado', ?)").run(agora);
    acad.prepare("INSERT INTO products (id, producer_id, tipo, titulo, slug, status, criado_em) VALUES ('pclube', 'a2', 'clube', 'Clube', 'clube-teste', 'publicado', ?)").run(agora);
    acad.prepare("INSERT INTO club_items (club_product_id, product_id, criado_em) VALUES ('pclube', 'pc', ?)").run(agora);
    com.dicas.criar({ produto: 'academy', curso_id: 'pc', titulo: 'Dica do Curso da Cortesia', corpo: 'x', passos: ['passo'] });
    for (const [id, nome] of [['c1', 'Cortesia'], ['c2', 'Assinante'], ['c3', 'Do Clube'], ['c4', 'Sem Nada'], ['c5', 'Assinatura Cancelada']]) insU.run(id, nome, id + '@t.com', '', 'ativo', '{}', agora);
    acad.prepare("UPDATE users SET cortesia = 1 WHERE id = 'c1'").run();
    sub('s-c2', 'c2', 'pc'); sub('s-c3', 'c3', 'pclube'); sub('s-c5', 'c5', 'pc', 'cancelada');
    const ve = (ref) => com.dicas.doUsuario('academy', ref, 'pc').itens.some((d) => d.titulo === 'Dica do Curso da Cortesia');
    assert.deepEqual([ve('c1'), ve('c2'), ve('c3')], [true, true, true], 'cortesia total, assinatura do produto e clube que o inclui');
    assert.deepEqual([ve('c4'), ve('c5')], [false, false], 'quem não tem o curso (ou cancelou) continua sem ver');
    assert.equal(fontes.temCurso('academy', 'c1', 'pc'), true);
    assert.equal(fontes.temCurso('academy', 'c1', 'nao-existe'), false, 'cortesia não inventa curso');
    // sistema sem `temCurso` próprio cai na lista de cursos da pessoa (e sem lista, não tem)
    assert.equal(fontes.temCurso('vsm', 'qualquer', 'x'), false);
    // o sorteio também: a dica do curso sai para quem entrou por cortesia
    const sorteadas = [];
    for (let i = 0; i < 40; i++) { const d = com.dicas.proxima('academy', 'c1', 'pc'); if (!d) break; sorteadas.push(d.titulo); com.dicas.marcarVista('academy', 'c1', d.id); }
    assert.ok(sorteadas.includes('Dica do Curso da Cortesia'));
  });

  await t('dicas · curso EM BREVE (pausado) recebe dica: aparece na lista do painel e o aluno de cortesia a vê', async () => {
    // O curso "em breve" tem página, amostra e aluno de cortesia ANTES de abrir a venda — é
    // justamente quando as dicas precisam estar escritas. Enquanto o filtro era só
    // publicado/aprovado, o curso novo nem aparecia na lista para receber a primeira dica.
    acad.prepare("INSERT INTO products (id, producer_id, tipo, titulo, slug, status, criado_em) VALUES ('pbreve', 'a2', 'curso', 'Curso Em Breve', 'curso-em-breve', 'pausado', ?)").run(agora);
    com.dicas.criar({ produto: 'academy', curso_id: 'pbreve', titulo: 'Dica do Curso Em Breve', corpo: 'x', passos: ['passo'] });
    assert.ok(fontes.cursosDe('academy').some((c) => c.id === 'pbreve'), 'curso em breve sumiu da lista do painel de dicas');
    insU.run('c6', 'Filha com Cortesia', 'c6@t.com', '', 'ativo', '{}', agora);
    acad.prepare("UPDATE users SET cortesia = 1 WHERE id = 'c6'").run();
    assert.equal(fontes.temCurso('academy', 'c6', 'pbreve'), true, 'cortesia em curso em breve não foi reconhecida');
    assert.ok(com.dicas.doUsuario('academy', 'c6', 'pbreve').itens.some((d) => d.titulo === 'Dica do Curso Em Breve'));
    // e o produtor dono continua vendo o curso dele na lista pessoal
    assert.ok(fontes.cursosDoUsuario('academy', 'a2').includes('pbreve'));
    // curso em RASCUNHO segue fora: não tem página nem aluno
    acad.prepare("INSERT INTO products (id, producer_id, tipo, titulo, slug, status, criado_em) VALUES ('prasc', 'a2', 'curso', 'Curso Rascunho', 'curso-rascunho', 'rascunho', ?)").run(agora);
    assert.ok(!fontes.cursosDe('academy').some((c) => c.id === 'prasc'), 'rascunho não entra na lista de dicas');
    assert.equal(fontes.temCurso('academy', 'c6', 'prasc'), false);
  });

  await t('dicas · D1: curso que hospeda o Estude só recebe as dicas DELE — quem decide é o servidor, com ou sem a marca da página (rede lenta não gasta dica geral dentro do Estude)', async () => {
    // o curso p9 (do teste do Estude, acima) passa a hospedar um percurso PUBLICADO
    insU.run('a10', 'Aluna da Rede Lenta', 'a10@t.com', '', 'ativo', '{}', agora);
    acad.prepare("INSERT INTO enrollments (id, user_id, product_id, status, criado_em) VALUES ('e10', 'a10', 'p9', 'ativa', ?)").run(agora);
    acad.prepare("INSERT INTO est_escopos (id, product_id, slug, tipo, titulo, status, criado_em, atualizado_em) VALUES ('esc-p9', 'p9', 'percurso', 'edital', 'Percurso', 'publicado', ?, ?)").run(agora, agora);
    assert.equal(fontes.soDicasDoCurso('academy', 'p9'), true);
    acad.prepare('INSERT INTO sessions (id, user_id, criada_em, expira_em) VALUES (?, ?, ?, ?)').run('jti-a10-dicas', 'a10', agora, new Date(Date.now() + 864e5).toISOString());
    const ck = 'academy_sess=' + jwt.sign({ uid: 'a10', jti: 'jti-a10-dicas' }, SEGREDO);
    const nVistas = () => db.prepare("SELECT COUNT(*) n FROM dicas_vistas WHERE produto = 'academy' AND usuario_ref = 'a10'").get().n;
    // a página AINDA NÃO marcou "só do curso" (o pedido vai sem &so_curso=1): mesmo assim só saem as do curso
    const vistas = [];
    for (let i = 0; i < 10; i++) { const d = (await req('GET', '/academy/api/comunicados/dicas/proxima?curso=p9', { cookie: ck })).json.dica; if (!d) break; vistas.push(d.titulo); }
    assert.deepEqual(vistas.slice().sort(), ['Dica do Estude 1', 'Dica do Estude 2'], 'nenhuma dica geral dentro do Estude');
    assert.equal(nVistas(), 2, 'e nenhuma geral gravada como vista');
    const aba = (await req('GET', '/academy/api/comunicados/dicas?curso=p9', { cookie: ck })).json;
    assert.ok(aba.itens.length === 2 && aba.itens.every((d) => d.do_curso));
    // percurso PARTICULAR de um aluno ou em rascunho não muda o curso comum
    acad.prepare("INSERT INTO est_escopos (id, product_id, slug, tipo, titulo, status, dono_user_id, criado_em, atualizado_em) VALUES ('esc-p1', 'p1', 'meu', 'edital', 'Meu', 'publicado', 'a1', ?, ?)").run(agora, agora);
    acad.prepare("INSERT INTO est_escopos (id, product_id, slug, tipo, titulo, status, criado_em, atualizado_em) VALUES ('esc-p2', 'p2', 'rasc', 'edital', 'Rascunho', 'rascunho', ?, ?)").run(agora, agora);
    assert.deepEqual([fontes.soDicasDoCurso('academy', 'p1'), fontes.soDicasDoCurso('academy', 'p2'), fontes.soDicasDoCurso('vsm', 'x')], [false, false, false]);
    // curso de MÚSICA recebe só as dicas dele (as gerais falam de prompts/agentes/audiobook que ele não tem)
    acad.prepare("INSERT INTO products (id, producer_id, tipo, titulo, slug, categoria, status, criado_em) VALUES ('pm1', 'a1', 'curso', 'Curso de Música', 'curso-musica', 'musica', 'publicado', ?)").run(agora);
    assert.equal(fontes.soDicasDoCurso('academy', 'pm1'), true);
    // fora do curso, as gerais continuam por ver
    const fora =(await req('GET', '/academy/api/comunicados/dicas/proxima', { cookie: ck })).json.dica;
    assert.ok(fora && !com.dicas.obter(fora.id).curso_id);
    // o widget: espera a página dizer que a tela se definiu, e não põe dois post-its
    const js = require('fs').readFileSync(path.join(__dirname, 'widget.js'), 'utf8');
    assert.ok(js.includes("hasAttribute('data-vs-aguarde')") && js.includes('buscandoPostIt = true'), 'o widget não espera a tela nem trava o segundo pedido');
    // primeira visita: o post-it vem depois do balão; login sem recarregar: o app avisa o widget
    assert.ok(js.includes('if (!E.aberto) mostrarPostIt()'), 'o balão de primeira visita engole o post-it');
    const app = require('fs').readFileSync(path.join(__dirname, '..', 'academy', 'app-cliente.js'), 'utf8');
    assert.ok(app.includes("new CustomEvent('vs:sessao')") && app.split('.then(entrou)').length === 3, 'login/cadastro não avisam o widget');
  });

  await t('dicas · LGPD: conta excluída some também das dicas vistas e da preferência do post-it', async () => {
    const privacidade = require('./privacidade');
    com.dicas.definirPref('academy', 'a10', false);
    const n = () => db.prepare("SELECT (SELECT COUNT(*) FROM dicas_vistas WHERE produto = 'academy' AND usuario_ref = 'a10') + (SELECT COUNT(*) FROM dicas_pref WHERE produto = 'academy' AND usuario_ref = 'a10') n").get().n;
    assert.ok(n() >= 3);
    // quem só aparece nas dicas também é conferido pela reconciliação diária
    acad.prepare("UPDATE users SET status = 'excluido' WHERE id = 'a10'").run();
    const r = await privacidade.reconciliar();
    assert.ok(r.esquecidas >= 1, JSON.stringify(r));
    assert.equal(n(), 0, 'nada das dicas ficou');
  });

  await t('hóspedes: entram como público, com os segmentos da Área do Hóspede', async () => {
    const f = fontes.obter('hospede');
    assert.equal((await f.listar('todos')).length, 2, 'inativo não entra');
    assert.deepEqual((await f.listar('nunca_entraram')).map((x) => x.ref), ['h2']);
    const p = await motor.previa({ titulo: 'x', corpo: 'y', categoria: 'instabilidade', alvos: [{ produto: 'hospede', segmento: 'todos' }], canais: ['app', 'email', 'whatsapp'] });
    assert.equal(p.canais.email.total, 2);
    assert.equal(p.canais.whatsapp.total, 1, 'só quem tem telefone');
  });

  await t('hóspedes: a sessão é o cookie do hóspede (tipo hospede) e o push usa o do server.js', async () => {
    const ck = 'hospede_token=' + jwt.sign({ tipo: 'hospede', hid: 'h1' }, SEGREDO);
    const r = await req('GET', '/hospede/api/comunicados', { cookie: ck });
    assert.equal(r.json.produto, 'Área do Hóspede');
    const errado = await req('GET', '/hospede/api/comunicados', { cookie: 'hospede_token=' + jwt.sign({ tipo: 'staff', hid: 'h1' }, SEGREDO) });
    assert.equal(errado.json.anonimo, true, 'token de outro tipo não abre a Área do Hóspede');
    const inativo = await req('GET', '/hospede/api/comunicados', { cookie: 'hospede_token=' + jwt.sign({ tipo: 'hospede', hid: 'h3' }, SEGREDO) });
    assert.equal(inativo.json.anonimo, true, 'conta inativa não abre');
    const antes = pushHospede.length;
    const c = motor.criar({ titulo: 'Aviso aos hóspedes', corpo: 'texto', categoria: 'instabilidade', alvos: [{ produto: 'hospede', segmento: 'todos' }], canais: ['app'] }, 'adm');
    await motor.disparar(c.id, { autor: 'adm' });
    await motor.processarLote();
    assert.ok(pushHospede.length > antes, 'o aviso no app devia disparar o push do hóspede');
  });

  await t('staff: rascunho enviado não se edita; excluir só rascunho', async () => {
    assert.equal((await req('PUT', `/staff/api/comunicados/${id1}`, { quem: 'adm', corpo: { titulo: 'x' } })).status, 409);
    assert.equal((await req('DELETE', `/staff/api/comunicados/${id1}`, { quem: 'adm' })).status, 409);
    assert.equal((await req('DELETE', `/staff/api/comunicados/${idChave}`, { quem: 'adm' })).status, 200);
  });

  await t('trava: todo sistema de fontes.js está classificado em clientes/motor.js (sistema novo vive em DOIS lugares)', async () => {
    const motor = require('../clientes/motor');
    const cat = motor.catalogo();
    const sem = cat.filter((c) => c.sem_classificacao).map((c) => c.chave);
    assert.deepEqual(sem, [], 'sistema(s) em comunicados/fontes.js sem leitor/FORA/EXTRAS em clientes/motor.js: ' + sem.join(', '));
    const chaves = cat.map((c) => c.chave);
    assert.equal(new Set(chaves).size, chaves.length, 'sistema duplicado no catálogo de clientes');
  });

  srv.close();
  com.desligarFila();
  console.log(`\n${ok} ok, ${falhas.length} falha(s).`);
  if (falhas.length) { falhas.forEach((f) => console.log(` - ${f.nome}: ${f.erro}`)); process.exit(1); }
  process.exit(0);
})();
