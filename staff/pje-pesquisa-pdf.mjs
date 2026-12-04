export async function pesquisarPecasPdf(pasta, termo, carregarPdf) {
  const normalizar = texto => texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();
  const consulta = normalizar(termo);
  if (!consulta) return { resultados: [], falhas: 0, semTexto: 0 };

  const resultados = [];
  let falhas = 0;
  let semTexto = 0;
  for await (const item of pasta.values()) {
    if (item.kind !== 'file' || !/\.pdf$/i.test(item.name)) continue;
    let tarefa;
    try {
      const dados = new Uint8Array(await (await item.getFile()).arrayBuffer());
      tarefa = carregarPdf({ data: dados, isEvalSupported: false, useWasm: false });
      const pdf = await tarefa.promise;
      const paginas = [];
      let temTexto = false;
      for (let numero = 1; numero <= pdf.numPages; numero++) {
        const pagina = await pdf.getPage(numero);
        const conteudo = await pagina.getTextContent();
        const texto = normalizar(conteudo.items.map(fragmento => fragmento.str || '').join(' '));
        pagina.cleanup();
        if (texto) temTexto = true;
        if (texto.includes(consulta)) paginas.push(numero);
      }
      if (!temTexto) semTexto++;
      if (paginas.length) resultados.push({ nome: item.name.replace(/^[a-f0-9]{64} - /i, ''), paginas });
    } catch (_) {
      falhas++;
    } finally {
      if (tarefa) await tarefa.destroy().catch(() => {});
    }
  }
  return { resultados, falhas, semTexto };
}
