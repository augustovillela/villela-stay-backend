// =====================================================================
// Villela Academy — IMPORTAÇÃO de curso (produto + módulos + aulas +
// materiais + página de venda) em uma chamada.
//
// Por que existe: montar um curso de dezenas de aulas campo a campo no
// builder é o maior atrito do produtor — e a primeira coisa que trava um
// lançamento. Aqui o curso inteiro entra de uma vez, a partir de um JSON
// (que um CSV vira em duas linhas de script).
//
// IDEMPOTENTE de propósito: a identidade é o TÍTULO do módulo e o par
// (módulo, título) da aula. Rodar de novo ATUALIZA — nunca duplica. E só
// mexe no campo que veio no payload: reimportar a grade depois que o
// produtor colou as URLs dos vídeos NÃO apaga as URLs.
// =====================================================================
'use strict';
const repo = require('./repo');
const eco = require('./ecossistema');
const ct = require('./repo-conteudo');
const { db } = require('./db');

const s = (v, max = 500) => String(v == null ? '' : v).trim().slice(0, max);
// chave de comparação: sem acento, sem caixa, sem espaço duplicado
const chave = (t) => s(t, 200).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ');

// ---- validação PURA (não grava nada) ----------------------------------------
// Tudo que pode recusar o payload roda ANTES da primeira escrita. Em 27/09/2026 a
// capa era salva no bucket e só DEPOIS a falta de "modulos" dava 400 — cada nova
// tentativa deixava mais uma mídia órfã e o produto já com a capa trocada.
function validarModulos(modulos) {
  if (!Array.isArray(modulos) || !modulos.length) throw new Error('Informe ao menos um módulo em "modulos".');
  for (const mod of modulos) {
    const titulo = s(mod && mod.titulo, 160);
    if (!titulo) throw new Error('Módulo sem título.');
    if (mod.aulas != null && !Array.isArray(mod.aulas)) throw new Error(`Módulo "${titulo}": "aulas" deve ser uma lista.`);
    for (const aula of (mod.aulas || [])) {
      const tAula = s(aula && aula.titulo, 160);
      if (!tAula) throw new Error(`Aula sem título no módulo "${titulo}".`);
      if (aula.formato != null && !eco.FORMATOS.includes(aula.formato)) {
        throw new Error(`Aula "${tAula}": formato deve ser ${eco.FORMATOS.filter(Boolean).join('|')} (ou vazio).`);
      }
      eco.validarPassos(aula.passos, `Aula "${tAula}"`);
    }
  }
}

// ---- estrutura (módulos → aulas) -------------------------------------------
function aplicarEstrutura(productId, modulos) {
  validarModulos(modulos); // a grade inteira passa antes de criar o 1º módulo
  const r = { modulos_criados: 0, modulos_atualizados: 0, aulas_criadas: 0, aulas_atualizadas: 0 };
  const atual = ct.Produtos.estrutura(productId);
  const porTitulo = new Map(atual.map(m => [chave(m.titulo), m]));

  let ordemM = 0;
  for (const mod of modulos) {
    const titulo = s(mod && mod.titulo, 160);
    ordemM++;
    // titulo_anterior: absorve um módulo que já existe com OUTRO nome (ex.: o "Módulo 1"
    // vazio criado à mão no painel) — renomeia em vez de deixar um módulo órfão para trás.
    const ja = porTitulo.get(chave(titulo)) || (mod.titulo_anterior ? porTitulo.get(chave(mod.titulo_anterior)) : null);
    let moduleId;
    if (ja) { moduleId = ja.id; r.modulos_atualizados++; } else { moduleId = ct.Conteudo.addModulo(productId, titulo); r.modulos_criados++; }
    ct.Conteudo.editarModulo(moduleId, productId, { titulo, ordem: ordemM });

    const aulasAtuais = new Map(((ja && ja.aulas) || []).map(a => [chave(a.titulo), a]));
    let ordemA = 0;
    for (const aula of (mod.aulas || [])) {
      const tAula = s(aula && aula.titulo, 160);
      ordemA++;
      // só o que veio no payload entra no UPDATE — o resto fica como está
      const campos = { titulo: tAula, ordem: ordemA };
      if (aula.tipo != null) campos.tipo = aula.tipo;
      if (aula.conteudo != null) campos.conteudo = s(aula.conteudo, 40000);
      if (aula.url_externa != null) campos.url_externa = s(aula.url_externa, 500);
      if (aula.duracao_seg != null) campos.duracao_seg = Math.max(0, parseInt(aula.duracao_seg, 10) || 0);
      else if (aula.duracao_min != null) campos.duracao_seg = Math.max(0, Math.round((parseFloat(aula.duracao_min) || 0) * 60));
      if (aula.gratuita != null) campos.gratuita = aula.gratuita ? 1 : 0;
      // formatos do ecossistema: Villela Express (curta) e Faça comigo (com passos no vídeo)
      if (aula.formato != null) campos.formato = aula.formato;
      if (aula.passos != null) campos.passos = JSON.stringify(eco.validarPassos(aula.passos, `Aula "${tAula}"`));

      // titulo_anterior também na AULA: sem isto, renomear uma aula cria outra e
      // deixa a antiga órfã no módulo — foi o que quase aconteceu com as cinco
      // aulas "(em produção)" do curso jurídico, cujo tema mudou depois de gravado.
      const jaAula = aulasAtuais.get(chave(tAula))
        || (aula.titulo_anterior ? aulasAtuais.get(chave(aula.titulo_anterior)) : null);
      if (jaAula) { ct.Conteudo.editarAula(jaAula.id, productId, campos); r.aulas_atualizadas++; }
      else {
        const id = ct.Conteudo.addAula(productId, moduleId, { ...campos, tipo: campos.tipo || 'video' });
        ct.Conteudo.editarAula(id, productId, { ordem: ordemA });
        r.aulas_criadas++;
      }
    }
  }
  return r;
}

// ---- materiais (PDF/imagem/áudio/ZIP em base64, ≤ 10 MB) --------------------
async function anexarMateriais(productId, producerId, materiais) {
  const r = { materiais_criados: 0, materiais_ja_existentes: 0 };
  if (!Array.isArray(materiais) || !materiais.length) return r;
  const estrutura = ct.Produtos.estrutura(productId);
  const aulas = estrutura.flatMap(m => m.aulas);
  for (const mat of materiais) {
    const alvo = chave(mat && mat.aula_titulo);
    const aula = aulas.find(a => chave(a.titulo) === alvo);
    if (!aula) throw new Error(`Aula "${s(mat && mat.aula_titulo, 160)}" não encontrada para o material "${s(mat && mat.nome, 160)}".`);
    const nome = s(mat.nome, 160) || 'Material';
    if ((aula.materiais || []).some(x => chave(x.nome) === chave(nome))) { r.materiais_ja_existentes++; continue; }
    const media = await ct.Midia.salvar(producerId, { nome, mime: mat.mime, conteudo_base64: mat.conteudo_base64 });
    ct.Conteudo.addMaterial(aula.id, productId, { nome, media_id: media.id });
    r.materiais_criados++;
  }
  return r;
}

// ---- material do CURSO (prateleira, não aula) ------------------------------
// Aceita `media_id` (arquivo já enviado pelo upload grande — é o caminho de quem
// tem 58 MB de caderno) ou `conteudo_base64` (até 10 MB, para o que é pequeno).
// Identidade é o NOME: republicar com o mesmo nome TROCA o arquivo, em vez de
// deixar duas versões na prateleira — o oposto do material de aula, que só
// deduplica. Aqui trocar é o que se quer: é o mesmo documento, versão nova.
async function anexarMateriaisCurso(productId, producerId, materiais) {
  const r = { materiais_curso_criados: 0, materiais_curso_substituidos: 0 };
  if (!Array.isArray(materiais) || !materiais.length) return r;
  for (const mat of materiais) {
    const nome = s(mat && mat.nome, 160);
    if (!nome) throw new Error('Material do curso sem nome.');
    let mediaId = s(mat.media_id, 40);
    if (!mediaId) {
      if (!mat.conteudo_base64) throw new Error(`Material "${nome}": informe media_id (upload grande) ou conteudo_base64.`);
      const media = await ct.Midia.salvar(producerId, { nome, mime: mat.mime, conteudo_base64: mat.conteudo_base64 });
      mediaId = media.id;
    }
    const saida = ct.MateriaisCurso.adicionar(productId, { nome, descricao: mat.descricao, media_id: mediaId });
    if (saida.substituido) r.materiais_curso_substituidos++; else r.materiais_curso_criados++;
  }
  return r;
}

// materiais de aula e do curso, conferidos contra a grade que VAI existir (a atual + a do
// payload, já com as renomeações) — o mesmo critério que anexarMateriais usa depois.
function validarMateriais(produto, dados) {
  const atuais = produto ? ct.Produtos.estrutura(produto.id).flatMap(m => m.aulas) : [];
  const titulos = new Set(atuais.map(a => chave(a.titulo)));
  for (const mod of (Array.isArray(dados.modulos) ? dados.modulos : [])) {
    for (const aula of (mod.aulas || [])) {
      if (aula.titulo_anterior && chave(aula.titulo_anterior) !== chave(aula.titulo)) titulos.delete(chave(aula.titulo_anterior));
      titulos.add(chave(aula.titulo));
    }
  }
  for (const mat of (Array.isArray(dados.materiais) ? dados.materiais : [])) {
    const alvo = chave(mat && mat.aula_titulo);
    if (!titulos.has(alvo)) throw new Error(`Aula "${s(mat && mat.aula_titulo, 160)}" não encontrada para o material "${s(mat && mat.nome, 160)}".`);
    const nome = s(mat.nome, 160) || 'Material';
    const aula = atuais.find(a => chave(a.titulo) === alvo);
    if (aula && (aula.materiais || []).some(x => chave(x.nome) === chave(nome))) continue; // já existe: não sobe de novo
    ct.Midia.validarArquivo(mat);
  }
  for (const mat of (Array.isArray(dados.materiais_curso) ? dados.materiais_curso : [])) {
    const nome = s(mat && mat.nome, 160);
    if (!nome) throw new Error('Material do curso sem nome.');
    const mediaId = s(mat.media_id, 40);
    if (mediaId) { if (!ct.Midia.obter(mediaId)) throw new Error(`Material "${nome}": arquivo (media_id) não encontrado.`); continue; }
    if (!mat.conteudo_base64) throw new Error(`Material "${nome}": informe media_id (upload grande) ou conteudo_base64.`);
    ct.Midia.validarArquivo(mat);
  }
}

// ---- curso completo --------------------------------------------------------
// dados = { produtor_email, produtor_nome?, produto: {...}, modulos: [...],
//           materiais: [...], pagina_venda: {...} }
// `modulos` é obrigatório só para produto NOVO: no que já existe, sem "modulos" a grade
// fica como está (dá para trocar só a capa, o preço, a página de venda...).
// O produto NASCE E FICA EM RASCUNHO: publicar continua sendo ato humano
// (preço, revisão da plataforma). A importação não transiciona status.
async function importarCurso(dados = {}, { garantirProdutor = false, quem = 'importacao' } = {}) {
  const email = s(dados.produtor_email, 120).toLowerCase();
  if (!email || !email.includes('@')) throw new Error('Informe o "produtor_email".');
  const u = repo.Usuarios.porEmail(email);
  if (!u) throw new Error(`Não existe conta na Academy com o e-mail ${email} — crie a conta no painel antes de importar.`);
  if (u.status !== 'ativo') throw new Error(`A conta ${email} não está ativa.`);

  // 1) SÓ LEITURA: perfil, produto e o payload inteiro. Nada abaixo grava até o passo 2.
  let perfil = repo.Perfis.produtor(u.id);
  const aprovar = !perfil || perfil.status !== 'aprovado';
  if (aprovar && !garantirProdutor) {
    throw new Error(`A conta ${email} não tem o papel de produtor aprovado (${perfil ? perfil.status : 'sem cadastro'}). ` +
      'Aprove no painel, ou repita com "garantir_produtor": true.');
  }

  const p0 = dados.produto || {};
  let produto = null;
  if (p0.id) produto = ct.Produtos.obterDoDono(s(p0.id, 40), u.id);
  else if (p0.titulo) produto = ct.Produtos.doProdutor(u.id).find(x => chave(x.titulo) === chave(p0.titulo)) || null;
  const criou = !produto;

  // edita só o que veio (o repo já ignora undefined); título nunca é apagado
  const edicao = {};
  for (const k of ['titulo', 'subtitulo', 'categoria', 'categorias', 'descricao_curta', 'descricao_longa',
    'preco_centavos', 'preco_promo_centavos', 'garantia_dias', 'tags', 'afiliado_pct']) {
    if (p0[k] != null) edicao[k] = p0[k];
  }
  // capa: aceita a imagem em base64 ("capa": {mime, conteudo_base64, nome?}) — vira mídia do
  // produtor, como no painel — ou um "capa_media_id" que JÁ seja do produtor. Sem capa, a atual fica.
  const capaNova = p0.capa && typeof p0.capa === 'object' ? p0.capa : null;
  let capaMime = '';
  if (capaNova) {
    capaMime = s(capaNova.mime, 100).toLowerCase();
    if (!/^image\/(png|jpeg|webp)$/.test(capaMime)) throw new Error('A capa precisa ser imagem (PNG, JPEG ou WebP).');
    ct.Midia.validarArquivo({ mime: capaMime, conteudo_base64: capaNova.conteudo_base64 }); // vazia / > 10 MB
  } else if (p0.capa_media_id != null) {
    const m = ct.Midia.obter(s(p0.capa_media_id, 40));
    if (!m || m.owner_user_id !== u.id) throw new Error('capa_media_id não é uma mídia deste produtor.');
    edicao.capa_media_id = m.id;
  }
  const capa = !!(capaNova || edicao.capa_media_id);

  if (criou) {
    if (!s(p0.titulo, 160)) throw new Error('Informe o título do produto (ou o "id" de um produto que já existe).');
    validarModulos(dados.modulos); // curso NOVO nasce com grade
  } else {
    if (['suspenso', 'removido', 'excluido'].includes(produto.status) && (capa || Object.keys(edicao).length)) {
      throw new Error('Produto suspenso/removido não pode ser editado.');
    }
    // produto que JÁ existe: "modulos" é opcional — dá para trocar só a capa ou só um campo
    if (dados.modulos != null) validarModulos(dados.modulos);
  }
  validarMateriais(produto, dados);

  // 2) ESCRITAS — o payload já passou inteiro
  if (aprovar) {
    if (!perfil) repo.Perfis.solicitarProdutor(u.id, { nome_publico: s(dados.produtor_nome, 120) || u.nome });
    repo.Perfis.decidir('produtor', u.id, 'aprovado', `aprovado na importação por ${quem}`);
    perfil = repo.Perfis.produtor(u.id);
  }
  if (!produto) produto = ct.Produtos.criar(u.id, p0);
  if (capaNova) {
    const m = await ct.Midia.salvar(u.id, { nome: s(capaNova.nome, 200) || `Capa — ${produto.titulo}`, mime: capaMime, conteudo_base64: capaNova.conteudo_base64 });
    edicao.capa_media_id = m.id;
  }
  if (Object.keys(edicao).length) produto = ct.Produtos.editar(produto.id, u.id, edicao);

  const estrutura = dados.modulos != null ? aplicarEstrutura(produto.id, dados.modulos)
    : { modulos_criados: 0, modulos_atualizados: 0, aulas_criadas: 0, aulas_atualizadas: 0 };
  const materiais = await anexarMateriais(produto.id, u.id, dados.materiais || []);
  const materiaisCurso = await anexarMateriaisCurso(produto.id, u.id, dados.materiais_curso || []);
  let pagina_venda = false;
  if (dados.pagina_venda) { ct.SalesPages.salvar(produto.id, dados.pagina_venda); pagina_venda = true; }

  const final = ct.Produtos.obter(produto.id);
  const arvore = ct.Produtos.estrutura(final.id);
  return {
    produtor: { id: u.id, nome: u.nome, email: u.email, slug: perfil.slug },
    produto: final,
    criou_produto: criou,
    resumo: {
      ...estrutura, ...materiais, ...materiaisCurso, pagina_venda, capa,
      modulos: arvore.length,
      aulas: arvore.reduce((n, m) => n + m.aulas.length, 0),
      aulas_degustacao: arvore.reduce((n, m) => n + m.aulas.filter(a => a.gratuita).length, 0),
      duracao_total_min: Math.round(arvore.reduce((n, m) => n + m.aulas.reduce((x, a) => x + ct.duracaoDeVideo(a), 0), 0) / 60), // só vídeo
      status: final.status,
    },
    estrutura: arvore.map(m => ({ titulo: m.titulo, ordem: m.ordem, aulas: m.aulas.length })),
  };
}

// ---- vídeo/mídia por título (a mesma identidade da importação) -----------------
// O painel do produtor sobe vídeo em 3 passos (iniciar → PUT direto ao bucket →
// confirmar) autenticado pelo cookie do produtor. Aqui é o MESMO ciclo, com as mesmas
// funções do repo, autorizado pela chave de publicação em nome do produtor dono do
// produto — para a automação local anexar as aulas gravadas sem digitar no painel.
function produtorDono(dados = {}) {
  const email = s(dados.produtor_email, 120).toLowerCase();
  if (!email || !email.includes('@')) throw new Error('Informe o "produtor_email".');
  const u = repo.Usuarios.porEmail(email);
  if (!u || u.status !== 'ativo') throw new Error(`Não existe conta ativa na Academy com o e-mail ${email}.`);
  const pid = s(dados.produto_id, 40);
  if (!pid) throw new Error('Informe o "produto_id".');
  const produto = ct.Produtos.obterDoDono(pid, u.id);
  if (!produto) throw new Error('Produto não encontrado para esse produtor.');
  return { u, produto };
}
function aulaPorTitulo(productId, dados = {}) {
  const arvore = ct.Produtos.estrutura(productId);
  const mod = arvore.find(m => chave(m.titulo) === chave(dados.modulo_titulo));
  if (!mod) throw new Error(`Módulo "${s(dados.modulo_titulo, 160)}" não encontrado.`);
  const aula = (mod.aulas || []).find(a => chave(a.titulo) === chave(dados.aula_titulo));
  if (!aula) throw new Error(`Aula "${s(dados.aula_titulo, 160)}" não encontrada no módulo "${mod.titulo}".`);
  return aula;
}
function estruturaDoCurso(dados = {}) {
  const { u, produto } = produtorDono(dados);
  return {
    produtor: { id: u.id, email: u.email }, produto, estrutura: ct.Produtos.estrutura(produto.id),
    pagina_venda: ct.SalesPages.obter(produto.id), audiobook: ct.Audiobook.faixas(produto.id),
  };
}

// ---- AUDIOBOOK: capítulo N em áudio (iniciar → PUT direto ao bucket → confirmar) ----
// Identidade = ordem do capítulo: reenviar o 3 troca o áudio do 3. O arquivo antigo
// fica no bucket (mídia órfã), como acontece com o vídeo trocado.
function iniciarAudio(dados = {}) {
  const { u } = produtorDono(dados);
  const mime = s(dados.mime, 100).toLowerCase();
  if (!/^audio\//.test(mime)) throw new Error('O capítulo do audiobook precisa ser áudio (audio/mpeg).');
  const r = ct.Midia.iniciarUploadGrande(u.id, { nome: dados.nome, mime, tamanho: dados.tamanho });
  return { media_id: r.id, upload_url: r.upload_url, expira_seg: r.expira_seg };
}
async function confirmarAudio(mediaId, dados = {}) {
  const { u, produto } = produtorDono(dados);
  const m = await ct.Midia.confirmarUploadGrande(s(mediaId, 40), u.id);
  ct.Audiobook.definir(produto.id, u.id, {
    ordem: dados.ordem, titulo: dados.titulo, media_id: m.id, duracao_seg: dados.duracao_seg, amostra: dados.amostra,
  });
  return { media: { id: m.id, nome: m.nome, tamanho: m.tamanho }, audiobook: ct.Audiobook.faixas(produto.id) };
}
// muda título/amostra de um capítulo sem reenviar o áudio, ou o remove
function editarCapitulo(dados = {}) {
  const { u, produto } = produtorDono(dados);
  if (dados.remover) ct.Audiobook.remover(produto.id, dados.ordem);
  else ct.Audiobook.definir(produto.id, u.id, { ordem: dados.ordem, titulo: dados.titulo, amostra: dados.amostra, duracao_seg: dados.duracao_seg });
  return { audiobook: ct.Audiobook.faixas(produto.id) };
}
function iniciarVideo(dados = {}) {
  const { u, produto } = produtorDono(dados);
  const aula = aulaPorTitulo(produto.id, dados);
  const r = ct.Midia.iniciarUploadGrande(u.id, { nome: dados.nome, mime: dados.mime, tamanho: dados.tamanho });
  return { media_id: r.id, upload_url: r.upload_url, expira_seg: r.expira_seg, aula: { id: aula.id, titulo: aula.titulo } };
}
// confirma o upload (ou aceita uma mídia já confirmada do mesmo produtor, ex.: PDF que
// entrou como material) e a vincula à aula. Só toca no que veio: tipo e duração são opcionais.
async function confirmarVideo(mediaId, dados = {}) {
  const { u, produto } = produtorDono(dados);
  const aula = aulaPorTitulo(produto.id, dados);
  const m = await ct.Midia.confirmarUploadGrande(s(mediaId, 40), u.id);
  const campos = { media_id: m.id };
  if (dados.tipo != null && ct.TIPOS_AULA.includes(dados.tipo)) campos.tipo = dados.tipo;
  if (dados.duracao_seg != null) campos.duracao_seg = Math.max(0, parseInt(dados.duracao_seg, 10) || 0);
  if (dados.url_externa != null) campos.url_externa = s(dados.url_externa, 500);
  ct.Conteudo.editarAula(aula.id, produto.id, campos);
  const depois = aulaPorTitulo(produto.id, dados);
  return { media: { id: m.id, nome: m.nome, tamanho: m.tamanho, storage: m.storage }, aula: depois };
}

// ---- VÍDEO DA AULA DO ESTUDE (mesmo ciclo: iniciar → PUT direto ao bucket → confirmar) ----
// Identidade = (escopo, código da unidade): reenviar troca o vídeo daquela aula.
function unidadeDoEstudo(produto, dados) {
  const est = require('./estudo/repo');
  const escopo = est.Escopos.doCursoPorSlug(produto.id, est.slug(dados.escopo)); // percurso particular de aluno não recebe vídeo
  if (!escopo) throw new Error('Escopo não encontrado neste produto.');
  const cod = est.slug(dados.unidade);
  const un = db.prepare('SELECT id, codigo, titulo FROM est_unidades WHERE escopo_id = ? AND codigo = ?').get(escopo.id, cod);
  if (!un) {
    // aula INCLUÍDA de outro percurso (ADR-0015): o vídeo mora na origem — sobe lá, e o percurso que inclui o vê
    const inc = est.inclusoes(escopo.id).find(i => i.unidade_codigo === cod);
    if (inc) throw new Error(`A aula "${cod}" é incluída de ${inc.origem_slug}: o vídeo dela sobe no percurso de origem (o curso que a inclui passa a vê-lo sozinho).`);
    throw new Error(`Unidade "${cod}" não existe neste escopo.`);
  }
  return { escopo, un };
}
function iniciarVideoEstudo(dados = {}) {
  const { u, produto } = produtorDono(dados);
  const { un } = unidadeDoEstudo(produto, dados);
  const mime = s(dados.mime, 100).toLowerCase();
  if (mime !== 'video/mp4') throw new Error('O vídeo da aula precisa ser video/mp4.');
  const r = ct.Midia.iniciarUploadGrande(u.id, { nome: dados.nome, mime, tamanho: dados.tamanho });
  return { media_id: r.id, upload_url: r.upload_url, expira_seg: r.expira_seg, unidade: { codigo: un.codigo, titulo: un.titulo } };
}
async function confirmarVideoEstudo(mediaId, dados = {}) {
  const { u, produto } = produtorDono(dados);
  const { un } = unidadeDoEstudo(produto, dados);
  const m = await ct.Midia.confirmarUploadGrande(s(mediaId, 40), u.id);
  // grava a versão da aula que o vídeo narra: quando a aula mudar depois, o resumo do staff acusa o vídeo desatualizado
  db.prepare('UPDATE est_unidades SET video_media_id = ?, video_duracao_seg = ?, video_aula_versao = versao, atualizado_em = ? WHERE id = ?')
    .run(m.id, Math.max(0, parseInt(dados.duracao_seg, 10) || 0), new Date().toISOString(), un.id);
  return { media: { id: m.id, nome: m.nome, tamanho: m.tamanho, storage: m.storage }, unidade: { codigo: un.codigo, titulo: un.titulo } };
}

// Tira o vídeo da aula (aula fica com texto, cards e questões): só desliga o vínculo; o arquivo fica no
// armazenamento, para voltar sem novo upload. Quem inclui a aula deixa de vê-lo junto (linha única).
function desligarVideoEstudo(dados = {}) {
  const { produto } = produtorDono(dados);
  const { un } = unidadeDoEstudo(produto, dados);
  const antes = db.prepare('SELECT video_media_id FROM est_unidades WHERE id = ?').get(un.id).video_media_id || '';
  if (antes) db.prepare("UPDATE est_unidades SET video_media_id = '', video_duracao_seg = 0, video_aula_versao = 0, atualizado_em = ? WHERE id = ?")
    .run(new Date().toISOString(), un.id);
  return { unidade: { codigo: un.codigo, titulo: un.titulo }, media_desligada: antes };
}

// ---- material do CURSO grande (mesmo caminho do vídeo: direto ao bucket) ----
// O anexo de aula viaja em base64 dentro da requisição e por isso para em 10 MB.
// Um caderno de 58 MB não passa por ali — e comprimir para caber estragaria o
// material. Aqui o arquivo vai do PC direto ao R2 e o servidor só recebe o id.
function iniciarMaterialCurso(dados = {}) {
  const { u, produto } = produtorDono(dados);
  const r = ct.Midia.iniciarUploadGrande(u.id, { nome: dados.nome, mime: dados.mime, tamanho: dados.tamanho });
  return { media_id: r.id, upload_url: r.upload_url, expira_seg: r.expira_seg,
    produto: { id: produto.id, titulo: produto.titulo } };
}
async function confirmarMaterialCurso(mediaId, dados = {}) {
  const { u, produto } = produtorDono(dados);
  const m = await ct.Midia.confirmarUploadGrande(s(mediaId, 40), u.id);
  const r = ct.MateriaisCurso.adicionar(produto.id, {
    nome: s(dados.nome_material, 160) || m.nome, descricao: dados.descricao, media_id: m.id });
  return { media: { id: m.id, nome: m.nome, tamanho: m.tamanho, storage: m.storage },
    material: { id: r.id, substituido: !!r.substituido },
    produto: { id: produto.id, titulo: produto.titulo },
    materiais: ct.MateriaisCurso.listar(produto.id).map((x) => ({ id: x.id, nome: x.nome, tamanho: x.tamanho })) };
}

module.exports = {
  validarModulos, aplicarEstrutura, anexarMateriais, anexarMateriaisCurso, importarCurso, estruturaDoCurso,
  iniciarVideo, confirmarVideo, iniciarVideoEstudo, confirmarVideoEstudo, desligarVideoEstudo, iniciarMaterialCurso, confirmarMaterialCurso,
  iniciarAudio, confirmarAudio, editarCapitulo, produtorDono, aulaPorTitulo,
};
