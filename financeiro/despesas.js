'use strict';
const { transacao } = require('./db');
const tenancy = require('./tenancy');
const repo = require('./repo');
const dinheiro = require('./dinheiro');
const auditoria = require('./auditoria');
const ledger = require('./ledger');
const entitlements = require('./entitlements');
const { normalizarMedida } = require('./medidas-cupom');
const { calcularCesta } = require('./cesta-precos');
const { dataValida, lerCamposDoCupom, lerDetalhesDoCupom, chaveProduto } = require('./cupom-ocr');

const LIMITE_ARQUIVO = 8 * 1024 * 1024;
const BASE = '/finance/api/despesas';
const { identificarCodigo, consultarCodigo } = require('./codigo-fiscal');
const PDF = 'application/pdf';

function falhar(message, status = 400) {
  throw Object.assign(new Error(message), { status });
}

function texto(valor, limite, campo) {
  const limpo = typeof valor === 'string' ? valor.trim() : '';
  if (!limpo || limpo.length > limite) falhar('Informe ' + campo + ' (até ' + limite + ' caracteres).');
  return limpo;
}

function valorMonetario(valor, campo, { aceitaZero = false } = {}) {
  const numero = typeof valor === 'string' ? valor.trim() : '';
  if (!/^(?:\d+|\d{1,3}(?:\.\d{3})+|\d{1,3}(?:,\d{3})+|\d{1,3}(?:\.\d{3})+,\d{1,2}|\d{1,3}(?:,\d{3})+\.\d{1,2}|\d+[,.]\d{1,2})$/.test(numero) || numero.length > 26) {
    falhar('Informe ' + campo + ' com até duas casas decimais.');
  }
  const centavos = dinheiro.paraCentavos(numero, campo);
  if (!aceitaZero && centavos === 0) falhar('Informe ' + campo + ' maior que zero.');
  return centavos;
}

function tipoArquivo(buffer) {
  if (buffer.subarray(0, 3).equals(Buffer.from([255, 216, 255]))) return 'image/jpeg';
  if (buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return 'image/png';
  if (buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  if (buffer.toString('ascii', 0, 5) === '%PDF-') return 'application/pdf';
  if (buffer.toString('ascii', 4, 8) === 'ftyp') {
    const marca = buffer.toString('ascii', 8, 12);
    if (['heic', 'heix', 'hevc', 'hevx'].includes(marca)) return 'image/heic';
    if (['mif1', 'msf1'].includes(marca)) return 'image/heif';
  }
  falhar('Anexe uma foto JPEG, PNG, WebP, HEIC/HEIF ou um documento PDF.');
}

function lerArquivo(a) {
  if (!a) return { arquivoNome: '', mime: '', arquivo: null };
  const { base64 } = a;
  if (typeof base64 !== 'string' || base64.length > Math.ceil(LIMITE_ARQUIVO / 3) * 4) {
    falhar('O comprovante pode ter até 8 MB.');
  }
  const arquivo = Buffer.from(base64, 'base64');
  if (!arquivo.length || arquivo.length > LIMITE_ARQUIVO || arquivo.toString('base64') !== base64) {
    falhar('Selecione um comprovante válido de até 8 MB.');
  }
  const mime = tipoArquivo(arquivo);
  const nome = texto(a.nome, 180, 'o nome do comprovante').replace(/[/\\\x00-\x1f\x7f]/g, '_');
  return { arquivoNome: nome, mime, arquivo };
}

function criarTipo(nomeRecebido) {
  const nome = texto(nomeRecebido, 80, 'o nome do tipo').replace(/\s+/g, ' ');
  const chave = nome.normalize('NFC').toLocaleLowerCase('pt-BR');
  return repo.gravarTipoDespesa(nome, chave);
}

const chaveLocal = nome => nome.normalize('NFC').toLocaleLowerCase('pt-BR');
function criarLocal(nomeRecebido) {
  const nome = texto(nomeRecebido, 180, 'o nome do local').replace(/\s+/g, ' ');
  return repo.gravarLocalDespesa(nome, chaveLocal(nome));
}

function criarPasta(d) {
  if (!repo.tiposDespesa().some(t => t.id === d.tipoId)) falhar('Selecione a categoria da nova pasta.');
  const nome = texto(d.nome, 80, 'o nome da pasta').replace(/\s+/g, ' ');
  return repo.gravarPastaDespesa(d.tipoId, nome, nome.normalize('NFC').toLocaleLowerCase('pt-BR'));
}

function dadosDespesa(d, anterior = {}, completo = true) {
  function campo(chave, valorAnterior, limite, rotulo) {
    const v = d[chave] ?? valorAnterior ?? '';
    if (!completo && typeof v === 'string' && !v.trim()) return '';
    return texto(v, limite, rotulo);
  }
  const nome = campo('nome', anterior.nome, 180, 'o nome da despesa');
  const local = campo('local', anterior.local, 180, 'o local da despesa');
  const data = campo('data', anterior.data, 10, 'a data da despesa');
  if (data && !dataValida(data)) falhar('Informe uma data de despesa válida.');
  const moeda = campo('moeda', anterior.moeda, 3, 'a moeda');
  if (moeda && moeda !== 'BRL' && moeda !== 'USD') falhar('Selecione real ou dólar.');
  const valorOriginal = d.valor === undefined ? anterior.valor_cents ?? null
    : !completo && typeof d.valor === 'string' && !d.valor.trim() ? null : valorMonetario(d.valor, 'o valor da despesa');
  if (completo && !valorOriginal) falhar('Informe o valor da despesa maior que zero.');

  const tipo = (d.tipoId ?? anterior.tipo_id) || null;
  if ((completo || tipo) && !repo.tiposDespesa().some(t => t.id === tipo)) falhar('Selecione uma categoria desta empresa.');
  const pasta = (d.pastaId ?? anterior.pasta_id) || null;
  if (pasta && !repo.pastasDespesa().some(p => p.id === pasta && p.tipo_id === tipo)) {
    falhar('Escolha uma pasta que pertença à categoria selecionada.');
  }
  return { nome, local, data, moeda, valorOriginal, tipo, pasta };
}

async function lerComprovante(ocr, mime, arquivo, totalConhecido) {
  const pdf = mime === PDF ? await require('./cupom-pdf').lerCupomPdf(arquivo) : null;
  const resultado = analisarComprovante(pdf?.ocr ?? ocr, pdf?.itens, totalConhecido);
  if (mime === PDF && !ocr && resultado.dados.valor == null && !resultado.dados.data && !resultado.itens.length) {
    return { dados: lerCamposDoCupom(null, []), itens: [], ajustes: {} };
  }
  return resultado;
}

function analisarComprovante(leitura, itensEstruturados, totalConhecido) {
  const dados = lerCamposDoCupom(leitura, repo.tiposDespesa());
  if (dados.local) {
    const conhecido = repo.locaisDespesa().find(l => chaveLocal(l.nome) === chaveLocal(dados.local));
    if (conhecido) dados.nome = dados.local = conhecido.nome;
  }
  const detalhes = lerDetalhesDoCupom(leitura, totalConhecido ?? dados.valor);
  const itens = (itensEstruturados ?? detalhes.itens)
    .map(item => ({ ...item, chave: chaveProduto(item.nome) })).filter(item => item.chave);
  return { dados, ajustes: detalhes.ajustes, itens };
}

async function registrar(d, automatico = false) {
  const chave = texto(d.chave, 65, 'a chave de envio');
  if (!/^[\da-f-]{36}$/i.test(chave)) falhar('Chave de envio inválida. Reabra o formulário.');
  const anterior = repo.despesaPorEnvio(chave);
  if (anterior) return anterior;
  const anexo = lerArquivo(d.arquivo);
  if (automatico && !anexo.arquivo) falhar('Anexe uma foto ou PDF do comprovante.');
  const leitura = automatico ? await lerComprovante(d.ocr, anexo.mime, anexo.arquivo) : null;
  let dados;
  if (leitura) {
    dados = { ...leitura.dados, pasta: null };
  } else {
    const { valorOriginal: valor, ...campos } = dadosDespesa(d);
    dados = { ...campos, valor, leitura: 'manual' };
  }

  return gravarCaptura(chave, dados, anexo, leitura);
}

function gravarCaptura(chave, dados, anexo, leitura, fiscal) {
  return transacao(() => {
    const repetida = fiscal && repo.despesaPorChaveFiscal(fiscal.chave) || repo.despesaPorEnvio(chave);
    if (repetida) return repetida;
    const referencia = fiscal ? { chaveFiscal: fiscal.chave, consultaFiscal: fiscal.consulta } : {};
    const despesa = repo.gravarDespesaCapturada({ ...dados, chave, ...anexo, ...referencia });
    const itens = leitura?.itens ?? [];
    const registrarLeitura = leitura && (itens.length || leitura.ajustes.desconto_cents || leitura.ajustes.acrescimo_cents);
    if (registrarLeitura) repo.substituirItensDaDespesa(despesa.id, despesa.itens_versao, itens, leitura.ajustes);
    auditoria.registrar('despesa.enviar', {
      objetoTipo: 'despesa', objetoId: despesa.id, detalhe: { moeda: dados.moeda, valor_cents: dados.valor, comprovante: !!anexo.arquivo, leitura: dados.leitura, itens: itens.length },
    });
    return registrarLeitura ? repo.despesaCapturada(despesa.id) : despesa;
  });
}

async function registrarCodigoFiscal(corpo) {
  const fiscal = identificarCodigo(corpo.codigo);
  if (!fiscal) falhar('Use o QR Code fiscal ou a chave de acesso de 44 dígitos da nota.');
  const anterior = repo.despesaPorChaveFiscal(fiscal.chave);
  if (anterior) return { despesa: anterior, existente: true };
  const leitura = await consultarCodigo(fiscal);
  if (!leitura) return { consulta: fiscal.consulta, chave: fiscal.chave };
  const lida = analisarComprovante(leitura.ocr, leitura.itens);
  if (!lida.dados.nome || !lida.dados.data || !lida.dados.valor) {
    return { consulta: fiscal.consulta, chave: fiscal.chave };
  }
  const { randomUUID } = require('node:crypto');
  const despesa = gravarCaptura(randomUUID(), { ...lida.dados, pasta: null }, lerArquivo(null), lida, fiscal);
  return { despesa };
}

const contaDespesa = c => c.natureza === 'despesa';
const contaContrapartida = c => ['caixa', 'bancos'].includes(c.subledger) ||
  (c.natureza === 'passivo' && c.codigo.startsWith('2.1.') && !c.subledger);

function contasDaTriagem() {
  const contas = repo.listarContas(tenancy.entidadeAtual(), { somenteAnaliticas: true });
  const exibir = ({ id, codigo, nome }) => ({ id, codigo, nome });
  return { despesas: contas.filter(contaDespesa).map(exibir), contrapartidas: contas.filter(contaContrapartida).map(exibir) };
}

function confirmar(id, d) {
  const despesa = repo.despesaCapturada(id);
  if (!despesa) falhar('Despesa não encontrada nesta empresa.', 404);
  if (despesa.lote_id) return despesa;
  if (despesa.destino) falhar('Esta despesa já saiu da triagem.', 409);
  const classe = dadosDespesa(d, despesa);
  const contas = contasDaTriagem();
  if (!contas.despesas.some(c => c.id === d.contaId) || !contas.contrapartidas.some(c => c.id === d.contrapartidaId)) {
    falhar('Selecione a conta da despesa e a conta de contrapartida desta empresa.');
  }
  const valor = classe.moeda === 'BRL' ? classe.valorOriginal : valorMonetario(d.valorBRL, 'o valor contabilizado em reais');
  const memo = classe.nome + ' · ' + classe.local;
  const ref = { refTipo: 'despesa_capturada', refId: despesa.id };
  const resultado = ledger.lancar({
    data: classe.data, memo, origem: 'despesa_mobile', origemRef: despesa.id,
    idempotencia: 'despesa-mobile:' + despesa.id,
    linhas: [
      { ...ref, contaId: d.contaId, debitoCents: valor },
      { ...ref, contaId: d.contrapartidaId, creditoCents: valor },
    ],
  }, lote => {
    if (repo.confirmarDespesaCapturada(despesa.id, lote.id, valor, classe).changes !== 1) {
      falhar('Esta despesa já foi confirmada. Atualize a triagem.', 409);
    }
    auditoria.registrar('despesa.confirmar', {
      objetoTipo: 'despesa', objetoId: despesa.id,
      detalhe: { loteId: lote.id, moeda: classe.moeda, valor_original_cents: classe.valorOriginal, valor_cents: valor },
    });
  });
  if (resultado.duplicado) {
    const confirmada = repo.despesaCapturada(id);
    if (!confirmada.lote_id) falhar('Já existe um lançamento com esta referência. Confira o razão.', 409);
    return confirmada;
  }
  return repo.despesaCapturada(id);
}

function destinar(id, acao, d) {
  return transacao(() => {
    const despesa = repo.despesaCapturada(id);
    if (!despesa) falhar('Despesa não encontrada nesta empresa.', 404);
    if (acao && despesa.destino === acao) return despesa;
    if (despesa.lote_id || despesa.destino) falhar('Esta despesa já saiu da triagem.', 409);
    const resultado = acao === 'eliminada' ? repo.eliminarDespesaCapturada(id)
      : repo.classificarDespesaCapturada(id, dadosDespesa(d, despesa, false), acao);
    if (resultado.changes !== 1) falhar('Esta despesa já saiu da triagem.', 409);
    if (acao === 'eliminada') repo.apagarItensDaDespesa(id);
    auditoria.registrar('despesa.' + (acao || 'classificar'), { objetoTipo: 'despesa', objetoId: id });
    return repo.despesaCapturada(id);
  });
}

function despesaAtiva(id) {
  const despesa = repo.despesaCapturada(id);
  if (!despesa || despesa.destino) falhar('Despesa não encontrada nesta empresa.', 404);
  return despesa;
}

async function relerPdfPendente(id) {
  const pendente = () => {
    const despesa = despesaAtiva(id);
    if (despesa.lote_id || despesa.leitura !== 'ilegivel' || despesa.arquivo_mime !== PDF) {
      falhar('A releitura está disponível para PDFs pendentes de leitura na triagem.', 409);
    }
    return despesa;
  };
  pendente();
  const { dados, itens, ajustes } = await lerComprovante(null, PDF, arquivoDaEmpresa(id).dados);
  if (dados.leitura === 'ilegivel') {
    falhar('O PDF não contém dados legíveis da compra. Confira o comprovante e complete a triagem.');
  }
  return transacao(() => {
    const despesa = pendente();
    repo.completarLeituraDespesa(id, dados);
    if (!despesa.itens_versao && (itens.length || ajustes.desconto_cents || ajustes.acrescimo_cents)) {
      repo.substituirItensDaDespesa(id, despesa.itens_versao, itens, ajustes);
    }
    auditoria.registrar('despesa.reler_pdf', { objetoTipo: 'despesa', objetoId: id });
    return repo.despesaCapturada(id);
  });
}

function salvarItens(id, dados) {
  despesaAtiva(id);
  const versao = dados.versao;
  if (!Number.isSafeInteger(versao) || versao < 0) falhar('Atualize a lista de itens antes de salvar.');
  if (!Array.isArray(dados.itens) || dados.itens.length > 500) falhar('Informe uma lista de até 500 itens.');
  const itens = dados.itens.map((item, i) => {
    const nome = texto(item?.nome, 160, 'o produto da linha ' + (i + 1));
    const chave = chaveProduto(nome);
    if (!chave) falhar('Informe um nome de produto válido na linha ' + (i + 1) + '.');
    const grupo = item.grupo ? texto(item.grupo, 80, 'o grupo na linha ' + (i + 1)) : '';
    if (grupo && !chaveProduto(grupo)) falhar('Informe um grupo válido na linha ' + (i + 1) + '.');
    const medida = normalizarMedida(item.quantidade, item.unidade);
    if (!medida && (item.unidade || String(item.quantidade ?? '').trim())) {
      falhar('Informe uma quantidade positiva e uma unidade válida na linha ' + (i + 1) + '.');
    }
    return { nome, chave, grupo, ...medida,
      valor_cents: valorMonetario(item.valor, 'o valor da linha ' + (i + 1), { aceitaZero: true }) };
  });
  const ajustes = {};
  if (dados.desconto != null) ajustes.desconto_cents = valorMonetario(dados.desconto || '0', 'o desconto do cupom', { aceitaZero: true });
  if (dados.acrescimo != null) ajustes.acrescimo_cents = valorMonetario(dados.acrescimo || '0', 'o acréscimo do cupom', { aceitaZero: true });
  return transacao(() => {
    if (!repo.substituirItensDaDespesa(id, versao, itens, ajustes)) {
      falhar('Os itens mudaram nesta despesa. Reabra a lista para conferir a versão mais recente.', 409);
    }
    auditoria.registrar('despesa.itens.salvar', { objetoTipo: 'despesa', objetoId: id, detalhe: { itens: itens.length, ...ajustes } });
    return { despesa: repo.despesaCapturada(id), itens: repo.itensDaDespesa(id) };
  });
}

function paginaDaConsulta(valor) {
  const pagina = Number(valor || 0);
  if (!Number.isSafeInteger(pagina) || pagina < 0 || pagina > 1_000_000) falhar('Página inválida.');
  return pagina;
}

function contasDoExtrato() {
  return repo.listarContasBancarias(tenancy.entidadeAtual()).filter(c => {
    const nome = chaveProduto(c.nome + ' ' + c.banco);
    return c.moeda === 'BRL' && c.conta_id &&
      (/\bc6(?:\b|bank)|\bmercado\s*pago\b/.test(nome) || /^mp$/.test(chaveProduto(c.banco)));
  });
}

function loteConfereComSaida(loteId, contaBancoId, valor) {
  const lote = repo.lotePorId(loteId);
  if (!lote || lote.entidade_id !== tenancy.entidadeAtual() || lote.status !== 'contabilizado' ||
      lote.estorno_de || lote.total_cents !== valor) return false;
  const linhas = repo.linhasDoLote(loteId);
  const creditosBanco = linhas.reduce((soma, l) => soma + (l.conta_id === contaBancoId ? l.credito_cents : 0), 0);
  const debitosDespesa = linhas.reduce((soma, l) => soma + (l.natureza === 'despesa' ? l.debito_cents : 0), 0);
  return creditosBanco === valor && debitosDespesa === valor;
}

function candidatosDoCupom(despesa, dados) {
  const fixo = !!despesa.lote_id;
  const classe = fixo ? null : dadosDespesa(dados, despesa);
  const data = fixo ? despesa.data : classe.data;
  const valor = fixo ? despesa.valor_base_cents
    : classe.moeda === 'BRL' ? classe.valorOriginal : valorMonetario(dados.valorBRL, 'o valor em reais do extrato');
  const contas = contasDoExtrato();
  if (!valor || !contas.length) return { valor, classe, temContas: !!contas.length, saidas: [] };

  const porId = new Map(contas.map(conta => [conta.id, conta]));
  const saidas = repo.saidasParaCupom({ valor, data }).filter(t => {
    const conta = porId.get(t.conta_bancaria_id);
    if (!conta) return false;
    if (fixo && t.lote_id && t.lote_id !== despesa.lote_id) return false;
    const loteId = despesa.lote_id || t.lote_id;
    return !loteId || loteConfereComSaida(loteId, conta.conta_id, valor);
  }).slice(0, 50).map(t => {
    const conta = porId.get(t.conta_bancaria_id);
    return { id: t.id, data: t.data, descricao: t.descricao, contraparte: t.contraparte_nome,
      valor_cents: -t.valor_cents, banco: conta.nome, contaBancoId: conta.conta_id, lote_id: t.lote_id };
  });
  return { valor, classe, saidas, temContas: true };
}

function sugerirConciliacao(id, dados) {
  const despesa = despesaAtiva(id);
  if (despesa.transacao_banco_id) falhar('Este comprovante já está conciliado.', 409);
  const { saidas, temContas } = candidatosDoCupom(despesa, dados);
  const contas = contasDaTriagem().despesas;
  return { temContas, contas, saidas: saidas.map(t => ({
    id: t.id, banco: t.banco, data: t.data, descricao: t.descricao, contraparte: t.contraparte,
    valor_cents: t.valor_cents, precisaConta: !despesa.lote_id && !t.lote_id,
  })) };
}

function conciliarCupom(id, dados, tenant) {
  const despesa = despesaAtiva(id);
  const transacaoId = texto(dados.transacaoId, 80, 'a movimentação do extrato');
  if (despesa.transacao_banco_id === transacaoId) return despesa;
  if (despesa.transacao_banco_id || repo.despesaDoExtrato(transacaoId)) {
    falhar('O comprovante ou a movimentação já está vinculado a outra conciliação.', 409);
  }
  const { valor, classe, saidas } = candidatosDoCupom(despesa, dados);
  const saida = saidas.find(t => t.id === transacaoId);
  if (!saida) falhar('A saída selecionada não está mais disponível ou não confere com o comprovante.', 409);
  const loteExistente = despesa.lote_id || saida.lote_id;
  const vincular = lote => {
    if (!despesa.lote_id && repo.confirmarDespesaCapturada(id, lote.id, valor, classe).changes !== 1) {
      falhar('A despesa mudou. Reabra a triagem para conferir.', 409);
    }
    if (!saida.lote_id && repo.marcarSaidaConciliada(saida.id, lote.id).changes !== 1) {
      falhar('A movimentação mudou. Atualize as sugestões de conciliação.', 409);
    }
    if (repo.vincularCupomAoExtrato(id, saida.id, lote.id).changes !== 1) {
      falhar('O comprovante mudou. Atualize a triagem para conferir.', 409);
    }
    auditoria.registrar('despesa.conciliar_extrato', {
      objetoTipo: 'despesa', objetoId: id,
      detalhe: { transacaoId: saida.id, loteId: lote.id, valor_cents: valor, banco: saida.banco, lote_existente: !!loteExistente },
    });
  };

  if (loteExistente) {
    transacao(() => vincular(repo.lotePorId(loteExistente)));
  } else {
    entitlements.exigir(tenant, 'razao', { medida: 'lancamentos_mes' });
    if (!contasDaTriagem().despesas.some(c => c.id === dados.contaId)) {
      falhar('Selecione a conta contábil da despesa.');
    }
    const memo = classe.nome + ' · ' + classe.local;
    const refBanco = { refTipo: 'transacao_banco', refId: saida.id };
    const refCupom = { refTipo: 'despesa_capturada', refId: despesa.id };
    const r = ledger.lancar({
      data: saida.data, memo, origem: 'banco', origemRef: saida.id,
      idempotencia: 'cupom-extrato:' + saida.id,
      linhas: [
        { ...refBanco, contaId: saida.contaBancoId, creditoCents: valor, memo: saida.descricao },
        { ...refCupom, contaId: dados.contaId, debitoCents: valor },
      ],
    }, vincular);
    if (r.duplicado && repo.despesaCapturada(id).transacao_banco_id !== saida.id) {
      falhar('Já existe um lançamento com esta movimentação. Confira o razão.', 409);
    }
  }
  return repo.despesaCapturada(id);
}

function relatorioMensal(query) {
  const mes = typeof query.mes === 'string' ? query.mes : '';
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(mes) || mes.startsWith('0000')) falhar('Escolha o mês do relatório.');
  const tipo = typeof query.tipo === 'string' ? query.tipo.slice(0, 80) : '';
  const local = typeof query.local === 'string' ? query.local.trim().slice(0, 180) : '';
  const produto = typeof query.produto === 'string' ? chaveProduto(query.produto.slice(0, 160)) : '';
  return repo.relatorioDespesasCapturadas({ inicio: mes + '-01', fim: mes + '-31', tipo, local, produto,
    detalhado: query.lista === 'itens', pagina: paginaDaConsulta(query.pagina) });
}

function variacaoDePrecos(query) {
  const validarMes = v => typeof v === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(v) && !v.startsWith('0000');
  const { inicio, fim } = query;
  if (!validarMes(inicio) || !validarMes(fim) || inicio > fim) falhar('Escolha o mês-base e um mês final igual ou posterior.');
  const amostras = repo.amostrasCesta({ desde: inicio + '-01', ate: fim + '-31' });
  const grupo = typeof query.grupo === 'string' ? chaveProduto(query.grupo.slice(0, 80)) : '';
  const produto = typeof query.produto === 'string' ? chaveProduto(query.produto.slice(0, 160)) : '';
  const grupos = [...new Set(amostras.map(a => a.grupo))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  return { ...calcularCesta(amostras, inicio, fim, { grupo, produto }), grupos };
}

function registrarRotasDespesas(app, rota) {
  const privar = (_req, res, next) => { res.set('Cache-Control', 'private, no-store'); next(); };
  const leitura = { permissao: 'ler' };
  const envio = { permissao: 'lancar', modulo: 'razao', json: true };
  app.get(BASE + '/tipos', privar, ...rota(() => ({ tipos: repo.tiposDespesa(), pastas: repo.pastasDespesa(), locais: repo.locaisDespesa() }), leitura));
  app.post(BASE + '/tipos', privar, ...rota(req => ({ tipo: criarTipo(req.body?.nome) }), { ...envio, permissao: 'cadastrar' }));
  app.post(BASE + '/locais', privar, ...rota(req => ({ local: criarLocal(req.body?.nome) }), { ...envio, permissao: 'cadastrar' }));
  app.post(BASE + '/pastas', privar, ...rota(req => ({ pasta: criarPasta(req.body || {}) }), { ...envio, permissao: 'cadastrar' }));
  app.get(BASE + '/contas', privar, ...rota(contasDaTriagem, { permissao: 'lancar' }));
  app.get(BASE, privar, ...rota(req => {
    const despesas = repo.listarDespesasCapturadas(req.query.estado, paginaDaConsulta(req.query.pagina));
    return { despesas: despesas.slice(0, 30), temMais: despesas.length > 30 };
  }, leitura));
  app.get(BASE + '/cesta', privar, ...rota(req => variacaoDePrecos(req.query), leitura));
  app.get(BASE + '/relatorio', privar, ...rota(req => relatorioMensal(req.query), leitura));
  app.post(BASE, privar, ...rota(async req => ({ despesa: await registrar(req.body || {}) }), { ...envio, json: 'comprovante' }));
  app.post(BASE + '/codigo-fiscal', privar, ...rota(req => registrarCodigoFiscal(req.body || {}), envio));
  app.post(BASE + '/cupom', privar, ...rota(async req => ({ despesa: await registrar(req.body || {}, true) }), { ...envio, json: 'comprovante' }));
  app.get(BASE + '/:id/arquivo' , privar, ...rota((req, res) => {
    const arquivo = arquivoDaEmpresa(req.params.id);
    res.set('X-Content-Type-Options', 'nosniff');
    res.attachment(arquivo.nome).type(arquivo.mime);
    if (req.query.visualizar === '1') {
      res.set('Content-Disposition', String(res.get('Content-Disposition')).replace(/^attachment/i, 'inline'));
      res.set('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'; base-uri 'none'");
    }
    res.send(Buffer.from(arquivo.dados));
  }, leitura));
  const conciliacao = { ...envio, modulo: 'bancos' };
  app.post(BASE + '/:id/extrato/sugestoes', privar, ...rota(req => sugerirConciliacao(req.params.id, req.body || {}), conciliacao));
  app.post(BASE + '/:id/extrato/conciliar', privar, ...rota(req => ({
    despesa: conciliarCupom(req.params.id, req.body || {}, req.tenant),
  }), conciliacao));
  app.get(BASE + '/:id/itens', privar, ...rota(req => {
    const despesa = despesaAtiva(req.params.id);
    return { despesa, itens: repo.itensDaDespesa(despesa.id) };
  }, leitura));
  app.post(BASE + '/:id/itens', privar, ...rota(req => salvarItens(req.params.id, req.body || {}), envio));
  app.post(BASE + '/:id/reler-pdf', privar, ...rota(async req => ({
    despesa: await relerPdfPendente(req.params.id),
  }), envio));
  app.post(BASE + '/:id/itens/sugerir', privar, ...rota(async req => {
    const despesa = despesaAtiva(req.params.id);
    if (despesa.arquivo_mime !== PDF) return lerDetalhesDoCupom(req.body?.ocr, despesa.valor_cents);
    const { itens, ajustes } = await lerComprovante(req.body?.ocr, PDF, arquivoDaEmpresa(despesa.id).dados, despesa.valor_cents);
    return { itens, ajustes };
  }, envio));
  for (const [caminho, acao] of [['classificar', ''], ['propaganda', 'propaganda'], ['eliminar', 'eliminada']]) {
    app.post(BASE + '/:id/' + caminho, privar, ...rota(req => ({
      despesa: destinar(req.params.id, acao, req.body || {}),
    }), envio));
  }
  app.post(BASE + '/:id/confirmar', privar, ...rota(req => ({
    despesa: confirmar(req.params.id, req.body || {}),
  }), { ...envio, medida: 'lancamentos_mes' }));
}

function arquivoDaEmpresa(id) {
  const arquivo = repo.arquivoDespesa(id);
  if (!arquivo) falhar('Comprovante não encontrado nesta empresa.', 404);
  return arquivo;
}

module.exports = { registrarRotasDespesas };
