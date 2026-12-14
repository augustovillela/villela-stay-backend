// =====================================================================
// Villela Legal SaaS — cobrança recorrente (Mercado Pago) + ciclo de vida.
//
// Modelo: assinatura MENSAL via MP *preapproval* (recorrência hospedada
// no MP). mpFetch é injetado pelo server.js (mesma infra dos outros SaaS).
// Ciclo: trial → (assinar) pendente → ativa → inadimplente → suspensa /
// cancelada. Sem MP configurado, o painel da plataforma ainda gerencia
// tudo manualmente (marcar pago, suspender, reativar).
//
// Upgrade/downgrade: troca o plano do tenant; se houver assinatura MP
// ativa, exige cancelar e reassinar (limitação do preapproval do MP) —
// o painel avisa. Downgrade sem cobrança online é imediato.
// =====================================================================
'use strict';
const { db, nowISO, novoId } = require('./db');
const repo = require('./repo');
const avisos = require('./avisos');

let _mpFetch = null, _notificar = async () => {};
function configurar({ mpFetch, notificar } = {}) {
  if (mpFetch) _mpFetch = mpFetch;
  if (notificar) _notificar = (m) => Promise.resolve(notificar(m)).catch(() => {});
}
const ativo = () => !!(_mpFetch && (process.env.MP_ACCESS_TOKEN || _mpFetch.__mock));
async function mp(pathname, opts) {
  if (!_mpFetch) throw new Error('Pagamento online não configurado (MP_ACCESS_TOKEN).');
  return _mpFetch(pathname, opts);
}

// dias ate o proximo vencimento: ano (365) ou mes (30)
const diasDoCiclo = (sub) => (sub && sub.ciclo === 'anual' ? 365 : 30);

function assinaturaAtiva(tenantId) {
  return db.prepare("SELECT * FROM subscriptions WHERE tenant_id = ? AND status IN ('trial','pendente','ativa','inadimplente') ORDER BY criado_em DESC LIMIT 1").get(String(tenantId));
}

// estado de cobrança para o painel do assinante
function estado(tenantId) {
  const t = repo.Tenants.obter(tenantId);
  if (!t) return null;
  const sub = t.assinatura;
  return {
    status_tenant: t.status,
    plano: t.plano ? { slug: t.plano.slug, nome: t.plano.nome, preco_centavos: t.plano.preco_centavos, preco_anual_centavos: t.plano.preco_anual_centavos || 0 } : null,
    assinatura: sub ? { status: sub.status, proximo_venc: sub.proximo_venc, recorrencia_mp: !!sub.mp_preapproval_id, ciclo: sub.ciclo || 'mensal', valor_centavos: sub.valor_centavos || 0 } : null,
    trial_expira_em: t.trial_expira_em || '',
    planos_disponiveis: repo.Planos.listar().filter(p => p.slug !== 'trial').map(p=>require('../nucleo/piloto-precos').aplicar(db,'legal-saas',tenantId,p)),
    mp_ativo: ativo(),
    faturas: db.prepare('SELECT valor_centavos, competencia, vencimento, status, pago_em FROM invoices WHERE tenant_id = ? ORDER BY criado_em DESC LIMIT 12').all(String(tenantId)),
  };
}

// inicia assinatura online (preapproval) — retorna link de checkout do MP
// ciclo: 'mensal' (padrao) | 'anual' - anual = cobranca UNICA por ano (preapproval de 12 meses no Mercado Pago)
async function assinar(tenantId, planoSlug, quemEmail, baseUrl, ip, ciclo = 'mensal') {
  if (!ativo()) throw new Error('Pagamento online indisponível no momento — fale com o suporte para ativar seu plano.');
  const plano = require('../nucleo/piloto-precos').aplicar(db,'legal-saas',tenantId,repo.Planos.porSlug(planoSlug));
  if (!plano || !plano.ativo || !plano.preco_centavos) throw new Error('Plano inválido para assinatura online.');
  ciclo = String(ciclo || 'mensal');
  if (!['mensal', 'anual'].includes(ciclo)) throw new Error('Ciclo inválido: escolha mensal ou anual.');
  const anual = ciclo === 'anual';
  if (anual && !(plano.preco_anual_centavos > 0)) throw new Error('Este plano não tem preço anual. Escolha o pagamento mensal ou fale com o suporte.');
  const valor = anual ? plano.preco_anual_centavos : plano.preco_centavos;
  const atual = assinaturaAtiva(tenantId);
  if (atual && atual.mp_preapproval_id && atual.status === 'ativa') {
    throw new Error('Já existe uma assinatura ativa. Cancele-a antes de trocar de plano, ou fale com o suporte.');
  }
  const t = repo.Tenants.obter(tenantId);
  const pre = await mp('/preapproval', {
    method: 'POST',
    body: JSON.stringify({
      reason: `Villela Legal — plano ${plano.nome}${anual ? ' (anual)' : ''}`,
      external_reference: `legalsaas:${tenantId}:${plano.slug}`,
      payer_email: quemEmail || t.email_contato,
      back_url: `${baseUrl}/juridico/app`,
      auto_recurring: { frequency: anual ? 12 : 1, frequency_type: 'months', transaction_amount: Number((valor / 100).toFixed(2)), currency_id: 'BRL' },
      status: 'pending',
    }),
  });
  repo.evento(tenantId, 'billing.preapproval_criada', pre.id, { plano: plano.slug, ciclo });
  repo.Auditoria.registrar({ tenant_id: tenantId, quem: quemEmail, acao: 'billing.assinar', entidade: 'subscriptions', entidade_id: String(pre.id), detalhe: plano.slug + (anual ? ' (anual)' : ''), ip });
  db.prepare('INSERT INTO subscriptions (id, tenant_id, plan_id, status, ciclo, valor_centavos, inicio, criado_em, mp_preapproval_id) VALUES (?,?,?,?,?,?,?,?,?)')
    .run(novoId(), String(tenantId), plano.id, 'pendente', ciclo, valor, nowISO(), nowISO(), String(pre.id));
  db.prepare('UPDATE tenants SET plan_id = ? WHERE id = ?').run(plano.id, String(tenantId)); // reflete o plano escolhido
  return { link: pre.init_point || pre.sandbox_init_point, preapproval_id: pre.id };
}

async function cancelarAssinatura(tenantId, quemEmail, ip) {
  const atual = assinaturaAtiva(tenantId);
  if (!atual) throw new Error('Não há assinatura para cancelar.');
  if (atual.mp_preapproval_id && ativo()) {
    try { await mp(`/preapproval/${atual.mp_preapproval_id}`, { method: 'PUT', body: JSON.stringify({ status: 'cancelled' }) }); } catch (_) {}
  }
  const agora = nowISO();
  db.prepare("UPDATE subscriptions SET status = 'cancelada', fim = ?, atualizado_em = ? WHERE id = ?").run(agora, agora, atual.id);
  repo.Tenants.mudarStatus(tenantId, 'cancelada', quemEmail || 'plataforma', 'assinatura cancelada');
  repo.Auditoria.registrar({ tenant_id: tenantId, quem: quemEmail, acao: 'billing.cancelar', entidade: 'subscriptions', entidade_id: atual.id, ip });
  return { ok: true };
}

// aplica o resultado de um preapproval do MP (status: authorized|paused|cancelled|pending)
function aplicarPreapproval(tenantId, preapprovalId, statusMP) {
  const sub = db.prepare('SELECT * FROM subscriptions WHERE mp_preapproval_id = ? ORDER BY criado_em DESC LIMIT 1').get(String(preapprovalId));
  if (!sub) return;
  const agora = nowISO();
  if (statusMP === 'authorized') {
    const jaAtiva = sub.status === 'ativa'; // preapproval reenviado → não duplicar fatura/alerta
    db.prepare("UPDATE subscriptions SET status = 'ativa', proximo_venc = ?, atualizado_em = ? WHERE id = ?")
      .run(new Date(Date.now() + diasDoCiclo(sub) * 86400000).toISOString(), agora, sub.id);
    db.prepare("UPDATE subscriptions SET status = 'cancelada', fim = ? WHERE tenant_id = ? AND status IN ('trial','ativa') AND id != ?").run(agora, sub.tenant_id, sub.id);
    repo.Tenants.mudarStatus(sub.tenant_id, 'ativa', 'mercadopago', 'assinatura autorizada');
    if (!jaAtiva) {
      gerarFatura(sub.tenant_id, 'paga');
      _notificar(avisos.assinaturaAtivada(sub.tenant_id));
    }
  } else if (statusMP === 'paused' || statusMP === 'cancelled') {
    db.prepare('UPDATE subscriptions SET status = ?, atualizado_em = ? WHERE id = ?').run(statusMP === 'paused' ? 'inadimplente' : 'cancelada', agora, sub.id);
    if (sub.status === 'ativa' || sub.status === 'pendente') {
      repo.Tenants.mudarStatus(sub.tenant_id, statusMP === 'paused' ? 'inadimplente' : 'cancelada', 'mercadopago', 'preapproval ' + statusMP);
      _notificar(avisos.assinaturaEncerrada(sub.tenant_id, statusMP, sub));
    }
  }
}

// registra pagamento recorrente aprovado (mantém ativa + estende vencimento)
function registrarPagamento(tenantId, mpPaymentId = '') {
  // Idempotência: o Mercado Pago re-tenta o mesmo webhook várias vezes. Se este
  // pagamento já foi registrado, não gera outra fatura nem re-estende o vencimento.
  if (mpPaymentId && db.prepare('SELECT 1 FROM invoices WHERE mp_payment_id = ?').get(String(mpPaymentId))) {
    return { resultado: 'ja-registrada' };
  }
  const sub = assinaturaAtiva(tenantId);
  if (!sub) return { resultado: 'sem-assinatura' };
  db.prepare("UPDATE subscriptions SET status = 'ativa', proximo_venc = ?, atualizado_em = ? WHERE id = ?")
    .run(new Date(Date.now() + diasDoCiclo(sub) * 86400000).toISOString(), nowISO(), sub.id);
  if (repo.Tenants.obter(tenantId).status !== 'ativa') repo.Tenants.mudarStatus(tenantId, 'ativa', 'mercadopago', 'pagamento recorrente');
  gerarFatura(tenantId, 'paga', mpPaymentId);
  return { resultado: 'registrada' };
}

function gerarFatura(tenantId, status = 'aberta', mpPaymentId = '') {
  const t = repo.Tenants.obter(tenantId);
  const subCob = assinaturaAtiva(tenantId);
  const valor = subCob && subCob.valor_centavos > 0 ? subCob.valor_centavos : (t.plano ? t.plano.preco_centavos : 0);
  db.prepare('INSERT INTO invoices (id, tenant_id, valor_centavos, competencia, vencimento, status, mp_payment_id, criado_em, pago_em) VALUES (?,?,?,?,?,?,?,?,?)')
    .run(novoId(), String(tenantId), valor, new Date().toISOString().slice(0, 7), new Date().toISOString().slice(0, 10), status, String(mpPaymentId || ''), nowISO(), status === 'paga' ? nowISO() : '');
}

// upgrade/downgrade manual (troca o plano; cobrança online exige reassinar)
function trocarPlano(tenantId, planoSlug, quem) {
  const plano = repo.Planos.porSlug(planoSlug);
  if (!plano) throw new Error('Plano inválido.');
  const atual = assinaturaAtiva(tenantId);
  const t = repo.Tenants.obter(tenantId);
  // compara no MESMO ciclo da assinatura atual (anual x anual, mensal x mensal)
  const anualAtual = !!(atual && atual.ciclo === 'anual');
  const doCiclo = (p) => (p ? (anualAtual ? p.preco_anual_centavos : p.preco_centavos) : 0) || 0;
  const precoAtual = doCiclo(t.plano);
  const precoNovo = doCiclo(plano);
  const tipo = precoNovo > precoAtual ? 'upgrade' : (precoNovo < precoAtual ? 'downgrade' : 'troca');
  repo.Tenants.definirPlano(tenantId, plano.id, quem);
  if (atual) db.prepare('UPDATE subscriptions SET plan_id = ?, atualizado_em = ? WHERE id = ?').run(plano.id, nowISO(), atual.id);
  repo.evento(tenantId, 'billing.' + tipo, plano.slug, {});
  const exigeReassinar = !!(atual && atual.mp_preapproval_id && atual.status === 'ativa' && precoNovo !== precoAtual);
  return { tipo, exige_reassinar: exigeReassinar, plano: plano.slug };
}

// webhook do MP (assinatura recorrente / pagamento)
async function processarWebhook(body, query) {
  try {
    const tipo = body.type || query.type || body.topic || query.topic;
    const id = (body.data && body.data.id) || query['data.id'] || query.id;
    if (!id) return { ok: true, ignorado: true };
    if (tipo === 'subscription_preapproval' || tipo === 'preapproval') {
      const pre = await mp(`/preapproval/${id}`);
      const ref = String(pre.external_reference || '');
      const tenantId = ref.startsWith('legalsaas:') ? ref.split(':')[1] : (db.prepare('SELECT tenant_id FROM subscriptions WHERE mp_preapproval_id = ?').get(String(id)) || {}).tenant_id;
      if (tenantId) { aplicarPreapproval(tenantId, id, pre.status); repo.evento(tenantId, 'webhook.mp.preapproval', id, { status: pre.status }); }
    } else if (tipo === 'payment') {
      const pay = await mp(`/v1/payments/${id}`);
      const ref = String(pay.external_reference || '');
      // recarga de créditos de IA (pagamento avulso) — nada a ver com a mensalidade
      if (ref.startsWith('legalsaas-ia:')) {
        const r = require('./creditos').Recargas.confirmarPagamento(pay);
        repo.evento((r && r.tenant_id) || ref.split(':')[1] || '', 'webhook.mp.recarga-ia', id, { status: pay.status, ok: !!(r && r.ok), duplicado: !!(r && r.duplicado), motivo: (r && r.motivo) || '' });
        return { ok: true, recarga: r };
      }
      const tenantId = ref.startsWith('legalsaas:') ? ref.split(':')[1] : '';
      if (tenantId && pay.status === 'approved') { const r = registrarPagamento(tenantId, String(pay.id)); repo.evento(tenantId, 'webhook.mp.payment', id, { status: pay.status, resultado: r && r.resultado }); }
    }
    return { ok: true };
  } catch (e) { return { ok: false, erro: e.message }; }
}

// ---- DUNNING / trial: rotina diária de ciclo de vida ----
function processarCicloDeVida() {
  const agora = nowISO();
  let trialsVencidos = 0, suspensos = 0;
  const trialsLista = [], suspensosLista = [];
  // trial vencido → inadimplente (bloqueia entrega; ainda recuperável assinando)
  for (const t of db.prepare("SELECT id, nome, email_contato FROM tenants WHERE status = 'trial' AND trial_expira_em != '' AND trial_expira_em < ?").all(agora)) {
    repo.Tenants.mudarStatus(t.id, 'inadimplente', 'sistema', 'trial expirado');
    // sem aviso por conta: o resumo do ciclo diário lista todas de uma vez
    trialsVencidos++;
    trialsLista.push({ nome: t.nome, email: t.email_contato });
  }
  // inadimplente há +7 dias → suspensa
  const limite = new Date(Date.now() - 7 * 86400000).toISOString();
  for (const t of db.prepare("SELECT id, nome, email_contato FROM tenants WHERE status = 'inadimplente' AND atualizado_em < ?").all(limite)) {
    repo.Tenants.mudarStatus(t.id, 'suspensa', 'sistema', 'inadimplente há +7 dias');
    suspensos++;
    suspensosLista.push({ nome: t.nome, email: t.email_contato });
  }
  repo.evento('', 'ciclo.diario', '', { trialsVencidos, suspensos });
  return { trials_vencidos: trialsVencidos, suspensos, trials_vencidos_lista: trialsLista, suspensos_lista: suspensosLista };
}

module.exports = {
  configurar, ativo, mp, estado, assinar, cancelarAssinatura, trocarPlano,
  aplicarPreapproval, registrarPagamento, processarWebhook, processarCicloDeVida, gerarFatura,
};
