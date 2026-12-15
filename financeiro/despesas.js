'use strict';
const { transacao } = require('./db');
const tenancy = require('./tenancy');
const repo = require('./repo');
const dinheiro = require('./dinheiro');
const auditoria = require('./auditoria');
const ledger = require('./ledger');
const { dataValida, lerCamposDoCupom, lerItensDoCupom, chaveProduto } = require('./cupom-ocr');

const LIMITE_ARQUIVO = 8 * 1024 * 1024;
const BASE = '/finance/api/despesas';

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

function registrar(d, automatico = false) {
  const chave = texto(d.chave, 65, 'a chave de envio');
  if (!/^[\da-f-]{36}$/i.test(chave)) falhar('Chave de envio inválida. Reabra o formulário.');
  const anterior = repo.despesaPorEnvio(chave);
  if (anterior) return anterior;
  const anexo = lerArquivo(d.arquivo);
  if (automatico && !anexo.arquivo) falhar('Anexe uma foto do comprovante.');
  let dados;
  if (automatico) {
    dados = { ...lerCamposDoCupom(d.ocr, repo.tiposDespesa()), pasta: null };
    if (dados.local) {
      const conhecido = repo.locaisDespesa().find(l => chaveLocal(l.nome) === chaveLocal(dados.local));
      if (conhecido) dados.nome = dados.local = conhecido.nome;
    }
  } else {
    const { valorOriginal: valor, ...campos } = dadosDespesa(d);
    dados = { ...campos, valor, leitura: 'manual' };
  }

  return transacao(() => {
    const repetida = repo.despesaPorEnvio(chave);
    if (repetida) return repetida;
    const despesa = repo.gravarDespesaCapturada({ ...dados, chave, ...anexo });
    const itens = automatico ? lerItensDoCupom(d.ocr).map(item => ({ ...item, chave: chaveProduto(item.nome) })) : [];
    if (itens.length) repo.substituirItensDaDespesa(despesa.id, despesa.itens_versao, itens);
    auditoria.registrar('despesa.enviar', {
      objetoTipo: 'despesa', objetoId: despesa.id, detalhe: { moeda: dados.moeda, valor_cents: dados.valor, comprovante: !!anexo.arquivo, leitura: dados.leitura, itens: itens.length },
    });
    return itens.length ? repo.despesaCapturada(despesa.id) : despesa;
  });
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

function despesaParaItens(id) {
  const despesa = repo.despesaCapturada(id);
  if (!despesa || despesa.destino) falhar('Despesa não encontrada nesta empresa.', 404);
  return despesa;
}

function salvarItens(id, dados) {
  despesaParaItens(id);
  const versao = dados.versao;
  if (!Number.isSafeInteger(versao) || versao < 0) falhar('Atualize a lista de itens antes de salvar.');
  if (!Array.isArray(dados.itens) || dados.itens.length > 500) falhar('Informe uma lista de até 500 itens.');
  const itens = dados.itens.map((item, i) => {
    const nome = texto(item?.nome, 160, 'o produto da linha ' + (i + 1));
    const chave = chaveProduto(nome);
    if (!chave) falhar('Informe um nome de produto válido na linha ' + (i + 1) + '.');
    return { nome, chave, valor_cents: valorMonetario(item.valor, 'o valor da linha ' + (i + 1), { aceitaZero: true }) };
  });
  return transacao(() => {
    if (!repo.substituirItensDaDespesa(id, versao, itens)) {
      falhar('Os itens mudaram nesta despesa. Reabra a lista para conferir a versão mais recente.', 409);
    }
    auditoria.registrar('despesa.itens.salvar', { objetoTipo: 'despesa', objetoId: id, detalhe: { itens: itens.length } });
    return { despesa: repo.despesaCapturada(id), itens: repo.itensDaDespesa(id) };
  });
}

function paginaDaConsulta(valor) {
  const pagina = Number(valor || 0);
  if (!Number.isSafeInteger(pagina) || pagina < 0 || pagina > 1_000_000) falhar('Página inválida.');
  return pagina;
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
  app.get(BASE + '/relatorio', privar, ...rota(req => relatorioMensal(req.query), leitura));
  app.post(BASE, privar, ...rota(req => ({ despesa: registrar(req.body || {}) }), { ...envio, json: 'comprovante' }));
  app.post(BASE + '/cupom', privar, ...rota(req => ({ despesa: registrar(req.body || {}, true) }), { ...envio, json: 'comprovante' }));
  app.get(BASE + '/:id/arquivo' , privar, ...rota((req, res) => {
    const arquivo = arquivoDaEmpresa(req.params.id);
    res.set('X-Content-Type-Options', 'nosniff');
    res.attachment(arquivo.nome).type(arquivo.mime).send(Buffer.from(arquivo.dados));
  }, leitura));
  app.get(BASE + '/:id/itens', privar, ...rota(req => {
    const despesa = despesaParaItens(req.params.id);
    return { despesa, itens: repo.itensDaDespesa(despesa.id) };
  }, leitura));
  app.post(BASE + '/:id/itens', privar, ...rota(req => salvarItens(req.params.id, req.body || {}), envio));
  app.post(BASE + '/:id/itens/sugerir', privar, ...rota(req => {
    despesaParaItens(req.params.id);
    return { itens: lerItensDoCupom(req.body?.ocr) };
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
