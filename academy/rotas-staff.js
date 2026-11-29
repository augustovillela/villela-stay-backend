// =====================================================================
// Villela Academy Marketplace — API de ADMINISTRAÇÃO DA PLATAFORMA
// (Portal Staff). Prefixo /staff/api/academy/*. requireAuth + requireAdmin
// (dono da plataforma). É por aqui que se concede o papel 'admin' da
// Academy a um usuário. Tudo auditado.
// =====================================================================
'use strict';
const jwt = require('jsonwebtoken');
const repo = require('./repo');

function registrarRotasStaff(app, { requireAuth, requireAdmin, requirePublishOrAdmin, jwtSecret }) {
  const ipDe = (req) => String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
  const quem = (req) => 'staff:' + ((req.user && (req.user.nome || req.user.email)) || (req.viaChave ? (req.rotuloChave || 'chave-de-publicacao') : 'plataforma'));
  const A = [requireAuth, requireAdmin];
  // PA: admin do portal OU PUBLISH_KEY (automação local). Sem a injeção, cai em A —
  // nunca afrouxa sozinho. Usado só nas rotas de importação/leitura de produtores.
  const PA = requirePublishOrAdmin ? [requirePublishOrAdmin] : A;
  const h = (fn) => (req, res) => { // captura erro síncrono E assíncrono → 400
    try { Promise.resolve(fn(req, res)).catch(e => res.status(400).json({ erro: e.message })); }
    catch (e) { res.status(400).json({ erro: e.message }); }
  };
  const aud = (req, acao, ent, id, det) => repo.Auditoria.registrar({ quem: quem(req), papel: 'staff', acao, entidade: ent, entidade_id: id, detalhe: det, ip: ipDe(req) });
  // Domínio público do produto (mesma base de paginas.js — NÃO o host interno do Render).
  const BASE = (process.env.ACADEMY_BASE_URL || 'https://academia.villelastay.com.br').replace(/\/+$/, '');

  app.use('/staff/api/academy', (req, res, next) => { res.setHeader('Cache-Control', 'no-store'); next(); });

  // visão geral da plataforma
  app.get('/staff/api/academy/dashboard', ...A, h((req, res) => {
    res.json({ resumo: repo.Dashboard.plataforma(), pendentes: repo.Perfis.pendentes(), config: { comissoes: repo.Config.obter('comissoes', {}) } });
  }));

  // 🎓 Visitas no Site dos Cursos — aluno a aluno (visitas identificadas + tempo nas aulas).
  // Só admin: é relatório NOMINAL (nome, e-mail, comportamento) — LGPD, art. 6º, III.
  app.get('/staff/api/academy/visitas-alunos', ...A, h((req, res) => res.json(require('./relatorio-visitas-alunos').montar({ dias: req.query.dias }))));
  app.get('/staff/api/academy/visitas-alunos.csv', ...A, h((req, res) => {
    const R = require('./relatorio-visitas-alunos');
    const rel = R.montar({ dias: req.query.dias });
    aud(req, 'relatorio.visitas-alunos.csv', 'users', '', `${rel.alunos.length} alunos, ${rel.periodo.dias} dias`);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="visitas-alunos-${rel.periodo.ate}.csv"`);
    res.send(R.csv(rel));
  }));
  app.get('/staff/api/academy/visitas-alunos/:uid', ...A, h((req, res) => {
    const d = require('./relatorio-visitas-alunos').detalhe(req.params.uid, { dias: req.query.dias });
    if (!d) return res.status(404).json({ erro: 'Aluno não encontrado.' });
    res.json(d);
  }));

  // usuários
  app.get('/staff/api/academy/usuarios', ...A, h((req, res) => res.json({ usuarios: repo.Usuarios.listar(req.query) })));
  app.post('/staff/api/academy/usuarios/:id/papeis', ...A, h((req, res) => {
    const { conceder, revogar } = req.body || {};
    let u;
    if (conceder) { u = repo.Usuarios.concederPapel(req.params.id, String(conceder)); aud(req, 'papel.conceder', 'users', u.id, String(conceder)); }
    if (revogar) { u = repo.Usuarios.revogarPapel(req.params.id, String(revogar)); aud(req, 'papel.revogar', 'users', u.id, String(revogar)); }
    if (!u) return res.status(400).json({ erro: 'Informe conceder ou revogar.' });
    res.json({ ok: true, usuario: repo.semSegredos(u) });
  }));
  app.post('/staff/api/academy/usuarios/:id/status', ...A, h((req, res) => {
    const u = repo.Usuarios.mudarStatus(req.params.id, String((req.body || {}).status || ''));
    aud(req, 'usuario.status', 'users', u.id, u.status);
    res.json({ ok: true, usuario: repo.semSegredos(u) });
  }));

  // aprovação de perfis (produtor/afiliado)
  app.get('/staff/api/academy/pendentes', ...A, h((req, res) => res.json(repo.Perfis.pendentes())));
  app.post('/staff/api/academy/perfis/:tipo/:userId/decidir', ...A, h((req, res) => {
    const { tipo, userId } = req.params;
    if (!['produtor', 'afiliado'].includes(tipo)) return res.status(400).json({ erro: 'Tipo inválido.' });
    const p = repo.Perfis.decidir(tipo, userId, String((req.body || {}).status || ''), (req.body || {}).motivo);
    aud(req, `perfil.${tipo}.${p.status}`, tipo === 'produtor' ? 'producer_profiles' : 'affiliate_profiles', userId, String((req.body || {}).motivo || ''));
    const com = require('./emails'); // F8: avisa o solicitante
    const alvo = repo.Usuarios.porId(userId);
    if (alvo) {
      com.Emails.perfilDecidido(alvo, tipo, p.status, (req.body || {}).motivo);
      com.Notificacoes.criar(alvo.id, `Cadastro de ${tipo}: ${p.status}`, p.status === 'aprovado' ? 'A nova aba já está no seu painel.' : String((req.body || {}).motivo || ''), '/academy/app');
    }
    res.json({ ok: true, perfil: { status: p.status } });
  }));

  // F8: log de comunicações (e-mail/webhook/interna) + disparo manual da rotina de abandono
  app.get('/staff/api/academy/comunicacoes-log', ...A, h((req, res) => {
    res.json({ eventos: require('./emails').Logs.listar(req.query.n) });
  }));
  app.post('/staff/api/academy/pedidos-abandonados/processar', ...A, h(async (req, res) => {
    const n = await require('./emails').processarPedidosAbandonados(require('./emails').base());
    res.json({ ok: true, lembretes_enviados: n });
  }));

  // Uso de IA por aluno (SÓ LEITURA): perguntas, bloqueios pelo limite diário, tokens e custo — o relatório
  // semanal (stays\academy-ia-uso.ps1) lê com a chave para o Augusto calibrar o limite com números.
  app.get('/staff/api/academy/ia-uso', ...PA, h((req, res) => res.json(require('./ia').Logs.porUsuario(req.query.dias))));
  // Custos de IA da plataforma (SÓ LEITURA): quem pagou cada dólar — aluno, isento, franquia ou falha absorvida —, por
  // agente, modelo e dia, mais cortesias e saldo das carteiras. Lido pelo relatório semanal de despesas de sistemas.
  app.get('/staff/api/academy/ia-custos', ...PA, h((req, res) => { res.setHeader('Cache-Control', 'no-store'); res.json(require('./ia').Logs.custos(req.query.dias)); }));
  // Quem gera o custo (SÓ LEITURA): isentos, créditos de cortesia, cortesia de curso que usa IA e os maiores consumidores.
  app.get('/staff/api/academy/ia-custos/pessoas', ...PA, h((req, res) => { res.setHeader('Cache-Control', 'no-store'); res.json(require('./ia').Logs.pessoas(req.query.dias)); }));

  // config comercial (comissões padrão etc.)
  app.get('/staff/api/academy/config', ...A, h((req, res) => res.json({ comissoes: repo.Config.obter('comissoes', {}) })));
  app.post('/staff/api/academy/config', ...A, h((req, res) => {
    const { chave, valor } = req.body || {};
    if (!chave) return res.status(400).json({ erro: 'Informe chave e valor.' });
    // estudo_pedidos tem validação e porta próprias (estudo/pedidos.js): ligar para todos só com sessão de admin
    if (String(chave) === 'estudo_pedidos') require('./estudo/pedidos').salvarConfigPedidos(valor, { admin: !req.viaChave && !!req.user && req.user.papel === 'admin' });
    else repo.Config.salvar(String(chave), String(chave) === 'ia_cobranca' ? require('./carteira-ia').prepararConfig(valor) : valor);
    aud(req, 'config.salvar', 'platform_settings', String(chave), '');
    res.json({ ok: true });
  }));

  // categorias: o produtor pode criar a sua, então a plataforma precisa poder
  // arrumar. Renomear muda só o rótulo (slug e links sobrevivem); remover é só
  // para categoria de produtor que ninguém está usando.
  const ct2 = require('./repo-conteudo');
  app.get('/staff/api/academy/categorias', ...A, h((req, res) => res.json({ categorias: ct2.Categorias.listarAdmin() })));
  app.patch('/staff/api/academy/categorias/:slug', ...A, h((req, res) => {
    const c = ct2.Categorias.renomear(req.params.slug, (req.body || {}).rotulo);
    aud(req, 'categoria.renomear', 'categories', c.slug, c.rotulo);
    res.json({ ok: true, categoria: c });
  }));
  app.delete('/staff/api/academy/categorias/:slug', ...A, h((req, res) => {
    const r = ct2.Categorias.remover(req.params.slug);
    aud(req, 'categoria.remover', 'categories', r.removida, '');
    res.json({ ok: true, ...r });
  }));

  // produtos (moderação da plataforma) e matrícula cortesia
  const ct = require('./repo-conteudo');
  const imp = require('./importacao');
  const lib = require('./liberacao');
  app.get('/staff/api/academy/produtos', ...A, h((req, res) => res.json({ produtos: ct.Produtos.listarAdmin(req.query) })));
  app.post('/staff/api/academy/produtos/:id/decidir', ...A, h((req, res) => {
    const p = ct.Produtos.transicionar(req.params.id, String((req.body || {}).status || ''), { comoPapel: 'admin', motivo: (req.body || {}).motivo });
    aud(req, `produto.${p.status}`, 'products', p.id, String((req.body || {}).motivo || ''));
    res.json({ ok: true, produto: p });
  }));
  // quarentena: só SESSÃO de admin (nem PUBLISH_KEY, nem token temporário)
  const quarentena = require('./quarentena');
  app.get('/staff/api/academy/quarentena', ...A, h((req, res) => res.json({ dias: quarentena.DIAS, produtos: quarentena.listar() })));
  app.post('/staff/api/academy/produtos/:id/excluir', ...A, h((req, res) => {
    const r = quarentena.excluir(req.params.id, { admin: true, confirmacao: (req.body || {}).confirmacao });
    aud(req, 'produto.excluir', 'products', r.id, `${r.titulo} (era ${r.status_anterior})`);
    res.json({ ok: true, ...r });
  }));
  app.post('/staff/api/academy/produtos/:id/restaurar', ...A, h((req, res) => {
    const p = quarentena.restaurar(req.params.id, { admin: true });
    aud(req, 'produto.restaurar', 'products', p.id, `${p.titulo} (voltou a ${p.status})`);
    res.json({ ok: true, produto: p });
  }));

  app.post('/staff/api/academy/produtos/:id/matricular', ...A, h((req, res) => {
    if ((ct.Produtos.obter(req.params.id) || {}).status === 'excluido') throw new Error('Este curso está na quarentena.');
    const id = ct.Matriculas.criar(req.params.id, String((req.body || {}).email || ''), quem(req), 'cortesia');
    aud(req, 'matricula.cortesia', 'enrollments', id, String((req.body || {}).email || ''));
    res.json({ ok: true, id });
  }));

  // ---- ACESSO DE CORTESIA / BETA (acesso vitalício a TUDO, sem pagamento; revogável) ----
  // Marketplace B2C: o acesso é por USUÁRIO — garante matrícula cortesia em todos
  // os produtos publicados (+ itens de clubes publicados) a partir de um e-mail.
  app.get('/staff/api/academy/cortesia', ...A, h((req, res) => {
    res.json({ acessos: ct.Cortesia.listar() });
  }));
  app.post('/staff/api/academy/cortesia', ...A, h((req, res) => {
    const b = req.body || {};
    if (!b.email || !String(b.email).includes('@')) return res.status(400).json({ erro: 'Informe o e-mail do testador.' });
    const r = ct.Cortesia.concederTotal({ nome: b.nome, email: b.email }, quem(req)); // seed_demo ignorado (B2C não tem tenant)
    const token = jwt.sign({ tipo: 'academy-reset', uid: r.usuario.id }, jwtSecret, { expiresIn: '30d' });
    aud(req, 'cortesia.conceder', 'enrollments', r.usuario.id, `${r.usuario.email} — ${r.produtos_liberados} produto(s)`);
    const acesso = {
      email: r.usuario.email,
      definir_senha_url: `${BASE}/academy/redefinir-senha?token=${token}`,
      painel_url: `${BASE}/academy/app`,
      validade_link: '30 dias',
      produtos_liberados: r.produtos_liberados,
    };
    if (r.senha_temporaria) acesso.senha_temporaria = r.senha_temporaria; // conta nova: fallback se não usar o link
    res.json({ ok: true, usuario: { id: r.usuario.id, nome: r.usuario.nome, email: r.usuario.email }, acesso });
  }));
  // regenera o link de acesso (novo token academy-reset 30d) para o usuário de cortesia
  app.post('/staff/api/academy/cortesia/:userId/link', ...A, h((req, res) => {
    const u = repo.Usuarios.porId(req.params.userId);
    if (!u) return res.status(404).json({ erro: 'Usuário não encontrado.' });
    const token = jwt.sign({ tipo: 'academy-reset', uid: u.id }, jwtSecret, { expiresIn: '30d' });
    aud(req, 'cortesia.link', 'enrollments', u.id, u.email);
    res.json({ ok: true, acesso: { email: u.email, definir_senha_url: `${BASE}/academy/redefinir-senha?token=${token}`, painel_url: `${BASE}/academy/app`, validade_link: '30 dias' } });
  }));
  app.post('/staff/api/academy/cortesia/:userId/revogar', ...A, h((req, res) => {
    const r = ct.Cortesia.revogarTotal(req.params.userId);
    aud(req, 'cortesia.revogar', 'enrollments', req.params.userId, `${r.revogadas} matrícula(s)`);
    res.json({ ok: true });
  }));
  app.post('/staff/api/academy/cortesia/:userId/reativar', ...A, h((req, res) => {
    const r = ct.Cortesia.reativarTotal(req.params.userId, quem(req));
    aud(req, 'cortesia.reativar', 'enrollments', req.params.userId, `${r.produtos_liberados} produto(s)`);
    res.json({ ok: true });
  }));

  // denúncias e avaliações (FASE 3)
  app.get('/staff/api/academy/denuncias', ...A, h((req, res) => res.json({ denuncias: ct.Denuncias.abertas() })));
  app.post('/staff/api/academy/denuncias/:id/resolver', ...A, h((req, res) => {
    ct.Denuncias.resolver(req.params.id, req.body || {});
    aud(req, 'denuncia.resolver', 'moderation_reports', req.params.id, String((req.body || {}).status || ''));
    res.json({ ok: true });
  }));
  app.get('/staff/api/academy/avaliacoes', ...A, h((req, res) => res.json({ avaliacoes: ct.Reviews.listarAdmin(req.query.n) })));
  app.post('/staff/api/academy/avaliacoes/:id/moderar', ...A, h((req, res) => {
    ct.Reviews.moderar(req.params.id, String((req.body || {}).status || ''));
    aud(req, 'avaliacao.moderar', 'reviews', req.params.id, String((req.body || {}).status || ''));
    res.json({ ok: true });
  }));

  // ---- IMPORTAÇÃO de curso (produto + módulos + aulas + materiais + página de venda) ----
  // Montar dezenas de aulas campo a campo é o maior atrito de quem lança um curso.
  // Idempotente: rodar de novo atualiza, não duplica. NÃO publica — o produto fica em
  // rascunho e a publicação segue sendo ato humano (preço + revisão da plataforma).
  app.get('/staff/api/academy/produtores', ...PA, h((req, res) => {
    res.json({ produtores: repo.Perfis.listarProdutores() });
  }));
  app.post('/staff/api/academy/importar-curso', ...PA, h(async (req, res) => {
    const b = req.body || {};
    const r = await imp.importarCurso(b, { garantirProdutor: !!b.garantir_produtor, quem: quem(req) });
    aud(req, 'curso.importar', 'products', r.produto.id,
      `${r.produto.titulo} — ${r.resumo.modulos} módulo(s), ${r.resumo.aulas} aula(s)`);
    res.json({ ok: true, ...r });
  }));

  // ---- VÍDEO/MÍDIA das aulas pela chave (o mesmo ciclo do painel: iniciar → PUT → confirmar) ----
  // Para a automação local anexar as aulas gravadas ao curso importado. Identidade por
  // título (módulo + aula), como a importação. Só o produtor dono do produto (via e-mail).
  app.get('/staff/api/academy/importar-curso/estrutura', ...PA, h((req, res) => {
    res.json({ ok: true, ...imp.estruturaDoCurso(req.query || {}) });
  }));
  // tira um material da aula (o arquivo continua no storage; só sai da lista do aluno).
  // O id vem da estrutura acima — só o produtor dono do produto.
  app.post('/staff/api/academy/material/remover', ...PA, h((req, res) => {
    const b = req.body || {};
    const { produto } = imp.produtorDono(b);
    ct.Conteudo.removerMaterial(String(b.material_id || ''), produto.id);
    aud(req, 'material.remover', 'lesson_materials', String(b.material_id || '').slice(0, 40), produto.id);
    res.json({ ok: true, estrutura: ct.Produtos.estrutura(produto.id) });
  }));
  app.post('/staff/api/academy/importar-video', ...PA, h((req, res) => {
    const r = imp.iniciarVideo(req.body || {});
    aud(req, 'midia.upload-grande.iniciar', 'media_files', r.media_id, `${r.aula.titulo} ← ${String((req.body || {}).nome || '').slice(0, 80)}`);
    res.json({ ok: true, ...r });
  }));
  app.post('/staff/api/academy/importar-video/:mediaId/confirmar', ...PA, h(async (req, res) => {
    const r = await imp.confirmarVideo(req.params.mediaId, req.body || {});
    aud(req, 'midia.upload-grande.confirmar', 'media_files', r.media.id, `${r.aula.titulo} (${r.media.tamanho}b)`);
    res.json({ ok: true, ...r });
  }));

  // ---- material do CURSO (prateleira), inclusive arquivo grande ----
  // Mesmo desenho do vídeo: iniciar → PUT direto ao bucket → confirmar. É o que
  // permite publicar um caderno de 58 MB sem comprimir: o limite aqui é o do
  // upload direto (2 GB), não o dos 10 MB do anexo de aula.
  app.post('/staff/api/academy/importar-material-curso', ...PA, h((req, res) => {
    const r = imp.iniciarMaterialCurso(req.body || {});
    aud(req, 'material-curso.upload.iniciar', 'media_files', r.media_id, String((req.body || {}).nome || '').slice(0, 80));
    res.json({ ok: true, ...r });
  }));
  app.post('/staff/api/academy/importar-material-curso/:mediaId/confirmar', ...PA, h(async (req, res) => {
    const r = await imp.confirmarMaterialCurso(req.params.mediaId, req.body || {});
    aud(req, r.material.substituido ? 'material-curso.substituir' : 'material-curso.criar',
      'product_materials', r.material.id, `${r.media.nome} (${r.media.tamanho}b)`);
    res.json({ ok: true, ...r });
  }));
  app.get('/staff/api/academy/materiais-curso', ...PA, h((req, res) => {
    const { produto } = imp.produtorDono(req.query || {});
    res.json({ ok: true, produto: { id: produto.id, titulo: produto.titulo }, materiais: ct.MateriaisCurso.listar(produto.id) });
  }));

  // ---- GOTEJAMENTO (liberação progressiva das aulas) ----
  // Liga/desliga por CURSO e parametriza o ritmo. Nasce desligado e só muda
  // aqui: curso completo (Claude AI na Prática, Claude Jurídica) não pode
  // ganhar trava de tabela. O GET mostra como a trilha abre, aula a aula,
  // para conferir o ritmo ANTES de ligar num curso que já tem aluno.
  app.get('/staff/api/academy/gotejamento', ...PA, h((req, res) => {
    const { produto } = imp.produtorDono(req.query || {});
    const cfg = ct.Liberacao.cfg(produto);
    const pos = [...ct.Liberacao.posicoes(produto.id).values()].filter(x => x.posicao);
    res.json({
      ok: true, produto: { id: produto.id, titulo: produto.titulo, slug: produto.slug },
      gotejamento: cfg, promessa: lib.promessa(cfg),
      dias_ate_o_fim: lib.diasAteOFim(pos.length, cfg),
      trilha: pos.map(x => ({
        posicao: x.posicao, aula_id: x.aula.id, tipo: x.aula.tipo,
        dia_abre: lib.diaDeAbertura(x.posicao, cfg),
        conteudo_pronto: lib.conteudoPronto(x.aula), gratuita: !!x.aula.gratuita,
      })),
    });
  }));
  app.post('/staff/api/academy/gotejamento', ...PA, h((req, res) => {
    const b = req.body || {};
    const { produto } = imp.produtorDono(b);
    const cfg = ct.Produtos.definirLiberacao(produto.id, b);
    aud(req, cfg.ativo ? 'gotejamento.ligar' : 'gotejamento.desligar', 'products', produto.id,
      cfg.ativo ? `${cfg.aulas_por_periodo} aula(s) a cada ${cfg.periodo_dias} dia(s)` : 'liberação imediata');
    res.json({ ok: true, gotejamento: cfg, promessa: lib.promessa(cfg) });
  }));

  // ---- AUDIOBOOK do curso: capítulo N (iniciar → PUT → confirmar), mesma guarda ----
  app.post('/staff/api/academy/importar-audio', ...PA, h((req, res) => {
    const r = imp.iniciarAudio(req.body || {});
    aud(req, 'midia.upload-grande.iniciar', 'media_files', r.media_id, `audiobook ← ${String((req.body || {}).nome || '').slice(0, 80)}`);
    res.json({ ok: true, ...r });
  }));
  app.post('/staff/api/academy/importar-audio/:mediaId/confirmar', ...PA, h(async (req, res) => {
    const r = await imp.confirmarAudio(req.params.mediaId, req.body || {});
    aud(req, 'audiobook.capitulo', 'audiobook_faixas', r.media.id, `cap. ${(req.body || {}).ordem} (${r.media.tamanho}b)`);
    res.json({ ok: true, ...r });
  }));
  app.post('/staff/api/academy/audiobook/capitulo', ...PA, h((req, res) => {
    const r = imp.editarCapitulo(req.body || {});
    aud(req, (req.body || {}).remover ? 'audiobook.remover' : 'audiobook.editar', 'audiobook_faixas', String((req.body || {}).produto_id || ''), `cap. ${(req.body || {}).ordem}`);
    res.json({ ok: true, ...r });
  }));

  // leads / auditoria
  app.get('/staff/api/academy/leads', ...A, h((req, res) => res.json({ leads: repo.Leads.listar(req.query.n) })));
  app.post('/staff/api/academy/leads/:id/status', ...A, h((req, res) => { repo.Leads.status(req.params.id, (req.body || {}).status); res.json({ ok: true }); }));
  app.get('/staff/api/academy/auditoria', ...A, h((req, res) => res.json({ eventos: repo.Auditoria.listar(req.query.n) })));
}

module.exports = { registrarRotasStaff };
