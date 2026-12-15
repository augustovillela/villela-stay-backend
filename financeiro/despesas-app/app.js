'use strict';
(() => {
  const $ = id => document.getElementById(id);
  const form = $('form-despesa');
  const formTipo = $('form-tipo');
  const formRevisao = $('form-revisao');
  const formPasta = $('form-pasta');
  const formLocal = $('form-local');
  const estado = {
    usuario: null, ultimoUsuario: '', empresa: '', podeLancar: false, podeCadastrar: false, tipos: [], pastas: [], locais: [], arquivo: null, enviando: false,
    chave: '', tela: 'nova', filtro: 'pendentes', pagina: 0, consulta: 0, revisao: null, cadastro: null,
  };
  const LIMITE = 8 * 1024 * 1024;

  function aviso(el, texto = '', erro = false) {
    el.textContent = texto;
    el.hidden = !texto;
    el.classList.toggle('erro', erro);
  }
  const mensagem = (texto, erro) => aviso($('mensagem'), texto, erro);
  const erroForm = (alvo, erro = '') => aviso(alvo.querySelector('.erro'), erro, true);

  async function api(caminho, corpo) {
    const headers = {};
    if (estado.empresa) headers['X-Empresa'] = estado.empresa;
    if (corpo !== undefined) headers['Content-Type'] = 'application/json';
    const resposta = await fetch('/finance/api' + caminho, {
      method: corpo === undefined ? 'GET' : 'POST', headers, credentials: 'same-origin', cache: 'no-store',
      body: corpo === undefined ? undefined : JSON.stringify(corpo),
    });
    const dados = await resposta.json().catch(() => ({}));
    if (resposta.status === 401 && estado.usuario) exibirLogin('Sua sessão expirou. Entre de novo.');
    if (!resposta.ok) throw new Error(dados.erro || 'Não foi possível concluir. Tente novamente.');
    return dados;
  }

  function exibirLogin(texto) {
    estado.usuario = null;
    $('sair').hidden = true;
    $('aplicativo').hidden = true;
    $('inicio').hidden = true;
    $('login').hidden = false;
    for (const caixa of document.querySelectorAll('dialog[open]')) caixa.close();
    erroForm($('form-login'), texto);
  }

  function opcoes(select, itens, inicial, valor = '') {
    select.replaceChildren();
    if (inicial) {
      const opcao = new Option(inicial, '');
      opcao.disabled = true;
      select.add(opcao);
    }
    for (const item of itens) select.add(new Option(item.nome, item.id));
    if (itens.some(item => item.id === valor)) select.value = valor;
  }

  function dataLocal() {
    const d = new Date();
    const dois = n => String(n).padStart(2, '0');
    return d.getFullYear() + '-' + dois(d.getMonth() + 1) + '-' + dois(d.getDate());
  }

  async function carregarCategorias() {
    const empresa = estado.empresa;
    const { tipos, pastas, locais } = await api('/despesas/tipos');
    if (empresa !== estado.empresa) return;
    estado.tipos = tipos;
    estado.pastas = pastas;
    estado.locais = locais;
  }

  function atualizarCategorias(select, selecionada) {
    opcoes(select, estado.tipos, estado.tipos.length ? 'Selecione' : 'Cadastre uma categoria', selecionada);
  }

  function atualizarLocais(select, selecionado = '') {
    const itens = estado.locais.map(l => ({ id: l.nome, nome: l.nome }));
    if (selecionado && !itens.some(l => l.id === selecionado)) {
      itens.unshift({ id: selecionado, nome: selecionado });
    }
    opcoes(select, itens, 'Selecione um local', selecionado);
  }

  function atualizarPastas(select, categoria, selecionada) {
    const pastas = estado.pastas.filter(p => p.tipo_id === categoria);
    select.replaceChildren(new Option('Sem pasta', ''));
    for (const pasta of pastas) select.add(new Option(pasta.nome, pasta.id));
    select.value = pastas.some(p => p.id === selecionada) ? selecionada : '';
  }

  async function carregarSessao() {
    const eu = await api('/eu');
    const contaAnterior = estado.empresa;
    const mesmoUsuario = estado.ultimoUsuario === eu.usuario.id;
    estado.usuario = estado.ultimoUsuario = eu.usuario.id;
    estado.empresa = eu.empresa.id;
    estado.podeLancar = !!eu.perfil?.permissoes.includes('lancar') && !eu.plano.bloqueiaEscrita;
    estado.podeCadastrar = !!eu.perfil?.permissoes.includes('cadastrar') && !eu.plano.bloqueiaEscrita;
    opcoes($('empresa'), eu.empresas, '', estado.empresa);
    $('empresa').disabled = eu.empresas.length < 2;
    $('inicio').hidden = $('login').hidden = true;
    $('aplicativo').hidden = $('sair').hidden = false;
    $('abrir-nova').hidden = !estado.podeLancar;
    $('abrir-tipo').hidden = $('abrir-local').hidden = !estado.podeCadastrar;
    if (!mesmoUsuario || contaAnterior !== estado.empresa) limparDespesa();
    const tela = estado.podeLancar ? estado.tela : 'triagem';
    await mudarTela(tela);
  }

  async function submeter(alvo, acao, relatar) {
    const botao = alvo.querySelector('[type="submit"]');
    if (botao.disabled) return;
    botao.disabled = true;
    try { await acao(); }
    catch (e) { relatar(e.message); }
    finally { botao.disabled = false; }
  }

  $('form-login').addEventListener('submit', ev => {
    ev.preventDefault();
    const alvo = ev.currentTarget;
    erroForm(alvo);
    submeter(alvo, async () => {
      await api('/login', Object.fromEntries(new FormData(alvo)));
      alvo.reset();
      await carregarSessao();
    }, erro => erroForm(alvo, erro));
  });

  $('sair').addEventListener('click', async () => {
    try {
      await api('/logout', {});
      limparDespesa();
      $('lista').replaceChildren();
      estado.empresa = '';
      estado.tela = 'nova';
      exibirLogin();
    } catch (e) { mensagem(e.message, true); }
  });

  $('empresa').addEventListener('change', async ev => {
    const selecionada = ev.currentTarget.value;
    estado.empresa = selecionada;
    limparDespesa();
    estado.pagina = 0;
    mensagem();
    try { await mudarTela(estado.tela); }
    catch (e) { mensagem(e.message, true); }
  });

  const arquivoPDF = arquivo => !!arquivo && (arquivo.type === 'application/pdf' || /\.pdf$/i.test(arquivo.name));

  function definirArquivo(arquivo) {
    estado.arquivo = arquivo;
    $('anexo-atual').hidden = !arquivo;
    $('nome-arquivo').textContent = arquivo?.name || '';
    $('enviar-cupom').disabled = !arquivo || estado.enviando;
    $('enviar-cupom').textContent = arquivoPDF(arquivo) ? 'Enviar comprovante à triagem' : 'Ler e enviar à triagem';
    $('arquivo').value = $('camera').value = '';
  }

  for (const id of ['arquivo', 'camera']) {
    $(id).addEventListener('change', ev => {
      const arquivo = ev.currentTarget.files[0];
      if (!arquivo) return;
      if (!arquivo.size || arquivo.size > LIMITE) {
        mensagem('Escolha um comprovante de até 8 MB.', true);
        ev.currentTarget.value = '';
        return;
      }
      mensagem();
      definirArquivo(arquivo);
    });
  }
  $('remover-arquivo').addEventListener('click', () => definirArquivo(null));

  function limparDespesa() {
    form.reset();
    $('data').value = dataLocal();
    opcoes($('tipo'), [], 'Carregando categorias');
    opcoes($('local-manual'), [], 'Carregando locais');
    definirArquivo(null);
    estado.chave = '';
  }

  function codificarArquivo(arquivo) {
    return new Promise((resolve, reject) => {
      const leitor = new FileReader();
      leitor.onload = () => resolve({ nome: arquivo.name, base64: String(leitor.result).split(',', 2)[1] });
      leitor.onerror = () => reject(new Error('Não foi possível ler o comprovante. Selecione o arquivo novamente.'));
      leitor.readAsDataURL(arquivo);
    });
  }

  function bloquearEnvio(ativo) {
    estado.enviando = ativo;
    $('empresa').disabled = ativo || $('empresa').options.length < 2;
    $('sair').disabled = $('arquivo').disabled = $('camera').disabled = $('remover-arquivo').disabled = ativo;
    $('enviar-cupom').disabled = ativo || !estado.arquivo;
  }

  $('enviar-cupom').addEventListener('click', async () => {
    if (estado.enviando || !estado.arquivo) return;
    bloquearEnvio(true);
    const arquivo = estado.arquivo;
    mensagem(arquivoPDF(arquivo) ? 'Preparando o comprovante…' : 'Lendo o comprovante…');
    try {
      estado.chave ||= crypto.randomUUID();
      const anexo = await codificarArquivo(arquivo);
      const ocr = arquivoPDF(arquivo) ? null : await LeituraDeCupom.ler(arquivo);
      mensagem('Enviando para triagem…');
      const { despesa } = await api('/despesas/cupom', { chave: estado.chave, arquivo: anexo, ocr });
      limparDespesa();
      estado.filtro = 'pendentes';
      estado.pagina = 0;
      await mudarTela('triagem');
      mensagem(despesa.leitura === 'lida' ? 'Comprovante enviado. Confira os dados lidos na triagem.'
        : 'Comprovante enviado. Preencha na triagem os dados que não puderam ser lidos.');
    } catch (e) { mensagem(e.message, true); }
    finally { bloquearEnvio(false); }
  });

  form.addEventListener('submit', ev => {
    ev.preventDefault();
    if (estado.enviando) return;
    mensagem();
    submeter(form, async () => {
      const dados = Object.fromEntries(new FormData(form));
      const empresa = estado.empresa;
      const segurados = [...form.elements].filter(c => !c.disabled);
      for (const campo of segurados) campo.disabled = true;
      bloquearEnvio(true);
      try {
        estado.chave ||= crypto.randomUUID();
        dados.chave = estado.chave;
        if (estado.arquivo) dados.arquivo = await codificarArquivo(estado.arquivo);
        const { despesa } = await api('/despesas', dados);
        if (empresa !== estado.empresa) return;
        limparDespesa();
        atualizarCategorias($('tipo'));
        atualizarLocais($('local-manual'));
        mensagem('Despesa de ' + despesa.local + ' enviada para triagem.');
      } finally {
        for (const campo of segurados) campo.disabled = false;
        bloquearEnvio(false);
      }
    }, erro => mensagem(erro, true));
  });

  function abrirCategoria(destino) {
    estado.cadastro = { destino };
    formTipo.reset();
    erroForm(formTipo);
    $('novo-tipo').showModal();
  }
  $('abrir-tipo').addEventListener('click', () => abrirCategoria($('tipo')));
  formTipo.addEventListener('submit', ev => {
    ev.preventDefault();
    erroForm(formTipo);
    const { destino } = estado.cadastro;
    submeter(formTipo, async () => {
      const { tipo } = await api('/despesas/tipos', Object.fromEntries(new FormData(formTipo)));
      await carregarCategorias();
      for (const select of document.querySelectorAll('select[name="tipoId"]')) {
        atualizarCategorias(select, select === destino ? tipo.id : select.value);
      }
      destino.dispatchEvent(new Event('change'));
      $('novo-tipo').close();
      destino.focus();
    }, erro => erroForm(formTipo, erro));
  });

  function abrirLocal(destino) {
    estado.cadastro = { destino };
    formLocal.reset();
    if (destino.value && !estado.locais.some(l => l.nome === destino.value)) {
      formLocal.elements.nome.value = destino.value;
    }
    erroForm(formLocal);
    $('novo-local').showModal();
  }
  $('abrir-local').addEventListener('click', () => abrirLocal($('local-manual')));
  formLocal.addEventListener('submit', ev => {
    ev.preventDefault();
    erroForm(formLocal);
    const { destino } = estado.cadastro;
    submeter(formLocal, async () => {
      const { local } = await api('/despesas/locais', Object.fromEntries(new FormData(formLocal)));
      await carregarCategorias();
      for (const select of document.querySelectorAll('select[name="local"]')) {
        atualizarLocais(select, select === destino ? local.nome : select.value);
      }
      $('novo-local').close();
      destino.focus();
    }, erro => erroForm(formLocal, erro));
  });

  function abrirPasta(categoria, destino) {
    if (!categoria.value) { categoria.reportValidity(); return; }
    estado.cadastro = { categoria, destino };
    formPasta.reset();
    erroForm(formPasta);
    $('pasta-categoria').textContent = categoria.selectedOptions[0].textContent;
    $('nova-pasta').showModal();
  }
  formPasta.addEventListener('submit', ev => {
    ev.preventDefault();
    erroForm(formPasta);
    const { categoria, destino } = estado.cadastro;
    const tipoId = categoria.value;
    submeter(formPasta, async () => {
      const dados = Object.fromEntries(new FormData(formPasta));
      const { pasta } = await api('/despesas/pastas', { ...dados, tipoId });
      await carregarCategorias();
      for (const select of document.querySelectorAll('select[name="pastaId"]')) {
        atualizarPastas(select, select.form.elements.tipoId.value, select === destino ? pasta.id : select.value);
      }
      $('nova-pasta').close();
      destino.focus();
    }, erro => erroForm(formPasta, erro));
  });
  for (const botao of document.querySelectorAll('[data-fechar]')) {
    botao.addEventListener('click', () => botao.closest('dialog').close());
  }

  async function mudarTela(tela) {
    estado.tela = tela;
    $('nova').hidden = tela !== 'nova';
    $('triagem').hidden = tela !== 'triagem';
    $('abrir-nova').setAttribute('aria-pressed', tela === 'nova');
    $('abrir-triagem').setAttribute('aria-pressed', tela === 'triagem');
    if (tela === 'triagem') return carregarTriagem();
    const selecionada = $('tipo').value;
    const local = $('local-manual').value;
    await carregarCategorias();
    atualizarCategorias($('tipo'), selecionada);
    atualizarLocais($('local-manual'), local);
    if (!$('data').value) $('data').value = dataLocal();
  }

  for (const [id, tela] of [['abrir-nova', 'nova'], ['abrir-triagem', 'triagem']]) {
    $(id).addEventListener('click', () => mudarTela(tela).catch(e => mensagem(e.message, true)));
  }

  const moeda = (centavos, codigo) => new Intl.NumberFormat('pt-BR', {
    style: 'currency', currency: codigo,
  }).format(centavos / 100);
  const dataBR = data => data.split('-').reverse().join('/');
  const valorEmTexto = cents => cents == null ? '' :
    Math.floor(cents / 100) + ',' + String(cents % 100).padStart(2, '0');

  function criar(tag, texto, classe) {
    const el = document.createElement(tag);
    el.textContent = texto;
    if (classe) el.className = classe;
    return el;
  }

  function linkComprovante(d) {
    const link = criar('a', 'Baixar comprovante');
    link.href = '/finance/api/despesas/' + encodeURIComponent(d.id) + '/arquivo?empresa=' + encodeURIComponent(estado.empresa);
    return link;
  }

  function itemDaTriagem(d) {
    const item = criar('article', '', 'item');
    const detalhes = criar('div', '');
    detalhes.append(criar('strong', d.nome || 'Comprovante sem nome'));
    const info = [d.local !== d.nome && d.local, d.tipo, d.pasta, dataBR(d.data)].filter(Boolean).join(' · ');
    if (info) detalhes.append(criar('p', info, 'ajuda'));
    if (d.leitura !== 'manual' && !d.destino && !d.lote_id) {
      const rotulo = d.leitura === 'lida' ? 'Dados lidos do comprovante. Confira antes de processar.'
        : 'Dados não reconhecidos. Complete os campos na triagem.';
      detalhes.append(criar('p', rotulo, 'ajuda'));
    }
    if (d.arquivo_nome) detalhes.append(linkComprovante(d));
    if (d.lote_id && d.moeda !== 'BRL') {
      detalhes.append(criar('p', 'No razão · ' + moeda(d.valor_base_cents, 'BRL'), 'ajuda'));
    }
    const acoes = criar('div', '', 'acoes');
    if (d.valor_cents != null) {
      const valor = d.moeda ? moeda(d.valor_cents, d.moeda) : valorEmTexto(d.valor_cents) + ' · sem moeda';
      acoes.append(criar('span', valor, 'valor'));
    }
    if (d.lote_id) {
      const razao = criar('a', 'Ver no razão');
      const q = new URLSearchParams({ empresa: estado.empresa, mes: d.data.slice(0, 7) });
      razao.href = '/finance/app#lancamentos?' + q;
      acoes.append(razao);
    }
    const resumo = criar('div', '', 'item-resumo');
    resumo.append(detalhes, acoes);
    item.append(resumo);
    if (!d.lote_id && !d.destino && estado.podeLancar) item.append(formularioTriagem(d));
    return item;
  }

  function formularioTriagem(d) {
    const triagem = criar('form', '', 'classificacao');
    const nome = document.createElement('input');
    nome.name = 'nome';
    nome.maxLength = 180;
    nome.required = true;
    nome.value = d.nome;
    const nomeLabel = criar('label', 'Nome da despesa');
    nomeLabel.append(nome);
    const categoria = document.createElement('select');
    categoria.name = 'tipoId';
    categoria.required = true;
    const pasta = document.createElement('select');
    pasta.name = 'pastaId';
    const local = document.createElement('select');
    local.name = 'local';
    local.required = true;
    atualizarLocais(local, d.local);
    const data = campoEditavel('Data', 'data', d.data, 'date');
    const valor = campoEditavel('Valor', 'valor', valorEmTexto(d.valor_cents));
    valor.querySelector('input').inputMode = 'decimal';
    const moedaLabel = criar('label', 'Moeda');
    const moedas = document.createElement('select');
    moedas.name = 'moeda';
    moedas.required = true;
    opcoes(moedas, [{ id: 'BRL', nome: 'Real (BRL)' }, { id: 'USD', nome: 'Dólar (USD)' }], 'Selecione', d.moeda);
    moedaLabel.append(moedas);
    const valores = criar('div', '', 'duas-colunas valores');
    valores.append(valor, moedaLabel);
    const campos = criar('div', '', 'duas-colunas');
    campos.append(
      campoDeTriagem('Categoria', categoria, () => abrirCategoria(categoria)),
      campoDeTriagem('Pasta da categoria', pasta, () => abrirPasta(categoria, pasta))
    );
    atualizarCategorias(categoria, d.tipo_id);
    atualizarPastas(pasta, categoria.value, d.pasta_id);
    categoria.addEventListener('change', () => atualizarPastas(pasta, categoria.value));
    const botoes = criar('div', '', 'botoes-triagem');
    const processar = criar('button', 'Processar', 'principal');
    processar.type = 'submit';
    triagem.addEventListener('submit', ev => {
      ev.preventDefault();
      submeter(triagem, () => abrirRevisao(d, Object.fromEntries(new FormData(triagem))), e => mensagem(e, true));
    });
    const eliminar = criar('button', 'Eliminar', 'perigo');
    const propaganda = criar('button', 'Só propaganda');
    const salvar = criar('button', 'Salvar classificação');
    eliminar.type = propaganda.type = salvar.type = 'button';
    eliminar.onclick = () => {
      if (window.confirm('Eliminar esta despesa da triagem? O comprovante será apagado.')) {
        agirNaTriagem(triagem, d.id, 'eliminar', 'Despesa eliminada.');
      }
    };
    propaganda.onclick = () => agirNaTriagem(triagem, d.id, 'propaganda', 'Despesa marcada como só propaganda.');
    salvar.onclick = () => agirNaTriagem(triagem, d.id, 'classificar', 'Classificação salva.');
    botoes.append(processar, eliminar, propaganda, salvar);
    triagem.append(nomeLabel, campoDeTriagem('Local da despesa', local, () => abrirLocal(local)), data, valores, campos, botoes);
    return triagem;
  }

  function campoEditavel(rotulo, nome, valor, tipo = 'text') {
    const label = criar('label', rotulo);
    const input = document.createElement('input');
    input.name = nome;
    input.type = tipo;
    input.value = valor;
    input.required = true;
    if (tipo === 'text') input.maxLength = 26;
    label.append(input);
    return label;
  }

  function campoDeTriagem(rotulo, select, abrir) {
    const label = criar('label', rotulo);
    label.append(select);
    const caixa = criar('div', '', 'com-acao');
    caixa.append(label);
    if (estado.podeCadastrar) {
      const mais = criar('button', '+', 'mais');
      mais.type = 'button';
      const acoes = { Categoria: 'Cadastrar categoria', 'Pasta da categoria': 'Cadastrar pasta da categoria',
        'Local da despesa': 'Cadastrar local da despesa' };
      mais.setAttribute('aria-label', acoes[rotulo]);
      mais.onclick = abrir;
      caixa.append(mais);
    }
    return caixa;
  }

  async function agirNaTriagem(formulario, id, acao, sucesso) {
    const dados = Object.fromEntries(new FormData(formulario));
    const empresa = estado.empresa;
    const botoes = [...formulario.querySelectorAll('button')];
    botoes.forEach(botao => { botao.disabled = true; });
    try {
      const { despesa } = await api('/despesas/' + encodeURIComponent(id) + '/' + acao, dados);
      if (empresa !== estado.empresa || estado.tela !== 'triagem') return;
      mensagem(sucesso);
      const item = formulario.closest('article');
      if (acao === 'classificar') {
        item.replaceWith(itemDaTriagem(despesa));
      } else if ($('paginacao').hidden && $('lista').childElementCount > 1) {
        item.remove();
      } else {
        await carregarTriagem();
      }
    } catch (e) { mensagem(e.message, true); }
    finally { botoes.forEach(botao => { botao.disabled = false; }); }
  }

  async function carregarTriagem() {
    const atual = ++estado.consulta;
    const lista = $('lista');
    lista.replaceChildren(criar('p', 'Carregando despesas…', 'ajuda lista-aviso'));
    $('paginacao').hidden = true;
    for (const filtro of ['pendentes', 'confirmadas', 'propaganda']) {
      $(filtro).setAttribute('aria-pressed', estado.filtro === filtro);
    }
    const q = new URLSearchParams({ estado: estado.filtro, pagina: estado.pagina });
    let dados;
    try { [dados] = await Promise.all([api('/despesas?' + q), carregarCategorias()]); }
    catch (e) {
      if (atual === estado.consulta) lista.replaceChildren(criar('p', e.message, 'erro lista-aviso'));
      return;
    }
    if (atual !== estado.consulta) return;
    if (!dados.despesas.length && estado.pagina > 0) {
      estado.pagina--;
      return carregarTriagem();
    }
    const vazio = {
      pendentes: 'Nenhuma despesa aguardando revisão.',
      confirmadas: 'Nenhuma despesa contabilizada.',
      propaganda: 'Nenhuma despesa marcada como propaganda.',
    }[estado.filtro];
    if (!dados.despesas.length) lista.replaceChildren(criar('p', vazio, 'ajuda lista-aviso'));
    else lista.replaceChildren(...dados.despesas.map(itemDaTriagem));
    $('paginacao').hidden = !estado.pagina && !dados.temMais;
    $('anterior').disabled = estado.pagina === 0;
    $('proxima').disabled = !dados.temMais;
  }

  for (const id of ['pendentes', 'confirmadas', 'propaganda']) {
    $(id).addEventListener('click', () => {
      estado.filtro = id;
      estado.pagina = 0;
      carregarTriagem();
    });
  }
  $('anterior').addEventListener('click', () => { estado.pagina--; carregarTriagem(); });
  $('proxima').addEventListener('click', () => { estado.pagina++; carregarTriagem(); });

  async function abrirRevisao(d, classe) {
    const empresa = estado.empresa;
    const contas = await api('/despesas/contas');
    if (empresa !== estado.empresa || estado.tela !== 'triagem' || $('revisar').open) return;
    estado.revisao = { id: d.id, classe };
    formRevisao.reset();
    erroForm(formRevisao);
    const opcoesConta = (select, itens) => opcoes(select, itens.map(c => ({ id: c.id, nome: c.codigo + ' · ' + c.nome })), 'Selecione');
    opcoesConta(formRevisao.elements.contaId, contas.despesas);
    opcoesConta(formRevisao.elements.contrapartidaId, contas.contrapartidas);
    $('resumo').textContent = [classe.nome, classe.local, estado.tipos.find(t => t.id === classe.tipoId)?.nome,
      estado.pastas.find(p => p.id === classe.pastaId)?.nome, dataBR(classe.data), classe.moeda + ' ' + classe.valor].filter(Boolean).join(' · ');
    $('comprovante-revisao').replaceChildren(...(d.arquivo_nome ? [linkComprovante(d)] : []));
    $('valor-brl').hidden = classe.moeda === 'BRL';
    formRevisao.elements.valorBRL.required = classe.moeda === 'USD';
    $('revisar').showModal();
  }

  formRevisao.addEventListener('submit', ev => {
    ev.preventDefault();
    erroForm(formRevisao);
    submeter(formRevisao, async () => {
      const dados = Object.fromEntries(new FormData(formRevisao));
      await api('/despesas/' + encodeURIComponent(estado.revisao.id) + '/confirmar', { ...dados, ...estado.revisao.classe });
      $('revisar').close();
      mensagem('Despesa contabilizada no razão.');
      await carregarTriagem();
    }, erro => erroForm(formRevisao, erro));
  });

  carregarSessao().catch(e => {
    if (!estado.usuario) exibirLogin();
    else mensagem(e.message, true);
  });
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/finance/despesas/sw.js').catch(() => {});
  }
})();
