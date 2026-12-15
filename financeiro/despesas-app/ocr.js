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

  async function abrirFoto(arquivo) {
    const url = URL.createObjectURL(arquivo);
    try {
      const imagem = new Image();
      imagem.src = url;
      await imagem.decode();
      return imagem;
    } finally { URL.revokeObjectURL(url); }
  }

  function recorte(imagem, topo, altura, escala) {
    const tela = document.createElement('canvas');
    tela.width = Math.max(1, Math.round(imagem.naturalWidth * escala));
    tela.height = Math.max(1, Math.round(altura * escala));
    const ctx = tela.getContext('2d', { alpha: false });
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, tela.width, tela.height);
    ctx.drawImage(imagem, 0, topo, imagem.naturalWidth, altura, 0, 0, tela.width, tela.height);
    return tela;
  }

  const chaveLinha = linha => linha.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]/g, '');

  function juntarPartes(anteriores, novas) {
    if (!anteriores.length || !novas.length) return anteriores.concat(novas);
    const antigas = anteriores.slice(-10).map(chaveLinha);
    const atuais = novas.slice(0, 10).map(chaveLinha);
    let melhor;
    for (let i = 0; i < antigas.length; i++) {
      for (let j = 0; j < atuais.length; j++) {
        let iguais = 0;
        let caracteres = 0;
        while (antigas[i + iguais] && antigas[i + iguais] === atuais[j + iguais]) {
          caracteres += antigas[i + iguais].length;
          iguais++;
        }
        if (i + iguais < antigas.length - 2 || caracteres < 12) continue;
        if (!melhor || caracteres > melhor.caracteres) melhor = { i, j, iguais, caracteres };
      }
    }
    if (!melhor) return anteriores.concat(novas);
    const fimAntigo = anteriores.length - antigas.length + melhor.i + melhor.iguais;
    return anteriores.slice(0, fimAntigo).concat(novas.slice(melhor.j + melhor.iguais));
  }

  const formatarLeitura = d => ({ texto: d.text.slice(0, 48000), confianca: d.confidence });
  const temTotal = r => /(?:^|\n)\s*(?:valor\s+(?:total|a pagar)|total\b).*\d+[,.]\d{2}/i.test(r.texto);
  const temData = r => /\b(?:\d{2}[/-]\d{2}[/-]\d{4}|\d{4}-\d{2}-\d{2})\b/.test(r.texto);

  async function ler(arquivo, { detalhar = false, progresso = () => {} } = {}) {
    let worker;
    let terminou = false;
    let prazo;
    let parcial = null;
    const trabalho = async () => {
      const imagem = await abrirFoto(arquivo);
      const motor = await carregarMotor();
      if (terminou) return parcial;
      worker = await motor.createWorker('por', 1, {
        workerPath: raiz + '/worker.min.js', langPath: raiz, corePath: raiz,
        workerBlobURL: false, cacheMethod: 'none',
      });
      if (terminou) { await worker.terminate(); return parcial; }
      const altura = imagem.naturalHeight;
      const largura = imagem.naturalWidth;
      const comprido = altura >= 1800 && altura / largura >= 2.35;
      const lerEmPartes = comprido || (detalhar && altura >= 2200 && altura > largura);
      let inteira = null;
      if (!lerEmPartes) {
        const escala = Math.min(1, 1800 / largura, 3600 / altura);
        const { data } = await worker.recognize(recorte(imagem, 0, altura, escala));
        inteira = parcial = formatarLeitura(data);
        const precisaReforco = altura >= 2400 && altura > largura &&
          (inteira.confianca < 62 || !temTotal(inteira) || !temData(inteira));
        if (!precisaReforco || terminou) return parcial;
      }

      const escala = Math.min(1, 2150 / largura);
      const quantidade = Math.min(7, Math.max(2, Math.ceil(altura * escala / 1500)));
      const passo = Math.ceil(altura / quantidade);
      const margem = Math.min(200, Math.ceil(passo * 0.12));
      let linhas = [];
      let confiancaPonderada = 0;
      let caracteres = 0;
      for (let i = 0; i < quantidade && !terminou; i++) {
        progresso(i + 1, quantidade);
        const topo = Math.max(0, i * passo - margem);
        const fim = Math.min(altura, (i + 1) * passo + margem);
        if (fim <= topo) continue;
        const { data } = await worker.recognize(recorte(imagem, topo, fim - topo, escala));
        if (terminou) break;
        const novas = data.text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
        linhas = juntarPartes(linhas, novas);
        caracteres += data.text.trim().length;
        confiancaPonderada += data.confidence * data.text.trim().length;
        if (caracteres) {
          const leitura = { texto: linhas.join('\n').slice(0, 48000), confianca: confiancaPonderada / caracteres };
          if (!inteira || leitura.texto.length >= inteira.texto.length || temTotal(leitura)) parcial = leitura;
        }
      }
      return parcial;
    };
    try {
      return await Promise.race([trabalho(), new Promise(resolve => { prazo = setTimeout(() => resolve(parcial), 75000); })]);
    } catch { return parcial; }
    finally {
      terminou = true;
      clearTimeout(prazo);
      if (worker) worker.terminate().catch(() => {});
    }
  }

  return { ler };
})();
