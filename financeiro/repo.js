// =====================================================================
// Villela Finance — repositório. ÚNICO lugar com SQL de domínio.
//
// Sem RLS neste banco (ADR-0003), o isolamento entre clientes é aqui:
//   • toda query que toca tabela com tenant_id exige contexto de tenant;
//   • o tenant é INJETADO do contexto — o chamador não escolhe;
//   • parâmetro posicional é recusado nessas tabelas (evita o clássico
//     "passei o tenant errado na posição errada");
//   • leitura cruzada só via qPlataforma(), que exige papel de plataforma.
//
// O selftest tenta furar cada uma dessas regras e exige falha.
// =====================================================================
'use strict';
const { db, novoId, nowISO, j, TABELAS_TENANT, TABELAS_CATALOGO, TABELAS_MISTAS } = require('./db');
const tenancy = require('./tenancy');
const politicaInvestimentos = require('./investimentos-politica');
const catalogoInvestimentos = require('./investimentos-catalogo');
const { ErroDeIsolamento } = tenancy;

// ---------------------------------------------------------------- guarda

// Extrai os nomes de tabela citados no SQL. Grosseiro de propósito: serve
// para pegar o erro real (esquecer o filtro), não para validar SQL.
const RE_TABELAS = /\b(?:from|join|into|update|table)\s+["'`[]?([a-z_][a-z0-9_]*)["'`\]]?/gi;
function tabelasCitadas(sql) {
  const out = new Set();
  let m;
  RE_TABELAS.lastIndex = 0;
  while ((m = RE_TABELAS.exec(sql))) out.add(m[1].toLowerCase());
  return out;
}

function verificarSql(sql, params, { plataforma = false } = {}) {
  const citadas = tabelasCitadas(sql);
  const tabelas = [...citadas].filter(t => TABELAS_TENANT.has(t) && !TABELAS_CATALOGO.has(t) && !TABELAS_MISTAS.has(t));
  const mistas = [...citadas].filter(t => TABELAS_MISTAS.has(t));

  if (mistas.length && !/tenant_id/i.test(sql)) {
    throw new ErroDeIsolamento(
      `Query sem filtro de tenant em ${mistas.join(', ')}. ` +
      "Use tenant_id = '' para linhas de plataforma ou tenant_id = :tenant."
    );
  }
  if (!tabelas.length) {
    if (mistas.length && /:tenant\b/.test(sql) && !Array.isArray(params)) {
      const ctx = tenancy.atual();
      return ctx && ctx.tenantId ? ctx.tenantId : '';
    }
    return null;
  }

  if (plataforma) {
    if (!tenancy.ehPlataforma()) {
      throw new ErroDeIsolamento('Consulta de plataforma exige tenancy.comoPlataforma().');
    }
    return null;
  }
  const tenant = tenancy.tenantAtual();                 // lança se não houver contexto
  if (Array.isArray(params)) {
    throw new ErroDeIsolamento(
      `Parâmetro posicional não é aceito em tabela sob isolamento (${tabelas.join(', ')}). ` +
      'Use parâmetros nomeados — o tenant é injetado do contexto.'
    );
  }
  if (!/tenant_id/i.test(sql)) {
    throw new ErroDeIsolamento(
      `Query sem filtro de tenant em ${tabelas.join(', ')}. ` +
      'Toda leitura/escrita dessas tabelas tem de restringir tenant_id.'
    );
  }
  if (params && Object.prototype.hasOwnProperty.call(params, 'tenant') && params.tenant !== tenant) {
    throw new ErroDeIsolamento('Tenant do parâmetro difere do contexto — o contexto é a fonte da verdade.');
  }
  return tenant;
}

/**
 * Muitas consultas aqui montam o WHERE por pedaço (`${desde ? 'AND ...' : ''}`).
 * O node:sqlite REJEITA parâmetro nomeado que não aparece no SQL final — e o
 * erro ("Unknown named parameter") não diz qual filtro sumiu. Filtrar o bind
 * pelo que o SQL realmente cita resolve na raiz, em vez de espalhar objetos
 * condicionais por trinta funções.
 *
 * O `\b` no fim evita que `:comp` case com `:competencia`.
 */
function somenteUsados(sql, bind) {
  const out = {};
  for (const chave of Object.keys(bind)) {
    if (new RegExp(`:${chave}\\b`).test(sql)) out[chave] = bind[chave];
  }
  return out;
}

function preparar(sql, params, opts) {
  const tenant = verificarSql(sql, params, opts);
  const st = db.prepare(sql);
  let bind = params;
  if (tenant && !Array.isArray(params)) bind = Object.assign({}, params || {}, { tenant });
  if (bind && !Array.isArray(bind)) bind = somenteUsados(sql, bind);
  return { st, bind: bind == null ? {} : bind };
}

const q = (sql, params) => { const { st, bind } = preparar(sql, params); return Array.isArray(bind) ? st.all(...bind) : st.all(bind); };
const um = (sql, params) => { const { st, bind } = preparar(sql, params); return (Array.isArray(bind) ? st.get(...bind) : st.get(bind)) || null; };
const exec = (sql, params) => { const { st, bind } = preparar(sql, params); return Array.isArray(bind) ? st.run(...bind) : st.run(bind); };

/** Leitura atravessando contas. Exige tenancy.comoPlataforma(). */
const qPlataforma = (sql, params) => {
  const { st, bind } = preparar(sql, params, { plataforma: true });
  return Array.isArray(bind) ? st.all(...bind) : st.all(bind);
};
const umPlataforma = (sql, params) => {
  const { st, bind } = preparar(sql, params, { plataforma: true });
  return (Array.isArray(bind) ? st.get(...bind) : st.get(bind)) || null;
};
const execPlataforma = (sql, params) => {
  const { st, bind } = preparar(sql, params, { plataforma: true });
  return Array.isArray(bind) ? st.run(...bind) : st.run(bind);
};

// ------------------------------------------------------------- tenants
// `tenants` tem tenant_id? Não — a chave é o próprio id. Fica fora do
// guarda por natureza; o acesso é sempre de plataforma ou por id conhecido.

const criarTenant = (d) => {
  const id = d.id || novoId();
  db.prepare(`INSERT INTO tenants (id, slug, nome, documento, status, plano_id, overrides,
    trial_ate, contato_email, contato_nome, interno, criado_em, criado_por)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(
    id, d.slug, d.nome, d.documento || '', d.status || 'trial', d.planoId || '',
    j.str(d.overrides || {}), d.trialAte || '', d.contatoEmail || '', d.contatoNome || '',
    d.interno ? 1 : 0, nowISO(), d.criadoPor || ''
  );
  return tenantPorId(id);
};
const tenantPorId = (id) => db.prepare('SELECT * FROM tenants WHERE id = ?').get(id) || null;
const tenantPorSlug = (slug) => db.prepare('SELECT * FROM tenants WHERE slug = ?').get(slug) || null;
const listarTenants = () => db.prepare('SELECT * FROM tenants ORDER BY criado_em DESC').all();
const atualizarTenant = (id, campos) => {
  const permitidos = ['nome', 'documento', 'status', 'plano_id', 'overrides', 'trial_ate', 'contato_email', 'contato_nome', 'cancelado_em'];
  const sets = [], vals = [];
  for (const [k, v] of Object.entries(campos)) if (permitidos.includes(k)) { sets.push(`${k} = ?`); vals.push(v); }
  if (!sets.length) return tenantPorId(id);
  sets.push('atualizado_em = ?'); vals.push(nowISO());
  db.prepare(`UPDATE tenants SET ${sets.join(', ')} WHERE id = ?`).run(...vals, id);
  return tenantPorId(id);
};

// --------------------------------------------------------------- planos
const listarPlanos = () => db.prepare('SELECT * FROM plans ORDER BY ordem, preco_cents').all();
const planoPorSlug = (slug) => db.prepare('SELECT * FROM plans WHERE slug = ?').get(slug) || null;
const planoPorId = (id) => db.prepare('SELECT * FROM plans WHERE id = ?').get(id) || null;
// `plans` é catálogo global (sem tenant_id): o preço é mexido pelo painel
// comercial, e por isso tem função própria em vez de entrar no upsert.
const atualizarPrecoPlano = (id, precoCents) =>
  db.prepare('UPDATE plans SET preco_cents = ?, atualizado_em = ? WHERE id = ?').run(precoCents, nowISO(), id);

// Preço ANUAL: idem — nunca entra no upsert da semente, para o que o Augusto editou não voltar.
const atualizarPrecoAnualPlano = (id, precoAnualCents) =>
  db.prepare('UPDATE plans SET preco_anual_cents = ?, atualizado_em = ? WHERE id = ?').run(precoAnualCents, nowISO(), id);

const upsertPlano = (d) => {
  const existente = planoPorSlug(d.slug);
  if (existente) {
    db.prepare(`UPDATE plans SET nome=?, modulos=?, limites=?, flags=?, ordem=?, publico=?, atualizado_em=?
      WHERE id=?`).run(d.nome, j.str(d.modulos || []), j.str(d.limites || {}), j.str(d.flags || {}),
      d.ordem || 0, d.publico === false ? 0 : 1, nowISO(), existente.id);
    return planoPorId(existente.id);
  }
  const id = novoId();
  db.prepare(`INSERT INTO plans (id, slug, nome, preco_cents, preco_anual_cents, periodo, modulos, limites, flags, ordem, publico, criado_em)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`).run(id, d.slug, d.nome, d.precoCents || 0, d.precoAnualCents || 0, d.periodo || 'mensal',
    j.str(d.modulos || []), j.str(d.limites || {}), j.str(d.flags || {}), d.ordem || 0,
    d.publico === false ? 0 : 1, nowISO());
  return planoPorId(id);
};

// ------------------------------------------------------------ usuários
const criarUsuario = (d) => {
  const id = novoId();
  exec(`INSERT INTO tenant_users (id, tenant_id, email, nome, senha_hash, perfil, status, criado_em, criado_por)
        VALUES (:id, :tenant, :email, :nome, :senha, :perfil, 'ativo', :agora, :por)`,
    { id, email: String(d.email || '').toLowerCase().trim(), nome: d.nome || '', senha: d.senhaHash || '', perfil: d.perfil || 'operador', agora: nowISO(), por: d.criadoPor || '' });
  return usuarioPorId(id);
};
const usuarioPorId = (id) => um('SELECT * FROM tenant_users WHERE tenant_id = :tenant AND id = :id', { id });
const usuarioPorEmail = (email) => um('SELECT * FROM tenant_users WHERE tenant_id = :tenant AND email = :email', { email: String(email || '').toLowerCase().trim() });
const trocarSenhaDoUsuario = (id, senhaHash) => exec(
  `UPDATE tenant_users SET senha_hash = :hash, atualizado_em = :agora
     WHERE tenant_id = :tenant AND id = :id`,
  { id, hash: senhaHash, agora: nowISO() });
const trocarEmailDoUsuario = (id, email) => exec(
  `UPDATE tenant_users SET email = :email, atualizado_em = :agora
     WHERE tenant_id = :tenant AND id = :id`,
  { id, email: String(email || '').toLowerCase().trim(), agora: nowISO() });
const listarUsuarios = () => q('SELECT id, tenant_id, email, nome, perfil, status, mfa_ativo, ultimo_acesso, criado_em FROM tenant_users WHERE tenant_id = :tenant ORDER BY nome', {});

// ------------------------------------------------------------ entidades
const criarEntidade = (d) => {
  const id = novoId();
  exec(`INSERT INTO fin_entidades (id, tenant_id, nome, documento, regime, moeda, timezone, status, criado_em, criado_por)
        VALUES (:id, :tenant, :nome, :doc, :regime, :moeda, :tz, 'ativa', :agora, :por)`,
    { id, nome: d.nome, doc: d.documento || '', regime: d.regime || 'simples', moeda: d.moeda || 'BRL', tz: d.timezone || 'America/Sao_Paulo', agora: nowISO(), por: tenancy.userAtual() });
  return entidadePorId(id);
};
const entidadePorId = (id) => um('SELECT * FROM fin_entidades WHERE tenant_id = :tenant AND id = :id', { id });
const listarEntidades = () => q("SELECT * FROM fin_entidades WHERE tenant_id = :tenant AND status = 'ativa' ORDER BY nome", {});

// ------------------------------------------------------- plano de contas
const criarConta = (d) => {
  const id = d.id || novoId();
  exec(`INSERT INTO fin_contas (id, tenant_id, entidade_id, codigo, nome, natureza, saldo_normal,
          pai_id, aceita_lancamento, subledger, conta_bancaria_id, sistema, criado_em, criado_por)
        VALUES (:id, :tenant, :ent, :codigo, :nome, :nat, :sn, :pai, :aceita, :sub, :cb, :sis, :agora, :por)`,
    { id, ent: d.entidadeId, codigo: d.codigo, nome: d.nome, nat: d.natureza, sn: d.saldoNormal,
      pai: d.paiId || '', aceita: d.aceitaLancamento === false ? 0 : 1, sub: d.subledger || '',
      cb: d.contaBancariaId || '', sis: d.sistema ? 1 : 0, agora: nowISO(), por: tenancy.userAtual() });
  return contaPorId(id);
};
const contaPorId = (id) => um('SELECT * FROM fin_contas WHERE tenant_id = :tenant AND id = :id', { id });
const contaPorCodigo = (entidadeId, codigo) => um(
  'SELECT * FROM fin_contas WHERE tenant_id = :tenant AND entidade_id = :ent AND codigo = :codigo',
  { ent: entidadeId, codigo });
const listarContas = (entidadeId, { somenteAnaliticas = false } = {}) => q(
  `SELECT * FROM fin_contas WHERE tenant_id = :tenant AND entidade_id = :ent AND status = 'ativa'
    ${somenteAnaliticas ? 'AND aceita_lancamento = 1' : ''} ORDER BY codigo`,
  { ent: entidadeId });

// ------------------------------------------------------- centros de custo
const criarCentroCusto = (d) => {
  const id = novoId();
  exec(`INSERT INTO fin_centros_custo (id, tenant_id, entidade_id, codigo, nome, tipo, externo_id, criado_em, criado_por)
        VALUES (:id, :tenant, :ent, :codigo, :nome, :tipo, :ext, :agora, :por)`,
    { id, ent: d.entidadeId, codigo: d.codigo, nome: d.nome, tipo: d.tipo || 'centro', ext: d.externoId || '', agora: nowISO(), por: tenancy.userAtual() });
  return centroCustoPorId(id);
};
const centroCustoPorId = (id) => um('SELECT * FROM fin_centros_custo WHERE tenant_id = :tenant AND id = :id', { id });
const centroCustoPorCodigo = (entidadeId, codigo) => um(
  'SELECT * FROM fin_centros_custo WHERE tenant_id = :tenant AND entidade_id = :ent AND codigo = :codigo',
  { ent: entidadeId, codigo });
const listarCentrosCusto = (entidadeId) => q(
  "SELECT * FROM fin_centros_custo WHERE tenant_id = :tenant AND entidade_id = :ent AND status = 'ativo' ORDER BY codigo",
  { ent: entidadeId });

// ------------------------------------------------------------- períodos
const periodo = (entidadeId, competencia) => um(
  'SELECT * FROM fin_periodos WHERE tenant_id = :tenant AND entidade_id = :ent AND competencia = :comp',
  { ent: entidadeId, comp: competencia });
const criarPeriodo = (entidadeId, competencia) => {
  exec(`INSERT INTO fin_periodos (id, tenant_id, entidade_id, competencia, status, criado_em)
        VALUES (:id, :tenant, :ent, :comp, 'aberto', :agora)`,
    { id: novoId(), ent: entidadeId, comp: competencia, agora: nowISO() });
  return periodo(entidadeId, competencia);
};
const fecharPeriodo = (entidadeId, competencia, por) => exec(
  `UPDATE fin_periodos SET status = 'fechado', fechado_em = :agora, fechado_por = :por
    WHERE tenant_id = :tenant AND entidade_id = :ent AND competencia = :comp`,
  { ent: entidadeId, comp: competencia, agora: nowISO(), por });
const reabrirPeriodo = (entidadeId, competencia, por, motivo) => exec(
  `UPDATE fin_periodos SET status = 'aberto', reaberto_em = :agora, reaberto_por = :por, reabertura_motivo = :motivo
    WHERE tenant_id = :tenant AND entidade_id = :ent AND competencia = :comp`,
  { ent: entidadeId, comp: competencia, agora: nowISO(), por, motivo });
const listarPeriodos = (entidadeId) => q(
  'SELECT * FROM fin_periodos WHERE tenant_id = :tenant AND entidade_id = :ent ORDER BY competencia DESC',
  { ent: entidadeId });

// ----------------------------------------------------------------- razão
const proximoNumeroLote = (entidadeId) => {
  const r = um('SELECT MAX(numero) AS n FROM fin_lotes WHERE tenant_id = :tenant AND entidade_id = :ent', { ent: entidadeId });
  return ((r && r.n) || 0) + 1;
};
const inserirLote = (d) => {
  exec(`INSERT INTO fin_lotes (id, tenant_id, entidade_id, numero, data, competencia, memo, origem,
          origem_ref, idempotencia, status, estorno_de, total_cents, criado_em, criado_por, correlation_id)
        VALUES (:id, :tenant, :ent, :numero, :data, :comp, :memo, :origem, :ref, :idem, :status, :estornoDe, :total, :agora, :por, :cid)`,
    { id: d.id, ent: d.entidadeId, numero: d.numero, data: d.data, comp: d.competencia, memo: d.memo || '',
      origem: d.origem || 'manual', ref: d.origemRef || '', idem: d.idempotencia || '',
      status: d.status || 'rascunho', estornoDe: d.estornoDe || '', total: d.totalCents || 0,
      agora: nowISO(), por: tenancy.userAtual(), cid: tenancy.correlationId() });
  return lotePorId(d.id);
};
const inserirLinha = (d) => exec(
  `INSERT INTO fin_linhas (id, tenant_id, lote_id, ordem, conta_id, debito_cents, credito_cents,
     centro_custo_id, contraparte_id, memo, ref_tipo, ref_id, criado_em)
   VALUES (:id, :tenant, :lote, :ordem, :conta, :deb, :cred, :cc, :cp, :memo, :refTipo, :refId, :agora)`,
  { id: d.id || novoId(), lote: d.loteId, ordem: d.ordem || 0, conta: d.contaId,
    deb: d.debitoCents || 0, cred: d.creditoCents || 0, cc: d.centroCustoId || '',
    cp: d.contraparteId || '', memo: d.memo || '', refTipo: d.refTipo || '', refId: d.refId || '', agora: nowISO() });

const contabilizarLote = (id, totalCents) => exec(
  `UPDATE fin_lotes SET status = 'contabilizado', total_cents = :total,
     contabilizado_em = :agora, contabilizado_por = :por
    WHERE tenant_id = :tenant AND id = :id AND status = 'rascunho'`,
  { id, total: totalCents, agora: nowISO(), por: tenancy.userAtual() });

const marcarEstornado = (id, loteEstornoId, motivo) => exec(
  `UPDATE fin_lotes SET status = 'estornado', estornado_por = :estorno, estorno_motivo = :motivo
    WHERE tenant_id = :tenant AND id = :id AND status = 'contabilizado'`,
  { id, estorno: loteEstornoId, motivo });

const lotePorId = (id) => um('SELECT * FROM fin_lotes WHERE tenant_id = :tenant AND id = :id', { id });
const lotePorIdempotencia = (chave) => um(
  'SELECT * FROM fin_lotes WHERE tenant_id = :tenant AND idempotencia = :chave', { chave });
const linhasDoLote = (loteId) => q(
  `SELECT l.*, c.codigo AS conta_codigo, c.nome AS conta_nome, c.natureza
     FROM fin_linhas l JOIN fin_contas c ON c.id = l.conta_id
    WHERE l.tenant_id = :tenant AND l.lote_id = :lote ORDER BY l.ordem`, { lote: loteId });
const listarLotes = (entidadeId, { competencia = '', status = '', limite = 200 } = {}) => q(
  `SELECT * FROM fin_lotes WHERE tenant_id = :tenant AND entidade_id = :ent
     ${competencia ? 'AND competencia = :comp' : ''} ${status ? 'AND status = :status' : ''}
   ORDER BY data DESC, numero DESC LIMIT :limite`,
  { ent: entidadeId, comp: competencia, status, limite });

// Lote ESTORNADO continua valendo no saldo: o estorno é um lançamento
// espelho que o compensa, não uma remoção. Filtrar por 'contabilizado'
// tiraria o original e deixaria só a contrapartida — invertendo o saldo.
// Por isso o critério é "não é rascunho", e não "é contabilizado".
/** Saldo de uma conta pelo razão (nunca por soma de tabela transacional). */
const saldoDaConta = (contaId, { ate = '', desde = '' } = {}) => um(
  `SELECT COALESCE(SUM(l.debito_cents),0) AS debito, COALESCE(SUM(l.credito_cents),0) AS credito
     FROM fin_linhas l JOIN fin_lotes b ON b.id = l.lote_id
    WHERE l.tenant_id = :tenant AND l.conta_id = :conta AND b.status <> 'rascunho'
      ${desde ? 'AND b.data >= :desde' : ''} ${ate ? 'AND b.data <= :ate' : ''}`,
  { conta: contaId, desde, ate });

/** Balancete: saldo de todas as contas analíticas da entidade no período. */
/**
 * Balancete de todas as analíticas, com filtro de período.
 *
 * ⚠️ O `CASE WHEN b.id IS NOT NULL` NÃO é enfeite. A conta parte de
 * `fin_contas` (para trazer também as contas sem movimento), então as duas
 * junções são LEFT. Com o filtro de data só na junção do lote, a LINHA
 * continua na saída quando o lote fica de fora do período — e somar
 * `l.debito_cents` direto incluiria o mês inteiro que se quis excluir.
 *
 * Era exatamente esse o bug: o DRE de agosto mostrava junho + julho +
 * agosto, silenciosamente, porque o filtro de período não tinha efeito
 * nenhum sobre a soma. Só apareceu quando a produção recebeu três meses.
 */
const balancete = (entidadeId, { desde = '', ate = '' } = {}) => q(
  `SELECT c.id, c.codigo, c.nome, c.natureza, c.saldo_normal,
          COALESCE(SUM(CASE WHEN b.id IS NOT NULL THEN l.debito_cents  ELSE 0 END), 0) AS debito,
          COALESCE(SUM(CASE WHEN b.id IS NOT NULL THEN l.credito_cents ELSE 0 END), 0) AS credito
     FROM fin_contas c
     LEFT JOIN fin_linhas l ON l.conta_id = c.id AND l.tenant_id = c.tenant_id
     LEFT JOIN fin_lotes b ON b.id = l.lote_id AND b.status <> 'rascunho'
          ${desde ? 'AND b.data >= :desde' : ''} ${ate ? 'AND b.data <= :ate' : ''}
    WHERE c.tenant_id = :tenant AND c.entidade_id = :ent AND c.aceita_lancamento = 1
    GROUP BY c.id ORDER BY c.codigo`,
  { ent: entidadeId, desde, ate });

/** Razão de uma conta: cada linha com o lote de origem (drill-down). */
const razaoDaConta = (contaId, { desde = '', ate = '', limite = 500 } = {}) => q(
  `SELECT l.id, l.debito_cents, l.credito_cents, l.memo, l.ref_tipo, l.ref_id,
          b.id AS lote_id, b.numero, b.data, b.competencia, b.memo AS lote_memo,
          b.origem, b.origem_ref, b.status
     FROM fin_linhas l JOIN fin_lotes b ON b.id = l.lote_id
    WHERE l.tenant_id = :tenant AND l.conta_id = :conta AND b.status <> 'rascunho'
      ${desde ? 'AND b.data >= :desde' : ''} ${ate ? 'AND b.data <= :ate' : ''}
    ORDER BY b.data, b.numero LIMIT :limite`,
  { conta: contaId, desde, ate, limite });

/** Resultado por centro de custo (DRE por imóvel/projeto). */
const resultadoPorCentro = (entidadeId, { desde = '', ate = '' } = {}) => q(
  `SELECT COALESCE(NULLIF(l.centro_custo_id,''),'(sem centro)') AS centro_id,
          c.natureza,
          COALESCE(SUM(l.debito_cents),0) AS debito,
          COALESCE(SUM(l.credito_cents),0) AS credito
     FROM fin_linhas l
     JOIN fin_lotes b ON b.id = l.lote_id AND b.status <> 'rascunho'
     JOIN fin_contas c ON c.id = l.conta_id
    WHERE l.tenant_id = :tenant AND b.entidade_id = :ent AND c.natureza IN ('receita','despesa')
      ${desde ? 'AND b.data >= :desde' : ''} ${ate ? 'AND b.data <= :ate' : ''}
    GROUP BY centro_id, c.natureza`,
  { ent: entidadeId, desde, ate });

// ------------------------------------------------------- contrapartes
const criarContraparte = (d) => {
  const id = novoId();
  exec(`INSERT INTO fin_contrapartes (id, tenant_id, entidade_id, tipo, nome, documento, email, telefone, externo_id, criado_em, criado_por)
        VALUES (:id, :tenant, :ent, :tipo, :nome, :doc, :email, :tel, :ext, :agora, :por)`,
    { id, ent: d.entidadeId, tipo: d.tipo || 'fornecedor', nome: d.nome, doc: d.documento || '',
      email: d.email || '', tel: d.telefone || '', ext: d.externoId || '', agora: nowISO(), por: tenancy.userAtual() });
  return contraparte(id);
};
const contraparte = (id) => um('SELECT * FROM fin_contrapartes WHERE tenant_id = :tenant AND id = :id', { id });
const listarContrapartes = (entidadeId, tipo = '') => q(
  `SELECT * FROM fin_contrapartes WHERE tenant_id = :tenant AND entidade_id = :ent AND status = 'ativo'
     ${tipo ? "AND tipo IN (:tipo, 'ambos')" : ''} ORDER BY nome`, { ent: entidadeId, tipo });

// --------------------------------------------------- contas bancárias
const criarContaBancaria = (d) => {
  const id = novoId();
  exec(`INSERT INTO fin_contas_bancarias (id, tenant_id, entidade_id, nome, banco, agencia, numero, tipo,
          conta_id, saldo_inicial_cents, saldo_inicial_data, criado_em, criado_por)
        VALUES (:id, :tenant, :ent, :nome, :banco, :ag, :num, :tipo, :conta, :saldo, :data, :agora, :por)`,
    { id, ent: d.entidadeId, nome: d.nome, banco: d.banco || '', ag: d.agencia || '', num: d.numero || '',
      tipo: d.tipo || 'corrente', conta: d.contaId || '', saldo: d.saldoInicialCents || 0,
      data: d.saldoInicialData || '', agora: nowISO(), por: tenancy.userAtual() });
  return contaBancaria(id);
};
const contaBancaria = (id) => um('SELECT * FROM fin_contas_bancarias WHERE tenant_id = :tenant AND id = :id', { id });
const listarContasBancarias = (entidadeId) => q(
  "SELECT * FROM fin_contas_bancarias WHERE tenant_id = :tenant AND entidade_id = :ent AND status = 'ativa' ORDER BY nome",
  { ent: entidadeId });

// ------------------------------------------------------- importações
const criarImportacao = (d) => {
  const id = novoId();
  exec(`INSERT INTO fin_importacoes (id, tenant_id, entidade_id, conta_bancaria_id, formato, fonte,
          arquivo_hash, linhas_lidas, linhas_novas, linhas_duplicadas, linhas_rejeitadas, rejeitos, criado_em, criado_por)
        VALUES (:id, :tenant, :ent, :cb, :fmt, :fonte, :hash, :lidas, :novas, :dup, :rej, :rejeitos, :agora, :por)`,
    { id, ent: d.entidadeId, cb: d.contaBancariaId || '', fmt: d.formato || 'csv', fonte: d.fonte || '',
      hash: d.arquivoHash || '', lidas: d.linhasLidas || 0, novas: d.linhasNovas || 0,
      dup: d.linhasDuplicadas || 0, rej: d.linhasRejeitadas || 0, rejeitos: j.str(d.rejeitos || []),
      agora: nowISO(), por: tenancy.userAtual() });
  return importacao(id);
};
const importacao = (id) => um('SELECT * FROM fin_importacoes WHERE tenant_id = :tenant AND id = :id', { id });
const importacaoPorHash = (contaBancariaId, hash) => um(
  'SELECT * FROM fin_importacoes WHERE tenant_id = :tenant AND conta_bancaria_id = :cb AND arquivo_hash = :hash',
  { cb: contaBancariaId, hash });
const listarImportacoes = (entidadeId, limite = 50) => q(
  'SELECT * FROM fin_importacoes WHERE tenant_id = :tenant AND entidade_id = :ent ORDER BY criado_em DESC LIMIT :limite',
  { ent: entidadeId, limite });

// -------------------------------------------------- transações do banco
const inserirTransacao = (d) => {
  const id = novoId();
  exec(`INSERT INTO fin_transacoes_banco (id, tenant_id, entidade_id, conta_bancaria_id, importacao_id,
          data, valor_cents, descricao, documento, contraparte_nome, contraparte_doc, fingerprint, bruto, status, criado_em)
        VALUES (:id, :tenant, :ent, :cb, :imp, :data, :valor, :desc, :doc, :cpn, :cpd, :fp, :bruto, 'nova', :agora)`,
    { id, ent: d.entidadeId, cb: d.contaBancariaId, imp: d.importacaoId || '', data: d.data,
      valor: d.valorCents, desc: d.descricao || '', doc: d.documento || '', cpn: d.contraparteNome || '',
      cpd: d.contraparteDoc || '', fp: d.fingerprint, bruto: j.str(d.bruto || {}), agora: nowISO() });
  return transacao(id);
};
const transacao = (id) => um('SELECT * FROM fin_transacoes_banco WHERE tenant_id = :tenant AND id = :id', { id });
const transacaoPorFingerprint = (contaBancariaId, fp) => um(
  'SELECT * FROM fin_transacoes_banco WHERE tenant_id = :tenant AND conta_bancaria_id = :cb AND fingerprint = :fp',
  { cb: contaBancariaId, fp });
const listarTransacoes = (entidadeId, { status = '', contaBancariaId = '', desde = '', ate = '', limite = 200 } = {}) => q(
  `SELECT * FROM fin_transacoes_banco WHERE tenant_id = :tenant AND entidade_id = :ent
     ${status ? 'AND status = :status' : ''} ${contaBancariaId ? 'AND conta_bancaria_id = :cb' : ''}
     ${desde ? 'AND data >= :desde' : ''} ${ate ? 'AND data <= :ate' : ''}
   ORDER BY data DESC, criado_em DESC LIMIT :limite`,
  { ent: entidadeId, status, cb: contaBancariaId, desde, ate, limite });
const atualizarTransacao = (id, campos) => {
  const permitidos = ['status', 'sugestao', 'lote_id', 'ignorada_motivo'];
  const sets = [], params = { id, agora: nowISO() };
  for (const [k, v] of Object.entries(campos)) {
    if (!permitidos.includes(k)) continue;
    sets.push(`${k} = :${k}`); params[k] = typeof v === 'object' ? j.str(v) : v;
  }
  if (!sets.length) return transacao(id);
  exec(`UPDATE fin_transacoes_banco SET ${sets.join(', ')}, atualizado_em = :agora
         WHERE tenant_id = :tenant AND id = :id`, params);
  return transacao(id);
};
const contarTransacoes = (entidadeId) => q(
  `SELECT status, COUNT(*) AS n FROM fin_transacoes_banco
    WHERE tenant_id = :tenant AND entidade_id = :ent GROUP BY status`, { ent: entidadeId });

// ------------------------------------------------------------- regras
const criarRegra = (d) => {
  const id = novoId();
  exec(`INSERT INTO fin_regras_classificacao (id, tenant_id, entidade_id, nome, prioridade, padrao, sentido,
          valor_min_cents, valor_max_cents, conta_id, centro_custo_id, contraparte_id, confianca, origem, criado_em, criado_por)
        VALUES (:id, :tenant, :ent, :nome, :prio, :padrao, :sentido, :min, :max, :conta, :cc, :cp, :conf, :origem, :agora, :por)`,
    { id, ent: d.entidadeId, nome: d.nome, prio: d.prioridade || 100, padrao: d.padrao || '',
      sentido: d.sentido || 'ambos', min: d.valorMinCents || 0, max: d.valorMaxCents || 0,
      conta: d.contaId || '', cc: d.centroCustoId || '', cp: d.contraparteId || '',
      conf: d.confianca == null ? 80 : d.confianca, origem: d.origem || 'manual', agora: nowISO(), por: tenancy.userAtual() });
  return regra(id);
};
const regra = (id) => um('SELECT * FROM fin_regras_classificacao WHERE tenant_id = :tenant AND id = :id', { id });
const listarRegras = (entidadeId) => q(
  `SELECT * FROM fin_regras_classificacao WHERE tenant_id = :tenant AND entidade_id = :ent AND status = 'ativa'
   ORDER BY prioridade, criado_em`, { ent: entidadeId });
const registrarAcertoRegra = (id, acertou) => exec(
  `UPDATE fin_regras_classificacao SET ${acertou ? 'acertos = acertos + 1' : 'erros = erros + 1'}
    WHERE tenant_id = :tenant AND id = :id`, { id });

// --------------------------------------------------------- aprovações
const criarAprovacao = (d) => {
  const id = novoId();
  exec(`INSERT INTO fin_aprovacoes (id, tenant_id, entidade_id, acao, nivel, objeto_tipo, objeto_id,
          payload, previa, valor_cents, solicitante, solicitado_em, motivo, expira_em, correlation_id)
        VALUES (:id, :tenant, :ent, :acao, :nivel, :ot, :oi, :payload, :previa, :valor, :sol, :agora, :motivo, :expira, :cid)`,
    { id, ent: d.entidadeId || '', acao: d.acao, nivel: d.nivel == null ? 2 : d.nivel,
      ot: d.objetoTipo || '', oi: d.objetoId || '', payload: j.str(d.payload || {}), previa: j.str(d.previa || {}),
      valor: d.valorCents || 0, sol: tenancy.userAtual(), agora: nowISO(), motivo: d.motivo || '',
      expira: d.expiraEm || '', cid: tenancy.correlationId() });
  return aprovacao(id);
};
const aprovacao = (id) => um('SELECT * FROM fin_aprovacoes WHERE tenant_id = :tenant AND id = :id', { id });
const listarAprovacoes = (status = 'pendente', limite = 100) => q(
  `SELECT * FROM fin_aprovacoes WHERE tenant_id = :tenant ${status ? 'AND status = :status' : ''}
   ORDER BY solicitado_em DESC LIMIT :limite`, { status, limite });
const decidirAprovacao = (id, { status, decisor, motivo }) => exec(
  `UPDATE fin_aprovacoes SET status = :status, decisor = :decisor, decidido_em = :agora, decisao_motivo = :motivo
    WHERE tenant_id = :tenant AND id = :id AND status = 'pendente'`,
  { id, status, decisor, motivo: motivo || '', agora: nowISO() });
const registrarExecucao = (id, { status, resultado }) => exec(
  `UPDATE fin_aprovacoes SET status = :status, resultado = :resultado, executado_em = :agora
    WHERE tenant_id = :tenant AND id = :id`,
  { id, status, resultado: j.str(resultado || {}), agora: nowISO() });
const expirarAprovacoesVencidas = (agora) => exec(
  `UPDATE fin_aprovacoes SET status = 'expirada'
    WHERE tenant_id = :tenant AND status = 'pendente' AND expira_em <> '' AND expira_em < :agora`,
  { agora });

// --------------------------------------------------------- auditoria
const ultimoAudit = (tenantId) => um(
  'SELECT seq, hash FROM audit_logs WHERE tenant_id = :tenant ORDER BY seq DESC LIMIT 1',
  { tenant: tenantId });
const inserirAudit = (d) => {
  db.prepare(`INSERT INTO audit_logs (id, tenant_id, seq, quando, ator, ator_tipo, acao, objeto_tipo,
      objeto_id, motivo, detalhe, correlation_id, origem_ip, hash_anterior, hash)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(
    d.id, d.tenantId, d.seq, d.quando, d.ator, d.atorTipo, d.acao, d.objetoTipo, d.objetoId,
    d.motivo, d.detalhe, d.correlationId, d.origemIp, d.hashAnterior, d.hash);
};
const listarAudit = (filtros = {}) => q(
  `SELECT * FROM audit_logs WHERE tenant_id = :tenant
     ${filtros.objetoTipo ? 'AND objeto_tipo = :ot' : ''} ${filtros.objetoId ? 'AND objeto_id = :oi' : ''}
   ORDER BY seq DESC LIMIT :limite`,
  { ot: filtros.objetoTipo || '', oi: filtros.objetoId || '', limite: filtros.limite || 200 });
const auditEmOrdem = (tenantId) => db.prepare(
  'SELECT * FROM audit_logs WHERE tenant_id = ? ORDER BY seq').all(tenantId);

/**
 * Parcelas em aberto com o que o casamento com o extrato precisa: o saldo,
 * o vencimento, o documento e o nome da contraparte. Uma consulta só —
 * casar linha a linha do extrato contra o banco seria N+1.
 */
const parcelasAbertasParaCasamento = (entidadeId, especie) => q(
  `SELECT p.id, p.titulo_id, p.numero, p.vencimento, p.valor_cents, p.pago_cents,
          t.especie, t.documento, t.descricao, t.competencia,
          c.nome AS contraparte_nome, c.id AS contraparte_id
     FROM fin_parcelas p
     JOIN fin_titulos t ON t.id = p.titulo_id AND t.tenant_id = p.tenant_id
     LEFT JOIN fin_contrapartes c ON c.id = t.contraparte_id AND c.tenant_id = t.tenant_id
    WHERE p.tenant_id = :tenant AND t.entidade_id = :ent AND t.especie = :especie
      AND p.status IN ('aberta','parcial') AND t.status <> 'cancelado'
    ORDER BY p.vencimento
    LIMIT 2000`,
  { ent: entidadeId, especie });

/**
 * Saldos por natureza cuja contraparte aponta para outra empresa da mesma
 * conta — a matéria-prima da eliminação no consolidado. Agrupado por
 * empresa-par: eliminar em bloco esconderia descasamento entre as duas.
 */
const saldosIntragrupo = (entidadeId, { ate = '' } = {}) => q(
  `SELECT cp.entidade_grupo_id AS par, c.natureza,
          COALESCE(SUM(l.debito_cents), 0)  AS debito,
          COALESCE(SUM(l.credito_cents), 0) AS credito
     FROM fin_linhas l
     JOIN fin_lotes b ON b.id = l.lote_id AND b.tenant_id = l.tenant_id
     JOIN fin_contas c ON c.id = l.conta_id AND c.tenant_id = l.tenant_id
     JOIN fin_contrapartes cp ON cp.id = l.contraparte_id AND cp.tenant_id = l.tenant_id
    WHERE l.tenant_id = :tenant AND b.entidade_id = :ent AND b.status <> 'rascunho'
      AND cp.entidade_grupo_id <> ''
      ${ate ? 'AND b.data <= :ate' : ''}
    GROUP BY cp.entidade_grupo_id, c.natureza`,
  { ent: entidadeId, ate });

const marcarContraparteDoGrupo = (id, entidadeGrupoId) => exec(
  `UPDATE fin_contrapartes SET entidade_grupo_id = :par, atualizado_em = :agora
     WHERE tenant_id = :tenant AND id = :id`,
  { id, par: String(entidadeGrupoId || ''), agora: nowISO() });

// ------------------------------------------------------------- cobrança
const registrarPassoDeCobranca = (d) => exec(
  `INSERT INTO fin_cobrancas (id, tenant_id, entidade_id, parcela_id, passo, canal, observacao, criado_em, criado_por)
   VALUES (:id, :tenant, :ent, :p, :passo, :canal, :obs, :agora, :por)`,
  { id: d.id, ent: d.entidadeId, p: d.parcelaId, passo: d.passo, canal: d.canal || '',
    obs: d.observacao || '', agora: nowISO(), por: tenancy.userAtual() });
const passosDeCobranca = (entidadeId) => q(
  'SELECT parcela_id, passo FROM fin_cobrancas WHERE tenant_id = :tenant AND entidade_id = :ent',
  { ent: entidadeId });
const passosDaParcela = (parcelaId) => q(
  'SELECT * FROM fin_cobrancas WHERE tenant_id = :tenant AND parcela_id = :p ORDER BY criado_em',
  { p: parcelaId });
const parcela = (id) => um(
  `SELECT p.*, t.entidade_id, t.especie, t.status AS titulo_status
     FROM fin_parcelas p JOIN fin_titulos t ON t.id = p.titulo_id AND t.tenant_id = p.tenant_id
    WHERE p.tenant_id = :tenant AND p.id = :id`, { id });

// ---------------------------------------------------------- ativos fixos
const criarAtivo = (d) => {
  exec(`INSERT INTO fin_ativos (id, tenant_id, entidade_id, nome, categoria, conta_id, centro_custo_id,
          aquisicao, custo_cents, residual_cents, vida_util_meses, inicio_depreciacao, criado_em, criado_por)
        VALUES (:id, :tenant, :ent, :nome, :cat, :conta, :centro, :aq, :custo, :res, :vida, :ini, :agora, :por)`,
    { id: d.id, ent: d.entidadeId, nome: d.nome, cat: d.categoria || '', conta: d.contaId || '',
      centro: d.centroCustoId || '', aq: d.aquisicao, custo: d.custoCents, res: d.residualCents || 0,
      vida: d.vidaUtilMeses, ini: d.inicioDepreciacao, agora: nowISO(), por: tenancy.userAtual() });
  return ativo(d.id);
};
const ativo = (id) => um('SELECT * FROM fin_ativos WHERE tenant_id = :tenant AND id = :id', { id });
const listarAtivos = (entidadeId) => q(
  'SELECT * FROM fin_ativos WHERE tenant_id = :tenant AND entidade_id = :ent ORDER BY aquisicao, nome',
  { ent: entidadeId });
const somarDepreciacao = (id, valorCents) => exec(
  'UPDATE fin_ativos SET depreciado_cents = depreciado_cents + :v WHERE tenant_id = :tenant AND id = :id',
  { id, v: valorCents });
const baixarAtivo = (id, { data, motivo }) => exec(
  `UPDATE fin_ativos SET status = 'baixado', baixa_data = :data, baixa_motivo = :motivo
     WHERE tenant_id = :tenant AND id = :id`, { id, data, motivo: String(motivo).slice(0, 300) });

// ----------------------------------------------------- assinatura/cobrança
// `subscriptions` e `invoices` têm tenant_id — passam pelo guarda como
// qualquer tabela de domínio. As buscas do WEBHOOK são a exceção: chegam
// sem contexto (quem fala é o Mercado Pago, não o assinante), e por isso
// usam qPlataforma, que exige tenancy.comoPlataforma() com motivo.

const criarAssinatura = (d) => {
  const id = novoId();
  exec(`INSERT INTO subscriptions (id, tenant_id, plano_id, status, externo_ref, ciclo, inicio, criado_em)
        VALUES (:id, :tenant, :plano, :status, :ref, :ciclo, :inicio, :agora)`,
    { id, plano: d.planoId, status: d.status || 'ativa', ref: d.externoRef || '', ciclo: d.ciclo === 'anual' ? 'anual' : 'mensal', inicio: d.inicio || nowISO(), agora: nowISO() });
  return assinatura(id);
};
const assinatura = (id) => um('SELECT * FROM subscriptions WHERE tenant_id = :tenant AND id = :id', { id });
const assinaturaVigente = () => um(
  `SELECT * FROM subscriptions WHERE tenant_id = :tenant
     AND status IN ('pendente','ativa','inadimplente') ORDER BY criado_em DESC LIMIT 1`, {});
/** Plataforma: ciclo (mensal|anual) da assinatura mais recente não cancelada de cada conta. */
const ciclosVigentes = () => {
  const m = new Map();
  for (const r of db.prepare(`SELECT tenant_id, ciclo FROM subscriptions
      WHERE status IN ('pendente','ativa','inadimplente') ORDER BY criado_em ASC`).all()) m.set(r.tenant_id, r.ciclo);
  return m;
};
const listarAssinaturas = (limite = 24) => q(
  'SELECT * FROM subscriptions WHERE tenant_id = :tenant ORDER BY criado_em DESC LIMIT :limite', { limite });
const atualizarAssinatura = (id, campos) => {
  const permitidos = ['status', 'plano_id', 'externo_ref', 'fim', 'ciclo'];
  const sets = Object.keys(campos).filter(k => permitidos.includes(k));
  if (!sets.length) return assinatura(id);
  const bind = { id, agora: nowISO() };
  for (const k of sets) bind[k] = campos[k];
  exec(`UPDATE subscriptions SET ${sets.map(k => `${k} = :${k}`).join(', ')}, atualizado_em = :agora
        WHERE tenant_id = :tenant AND id = :id`, bind);
  return assinatura(id);
};

/** Webhook: descobre de QUEM é o preapproval. Sem contexto, por natureza. */
const assinaturaPorRefExterna = (ref) => umPlataforma(
  "SELECT * FROM subscriptions WHERE externo_ref = :ref AND externo_ref <> '' ORDER BY criado_em DESC LIMIT 1",
  { ref: String(ref || '') });

const criarInvoice = (d) => {
  const id = novoId();
  exec(`INSERT INTO invoices (id, tenant_id, competencia, valor_cents, status, vencimento, pago_em, externo_ref, criado_em)
        VALUES (:id, :tenant, :comp, :valor, :status, :venc, :pago, :ref, :agora)`,
    { id, comp: d.competencia, valor: d.valorCents || 0, status: d.status || 'aberta',
      venc: d.vencimento || '', pago: d.pagoEm || '', ref: d.externoRef || '', agora: nowISO() });
  return invoice(id);
};
const invoice = (id) => um('SELECT * FROM invoices WHERE tenant_id = :tenant AND id = :id', { id });
const listarInvoices = (limite = 12) => q(
  'SELECT * FROM invoices WHERE tenant_id = :tenant ORDER BY criado_em DESC LIMIT :limite', { limite });
const marcarInvoicePaga = (id, ref = '') => {
  exec(`UPDATE invoices SET status = 'paga', pago_em = :agora, externo_ref = CASE WHEN :ref <> '' THEN :ref ELSE externo_ref END
        WHERE tenant_id = :tenant AND id = :id`, { id, ref: String(ref || ''), agora: nowISO() });
  return invoice(id);
};

/**
 * Idempotência do pagamento: o Mercado Pago reenvia o mesmo webhook. A
 * pergunta "já registrei este pagamento?" é feita DENTRO da conta — o
 * webhook já resolveu de quem é antes de chegar aqui, e responder de
 * fora do guarda seria abrir uma leitura cruzada sem necessidade.
 */
const invoicePorRefExterna = (ref) => um(
  `SELECT * FROM invoices WHERE tenant_id = :tenant AND externo_ref = :ref AND externo_ref <> '' LIMIT 1`,
  { ref: String(ref || '') });

/** Faturamento recorrente da plataforma (MRR), conta a conta. */
const assinaturasAtivasDaPlataforma = () => qPlataforma(
  `SELECT s.tenant_id, s.status, s.plano_id, s.externo_ref, s.inicio
     FROM subscriptions s WHERE s.status IN ('ativa','inadimplente')`, {});

// ------------------------------------------------------------- eventos
const publicarEvento = (d) => {
  const id = novoId();
  exec(`INSERT INTO fin_eventos (id, tenant_id, tipo, payload, correlation_id, criado_em)
        VALUES (:id, :tenant, :tipo, :payload, :cid, :agora)`,
    { id, tipo: d.tipo, payload: j.str(d.payload || {}), cid: tenancy.correlationId(), agora: nowISO() });
  return id;
};
/**
 * Evento da PLATAFORMA (tenant_id = ''): régua de cobrança, rotinas. A
 * tabela é mista — o guarda exige o predicado de tenant_id no SQL, não
 * um contexto, porque quem grava aqui não age em nome de conta nenhuma.
 */
const eventoDePlataforma = (tipo, payload = {}) => {
  const id = novoId();
  exec(`INSERT INTO fin_eventos (id, tenant_id, tipo, payload, status, criado_em)
        VALUES (:id, '', :tipo, :payload, 'processado', :agora)`,
    { id, tipo, payload: j.str(payload || {}), agora: nowISO() });
  return id;
};
const ultimoEventoDePlataforma = (tipo) => um(
  `SELECT id, criado_em, payload FROM fin_eventos
     WHERE tenant_id = '' AND tipo = :tipo ORDER BY criado_em DESC LIMIT 1`, { tipo });

const eventosPendentes = (limite = 50) => db.prepare(
  "SELECT * FROM fin_eventos WHERE status = 'pendente' AND (proxima_em = '' OR proxima_em <= ?) ORDER BY criado_em LIMIT ?"
).all(nowISO(), limite);
const marcarEvento = (id, status, erro = '') => db.prepare(
  'UPDATE fin_eventos SET status = ?, erro = ?, tentativas = tentativas + 1, processado_em = ? WHERE id = ?'
).run(status, String(erro).slice(0, 300), nowISO(), id);

// ------------------------------------------ consultas patrimoniais
const criarConsultaAlvo = (d) => {
  const id = novoId();
  exec(`INSERT INTO fin_consulta_alvos
        (id, tenant_id, entidade_id, nome, tipo, documento_cifrado, documento_hash,
         documento_mascarado, frequencia, fontes, proxima_consulta, ativo,
         criado_em, criado_por, atualizado_em)
        VALUES (:id, :tenant, :entidade, :nome, :tipo, :cifrado, :hash,
                :mascara, :frequencia, :fontes, :proxima, 1, :agora, :por, :agora)`, {
    id, entidade: d.entidadeId, nome: d.nome, tipo: d.tipo,
    cifrado: d.documentoCifrado, hash: d.documentoHash,
    mascara: d.documentoMascarado, frequencia: d.frequencia,
    fontes: j.str(d.fontes || []), proxima: d.proximaConsulta || '',
    agora: nowISO(), por: tenancy.userAtual(),
  });
  return consultaAlvo(id);
};

const consultaAlvo = (id) => um(
  `SELECT * FROM fin_consulta_alvos
    WHERE tenant_id = :tenant AND entidade_id = :entidade AND id = :id`,
  { entidade: tenancy.entidadeAtual(), id });

const consultaAlvoPorHash = (hash) => um(
  `SELECT * FROM fin_consulta_alvos
    WHERE tenant_id = :tenant AND entidade_id = :entidade AND documento_hash = :hash`,
  { entidade: tenancy.entidadeAtual(), hash });

const listarConsultaAlvos = (entidadeId, { incluirInativos = false } = {}) => q(
  `SELECT * FROM fin_consulta_alvos
    WHERE tenant_id = :tenant AND entidade_id = :entidade
      ${incluirInativos ? '' : 'AND ativo = 1'}
    ORDER BY ativo DESC, proxima_consulta, nome`, { entidade: entidadeId });

const atualizarAgendaConsulta = (id, d) => {
  exec(`UPDATE fin_consulta_alvos SET
          frequencia = :frequencia, fontes = :fontes,
          proxima_consulta = :proxima, ativo = :ativo, atualizado_em = :agora
        WHERE tenant_id = :tenant AND entidade_id = :entidade AND id = :id`, {
    id, entidade: tenancy.entidadeAtual(), frequencia: d.frequencia,
    fontes: j.str(d.fontes || []), proxima: d.proximaConsulta || '',
    ativo: d.ativo === false ? 0 : 1, agora: nowISO(),
  });
  return consultaAlvo(id);
};

const registrarConsultaResultado = (d) => {
  const id = novoId();
  exec(`INSERT INTO fin_consulta_resultados
        (id, tenant_id, entidade_id, alvo_id, fonte, status, resumo,
         proxima_acao, credito_ref, valor_confirmado_cents,
         valor_potencial_cents, consultado_em, criado_por)
        VALUES (:id, :tenant, :entidade, :alvo, :fonte, :status, :resumo,
                :acao, :credito, :confirmado, :potencial, :quando, :por)`, {
    id, entidade: d.entidadeId, alvo: d.alvoId, fonte: d.fonte,
    status: d.status, resumo: d.resumo || '', acao: d.proximaAcao || '',
    credito: d.creditoRef || '', confirmado: d.valorConfirmadoCents || 0,
    potencial: d.valorPotencialCents || 0, quando: d.consultadoEm || nowISO(),
    por: tenancy.userAtual(),
  });
  return consultaResultado(id);
};

const consultaResultado = (id) => um(
  `SELECT * FROM fin_consulta_resultados
    WHERE tenant_id = :tenant AND entidade_id = :entidade AND id = :id`,
  { entidade: tenancy.entidadeAtual(), id });

const listarConsultaResultados = (alvoId) => q(
  `SELECT * FROM fin_consulta_resultados
    WHERE tenant_id = :tenant AND entidade_id = :entidade AND alvo_id = :alvo
    ORDER BY consultado_em DESC, id DESC`,
  { entidade: tenancy.entidadeAtual(), alvo: alvoId });

// ------------------------------------------- inteligência de investimentos
// Fundação privada do CEO. Estas funções guardam somente acesso e política;
// dados de mercado, recomendações, ordens e lançamentos não pertencem aqui.
const acessoInvestimentosPorUsuario = (usuarioId) => um(
  `SELECT * FROM fin_inv_acessos
    WHERE tenant_id = :tenant AND usuario_id = :usuario AND ativo = 1`,
  { usuario: usuarioId });

const listarAcessosInvestimentos = () => q(
  `SELECT a.*, u.nome AS usuario_nome, u.email AS usuario_email, u.perfil AS usuario_perfil
     FROM fin_inv_acessos a
     JOIN tenant_users u ON u.tenant_id = a.tenant_id AND u.id = a.usuario_id
    WHERE a.tenant_id = :tenant
    ORDER BY a.ativo DESC, a.concedido_em DESC`, {});

const concederAcessoInvestimentos = (usuarioId) => {
  const existente = um(
    'SELECT * FROM fin_inv_acessos WHERE tenant_id = :tenant AND usuario_id = :usuario',
    { usuario: usuarioId });
  const agora = nowISO();
  const por = tenancy.userAtual();
  if (existente) {
    exec(`UPDATE fin_inv_acessos
             SET ativo = 1, papel = 'ceo', concedido_em = :agora, concedido_por = :por,
                 revogado_em = '', revogado_por = ''
           WHERE tenant_id = :tenant AND id = :id`,
      { id: existente.id, agora, por });
    return acessoInvestimentosPorUsuario(usuarioId);
  }
  const id = novoId();
  exec(`INSERT INTO fin_inv_acessos
          (id, tenant_id, usuario_id, papel, ativo, concedido_em, concedido_por)
        VALUES (:id, :tenant, :usuario, 'ceo', 1, :agora, :por)`,
    { id, usuario: usuarioId, agora, por });
  return acessoInvestimentosPorUsuario(usuarioId);
};

const revogarAcessoInvestimentos = (usuarioId) => {
  exec(`UPDATE fin_inv_acessos
           SET ativo = 0, revogado_em = :agora, revogado_por = :por
         WHERE tenant_id = :tenant AND usuario_id = :usuario AND ativo = 1`,
    { usuario: usuarioId, agora: nowISO(), por: tenancy.userAtual() });
  return um(
    'SELECT * FROM fin_inv_acessos WHERE tenant_id = :tenant AND usuario_id = :usuario',
    { usuario: usuarioId });
};

const configInvestimentos = () => um(
  'SELECT * FROM fin_inv_config WHERE tenant_id = :tenant', {});

const garantirConfigInvestimentos = () => {
  const existente = configInvestimentos();
  if (existente) {
    if (existente.metodologia_versao_ativa !== politicaInvestimentos.METODOLOGIA) {
      exec(`UPDATE fin_inv_config
               SET metodologia_versao_ativa = :metodologia, atualizado_em = :agora
             WHERE tenant_id = :tenant`,
        { metodologia: politicaInvestimentos.METODOLOGIA, agora: nowISO() });
    }
    return configInvestimentos();
  }
  const id = novoId();
  const agora = nowISO();
  exec(`INSERT INTO fin_inv_config
          (id, tenant_id, metodologia_versao_ativa, criado_em, criado_por, atualizado_em)
        VALUES (:id, :tenant, :metodologia, :agora, :por, :agora)`,
    { id, metodologia: politicaInvestimentos.METODOLOGIA, agora, por: tenancy.userAtual() });
  return configInvestimentos();
};

const listarMandatosInvestimentos = () => q(
  `SELECT * FROM fin_inv_mandatos
    WHERE tenant_id = :tenant AND ativo = 1
    ORDER BY CASE chave WHEN 'caixa' THEN 1 WHEN 'longo_prazo' THEN 2 ELSE 3 END`, {});

const garantirMandatosInvestimentos = () => {
  const sementes = politicaInvestimentos.sementes();
  politicaInvestimentos.validar(sementes);
  for (const s of sementes) {
    const ativo = um(
      `SELECT * FROM fin_inv_mandatos
        WHERE tenant_id = :tenant AND chave = :chave AND ativo = 1
        ORDER BY versao DESC LIMIT 1`, { chave: s.chave });
    if (ativo && ativo.versao >= politicaInvestimentos.VERSAO) continue;
    exec(`UPDATE fin_inv_mandatos SET ativo = 0
           WHERE tenant_id = :tenant AND chave = :chave AND ativo = 1`, { chave: s.chave });
    const versaoExistente = um(
      `SELECT * FROM fin_inv_mandatos
        WHERE tenant_id = :tenant AND chave = :chave AND versao = :versao`,
      { chave: s.chave, versao: politicaInvestimentos.VERSAO });
    if (versaoExistente) {
      exec(`UPDATE fin_inv_mandatos SET ativo = 1
             WHERE tenant_id = :tenant AND id = :id`, { id: versaoExistente.id });
      continue;
    }
    exec(`INSERT INTO fin_inv_mandatos
            (id, tenant_id, chave, nome, horizonte_dias, liquidez_minima_cents,
             perda_maxima_ppm, limites, benchmarks, ativo, versao, criado_em, criado_por)
          VALUES (:id, :tenant, :chave, :nome, :horizonte, :liquidez, :perda,
                  :limites, :benchmarks, 1, :versao, :agora, :por)`, {
      id: novoId(), chave: s.chave, nome: s.nome, horizonte: s.horizonte,
      liquidez: s.liquidezMinimaCents, perda: s.perdaMaximaPpm,
      limites: j.str(s.limites), benchmarks: j.str(s.benchmarks),
      versao: politicaInvestimentos.VERSAO, agora: nowISO(), por: tenancy.userAtual(),
    });
  }
  return listarMandatosInvestimentos();
};

const listarFontesInvestimentos = () => q(
  `SELECT * FROM fin_inv_fontes
    WHERE tenant_id = :tenant
    ORDER BY CASE status
      WHEN 'ativa' THEN 1 WHEN 'aprovada_prototipo' THEN 2 WHEN 'manual' THEN 3
      WHEN 'condicional' THEN 4 ELSE 5 END, nome`, {});

const fonteInvestimentosPorChave = (chave) => um(
  'SELECT * FROM fin_inv_fontes WHERE tenant_id = :tenant AND chave = :chave',
  { chave });

const garantirFontesInvestimentos = () => {
  catalogoInvestimentos.validar();
  const agora = nowISO();
  const por = tenancy.userAtual();
  for (const f of catalogoInvestimentos.FONTES) {
    const existente = um(
      'SELECT * FROM fin_inv_fontes WHERE tenant_id = :tenant AND chave = :chave',
      { chave: f.chave });
    if (!existente) {
      exec(`INSERT INTO fin_inv_fontes
              (id, tenant_id, chave, nome, categoria, tipo_acesso, status, dominio,
               atraso_minutos, classes, condicoes, versao_catalogo, criado_em,
               criado_por, atualizado_em)
            VALUES (:id, :tenant, :chave, :nome, :categoria, :tipo, :status, :dominio,
                    :atraso, :classes, :condicoes, :versao, :agora, :por, :agora)`, {
        id: novoId(), chave: f.chave, nome: f.nome, categoria: f.categoria,
        tipo: f.tipoAcesso, status: f.status, dominio: f.dominio,
        atraso: f.atrasoMinutos, classes: j.str(f.classes), condicoes: f.condicoes,
        versao: catalogoInvestimentos.VERSAO, agora, por,
      });
      continue;
    }
    if (existente.versao_catalogo >= catalogoInvestimentos.VERSAO) continue;
    // Atualiza descrição do catálogo, mas nunca rebaixa/promove o status nem
    // substitui a referência de licença decidida por uma pessoa.
    exec(`UPDATE fin_inv_fontes SET nome = :nome, categoria = :categoria,
             tipo_acesso = :tipo, dominio = :dominio, atraso_minutos = :atraso,
             classes = :classes, condicoes = :condicoes, versao_catalogo = :versao,
             atualizado_em = :agora
           WHERE tenant_id = :tenant AND id = :id`, {
      id: existente.id, nome: f.nome, categoria: f.categoria, tipo: f.tipoAcesso,
      dominio: f.dominio, atraso: f.atrasoMinutos, classes: j.str(f.classes),
      condicoes: f.condicoes, versao: catalogoInvestimentos.VERSAO, agora,
    });
  }
  return listarFontesInvestimentos();
};

const registrarColetaInvestimentos = (d) => {
  const id = novoId();
  exec(`INSERT INTO fin_inv_coletas
          (id, tenant_id, fonte_id, status, iniciada_em, concluida_em, registros,
           dataset_hash, resumo, erro, criado_por)
        VALUES (:id, :tenant, :fonte, :status, :inicio, :fim, :registros,
                :hash, :resumo, :erro, :por)`, {
    id, fonte: d.fonteId, status: d.status, inicio: d.iniciadaEm,
    fim: d.concluidaEm, registros: d.registros || 0, hash: d.datasetHash || '',
    resumo: j.str(d.resumo || {}), erro: d.erro || '', por: tenancy.userAtual(),
  });
  return um('SELECT * FROM fin_inv_coletas WHERE tenant_id = :tenant AND id = :id', { id });
};

const ultimasColetasInvestimentos = () => q(
  `SELECT c.*, f.chave AS fonte_chave, f.nome AS fonte_nome
     FROM fin_inv_coletas c JOIN fin_inv_fontes f
       ON f.tenant_id = c.tenant_id AND f.id = c.fonte_id
    WHERE c.tenant_id = :tenant
    ORDER BY c.iniciada_em DESC, c.id DESC LIMIT 100`, {});

const registrarEvidenciaInvestimentos = (d) => {
  const id = novoId();
  exec(`INSERT OR IGNORE INTO fin_inv_evidencias
          (id, tenant_id, instrumento_id, fonte_id, tipo, periodo_ref, capturado_em,
           valor_minor, escala, unidade, moeda, dados, integridade, url, sha256,
           expira_em, criado_em)
        VALUES (:id, :tenant, NULL, :fonte, :tipo, :periodo, :capturado,
                :valor, :escala, :unidade, :moeda, :dados, :integridade, :url,
                :sha, :expira, :agora)`, {
    id, fonte: d.fonteId, tipo: d.tipo, periodo: d.periodoRef,
    capturado: d.capturadoEm, valor: d.valorMinor, escala: d.escala,
    unidade: d.unidade || '', moeda: d.moeda || '', dados: j.str(d.dados || {}),
    integridade: d.integridade, url: d.url || '', sha: d.sha256,
    expira: d.expiraEm || '', agora: nowISO(),
  });
  const equivalentes = q(`SELECT * FROM fin_inv_evidencias
    WHERE tenant_id = :tenant AND tipo = :tipo
      AND periodo_ref = :periodo`, {
    tipo: d.tipo, periodo: d.periodoRef,
  });
  const valores = new Set(equivalentes
    .filter(e => e.valor_minor != null)
    .map(e => `${e.valor_minor}|${e.escala}|${e.unidade}|${e.moeda}`));
  if (valores.size > 1) {
    for (const e of equivalentes) {
      const dados = j.parse(e.dados, {});
      dados.motivoIntegridade = 'valores_divergentes_mesmo_periodo';
      dados.evidenciasConflitantes = equivalentes.filter(x => x.id !== e.id).map(x => x.id);
      exec(`UPDATE fin_inv_evidencias SET integridade = 'conflitante', dados = :dados
             WHERE tenant_id = :tenant AND id = :id`, { id: e.id, dados: j.str(dados) });
    }
  }
  return um(`SELECT * FROM fin_inv_evidencias
    WHERE tenant_id = :tenant AND fonte_id = :fonte AND tipo = :tipo
      AND periodo_ref = :periodo AND sha256 = :sha LIMIT 1`, {
    fonte: d.fonteId, tipo: d.tipo, periodo: d.periodoRef, sha: d.sha256,
  });
};

const listarEvidenciasInvestimentos = () => q(
  `SELECT e.*, f.chave AS fonte_chave, f.nome AS fonte_nome, f.status AS fonte_status
     FROM fin_inv_evidencias e JOIN fin_inv_fontes f
       ON f.tenant_id = e.tenant_id AND f.id = e.fonte_id
    WHERE e.tenant_id = :tenant
    ORDER BY e.capturado_em DESC, e.id DESC LIMIT 200`, {});

const listarInstrumentosInvestimentos = () => q(
  `SELECT * FROM fin_inv_instrumentos
    WHERE tenant_id = :tenant ORDER BY nome, id`, {});

const listarPosicoesInvestimentos = ({ incluirInativas = false } = {}) => q(
  `SELECT p.*, i.identificadores, i.moeda, i.pais, i.bolsa, i.emissor
     FROM fin_inv_posicoes_ceo p
     LEFT JOIN fin_inv_instrumentos i ON i.tenant_id = p.tenant_id AND i.id = p.instrumento_id
    WHERE p.tenant_id = :tenant ${incluirInativas ? '' : 'AND p.ativo = 1'}
    ORDER BY CASE p.mandato_chave WHEN 'caixa' THEN 1 WHEN 'longo_prazo' THEN 2 ELSE 3 END,
             p.nome, p.id`, {});

const posicaoInvestimentos = (id) => um(
  'SELECT * FROM fin_inv_posicoes_ceo WHERE tenant_id = :tenant AND id = :id', { id });

const salvarPosicaoInvestimentos = (d) => {
  const agora = nowISO();
  const por = tenancy.userAtual();
  const existente = d.id ? posicaoInvestimentos(d.id) : null;
  if (d.id && !existente) throw new Error('Posição de acompanhamento não encontrada.');
  if (existente) {
    exec(`UPDATE fin_inv_posicoes_ceo SET instrumento_id = :instrumento, classe = :classe,
            nome = :nome, ticker = :ticker, mandato_chave = :mandato, tese = :tese,
            observacoes = :observacoes, atualizado_em = :agora, atualizado_por = :por
          WHERE tenant_id = :tenant AND id = :id`, {
      id: existente.id, instrumento: d.instrumentoId || null, classe: d.classe,
      nome: d.nome, ticker: d.ticker || '', mandato: d.mandatoChave,
      tese: d.tese || '', observacoes: d.observacoes || '', agora, por,
    });
    return posicaoInvestimentos(existente.id);
  }
  const id = novoId();
  exec(`INSERT INTO fin_inv_posicoes_ceo
          (id, tenant_id, instrumento_id, classe, nome, ticker, mandato_chave, tese,
           observacoes, ativo, criado_em, criado_por, atualizado_em, atualizado_por)
        VALUES (:id, :tenant, :instrumento, :classe, :nome, :ticker, :mandato, :tese,
                :observacoes, 1, :agora, :por, :agora, :por)`, {
    id, instrumento: d.instrumentoId || null, classe: d.classe, nome: d.nome,
    ticker: d.ticker || '', mandato: d.mandatoChave, tese: d.tese || '',
    observacoes: d.observacoes || '', agora, por,
  });
  return posicaoInvestimentos(id);
};

const desativarPosicaoInvestimentos = (id) => {
  exec(`UPDATE fin_inv_posicoes_ceo SET ativo = 0, atualizado_em = :agora, atualizado_por = :por
         WHERE tenant_id = :tenant AND id = :id`,
  { id, agora: nowISO(), por: tenancy.userAtual() });
  return posicaoInvestimentos(id);
};

const ativarRelatoriosInvestimentos = ({ destinatarioId, hora = '15:00', declaracaoVersao }) => {
  garantirConfigInvestimentos();
  exec(`UPDATE fin_inv_config SET relatorios_diarios_ativos = 1,
          relatorio_diario_hora = :hora, timezone = 'America/Sao_Paulo',
          relatorio_diario_destinatario_id = :destinatario,
          relatorios_ativados_em = :agora, relatorios_ativados_por = :por,
          declaracao_uso_pessoal_versao = :declaracao,
          declaracao_uso_pessoal_em = :agora, declaracao_uso_pessoal_por = :por,
          atualizado_em = :agora WHERE tenant_id = :tenant`, {
    hora, destinatario: destinatarioId, declaracao: declaracaoVersao,
    agora: nowISO(), por: tenancy.userAtual(),
  });
  return configInvestimentos();
};

const marcarRelatorioDiarioExecutado = (dia) => exec(
  `UPDATE fin_inv_config SET relatorio_diario_ultimo_dia = :dia, atualizado_em = :agora
    WHERE tenant_id = :tenant`, { dia, agora: nowISO() });

const relatorioDiarioPorChave = (chave) => um(
  'SELECT * FROM fin_inv_relatorios_diarios WHERE tenant_id = :tenant AND chave_idempotencia = :chave',
  { chave });

const inserirRelatorioDiarioInvestimentos = (d) => {
  const existente = relatorioDiarioPorChave(d.chaveIdempotencia);
  if (existente) return existente;
  const id = novoId();
  exec(`INSERT INTO fin_inv_relatorios_diarios
          (id, tenant_id, destinatario_id, dia_local, timezone, versao, dataset_hash,
           metodologia_versao, status, recomendacoes_conclusivas, conteudo, criado_em,
           criado_por, chave_idempotencia)
        VALUES (:id, :tenant, :destinatario, :dia, :timezone, :versao, :hash,
                :metodologia, :status, :conclusivas, :conteudo, :agora, :por, :chave)`, {
    id, destinatario: d.destinatarioId, dia: d.diaLocal, timezone: d.timezone,
    versao: d.versao || 1, hash: d.datasetHash, metodologia: d.metodologiaVersao,
    status: d.status, conclusivas: d.recomendacoesConclusivas || 0,
    conteudo: j.str(d.conteudo), agora: nowISO(), por: tenancy.userAtual(),
    chave: d.chaveIdempotencia,
  });
  return relatorioDiarioPorChave(d.chaveIdempotencia);
};

const listarRelatoriosDiariosInvestimentos = (limite = 60) => q(
  `SELECT * FROM fin_inv_relatorios_diarios WHERE tenant_id = :tenant
    ORDER BY dia_local DESC, versao DESC LIMIT :limite`,
  { limite: Math.max(1, Math.min(365, Number(limite) || 60)) });

const proximaVersaoRelatorioDiario = (dia) => {
  const r = um(`SELECT COALESCE(MAX(versao), 0) AS ultima FROM fin_inv_relatorios_diarios
    WHERE tenant_id = :tenant AND dia_local = :dia`, { dia });
  return Number((r && r.ultima) || 0) + 1;
};

const relatorioDiarioInvestimentos = (id) => um(
  'SELECT * FROM fin_inv_relatorios_diarios WHERE tenant_id = :tenant AND id = :id', { id });

const registrarCargaMercado = (d) => {
  const existente = um(
    'SELECT * FROM fin_inv_cargas_mercado WHERE tenant_id = :tenant AND chave_idempotencia = :chave',
    { chave: d.chaveIdempotencia });
  if (existente) return existente;
  const id = novoId();
  exec(`INSERT INTO fin_inv_cargas_mercado
          (id, tenant_id, fonte_id, conjunto, jurisdicao, formato, modo, status, url,
           chave_idempotencia, etag, ultima_modificacao, tamanho_bytes, checkpoint,
           limites, resumo, iniciada_em, concluida_em, erro, criado_por)
        VALUES (:id, :tenant, :fonte, :conjunto, :jurisdicao, :formato, :modo, :status,
                :url, :chave, :etag, :modificacao, :tamanho, :checkpoint, :limites,
                :resumo, :inicio, :fim, :erro, :por)`, {
    id, fonte: d.fonteId, conjunto: d.conjunto, jurisdicao: d.jurisdicao,
    formato: d.formato, modo: d.modo, status: d.status, url: d.url,
    chave: d.chaveIdempotencia, etag: d.etag || '', modificacao: d.ultimaModificacao || '',
    tamanho: d.tamanhoBytes || 0, checkpoint: j.str(d.checkpoint || {}),
    limites: j.str(d.limites || {}), resumo: j.str(d.resumo || {}),
    inicio: d.iniciadaEm, fim: d.concluidaEm || '', erro: d.erro || '',
    por: tenancy.userAtual(),
  });
  return um('SELECT * FROM fin_inv_cargas_mercado WHERE tenant_id = :tenant AND id = :id', { id });
};

const listarCargasMercado = () => q(
  `SELECT c.*, f.chave AS fonte_chave, f.nome AS fonte_nome
     FROM fin_inv_cargas_mercado c JOIN fin_inv_fontes f
       ON f.tenant_id = c.tenant_id AND f.id = c.fonte_id
    WHERE c.tenant_id = :tenant ORDER BY c.iniciada_em DESC, c.id DESC LIMIT 500`, {});

const cargaMercado = (id) => um(
  'SELECT * FROM fin_inv_cargas_mercado WHERE tenant_id = :tenant AND id = :id', { id });

const TRANSICOES_CARGA_MERCADO = Object.freeze({
  aguardando_capacidade: new Set(['baixando', 'bloqueada']),
  pronta: new Set(['baixando', 'bloqueada']),
  baixando: new Set(['baixando', 'validando', 'falhou', 'bloqueada']),
  validando: new Set(['concluida', 'falhou', 'bloqueada']),
  falhou: new Set(['baixando', 'bloqueada']),
});

const atualizarCargaMercado = (id, d) => {
  const atual = cargaMercado(id);
  if (!atual) throw new Error('Carga de mercado não encontrada.');
  const status = String(d.status || atual.status);
  if (status !== atual.status && !(TRANSICOES_CARGA_MERCADO[atual.status] || new Set()).has(status)) {
    throw new Error(`Transição de carga inválida: ${atual.status} -> ${status}.`);
  }
  exec(`UPDATE fin_inv_cargas_mercado SET status = :status, checkpoint = :checkpoint,
          sha256 = :sha, objeto_ref = :objeto, resumo = :resumo,
          concluida_em = :fim, erro = :erro
        WHERE tenant_id = :tenant AND id = :id`, {
    id, status,
    checkpoint: d.checkpoint === undefined ? atual.checkpoint : j.str(d.checkpoint),
    sha: d.sha256 === undefined ? atual.sha256 : String(d.sha256 || ''),
    objeto: d.objetoRef === undefined ? atual.objeto_ref : String(d.objetoRef || ''),
    resumo: d.resumo === undefined ? atual.resumo : j.str(d.resumo),
    fim: d.concluidaEm === undefined ? atual.concluida_em : String(d.concluidaEm || ''),
    erro: d.erro === undefined ? atual.erro : String(d.erro || '').slice(0, 1000),
  });
  return cargaMercado(id);
};

const instrumentoPorIdentificador = (sistema, valor) => um(
  `SELECT i.* FROM fin_inv_identificadores x JOIN fin_inv_instrumentos i
     ON i.tenant_id = x.tenant_id AND i.id = x.instrumento_id
    WHERE x.tenant_id = :tenant AND x.sistema = :sistema AND x.valor = :valor`,
  { sistema, valor });

const registrarInstrumentoMercado = (d) => {
  const ids = (d.identificadores || [])
    .map(x => ({ sistema: String(x.sistema || '').trim(), valor: String(x.valor || '').trim(), principal: !!x.principal }))
    .filter(x => x.sistema && x.valor);
  if (!ids.length) throw new Error('Instrumento de mercado exige identificador oficial.');
  const encontrados = ids.map(x => instrumentoPorIdentificador(x.sistema, x.valor)).filter(Boolean);
  const unicos = new Set(encontrados.map(x => x.id));
  if (unicos.size > 1) throw new Error('Identificadores oficiais apontam para instrumentos diferentes.');
  let instrumento = encontrados[0];
  const agora = nowISO();
  if (!instrumento) {
    const id = novoId();
    exec(`INSERT INTO fin_inv_instrumentos
            (id, tenant_id, classe, subclasse, nome, ticker, identificadores, moeda,
             pais, bolsa, emissor, status, metadados, criado_em, atualizado_em)
          VALUES (:id, :tenant, :classe, :subclasse, :nome, :ticker, :identificadores,
                  :moeda, :pais, :bolsa, :emissor, 'observacao', :metadados, :agora, :agora)`, {
      id, classe: d.classe, subclasse: d.subclasse || '', nome: d.nome,
      ticker: d.ticker || '', identificadores: j.str(Object.fromEntries(ids.map(x => [x.sistema, x.valor]))),
      moeda: d.moeda || '', pais: d.pais || '', bolsa: d.bolsa || '', emissor: d.emissor || d.nome,
      metadados: j.str(d.metadados || {}), agora,
    });
    instrumento = um('SELECT * FROM fin_inv_instrumentos WHERE tenant_id = :tenant AND id = :id', { id });
  }
  for (const x of ids) {
    const dono = instrumentoPorIdentificador(x.sistema, x.valor);
    if (dono && dono.id !== instrumento.id) throw new Error('Colisão de identificador oficial.');
    exec(`INSERT OR IGNORE INTO fin_inv_identificadores
            (id, tenant_id, instrumento_id, sistema, valor, principal, criado_em)
          VALUES (:id, :tenant, :instrumento, :sistema, :valor, :principal, :agora)`, {
      id: novoId(), instrumento: instrumento.id, sistema: x.sistema, valor: x.valor,
      principal: x.principal ? 1 : 0, agora,
    });
  }
  return instrumento;
};

// --------------------------------------------------------- despesas móveis
const tiposDespesa = () => q(
  'SELECT id, nome FROM fin_despesa_tipos WHERE tenant_id = :tenant AND entidade_id = :ent ORDER BY nome COLLATE NOCASE',
  { ent: tenancy.entidadeAtual() });
const gravarTipoDespesa = (nome, chave) => {
  const dados = { id: novoId(), ent: tenancy.entidadeAtual(), nome, chave };
  exec(`INSERT INTO fin_despesa_tipos(id, tenant_id, entidade_id, nome, nome_chave)
        VALUES (:id, :tenant, :ent, :nome, :chave)
        ON CONFLICT(tenant_id, entidade_id, nome_chave) DO NOTHING`, dados);
  return um(`SELECT id, nome FROM fin_despesa_tipos
    WHERE tenant_id = :tenant AND entidade_id = :ent AND nome_chave = :chave`, dados);
};

const locaisDespesa = () => q(
  'SELECT id, nome FROM fin_despesa_locais WHERE tenant_id = :tenant AND entidade_id = :ent ORDER BY nome COLLATE NOCASE',
  { ent: tenancy.entidadeAtual() });
const gravarLocalDespesa = (nome, chave) => {
  const dados = { id: novoId(), ent: tenancy.entidadeAtual(), nome, chave };
  exec(`INSERT INTO fin_despesa_locais(id, tenant_id, entidade_id, nome, nome_chave, criado_em, criado_por)
        VALUES (:id, :tenant, :ent, :nome, :chave, :agora, :ator)
        ON CONFLICT(tenant_id, entidade_id, nome_chave) DO NOTHING`,
  { ...dados, agora: nowISO(), ator: tenancy.userAtual() });
  return um(`SELECT id, nome FROM fin_despesa_locais
    WHERE tenant_id = :tenant AND entidade_id = :ent AND nome_chave = :chave`, dados);
};

const pastasDespesa = () => q(
  'SELECT id, tipo_id, nome FROM fin_despesa_pastas WHERE tenant_id = :tenant AND entidade_id = :ent ORDER BY nome COLLATE NOCASE',
  { ent: tenancy.entidadeAtual() });
const gravarPastaDespesa = (tipo, nome, chave) => {
  const dados = { id: novoId(), ent: tenancy.entidadeAtual(), tipo, nome, chave };
  exec(`INSERT INTO fin_despesa_pastas(id, tenant_id, entidade_id, tipo_id, nome, nome_chave)
        VALUES (:id, :tenant, :ent, :tipo, :nome, :chave)
        ON CONFLICT(tenant_id, entidade_id, tipo_id, nome_chave) DO NOTHING`, dados);
  return um(`SELECT id, tipo_id, nome FROM fin_despesa_pastas
    WHERE tenant_id = :tenant AND entidade_id = :ent AND tipo_id = :tipo AND nome_chave = :chave`, dados);
};

const DATA_GASTO = "COALESCE(NULLIF(d.data, ''), date(d.criado_em, '-3 hours'))";
const CAMPOS_DESPESA = `d.id, d.nome, d.tipo_id, t.nome AS tipo, p.nome AS pasta,
  d.pasta_id, d.destino, d.leitura, d.itens_versao, d.desconto_cents, d.acrescimo_cents, d.data, ${DATA_GASTO} AS data_gasto, d.local, d.moeda, d.valor_cents,
  d.arquivo_nome, d.arquivo_mime, d.consulta_fiscal, d.criado_em, d.lote_id, d.confirmado_em, d.valor_base_cents, d.transacao_banco_id,
  (SELECT COUNT(*) FROM fin_despesa_itens i WHERE i.tenant_id = d.tenant_id
    AND i.entidade_id = d.entidade_id AND i.despesa_id = d.id) AS quantidade_itens`;
const FILTRO_DESPESA = `FROM fin_despesas_capturadas d LEFT JOIN fin_despesa_tipos t
  ON t.id = d.tipo_id AND t.tenant_id = d.tenant_id AND t.entidade_id = d.entidade_id
  LEFT JOIN fin_despesa_pastas p
  ON p.id = d.pasta_id AND p.tenant_id = d.tenant_id AND p.entidade_id = d.entidade_id AND p.tipo_id = d.tipo_id
  WHERE d.tenant_id = :tenant AND d.entidade_id = :ent`;
const listarDespesasCapturadas = (estado, pagina) => q(
  `SELECT ${CAMPOS_DESPESA} ${FILTRO_DESPESA} AND d.destino = :destino
    AND d.lote_id IS ${estado === 'confirmadas' ? 'NOT NULL' : 'NULL'}
    ORDER BY d.criado_em DESC, d.id DESC LIMIT 31 OFFSET :offset`,
  { ent: tenancy.entidadeAtual(), offset: pagina * 30, destino: estado === 'propaganda' ? 'propaganda' : '' });
const despesaCapturada = (id) => um(
  `SELECT ${CAMPOS_DESPESA} ${FILTRO_DESPESA} AND d.id = :id`, { ent: tenancy.entidadeAtual(), id });
const despesaPorEnvio = (chave) => um(
  `SELECT ${CAMPOS_DESPESA} ${FILTRO_DESPESA} AND d.chave_envio = :chave`, { ent: tenancy.entidadeAtual(), chave });
const despesaPorChaveFiscal = (chave) => um(
  `SELECT ${CAMPOS_DESPESA} ${FILTRO_DESPESA} AND d.chave_fiscal = :chave AND d.destino <> 'eliminada'`,
  { ent: tenancy.entidadeAtual(), chave });
const arquivoDespesa = (id) => um(
  `SELECT arquivo_nome AS nome, arquivo_mime AS mime, arquivo AS dados FROM fin_despesas_capturadas
     WHERE tenant_id = :tenant AND entidade_id = :ent AND id = :id AND arquivo IS NOT NULL`,
  { ent: tenancy.entidadeAtual(), id });
function gravarDespesaCapturada(d) {
  const id = novoId();
  exec(`INSERT INTO fin_despesas_capturadas(id, tenant_id, entidade_id, tipo_id, pasta_id, nome, chave_envio, data, local,
          moeda, valor_cents, arquivo_nome, arquivo_mime, arquivo, criado_em, criado_por, leitura, chave_fiscal, consulta_fiscal)
        VALUES (:id, :tenant, :ent, :tipo, :pasta, :nome, :chave, :data, :local,
          :moeda, :valor, :arquivoNome, :mime, :arquivo, :agora, :ator, :leitura, :chaveFiscal, :consultaFiscal)`,
  { chaveFiscal: '', consultaFiscal: '', ...d, id, ent: tenancy.entidadeAtual(), agora: nowISO(), ator: tenancy.userAtual() });
  return despesaCapturada(id);
}
const confirmarDespesaCapturada = (id, lote, valor, classe) => exec(
  `UPDATE fin_despesas_capturadas SET lote_id = :lote, valor_base_cents = :valor, nome = :nome,
     tipo_id = :tipo, pasta_id = :pasta, data = :data, local = :local, moeda = :moeda,
     valor_cents = :valorOriginal, confirmado_em = :agora, confirmado_por = :ator
     WHERE tenant_id = :tenant AND entidade_id = :ent AND id = :id AND lote_id IS NULL AND destino = ''`,
  { id, lote, valor, ...classe, ent: tenancy.entidadeAtual(), agora: nowISO(), ator: tenancy.userAtual() });
const classificarDespesaCapturada = (id, classe, destino) => exec(
  `UPDATE fin_despesas_capturadas SET nome = :nome, tipo_id = :tipo, pasta_id = :pasta, destino = :destino,
     data = :data, local = :local, moeda = :moeda, valor_cents = :valorOriginal
     WHERE tenant_id = :tenant AND entidade_id = :ent AND id = :id AND lote_id IS NULL AND destino = ''`,
  { id, ...classe, destino, ent: tenancy.entidadeAtual() });
const completarLeituraDespesa = (id, dados) => exec(
  `UPDATE fin_despesas_capturadas SET
     nome = COALESCE(NULLIF(nome, ''), :nome), local = COALESCE(NULLIF(local, ''), :local),
     data = COALESCE(NULLIF(data, ''), :data), moeda = COALESCE(NULLIF(moeda, ''), :moeda),
     valor_cents = COALESCE(valor_cents, :valor), tipo_id = COALESCE(tipo_id, :tipo), leitura = :leitura
     WHERE tenant_id = :tenant AND entidade_id = :ent AND id = :id AND lote_id IS NULL AND destino = ''`,
  { id, ...dados, ent: tenancy.entidadeAtual() });
const eliminarDespesaCapturada = (id) => exec(
  `UPDATE fin_despesas_capturadas SET destino = 'eliminada', arquivo = NULL, arquivo_nome = '', arquivo_mime = ''
     WHERE tenant_id = :tenant AND entidade_id = :ent AND id = :id AND lote_id IS NULL AND destino = ''`,
  { id, ent: tenancy.entidadeAtual() });

const itensDaDespesa = (id) => q(
  `SELECT id, nome, valor_cents, quantidade_mil, unidade, grupo, valor_incerto FROM fin_despesa_itens
     WHERE tenant_id = :tenant AND entidade_id = :ent AND despesa_id = :id ORDER BY ordem`,
  { id, ent: tenancy.entidadeAtual() });

function substituirItensDaDespesa(id, versao, itens, ajustes = {}) {
  const escopo = { id, ent: tenancy.entidadeAtual(), versao,
    desconto: ajustes.desconto_cents ?? null, acrescimo: ajustes.acrescimo_cents ?? null };
  const alterada = exec(`UPDATE fin_despesas_capturadas SET itens_versao = itens_versao + 1,
    desconto_cents = COALESCE(:desconto, desconto_cents), acrescimo_cents = COALESCE(:acrescimo, acrescimo_cents)
    WHERE tenant_id = :tenant AND entidade_id = :ent AND id = :id AND destino = '' AND itens_versao = :versao`, escopo);
  if (alterada.changes !== 1) return false;
  apagarItensDaDespesa(id);
  itens.forEach((item, ordem) => exec(
    `INSERT INTO fin_despesa_itens (id, tenant_id, entidade_id, despesa_id, ordem, nome, nome_chave, valor_cents,
      quantidade_mil, unidade, grupo, valor_incerto, criado_em, criado_por)
     VALUES (:item, :tenant, :ent, :id, :ordem, :nome, :chave, :valor_cents, :quantidade, :unidade, :grupo, :incerto, :agora, :ator)`,
    { ...escopo, ...item, quantidade: item.quantidade_mil ?? null, unidade: item.unidade || '',
      grupo: item.grupo || '', incerto: item.valor_incerto ? 1 : 0, ordem, item: novoId(), agora: nowISO(), ator: tenancy.userAtual() }
  ));
  return true;
}

const apagarItensDaDespesa = (id) => exec(
  'DELETE FROM fin_despesa_itens WHERE tenant_id = :tenant AND entidade_id = :ent AND despesa_id = :id',
  { id, ent: tenancy.entidadeAtual() });

function relatorioDespesasCapturadas({ inicio, fim, tipo, local, produto, detalhado, pagina }) {
  const vinculo = `FROM fin_despesas_capturadas d
    LEFT JOIN fin_lotes l ON l.id = d.lote_id AND l.tenant_id = d.tenant_id AND l.entidade_id = d.entidade_id
    LEFT JOIN fin_despesa_tipos t ON t.id = d.tipo_id AND t.tenant_id = d.tenant_id AND t.entidade_id = d.entidade_id
    ${detalhado ? `JOIN fin_despesa_itens i ON i.despesa_id = d.id AND i.tenant_id = d.tenant_id AND i.entidade_id = d.entidade_id` : ''}`;
  const mes = `d.tenant_id = :tenant AND d.entidade_id = :ent AND
    d.destino = '' AND ${DATA_GASTO} BETWEEN :inicio AND :fim`;
  const sql = `${vinculo} WHERE ${mes}
    ${tipo ? 'AND d.tipo_id = :tipo' : ''}
    ${local ? 'AND d.local = :local COLLATE NOCASE' : ''}
    ${detalhado && produto ? 'AND instr(i.nome_chave, :produto) > 0' : ''}`;
  const bind = { inicio, fim, tipo, local, produto, ent: tenancy.entidadeAtual(), offset: pagina * 30 };
  const colunas = `d.id, d.nome, d.data, ${DATA_GASTO} AS data_gasto, d.local, d.moeda, d.valor_cents,
    d.arquivo_nome, d.consulta_fiscal, d.lote_id, t.nome AS tipo,
    CASE WHEN l.status = 'estornado' THEN 'estornada' WHEN l.status = 'contabilizado' THEN 'contabilizada'
      ELSE 'pendente' END AS estado_contabil`;
  const produtos = detalhado ? ', i.nome AS produto, i.valor_cents AS produto_cents, i.quantidade_mil, i.unidade, i.valor_incerto' : '';
  const ordem = detalhado ? ', i.ordem' : '';
  const registros = q(`SELECT ${colunas}${produtos} ${sql}
    ORDER BY data_gasto DESC, d.criado_em DESC, d.id DESC${ordem} LIMIT 31 OFFSET :offset`, bind);
  const campoValor = detalhado ? 'i.valor_cents' : 'd.valor_cents';
  const totais = q(`SELECT d.moeda, SUM(${campoValor}) AS valor_cents, COUNT(*) AS quantidade
    ${sql} AND d.moeda IN ('BRL','USD') AND ${campoValor} IS NOT NULL GROUP BY d.moeda ORDER BY d.moeda`, bind);
  const locais = q(`SELECT DISTINCT d.local AS nome FROM fin_despesas_capturadas d
    WHERE ${mes} AND d.local <> '' ORDER BY d.local COLLATE NOCASE`, bind).map(l => l.nome);
  const conferencia = detalhado && !produto ? conferirValoresDosCupons(mes, bind) : null;
  const medidas = detalhado ? q(`SELECT i.unidade, SUM(i.quantidade_mil) AS quantidade_mil
    ${sql} AND i.quantidade_mil > 0 AND i.unidade <> '' GROUP BY i.unidade ORDER BY i.unidade`, bind) : [];
  return { registros: registros.slice(0, 30), temMais: registros.length > 30, totais, locais, conferencia, medidas };
}

function conferirValoresDosCupons(mes, bind) {
  const cupons = `SELECT d.id, d.nome, d.local, d.moeda, d.valor_cents, d.arquivo_nome, d.consulta_fiscal,
    d.desconto_cents, d.acrescimo_cents, ${DATA_GASTO} AS data_gasto,
    COALESCE((SELECT SUM(i.valor_cents) FROM fin_despesa_itens i
      WHERE i.tenant_id = d.tenant_id AND i.entidade_id = d.entidade_id AND i.despesa_id = d.id), 0) AS itens_cents
    FROM fin_despesas_capturadas d WHERE ${mes} AND d.moeda IN ('BRL','USD') AND d.valor_cents IS NOT NULL
    ${bind.tipo ? 'AND d.tipo_id = :tipo' : ''} ${bind.local ? 'AND d.local = :local COLLATE NOCASE' : ''}`;
  const totais = q(`SELECT moeda, SUM(valor_cents) AS cupons_cents, SUM(itens_cents) AS itens_cents,
    SUM(desconto_cents) AS desconto_cents, SUM(acrescimo_cents) AS acrescimo_cents
    FROM (${cupons}) GROUP BY moeda ORDER BY moeda`, bind);
  const diferencas = q(`SELECT *, itens_cents + acrescimo_cents - desconto_cents AS ajustado_cents FROM (${cupons})
    WHERE valor_cents <> ajustado_cents OR acrescimo_cents <> 0 OR desconto_cents <> 0
    ORDER BY ABS(valor_cents - ajustado_cents) DESC, data_gasto DESC, id LIMIT 21`, bind);
  return { totais, diferencas: diferencas.slice(0, 20), temMais: diferencas.length > 20 };
}

const saidasParaCupom = ({ valor, data }) => q(
  `SELECT t.id, t.conta_bancaria_id, t.data, t.valor_cents, t.descricao, t.contraparte_nome, t.lote_id
   FROM fin_transacoes_banco t LEFT JOIN fin_despesas_capturadas d
     ON d.transacao_banco_id = t.id AND d.tenant_id = t.tenant_id AND d.entidade_id = t.entidade_id
   WHERE t.tenant_id = :tenant AND t.entidade_id = :ent AND t.valor_cents = :valor
     AND t.data BETWEEN date(:data, '-10 days') AND date(:data, '+10 days')
     AND ((t.status IN ('nova', 'sugerida') AND t.lote_id = '') OR (t.status = 'conciliada' AND t.lote_id <> ''))
     AND d.id IS NULL
   ORDER BY ABS(julianday(t.data) - julianday(:data)), t.data DESC, t.id`,
  { ent: tenancy.entidadeAtual(), valor: -valor, data });

const despesaDoExtrato = (transacaoId) => um(
  `SELECT id FROM fin_despesas_capturadas WHERE tenant_id = :tenant AND entidade_id = :ent AND transacao_banco_id = :id`,
  { ent: tenancy.entidadeAtual(), id: transacaoId });

const vincularCupomAoExtrato = (id, transacaoId, lote) => exec(
  `UPDATE fin_despesas_capturadas SET transacao_banco_id = :transacaoId
     WHERE tenant_id = :tenant AND entidade_id = :ent AND id = :id
       AND destino = '' AND lote_id = :lote AND transacao_banco_id IS NULL`,
  { ent: tenancy.entidadeAtual(), id, transacaoId, lote });

const marcarSaidaConciliada = (id, lote) => exec(
  `UPDATE fin_transacoes_banco SET status = 'conciliada', lote_id = :lote, atualizado_em = :agora
   WHERE tenant_id = :tenant AND entidade_id = :ent AND id = :id AND lote_id = ''
     AND status IN ('nova', 'sugerida')`,
  { ent: tenancy.entidadeAtual(), id, lote, agora: nowISO() });

const amostrasCesta = ({ desde, ate }) => q(
  `WITH grupos_produto AS (
    SELECT i.nome_chave, MIN(i.grupo) AS grupo FROM fin_despesa_itens i
    JOIN fin_despesas_capturadas d ON d.id = i.despesa_id AND d.tenant_id = i.tenant_id AND d.entidade_id = i.entidade_id
    WHERE i.tenant_id = :tenant AND i.entidade_id = :ent AND d.destino = '' AND i.grupo <> ''
    GROUP BY i.nome_chave HAVING COUNT(DISTINCT i.grupo COLLATE NOCASE) = 1
  )
  SELECT SUBSTR(d.data, 1, 7) AS mes, COALESCE(NULLIF(i.grupo, ''), g.grupo, t.nome, 'Sem grupo') AS grupo,
          MIN(i.nome) AS nome, i.nome_chave, i.unidade, d.moeda,
          SUM(i.valor_cents) AS valor_cents, SUM(i.quantidade_mil) AS quantidade_mil
   FROM fin_despesa_itens i
   JOIN fin_despesas_capturadas d ON d.id = i.despesa_id AND d.tenant_id = i.tenant_id AND d.entidade_id = i.entidade_id
   LEFT JOIN fin_despesa_tipos t ON t.id = d.tipo_id AND t.tenant_id = d.tenant_id AND t.entidade_id = d.entidade_id
   LEFT JOIN grupos_produto g ON g.nome_chave = i.nome_chave
   WHERE i.tenant_id = :tenant AND i.entidade_id = :ent AND i.quantidade_mil > 0 AND i.unidade <> ''
     AND d.destino = '' AND d.moeda IN ('BRL','USD') AND d.data BETWEEN :desde AND :ate
   GROUP BY mes, COALESCE(NULLIF(i.grupo, ''), g.grupo, t.nome, 'Sem grupo'), i.nome_chave, i.unidade, d.moeda`,
  { desde, ate, ent: tenancy.entidadeAtual() });

module.exports = {
  amostrasCesta,
  saidasParaCupom, despesaDoExtrato, vincularCupomAoExtrato, marcarSaidaConciliada,
  itensDaDespesa, substituirItensDaDespesa, apagarItensDaDespesa, relatorioDespesasCapturadas,
  locaisDespesa, gravarLocalDespesa, tiposDespesa, gravarTipoDespesa, pastasDespesa, gravarPastaDespesa,
  classificarDespesaCapturada, eliminarDespesaCapturada, listarDespesasCapturadas, despesaCapturada, despesaPorEnvio,
  arquivoDespesa, despesaPorChaveFiscal, gravarDespesaCapturada, confirmarDespesaCapturada, completarLeituraDespesa,
  q, um, exec, qPlataforma, umPlataforma, execPlataforma, verificarSql,
  criarTenant, tenantPorId, tenantPorSlug, listarTenants, atualizarTenant,
  listarPlanos, planoPorSlug, planoPorId, upsertPlano, atualizarPrecoPlano, atualizarPrecoAnualPlano, ciclosVigentes,
  criarUsuario, usuarioPorId, usuarioPorEmail, listarUsuarios, trocarSenhaDoUsuario, trocarEmailDoUsuario,
  criarEntidade, entidadePorId, listarEntidades,
  criarConta, contaPorId, contaPorCodigo, listarContas,
  criarCentroCusto, centroCustoPorId, centroCustoPorCodigo, listarCentrosCusto,
  periodo, criarPeriodo, fecharPeriodo, reabrirPeriodo, listarPeriodos,
  proximoNumeroLote, inserirLote, inserirLinha, contabilizarLote, marcarEstornado,
  lotePorId, lotePorIdempotencia, linhasDoLote, listarLotes,
  saldoDaConta, balancete, razaoDaConta, resultadoPorCentro,
  criarContraparte, contraparte, listarContrapartes,
  criarContaBancaria, contaBancaria, listarContasBancarias,
  criarImportacao, importacao, importacaoPorHash, listarImportacoes,
  inserirTransacao, transacao, transacaoPorFingerprint, listarTransacoes, atualizarTransacao, contarTransacoes,
  criarRegra, regra, listarRegras, registrarAcertoRegra,
  parcelasAbertasParaCasamento,
  saldosIntragrupo, marcarContraparteDoGrupo,
  registrarPassoDeCobranca, passosDeCobranca, passosDaParcela, parcela,
  criarAtivo, ativo, listarAtivos, somarDepreciacao, baixarAtivo,
  criarAprovacao, aprovacao, listarAprovacoes, decidirAprovacao, registrarExecucao, expirarAprovacoesVencidas,
  ultimoAudit, inserirAudit, listarAudit, auditEmOrdem,
  publicarEvento, eventosPendentes, marcarEvento, eventoDePlataforma, ultimoEventoDePlataforma,
  criarConsultaAlvo, consultaAlvo, consultaAlvoPorHash, listarConsultaAlvos,
  atualizarAgendaConsulta, registrarConsultaResultado, consultaResultado, listarConsultaResultados,
  acessoInvestimentosPorUsuario, listarAcessosInvestimentos,
  concederAcessoInvestimentos, revogarAcessoInvestimentos,
  configInvestimentos, garantirConfigInvestimentos,
  listarMandatosInvestimentos, garantirMandatosInvestimentos,
  listarFontesInvestimentos, fonteInvestimentosPorChave, garantirFontesInvestimentos,
  registrarColetaInvestimentos, ultimasColetasInvestimentos,
  registrarEvidenciaInvestimentos, listarEvidenciasInvestimentos,
  listarInstrumentosInvestimentos,
  listarPosicoesInvestimentos, posicaoInvestimentos, salvarPosicaoInvestimentos, desativarPosicaoInvestimentos,
  ativarRelatoriosInvestimentos, marcarRelatorioDiarioExecutado,
  relatorioDiarioPorChave, inserirRelatorioDiarioInvestimentos,
  listarRelatoriosDiariosInvestimentos, proximaVersaoRelatorioDiario, relatorioDiarioInvestimentos,
  registrarCargaMercado, listarCargasMercado, cargaMercado, atualizarCargaMercado,
  instrumentoPorIdentificador, registrarInstrumentoMercado,
  criarAssinatura, assinatura, assinaturaVigente, listarAssinaturas, atualizarAssinatura,
  assinaturaPorRefExterna, assinaturasAtivasDaPlataforma,
  criarInvoice, invoice, listarInvoices, marcarInvoicePaga, invoicePorRefExterna,
};
