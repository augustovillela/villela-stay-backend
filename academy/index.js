// =====================================================================
// Villela Academy Marketplace — montagem no app Express.
// Uso no server.js (antes dos express.static e do app.listen):
//   require('./academy').montar(app, { express, requireAuth, requireAdmin,
//     enviarEmail, alertaAugusto, jwtSecret });
//
// Plataforma de cursos online e produtos digitais (marketplace multi-
// produtor): landing em /academy, painel em /academy/app (sessão própria
// 'academy_sess'), administração da plataforma em /staff/api/academy/*.
// SQLite próprio em DATA_DIR/academy/. FASE 1 = fundação (usuários,
// papéis, permissões, dashboards, auditoria) — roadmap em ROADMAP.md.
// =====================================================================
'use strict';
const repo = require('./repo');
const billing = require('./billing');
const { registrarRotasCliente } = require('./rotas-cliente');
const { registrarRotasConteudo } = require('./rotas-conteudo');
const { registrarRotasCheckout, registrarRotasCheckoutStaff } = require('./rotas-checkout');
const { registrarRotasAfiliado, registrarRotasAfiliadoStaff } = require('./rotas-afiliado');
const { registrarRotasAssinaturas, registrarRotasAssinaturasStaff } = require('./rotas-assinaturas');
const { registrarRotasIA, registrarRotasIAStaff } = require('./rotas-ia');
const { registrarRotasGovernanca, registrarRotasGovernancaStaff } = require('./rotas-governanca');
const { registrarRotasStaff } = require('./rotas-staff');
const { registrarRotasInterativo, registrarRotasInterativoStaff } = require('./rotas-interativo');
const { registrarRotasJornada, registrarRotasJornadaStaff } = require('./rotas-jornada');
const { registrarRotasEcossistema, registrarRotasEcossistemaStaff, rotinaLembretes } = require('./rotas-ecossistema');
const { registrarRotasEstudo, registrarRotasEstudoStaff } = require('./rotas-estudo');
const { registrarRotasAmostras, registrarRotasAmostrasStaff } = require('./rotas-amostras');
const { registrarPaginas } = require('./paginas');
const tokensApi = require('./tokens-api');
const webhookMP = require('../nucleo/webhook-mp');

function montar(app, injected = {}) {
  const { express, requireAuth, requireAdmin, requirePublishOrAdmin, alertaAugusto, mpFetch, jwtSecret } = injected;
  if (!express || !requireAuth || !requireAdmin || !jwtSecret) {
    throw new Error('academy.montar: faltam deps (express, requireAuth, requireAdmin, jwtSecret).');
  }
  repo.semear(); // config comercial padrão (upsert idempotente)

  // SEO: o sitemap de academia.villelastay.com.br leva cada CURSO publicado e
  // cada produtor — são as páginas que trazem gente de busca. Sem isto o mapa
  // teria só a landing e o marketplace, e o Google descobriria o catálogo no
  // passo a passo dos links (quando descobrisse).
  try {
    const ct2 = require('./repo-conteudo');
    require('../nucleo/seo').registrar('/academy', () => {
      const cursos = ct2.Marketplace.listar({ n: 200 });
      const produtores = [...new Set(cursos.map(c => c.produtor_slug).filter(Boolean))];
      return [
        ...cursos.map(c => ({ url: `/academy/cursos/${c.slug}`, atualizado: c.atualizado_em })),
        ...produtores.map(s => ({ url: `/academy/produtores/${s}` })),
      ];
    });
  } catch (e) { /* SEO é acessório: nunca derruba a montagem do módulo */ }
  const notificar = (m) => Promise.resolve((alertaAugusto || (async () => {}))(m)).catch(() => {});
  billing.configurar({ mpFetch, notificar });
  const carteiraIA = require('./carteira-ia');
  carteiraIA.configurar({ mpFetch, notificar }); // recarga da carteira de IA + alerta de câmbio parado
  // PTAX do dia (câmbio da cobrança de IA): ao subir e a cada 6 horas. O resultado vai para o log
  // do serviço — é como se confere, depois de um deploy, se o Banco Central responde dali.
  if (String(process.env.ACADEMY_ROTINAS || 'on').toLowerCase() !== 'off') {
    const ptax = () => carteiraIA.atualizarPTAX()
      .then(r => console.log(r.ok ? `[academy] PTAX atualizado: ${r.valor} (${r.cotado_em})` : `[academy] PTAX NÃO atualizou: ${r.erro}`)).catch(() => {});
    const t0 = setTimeout(ptax, 8000); if (t0.unref) t0.unref();
    const tp = setInterval(ptax, 6 * 3600e3); if (tp.unref) tp.unref();
  }
  require('./storage').configurar({ segredo: jwtSecret }); // URLs assinadas (F7)
  // EXPURGO do áudio da prova oral (guarda de 6 meses — estudo/pedidos.js): ao subir e uma vez por dia.
  // Falha do armazenamento não derruba nada: o que não saiu hoje sai amanhã.
  if (String(process.env.ACADEMY_ROTINAS || 'on').toLowerCase() !== 'off') {
    const expurgo = () => require('./estudo/pedidos').expurgarAudios()
      .then(r => { if (r.vencidos) console.log(`[academy] áudios de prova oral fora do prazo: ${r.apagados} apagado(s), ${r.falhas} falha(s)`); }).catch(() => {});
    const te0 = setTimeout(expurgo, 20000); if (te0.unref) te0.unref();
    const te = setInterval(expurgo, 24 * 3600e3); if (te.unref) te.unref();
  }
  const emails = require('./emails');
  emails.configurar({ enviarEmail: injected.enviarEmail }); // e-mails transacionais (F8)

  // rotina F8: lembrete de pedido abandonado (1x/h; ACADEMY_ROTINAS=off desliga)
  if (String(process.env.ACADEMY_ROTINAS || 'on').toLowerCase() !== 'off') {
    const t = setInterval(() => { emails.processarPedidosAbandonados(emails.base()).catch(() => {}); }, 3600e3);
    if (t.unref) t.unref();
    // lembrete de live (~1h antes) só para quem se inscreveu — a cada 10 min
    const tl = setInterval(() => { try { rotinaLembretes(); } catch (_) {} }, 10 * 60e3);
    if (tl.unref) tl.unref();
  }

  // hardening (F10): headers de segurança em tudo do módulo; rate limit de API
  // por IP só em produção (600 req/min — generoso; o teste local fica livre)
  app.use('/academy', (req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    next();
  });
  if (process.env.NODE_ENV !== 'development') {
    const janelas = new Map();
    app.use('/academy/api', (req, res, next) => {
      const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'ip').split(',')[0].trim();
      const agora = Math.floor(Date.now() / 60000);
      const chave = ip + ':' + agora;
      const n = (janelas.get(chave) || 0) + 1;
      janelas.set(chave, n);
      if (janelas.size > 10000) janelas.clear(); // higiene simples
      if (n > 600) return res.status(429).json({ erro: 'Muitas requisições — aguarde um minuto.' });
      next();
    });
  }

  // ABA ABERTA DURANTE UM DEPLOY: toda resposta da API diz qual versão da TELA o servidor está servindo
  // (paginas.VERSAO_TELA — muda quando sobe o ?v= de qualquer arquivo de tela). A página compara com a versão
  // com que foi carregada e, se for outra, mostra "Há uma versão nova — Atualizar" (app-cliente.js › conferirVersao).
  app.use('/academy/api', (req, res, next) => { const v = require('./paginas').VERSAO_TELA; if (v) res.setHeader('X-Academy-Tela', v); next(); });

  // o aceite de valor da IA (cabecalho X-IA-Aceite) vale para a requisicao inteira; precisa vir antes das rotas
  app.use('/academy/api', require('./ia').middlewareAceite);

  // Token de API temporário (nucleo/tokens-api.js; lista desta casa em tokens-api.js): aceito SÓ onde a
  // PUBLISH_KEY já valia, e só nas rotas da lista. Sem token no pedido, a guarda é a de sempre.
  // Emitir/revogar = sessão de admin no Portal Staff (🔑 Tokens de API).
  tokensApi.registrar();
  const guardaPA = requirePublishOrAdmin ? require('../nucleo/tokens-api').guarda(tokensApi.SISTEMA, requirePublishOrAdmin) : undefined;
  registrarRotasStaff(app, { requireAuth, requireAdmin, requirePublishOrAdmin: guardaPA, jwtSecret });
  registrarRotasCheckoutStaff(app, { requireAuth, requireAdmin });
  const cliente = registrarRotasCliente(app, { jwtSecret });
  require('../nucleo/piloto-precos').registrar(app,requireAuth,requireAdmin);
  require('./ofertas').montar(app, cliente.requireUsuario, requireAuth, requireAdmin);
  registrarRotasConteudo(app, { requireUsuario: cliente.requireUsuario, requirePapel: cliente.requirePapel });
  registrarRotasCheckout(app, { requireUsuario: cliente.requireUsuario, requirePapel: cliente.requirePapel });
  registrarRotasAfiliado(app, { requireUsuario: cliente.requireUsuario, requirePapel: cliente.requirePapel });
  registrarRotasAfiliadoStaff(app, { requireAuth, requireAdmin });
  registrarRotasAssinaturas(app, { requireUsuario: cliente.requireUsuario, requirePapel: cliente.requirePapel });
  registrarRotasAssinaturasStaff(app, { requireAuth, requireAdmin });
  registrarRotasIA(app, { requireUsuario: cliente.requireUsuario, requirePapel: cliente.requirePapel });
  registrarRotasIAStaff(app, { requireAuth, requireAdmin });
  registrarRotasGovernanca(app, { requireUsuario: cliente.requireUsuario, requirePapel: cliente.requirePapel });
  registrarRotasGovernancaStaff(app, { requireAuth, requireAdmin });
  registrarRotasInterativo(app, { requireUsuario: cliente.requireUsuario, requirePapel: cliente.requirePapel });
  registrarRotasInterativoStaff(app, { requirePublishOrAdmin: guardaPA, requireAuth, requireAdmin });
  registrarRotasJornada(app, { requireUsuario: cliente.requireUsuario, requirePapel: cliente.requirePapel });
  registrarRotasJornadaStaff(app, { requirePublishOrAdmin: guardaPA, requireAuth, requireAdmin });
  registrarRotasEcossistema(app, { requireUsuario: cliente.requireUsuario, requirePapel: cliente.requirePapel });
  registrarRotasEcossistemaStaff(app, { requirePublishOrAdmin: guardaPA, requireAuth, requireAdmin });
  registrarRotasEstudo(app, { requireUsuario: cliente.requireUsuario, requirePapel: cliente.requirePapel });
  registrarRotasEstudoStaff(app, { requirePublishOrAdmin: guardaPA, requireAuth, requireAdmin });
  registrarRotasAmostras(app); // amostras grátis: leitura pública (depois do no-store padrão de /academy/api)
  registrarRotasAmostrasStaff(app, { requirePublishOrAdmin: guardaPA, requireAuth, requireAdmin });
  registrarPaginas(app, { notificar });

  // webhook do Mercado Pago (200 rápido; processamento assíncrono e idempotente)
  app.post('/academy/webhooks/mercadopago', express.json({ type: () => true }), async (req, res) => {
    res.sendStatus(200);
    // Confere a assinatura quando ha segredo configurado; sem segredo apenas
    // avisa (a re-busca na API do MP segue sendo a defesa contra payload forjado).
    const idMP = ((req.body || {}).data || {}).id || (req.query || {})['data.id'] || (req.query || {}).id;
    const confMP = webhookMP.conferir({ headers: req.headers, dataId: idMP,
      segredo: process.env.ACADEMY_MP_WEBHOOK_SECRET || process.env.MP_WEBHOOK_SECRET, rotulo: 'academy' });
    if (!confMP.ok) return console.warn('[academy] webhook MP recusado:', confMP.motivo);
    if (!webhookMP.idSeguro(idMP)) return console.warn('[academy] webhook MP com id inválido');
    try { await billing.processarWebhook(req.body || {}, req.query || {}); } catch (_) {}
  });

  console.log(`[academy] Villela Academy montada. Landing: /academy · painel: /academy/app · MP: ${billing.ativo() ? 'ativo' : 'inativo'}`);
  return { repo, billing };
}

module.exports = { montar, repo, billing };
