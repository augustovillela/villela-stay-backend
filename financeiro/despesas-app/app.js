'use strict';
(() => {
  const $ = id => document.getElementById(id);
  const form = $('form-despesa');
  const atalho = new URLSearchParams(location.search);
  const dialogCodigo = $('codigo-fiscal');
  const formCodigo = $('form-codigo-fiscal');
  const videoCodigo = $('codigo-fiscal-video');
  const botaoConsultaCodigo = $('consultar-codigo-fiscal');
  let leitorCodigoCarregando;
  let sessaoCamera;
  let leituraFotoCodigo;
  let chaveParaCopiar = '';
  const formTipo = $('form-tipo');
  const formRevisao = $('form-revisao');
  const formPasta = $('form-pasta');
  const formLocal = $('form-local');
  const estado = {
    usuario: null, ultimoUsuario: '', empresa: '', podeLancar: false, podeCadastrar: false, tipos: [], pastas: [], locais: [], arquivo: null, enviando: false,
    chave: '', tela: atalho.get('tela') === 'relatorio' ? 'relatorio' : 'nova', triagemFoco: '', filtro: 'pendentes', pagina: 0, consulta: 0, revisao: null, cadastro: null,
  };
  const LIMITE = 8 * 1024 * 1024;

  function aviso(el, texto = '', erro = false) {
    el.textContent = texto;
    el.hidden = !texto;
    el.classList.toggle('erro', erro);
  }
  const mensagem = (texto, erro) => aviso($('mensagem'), texto, erro);
  const erroForm = (alvo, erro = '') => aviso(alvo.querySelector('.erro'), erro, true);

  async function api(caminho, corpo, { signal } = {}) {
    const headers = {};
    if (estado.empresa) headers['X-Empresa'] = estado.empresa;
    if (corpo !== undefined) headers['Content-Type'] = 'application/json';
    const resposta = await fetch('/finance/api' + caminho, {
      method: corpo === undefined ? 'GET' : 'POST', headers, credentials: 'same-origin', cache: 'no-store', signal,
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
    const empresaDoAtalho = atalho.get('empresa');
    estado.empresa = eu.empresas.some(e => e.id === empresaDoAtalho) ? empresaDoAtalho : eu.empresa.id;
    estado.podeLancar = !!eu.perfil?.permissoes.includes('lancar') && !eu.plano.bloqueiaEscrita;
    estado.podeCadastrar = !!eu.perfil?.permissoes.includes('cadastrar') && !eu.plano.bloqueiaEscrita;
    opcoes($('empresa'), eu.empresas, '', estado.empresa);
    $('empresa').disabled = eu.empresas.length < 2;
    $('inicio').hidden = $('login').hidden = true;
    $('aplicativo').hidden = $('sair').hidden = false;
    $('abrir-nova').hidden = !estado.podeLancar;
    $('abrir-tipo').hidden = $('abrir-local').hidden = !estado.podeCadastrar;
    if (!mesmoUsuario || contaAnterior !== estado.empresa) {
      estado.triagemFoco = '';
      limparDespesa();
      relatorio.filtros = null;
      relatorio.pagina = 0;
      consultaPrecos.filtros = null;
    }
    const tela = !estado.podeLancar && estado.tela === 'nova' ? 'triagem' : estado.tela;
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
      relatorio.filtros = null;
      relatorio.pagina = 0;
      exibirLogin();
    } catch (e) { mensagem(e.message, true); }
  });

  $('empresa').addEventListener('change', async ev => {
    const selecionada = ev.currentTarget.value;
    estado.empresa = selecionada;
    estado.triagemFoco = '';
    relatorio.filtros = null;
    relatorio.pagina = 0;
    consultaPrecos.filtros = null;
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
  function carregarLeitorCodigo() {
    if (!leitorCodigoCarregando) {
      leitorCodigoCarregando = new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = '/finance/despesas/leitor/zxing-0.2.1.js';
        script.onload = () => resolve(window.ZXingBrowser);
        script.onerror = () => { script.remove(); reject(new Error('Leitor de códigos indisponível.')); };
        document.head.append(script);
      }).catch(e => { leitorCodigoCarregando = null; throw e; });
    }
    return leitorCodigoCarregando;
  }

  async function leitorParaCodigo() {
    const { BrowserMultiFormatReader, BarcodeFormat } = await carregarLeitorCodigo();
    // O pacote para navegador não exporta DecodeHintType. TRY_HARDER é 3 na versão usada.
    const TRY_HARDER = 3;
    const leitor = new BrowserMultiFormatReader(new Map([[TRY_HARDER, true]]), { delayBetweenScanAttempts: 350 });
    leitor.possibleFormats = [BarcodeFormat.QR_CODE, BarcodeFormat.CODE_128];
    return leitor;
  }

  function pararCameraCodigo() {
    const anterior = sessaoCamera;
    sessaoCamera = null;
    clearTimeout(anterior?.dica);
    anterior?.controle?.stop();
    videoCodigo.hidden = true;
    $('codigo-fiscal-camera').disabled = false;
  }

  function apresentarCodigo(codigo) {
    pararCameraCodigo();
    formCodigo.elements.codigo.value = codigo;
    $('codigo-fiscal-portal').hidden = true;
    aviso($('codigo-fiscal-status'));
    aviso($('codigo-fiscal-camera-status'), 'Chave fiscal reconhecida. Toque em Consultar e enviar.');
    botaoConsultaCodigo.focus();
  }

  async function ativarCameraCodigo() {
    if (sessaoCamera || !dialogCodigo.open) return;
    const sessao = {};
    sessaoCamera = sessao;
    $('codigo-fiscal-camera').disabled = true;
    aviso($('codigo-fiscal-camera-status'), 'Abrindo a câmera…');
    try {
      const leitor = await leitorParaCodigo();
      if (sessao !== sessaoCamera) return;
      videoCodigo.hidden = false;
      const video = { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } };
      sessao.controle = await leitor.decodeFromConstraints({ audio: false, video },
        videoCodigo, (resultado, _erro, controle) => {
          if (!resultado || sessao !== sessaoCamera) return;
          sessao.controle = controle;
          const codigo = resultado.getText();
          if (!ChaveFiscal.identificar(codigo)) {
            aviso($('codigo-fiscal-camera-status'), 'Esse código não contém a chave da nota. Procure o QR Code fiscal ou o código de barras junto da chave de 44 dígitos.');
            return;
          }
          apresentarCodigo(codigo);
        });
      if (sessao !== sessaoCamera) { sessao.controle.stop(); return; }
      const trilha = videoCodigo.srcObject?.getVideoTracks()[0];
      if (trilha?.getCapabilities?.().focusMode?.includes('continuous')) {
        trilha.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(() => {});
      }
      aviso($('codigo-fiscal-camera-status'), 'Posicione o código inteiro e espere a câmera focar.');
      sessao.dica = setTimeout(() => {
        if (sessao === sessaoCamera) {
          aviso($('codigo-fiscal-camera-status'), 'Sem leitura ainda. Aproxime o código sem cortar as pontas ou use Ler código de uma foto.');
        }
      }, 12000);
    } catch {
      if (sessao !== sessaoCamera) return;
      pararCameraCodigo();
      aviso($('codigo-fiscal-camera-status'), 'Câmera indisponível. Leia o código de uma foto ou informe a chave de acesso.', true);
    }
  }

  $('abrir-codigo-fiscal').addEventListener('click', () => {
    if (estado.enviando) return;
    formCodigo.reset();
    chaveParaCopiar = '';
    $('codigo-fiscal-portal').hidden = true;
    aviso($('codigo-fiscal-status'));
    aviso($('codigo-fiscal-camera-status'));
    dialogCodigo.showModal();
    ativarCameraCodigo();
  });
  $('fechar-codigo-fiscal').addEventListener('click', () => dialogCodigo.close());
  $('codigo-fiscal-camera').addEventListener('click', ativarCameraCodigo);
  dialogCodigo.addEventListener('close', () => {
    leituraFotoCodigo = null;
    pararCameraCodigo();
  });
  dialogCodigo.addEventListener('cancel', e => { if (estado.enviando) e.preventDefault(); });
  window.addEventListener('pagehide', pararCameraCodigo);

  $('codigo-fiscal-foto').addEventListener('change', async e => {
    const foto = e.currentTarget.files[0];
    e.currentTarget.value = '';
    if (!foto) return;
    pararCameraCodigo();
    const leitura = {};
    leituraFotoCodigo = leitura;
    const ativa = () => dialogCodigo.open && leitura === leituraFotoCodigo && !estado.enviando;
    aviso($('codigo-fiscal-camera-status'), 'Lendo o código na foto…');
    const url = URL.createObjectURL(foto);
    let codigo = '';
    try {
      const leitor = await leitorParaCodigo();
      const lido = await leitor.decodeFromImageUrl(url);
      if (ChaveFiscal.identificar(lido.getText())) codigo = lido.getText();
    } catch {
      // Uma foto com as barras desfocadas ainda pode ter a chave de acesso legível.
    } finally { URL.revokeObjectURL(url); }
    if (!ativa()) return;
    if (!codigo) {
      aviso($('codigo-fiscal-camera-status'), 'Procurando a chave de 44 dígitos impressa na foto…');
      const resultado = await LeituraDeCupom.ler(foto);
      if (resultado?.texto && resultado.confianca >= 48) codigo = ChaveFiscal.extrairDoTexto(resultado.texto);
    }
    if (!ativa()) return;
    if (codigo) apresentarCodigo(codigo);
    else aviso($('codigo-fiscal-camera-status'), 'Não encontrei uma chave fiscal legível. Fotografe o código inteiro com os 44 dígitos impressos ou digite a chave abaixo.', true);
  });

  $('codigo-fiscal-pdf').addEventListener('change', e => {
    const pdf = e.currentTarget.files[0];
    e.currentTarget.value = '';
    if (!pdf) return;
    if (!pdf.size || pdf.size > LIMITE) {
      aviso($('codigo-fiscal-status'), 'Escolha um PDF de até 8 MB.', true);
      return;
    }
    dialogCodigo.close();
    definirArquivo(pdf);
    $('enviar-cupom').focus();
  });

  formCodigo.elements.codigo.addEventListener('input', () => {
    leituraFotoCodigo = null;
    $('codigo-fiscal-portal').hidden = true;
    aviso($('codigo-fiscal-status'));
  });
  $('codigo-fiscal-copiar').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(chaveParaCopiar);
      aviso($('codigo-fiscal-status'), 'Chave copiada.');
    } catch {
      formCodigo.elements.codigo.value = chaveParaCopiar;
      formCodigo.elements.codigo.select();
    }
  });

  function retornoConsultaCodigo(texto, erro = false) {
    const status = $('codigo-fiscal-status');
    status.textContent = texto;
    status.hidden = false;
    status.classList.toggle('erro', erro);
    if (texto && dialogCodigo.open) status.scrollIntoView({ block: 'nearest' });
  }

  async function consultarCodigoDoFormulario() {
    if (botaoConsultaCodigo.disabled) return;
    if (estado.enviando) {
      retornoConsultaCodigo('Há um envio em andamento. Aguarde para consultar a nota.');
      return;
    }
    const campo = formCodigo.elements.codigo;
    const codigo = campo.value.trim();
    if (!codigo) {
      retornoConsultaCodigo('Nenhum código lido ainda. Enquadre o código, leia de uma foto ou informe a chave de 44 dígitos.', true);
      return;
    }
    if (typeof ChaveFiscal === 'object' && !ChaveFiscal.identificar(codigo)) {
      retornoConsultaCodigo('A chave ou link não é válido. Confira os 44 dígitos impressos ou leia o QR Code fiscal.', true);
      return;
    }
    campo.blur();
    leituraFotoCodigo = null;
    pararCameraCodigo();
    $('codigo-fiscal-portal').hidden = true;
    retornoConsultaCodigo('Consultando a nota fiscal…');
    botaoConsultaCodigo.textContent = 'Consultando…';
    bloquearEnvio(true);
    const controles = [botaoConsultaCodigo, campo, $('fechar-codigo-fiscal'), $('codigo-fiscal-foto'), $('codigo-fiscal-camera')];
    controles.forEach(c => { c.disabled = true; });
    const rede = new AbortController();
    const prazo = setTimeout(() => rede.abort(), 16000);
    try {
      const { despesa, existente, consulta, chave } = await api('/despesas/codigo-fiscal', { codigo }, { signal: rede.signal });
      if (!despesa) {
        if (!consulta || !chave) throw new Error('O Finance não recebeu o resultado da consulta. Tente novamente.');
        chaveParaCopiar = chave;
        $('codigo-fiscal-consulta').href = consulta;
        $('codigo-fiscal-portal').hidden = false;
        retornoConsultaCodigo('Conclua a consulta no portal oficial para obter o PDF da nota.');
        return;
      }
      dialogCodigo.close();
      limparDespesa();
      await abrirDespesaEmGastos(despesa);
      mensagem(existente ? 'Esta nota já está cadastrada.' : 'Nota em Gastos mensais, disponível para conferência na triagem.');
    } catch (e) {
      const texto = rede.signal.aborted || e instanceof TypeError
        ? 'A consulta não respondeu. Confira a conexão e tente novamente.'
        : e.message;
      if (dialogCodigo.open) retornoConsultaCodigo(texto, true);
      else if (estado.usuario) mensagem(texto, true);
    } finally {
      clearTimeout(prazo);
      controles.forEach(c => { c.disabled = false; });
      botaoConsultaCodigo.textContent = 'Consultar e enviar';
      bloquearEnvio(false);
    }
  }

  botaoConsultaCodigo.addEventListener('click', consultarCodigoDoFormulario);
  formCodigo.addEventListener('submit', e => {
    e.preventDefault();
    consultarCodigoDoFormulario();
  });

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
    $('sair').disabled = $('abrir-codigo-fiscal').disabled = $('arquivo').disabled = $('camera').disabled = $('remover-arquivo').disabled = ativo;
    $('enviar-cupom').disabled = ativo || !estado.arquivo;
  }

  $('enviar-cupom').addEventListener('click', async () => {
    if (estado.enviando || !estado.arquivo) return;
    bloquearEnvio(true);
    const arquivo = estado.arquivo;
    mensagem('Lendo o comprovante…');
    try {
      estado.chave ||= crypto.randomUUID();
      const anexo = await codificarArquivo(arquivo);
      const ocr = arquivoPDF(arquivo) ? null : await LeituraDeCupom.ler(arquivo, {
        progresso: (parte, total) => mensagem('Lendo parte ' + parte + ' de ' + total + ' do comprovante…'),
      });
      mensagem('Enviando para triagem…');
      const { despesa } = await api('/despesas/cupom', { chave: estado.chave, arquivo: anexo, ocr });
      limparDespesa();
      await abrirDespesaEmGastos(despesa);
      mensagem(despesa.leitura === 'lida' ? 'Cupom em Gastos mensais. Confira os dados na triagem quando quiser.'
        : 'Cupom em Gastos mensais. Os dados que faltam podem ser preenchidos na triagem.');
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
        await abrirDespesaEmGastos(despesa);
        mensagem('Despesa de ' + despesa.local + ' registrada em Gastos mensais e disponível na triagem.');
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
    $('relatorio').hidden = tela !== 'relatorio';
    $('precos').hidden = tela !== 'precos';
    $('abrir-nova').setAttribute('aria-pressed', tela === 'nova');
    $('abrir-triagem').setAttribute('aria-pressed', tela === 'triagem');
    $('abrir-relatorio').setAttribute('aria-pressed', tela === 'relatorio');
    if (tela === 'triagem') return carregarTriagem();
    $('abrir-precos').setAttribute('aria-pressed', tela === 'precos');
    if (tela === 'relatorio') return mostrarRelatorio();
    if (tela === 'precos') return mostrarPrecos();
    const selecionada = $('tipo').value;
    const local = $('local-manual').value;
    await carregarCategorias();
    atualizarCategorias($('tipo'), selecionada);
    atualizarLocais($('local-manual'), local);
    if (!$('data').value) $('data').value = dataLocal();
  }

  for (const [id, tela] of [['abrir-nova', 'nova'], ['abrir-triagem', 'triagem'], ['abrir-relatorio', 'relatorio'], ['abrir-precos', 'precos']]) {
    $(id).addEventListener('click', () => {
      if (tela === 'triagem') estado.triagemFoco = '';
      mudarTela(tela).catch(e => mensagem(e.message, true));
    });
  }

  const moeda = (centavos, codigo) => new Intl.NumberFormat('pt-BR', {
    style: 'currency', currency: codigo,
  }).format(centavos / 100);
  function dataBR(data) {
    if (typeof data !== 'string') return '';
    const partes = /^(\d{4})-(\d{2})-(\d{2})(?:$|[T ])/.exec(data);
    return partes ? [partes[3], partes[2], partes[1]].join('/') : '';
  }
  const valorEmTexto = cents => cents == null ? '' :
    Math.floor(cents / 100) + ',' + String(cents % 100).padStart(2, '0');

  function criar(tag, texto, classe) {
    const el = document.createElement(tag);
    el.textContent = texto;
    if (classe) el.className = classe;
    return el;
  }

  function linkComprovante(d, visualizar = false) {
    const link = criar('a', visualizar ? 'Visualizar comprovante' : 'Baixar comprovante');
    const params = new URLSearchParams({ empresa: estado.empresa });
    if (visualizar) {
      params.set('visualizar', '1');
      link.target = '_blank';
      link.rel = 'noopener';
    }
    link.href = '/finance/api/despesas/' + encodeURIComponent(d.id) + '/arquivo?' + params;
    return link;
  }

  function linksComprovante(d) {
    const opcoes = criar('div', '', 'links-comprovante');
    if (d.arquivo_nome) opcoes.append(linkComprovante(d, true), linkComprovante(d));
    if (d.consulta_fiscal) {
      const link = criar('a', 'Consultar nota fiscal');
      link.href = d.consulta_fiscal;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      opcoes.append(link);
    }
    return opcoes;
  }

  function itemDaTriagem(d) {
    const item = criar('article', '', 'item');
    const detalhes = criar('div', '');
    detalhes.append(criar('strong', d.nome || d.arquivo_nome || 'Comprovante sem nome'));
    const info = [d.local !== d.nome && d.local, d.tipo, d.pasta, dataBR(d.data)].filter(Boolean).join(' · ');
    if (info) detalhes.append(criar('p', info, 'ajuda'));
    if (d.leitura !== 'manual' && !d.destino && !d.lote_id) {
      const rotulo = d.leitura === 'lida' ? 'Dados lidos do comprovante. Confira antes de processar.'
        : 'Dados não reconhecidos. Complete os campos na triagem.';
      detalhes.append(criar('p', rotulo, 'ajuda'));
    }
    if (d.arquivo_nome || d.consulta_fiscal) detalhes.append(linksComprovante(d));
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
    if (!d.destino) acoes.append(botaoItens(d));
    if (d.transacao_banco_id) acoes.append(criar('span', 'Conciliada com extrato', 'ajuda'));
    if (d.lote_id && d.arquivo_nome && !d.transacao_banco_id && estado.podeLancar) acoes.append(botaoConciliar(d));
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
    if (d.arquivo_nome) botoes.append(botaoConciliar(d, triagem));
    if (d.arquivo_mime === 'application/pdf' && d.leitura === 'ilegivel') {
      const reler = criar('button', 'Ler dados do PDF');
      reler.type = 'button';
      reler.onclick = () => relerNaTriagem(triagem, d.id, reler);
      botoes.append(reler);
    }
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

  async function relerNaTriagem(formulario, id, botao) {
    if (botao.disabled) return;
    const empresa = estado.empresa;
    const campos = [...formulario.elements].filter(c => !c.disabled);
    campos.forEach(c => { c.disabled = true; });
    mensagem('Lendo o PDF…');
    try {
      const { despesa } = await api('/despesas/' + encodeURIComponent(id) + '/reler-pdf', {});
      if (empresa !== estado.empresa || estado.tela !== 'triagem' || !formulario.isConnected) return;
      formulario.closest('article').replaceWith(itemDaTriagem(despesa));
      mensagem('Dados do PDF atualizados em Gastos mensais. Confira a despesa na triagem.');
    } catch (e) { mensagem(e.message, true); }
    finally { campos.forEach(c => { c.disabled = false; }); }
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
      if (acao !== 'classificar') estado.triagemFoco = '';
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
    $('triagem-todos').hidden = !estado.triagemFoco;
    for (const filtro of ['pendentes', 'confirmadas', 'propaganda']) {
      $(filtro).setAttribute('aria-pressed', estado.filtro === filtro);
    }
    if (estado.triagemFoco) {
      try {
        const { despesa } = await api('/despesas/' + encodeURIComponent(estado.triagemFoco) + '/itens');
        if (atual !== estado.consulta) return;
        estado.filtro = despesa.lote_id ? 'confirmadas' : 'pendentes';
        for (const filtro of ['pendentes', 'confirmadas', 'propaganda']) {
          $(filtro).setAttribute('aria-pressed', estado.filtro === filtro);
        }
        lista.replaceChildren(itemDaTriagem(despesa));
      } catch (e) {
        if (atual === estado.consulta) lista.replaceChildren(criar('p', e.message, 'erro lista-aviso'));
      }
      return;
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
      estado.triagemFoco = '';
      estado.filtro = id;
      estado.pagina = 0;
      carregarTriagem();
    });
  }
  $('triagem-todos').addEventListener('click', () => { estado.triagemFoco = ''; estado.pagina = 0; carregarTriagem(); });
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

  const formConciliar = $('form-conciliar-cupom');
  let conciliacaoCupom = null;

  function botaoConciliar(d, formulario) {
    const botao = criar('button', 'Conciliar com extrato');
    botao.type = 'button';
    botao.onclick = () => {
      if (formulario && !formulario.reportValidity()) return;
      const classe = formulario ? Object.fromEntries(new FormData(formulario)) : {};
      abrirConciliacao(d, classe);
    };
    return botao;
  }

  function abrirConciliacao(d, classe) {
    conciliacaoCupom = { despesa: d, empresa: estado.empresa, classe, saidas: [], busca: 0 };
    formConciliar.reset();
    erroForm(formConciliar);
    const nome = d.lote_id ? d.nome : classe.nome;
    const valor = d.lote_id ? moeda(d.valor_base_cents, 'BRL') : classe.moeda + ' ' + classe.valor;
    $('conciliar-resumo').textContent = [nome, valor].filter(Boolean).join(' · ');
    const converter = !d.lote_id && classe.moeda === 'USD';
    $('conciliar-reais').hidden = !converter;
    formConciliar.elements.valorBRL.required = converter;
    $('abrir-extrato').href = '/finance/app#extrato?' + new URLSearchParams({ empresa: estado.empresa });
    $('abrir-extrato').hidden = true;
    $('conciliar-aviso').textContent = converter ? 'Informe o valor em reais que saiu da conta bancária.' : '';
    atualizarSaidas([]);
    $('conciliar-cupom').showModal();
    if (!converter) buscarSaidas();
  }

  function atualizarSaidas(saidas, contas = []) {
    conciliacaoCupom.saidas = saidas;
    const select = formConciliar.elements.transacaoId;
    const temSaidas = saidas.length > 0;
    $('escolher-saida').hidden = !temSaidas;
    select.disabled = !temSaidas;
    const opcoesSaida = saidas.map(s => ({ id: s.id, nome: [s.banco, dataBR(s.data), moeda(s.valor_cents, 'BRL'),
      s.contraparte || s.descricao].filter(Boolean).join(' · ') }));
    opcoes(select, opcoesSaida, 'Selecione a saída');
    opcoes(formConciliar.elements.contaId, contas.map(c => ({ id: c.id, nome: c.codigo + ' · ' + c.nome })), 'Selecione');
    detalharSaida();
  }

  function detalharSaida() {
    const saida = conciliacaoCupom.saidas.find(s => s.id === formConciliar.elements.transacaoId.value);
    $('detalhe-saida').hidden = !saida;
    $('conta-da-saida').hidden = !saida?.precisaConta;
    formConciliar.elements.contaId.disabled = !saida?.precisaConta;
    formConciliar.querySelector('[type="submit"]').disabled = !saida;
    if (saida) $('detalhe-saida').textContent = saida.precisaConta
      ? 'Ao confirmar, a saída selecionada será usada no lançamento da despesa.'
      : 'Ao confirmar, o comprovante será associado ao lançamento existente.';
  }

  async function buscarSaidas() {
    const atual = conciliacaoCupom;
    const conversao = formConciliar.elements.valorBRL;
    if (conversao.required && !conversao.reportValidity()) return;
    const busca = ++atual.busca;
    const botao = $('buscar-saidas');
    botao.disabled = true;
    erroForm(formConciliar);
    atualizarSaidas([]);
    $('abrir-extrato').hidden = true;
    $('conciliar-aviso').textContent = 'Buscando no extrato…';
    const emReais = conversao.value;
    try {
      const caminho = '/despesas/' + encodeURIComponent(atual.despesa.id) + '/extrato/sugestoes';
      const { saidas, contas, temContas } = await api(caminho, { ...atual.classe, valorBRL: emReais });
      if (atual !== conciliacaoCupom || atual.empresa !== estado.empresa || atual.busca !== busca) return;
      atualizarSaidas(saidas, contas);
      $('abrir-extrato').hidden = !!saidas.length;
      $('conciliar-aviso').textContent = saidas.length ? 'Confira o estabelecimento e a data antes de escolher a saída.'
        : temContas ? 'Nenhuma saída compatível de mesmo valor foi encontrada perto da data do cupom.'
          : 'Cadastre ou importe uma conta do Mercado Pago ou do C6 na área de extratos.';
    } catch (e) {
      if (atual === conciliacaoCupom && atual.busca === busca) {
        $('conciliar-aviso').textContent = '';
        erroForm(formConciliar, e.message);
      }
    } finally {
      if (atual === conciliacaoCupom) botao.disabled = false;
    }
  }

  $('buscar-saidas').addEventListener('click', buscarSaidas);
  formConciliar.elements.transacaoId.addEventListener('change', detalharSaida);
  formConciliar.elements.valorBRL.addEventListener('input', () => {
    conciliacaoCupom.busca++;
    $('buscar-saidas').disabled = false;
    $('conciliar-aviso').textContent = '';
    atualizarSaidas([]);
  });
  formConciliar.addEventListener('submit', ev => {
    ev.preventDefault();
    const atual = conciliacaoCupom;
    erroForm(formConciliar);
    submeter(formConciliar, async () => {
      const dados = { ...atual.classe, ...Object.fromEntries(new FormData(formConciliar)) };
      await api('/despesas/' + encodeURIComponent(atual.despesa.id) + '/extrato/conciliar', dados);
      if (atual !== conciliacaoCupom || atual.empresa !== estado.empresa) return;
      $('conciliar-cupom').close();
      mensagem('Comprovante conciliado com a movimentação do extrato.');
      await carregarTriagem();
    }, e => erroForm(formConciliar, e));
  });

  const formRelatorio = $('form-relatorio');
  const formItens = $('form-itens');
  const relatorio = { lista: 'geral', pagina: 0, pedido: 0, filtros: null };
  let editorItens = null;

  function botaoItens(d) {
    const quantidade = d.quantidade_itens;
    const texto = quantidade === 1 ? '1 item' : quantidade ? quantidade + ' itens' : 'Itens do cupom';
    const botao = criar('button', texto);
    botao.type = 'button';
    botao.onclick = () => abrirItens(d.id, botao).catch(e => mensagem(e.message, true));
    return botao;
  }

  function filtrosPadrao() {
    return { mes: dataLocal().slice(0, 7), tipo: '', local: '', produto: '' };
  }

  function abrirDespesaEmGastos(despesa) {
    relatorio.lista = 'geral';
    relatorio.pagina = 0;
    relatorio.filtros = { ...filtrosPadrao(), mes: (despesa.data_gasto || dataLocal()).slice(0, 7) };
    return mudarTela('relatorio');
  }

  function atualizarOpcoesRelatorio(locais) {
    const categoria = $('categoria-relatorio');
    const local = $('local-relatorio');
    const filtros = relatorio.filtros;
    opcoes(categoria, [{ id: '', nome: 'Todas' }, ...estado.tipos], '', filtros.tipo);
    const nomes = [...new Set([...locais, ...estado.locais.map(l => l.nome), filtros.local].filter(Boolean))];
    nomes.sort((a, b) => a.localeCompare(b, 'pt-BR'));
    opcoes(local, [{ id: '', nome: 'Todos' }, ...nomes.map(nome => ({ id: nome, nome }))], '', filtros.local);
  }

  async function mostrarRelatorio() {
    if (!relatorio.filtros) relatorio.filtros = filtrosPadrao();
    const { filtros, lista, pagina } = relatorio;
    const leitura = ++relatorio.pedido;
    $('mes-relatorio').value = filtros.mes;
    formRelatorio.elements.produto.value = filtros.produto;
    $('filtro-produto').hidden = lista === 'geral';
    $('relatorio-geral').setAttribute('aria-pressed', lista === 'geral');
    $('relatorio-itens').setAttribute('aria-pressed', lista === 'itens');
    $('aviso-relatorio').textContent = lista === 'geral'
      ? 'Inclui despesas pendentes e contabilizadas. Gastos sem valor ou moeda ficam visíveis e aguardam os dados para entrar na soma.'
      : 'Inclui itens de cupons pendentes e contabilizados. Os valores com moeda identificada entram na soma.';
    const registros = $('lista-relatorio');
    registros.replaceChildren(criar('p', 'Carregando…', 'ajuda lista-aviso'));
    $('totais-relatorio').replaceChildren();
    $('conferencia-relatorio').hidden = true;
    $('conferencia-relatorio').replaceChildren();
    $('paginacao-relatorio').hidden = true;
    const parametros = new URLSearchParams({ ...filtros, lista, pagina });
    try {
      const [dados] = await Promise.all([api('/despesas/relatorio?' + parametros), carregarCategorias()]);
      if (leitura !== relatorio.pedido || estado.tela !== 'relatorio') return;
      const vazio = lista === 'geral' ? 'Nenhuma despesa nesse período e nesses filtros.'
        : 'Nenhum item encontrado nesse período e nesses filtros.';
      const registrosValidos = dados.registros.filter(r => r && typeof r === 'object');
      const linhas = registrosValidos.length ? registrosValidos.map(r => linhaRelatorio(r, lista))
        : [criar('p', vazio, 'ajuda lista-aviso')];
      registros.replaceChildren(...linhas);

      atualizarOpcoesRelatorio(dados.locais);
      const totais = dados.totais.map(t => {
        const unidade = lista === 'itens'
          ? (t.quantidade === 1 ? 'item' : 'itens') : (t.quantidade === 1 ? 'despesa' : 'despesas');
        return criar('p', valorNoRelatorio(t.valor_cents, t.moeda) + ' · ' + t.quantidade + ' ' + unidade);
      });
      const medidas = (dados.medidas || []).map(r => quantidadeDoItem.format(r.quantidade_mil / 1000) + ' ' + rotuloUnidade(r.unidade));
      if (medidas.length) totais.push(criar('p', 'Quantidade registrada · ' + medidas.join(' · '), 'ajuda'));
      $('totais-relatorio').replaceChildren(...totais);
      mostrarConferencia(dados.conferencia);
      $('paginacao-relatorio').hidden = !pagina && !dados.temMais;
      $('anterior-relatorio').disabled = pagina === 0;
      $('proxima-relatorio').disabled = !dados.temMais;
    } catch (e) {
      if (leitura !== relatorio.pedido || estado.tela !== 'relatorio') return;
      const aviso = criar('p', e.message || 'Não foi possível exibir as despesas. Tente consultar novamente.', 'erro lista-aviso');
      aviso.setAttribute('role', 'alert');
      if (!registros.querySelector('article')) registros.replaceChildren(aviso);
      else registros.append(aviso);
    }
  }

  function mostrarConferencia(conferencia) {
    if (!conferencia?.diferencas.length) return;
    const lugar = $('conferencia-relatorio');
    const painel = criar('details', '', 'conferencia-cupom');
    painel.open = true;
    painel.append(criar('summary', 'Conferir diferença entre cupons e itens'));
    const resumo = criar('div', '');
    for (const t of conferencia.totais) {
      const desconto = t.desconto_cents || 0;
      const acrescimo = t.acrescimo_cents || 0;
      const ajustado = t.itens_cents - desconto + acrescimo;
      const diferenca = t.cupons_cents - ajustado;
      resumo.append(criar('p', ['Cupons ' + moeda(t.cupons_cents, t.moeda), 'Itens ' + moeda(t.itens_cents, t.moeda),
        desconto && 'Descontos ' + moeda(desconto, t.moeda), acrescimo && 'Acréscimos ' + moeda(acrescimo, t.moeda),
        'Diferença ' + moeda(Math.abs(diferenca), t.moeda)].filter(Boolean).join(' · '), 'ajuda'));
    }
    resumo.append(criar('p', 'A comparação usa cupons com total informado. Descontos, acréscimos e itens ainda não registrados podem gerar diferença.', 'ajuda'));
    for (const c of conferencia.diferencas) {
      const linha = criar('article', '', 'item item-resumo');
      const info = criar('div', '');
      info.append(criar('strong', c.nome || c.local || 'Comprovante'),
        criar('p', [dataBR(c.data_gasto), 'Cupom ' + moeda(c.valor_cents, c.moeda),
          'Itens ' + moeda(c.itens_cents, c.moeda),
          c.desconto_cents && 'Desconto ' + moeda(c.desconto_cents, c.moeda),
          c.acrescimo_cents && 'Acréscimo ' + moeda(c.acrescimo_cents, c.moeda)].filter(Boolean).join(' · '), 'ajuda'));
      const diferenca = c.valor_cents - (c.ajustado_cents ?? c.itens_cents);
      if (diferenca) info.append(criar('p', 'Diferença a conferir ' + moeda(Math.abs(diferenca), c.moeda), 'ajuda'));
      const botao = criar('button', 'Conferir itens');
      botao.type = 'button';
      botao.onclick = () => abrirItens(c.id, botao).catch(e => mensagem(e.message, true));
      const acoes = criar('div', '', 'acoes');
      acoes.append(botao);
      if (c.arquivo_nome || c.consulta_fiscal) acoes.append(linksComprovante(c));
      linha.append(info, acoes);
      resumo.append(linha);
    }
    if (conferencia.temMais) resumo.append(criar('p', 'Aplique um filtro para encontrar outros cupons com diferença.', 'ajuda'));
    painel.append(resumo);
    lugar.replaceChildren(painel);
    lugar.hidden = false;
  }

  function valorNoRelatorio(cents, codigo) {
    if (cents == null || !Number.isFinite(Number(cents))) return 'Valor pendente';
    const normalizado = typeof codigo === 'string' ? codigo.trim().toUpperCase() : '';
    if (normalizado === 'BRL' || normalizado === 'USD') return moeda(Number(cents), normalizado);
    return valorEmTexto(Number(cents)) + ' · sem moeda';
  }

  const quantidadeDoItem = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 3 });

  function medidaNaLista(r) {
    if (!r.quantidade_mil || !r.unidade) return 'Quantidade pendente';
    const quantidade = r.quantidade_mil / 1000;
    const unidade = rotuloUnidade(r.unidade);
    const preco = r.moeda && r.produto_cents != null ? valorNoRelatorio(r.produto_cents / quantidade, r.moeda) : '';
    return quantidadeDoItem.format(quantidade) + ' ' + unidade + (preco ? ' · ' + preco + '/' + unidade : '');
  }

  function linhaRelatorio(r, lista) {
    const item = criar('article', '', 'item item-resumo');
    const detalhe = criar('div', '');
    const nome = lista === 'itens' ? r.produto : r.nome || r.arquivo_nome || 'Despesa sem nome';
    const dataEnvio = dataBR(r.data_gasto);
    const data = dataBR(r.data) || (dataEnvio ? 'Enviado em ' + dataEnvio : 'Data pendente');
    const status = { pendente: 'Triagem pendente', contabilizada: 'Contabilizada', estornada: 'Estornada no razão' };
    detalhe.append(criar('strong', nome), criar('p', [r.local, r.tipo, data, status[r.estado_contabil]].filter(Boolean).join(' · '), 'ajuda'));
    if (lista === 'itens') {
      detalhe.append(criar('p', medidaNaLista(r), 'ajuda'));
      if (r.valor_incerto) detalhe.append(criar('p', 'Valor desse item a conferir na foto', 'ajuda'));
    }
    const valores = criar('div', '', 'acoes');
    if (r.arquivo_nome || r.consulta_fiscal) valores.append(linksComprovante(r));
    const cents = lista === 'itens' ? r.produto_cents : r.valor_cents;
    valores.append(criar('span', valorNoRelatorio(cents, r.moeda), 'valor'));
    valores.append(botaoItens(r));
    if (r.estado_contabil === 'pendente') {
      const revisar = criar('button', 'Abrir na triagem');
      revisar.type = 'button';
      revisar.onclick = () => {
        estado.triagemFoco = r.id;
        estado.filtro = 'pendentes';
        mudarTela('triagem').catch(e => mensagem(e.message, true));
      };
      valores.append(revisar);
    }
    item.append(detalhe, valores);
    return item;
  }

  formRelatorio.addEventListener('submit', ev => {
    ev.preventDefault();
    relatorio.filtros = Object.fromEntries(new FormData(formRelatorio));
    relatorio.pagina = 0;
    mostrarRelatorio();
  });
  for (const lista of ['geral', 'itens']) {
    $('relatorio-' + lista).addEventListener('click', () => {
      relatorio.lista = lista;
      relatorio.filtros = Object.fromEntries(new FormData(formRelatorio));
      relatorio.pagina = 0;
      mostrarRelatorio();
    });
  }
  $('anterior-relatorio').addEventListener('click', () => { relatorio.pagina--; mostrarRelatorio(); });
  $('proxima-relatorio').addEventListener('click', () => { relatorio.pagina++; mostrarRelatorio(); });

  async function abrirItens(id, botao) {
    if ($('itens-cupom').open) return;
    const empresa = estado.empresa;
    const { despesa, itens } = await api('/despesas/' + encodeURIComponent(id) + '/itens');
    if (empresa !== estado.empresa || $('itens-cupom').open) return;
    editorItens = { despesa, botao };
    preencherAjustes(despesa);
    const total = despesa.valor_cents == null ? '' : despesa.moeda
      ? moeda(despesa.valor_cents, despesa.moeda) : valorEmTexto(despesa.valor_cents);
    $('descricao-itens').textContent = [despesa.nome, despesa.local, dataBR(despesa.data), total].filter(Boolean).join(' · ');
    $('itens-comprovante').hidden = !despesa.arquivo_nome && !despesa.consulta_fiscal;
    $('itens-comprovante').replaceChildren(linksComprovante(despesa));
    $('grupos-itens').replaceChildren(...estado.tipos.map(t => new Option(t.nome)));
    $('ler-itens').hidden = !estado.podeLancar || !despesa.arquivo_nome;
    $('ler-itens').textContent = despesa.arquivo_mime === 'application/pdf' ? 'Ler itens do PDF' : 'Ler itens da foto';
    $('adicionar-item').hidden = !estado.podeLancar;
    formItens.querySelector('[type="submit"]').hidden = !estado.podeLancar;
    formItens.elements.desconto.readOnly = !estado.podeLancar;
    formItens.elements.acrescimo.readOnly = !estado.podeLancar;
    erroForm(formItens);
    mostrarLinhasItens(itens);
    $('itens-cupom').showModal();
  }

  function mostrarLinhasItens(itens) {
    $('linhas-itens').replaceChildren();
    for (const item of itens) adicionarLinhaItem(item);
    mostrarSomaItens();
  }

  function adicionarLinhaItem(item = {}) {
    const linha = criar('div', '', 'linha-produto');
    const nome = campoEditavel('Produto', 'produto', item.nome || '');
    const valor = campoEditavel('Valor do item', 'valor', valorEmTexto(item.valor_cents));
    nome.querySelector('input').maxLength = 160;
    valor.querySelector('input').inputMode = 'decimal';
    linha.append(nome, valor);
    const medidas = criar('div', '', 'medidas-produto');
    const qtd = campoEditavel('Quantidade', 'quantidade', item.quantidade_mil == null ? '' : String(item.quantidade_mil / 1000).replace('.', ','));
    qtd.querySelector('input').required = false;
    qtd.querySelector('input').inputMode = 'decimal';
    const unidadeLabel = criar('label', 'Unidade');
    const unidade = document.createElement('select');
    unidade.name = 'unidade';
    opcoes(unidade, [
      { id: '', nome: 'Selecione' }, { id: 'UN', nome: 'un' }, { id: 'KG', nome: 'kg' },
      { id: 'G', nome: 'g' }, { id: 'L', nome: 'L' }, { id: 'ML', nome: 'mL' },
    ], '', item.unidade || '');
    unidadeLabel.append(unidade);
    const grupo = campoEditavel('Grupo do produto', 'grupo', item.grupo || '');
    grupo.querySelector('input').required = false;
    grupo.querySelector('input').maxLength = 80;
    grupo.querySelector('input').setAttribute('list', 'grupos-itens');
    grupo.querySelector('input').placeholder = 'Categoria do cupom';
    medidas.append(qtd, unidadeLabel, grupo);
    if (estado.podeLancar) {
      const remover = criar('button', '×');
      remover.type = 'button';
      remover.setAttribute('aria-label', 'Remover item');
      remover.onclick = () => { linha.remove(); mostrarSomaItens(); };
      linha.append(remover);
    } else {
      for (const input of linha.querySelectorAll('input')) input.readOnly = true;
      for (const input of medidas.querySelectorAll('input')) input.readOnly = true;
      unidade.disabled = true;
    }
    linha.append(medidas);
    if (item.valor_incerto) linha.append(criar('p', 'Confira o valor dessa linha na foto.', 'ajuda alerta-produto'));
    $('linhas-itens').append(linha);
    return nome.querySelector('input');
  }

  function preencherAjustes(ajustes) {
    formItens.elements.desconto.value = ajustes.desconto_cents ? valorEmTexto(ajustes.desconto_cents) : '';
    formItens.elements.acrescimo.value = ajustes.acrescimo_cents ? valorEmTexto(ajustes.acrescimo_cents) : '';
  }

  function mostrarSomaItens() {
    const valores = [...$('linhas-itens').querySelectorAll('input[name="valor"]')];
    if (!valores.length) { $('soma-itens').textContent = 'Nenhum item registrado neste comprovante.'; return; }
    const campos = [...valores, formItens.elements.desconto, formItens.elements.acrescimo];
    if (campos.some(c => c.value.trim() && !/^\d+(?:[,.]\d{1,2})?$/.test(c.value.trim()))) {
      $('soma-itens').textContent = '';
      return;
    }
    const emCentavos = campo => {
      const [inteiro, decimal = ''] = campo.value.trim().split(/[,.]/);
      return Number(inteiro) * 100 + Number(decimal.padEnd(2, '0'));
    };
    const total = valores.reduce((soma, campo) => soma + emCentavos(campo), 0);
    const desconto = emCentavos(formItens.elements.desconto);
    const acrescimo = emCentavos(formItens.elements.acrescimo);
    const ajustado = total - desconto + acrescimo;
    const d = editorItens.despesa;
    const formatar = cents => d.moeda ? moeda(cents, d.moeda) : valorEmTexto(cents);
    $('soma-itens').textContent = [
      'Soma dos itens ' + formatar(total),
      desconto || acrescimo ? 'Com ajustes ' + formatar(ajustado) : '',
      d.valor_cents != null && ajustado !== d.valor_cents ? 'Diferença a conferir ' + formatar(Math.abs(d.valor_cents - ajustado)) : '',
    ].filter(Boolean).join(' · ');
  }

  $('adicionar-item').addEventListener('click', () => adicionarLinhaItem().focus());
  formItens.addEventListener('input', mostrarSomaItens);

  $('ler-itens').addEventListener('click', async () => {
    const atual = editorItens;
    if ($('linhas-itens').childElementCount && !window.confirm('Substituir os itens e ajustes que estão na tela pelas sugestões do comprovante?')) return;
    const botao = $('ler-itens');
    botao.disabled = true;
    const salvar = formItens.querySelector('[type="submit"]');
    salvar.disabled = true;
    erroForm(formItens);
    $('soma-itens').textContent = 'Lendo o comprovante…';
    try {
      const id = encodeURIComponent(atual.despesa.id);
      const ocr = atual.despesa.arquivo_mime === 'application/pdf' ? null : await lerFotoDosItens(id, atual);
      const { itens, ajustes } = await api('/despesas/' + id + '/itens/sugerir', { ocr });
      if (atual !== editorItens || !$('itens-cupom').open) return;
      if (!itens.length) throw new Error('Nenhum item foi identificado. Você pode adicioná-los manualmente.');
      if (ajustes) preencherAjustes(ajustes);
      mostrarLinhasItens(itens);
    } catch (e) {
      if (atual === editorItens) { mostrarSomaItens(); erroForm(formItens, e.message); }
    } finally {
      botao.disabled = false;
      salvar.disabled = false;
    }
  });

  async function lerFotoDosItens(id, atual) {
    const resposta = await fetch('/finance/api/despesas/' + id + '/arquivo', {
      headers: { 'X-Empresa': estado.empresa }, credentials: 'same-origin', cache: 'no-store',
    });
    if (!resposta.ok) throw new Error('Não foi possível abrir o comprovante.');
    const ocr = await LeituraDeCupom.ler(await resposta.blob(), {
      detalhar: true,
      progresso: (parte, total) => {
        if (atual === editorItens && $('itens-cupom').open) $('soma-itens').textContent = 'Lendo parte ' + parte + ' de ' + total + ' da foto…';
      },
    });
    if (!ocr) throw new Error('A foto não pôde ser lida. Você pode adicionar os itens manualmente.');
    return ocr;
  }

  formItens.addEventListener('submit', ev => {
    ev.preventDefault();
    if (!estado.podeLancar) return;
    const atual = editorItens;
    erroForm(formItens);
    submeter(formItens, async () => {
      const itens = [...$('linhas-itens').querySelectorAll('.linha-produto')].map(linha => ({
        nome: linha.querySelector('input[name="produto"]').value,
        valor: linha.querySelector('input[name="valor"]').value,
        quantidade: linha.querySelector('input[name="quantidade"]').value,
        grupo: linha.querySelector('input[name="grupo"]').value,
        unidade: linha.querySelector('select[name="unidade"]').value,
      }));
      const { despesa } = await api('/despesas/' + encodeURIComponent(atual.despesa.id) + '/itens', {
        versao: atual.despesa.itens_versao, itens,
        desconto: formItens.elements.desconto.value,
        acrescimo: formItens.elements.acrescimo.value,
      });
      if (atual !== editorItens) return;
      $('itens-cupom').close();
      mensagem('Itens do cupom salvos.');
      if (estado.tela === 'relatorio' && relatorio.lista === 'itens') await mostrarRelatorio();
      else atual.botao.textContent = despesa.quantidade_itens === 1 ? '1 item'
        : despesa.quantidade_itens ? despesa.quantidade_itens + ' itens' : 'Itens do cupom';
    }, e => erroForm(formItens, e));
  });

const formPrecos = $('form-precos');
  const consultaPrecos = { filtros: null, pedido: 0 };

  function mesesPadrao() {
    const hoje = new Date();
    const anterior = new Date(hoje.getFullYear(), hoje.getMonth() - 1, 1);
    const inicio = anterior.getFullYear() + '-' + String(anterior.getMonth() + 1).padStart(2, '0');
    return { inicio, fim: dataLocal().slice(0, 7), produto: '', grupo: '' };
  }

  const formatoVariacao = new Intl.NumberFormat('pt-BR', {
    style: 'percent', maximumFractionDigits: 2, signDisplay: 'exceptZero',
  });
  const percentual = valor => valor == null ? 'Dados insuficientes' : formatoVariacao.format(valor / 100);
  const mesBR = mes => mes.slice(5, 7) + '/' + mes.slice(0, 4);
  const rotuloUnidade = u => ({ UN: 'un', KG: 'kg', L: 'L' }[u] || u);

  function resultadoPrecos(titulo) {
    const secao = criar('section', '', 'preco-resultado');
    secao.append(criar('h3', titulo));
    return secao;
  }

  function grupoDoMes(r) {
    const item = criar('article', '', 'item item-resumo');
    const descricao = criar('div', '');
    descricao.append(criar('strong', r.nome + ' · ' + r.moeda),
      criar('p', r.comparados + ' de ' + r.produtosBase + ' produtos da base com comparação', 'ajuda'));
    item.append(descricao, criar('strong', percentual(r.variacao)));
    return item;
  }

  function precoDoProduto(r) {
    const item = criar('article', '', 'item item-resumo');
    const descricao = criar('div', '');
    const unidade = rotuloUnidade(r.unidade);
    const dinheiro = v => v == null ? 'Sem compra' : moeda(v, r.moeda) + '/' + unidade;
    descricao.append(criar('strong', r.nome),
      criar('p', r.grupo + ' · ' + mesBR(r.mes) + ' · ' + r.moeda, 'ajuda'),
      criar('p', 'Base ' + dinheiro(r.precoBase) + ' · Mês ' + dinheiro(r.precoAtual), 'ajuda'));
    item.append(descricao, criar('strong', percentual(r.variacao)));
    return item;
  }

  async function mostrarPrecos() {
    consultaPrecos.filtros ||= mesesPadrao();
    const filtros = consultaPrecos.filtros;
    const atual = ++consultaPrecos.pedido;
    formPrecos.elements.inicio.value = filtros.inicio;
    formPrecos.elements.fim.value = filtros.fim;
    formPrecos.elements.produto.value = filtros.produto;
    const serie = $('serie-precos');
    const produtos = $('produtos-precos');
    produtos.replaceChildren();
    serie.replaceChildren(criar('p', 'Comparando os preços…', 'ajuda lista-aviso'));
    let dados;
    try { dados = await api('/despesas/cesta?' + new URLSearchParams(filtros)); }
    catch (e) {
      if (atual === consultaPrecos.pedido) serie.replaceChildren(criar('p', e.message, 'erro lista-aviso'));
      return;
    }
    if (atual !== consultaPrecos.pedido || estado.tela !== 'precos') return;
    const grupos = [{ id: '', nome: 'Todos' }, ...dados.grupos.map(g => ({ id: g, nome: g }))];
    if (filtros.grupo && !dados.grupos.includes(filtros.grupo)) grupos.push({ id: filtros.grupo, nome: filtros.grupo });
    opcoes($('grupo-precos'), grupos, '', filtros.grupo);
    const resumo = resultadoPrecos('Comparação por mês e grupo');
    const meses = [...new Set(dados.serie.map(r => r.mes))].reverse();
    for (const mes of meses) {
      const linhas = dados.serie.filter(r => r.mes === mes);
      const detalhes = criar('details', '', 'preco-resultado');
      detalhes.open = mes === filtros.fim;
      detalhes.append(criar('summary', mesBR(mes) + (mes === filtros.inicio ? ' · base' : '')),
        ...linhas.map(grupoDoMes));
      resumo.append(detalhes);
    }
    if (!meses.length) {
      resumo.append(criar('p', 'Nenhum item com quantidade registrada nos meses selecionados.', 'ajuda'));
    } else if (!dados.serie.some(r => r.mes !== filtros.inicio && r.comparados > 0)) {
      resumo.append(criar('p', 'Para medir a variação, o mesmo produto precisa ter preço e quantidade no mês-base e em outro mês.', 'ajuda'));
    }
    serie.replaceChildren(resumo);
    if (dados.precos.length) {
      const tabela = resultadoPrecos('Preço por produto');
      tabela.append(...dados.precos.map(precoDoProduto));
      produtos.replaceChildren(tabela);
    }
  }

  formPrecos.addEventListener('submit', ev => {
    ev.preventDefault();
    consultaPrecos.filtros = Object.fromEntries(new FormData(formPrecos));
    mostrarPrecos();
  });

  carregarSessao().catch(e => {
    if (!estado.usuario) exibirLogin();
    else mensagem(e.message, true);
  });
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/finance/despesas/sw.js').catch(() => {});
  }
})();
