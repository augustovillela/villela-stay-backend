// =====================================================================
// Villela Academy — billing (FASE 4): checkout Mercado Pago de produto
// único, webhook idempotente, consulta segura e reembolso.
// Regra de ouro: matrícula NUNCA é criada pelo retorno do navegador —
// só por webhook confirmado ou consulta server-side à API do MP.
// Comissões oficiais: plataforma 8,9% + R$1,00 fixo por venda paga (pct em snapshot por
// pedido/assinatura; a parcela fixa é lida da config no momento de cada cobrança); afiliado F5.
// =====================================================================
'use strict';
const { db, transacao, nowISO, novoId, j } = require('./db');
const repo = require('./repo');
const ct = require('./repo-conteudo');
const af = require('./repo-afiliados');
const com = require('./emails'); // F8: e-mails, notificações internas, webhook de saída
const { montarAviso, pessoa, reais } = require('../nucleo/aviso');

let _mpFetch = null;
let _notificar = async () => {};
function configurar({ mpFetch, notificar }) {
  _mpFetch = typeof mpFetch === 'function' ? mpFetch : null;
  if (notificar) _notificar = notificar;
}
const ativo = () => !!_mpFetch;
const s = (v, max = 500) => String(v == null ? '' : v).trim().slice(0, max);

// ---- avisos ao dono: consulta que falha não derruba o webhook, o campo some da mensagem ----
const _usuario = (id) => { try { return repo.Usuarios.porId(id) || {}; } catch (_) { return {}; } };
const _contato = (u, id = '') => pessoa(u.nome, u.email, u.telefone) || id;
const _ehDono = (u) => s(u.email).toLowerCase() === (process.env.MUSIC_DONO_EMAIL || 'villelastay@gmail.com').toLowerCase();

function _avisoVenda(order, pay) {
  const comprador = _usuario(order.user_id);
  const produtor = _usuario(order.producer_id);
  const afiliado = order.affiliate_user_id ? _usuario(order.affiliate_user_id) : null;
  return montarAviso({
    titulo: '💰 Villela Academy: venda paga',
    campos: [
      ['Produto', order.produto_titulo],
      ['Valor', reais(order.valor_centavos) + (pay && pay.payment_method_id ? ` (${s(pay.payment_method_id, 30)})` : '')],
      ['Comissão da plataforma', reais(order.comissao_plataforma_centavos)],
      ['Líquido do produtor', reais(order.liquido_produtor_centavos)],
      ['Comprador', _contato(comprador, order.user_id)],
      ['Produtor', _ehDono(produtor) ? '' : _contato(produtor, order.producer_id)],
      ['Afiliado', afiliado ? `${_contato(afiliado, order.affiliate_user_id)} (comissão ${reais(order.comissao_afiliado_centavos)})` : ''],
      ['Id MP', pay && pay.id],
      ['Pedido', order.id],
    ],
    fazer: comprador.email ? 'Nada: acesso liberado automaticamente.' : 'Conferir o pedido em Portal Staff > Villela Academy: o comprador não foi encontrado e o acesso não foi liberado.',
  });
}

function _avisoReembolso(order, { motivo, quem, mp_refund_id } = {}) {
  const chargeback = /chargeback/i.test(s(motivo));
  const automatico = 'Acesso, certificado e comissão de afiliado já foram revogados automaticamente.';
  return montarAviso({
    titulo: chargeback ? '↩️ Villela Academy: reembolso por CHARGEBACK' : '↩️ Villela Academy: reembolso',
    campos: [
      ['Produto', order.produto_titulo],
      ['Valor', reais(order.valor_centavos)],
      ['Comprador', _contato(_usuario(order.user_id), order.user_id)],
      ['Motivo', s(motivo, 200)],
      ['Feito por', s(quem, 80)],
      ['Id MP', order.mp_payment_id],
      ['Estorno MP', mp_refund_id],
      ['Pedido', order.id],
    ],
    fazer: chargeback
      ? `Conferir a contestação no Mercado Pago e responder lá, se for o caso. ${automatico}`
      : `Conferir o estorno no Mercado Pago. ${automatico}`,
  });
}

const _avisoAssinatura = (sub, titulo, fazer, extras = []) => montarAviso({
  titulo,
  campos: [
    ['Assinante', _contato(_usuario(sub.user_id), sub.user_id)],
    ['Produto', sub.produto_titulo],
    ['Valor', reais(sub.valor_centavos) + (sub.product_id==='of-villela-concursos-anual'?'/ano':'/mês')],
    ...extras,
    ['Preapproval MP', sub.mp_preapproval_id],
  ],
  fazer,
});

const Pedidos = {
  obter(id) { return db.prepare('SELECT * FROM orders WHERE id = ?').get(id) || null; },
  doUsuario(userId) { return db.prepare('SELECT * FROM orders WHERE user_id = ? ORDER BY criado_em DESC LIMIT 100').all(userId); },
  doProdutor(producerId) {
    return db.prepare(`SELECT o.*, u.nome AS comprador_nome, u.email AS comprador_email FROM orders o
      JOIN users u ON u.id = o.user_id WHERE o.producer_id = ? ORDER BY o.criado_em DESC LIMIT 200`).all(producerId);
  },
  listarAdmin({ status, n } = {}) {
    let sql = `SELECT o.*, u.email AS comprador_email FROM orders o JOIN users u ON u.id = o.user_id`;
    const args = [];
    if (status) { sql += ' WHERE o.status = ?'; args.push(status); }
    sql += ' ORDER BY o.criado_em DESC LIMIT ?'; args.push(Math.min(parseInt(n, 10) || 200, 1000));
    return db.prepare(sql).all(...args);
  },
  vendasDoMes(producerId) {
    const mes = new Date().toISOString().slice(0, 7);
    const r = db.prepare(`SELECT COALESCE(SUM(liquido_produtor_centavos),0) v FROM orders
      WHERE producer_id = ? AND status = 'paga' AND pago_em >= ?`).get(producerId, mes);
    return r.v;
  },
  kpisPlataforma() {
    const g = (sql) => db.prepare(sql).get();
    const pagas = g("SELECT COALESCE(SUM(valor_centavos),0) v, COALESCE(SUM(comissao_plataforma_centavos),0) c, COUNT(*) n FROM orders WHERE status = 'paga'");
    return {
      gmv_centavos: pagas.v, receita_plataforma_centavos: pagas.c, vendas: pagas.n,
      pedidos_pendentes: g("SELECT COUNT(*) n FROM orders WHERE status = 'pendente'").n,
      reembolsos: g("SELECT COUNT(*) n FROM orders WHERE status = 'reembolsada'").n,
    };
  },
};

// comissão oficial da plataforma (regras\regras-negocio.md): % + parcela fixa em centavos
function _comissaoCfg() {
  const c = repo.Config.obter('comissoes', {});
  const pct = Math.max(0, Math.min(100, Number(c.plataforma_pct ?? 8.9) || 0));
  const fixo = Math.max(0, Math.round(Number(c.fixo_centavos ?? 100) || 0));
  return { pct, fixo };
}

// cria o pedido e (se pago) a preferência do MP; produto grátis matricula direto.
// refCodigo = cookie de atribuição de afiliado (?ref=), validado server-side.
async function criarCheckout(usuario, productId, baseUrl, refCodigo) {
  const p = ct.Produtos.obter(productId);
  // 'pausado' = em breve: a página existe e o preço aparece, mas a compra é recusada AQUI — é esta a
  // trava, não o botão escondido na tela (quem chamar a API direto também não passa).
  if (p && p.status === 'pausado') throw new Error('Este curso ainda não está à venda. Ele aparece como "em breve" e abre assim que ficar pronto.');
  if (!p || p.status !== 'publicado') throw new Error('Produto não disponível para compra.');
  if (p.tipo === 'clube') throw new Error('Clube é assinatura recorrente — use /academy/api/assinar.');
  if (ct.temAcesso(usuario.id, p.id)) throw new Error('Você já tem acesso a este produto.');
  const ofertas=require('./ofertas');
  if(ofertas.pdfs[p.slug]?.some(s=>!ofertas.arquivo(s))) throw Error('Os PDFs desta oferta estão temporariamente indisponíveis.');
  const valor=ofertas.valorFinal(p,usuario.id);
  const pendente = db.prepare("SELECT * FROM orders WHERE user_id = ? AND product_id = ? AND status = 'pendente' AND valor_centavos=?").get(usuario.id,p.id,valor);
  const { pct, fixo } = _comissaoCfg();
  const atrib = valor ? af.atribuir(refCodigo, usuario.id, p) : null;
  const comissaoAfiliado = atrib ? Math.round(valor * atrib.pct / 100) : 0;
  // % + fixo, limitada para o líquido do produtor nunca ficar negativo
  const comissao = valor ? Math.min(Math.round(valor * pct / 100) + fixo, Math.max(0, valor - comissaoAfiliado)) : 0;

  // grátis: matrícula imediata (sem MP), pedido 'paga' de valor 0 p/ trilha
  if (!valor) {
    const id = novoId();
    transacao(() => {
      db.prepare(`INSERT INTO orders (id, user_id, product_id, produto_titulo, producer_id, valor_centavos,
        plataforma_pct, comissao_plataforma_centavos, liquido_produtor_centavos, status, criado_em, pago_em)
        VALUES (?, ?, ?, ?, ?, 0, ?, 0, 0, 'paga', ?, ?)`).run(id, usuario.id, p.id, p.titulo, p.producer_id, pct, nowISO(), nowISO());
      ct.Matriculas.criar(p.id, usuario.email, 'checkout-gratis', 'compra');
    });
    return { gratis: true, order_id: id };
  }

  if (!ativo()) throw new Error('Pagamento online indisponível no momento. Use o formulário de interesse que o produtor entra em contato.');
  const id = (pendente && pendente.id) || novoId();
  if (!pendente) {
    db.prepare(`INSERT INTO orders (id, user_id, product_id, produto_titulo, producer_id, valor_centavos,
      plataforma_pct, comissao_plataforma_centavos, liquido_produtor_centavos,
      affiliate_user_id, afiliado_pct, comissao_afiliado_centavos, status, criado_em)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pendente', ?)`)
      .run(id, usuario.id, p.id, p.titulo, p.producer_id, valor, pct, comissao,
        valor - comissao - comissaoAfiliado,
        atrib ? atrib.affiliate_user_id : '', atrib ? atrib.pct : 0, comissaoAfiliado, nowISO());
  }
  const pref = await _mpFetch('/checkout/preferences', {
    method: 'POST',
    body: JSON.stringify({
      items: [{ title: s(p.titulo, 120), quantity: 1, unit_price: Math.round(valor) / 100, currency_id: 'BRL' }],
      payer: { email: usuario.email },
      external_reference: 'academy:' + id,
      back_urls: { success: `${baseUrl}/academy/obrigado?pedido=${id}`, pending: `${baseUrl}/academy/obrigado?pedido=${id}`, failure: `${baseUrl}/academy/obrigado?pedido=${id}` },
      auto_return: 'approved',
      notification_url: `${baseUrl}/academy/webhooks/mercadopago`,
      statement_descriptor: 'VILLELA ACADEMY',
    }),
  });
  db.prepare('UPDATE orders SET mp_preference_id = ?, atualizado_em = ? WHERE id = ?').run(s(pref.id, 80), nowISO(), id);
  return { order_id: id, init_point: pref.init_point || pref.sandbox_init_point || '' };
}

// aplica o resultado de um pagamento do MP a um pedido (idempotente)
function aplicarPagamento(pay) {
  const ref = String(pay.external_reference || '');
  if (ref.startsWith('academy-ia:')) { // recarga da carteira de IA (carteira-ia.js credita, idempotente)
    db.prepare('INSERT INTO payment_events (quando, order_id, mp_payment_id, status, payload) VALUES (?, ?, ?, ?, ?)')
      .run(nowISO(), 'ia:' + ref.slice('academy-ia:'.length), s(pay.id, 40), s(pay.status, 30), j.str(pay).slice(0, 8000));
    return require('./carteira-ia').aplicarPagamento(pay);
  }
  if (ref.startsWith('academy-sub:')) { // cobrança recorrente de assinatura
    const sub = Assinaturas.obter(ref.slice('academy-sub:'.length));
    if (!sub) return { resultado: 'ignorado' };
    db.prepare('INSERT INTO payment_events (quando, order_id, mp_payment_id, status, payload) VALUES (?, ?, ?, ?, ?)')
      .run(nowISO(), 'sub:' + sub.id, s(pay.id, 40), s(pay.status, 30), j.str(pay).slice(0, 8000));
    return registrarCobrancaAssinatura(sub, pay);
  }
  if (!ref.startsWith('academy:')) return { resultado: 'ignorado' };
  const order = Pedidos.obter(ref.slice('academy:'.length));
  if (!order) return { resultado: 'ignorado' };
  db.prepare('INSERT INTO payment_events (quando, order_id, mp_payment_id, status, payload) VALUES (?, ?, ?, ?, ?)')
    .run(nowISO(), order.id, s(pay.id, 40), s(pay.status, 30), j.str(pay).slice(0, 8000));

  const st = String(pay.status || '');
  if (st === 'approved') {
    if (order.status === 'reembolsada') return { resultado:'ignorado' };
    if (order.status === 'paga') return { resultado: 'ja-paga' }; // idempotente
    if ((order.product_id.startsWith('of-') || require('./campanha.json').ia.includes(ct.Produtos.obter(order.product_id)?.slug)) && (Math.round(Number(pay.transaction_amount)*100)!==order.valor_centavos || (pay.currency_id && pay.currency_id!=='BRL'))) return {resultado:'valor-divergente'};
    transacao(() => {
      db.prepare("UPDATE orders SET status = 'paga', mp_payment_id = ?, pago_em = ?, atualizado_em = ? WHERE id = ?")
        .run(s(pay.id, 40), nowISO(), nowISO(), order.id);
      const u = repo.Usuarios.porId(order.user_id);
      if (u && !ct.Matriculas.ativa(u.id, order.product_id)) ct.Matriculas.criar(order.product_id, u.email, 'mercadopago', 'compra');
      af.Comissoes.criarDoPedido(order); // comissão do afiliado (se houver atribuição)
    });
    repo.Auditoria.registrar({ quem: 'mercadopago', acao: 'pedido.pago', entidade: 'orders', entidade_id: order.id, detalhe: `R$ ${(order.valor_centavos / 100).toFixed(2)}` });
    _notificar(_avisoVenda(order, pay)).catch(() => {});
    // F8: comprador + produtor (e-mail e sininho) + webhook de saída
    const comprador = repo.Usuarios.porId(order.user_id);
    const produtor = repo.Usuarios.porId(order.producer_id);
    if (comprador) {
      com.Emails.compraPaga(comprador, order, com.base());
      com.Notificacoes.criar(comprador.id, '🎉 Acesso liberado', `"${order.produto_titulo}" já está na sua biblioteca.`, '/academy/app');
    }
    if (produtor) {
      com.Emails.vendaAoProdutor(produtor, order);
      com.Notificacoes.criar(produtor.id, '💰 Você vendeu!', `"${order.produto_titulo}" — líquido R$ ${(order.liquido_produtor_centavos / 100).toFixed(2)}.`, '/academy/app');
    }
    com.webhookSaida('venda.paga', { order_id: order.id, produto: order.produto_titulo, valor_centavos: order.valor_centavos }).catch(() => {});
    return { resultado: 'paga' };
  }
  if (['rejected', 'cancelled'].includes(st) && order.status === 'pendente') {
    db.prepare('UPDATE orders SET status = ?, mp_payment_id = ?, atualizado_em = ? WHERE id = ?')
      .run(st === 'rejected' ? 'recusada' : 'cancelada', s(pay.id, 40), nowISO(), order.id);
    return { resultado: st };
  }
  if (['refunded', 'charged_back'].includes(st) && order.status === 'paga') {
    aplicarReembolso(order, { motivo: st === 'charged_back' ? 'chargeback (MP)' : 'reembolso (MP)', quem: 'mercadopago' });
    return { resultado: 'reembolsada' };
  }
  return { resultado: 'sem-acao:' + st };
}

function aplicarReembolso(order, { motivo, quem, mp_refund_id } = {}) {
  transacao(() => {
    db.prepare("UPDATE orders SET status = 'reembolsada', atualizado_em = ? WHERE id = ?").run(nowISO(), order.id);
    db.prepare('INSERT INTO refunds (id, order_id, valor_centavos, motivo, quem, mp_refund_id, criado_em) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(novoId(), order.id, order.valor_centavos, s(motivo, 300), s(quem, 80), s(mp_refund_id, 60), nowISO());
    const e = db.prepare("SELECT id FROM enrollments WHERE user_id = ? AND product_id = ? AND status = 'ativa'").get(order.user_id, order.product_id);
    if (e) db.prepare("UPDATE enrollments SET status = 'revogada' WHERE id = ?").run(e.id);
    // a compra foi desfeita: o certificado daquele produto deixa de valer (a página pública passa a dizer "revogado")
    require('./governanca').Certificados.revogarSeSemAcesso(order.user_id, order.product_id, 'reembolso');
    af.Comissoes.cancelarDoPedido(order.id); // reembolso/chargeback bloqueia a comissão
  });
  repo.Auditoria.registrar({ quem: s(quem, 80), acao: 'pedido.reembolsar', entidade: 'orders', entidade_id: order.id, detalhe: s(motivo, 200) });
  _notificar(_avisoReembolso(order, { motivo, quem, mp_refund_id })).catch(() => {});
  const comprador = repo.Usuarios.porId(order.user_id);
  if (comprador) {
    com.Emails.reembolso(comprador, order);
    com.Notificacoes.criar(comprador.id, '↩️ Reembolso processado', `"${order.produto_titulo}" foi estornado e o acesso encerrado.`, '');
  }
  com.webhookSaida('reembolso', { order_id: order.id, produto: order.produto_titulo, valor_centavos: order.valor_centavos }).catch(() => {});
}

// reembolso disparado por admin/staff (chama o MP e aplica localmente)
async function reembolsar(orderId, { motivo, quem } = {}) {
  const order = Pedidos.obter(orderId);
  if (!order) throw new Error('Pedido não encontrado.');
  if (order.status !== 'paga') throw new Error('Só pedidos pagos podem ser reembolsados.');
  let mpRefundId = '';
  if (order.valor_centavos > 0) {
    if (!ativo()) throw new Error('Mercado Pago não configurado.');
    if (!order.mp_payment_id) throw new Error('Pedido sem pagamento do MP associado.');
    const r = await _mpFetch(`/v1/payments/${order.mp_payment_id}/refunds`, { method: 'POST', body: JSON.stringify({}) });
    mpRefundId = s(r && r.id, 60);
  }
  aplicarReembolso(order, { motivo: motivo || 'reembolso manual', quem, mp_refund_id: mpRefundId });
  return { ok: true };
}

// ================= FASE 6 — assinaturas (clubes, preapproval MP) =================
const Assinaturas = {
  obter(id) { return db.prepare('SELECT * FROM subscriptions WHERE id = ?').get(id) || null; },
  doUsuario(userId) { return db.prepare('SELECT * FROM subscriptions WHERE user_id = ? ORDER BY criado_em DESC').all(userId); },
  ativaDoUsuario(userId, productId) {
    return db.prepare("SELECT * FROM subscriptions WHERE user_id = ? AND product_id = ? AND status IN ('pendente','ativa')").get(userId, productId) || null;
  },
  listarAdmin({ status, n } = {}) {
    let sql = `SELECT s.*, u.email AS assinante_email FROM subscriptions s JOIN users u ON u.id = s.user_id`;
    const args = [];
    if (status) { sql += ' WHERE s.status = ?'; args.push(status); }
    sql += ' ORDER BY s.criado_em DESC LIMIT ?'; args.push(Math.min(parseInt(n, 10) || 200, 1000));
    return db.prepare(sql).all(...args);
  },
  kpis() {
    const ativa = db.prepare("SELECT COUNT(*) n, COALESCE(SUM(valor_centavos),0) v FROM subscriptions WHERE status = 'ativa'").get();
    return { assinaturas_ativas: ativa.n, mrr_centavos: ativa.v };
  },
  mudarStatus(sub, status) {
    const campos = { ativa: 'ativa_em', cancelada: 'cancelada_em' };
    db.prepare(`UPDATE subscriptions SET status = ?, atualizado_em = ?${campos[status] ? `, ${campos[status]} = ?` : ''} WHERE id = ?`)
      .run(...(campos[status] ? [status, nowISO(), nowISO(), sub.id] : [status, nowISO(), sub.id]));
  },
};

// assinar um clube: cria a assinatura pendente + preapproval no MP
async function criarAssinatura(usuario, productId, baseUrl) {
  const p = ct.Produtos.obter(productId);
  if (!p || p.status !== 'publicado' || p.tipo !== 'clube') throw new Error('Clube não disponível para assinatura.');
  if(p.id.startsWith('of-')){
    const existente=db.prepare("SELECT * FROM subscriptions WHERE user_id=? AND product_id LIKE 'of-villela-concursos-%' AND status IN ('ativa','pendente','pausada') ORDER BY criado_em DESC LIMIT 1").get(usuario.id);
    if(existente){
      const url=db.prepare('SELECT url FROM campanha_pendente WHERE id=?').get(existente.id)?.url;
      if(url && existente.product_id===p.id && existente.status==='pendente')return {assinatura_id:existente.id,init_point:url};
      throw Error('Já existe uma assinatura ou solicitação de Concursos. Confira seu painel.');
    }
  }
  if (Assinaturas.ativaDoUsuario(usuario.id, p.id)) throw new Error('Você já tem uma assinatura deste clube.');
  if (!ativo()) throw new Error('Pagamento online indisponível no momento.');
  const valor = p.preco_promo_centavos || p.preco_centavos;
  const { pct } = _comissaoCfg();
  const id = novoId();
  db.prepare(`INSERT INTO subscriptions (id, user_id, product_id, produto_titulo, producer_id, valor_centavos,
    plataforma_pct, status, criado_em) VALUES (?, ?, ?, ?, ?, ?, ?, 'pendente', ?)`)
    .run(id, usuario.id, p.id, p.titulo, p.producer_id, valor, pct, nowISO());
  let pre;
  try { pre = await _mpFetch('/preapproval', {
    method: 'POST',
    body: JSON.stringify({
      reason: `Villela Academy — ${s(p.titulo, 100)}`,
      external_reference: 'academy-sub:' + id,
      payer_email: usuario.email,
      auto_recurring: { frequency: p.slug===require('./ofertas').anual ? 12 : 1, frequency_type: 'months', transaction_amount: Math.round(valor) / 100, currency_id: 'BRL' },
      back_url: `${baseUrl}/academy/obrigado-assinatura?assinatura=${id}`,
      status: 'pending',
    }),
  });
    if(p.id.startsWith('of-')){
      const url=pre.init_point||pre.sandbox_init_point;
      if(!url)throw Error('Pagamento indisponível. Tente novamente.');
      db.prepare('INSERT OR REPLACE INTO campanha_pendente VALUES(?,?)').run(id,url);
    }
  } catch(e) {
    if(p.id.startsWith('of-'))db.prepare("UPDATE subscriptions SET status='cancelada' WHERE id=? AND status='pendente'").run(id);
    throw e;
  }
  db.prepare('UPDATE subscriptions SET mp_preapproval_id = ?, atualizado_em = ? WHERE id = ?').run(s(pre.id, 80), nowISO(), id);
  return { assinatura_id: id, init_point: pre.init_point || pre.sandbox_init_point || '' };
}

// aplica o estado do preapproval do MP à assinatura local (idempotente)
function aplicarPreapproval(pre) {
  const ref = String(pre.external_reference || '');
  if (!ref.startsWith('academy-sub:')) return { resultado: 'ignorado' };
  const sub = Assinaturas.obter(ref.slice('academy-sub:'.length));
  if (!sub) return { resultado: 'ignorado' };
  if(sub.product_id.startsWith('of-') && sub.status==='cancelada')return {resultado:'ignorado'};
  const mapa = { authorized: 'ativa', paused: 'pausada', cancelled: 'cancelada' };
  const novo = mapa[String(pre.status || '')];
  if (!novo || sub.status === novo) return { resultado: 'sem-acao' };
  Assinaturas.mudarStatus(sub, novo);
  repo.Auditoria.registrar({ quem: 'mercadopago', acao: 'assinatura.' + novo, entidade: 'subscriptions', entidade_id: sub.id, detalhe: sub.produto_titulo });
  if (novo === 'ativa') _notificar(_avisoAssinatura(sub, '🔁 Villela Academy: assinatura ATIVA', 'Nada: acesso liberado automaticamente.')).catch(() => {});
  if (novo === 'pausada') _notificar(_avisoAssinatura(sub, '⚠️ Villela Academy: assinatura PAUSADA (inadimplência?)', 'Conferir o motivo no Mercado Pago e falar com o assinante pelo contato acima. O acesso fica suspenso e volta sozinho quando uma cobrança for aprovada.')).catch(() => {});
  const assinante = repo.Usuarios.porId(sub.user_id);
  if (assinante) {
    com.Emails.assinatura(assinante, sub, novo, com.base());
    com.Notificacoes.criar(assinante.id, `Assinatura ${novo}`, `"${sub.produto_titulo}" — assinatura ${novo}.`, '/academy/app');
  }
  if (novo === 'ativa') com.webhookSaida('assinatura.ativa', { subscription_id: sub.id, produto: sub.produto_titulo, valor_centavos: sub.valor_centavos }).catch(() => {});
  return { resultado: novo };
}

// cobrança recorrente aprovada → vira pedido tipo 'assinatura' (idempotente por payment id)
function registrarCobrancaAssinatura(sub, pay) {
  if(sub.product_id.startsWith('of-') && pay.status==='approved' && (Math.round(Number(pay.transaction_amount)*100)!==sub.valor_centavos || pay.currency_id!=='BRL'))return {resultado:'valor-divergente'};
  if (String(pay.status || '') !== 'approved') return { resultado: 'sem-acao:' + pay.status };
  if (db.prepare('SELECT 1 FROM orders WHERE mp_payment_id = ? AND subscription_id = ?').get(String(pay.id), sub.id)) return { resultado: 'ja-registrada' };
  const comissao = Math.min(sub.valor_centavos,
    Math.round(sub.valor_centavos * sub.plataforma_pct / 100) + _comissaoCfg().fixo);
  db.prepare(`INSERT INTO orders (id, user_id, product_id, produto_titulo, producer_id, valor_centavos, plataforma_pct,
    comissao_plataforma_centavos, liquido_produtor_centavos, status, tipo, subscription_id, mp_payment_id, criado_em, pago_em)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'paga', 'assinatura', ?, ?, ?, ?)`)
    .run(novoId(), sub.user_id, sub.product_id, sub.produto_titulo, sub.producer_id, sub.valor_centavos, sub.plataforma_pct,
      comissao, sub.valor_centavos - comissao, sub.id, String(pay.id), nowISO(), nowISO());
  if (sub.status !== 'ativa' && sub.status !== 'cancelada') Assinaturas.mudarStatus(sub, 'ativa'); // pagamento em dia reativa
  return { resultado: 'cobranca-registrada' };
}

// cancelamento (assinante, admin ou staff): cancela no MP e localmente.
// `exigirProvedor` (exclusão da conta): assinatura que JÁ cobra no Mercado Pago só é dada por cancelada se o
// Mercado Pago confirmou. Sem ele (provedor fora do ar ou não configurado) o cancelamento "só aqui" deixaria a
// cobrança correndo numa conta em que o titular não entra mais.
async function cancelarAssinatura(subId, quem, { exigirProvedor = false } = {}) {
  const sub = Assinaturas.obter(subId);
  if (!sub) throw new Error('Assinatura não encontrada.');
  if (['cancelada'].includes(sub.status)) return { ok: true, status: sub.status };
  if ((exigirProvedor || sub.product_id.startsWith('of-')) && sub.mp_preapproval_id && sub.status !== 'pendente' && !ativo()) {
    throw new Error('Mercado Pago indisponível: a assinatura não pôde ser cancelada no provedor.');
  }
  if (sub.mp_preapproval_id && ativo()) {
    try { await _mpFetch(`/preapproval/${sub.mp_preapproval_id}`, { method: 'PUT', body: JSON.stringify({ status: 'cancelled' }) }); }
    catch (e) { if (sub.status !== 'pendente') throw e; } // pendente pode nem existir no MP
  }
  Assinaturas.mudarStatus(sub, 'cancelada');
  repo.Auditoria.registrar({ quem: s(quem, 80), acao: 'assinatura.cancelar', entidade: 'subscriptions', entidade_id: sub.id, detalhe: sub.produto_titulo });
  _notificar(_avisoAssinatura(sub, '🔕 Villela Academy: assinatura cancelada',
    sub.mp_preapproval_id && !ativo()
      ? `Cancelar também no Mercado Pago (preapproval ${sub.mp_preapproval_id}): o pagamento online está desligado aqui e a cobrança pode continuar.`
      : 'Nada a fazer: acesso encerrado automaticamente. Para tentar recuperar o assinante, use o contato acima.',
    [['Cancelada por', s(quem, 80)]])).catch(() => {});
  const assinante = repo.Usuarios.porId(sub.user_id);
  if (assinante) {
    com.Emails.assinatura(assinante, sub, 'cancelada', com.base());
    com.Notificacoes.criar(assinante.id, 'Assinatura cancelada', `"${sub.produto_titulo}" — acesso encerrado.`, '');
  }
  return { ok: true, status: 'cancelada' };
}

// webhook do MP: salva cru, busca o pagamento e aplica (idempotente)
async function processarWebhook(body, query) {
  const topico = s((body && body.type) || (query && (query.type || query.topic)), 40);
  const mpId = s((body && body.data && body.data.id) || (query && (query['data.id'] || query.id)), 60);
  const reg = db.prepare('INSERT INTO webhook_events (quando, topico, mp_id, payload, resultado) VALUES (?, ?, ?, ?, ?)')
    .run(nowISO(), topico, mpId, j.str({ body, query }).slice(0, 8000), '');
  const marcar = (r) => db.prepare('UPDATE webhook_events SET resultado = ? WHERE id = ?').run(s(r, 200), reg.lastInsertRowid);
  try {
    if (!mpId || !ativo()) return marcar('ignorado');
    if (['subscription_preapproval', 'preapproval'].includes(topico)) {
      const pre = await _mpFetch(`/preapproval/${mpId}`);
      return marcar(aplicarPreapproval(pre).resultado);
    }
    if (topico !== 'payment') return marcar('ignorado');
    const pay = await _mpFetch(`/v1/payments/${mpId}`);
    marcar(aplicarPagamento(pay).resultado);
  } catch (e) { marcar('erro:' + e.message); }
}

// consulta segura sob demanda ("já paguei"): busca pagamentos pelo external_reference
async function conferirPedido(orderId) {
  const order = Pedidos.obter(orderId);
  if (!order) throw new Error('Pedido não encontrado.');
  if (order.status !== 'pendente' || !ativo()) return { status: order.status };
  const r = await _mpFetch(`/v1/payments/search?external_reference=${encodeURIComponent('academy:' + orderId)}&sort=date_created&criteria=desc`);
  for (const pay of (r && r.results) || []) aplicarPagamento(pay);
  return { status: Pedidos.obter(orderId).status };
}

// EXCLUSÃO DA CONTA (LGPD): antes de anonimizar, toda assinatura viva do titular é cancelada NO PROVEDOR, pelo
// mesmo caminho do cancelamento comum. → { canceladas: [ids], falhas: [{ id, produto, erro }] }. Quem chama só
// anonimiza se `falhas` vier vazio: conta excluída com cobrança correndo é o pior dos dois mundos.
async function cancelarAssinaturasDoTitular(userId, quem) {
  const r = { canceladas: [], falhas: [] };
  const vivas = db.prepare("SELECT * FROM subscriptions WHERE user_id = ? AND status != 'cancelada' ORDER BY criado_em").all(userId);
  for (const sub of vivas) {
    try { await cancelarAssinatura(sub.id, quem, { exigirProvedor: true }); r.canceladas.push(sub.id); }
    catch (e) { r.falhas.push({ id: sub.id, produto: sub.produto_titulo, erro: s(e && e.message, 200) }); }
  }
  return r;
}
const avisarDono = (m) => Promise.resolve(_notificar(m)).catch(() => {});

module.exports = {
  cancelarAssinaturasDoTitular, avisarDono,
  configurar, ativo, Pedidos, criarCheckout, processarWebhook, conferirPedido, reembolsar, aplicarPagamento,
  Assinaturas, criarAssinatura, cancelarAssinatura, aplicarPreapproval,
};
