'use strict';
const LeituraDeCupom = (() => {
  const raiz = '/finance/despesas/ocr/v1';
  let biblioteca;

  async function carregarMotor() {
    if (!biblioteca) {
      biblioteca = new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = raiz + '/tesseract.min.js';
        script.onload = () => resolve(window.Tesseract);
        script.onerror = () => { script.remove(); reject(new Error('Motor de leitura indisponível.')); };
        document.head.append(script);
      }).catch(e => { biblioteca = null; throw e; });
    }
    return biblioteca;
  }

  async function prepararFoto(arquivo) {
    const url = URL.createObjectURL(arquivo);
    try {
      const imagem = new Image();
      imagem.src = url;
      await imagem.decode();
      const escala = Math.min(1, 2200 / Math.max(imagem.naturalWidth, imagem.naturalHeight));
      const tela = document.createElement('canvas');
      tela.width = Math.max(1, Math.round(imagem.naturalWidth * escala));
      tela.height = Math.max(1, Math.round(imagem.naturalHeight * escala));
      const ctx = tela.getContext('2d', { alpha: false });
      ctx.fillStyle = 'white';
      ctx.fillRect(0, 0, tela.width, tela.height);
      ctx.drawImage(imagem, 0, 0, tela.width, tela.height);
      return tela;
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  async function ler(arquivo) {
    let worker;
    let terminou = false;
    let prazo;
    const trabalho = async () => {
      const foto = await prepararFoto(arquivo);
      const motor = await carregarMotor();
      if (terminou) return null;
      worker = await motor.createWorker('por', 1, {
        workerPath: raiz + '/worker.min.js', langPath: raiz, corePath: raiz,
        workerBlobURL: false, cacheMethod: 'none',
      });
      if (terminou) { await worker.terminate(); return null; }
      const { data } = await worker.recognize(foto);
      return { texto: data.text.slice(0, 16000), confianca: data.confidence };
    };
    try {
      return await Promise.race([trabalho(), new Promise(resolve => { prazo = setTimeout(() => resolve(null), 35000); })]);
    } catch { return null; }
    finally {
      terminou = true;
      clearTimeout(prazo);
      if (worker) worker.terminate().catch(() => {});
    }
  }

  return { ler };
})();
