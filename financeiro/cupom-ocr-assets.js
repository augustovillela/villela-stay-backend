'use strict';
const path = require('node:path');

const rotas = new Map([
  ['tesseract.min.js', require.resolve('tesseract.js/dist/tesseract.min.js')],
  ['worker.min.js', require.resolve('tesseract.js/dist/worker.min.js')],
  ['por.traineddata.gz', require.resolve('@tesseract.js-data/por/4.0.0_best_int/por.traineddata.gz')],
]);
const core = path.dirname(require.resolve('tesseract.js-core'));
for (const variante of ['lstm', 'simd-lstm', 'relaxedsimd-lstm']) {
  for (const sufixo of ['wasm.js', 'wasm']) {
    const nome = 'tesseract-core-' + variante + '.' + sufixo;
    rotas.set(nome, path.join(core, nome));
  }
}

function montar(app) {
  app.get('/finance/despesas/ocr/v1/:arquivo', (req, res) => {
    const arquivo = rotas.get(req.params.arquivo);
    if (!arquivo) return res.sendStatus(404);
    res.sendFile(arquivo, { maxAge: '30d', immutable: true });
  });
}

module.exports = { montar };
