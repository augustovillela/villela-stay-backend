-- =====================================================================
-- Villela Academy Marketplace — FASE 1 (fundação).
-- Plataforma de cursos online e produtos digitais (marketplace multi-
-- produtor): alunos, produtores, afiliados e admin, com permissões,
-- sessões revogáveis e auditoria. Banco próprio em DATA_DIR/academy/ —
-- isolado dos demais SaaS (legal-saas/, vdocs/, vpe/, vsm/).
--
-- Convenções (iguais aos outros módulos): CREATE ... IF NOT EXISTS,
-- IDs TEXT url-safe, datas ISO-8601, dinheiro em CENTAVOS, JSON em TEXT.
-- Cursos/produtos/checkout/comissões são as FASES 2+ — ver ROADMAP.md.
-- O modelo completo (orders, payments, commissions, courses, lessons...)
-- está documentado no README §Modelo de dados; aqui só o que a FASE 1 usa.
-- =====================================================================

CREATE TABLE IF NOT EXISTS migrations (
  id INTEGER PRIMARY KEY, nome TEXT NOT NULL UNIQUE, aplicada_em TEXT NOT NULL
);

-- ---- USUÁRIOS (conta única; papéis acumuláveis: aluno|produtor|afiliado|admin) ----
-- Todo usuário nasce aluno. Produtor/afiliado dependem de perfil APROVADO.
-- Admin da Academy é concedido pelo Portal Staff (dono da plataforma).
CREATE TABLE IF NOT EXISTS users (
  id            TEXT PRIMARY KEY,
  nome          TEXT NOT NULL,
  email         TEXT UNIQUE NOT NULL,      -- sempre minúsculo
  senha_hash    TEXT DEFAULT '',
  papeis        TEXT DEFAULT '["aluno"]',  -- JSON: subconjunto de aluno|produtor|afiliado|admin
  telefone      TEXT DEFAULT '',
  status        TEXT DEFAULT 'ativo',      -- ativo|suspenso|bloqueado|excluido (anonimizado LGPD)
  consentimentos TEXT DEFAULT '{}',        -- JSON: {termos_em, privacidade_em, marketing:true|false}
  ultimo_login  TEXT DEFAULT '',
  criado_em     TEXT NOT NULL,
  atualizado_em TEXT DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_users_status ON users(status);

-- ---- PERFIL DE PRODUTOR (onboarding com aprovação da plataforma) ----
CREATE TABLE IF NOT EXISTS producer_profiles (
  user_id       TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  nome_publico  TEXT DEFAULT '',           -- nome/marca exibido no marketplace
  slug          TEXT UNIQUE,               -- /produtores/<slug> (FASE 3)
  tipo_pessoa   TEXT DEFAULT 'pf',         -- pf|pj
  documento     TEXT DEFAULT '',           -- CPF/CNPJ (só admin vê; nunca em página pública)
  bio           TEXT DEFAULT '',
  site          TEXT DEFAULT '',
  status        TEXT DEFAULT 'em_analise', -- em_analise|aprovado|rejeitado|suspenso|bloqueado
  motivo_status TEXT DEFAULT '',
  dados_pagamento TEXT DEFAULT '{}',       -- JSON: conta MP/banco p/ repasse (FASE 5)
  criado_em     TEXT NOT NULL,
  atualizado_em TEXT DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_producer_status ON producer_profiles(status);

-- ---- PERFIL DE AFILIADO (aprovação da plataforma) ----
CREATE TABLE IF NOT EXISTS affiliate_profiles (
  user_id       TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  nome_publico  TEXT DEFAULT '',
  canais        TEXT DEFAULT '',           -- onde divulga (Instagram, YouTube, lista...)
  documento     TEXT DEFAULT '',           -- CPF/CNPJ p/ comissão (só admin vê)
  status        TEXT DEFAULT 'em_analise', -- em_analise|aprovado|rejeitado|suspenso|bloqueado
  motivo_status TEXT DEFAULT '',
  dados_pagamento TEXT DEFAULT '{}',
  criado_em     TEXT NOT NULL,
  atualizado_em TEXT DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_affiliate_status ON affiliate_profiles(status);

-- ---- SESSÕES (revogáveis; o JWT carrega o jti e a linha manda) ----
CREATE TABLE IF NOT EXISTS sessions (
  id         TEXT PRIMARY KEY,             -- jti do JWT
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  criada_em  TEXT NOT NULL,
  expira_em  TEXT NOT NULL,
  ip         TEXT DEFAULT '',
  user_agent TEXT DEFAULT '',
  revogada   INTEGER DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);

-- ---- AUDITORIA (toda ação sensível; base de compliance/LGPD) ----
CREATE TABLE IF NOT EXISTS audit_logs (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  quando      TEXT NOT NULL,
  quem        TEXT DEFAULT '',             -- user_id | 'staff:<nome>' | 'sistema'
  papel       TEXT DEFAULT '',
  acao        TEXT NOT NULL,               -- ex.: auth.login, perfil.produtor.aprovar
  entidade    TEXT DEFAULT '',
  entidade_id TEXT DEFAULT '',
  detalhe     TEXT DEFAULT '',
  ip          TEXT DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_audit_quando ON audit_logs(quando);
CREATE INDEX IF NOT EXISTS idx_audit_quem ON audit_logs(quem);

-- ---- LEADS da landing (interessados em vender na plataforma) ----
CREATE TABLE IF NOT EXISTS leads (
  id        TEXT PRIMARY KEY,
  nome      TEXT DEFAULT '', email TEXT DEFAULT '', telefone TEXT DEFAULT '',
  interesse TEXT DEFAULT '',               -- produtor|afiliado|aluno|outro
  mensagem  TEXT DEFAULT '',
  status    TEXT DEFAULT 'novo',           -- novo|contatado|convertido|descartado
  criado_em TEXT NOT NULL
);

-- ---- NOTIFICAÇÕES internas (sininho do painel) — FASE 8 ----
CREATE TABLE IF NOT EXISTS notifications (
  id        TEXT PRIMARY KEY,
  user_id   TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  titulo    TEXT NOT NULL,
  texto     TEXT DEFAULT '',
  url       TEXT DEFAULT '',
  lida      INTEGER DEFAULT 0,
  criado_em TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_notif_user ON notifications(user_id, lida);

-- ---- LOG de comunicações (e-mail/webhook/interna) — FASE 8 ----
CREATE TABLE IF NOT EXISTS notification_logs (
  id       INTEGER PRIMARY KEY AUTOINCREMENT,
  quando   TEXT NOT NULL,
  canal    TEXT DEFAULT '',   -- email|webhook|interna
  destino  TEXT DEFAULT '',
  template TEXT DEFAULT '',
  status   TEXT DEFAULT '',   -- ok|erro:<msg>
  detalhe  TEXT DEFAULT ''
);

-- ---- CERTIFICADOS (FASE 10): emitidos ao concluir 100%; validação pública ----
CREATE TABLE IF NOT EXISTS certificates (
  id             TEXT PRIMARY KEY,          -- código público de validação
  user_id        TEXT NOT NULL REFERENCES users(id),
  product_id     TEXT NOT NULL REFERENCES products(id),
  aluno_nome     TEXT DEFAULT '',           -- snapshot no momento da emissão
  produto_titulo TEXT DEFAULT '',
  produtor_nome  TEXT DEFAULT '',
  total_aulas    INTEGER DEFAULT 0,
  emitido_em     TEXT NOT NULL,
  UNIQUE(user_id, product_id)
);

-- ---- SUPORTE (FASE 10): tickets de aluno/produtor/afiliado ----
CREATE TABLE IF NOT EXISTS support_tickets (
  id            TEXT PRIMARY KEY,
  user_id       TEXT NOT NULL REFERENCES users(id),
  assunto       TEXT NOT NULL,
  categoria     TEXT DEFAULT 'geral',       -- geral|pagamento|conteudo|conta|denuncia
  status        TEXT DEFAULT 'aberto',      -- aberto|respondido|fechado
  criado_em     TEXT NOT NULL,
  atualizado_em TEXT DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_tickets_user ON support_tickets(user_id);
CREATE INDEX IF NOT EXISTS idx_tickets_status ON support_tickets(status);

CREATE TABLE IF NOT EXISTS support_messages (
  id        TEXT PRIMARY KEY,
  ticket_id TEXT NOT NULL REFERENCES support_tickets(id) ON DELETE CASCADE,
  lado      TEXT DEFAULT 'usuario',         -- usuario|plataforma
  autor     TEXT DEFAULT '',
  texto     TEXT NOT NULL,
  criado_em TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_supmsg_ticket ON support_messages(ticket_id);

-- ---- USO DE IA (FASE 9): quem, qual agente, tokens e custo estimado ----
CREATE TABLE IF NOT EXISTS ai_usage_logs (
  id            TEXT PRIMARY KEY,
  quando        TEXT NOT NULL,
  user_id       TEXT DEFAULT '',
  agente        TEXT DEFAULT '',   -- estruturar|copy|pedagogico|suporte|relatorio
  modelo        TEXT DEFAULT '',
  input_tokens  INTEGER DEFAULT 0,
  output_tokens INTEGER DEFAULT 0,
  custo_centavos_usd INTEGER DEFAULT 0,
  status        TEXT DEFAULT 'ok', -- ok|erro|recusado
  detalhe       TEXT DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_ai_user ON ai_usage_logs(user_id, quando);

-- ---- CONFIG DA PLATAFORMA (chave-valor; comissões padrão, flags, textos) ----
CREATE TABLE IF NOT EXISTS platform_settings (
  chave         TEXT PRIMARY KEY,
  valor         TEXT DEFAULT '',           -- JSON
  atualizado_em TEXT DEFAULT ''
);

-- =====================================================================
-- FASE 2 — Produtos, cursos, conteúdo, matrículas e progresso.
-- Decisão: conteúdo UNIFICADO — todo produto (curso, e-book, PDF, áudio,
-- pacote, mentoria) usa a mesma estrutura módulos→aulas→materiais; um
-- e-book é um produto com 1 aula tipo pdf. Vídeo = URL externa até a F7.
-- =====================================================================

-- ---- PRODUTOS (dono = produtor aprovado; fluxo editorial da plataforma) ----
CREATE TABLE IF NOT EXISTS products (
  id              TEXT PRIMARY KEY,
  producer_id     TEXT NOT NULL REFERENCES users(id),
  tipo            TEXT DEFAULT 'curso',    -- curso|ebook|pdf|audio|pacote|mentoria
  titulo          TEXT NOT NULL,
  subtitulo       TEXT DEFAULT '',
  slug            TEXT UNIQUE,
  categoria       TEXT DEFAULT '',
  descricao_curta TEXT DEFAULT '',
  descricao_longa TEXT DEFAULT '',
  capa_media_id   TEXT DEFAULT '',
  preco_centavos  INTEGER DEFAULT 0,
  preco_promo_centavos INTEGER DEFAULT 0,  -- 0 = sem promoção
  garantia_dias   INTEGER DEFAULT 7,
  status          TEXT DEFAULT 'rascunho', -- rascunho|em_revisao|aprovado|rejeitado|publicado|pausado|suspenso|removido|excluido (quarentena)
  motivo_status   TEXT DEFAULT '',
  tags            TEXT DEFAULT '[]',       -- JSON
  config          TEXT DEFAULT '{}',       -- JSON: {liberacao:'imediata'} (progressiva/por_data = F6+)
  criado_em       TEXT NOT NULL,
  atualizado_em   TEXT DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_products_producer ON products(producer_id);
CREATE INDEX IF NOT EXISTS idx_products_status ON products(status);

-- ---- MÓDULOS e AULAS ----
CREATE TABLE IF NOT EXISTS course_modules (
  id         TEXT PRIMARY KEY,
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  titulo     TEXT NOT NULL,
  ordem      INTEGER DEFAULT 0,
  criado_em  TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_modules_product ON course_modules(product_id);

CREATE TABLE IF NOT EXISTS lessons (
  id          TEXT PRIMARY KEY,
  module_id   TEXT NOT NULL REFERENCES course_modules(id) ON DELETE CASCADE,
  product_id  TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  titulo      TEXT NOT NULL,
  tipo        TEXT DEFAULT 'texto',        -- video|texto|pdf|audio|arquivo|link
  conteudo    TEXT DEFAULT '',             -- texto/markdown da aula
  media_id    TEXT DEFAULT '',             -- arquivo principal (pdf/audio/arquivo)
  url_externa TEXT DEFAULT '',             -- vídeo embed (YouTube/Vimeo) ou link
  duracao_seg INTEGER DEFAULT 0,
  gratuita    INTEGER DEFAULT 0,           -- 1 = aula de degustação (aberta a logados)
  ordem       INTEGER DEFAULT 0,
  criado_em   TEXT NOT NULL,
  atualizado_em TEXT DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_lessons_module ON lessons(module_id);
CREATE INDEX IF NOT EXISTS idx_lessons_product ON lessons(product_id);

CREATE TABLE IF NOT EXISTS lesson_materials (
  id        TEXT PRIMARY KEY,
  lesson_id TEXT NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
  nome      TEXT NOT NULL,
  media_id  TEXT NOT NULL,
  criado_em TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_materials_lesson ON lesson_materials(lesson_id);

-- Material do CURSO (não de uma aula): caderno completo, apostila, planilha,
-- pacote de arquivos. Existe porque material que vale para o curso inteiro,
-- pendurado numa aula, some para quem está em qualquer outra — e porque
-- material grande (um caderno de 58 MB) não cabe no anexo de 10 MB da aula:
-- aqui o arquivo entra pelo upload direto ao S3/R2, que aceita até 2 GB.
CREATE TABLE IF NOT EXISTS product_materials (
  id         TEXT PRIMARY KEY,
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  nome       TEXT NOT NULL,
  descricao  TEXT NOT NULL DEFAULT '',
  media_id   TEXT NOT NULL,
  ordem      INTEGER NOT NULL DEFAULT 0,
  criado_em  TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_prodmat_product ON product_materials(product_id);

-- ---- ARQUIVOS (storage privado em DATA_DIR/academy/arquivos/; NUNCA público) ----
CREATE TABLE IF NOT EXISTS media_files (
  id            TEXT PRIMARY KEY,
  owner_user_id TEXT NOT NULL REFERENCES users(id),
  nome          TEXT NOT NULL,             -- nome original
  mime          TEXT DEFAULT '',
  tamanho       INTEGER DEFAULT 0,
  sha256        TEXT DEFAULT '',
  file_path     TEXT NOT NULL,             -- relativo a ARQUIVOS_DIR
  criado_em     TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_media_owner ON media_files(owner_user_id);

-- ---- MATRÍCULAS (F2 = cortesia; F4 = compra) ----
CREATE TABLE IF NOT EXISTS enrollments (
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users(id),
  product_id TEXT NOT NULL REFERENCES products(id),
  origem     TEXT DEFAULT 'cortesia',      -- cortesia|compra (F4)|assinatura (F6)
  status     TEXT DEFAULT 'ativa',         -- ativa|suspensa|revogada
  criado_em  TEXT NOT NULL,
  criado_por TEXT DEFAULT '',
  UNIQUE(user_id, product_id)
);
CREATE INDEX IF NOT EXISTS idx_enroll_user ON enrollments(user_id);
CREATE INDEX IF NOT EXISTS idx_enroll_product ON enrollments(product_id);

-- ---- PROGRESSO do aluno ----
CREATE TABLE IF NOT EXISTS student_progress (
  user_id       TEXT NOT NULL REFERENCES users(id),
  lesson_id     TEXT NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
  product_id    TEXT NOT NULL,
  concluida     INTEGER DEFAULT 0,
  posicao_seg   INTEGER DEFAULT 0,         -- retomar áudio/vídeo de onde parou
  atualizado_em TEXT NOT NULL,
  PRIMARY KEY (user_id, lesson_id)
);
CREATE INDEX IF NOT EXISTS idx_progress_user_product ON student_progress(user_id, product_id);

-- ---- LOG de acesso a arquivos (base p/ antipirataria e LGPD) ----
CREATE TABLE IF NOT EXISTS download_logs (
  id       INTEGER PRIMARY KEY AUTOINCREMENT,
  quando   TEXT NOT NULL,
  user_id  TEXT DEFAULT '',
  media_id TEXT DEFAULT '',
  ip       TEXT DEFAULT ''
);

-- =====================================================================
-- FASE 3 — Marketplace público, páginas de venda, avaliações, denúncias.
-- Páginas públicas são server-rendered (SEO/OG); TODO conteúdo de
-- produtor é escapado na renderização (nunca HTML cru).
-- =====================================================================

-- ---- PÁGINA DE VENDA (seções em JSON, editadas pelo produtor) ----
CREATE TABLE IF NOT EXISTS sales_pages (
  product_id    TEXT PRIMARY KEY REFERENCES products(id) ON DELETE CASCADE,
  secoes        TEXT DEFAULT '{}',  -- JSON: {headline, subheadline, video_url, promessa,
                                    --  beneficios[], para_quem[], aprender[], bonus[],
                                    --  depoimentos[{nome,texto}], faq[{p,r}], garantia_texto}
  atualizado_em TEXT DEFAULT ''
);

-- ---- AVALIAÇÕES (só aluno matriculado; 1 por aluno/produto; moderável) ----
CREATE TABLE IF NOT EXISTS reviews (
  id         TEXT PRIMARY KEY,
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  user_id    TEXT NOT NULL REFERENCES users(id),
  nota       INTEGER NOT NULL,     -- 1..5
  texto      TEXT DEFAULT '',
  status     TEXT DEFAULT 'publicada', -- publicada|oculta (moderação)
  criado_em  TEXT NOT NULL,
  UNIQUE(product_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_reviews_product ON reviews(product_id);

-- =====================================================================
-- FASE 4 — Checkout e pagamentos (Mercado Pago).
-- Regra de ouro: acesso NUNCA é liberado pelo retorno do navegador —
-- só por webhook confirmado ou consulta segura à API do MP.
-- Comissões oficiais: plataforma 10%, afiliado 10% (regras-negocio.md).
-- =====================================================================

-- ---- PEDIDOS (checkout direto de 1 produto; carrinho multi-item = futuro) ----
CREATE TABLE IF NOT EXISTS orders (
  id               TEXT PRIMARY KEY,
  user_id          TEXT NOT NULL REFERENCES users(id),
  product_id       TEXT NOT NULL REFERENCES products(id),
  produto_titulo   TEXT DEFAULT '',          -- snapshot no momento da compra
  producer_id      TEXT DEFAULT '',
  valor_centavos   INTEGER DEFAULT 0,        -- efetivamente cobrado (promo se houver)
  plataforma_pct   INTEGER DEFAULT 10,       -- snapshot da comissão vigente
  comissao_plataforma_centavos INTEGER DEFAULT 0,
  liquido_produtor_centavos    INTEGER DEFAULT 0, -- valor − comissão plataforma (afiliado desconta na F5)
  status           TEXT DEFAULT 'pendente',  -- pendente|paga|recusada|cancelada|reembolsada|expirada
  mp_preference_id TEXT DEFAULT '',
  mp_payment_id    TEXT DEFAULT '',
  criado_em        TEXT NOT NULL,
  atualizado_em    TEXT DEFAULT '',
  pago_em          TEXT DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_orders_user ON orders(user_id);
CREATE INDEX IF NOT EXISTS idx_orders_product ON orders(product_id);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
CREATE INDEX IF NOT EXISTS idx_orders_producer ON orders(producer_id);

-- ---- EVENTOS de pagamento por pedido (trilha financeira) ----
CREATE TABLE IF NOT EXISTS payment_events (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  quando        TEXT NOT NULL,
  order_id      TEXT DEFAULT '',
  mp_payment_id TEXT DEFAULT '',
  status        TEXT DEFAULT '',
  payload       TEXT DEFAULT ''             -- JSON cru do MP
);
CREATE INDEX IF NOT EXISTS idx_payev_order ON payment_events(order_id);

-- ---- WEBHOOKS crus (tudo que o MP manda; idempotência e auditoria) ----
CREATE TABLE IF NOT EXISTS webhook_events (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,
  quando    TEXT NOT NULL,
  topico    TEXT DEFAULT '',
  mp_id     TEXT DEFAULT '',
  payload   TEXT DEFAULT '',
  resultado TEXT DEFAULT ''                 -- processado|ignorado|erro:<msg>
);

-- ---- REEMBOLSOS ----
CREATE TABLE IF NOT EXISTS refunds (
  id             TEXT PRIMARY KEY,
  order_id       TEXT NOT NULL REFERENCES orders(id),
  valor_centavos INTEGER DEFAULT 0,
  motivo         TEXT DEFAULT '',
  quem           TEXT DEFAULT '',           -- quem autorizou (admin/staff)
  mp_refund_id   TEXT DEFAULT '',
  criado_em      TEXT NOT NULL
);

-- =====================================================================
-- FASE 5 — Afiliados e comissões.
-- Link rastreável por (afiliado, produto): /academy/cursos/<slug>?ref=<codigo>.
-- Cookie de atribuição `academy_ref` (prazo em platform_settings.comissoes.
-- cookie_dias). Atribuição estrita: só vale para o produto do link.
-- Comissão: pendente → disponível (após a garantia) → paga; cancelada em
-- reembolso/chargeback. Split real do MP fica p/ quando houver volume —
-- por ora o repasse é manual com base no extrato.
-- =====================================================================

CREATE TABLE IF NOT EXISTS affiliate_links (
  id                TEXT PRIMARY KEY,          -- o próprio código do link (?ref=)
  affiliate_user_id TEXT NOT NULL REFERENCES users(id),
  product_id        TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  criado_em         TEXT NOT NULL,
  UNIQUE(affiliate_user_id, product_id)
);
CREATE INDEX IF NOT EXISTS idx_afflinks_user ON affiliate_links(affiliate_user_id);

CREATE TABLE IF NOT EXISTS affiliate_clicks (
  id      INTEGER PRIMARY KEY AUTOINCREMENT,
  link_id TEXT NOT NULL,
  quando  TEXT NOT NULL,
  ip      TEXT DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_affclicks_link ON affiliate_clicks(link_id);

CREATE TABLE IF NOT EXISTS commissions (
  id                TEXT PRIMARY KEY,
  order_id          TEXT UNIQUE NOT NULL REFERENCES orders(id),
  affiliate_user_id TEXT NOT NULL REFERENCES users(id),
  product_id        TEXT NOT NULL,
  produto_titulo    TEXT DEFAULT '',
  valor_centavos    INTEGER DEFAULT 0,
  pct               INTEGER DEFAULT 0,
  status            TEXT DEFAULT 'pendente',   -- pendente|disponivel|paga|cancelada
  criado_em         TEXT NOT NULL,
  disponivel_em     TEXT DEFAULT '',           -- vira 'disponivel' depois desta data (fim da garantia)
  atualizado_em     TEXT DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_comm_aff ON commissions(affiliate_user_id);
CREATE INDEX IF NOT EXISTS idx_comm_status ON commissions(status);

-- =====================================================================
-- FASE 6 — Assinaturas e clubes.
-- Clube = produto tipo 'clube' do produtor: mensalidade (preapproval do
-- Mercado Pago) que dá acesso ao conteúdo do próprio clube + aos produtos
-- incluídos (club_items, sempre do MESMO produtor). Acesso condicionado a
-- assinatura ATIVA (temAcesso). Cada cobrança recorrente vira um pedido
-- (orders.tipo='assinatura') — GMV/receita unificados, plataforma 10%.
-- Afiliado NÃO comissiona assinatura nesta fase (melhoria futura).
-- =====================================================================

CREATE TABLE IF NOT EXISTS subscriptions (
  id                TEXT PRIMARY KEY,
  user_id           TEXT NOT NULL REFERENCES users(id),
  product_id        TEXT NOT NULL REFERENCES products(id),  -- o clube
  produto_titulo    TEXT DEFAULT '',
  producer_id       TEXT DEFAULT '',
  valor_centavos    INTEGER DEFAULT 0,     -- mensalidade (snapshot)
  plataforma_pct    INTEGER DEFAULT 10,
  status            TEXT DEFAULT 'pendente', -- pendente|ativa|pausada (inadimplente)|cancelada
  mp_preapproval_id TEXT DEFAULT '',
  criado_em         TEXT NOT NULL,
  ativa_em          TEXT DEFAULT '',
  cancelada_em      TEXT DEFAULT '',
  atualizado_em     TEXT DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_subs_user ON subscriptions(user_id);
CREATE INDEX IF NOT EXISTS idx_subs_product ON subscriptions(product_id);
CREATE INDEX IF NOT EXISTS idx_subs_status ON subscriptions(status);

-- produtos incluídos no clube (do mesmo produtor)
CREATE TABLE IF NOT EXISTS club_items (
  club_product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  product_id      TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  criado_em       TEXT NOT NULL,
  PRIMARY KEY (club_product_id, product_id)
);

-- ---- DENÚNCIAS de conteúdo (usuário logado; admin resolve) ----
CREATE TABLE IF NOT EXISTS moderation_reports (
  id         TEXT PRIMARY KEY,
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  user_id    TEXT DEFAULT '',
  motivo     TEXT DEFAULT '',      -- direitos-autorais|enganoso|ilegal|adulto|outro
  texto      TEXT DEFAULT '',
  status     TEXT DEFAULT 'aberta',-- aberta|resolvida|descartada
  resolucao  TEXT DEFAULT '',
  criado_em  TEXT NOT NULL,
  resolvido_em TEXT DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_reports_status ON moderation_reports(status);

-- ---- WEB PUSH do painel (PWA): assinaturas de notificação por usuário ----
-- O Academy não é multi-tenant (usuários direto na plataforma), então a
-- tabela guarda só o user_id — sem a coluna tenant_id do padrão CRM.
CREATE TABLE IF NOT EXISTS push_subs (
  endpoint   TEXT PRIMARY KEY,      -- endpoint único da PushSubscription
  user_id    TEXT NOT NULL,
  dados      TEXT NOT NULL,         -- JSON completo da PushSubscription
  criado_em  TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_push_subs_user ON push_subs(user_id);

-- Categorias do marketplace. As de origem 'sistema' vêm semeadas na migração e
-- não somem; o produtor pode criar as suas quando nenhuma serve. Categoria de
-- produtor só aparece no filtro público quando tem produto PUBLICADO (e produto
-- só é publicado depois de a plataforma aprovar) — é esse o freio contra lixo.
CREATE TABLE IF NOT EXISTS categories (
  slug       TEXT PRIMARY KEY,
  rotulo     TEXT NOT NULL,
  origem     TEXT DEFAULT 'produtor',   -- sistema|produtor
  criado_por TEXT DEFAULT '',
  ordem      INTEGER DEFAULT 999,
  criado_em  TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_categories_origem ON categories(origem);

-- ---- TEMPO NAS AULAS (16/10/2026) ----
-- Soma de segundos com a aula ABERTA e a aba VISÍVEL, por aluno, aula e dia.
-- O cliente só manda o pulso; quanto somar decide o servidor (no máximo 45 s
-- desde o último pulso), então ninguém infla o próprio tempo mandando número.
-- `ultimo_pulso` é o instante do último pulso aceito (base do limite).
CREATE TABLE IF NOT EXISTS study_time (
  user_id      TEXT NOT NULL REFERENCES users(id),
  lesson_id    TEXT NOT NULL,
  product_id   TEXT NOT NULL,
  dia          TEXT NOT NULL,              -- AAAA-MM-DD (UTC)
  segundos     INTEGER DEFAULT 0,
  pulsos       INTEGER DEFAULT 0,
  ultimo_pulso TEXT NOT NULL,
  PRIMARY KEY (user_id, lesson_id, dia)
);
CREATE INDEX IF NOT EXISTS idx_study_time_user ON study_time(user_id, product_id);
CREATE INDEX IF NOT EXISTS idx_study_time_dia ON study_time(dia);
