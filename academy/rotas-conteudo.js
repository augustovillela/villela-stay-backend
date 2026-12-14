// =====================================================================
// Villela Academy — rotas de CONTEÚDO (FASE 2).
// Produtor: CRUD de produtos, builder (módulos/aulas/materiais), upload,
// fluxo editorial, alunos/matrícula cortesia. Aluno: biblioteca, curso,
// progresso. Admin: moderação. Mídia: entrega privada com checagem de
// acesso + log. Usa requireUsuario/requirePapel de rotas-cliente.
// =====================================================================
'use strict';
const repo = require('./repo');
const ct = require('./repo-conteudo');
const lib = require('./liberacao'); // rótulo e promessa do gotejamento
const quarentena = require('./quarentena'); // "Excluir curso": nada é apagado

const s = (v, max = 500) => String(v == null ? '' : v).trim().slice(0, max);

function registrarRotasConteudo(app, { requireUsuario, requirePapel }) {
  const ipDe = (req) => String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'ip').split(',')[0].trim();
  const h = (fn) => (req, res) => { // captura erro síncrono E assíncrono → 400
    try { Promise.resolve(fn(req, res)).catch(e => res.status(400).json({ erro: e.message })); }
    catch (e) { res.status(400).json({ erro: e.message }); }
  };
  const aud = (req, acao, ent, id, det) => repo.Auditoria.registrar({
    quem: req.usuario.id, papel: req.papelAtivo || '', acao, entidade: ent, entidade_id: id, detalhe: det, ip: ipDe(req),
  });
  const P = [requireUsuario, requirePapel('produtor')];
  const ADM = [requireUsuario, requirePapel('admin')];

  // Projeta a mesma oferta da vitrine sem gravar o desconto no preço de tabela.
  const produtoDoPainel = p => require('./ofertas').preco({...p});
  // ============================ PRODUTOR ============================
  app.get('/academy/api/produtor/produtos', ...P, h((req, res) => {
    res.json({ produtos: ct.Produtos.doProdutor(req.usuario.id).map(produtoDoPainel), categorias: ct.Categorias.listar(), tipos: ct.TIPOS_PRODUTO });
  }));
  app.post('/academy/api/produtor/produtos', ...P, h((req, res) => {
    const p = ct.Produtos.criar(req.usuario.id, req.body || {});
    aud(req, 'produto.criar', 'products', p.id, p.titulo);
    res.json({ ok: true, produto: p });
  }));
  app.get('/academy/api/produtor/produtos/:id', ...P, h((req, res) => {
    const p = ct.Produtos.obterDoDono(req.params.id, req.usuario.id);
    res.json({ produto: produtoDoPainel(p), estrutura: ct.Produtos.estrutura(p.id), tipos_aula: ct.TIPOS_AULA, categorias: ct.Categorias.listar(), vinculos: quarentena.vinculos(p.id) });
  }));
  app.patch('/academy/api/produtor/produtos/:id', ...P, h((req, res) => {
    const p = ct.Produtos.editar(req.params.id, req.usuario.id, req.body || {});
    aud(req, 'produto.editar', 'products', p.id, '');
    res.json({ ok: true, produto: produtoDoPainel(p) });
  }));
  // categoria nova quando nenhuma das existentes serve. Nome equivalente não
  // duplica: devolve a que já existe. Só entra no filtro público do marketplace
  // quando tiver produto publicado (Categorias.visiveis).
  app.post('/academy/api/produtor/categorias', ...P, h((req, res) => {
    const c = ct.Categorias.criar((req.body || {}).rotulo, req.usuario.id);
    aud(req, 'categoria.criar', 'categories', c.slug, c.rotulo);
    res.json({ ok: true, categoria: c, categorias: ct.Categorias.listar() });
  }));

  // importar a grade inteira de uma vez (módulos → aulas). Mesma função da rota de
  // staff: idempotente por título e só toca no campo que veio — reimportar a grade
  // não apaga as URLs de vídeo que o produtor já colou.
  app.post('/academy/api/produtor/produtos/:id/importar', ...P, h((req, res) => {
    const p = ct.Produtos.obterDoDono(req.params.id, req.usuario.id);
    const resumo = require('./importacao').aplicarEstrutura(p.id, (req.body || {}).modulos || []);
    aud(req, 'produto.importar', 'products', p.id, `${resumo.aulas_criadas} nova(s), ${resumo.aulas_atualizadas} atualizada(s)`);
    res.json({ ok: true, resumo, estrutura: ct.Produtos.estrutura(p.id) });
  }));

  // fluxo editorial do produtor: enviar p/ revisão, publicar, pausar, reenviar
  app.post('/academy/api/produtor/produtos/:id/status', ...P, h((req, res) => {
    const p = ct.Produtos.transicionar(req.params.id, s((req.body || {}).status, 20), { comoPapel: 'produtor', producerId: req.usuario.id });
    aud(req, 'produto.status', 'products', p.id, p.status);
    res.json({ ok: true, produto: p });
  }));

  // ---- excluir / quarentena de 30 dias (só o dono; o admin tem rota própria) ----
  app.post('/academy/api/produtor/produtos/:id/excluir', ...P, h((req, res) => {
    const r = quarentena.excluir(req.params.id, { producerId: req.usuario.id, confirmacao: (req.body || {}).confirmacao });
    aud(req, 'produto.excluir', 'products', r.id, `${r.titulo} (era ${r.status_anterior}; ${r.matriculados} matrícula(s))`);
    res.json({ ok: true, ...r });
  }));
  app.get('/academy/api/produtor/quarentena', ...P, h((req, res) => {
    res.json({ dias: quarentena.DIAS, produtos: quarentena.listar({ producerId: req.usuario.id }) });
  }));
  app.post('/academy/api/produtor/quarentena/:id/restaurar', ...P, h((req, res) => {
    const p = quarentena.restaurar(req.params.id, { producerId: req.usuario.id });
    aud(req, 'produto.restaurar', 'products', p.id, `${p.titulo} (voltou a ${p.status})`);
    res.json({ ok: true, produto: p });
  }));

  // builder: módulos / aulas / materiais (sempre validando o dono do produto)
  const doDono = (req) => ct.Produtos.obterDoDono(req.params.id, req.usuario.id);
  app.post('/academy/api/produtor/produtos/:id/modulos', ...P, h((req, res) => {
    const p = doDono(req);
    const mid = ct.Conteudo.addModulo(p.id, (req.body || {}).titulo);
    aud(req, 'modulo.criar', 'course_modules', mid, '');
    res.json({ ok: true, id: mid });
  }));
  app.patch('/academy/api/produtor/produtos/:id/modulos/:mid', ...P, h((req, res) => {
    ct.Conteudo.editarModulo(req.params.mid, doDono(req).id, req.body || {});
    res.json({ ok: true });
  }));
  app.delete('/academy/api/produtor/produtos/:id/modulos/:mid', ...P, h((req, res) => {
    ct.Conteudo.removerModulo(req.params.mid, doDono(req).id);
    aud(req, 'modulo.remover', 'course_modules', req.params.mid, '');
    res.json({ ok: true });
  }));
  app.post('/academy/api/produtor/produtos/:id/modulos/:mid/aulas', ...P, h((req, res) => {
    const aid = ct.Conteudo.addAula(doDono(req).id, req.params.mid, req.body || {});
    aud(req, 'aula.criar', 'lessons', aid, s((req.body || {}).titulo, 80));
    res.json({ ok: true, id: aid });
  }));
  app.patch('/academy/api/produtor/produtos/:id/aulas/:aid', ...P, h((req, res) => {
    ct.Conteudo.editarAula(req.params.aid, doDono(req).id, req.body || {});
    res.json({ ok: true });
  }));
  app.delete('/academy/api/produtor/produtos/:id/aulas/:aid', ...P, h((req, res) => {
    ct.Conteudo.removerAula(req.params.aid, doDono(req).id);
    aud(req, 'aula.remover', 'lessons', req.params.aid, '');
    res.json({ ok: true });
  }));
  app.post('/academy/api/produtor/produtos/:id/aulas/:aid/materiais', ...P, h((req, res) => {
    const mid = ct.Conteudo.addMaterial(req.params.aid, doDono(req).id, req.body || {});
    res.json({ ok: true, id: mid });
  }));
  app.delete('/academy/api/produtor/produtos/:id/materiais/:matId', ...P, h((req, res) => {
    ct.Conteudo.removerMaterial(req.params.matId, doDono(req).id);
    res.json({ ok: true });
  }));

  // upload privado (JSON base64 — padrão da casa; 10 MB; mimes controlados)
  app.post('/academy/api/produtor/upload', ...P, h(async (req, res) => {
    const r = await ct.Midia.salvar(req.usuario.id, req.body || {});
    aud(req, 'midia.upload', 'media_files', r.id, `${s((req.body || {}).nome, 80)} (${r.tamanho}b)`);
    res.json({ ok: true, ...r });
  }));

  // F7: upload GRANDE (vídeo) direto ao bucket S3/R2 (presigned PUT; exige storage externo)
  app.post('/academy/api/produtor/upload-grande', ...P, h((req, res) => {
    const r = ct.Midia.iniciarUploadGrande(req.usuario.id, req.body || {});
    aud(req, 'midia.upload-grande.iniciar', 'media_files', r.id, s((req.body || {}).nome, 80));
    res.json({ ok: true, ...r });
  }));
  app.post('/academy/api/produtor/upload-grande/:id/confirmar', ...P, h(async (req, res) => {
    const m = await ct.Midia.confirmarUploadGrande(req.params.id, req.usuario.id);
    aud(req, 'midia.upload-grande.confirmar', 'media_files', m.id, `${m.nome} (${m.tamanho}b)`);
    res.json({ ok: true, id: m.id, tamanho: m.tamanho });
  }));

  // ---- material do CURSO (a prateleira que não é de nenhuma aula) ----
  // O arquivo chega por `upload` (até 10 MB) ou por `upload-grande` (até 2 GB,
  // direto ao bucket) — aqui entra só o media_id, então caderno de 58 MB passa
  // pelo mesmo caminho do vídeo e não esbarra no limite da requisição.
  app.get('/academy/api/produtor/produtos/:id/material-curso', ...P, h((req, res) => {
    const p = doDono(req);
    res.json({ materiais: ct.MateriaisCurso.listar(p.id) });
  }));
  app.post('/academy/api/produtor/produtos/:id/material-curso', ...P, h((req, res) => {
    const p = doDono(req);
    const r = ct.MateriaisCurso.adicionar(p.id, req.body || {});
    aud(req, r.substituido ? 'material-curso.substituir' : 'material-curso.criar', 'product_materials', r.id, s((req.body || {}).nome, 80));
    res.json({ ok: true, ...r });
  }));
  app.delete('/academy/api/produtor/produtos/:id/material-curso/:materialId', ...P, h((req, res) => {
    const p = doDono(req);
    ct.MateriaisCurso.remover(req.params.materialId, p.id);
    aud(req, 'material-curso.remover', 'product_materials', req.params.materialId, '');
    res.json({ ok: true });
  }));
  app.post('/academy/api/produtor/produtos/:id/material-curso/ordem', ...P, h((req, res) => {
    const p = doDono(req);
    res.json({ ok: true, n: ct.MateriaisCurso.reordenar(p.id, (req.body || {}).ids) });
  }));

  // alunos do produto + matrícula cortesia
  app.get('/academy/api/produtor/produtos/:id/alunos', ...P, h((req, res) => {
    const p = doDono(req);
    res.json({ alunos: ct.Matriculas.doProduto(p.id) });
  }));
  app.post('/academy/api/produtor/produtos/:id/matricular', ...P, h((req, res) => {
    const p = doDono(req);
    const id = ct.Matriculas.criar(p.id, s((req.body || {}).email, 120), req.usuario.id, 'cortesia');
    aud(req, 'matricula.cortesia', 'enrollments', id, s((req.body || {}).email, 120));
    const com = require('./emails'); // F8: avisa o aluno
    const aluno = repo.Usuarios.porEmail((req.body || {}).email);
    if (aluno) {
      com.Emails.cortesia(aluno, p.titulo, com.base());
      com.Notificacoes.criar(aluno.id, '🎁 Acesso liberado', `Você recebeu acesso de cortesia a "${p.titulo}".`, '/academy/app');
    }
    res.json({ ok: true, id });
  }));
  app.post('/academy/api/produtor/produtos/:id/matriculas/:eid/revogar', ...P, h((req, res) => {
    ct.Matriculas.revogar(req.params.eid, doDono(req).id);
    aud(req, 'matricula.revogar', 'enrollments', req.params.eid, '');
    res.json({ ok: true });
  }));

  // ============================ ALUNO ============================
  // biblioteca real (substitui o dashboard placeholder da FASE 1)
  app.get('/academy/api/aluno/biblioteca', requireUsuario, requirePapel('aluno'), h((req, res) => {
    // Curso que hospeda o ESTUDE: o progresso é o do percurso (aulas estudadas / aulas do percurso), não o da
    // aula-casca ("0 de 1 conteúdos"), e o Continuar aponta a última aula aberta lá (`estude`).
    const est = require('./estudo/aluno');
    const cursos = ct.Matriculas.doAlunoComAcesso(req.usuario.id).map(e => {
      const pe = est.progressoDoCurso(req.usuario.id, e.product_id);
      return pe ? { ...e, progresso: pe.progresso, estude: { slug: pe.slug, continuar: pe.continuar } }
        : { ...e, progresso: ct.Progresso.doProduto(req.usuario.id, e.product_id) };
    });
    const assinaturas = require('./billing').Assinaturas.doUsuario(req.usuario.id);
    // "Continuar de onde parou": a última coisa que o aluno abriu — aula de curso comum ou aula do Estude
    let continuar = ct.Progresso.continuar(req.usuario.id);
    for (const c of cursos) {
      const u = c.estude && c.estude.continuar;
      if (u && (!continuar || u.aberta_em > continuar.atualizado_em)) {
        continuar = { product_id: c.product_id, lesson_id: '', atualizado_em: u.aberta_em, aula_titulo: u.titulo, produto_titulo: c.titulo, capa_media_id: c.capa_media_id || '',
          estude: { slug: u.slug, unidade: u.unidade } };
      }
    }
    res.json({ cursos, assinaturas, continuar, livros:require('./ofertas').arquivos(req.usuario.id) });
  }));
  // estrutura do curso p/ estudo (matrícula ativa OU aulas gratuitas)
  app.get('/academy/api/aluno/cursos/:productId', requireUsuario, requirePapel('aluno'), h((req, res) => {
    const p = ct.Produtos.obter(req.params.productId);
    if (ct.foraDoAr(p, req.usuario.id)) return res.status(404).json({ erro: 'Produto não encontrado.' });
    const matriculado = ct.temAcesso(req.usuario.id, p.id); // matrícula OU assinatura (clube)
    // GOTEJAMENTO: ter o curso não é ter a aula de hoje. O mapa diz, por
    // aula, se ela já abriu para ESTE aluno (conta da matrícula dele) e,
    // quando não abriu, por quê — data ou conteúdo ainda não publicado.
    const gote = ct.Liberacao.mapa(req.usuario, p);
    const estrutura = ct.Produtos.estrutura(p.id).map(m => ({
      ...m,
      aulas: m.aulas.map(a => {
        const g = gote.aulas[a.id] || null;
        const liberada = (matriculado || !!a.gratuita) && (!g || g.liberada);
        const trava = g && !g.liberada
          ? { motivo: g.motivo, abre_em: g.abre_em, abre_em_dias: g.abre_em_dias, rotulo: lib.rotulo(g) }
          : null;
        // aula bloqueada não expõe conteúdo/arquivos, só o título (vitrine).
        // Vale também para a aula travada pelo gotejamento: sem `url_externa`
        // não há vídeo do YouTube/Vimeo para abrir por fora — e vídeo externo
        // não passa por Midia.podeAcessar, então esta é a única porta dele.
        return liberada
          ? { ...a, liberada: true, trava: null }
          : { id: a.id, titulo: a.titulo, tipo: a.tipo, formato: a.formato || '', gratuita: 0, liberada: false, trava, materiais: [] };
      }),
    }));
    // o painel do aluno mostra autor e descrição no topo do curso; o produtor sai
    // do perfil público (nome_publico), não do nome da conta.
    const perfil = repo.Perfis.produtor(p.producer_id);
    res.json({
      produto: {
        id: p.id, titulo: p.titulo, subtitulo: p.subtitulo, tipo: p.tipo, slug: p.slug,
        descricao_curta: p.descricao_curta, categoria: p.categoria,
        capa_media_id: matriculado ? p.capa_media_id : '',
        produtor_nome: (perfil && perfil.nome_publico) || '', produtor_slug: (perfil && perfil.slug) || '',
      },
      matriculado, estrutura,
      // A prateleira do curso. Só para quem tem acesso: listar o nome do arquivo
      // para quem não comprou é anunciar o que ele não pode baixar — e o clique
      // daria 404 na porta do `Midia.podeAcessar`, que é pior que não mostrar.
      materiais_curso: matriculado ? ct.MateriaisCurso.listar(p.id) : [],
      gotejamento: gote.ativo
        ? { ativo: true, promessa: lib.promessa(gote.cfg), base: gote.base,
            aulas_por_periodo: gote.cfg.aulas_por_periodo, periodo_dias: gote.cfg.periodo_dias,
            abertas: Object.values(gote.aulas).filter(x => x.liberada).length, total: gote.total }
        : { ativo: false },
      incluidos: (p.tipo === 'clube' && matriculado) ? ct.Clube.itens(p.id).filter(i => i.status === 'publicado') : [],
      progresso: matriculado ? ct.Progresso.doProduto(req.usuario.id, p.id) : null,
      progresso_aulas: matriculado ? ct.Progresso.porAula(req.usuario.id, p.id) : {},
      audiobook: ct.Audiobook.paraAluno(p.id, req.usuario.id),
    });
  }));
  // AUDIOBOOK: URL assinada de UM capítulo, só para quem pode ouvi-lo. É o único
  // caminho até o arquivo — a rota genérica /api/media não entrega áudio de audiobook.
  app.get('/academy/api/aluno/audiobook/:faixaId/link', requireUsuario, h((req, res) => {
    const r = ct.Audiobook.link(req.params.faixaId, req.usuario);
    if (!r) return res.status(404).json({ erro: 'Capítulo não encontrado ou não liberado para você.' });
    ct.Midia.logAcesso(req.usuario.id, r.media.id, ipDe(req));
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ok: true, url: r.url, expira_epoch: r.expira_epoch });
  }));
  app.post('/academy/api/aluno/aulas/:lessonId/progresso', requireUsuario, requirePapel('aluno'), h((req, res) => {
    const prog = ct.Progresso.marcar(req.usuario.id, req.params.lessonId, req.body || {});
    res.json({ ok: true, progresso: prog });
  }));
  // pulso de tempo de estudo (a cada 30 s com a aula aberta e a aba visível; ver ct.Tempo)
  app.post('/academy/api/aluno/aulas/:lessonId/tempo', requireUsuario, requirePapel('aluno'), h((req, res) => {
    res.json(ct.Tempo.pulso(req.usuario.id, req.params.lessonId));
  }));

  // ============================ FASE 3: página de venda / avaliações / denúncias ============================
  // Próximos cursos: o que combina com o que o aluno já tem. Com ?product_id=<id>
  // a recomendação é ancorada NAQUELE curso ("quem fez este, faz depois..."); sem ele,
  // usa a biblioteca inteira. Nunca recomenda o que ele já tem nem o que ele mesmo produz.
  app.get('/academy/api/aluno/recomendados', requireUsuario, requirePapel('aluno'), h((req, res) => {
    const perfil = ct.Marketplace.perfilDoAluno(req.usuario.id);
    const meus = ct.Produtos.doProdutor(req.usuario.id).map(x => x.id); // não recomenda o próprio produto
    const ancora = req.query.product_id ? ct.Produtos.obter(String(req.query.product_id)) : null;
    const base = ancora
      ? { categorias: [ancora.categoria], tags: ancora.tags || [], produtores: [ancora.producer_id] }
      : { categorias: perfil.categorias, tags: perfil.tags, produtores: perfil.produtores };
    res.json({
      cursos: ct.Marketplace.recomendados({
        ...base, excluir: [...perfil.ids, ...meus, ancora ? ancora.id : ''], n: req.query.n,
      }),
    });
  }));

  app.get('/academy/api/produtor/produtos/:id/pagina', ...P, h((req, res) => {
    const p = doDono(req);
    res.json({ secoes: ct.SalesPages.obter(p.id), url_publica: p.status === 'publicado' ? `/academy/cursos/${p.slug}` : null });
  }));
  app.put('/academy/api/produtor/produtos/:id/pagina', ...P, h((req, res) => {
    const p = doDono(req);
    const secoes = ct.SalesPages.salvar(p.id, req.body || {});
    aud(req, 'pagina-venda.salvar', 'sales_pages', p.id, '');
    res.json({ ok: true, secoes });
  }));

  app.post('/academy/api/aluno/cursos/:productId/avaliar', requireUsuario, requirePapel('aluno'), h((req, res) => {
    ct.Reviews.avaliar(req.params.productId, req.usuario.id, req.body || {});
    aud(req, 'avaliacao.criar', 'reviews', req.params.productId, `nota ${s((req.body || {}).nota, 3)}`);
    res.json({ ok: true });
  }));

  app.post('/academy/api/denunciar', requireUsuario, h((req, res) => {
    const d = req.body || {};
    const id = ct.Denuncias.criar(s(d.product_id, 40), req.usuario.id, d);
    aud(req, 'denuncia.criar', 'moderation_reports', id, s(d.motivo, 40));
    res.json({ ok: true, id });
  }));

  app.get('/academy/api/admin/denuncias', ...ADM, h((req, res) => {
    res.json({ denuncias: ct.Denuncias.abertas() });
  }));
  app.post('/academy/api/admin/denuncias/:id/resolver', ...ADM, h((req, res) => {
    ct.Denuncias.resolver(req.params.id, req.body || {});
    aud(req, 'denuncia.resolver', 'moderation_reports', req.params.id, s((req.body || {}).status, 20));
    res.json({ ok: true });
  }));
  app.get('/academy/api/admin/avaliacoes', ...ADM, h((req, res) => {
    res.json({ avaliacoes: ct.Reviews.listarAdmin(req.query.n) });
  }));
  app.post('/academy/api/admin/avaliacoes/:id/moderar', ...ADM, h((req, res) => {
    ct.Reviews.moderar(req.params.id, s((req.body || {}).status, 20));
    aud(req, 'avaliacao.moderar', 'reviews', req.params.id, s((req.body || {}).status, 20));
    res.json({ ok: true });
  }));

  // ============================ MÍDIA (entrega privada) ============================
  const storage = require('./storage');
  app.get('/academy/api/media/:id', requireUsuario, h((req, res) => {
    const m = ct.Midia.obter(req.params.id);
    if (!m || !ct.Midia.podeAcessar(m.id, req.usuario)) return res.status(404).json({ erro: 'Arquivo não encontrado.' });
    ct.Midia.logAcesso(req.usuario.id, m.id, ipDe(req));
    if (m.storage === 's3') { // no bucket: redireciona p/ URL presignada curta
      return res.redirect(302, ct.Midia.urlTemporaria(m, req.usuario.id, 600).url);
    }
    res.setHeader('Content-Type', m.mime);
    res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(m.nome)}"`);
    res.setHeader('Cache-Control', 'private, max-age=300');
    res.sendFile(ct.Midia.caminhoAbsoluto(m));
  }));

  // F7: emite URL ASSINADA temporária (player de vídeo, CDN futuro) — autoriza aqui, entrega sem cookie
  app.get('/academy/api/media/:id/link', requireUsuario, h((req, res) => {
    const m = ct.Midia.obter(req.params.id);
    if (!m || !ct.Midia.podeAcessar(m.id, req.usuario)) return res.status(404).json({ erro: 'Arquivo não encontrado.' });
    ct.Midia.logAcesso(req.usuario.id, m.id, ipDe(req));
    res.json({ ok: true, ...ct.Midia.urlTemporaria(m, req.usuario.id, 600) });
  }));
  // rota pública validada por HMAC + expiração (driver local; sem cookie)
  app.get('/academy/media-s/:id', h((req, res) => {
    const ok = storage.validarLocalAssinada(req.params.id, req.query);
    if (!ok) return res.status(403).json({ erro: 'Link expirado ou inválido.' });
    const m = ct.Midia.obter(req.params.id);
    if (!m || m.storage !== 'local') return res.sendStatus(404);
    ct.Midia.logAcesso(ok.uid, m.id, ipDe(req));
    res.setHeader('Content-Type', m.mime);
    res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(m.nome)}"`);
    res.setHeader('Cache-Control', 'private, max-age=60');
    res.sendFile(ct.Midia.caminhoAbsoluto(m));
  }));

  // ============================ ADMIN (moderação) ============================
  app.get('/academy/api/admin/produtos', ...ADM, h((req, res) => {
    res.json({ produtos: ct.Produtos.listarAdmin(req.query), em_revisao: ct.Produtos.emRevisao().length });
  }));
  app.post('/academy/api/admin/produtos/:id/decidir', ...ADM, h((req, res) => {
    const p = ct.Produtos.transicionar(req.params.id, s((req.body || {}).status, 20), { comoPapel: 'admin', motivo: (req.body || {}).motivo });
    aud(req, `produto.${p.status}`, 'products', p.id, s((req.body || {}).motivo, 200));
    res.json({ ok: true, produto: p });
  }));
  app.get('/academy/api/admin/quarentena', ...ADM, h((req, res) => {
    res.json({ dias: quarentena.DIAS, produtos: quarentena.listar() });
  }));
  app.post('/academy/api/admin/produtos/:id/excluir', ...ADM, h((req, res) => {
    const r = quarentena.excluir(req.params.id, { admin: true, confirmacao: (req.body || {}).confirmacao });
    aud(req, 'produto.excluir', 'products', r.id, `${r.titulo} (era ${r.status_anterior})`);
    res.json({ ok: true, ...r });
  }));
  app.post('/academy/api/admin/produtos/:id/restaurar', ...ADM, h((req, res) => {
    const p = quarentena.restaurar(req.params.id, { admin: true });
    aud(req, 'produto.restaurar', 'products', p.id, `${p.titulo} (voltou a ${p.status})`);
    res.json({ ok: true, produto: p });
  }));
  app.post('/academy/api/admin/produtos/:id/matricular', ...ADM, h((req, res) => {
    if ((ct.Produtos.obter(req.params.id) || {}).status === 'excluido') throw new Error('Este curso está na quarentena.');
    const id = ct.Matriculas.criar(req.params.id, s((req.body || {}).email, 120), 'admin:' + req.usuario.id, 'cortesia');
    aud(req, 'matricula.cortesia', 'enrollments', id, s((req.body || {}).email, 120));
    res.json({ ok: true, id });
  }));
}

module.exports = { registrarRotasConteudo };
