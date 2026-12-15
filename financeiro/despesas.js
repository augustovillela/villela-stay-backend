'use strict';
const { transacao } = require('./db');
const tenancy = require('./tenancy');
const repo = require('./repo');
const dinheiro = require('./dinheiro');
const auditoria = require('./auditoria');
const ledger = require('./ledger');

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

function valorPositivo(valor, campo) {
  const numero = typeof valor === 'string' ? valor.trim() : '';
  if (!/^(?:\d+|\d{1,3}(?:\.\d{3})+|\d{1,3}(?:,\d{3})+|\d{1,3}(?:\.\d{3})+,\d{1,2}|\d{1,3}(?:,\d{3})+\.\d{1,2}|\d+[,.]\d{1,2})$/.test(numero) || numero.length > 26) {
    falhar('Informe ' + campo + ' com até duas casas decimais.');
  }
  const centavos = dinheiro.paraCentavos(numero, campo);
  if (centavos <= 0) falhar('Informe ' + campo + ' maior que zero.');
  return centavos;
}

function dataValida(data) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data) || data.startsWith('0000')) return false;
  const instante = new Date(data + 'T00:00:00Z');
  return Number.isFinite(+instante) && instante.toISOString().slice(0, 10) === data;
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

function criarPasta(d) {
  if (!repo.tiposDespesa().some(t => t.id === d.tipoId)) falhar('Selecione a categoria da nova pasta.');
  const nome = texto(d.nome, 80, 'o nome da pasta').replace(/\s+/g, ' ');
  return repo.gravarPastaDespesa(d.tipoId, nome, nome.normalize('NFC').toLocaleLowerCase('pt-BR'));
}

function classificar(d) {
  const tipo = repo.tiposDespesa().find(t => t.id === d.tipoId);
  if (!tipo) falhar('Selecione uma categoria desta empresa.');
  const pasta = d.pastaId || null;
  if (pasta && !repo.pastasDespesa().some(p => p.id === pasta && p.tipo_id === tipo.id)) {
    falhar('Escolha uma pasta que pertença à categoria selecionada.');
  }
  return { nome: texto(d.nome, 180, 'o nome da despesa'), tipo: tipo.id, pasta };
}

function registrar(d) {
  const chave = texto(d.chave, 65, 'a chave de envio');
  if (!/^[\da-f-]{36}$/i.test(chave)) falhar('Chave de envio inválida. Reabra o formulário.');
  const anterior = repo.despesaPorEnvio(chave);
  if (anterior) return anterior;
  const data = texto(d.data, 10, 'a data da despesa');
  if (!dataValida(data)) falhar('Informe uma data de despesa válida.');
  const classe = classificar(d);
  const local = texto(d.local, 180, 'o local da despesa');
  const moeda = d.moeda;
  if (moeda !== 'BRL' && moeda !== 'USD') falhar('Selecione real ou dólar.');
  const valor = valorPositivo(d.valor, 'o valor da despesa');
  const anexo = lerArquivo(d.arquivo);

  return transacao(() => {
    const repetida = repo.despesaPorEnvio(chave);
    if (repetida) return repetida;
    const despesa = repo.gravarDespesaCapturada({ ...classe, chave, data, local, moeda, valor, ...anexo });
    auditoria.registrar('despesa.enviar', {
      objetoTipo: 'despesa', objetoId: despesa.id, detalhe: { moeda, valor_cents: valor, comprovante: !!anexo.arquivo },
    });
    return despesa;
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
  const classe = classificar(d);
  const contas = contasDaTriagem();
  if (!contas.despesas.some(c => c.id === d.contaId) || !contas.contrapartidas.some(c => c.id === d.contrapartidaId)) {
    falhar('Selecione a conta da despesa e a conta de contrapartida desta empresa.');
  }
  const valor = despesa.moeda === 'BRL' ? despesa.valor_cents : valorPositivo(d.valorBRL, 'o valor contabilizado em reais');
  const memo = classe.nome + ' · ' + despesa.local;
  const ref = { refTipo: 'despesa_capturada', refId: despesa.id };
  const resultado = ledger.lancar({
    data: despesa.data, memo, origem: 'despesa_mobile', origemRef: despesa.id,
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
      detalhe: { loteId: lote.id, moeda: despesa.moeda, valor_original_cents: despesa.valor_cents, valor_cents: valor },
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
      : repo.classificarDespesaCapturada(id, classificar(d), acao);
    if (resultado.changes !== 1) falhar('Esta despesa já saiu da triagem.', 409);
    auditoria.registrar('despesa.' + (acao || 'classificar'), { objetoTipo: 'despesa', objetoId: id });
    return repo.despesaCapturada(id);
  });
}

function registrarRotasDespesas(app, rota) {
  const privar = (_req, res, next) => { res.set('Cache-Control', 'private, no-store'); next(); };
  const leitura = { permissao: 'ler' };
  const envio = { permissao: 'lancar', modulo: 'razao', json: true };
  app.get(BASE + '/tipos', privar, ...rota(() => ({ tipos: repo.tiposDespesa(), pastas: repo.pastasDespesa() }), leitura));
  app.post(BASE + '/tipos', privar, ...rota(req => ({ tipo: criarTipo(req.body?.nome) }), { ...envio, permissao: 'cadastrar' }));
  app.post(BASE + '/pastas', privar, ...rota(req => ({ pasta: criarPasta(req.body || {}) }), { ...envio, permissao: 'cadastrar' }));
  app.get(BASE + '/contas', privar, ...rota(contasDaTriagem, { permissao: 'lancar' }));
  app.get(BASE, privar, ...rota(req => {
    const pagina = Number(req.query.pagina || 0);
    if (!Number.isSafeInteger(pagina) || pagina < 0 || pagina > 1_000_000) falhar('Página inválida.');
    const despesas = repo.listarDespesasCapturadas(req.query.estado, pagina);
    return { despesas: despesas.slice(0, 30), temMais: despesas.length > 30 };
  }, leitura));
  app.post(BASE, privar, ...rota(req => ({ despesa: registrar(req.body || {}) }), { ...envio, json: 'comprovante' }));
  app.get(BASE + '/:id/arquivo', privar, ...rota((req, res) => {
    const arquivo = arquivoDaEmpresa(req.params.id);
    res.set('X-Content-Type-Options', 'nosniff');
    res.attachment(arquivo.nome).type(arquivo.mime).send(Buffer.from(arquivo.dados));
  }, leitura));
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
