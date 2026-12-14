/**
 * Figuras SVG geradas por código (autorais, sem imagens externas, sem scripts).
 * Cada figura é descrita por um objeto simples (`figura` no item ou no bloco da aula) e gera:
 *  - um <svg role="img"> com <title> (descrição CURTA, sem revelar contagens);
 *  - opcionalmente uma descrição COMPLETA em texto (com números), exibida quando a conta tem essa opção ligada.
 * Os atributos data-* (usados só pelos testes para recontar o desenho) NÃO vão para o HTML do estudante:
 * `renderFigura(f, { teste: true })` os mantém.
 */
import { esc } from './html.js';

const COR = '#14213d', DESTAQUE = '#0b4f8a', FUNDO = '#eef4fb', GRADE = '#5a6b86';
const r1 = (x) => Math.round(x * 10) / 10;
const NOMES = {
  estrela: { s: 'estrela', p: 'estrelas', g: 'f' },
  circulo: { s: 'círculo', p: 'círculos', g: 'm' },
  quadrado: { s: 'quadrado', p: 'quadrados', g: 'm' },
  triangulo: { s: 'triângulo', p: 'triângulos', g: 'm' },
};
export const FORMAS = Object.keys(NOMES);
export const TIPOS_FIGURA = ['colecao', 'dois_conjuntos', 'reta', 'blocos', 'quadro_de_dez', 'grafico', 'tabela', 'transferidor', 'planta', 'retas', 'transversal', 'plano', 'setores', 'malha', 'fila', 'calendario'];

/** Formas do tipo `fila`. A descrição acessível fala das propriedades, sem dar o nome que a questão pede. */
const NA_FILA = {
  circulo: 'figura plana redonda, sem cantos',
  quadrado: 'figura plana com 4 lados do mesmo comprimento e 4 cantos retos',
  retangulo: 'figura plana com 4 cantos retos, 2 lados compridos e 2 curtos',
  triangulo: 'figura plana com 3 lados e 3 cantos',
  estrela: 'figura plana com 5 pontas',
  cubo: 'sólido com 6 faces quadradas iguais',
  bloco: 'sólido em forma de caixa comprida, com faces retangulares',
  cilindro: 'sólido com duas bases redondas iguais e uma volta lisa',
  cone: 'sólido com uma base redonda e uma ponta',
  esfera: 'sólido todo redondo, sem faces planas',
  piramide: 'sólido com base de 4 lados e faces triangulares que se juntam numa ponta',
  vaga: 'lugar vazio com ponto de interrogação',
};
export const FORMAS_FILA = Object.keys(NA_FILA);
const TAMANHOS = { p: { r: 15, nome: 'pequeno' }, m: { r: 23, nome: 'médio' }, g: { r: 31, nome: 'grande' } };
const SEMANA = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const SEMANA_LONGA = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];

/** Medida do ângulo em cada região: com a transversal inclinada `angulo` graus, NE e SO medem isso; NO e SE, o que falta para 180. */
const medidaNa = (angulo, lado) => (lado === 'NE' || lado === 'SO' ? angulo : 180 - angulo);
const ONDE = { cima: 'r', baixo: 's' };
const LADO = { NE: 'acima da reta e à direita da transversal', NO: 'acima da reta e à esquerda da transversal', SO: 'abaixo da reta e à esquerda da transversal', SE: 'abaixo da reta e à direita da transversal' };

function desenhaForma(tipo, cx, cy, r, atributos = '') {
  const base = `fill="${DESTAQUE}" stroke="${COR}" stroke-width="2" data-obj="${tipo}" ${atributos}`;
  if (tipo === 'circulo') return `<circle cx="${r1(cx)}" cy="${r1(cy)}" r="${r1(r)}" ${base}/>`;
  if (tipo === 'quadrado') return `<rect x="${r1(cx - r)}" y="${r1(cy - r)}" width="${r1(2 * r)}" height="${r1(2 * r)}" ${base}/>`;
  if (tipo === 'triangulo') return `<polygon points="${r1(cx)},${r1(cy - r)} ${r1(cx + r)},${r1(cy + r * 0.8)} ${r1(cx - r)},${r1(cy + r * 0.8)}" ${base}/>`;
  const pts = [];
  for (let i = 0; i < 10; i++) {
    const ang = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 === 0 ? r : r * 0.45;
    pts.push(`${r1(cx + rr * Math.cos(ang))},${r1(cy + rr * Math.sin(ang))}`);
  }
  return `<polygon points="${pts.join(' ')}" ${base}/>`;
}

/** Gerador pseudoaleatório determinístico (mesma figura sempre que os parâmetros forem os mesmos). */
function lcg(semente) { let s = semente >>> 0; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32); }

function svgColecao({ n, forma = 'circulo', agrupar = 0, dispersar = false }) {
  const W = 340, CELL = 30;
  let corpo = '';
  if (dispersar) {
    const cols = 12, linhas = 8, c = 28, rnd = lcg(n * 7919 + forma.length);
    const celulas = Array.from({ length: cols * linhas }, (_, i) => i);
    for (let i = celulas.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [celulas[i], celulas[j]] = [celulas[j], celulas[i]]; }
    for (const k of celulas.slice(0, n)) {
      const x = 16 + (k % cols) * c + c / 2 + (rnd() - 0.5) * 4, y = 16 + Math.floor(k / cols) * c + c / 2 + (rnd() - 0.5) * 4;
      corpo += desenhaForma(forma, x, y, 9);
    }
    return { w: 32 + cols * c, h: 32 + linhas * c, corpo };
  }
  if (agrupar > 0) {
    const boxH = CELL + 10;
    let x = 8, y = 8, restante = n;
    while (restante > 0) {
      const k = Math.min(agrupar, restante), larg = k * CELL + 10;
      if (x + larg > W - 8 && x > 8) { x = 8; y += boxH + 8; }
      corpo += `<rect x="${x}" y="${y}" width="${larg}" height="${boxH}" rx="8" fill="${FUNDO}" stroke="${COR}" stroke-width="2" data-grupo="${k}"/>`;
      for (let i = 0; i < k; i++) corpo += desenhaForma(forma, x + 5 + i * CELL + CELL / 2, y + 5 + CELL / 2, 11);
      x += larg + 8; restante -= k;
    }
    return { w: W, h: y + boxH + 8, corpo };
  }
  const porLinha = 10;
  for (let i = 0; i < n; i++) corpo += desenhaForma(forma, 8 + (i % porLinha) * CELL + CELL / 2, 8 + Math.floor(i / porLinha) * CELL + CELL / 2, 11);
  return { w: W, h: 16 + Math.ceil(n / porLinha) * CELL, corpo };
}

function svgDoisConjuntos({ a, b, parear = true }) {
  const max = Math.max(a.n, b.n, 1), x0 = 44, yA = 42, yB = 112;
  const CELL = Math.min(30, Math.floor(330 / max)), R = Math.min(11, Math.floor(CELL / 2) - 2);
  let corpo = `<text x="6" y="${yA + 8}" font-size="24" font-weight="bold" fill="${COR}">${esc(a.rotulo || 'A')}</text><text x="6" y="${yB + 8}" font-size="24" font-weight="bold" fill="${COR}">${esc(b.rotulo || 'B')}</text>`;
  if (parear) for (let i = 0; i < Math.min(a.n, b.n); i++) corpo += `<line x1="${x0 + i * CELL + CELL / 2}" y1="${yA + R + 3}" x2="${x0 + i * CELL + CELL / 2}" y2="${yB - R - 3}" stroke="${GRADE}" stroke-width="2" stroke-dasharray="4 4" data-par="1"/>`;
  for (let i = 0; i < a.n; i++) corpo += desenhaForma(a.forma, x0 + i * CELL + CELL / 2, yA, R, 'data-conjunto="A"');
  for (let i = 0; i < b.n; i++) corpo += desenhaForma(b.forma, x0 + i * CELL + CELL / 2, yB, R, 'data-conjunto="B"');
  return { w: 44 + 330 + 10, h: 154, corpo };
}

const sinal = (v) => (v < 0 ? `−${-v}` : String(v)); // menos tipográfico, como nos enunciados

// Com `partes`, os valores contam frações de 1/partes e só os inteiros são escritos.
function svgReta({ min, max, rotulo_cada = 5, passo = 1, partes = 1, marcas = [] }) {
  const x0 = 24, x1 = 396, y = 72, W = 420;
  const x = (v) => r1(x0 + ((v - min) / (max - min)) * (x1 - x0));
  let corpo = `<line x1="${x0 - 10}" y1="${y}" x2="${x1 + 10}" y2="${y}" stroke="${COR}" stroke-width="3"/>`;
  for (let v = min; v <= max; v += passo) {
    const grande = (v - min) % rotulo_cada === 0;
    corpo += `<line x1="${x(v)}" y1="${y - (grande ? 12 : 7)}" x2="${x(v)}" y2="${y + (grande ? 12 : 7)}" stroke="${COR}" stroke-width="${grande ? 3 : 1.5}" data-tick="${v}"/>`;
    if (grande) corpo += `<text x="${x(v)}" y="${y + 38}" text-anchor="middle" font-size="21" fill="${COR}">${sinal(v / partes)}</text>`;
  }
  for (const m of marcas) {
    corpo += `<circle cx="${x(m.valor)}" cy="${y}" r="9" fill="${DESTAQUE}" stroke="${COR}" stroke-width="2" data-ponto="${esc(m.rotulo)}" data-valor="${m.valor}"/>`;
    corpo += `<text x="${x(m.valor)}" y="${y - 22}" text-anchor="middle" font-size="26" font-weight="bold" fill="${COR}">${esc(m.rotulo)}</text>`;
  }
  return { w: W, h: 125, corpo };
}

function svgBlocos({ c = 0, d = 0, u = 0 }) {
  const W = 360, cel = 6, lado = cel * 10; // centena = 60x60; barra = 1x10 células; quadradinho = 1x1 célula
  let x = 8, y = 8, linhaAlt = 0, corpo = '';
  const avanca = (larg) => { if (x + larg > W - 8 && x > 8) { x = 8; y += linhaAlt + 10; linhaAlt = 0; } };
  for (let i = 0; i < c; i++) {
    avanca(lado);
    corpo += `<g data-bloco="centena"><rect x="${x}" y="${y}" width="${lado}" height="${lado}" fill="${FUNDO}" stroke="${COR}" stroke-width="2"/>`;
    for (let k = 1; k < 10; k++) corpo += `<line x1="${x + k * cel}" y1="${y}" x2="${x + k * cel}" y2="${y + lado}" stroke="${GRADE}" stroke-width="0.8"/><line x1="${x}" y1="${y + k * cel}" x2="${x + lado}" y2="${y + k * cel}" stroke="${GRADE}" stroke-width="0.8"/>`;
    corpo += '</g>';
    x += lado + 10; linhaAlt = Math.max(linhaAlt, lado);
  }
  for (let i = 0; i < d; i++) {
    avanca(cel);
    corpo += `<g data-bloco="dezena"><rect x="${x}" y="${y}" width="${cel}" height="${lado}" fill="${FUNDO}" stroke="${COR}" stroke-width="2"/>`;
    for (let k = 1; k < 10; k++) corpo += `<line x1="${x}" y1="${y + k * cel}" x2="${x + cel}" y2="${y + k * cel}" stroke="${GRADE}" stroke-width="0.8"/>`;
    corpo += '</g>';
    x += cel + 10; linhaAlt = Math.max(linhaAlt, lado);
  }
  x += 8;
  for (let i = 0; i < u; i++) {
    avanca(cel);
    corpo += `<rect data-bloco="unidade" x="${x}" y="${y + lado - cel}" width="${cel}" height="${cel}" fill="${FUNDO}" stroke="${COR}" stroke-width="2"/>`;
    x += cel + 6; linhaAlt = Math.max(linhaAlt, lado);
  }
  const yl = y + linhaAlt + 24;
  corpo += `<text x="8" y="${yl}" font-size="15" fill="${COR}">placa = 100 · barra = 10 · quadradinho = 1</text>`;
  return { w: W, h: yl + 10, corpo };
}

function svgQuadroDeDez({ quadros }) {
  const CELL = 36, W = 20 + quadros.length * (5 * CELL + 24);
  let corpo = '';
  quadros.forEach((cheias, q) => {
    const ox = 12 + q * (5 * CELL + 24), oy = 12;
    corpo += `<rect x="${ox}" y="${oy}" width="${5 * CELL}" height="${2 * CELL}" fill="${FUNDO}" stroke="${COR}" stroke-width="3" data-quadro="${q}"/>`;
    corpo += `<line x1="${ox}" y1="${oy + CELL}" x2="${ox + 5 * CELL}" y2="${oy + CELL}" stroke="${COR}" stroke-width="2"/>`;
    for (let k = 1; k < 5; k++) corpo += `<line x1="${ox + k * CELL}" y1="${oy}" x2="${ox + k * CELL}" y2="${oy + 2 * CELL}" stroke="${COR}" stroke-width="2"/>`;
    for (let i = 0; i < cheias; i++) corpo += `<circle cx="${ox + (i % 5) * CELL + CELL / 2}" cy="${oy + Math.floor(i / 5) * CELL + CELL / 2}" r="13" fill="${DESTAQUE}" stroke="${COR}" stroke-width="2" data-obj="ficha"/>`;
  });
  return { w: W, h: 2 * CELL + 24, corpo };
}

const txt = (x, y, conteudo, extra = '', tam = 13) => `<text x="${r1(x)}" y="${r1(y)}" font-size="${tam}" fill="${COR}" ${extra}>${esc(conteudo)}</text>`;
const linha = (x1, y1, x2, y2, largura = 1, cor = COR, extra = '') => `<line x1="${r1(x1)}" y1="${r1(y1)}" x2="${r1(x2)}" y2="${r1(y2)}" stroke="${cor}" stroke-width="${largura}" ${extra}/>`;

/** Barra de um gráfico. A 2ª série é clara e listrada: a diferença não depende de cor. */
function barra(x, y, w, h, serie, cat, deitado) {
  let c = `<rect x="${r1(x)}" y="${r1(y)}" width="${r1(w)}" height="${r1(h)}" fill="${serie ? '#ffffff' : DESTAQUE}" stroke="${COR}" stroke-width="1.5" data-barra="${serie}" data-cat="${cat}"/>`;
  if (serie) {
    if (deitado) for (let k = x + 6; k < x + w; k += 6) c += linha(k, y, k, y + h, 2, DESTAQUE);
    else for (let k = y + 6; k < y + h; k += 6) c += linha(x, k, x + w, k, 2, DESTAQUE);
  }
  return c;
}

/** Colunas (padrão) ou barras deitadas. Título, eixos, fonte e legenda só aparecem se informados. */
function svgGrafico({ titulo, eixo_categorias, eixo_valores, categorias, series, passo, max, fonte, deitado = false }) {
  const W = 460, n = categorias.length, m = series.length;
  const topo = 30 + (m > 1 ? 26 : 0) + 10, esq = deitado ? 112 : 66, dir = 440;
  const alt = deitado ? Math.max(200, n * (m * 18 + 14)) : 200, base = topo + alt;
  let c = titulo ? txt(W / 2, 22, titulo, 'text-anchor="middle" font-weight="bold" data-titulo="1"', 16) : '';
  if (m > 1) series.forEach((sr, i) => { const x = 90 + i * 170; c += barra(x, 34, 22, 14, i, -1, deitado).replace(/ data-(barra|cat)="[^"]*"/g, '') + txt(x + 30, 46, sr.nome, `data-legenda="${i}"`); });
  const ev = (v) => deitado ? esq + (v / max) * (dir - esq) : base - (v / max) * alt;
  for (let v = 0; v <= max; v += passo) {
    if (deitado) c += linha(ev(v), topo, ev(v), base, 0.6, GRADE, `data-grade="${v}"`) + txt(ev(v), base + 16, String(v), 'text-anchor="middle"');
    else c += linha(esq, ev(v), dir, ev(v), 0.6, GRADE, `data-grade="${v}"`) + txt(esq - 8, ev(v) + 4, String(v), 'text-anchor="end"');
  }
  const faixa = (deitado ? alt : dir - esq) / n, larg = Math.min(deitado ? 18 : 34, (faixa - 12) / m);
  categorias.forEach((nome, i) => {
    const meio = (deitado ? topo : esq) + faixa * i + faixa / 2;
    series.forEach((sr, k) => {
      const ini = meio - (larg * m) / 2 + larg * k;
      c += deitado ? barra(esq, ini, ev(sr.valores[i]) - esq, larg, k, i, true) : barra(ini, ev(sr.valores[i]), larg, base - ev(sr.valores[i]), k, i, false);
    });
    c += deitado ? txt(esq - 8, meio + 4, nome, `text-anchor="end" data-nomecat="${i}"`) : txt(meio, base + 16, nome, `text-anchor="middle" data-nomecat="${i}"`);
  });
  c += linha(esq, topo, esq, base, 2) + linha(esq, base, dir, base, 2);
  const noX = deitado ? eixo_valores : eixo_categorias, noY = deitado ? eixo_categorias : eixo_valores;
  if (noX) c += txt((esq + dir) / 2, base + 36, noX, 'text-anchor="middle" data-eixo="x"');
  if (noY) c += txt(14, topo + alt / 2, noY, `text-anchor="middle" transform="rotate(-90 14 ${r1(topo + alt / 2)})" data-eixo="y"`);
  if (fonte) c += txt(8, base + 58, `Fonte: ${fonte}`, 'data-fonte="1"', 12);
  return { w: W, h: base + 68, corpo: c };
}

function svgTabela({ titulo, colunas, linhas, fonte }) {
  const W = 440, LH = 28, larg = (W - 16) / colunas.length;
  const topo = titulo ? 32 : 8, total = (linhas.length + 1) * LH;
  let c = titulo ? txt(W / 2, 22, titulo, 'text-anchor="middle" font-weight="bold" data-titulo="1"', 15) : '';
  c += `<rect x="8" y="${topo}" width="${W - 16}" height="${LH}" fill="${FUNDO}"/>`;
  [colunas, ...linhas].forEach((lin, i) => lin.forEach((v, j) => { c += txt(8 + larg * j + larg / 2, topo + LH * i + 19, String(v), `text-anchor="middle" data-celula="${i},${j}"${i === 0 ? ' font-weight="bold"' : ''}`, 14); }));
  for (let i = 0; i <= linhas.length + 1; i++) c += linha(8, topo + LH * i, W - 8, topo + LH * i, 1);
  for (let j = 0; j <= colunas.length; j++) c += linha(8 + larg * j, topo, 8 + larg * j, topo + total, 1);
  if (fonte) c += txt(8, topo + total + 18, `Fonte: ${fonte}`, 'data-fonte="1"', 12);
  return { w: W, h: topo + total + (fonte ? 28 : 8), corpo: c };
}

/** Transferidor de meia-volta com as duas escalas. `base` diz para onde aponta o lado que fica sobre o zero. */
function svgTransferidor({ abertura, base }) {
  const cx = 230, cy = 228, R = 200;
  const pt = (graus, r) => [cx + r * Math.cos((graus * Math.PI) / 180), cy - r * Math.sin((graus * Math.PI) / 180)];
  let c = `<path d="M ${cx - R} ${cy} A ${R} ${R} 0 0 1 ${cx + R} ${cy} Z" fill="${FUNDO}" stroke="${COR}" stroke-width="2"/>`;
  for (let g = 0; g <= 180; g += 5) {
    const [a, b] = pt(g, R - (g % 10 === 0 ? 14 : 8)), [d, e] = pt(g, R);
    c += linha(a, b, d, e, g % 10 === 0 ? 1.6 : 1);
  }
  // os lados do ângulo vêm antes dos números, para os números continuarem legíveis
  const g0 = base === 'direita' ? 0 : 180, g1 = base === 'direita' ? abertura : 180 - abertura;
  for (const [g, papel] of [[g0, 'base'], [g1, 'movel']]) {
    const [x, y] = pt(g, R + 16);
    c += linha(cx, cy, x, y, 3.5, DESTAQUE, `data-lado="${papel}"`);
  }
  const halo = 'text-anchor="middle" stroke="#ffffff" stroke-width="3" paint-order="stroke"';
  for (let g = 0; g <= 180; g += 10) {
    const dy = g === 0 || g === 180 ? -5 : 4;
    const [a, b] = pt(g, R - 28), [d, e] = pt(g, R - 54);
    c += txt(a, b + dy, String(180 - g), `${halo} data-fora="${g}"`, 12) + txt(d, e + dy, String(g), `${halo} font-weight="bold" data-dentro="${g}"`, 12);
  }
  c += `<circle cx="${cx}" cy="${cy}" r="5" fill="${COR}"/>`;
  return { w: 460, h: 244, corpo: c };
}

/** Planta baixa (ou vista aérea) em malha quadriculada. Cômodos e portas em quadradinhos; o Norte fica em cima. */
function svgPlanta({ cols, linhas, comodos, portas = [], cada = 1 }) {
  const CEL = 36, X = 8, Y = 34, W = Math.max(X * 2 + cols * CEL, 300);
  let c = txt(X, 20, 'N ↑ (Norte)', 'font-weight="bold"');
  c += `<rect x="${X}" y="${Y}" width="${cols * CEL}" height="${linhas * CEL}" fill="#ffffff" stroke="${GRADE}" stroke-width="1" data-cel="${CEL}"/>`;
  for (const q of comodos) c += `<rect x="${X + q.x * CEL}" y="${Y + q.y * CEL}" width="${q.w * CEL}" height="${q.h * CEL}" fill="${FUNDO}" stroke="none" data-comodo="${esc(q.nome)}"/>`;
  for (let i = 1; i < cols; i++) c += linha(X + i * CEL, Y, X + i * CEL, Y + linhas * CEL, 0.6, GRADE);
  for (let j = 1; j < linhas; j++) c += linha(X, Y + j * CEL, X + cols * CEL, Y + j * CEL, 0.6, GRADE);
  for (const q of comodos) {
    c += `<rect x="${X + q.x * CEL}" y="${Y + q.y * CEL}" width="${q.w * CEL}" height="${q.h * CEL}" fill="none" stroke="${COR}" stroke-width="3.5"/>`;
    c += txt(X + (q.x + q.w / 2) * CEL, Y + (q.y + q.h / 2) * CEL + 5, q.nome, 'text-anchor="middle" font-weight="bold" stroke="#ffffff" stroke-width="4" paint-order="stroke"', 14);
  }
  for (const p of portas) { // porta: vão de 1 quadradinho na parede que começa no ponto (x, y); 'h' deitada, 'v' em pé
    const x = X + p.x * CEL, y = Y + p.y * CEL, h = p.dir === 'h';
    // porta na parede da direita ou de baixo abre para dentro, para não sair do desenho
    const dx = !h && p.x === cols ? -1 : 1, dy = h && p.y === linhas ? -1 : 1;
    c += linha(x + (h ? 3 : 0), y + (h ? 0 : 3), x + (h ? CEL - 3 : 0), y + (h ? 0 : CEL - 3), 5, '#ffffff', `data-porta="${p.x},${p.y},${p.dir}"`);
    c += linha(x, y, x + (h ? 0 : dx * CEL * 0.8), y + (h ? dy * CEL * 0.8 : 0), 2);
    c += `<path d="M ${h ? x : x + dx * r1(CEL * 0.8)} ${h ? y + dy * r1(CEL * 0.8) : y} Q ${r1(x + dx * CEL * 0.7)} ${r1(y + dy * CEL * 0.7)} ${h ? x + CEL : x} ${h ? y : y + CEL}" fill="none" stroke="${COR}" stroke-width="1" stroke-dasharray="3 3"/>`;
  }
  c += txt(X, Y + linhas * CEL + 20, `Cada quadradinho da malha mede ${cada} m de lado.`, '', 13);
  return { w: W, h: Y + linhas * CEL + 30, corpo: c };
}

/** Retas desenhadas sobre malha, cada uma do ponto `de` ao ponto `ate` (em quadradinhos). */
function svgRetas({ cols, linhas, retas }) {
  const CEL = 30, X = 12, Y = 12;
  let c = '';
  for (let i = 0; i <= cols; i++) c += linha(X + i * CEL, Y, X + i * CEL, Y + linhas * CEL, 0.6, GRADE);
  for (let j = 0; j <= linhas; j++) c += linha(X, Y + j * CEL, X + cols * CEL, Y + j * CEL, 0.6, GRADE);
  for (const r of retas) {
    const [x1, y1] = [X + r.de[0] * CEL, Y + r.de[1] * CEL], [x2, y2] = [X + r.ate[0] * CEL, Y + r.ate[1] * CEL];
    c += linha(x1, y1, x2, y2, 3.5, DESTAQUE, `data-reta="${r.nome}" data-cel="${CEL}"`);
    c += txt(x2 + 9, y2 - 4, r.nome, 'font-weight="bold" stroke="#ffffff" stroke-width="4" paint-order="stroke"', 18);
  }
  return { w: X * 2 + cols * CEL + 14, h: Y * 2 + linhas * CEL, corpo: c };
}

/**
 * Malha quadriculada. Posições contam da esquerda (x) e do alto (y), a partir de 0.
 * formas: quadradinhos pintados (e metades, em triângulo); poligonos: vértices nos cruzamentos;
 * marcas: letra no centro de um quadradinho; eixo: linha tracejada em pé ('v') ou deitada ('h').
 */
function svgMalha({ cols, linhas, formas = [], poligonos = [], marcas = [], eixo }) {
  const CEL = 30, X = 20, Y = 20, px = (x) => X + x * CEL, py = (y) => Y + y * CEL;
  const rotulo = (x, y, t, extra = '') => txt(r1(x), r1(y), t, `text-anchor="middle" font-weight="bold" stroke="#ffffff" stroke-width="4" paint-order="stroke" ${extra}`, cols > 9 ? 22 : 16);
  let c = '';
  for (let i = 0; i <= cols; i++) c += linha(px(i), py(0), px(i), py(linhas), 0.6, GRADE);
  for (let j = 0; j <= linhas; j++) c += linha(px(0), py(j), px(cols), py(j), 0.6, GRADE);
  for (const q of formas) {
    for (const [x, y] of q.celulas || []) c += `<rect x="${px(x)}" y="${py(y)}" width="${CEL}" height="${CEL}" fill="${DESTAQUE}" fill-opacity="0.4" stroke="${COR}" stroke-width="1.5" data-pintado="${q.nome || ''}"/>`;
    for (const [x, y] of q.metades || []) c += `<polygon points="${px(x)},${py(y)} ${px(x)},${py(y + 1)} ${px(x + 1)},${py(y + 1)}" fill="${DESTAQUE}" fill-opacity="0.4" stroke="${COR}" stroke-width="1.5" data-metade="${q.nome || ''}"/>`;
    if (q.nome) { const t = [...(q.celulas || []), ...(q.metades || [])]; c += rotulo(px(Math.min(...t.map((p) => p[0]))) + CEL / 2, py(Math.min(...t.map((p) => p[1]))) - 5, q.nome); }
  }
  for (const p of poligonos) {
    c += `<polygon data-forma="${p.nome || ''}" points="${p.vertices.map(([x, y]) => `${px(x)},${py(y)}`).join(' ')}" fill="${DESTAQUE}" fill-opacity="0.16" stroke="${DESTAQUE}" stroke-width="2.5"/>`;
    const cx = p.vertices.reduce((a, v) => a + v[0], 0) / p.vertices.length, cy = p.vertices.reduce((a, v) => a + v[1], 0) / p.vertices.length;
    if (p.letras) p.vertices.forEach(([x, y], i) => { const d = Math.hypot(x - cx, y - cy) || 1; c += rotulo(px(x) + (12 * (x - cx)) / d, py(y) + (12 * (y - cy)) / d + 5, p.letras[i]); });
    if (p.nome) c += rotulo(px(cx), py(cy) + 5, p.nome);
  }
  for (const m of marcas) c += rotulo(px(m.x) + CEL / 2, py(m.y) + CEL / 2 + 6, m.texto, 'data-letra="1"');
  if (eixo) c += eixo.dir === 'v' ? linha(px(eixo.em), py(0) - 8, px(eixo.em), py(linhas) + 8, 3, COR, 'stroke-dasharray="8 5" data-eixosim="v"') : linha(px(0) - 8, py(eixo.em), px(cols) + 8, py(eixo.em), 3, COR, 'stroke-dasharray="8 5" data-eixosim="h"');
  return { w: X * 2 + cols * CEL, h: Y * 2 + linhas * CEL, corpo: c };
}

/** Fila de figuras planas ou sólidos, numa linha só até 7 (acima disso, 5 por linha), com letra opcional embaixo de cada uma. */
function svgFila({ itens }) {
  const CEL = 84, porLinha = itens.length <= 7 ? itens.length : 5, comNome = itens.some((i) => i.nome), ALT = comNome ? 108 : 84;
  const traco = `stroke="${COR}" stroke-width="2.5" stroke-linejoin="round"`;
  const poli = (pts, cor = FUNDO) => `<polygon points="${pts.map(([x, y]) => `${r1(x)},${r1(y)}`).join(' ')}" fill="${cor}" ${traco}/>`;
  const oval = (x, y, rx, ry, cor = FUNDO) => `<ellipse cx="${r1(x)}" cy="${r1(y)}" rx="${r1(rx)}" ry="${r1(ry)}" fill="${cor}" ${traco}/>`;
  const CHEIA = '#7fb2e5', SOMBRA = '#b7d2ee';
  const desenhos = {
    circulo: (x, y, r) => oval(x, y, r, r, CHEIA),
    quadrado: (x, y, r) => poli([[x - r * 0.85, y - r * 0.85], [x + r * 0.85, y - r * 0.85], [x + r * 0.85, y + r * 0.85], [x - r * 0.85, y + r * 0.85]], CHEIA),
    retangulo: (x, y, r) => poli([[x - r, y - r * 0.5], [x + r, y - r * 0.5], [x + r, y + r * 0.5], [x - r, y + r * 0.5]], CHEIA),
    triangulo: (x, y, r) => poli([[x, y - r], [x + r * 0.95, y + r * 0.7], [x - r * 0.95, y + r * 0.7]], CHEIA),
    estrela: (x, y, r) => poli(Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + (i * Math.PI) / 5, k = i % 2 ? r * 0.45 : r; return [x + k * Math.cos(a), y + k * Math.sin(a)]; }), CHEIA),
    cubo: (x, y, r) => { const l = r * 1.35, d = r * 0.55, a = x - (l + d) / 2, b = y - (l - d) / 2; return poli([[a, b], [a + d, b - d], [a + l + d, b - d], [a + l, b]], FUNDO) + poli([[a + l, b], [a + l + d, b - d], [a + l + d, b + l - d], [a + l, b + l]], SOMBRA) + poli([[a, b], [a + l, b], [a + l, b + l], [a, b + l]], CHEIA); },
    bloco: (x, y, r) => { const w = r * 1.75, h = r * 0.85, d = r * 0.45, a = x - (w + d) / 2, b = y - (h - d) / 2; return poli([[a, b], [a + d, b - d], [a + w + d, b - d], [a + w, b]], FUNDO) + poli([[a + w, b], [a + w + d, b - d], [a + w + d, b + h - d], [a + w, b + h]], SOMBRA) + poli([[a, b], [a + w, b], [a + w, b + h], [a, b + h]], CHEIA); },
    cilindro: (x, y, r) => { const w = r * 0.72, e = r * 0.28, a = y - r * 0.72, b = y + r * 0.72; return `<path d="M ${r1(x - w)} ${r1(a)} L ${r1(x - w)} ${r1(b)} A ${r1(w)} ${r1(e)} 0 0 0 ${r1(x + w)} ${r1(b)} L ${r1(x + w)} ${r1(a)}" fill="${CHEIA}" ${traco}/>` + oval(x, a, w, e); },
    cone: (x, y, r) => { const w = r * 0.8, e = r * 0.28, b = y + r * 0.68; return `<path d="M ${r1(x)} ${r1(y - r)} L ${r1(x - w)} ${r1(b)} A ${r1(w)} ${r1(e)} 0 0 0 ${r1(x + w)} ${r1(b)} Z" fill="${CHEIA}" ${traco}/>`; },
    esfera: (x, y, r) => oval(x, y, r * 0.95, r * 0.95, CHEIA) + `<ellipse cx="${r1(x)}" cy="${r1(y)}" rx="${r1(r * 0.95)}" ry="${r1(r * 0.3)}" fill="none" stroke="${COR}" stroke-width="1.5" stroke-dasharray="4 3"/><ellipse cx="${r1(x - r * 0.35)}" cy="${r1(y - r * 0.45)}" rx="${r1(r * 0.22)}" ry="${r1(r * 0.15)}" fill="#ffffff"/>`,
    piramide: (x, y, r) => { const topo = [x, y - r], fe = [x - r * 0.9, y + r * 0.5], fd = [x + r * 0.4, y + r * 0.8], td = [x + r * 0.95, y + r * 0.25]; return poli([topo, fe, fd], CHEIA) + poli([topo, fd, td], SOMBRA); },
    vaga: (x, y) => `<rect x="${r1(x - 28)}" y="${r1(y - 28)}" width="56" height="56" rx="6" fill="#ffffff" stroke="${COR}" stroke-width="2" stroke-dasharray="7 5"/>` + txt(x, y + 12, '?', 'text-anchor="middle" font-weight="bold"', 34),
  };
  let c = '';
  itens.forEach((it, i) => {
    const x = (i % porLinha) * CEL + CEL / 2 + 6, y = Math.floor(i / porLinha) * ALT + 42;
    const giro = it.giro ? ` transform="rotate(${it.giro} ${x} ${y})"` : '';
    c += `<g data-fila="${it.forma}"${giro}>${desenhos[it.forma](x, y, TAMANHOS[it.tam || 'm'].r)}</g>`;
    if (it.nome) c += txt(x, y + 55, it.nome, 'text-anchor="middle" font-weight="bold"', 20);
  });
  return { w: porLinha * CEL + 12, h: Math.ceil(itens.length / porLinha) * ALT + 4, corpo: c };
}

/** Folha de um mês: semana começando no domingo; `inicio` é o dia da semana do dia 1 (0 = domingo). */
function svgCalendario({ mes, ano, inicio, dias, marcas = [] }) {
  const CW = 46, CH = 32, X = 8, Y = 60;
  let c = txt(X + (7 * CW) / 2, 22, `${mes} de ${ano}`, 'text-anchor="middle" font-weight="bold"', 18);
  SEMANA.forEach((d, i) => { c += `<rect x="${X + i * CW}" y="34" width="${CW}" height="26" fill="${FUNDO}" stroke="${COR}" stroke-width="1"/>` + txt(X + i * CW + CW / 2, 52, d, 'text-anchor="middle" font-weight="bold"', 14); });
  const semanas = Math.ceil((inicio + dias) / 7);
  for (let j = 0; j < semanas; j++) for (let i = 0; i < 7; i++) c += `<rect x="${X + i * CW}" y="${Y + j * CH}" width="${CW}" height="${CH}" fill="none" stroke="${GRADE}" stroke-width="1"/>`;
  for (let d = 1; d <= dias; d++) {
    const p = inicio + d - 1, x = X + (p % 7) * CW + CW / 2, y = Y + Math.floor(p / 7) * CH + CH / 2;
    if (marcas.includes(d)) c += `<circle cx="${x}" cy="${y}" r="14" fill="none" stroke="${DESTAQUE}" stroke-width="3" data-marcado="${d}"/>`;
    c += txt(x, y + 5, String(d), 'text-anchor="middle"', 15);
  }
  return { w: X * 2 + 7 * CW, h: Y + semanas * CH + 8, corpo: c };
}

const par = ([x, y]) => `(${sinal(x)}, ${sinal(y)})`;

/** Plano cartesiano de -alcance a +alcance, com polígonos (vértices inteiros), pontos e retas nomeados. */
function svgPlano({ alcance, poligonos = [], pontos = [], linhas = [] }) {
  const U = 150 / alcance, O = 170, px = (x) => r1(O + x * U), py = (y) => r1(O - y * U);
  let c = '';
  for (let i = -alcance; i <= alcance; i++) c += linha(px(i), py(alcance), px(i), py(-alcance), 0.5, GRADE) + linha(px(-alcance), py(i), px(alcance), py(i), 0.5, GRADE);
  c += linha(px(-alcance), py(0), px(alcance) + 8, py(0), 2, COR, 'data-planoeixo="x"') + linha(px(0), py(-alcance), px(0), py(alcance) - 8, 2, COR, 'data-planoeixo="y"');
  c += txt(px(alcance) + 12, py(0) + 4, 'x', 'font-weight="bold"') + txt(px(0) + 6, py(alcance) - 6, 'y', 'font-weight="bold"');
  const passo = alcance > 6 ? 2 : 1;
  for (let i = -alcance; i <= alcance; i += 1) {
    if (i === 0 || i % passo) continue;
    c += txt(px(i), py(0) + 13, sinal(i), `text-anchor="middle" data-tick="${i}"`, 10) + txt(px(0) - 5, py(i) + 3, sinal(i), 'text-anchor="end"', 10);
  }
  const rotulo = (x, y, s) => txt(x, y, s, 'text-anchor="middle" font-weight="bold" stroke="#ffffff" stroke-width="4" paint-order="stroke"', 14);
  for (const p of poligonos) {
    c += `<polygon data-poligono="${p.nome}" points="${p.vertices.map(([x, y]) => `${px(x)},${py(y)}`).join(' ')}" fill="${DESTAQUE}" fill-opacity="0.16" stroke="${DESTAQUE}" stroke-width="2.5"/>`;
    const cx = p.vertices.reduce((s, v) => s + v[0], 0) / p.vertices.length, cy = p.vertices.reduce((s, v) => s + v[1], 0) / p.vertices.length;
    if (p.letras) p.vertices.forEach(([x, y], i) => { const d = Math.hypot(x - cx, y - cy) || 1; c += rotulo(r1(px(x) + (12 * (x - cx)) / d), r1(py(y) - (12 * (y - cy)) / d + 5), p.letras[i]); });
    c += rotulo(px(cx), r1(py(cy) + 5), p.nome);
  }
  // cada reta é desenhada entre dois pontos de coordenadas inteiras; o nome fica junto do segundo
  for (const l of linhas) c += linha(px(l.de[0]), py(l.de[1]), px(l.ate[0]), py(l.ate[1]), 3, DESTAQUE, `data-retaplano="${l.nome}"`) + rotulo(r1(px(l.ate[0]) + 10), r1(py(l.ate[1]) + 4), l.nome);
  for (const p of pontos) c += `<rect data-pontoplano="${p.nome}" x="${r1(px(p.x) - 4)}" y="${r1(py(p.y) - 4)}" width="8" height="8" fill="${COR}"/>` + rotulo(r1(px(p.x) + 11), r1(py(p.y) - 7), p.nome);
  return { w: 340, h: 340, corpo: c };
}

const PADROES = ['#0b4f8a', '#7fb2e5', '#14213d', '#d5e6f7', '#5a6b86', '#ffffff'];
/** Gráfico de setores. Cada setor é identificado pelo número, no desenho e na legenda (não só pela cor). */
function svgSetores({ titulo, setores, fonte }) {
  const cx = 110, cy = 140, R = 95, ponto = (g) => [r1(cx + R * Math.sin(g)), r1(cy - R * Math.cos(g))];
  let c = txt(10, 20, titulo, 'font-weight="bold" data-titulo="1"', 14), de = 0;
  setores.forEach((s, i) => {
    const ate = de + (s.pct / 100) * 2 * Math.PI, [x1, y1] = ponto(de), [x2, y2] = ponto(ate), meio = (de + ate) / 2;
    c += `<path data-setor="${i}" d="M ${cx} ${cy} L ${x1} ${y1} A ${R} ${R} 0 ${s.pct > 50 ? 1 : 0} 1 ${x2} ${y2} Z" fill="${PADROES[i]}" stroke="${COR}" stroke-width="1.5"/>`;
    c += txt(r1(cx + 0.65 * R * Math.sin(meio)), r1(cy - 0.65 * R * Math.cos(meio) + 5), String(i + 1), 'text-anchor="middle" font-weight="bold" stroke="#ffffff" stroke-width="4" paint-order="stroke"', 14);
    c += `<rect x="225" y="${r1(60 + i * 26)}" width="14" height="14" fill="${PADROES[i]}" stroke="${COR}"/>`;
    c += txt(245, 72 + i * 26, `${i + 1}. ${s.nome}: ${s.oculto ? '?' : `${s.pct}%`}`, 'data-legenda="1"', 13);
    de = ate;
  });
  if (fonte) c += txt(10, 262, `Fonte: ${fonte}`, 'data-fonte="1"', 11);
  return { w: 400, h: 272, corpo: c };
}

/** Descrições. A curta nunca traz contagens; a completa traz tudo que a figura mostra. */
/** Duas paralelas horizontais (r em cima, s embaixo) cortadas pela transversal t, com ângulos marcados. */
function svgTransversal({ angulo, marcas }) {
  const W = 360, H = 240, Y = { cima: 70, baixo: 170 }, rad = (g) => (g * Math.PI) / 180;
  const xEm = (y) => 180 + (120 - y) / Math.tan(rad(angulo));
  let c = '';
  for (const onde of ['cima', 'baixo']) {
    c += linha(20, Y[onde], 330, Y[onde], 2.5, COR, `data-paralela="${onde}"`);
    c += `<path d="M 300 ${Y[onde] - 6} L 310 ${Y[onde]} L 300 ${Y[onde] + 6}" fill="none" stroke="${COR}" stroke-width="2"/>`;
    c += txt(338, Y[onde] + 5, ONDE[onde], 'font-weight="bold"', 16);
  }
  c += linha(r1(xEm(215)), 215, r1(xEm(25)), 25, 3, DESTAQUE, 'data-trans="t"');
  c += txt(r1(xEm(25)) + 8, 22, 't', 'font-weight="bold"', 16);
  for (const m of marcas) {
    const meio = { NE: angulo / 2, NO: (angulo + 180) / 2, SO: 180 + angulo / 2, SE: 270 + angulo / 2 }[m.lado];
    // arco entre os dois lados do ângulo, para não haver dúvida sobre qual abertura a marca indica
    const [a0, a1] = { NE: [0, angulo], NO: [angulo, 180], SO: [180, 180 + angulo], SE: [180 + angulo, 360] }[m.lado];
    const ponto = (g) => `${r1(xEm(Y[m.onde]) + 20 * Math.cos(rad(g)))} ${r1(Y[m.onde] - 20 * Math.sin(rad(g)))}`;
    c += `<path d="M ${ponto(a0)} A 20 20 0 0 0 ${ponto(a1)}" fill="none" stroke="${COR}" stroke-width="1.5"/>`;
    const x = xEm(Y[m.onde]) + 42 * Math.cos(rad(meio)), y = Y[m.onde] - 42 * Math.sin(rad(meio));
    c += txt(r1(x), r1(y + 5), m.texto, `text-anchor="middle" font-weight="bold" stroke="#ffffff" stroke-width="4" paint-order="stroke" data-marca="${m.onde}"`, 15);
  }
  return { w: W, h: H, corpo: c };
}

export function descricoes(f) {
  if (f.tipo === 'fila') {
    return {
      curta: 'Fila de figuras desenhadas.',
      completa: `Da esquerda para a direita${f.itens.length > 7 ? ', continuando na linha de baixo' : ''}: ${f.itens.map((i, k) => `${i.nome ? `figura ${i.nome}` : `${k + 1}ª posição`}: ${NA_FILA[i.forma]}${i.forma !== 'vaga' && i.tam ? `, tamanho ${TAMANHOS[i.tam].nome}` : ''}${i.giro ? ', inclinada' : ''}`).join('; ')}.`,
    };
  }
  if (f.tipo === 'calendario') {
    return {
      curta: `Calendário de um mês: ${f.mes} de ${f.ano}.`,
      completa: `${f.mes} de ${f.ano} tem ${f.dias} dias. As colunas vão de domingo a sábado e o dia 1 cai em ${SEMANA_LONGA[f.inicio]}.${f.marcas?.length ? ` Há um círculo em volta de: ${f.marcas.join(', ')}.` : ''}`,
    };
  }
  if (f.tipo === 'malha') {
    const pos = ([x, y]) => `coluna ${x + 1} linha ${y + 1}`, canto = ([x, y]) => `(${x}, ${y})`;
    const partes = [
      ...(f.formas || []).map((q) => `${q.nome ? `Figura ${q.nome}` : 'Figura pintada'}: ${(q.celulas || []).length ? `quadradinhos inteiros em ${q.celulas.map(pos).join('; ')}` : ''}${(q.metades || []).length ? `; metades em ${q.metades.map(pos).join('; ')}` : ''}.`),
      ...(f.poligonos || []).map((p) => `Figura ${p.nome || 'sem nome'} com vértices nos cruzamentos ${p.vertices.map((v, i) => `${p.letras ? p.letras[i] : ''}${canto(v)}`).join(', ')}.`),
      ...(f.marcas || []).map((m) => `Letra ${m.texto} em ${pos([m.x, m.y])}.`),
      ...(f.eixo ? [`Linha tracejada ${f.eixo.dir === 'v' ? 'em pé, depois da coluna' : 'deitada, depois da linha'} ${f.eixo.em}.`] : []),
    ];
    return { curta: 'Malha quadriculada com desenhos.', completa: `Malha de ${f.cols} colunas e ${f.linhas} linhas, contadas da esquerda e do alto. ${partes.join(' ')}` };
  }
  if (f.tipo === 'plano') {
    const partes = [
      ...(f.poligonos || []).map((p) => `Polígono ${p.nome}, com vértices ${p.vertices.map((v, i) => `${p.letras ? p.letras[i] : ''}${par(v)}`).join(', ')}.`),
      ...(f.pontos || []).map((p) => `Ponto ${p.nome} em ${par([p.x, p.y])}.`),
      ...(f.linhas || []).map((l) => `Reta ${l.nome}, passando por ${par(l.de)} e por ${par(l.ate)}.`),
    ];
    return { curta: 'Plano cartesiano com os eixos x e y.', completa: `Os eixos vão de ${sinal(-f.alcance)} a ${f.alcance}. ${partes.join(' ')}` };
  }
  if (f.tipo === 'setores') {
    return {
      curta: `Gráfico de setores: ${f.titulo}.`,
      completa: `${f.setores.map((s) => `${s.nome}: ${s.oculto ? 'porcentagem não informada' : `${s.pct}%`}`).join('; ')}.${f.fonte ? ` Fonte: ${f.fonte}.` : ''}`,
    };
  }
  if (f.tipo === 'transversal') {
    return {
      curta: 'Duas retas paralelas, r e s, cortadas por uma transversal t, com ângulos marcados.',
      completa: `A reta r fica acima da reta s, e a transversal t ${f.angulo < 90 ? 'sobe' : 'desce'} da esquerda para a direita. ${f.marcas.map((m) => `No encontro de t com ${ONDE[m.onde]}, ${LADO[m.lado]}: ${m.texto}.`).join(' ')}`,
    };
  }
  if (f.tipo === 'colecao') {
    const nm = NOMES[f.forma || 'circulo'];
    const como = f.agrupar ? `organizad${nm.g === 'f' ? 'as' : 'os'} em grupos` : f.dispersar ? `espalhad${nm.g === 'f' ? 'as' : 'os'}` : 'em fileiras';
    const resto = f.agrupar && f.n % f.agrupar ? ` e um grupo menor com ${f.n % f.agrupar}` : '';
    return {
      curta: `Figura com ${nm.p} ${como}.`,
      completa: `Há ${f.n} ${f.n === 1 ? nm.s : nm.p}${f.agrupar ? `, em ${Math.floor(f.n / f.agrupar)} grupos de ${f.agrupar}${resto}` : f.dispersar ? ', espalhados pela figura' : ', em fileiras de 10'}.`,
    };
  }
  if (f.tipo === 'dois_conjuntos') {
    const na = NOMES[f.a.forma], nb = NOMES[f.b.forma];
    return {
      curta: 'Duas fileiras de figuras, uma sobre a outra' + (f.parear !== false ? ', com linhas pontilhadas ligando uma figura de cima a uma de baixo.' : '.'),
      completa: `Fileira de cima (${f.a.rotulo || 'A'}): ${f.a.n} ${f.a.n === 1 ? na.s : na.p}. Fileira de baixo (${f.b.rotulo || 'B'}): ${f.b.n} ${f.b.n === 1 ? nb.s : nb.p}.${f.parear !== false ? ' Linhas pontilhadas ligam cada figura de cima à de baixo, uma a uma, até acabar a menor fileira.' : ''}`,
    };
  }
  if (f.tipo === 'reta' && f.partes) {
    const q = (v) => (v % f.partes === 0 ? sinal(v / f.partes) : `${v < 0 ? '−' : ''}${Math.abs(v)}/${f.partes}`);
    return {
      curta: `Reta numérica de ${q(f.min)} a ${q(f.max)}, com cada unidade dividida em partes iguais e ${f.marcas.length === 1 ? 'um ponto marcado por uma letra' : 'pontos marcados por letras'}.`,
      completa: `Reta numérica de ${q(f.min)} a ${q(f.max)}, com os inteiros escritos e cada unidade dividida em ${f.partes} partes iguais. ${f.marcas.map((m) => `O ponto ${m.rotulo} está ${m.valor === 0 ? 'sobre o zero' : `${Math.abs(m.valor)} ${Math.abs(m.valor) === 1 ? 'parte' : 'partes'} à ${m.valor < 0 ? 'esquerda' : 'direita'} do zero`}.`).join(' ')}`,
    };
  }
  if (f.tipo === 'reta') {
    return {
      curta: `Reta numérica de ${sinal(f.min)} a ${sinal(f.max)}, com ${f.marcas.length === 1 ? 'um ponto marcado' : 'pontos marcados'} por letras.`,
      completa: `Reta numérica de ${sinal(f.min)} a ${sinal(f.max)}, com números escritos de ${f.rotulo_cada} em ${f.rotulo_cada}. ${f.marcas.map((m) => `O ponto ${m.rotulo} está sobre o número ${sinal(m.valor)}.`).join(' ')}`,
    };
  }
  if (f.tipo === 'blocos') {
    return {
      curta: 'Blocos de contagem: placas quadriculadas grandes, barras e quadradinhos. Cada placa vale 100, cada barra vale 10 e cada quadradinho vale 1.',
      completa: `${f.c || 0} ${f.c === 1 ? 'placa' : 'placas'} de 100, ${f.d || 0} ${f.d === 1 ? 'barra' : 'barras'} de 10 e ${f.u || 0} ${f.u === 1 ? 'quadradinho' : 'quadradinhos'} de 1.`,
    };
  }
  if (f.tipo === 'grafico') {
    const partes = [];
    if (f.titulo) partes.push(`Título: ${f.titulo}.`);
    if (f.eixo_categorias) partes.push(`Eixo das categorias: ${f.eixo_categorias}.`);
    if (f.eixo_valores) partes.push(`Eixo dos valores: ${f.eixo_valores}.`);
    partes.push(`A escala vai de 0 a ${f.max}, de ${f.passo} em ${f.passo}.`);
    for (const [i, sr] of f.series.entries()) {
      const nome = f.series.length > 1 ? `${sr.nome} (${i ? 'listrada' : 'cheia'}): ` : '';
      partes.push(`${nome}${f.categorias.map((k, j) => `${k}, ${sr.valores[j]}`).join('; ')}.`);
    }
    if (f.fonte) partes.push(`Fonte: ${f.fonte}.`);
    return { curta: f.deitado ? 'Gráfico de barras deitadas.' : 'Gráfico de colunas em pé.', completa: partes.join(' ') };
  }
  if (f.tipo === 'tabela') {
    return {
      curta: 'Tabela com dados organizados em linhas e colunas.',
      completa: `${f.titulo ? `Título: ${f.titulo}. ` : ''}${f.linhas.map((l) => f.colunas.map((c, j) => `${c}: ${l[j]}`).join(', ')).join('. ')}.${f.fonte ? ` Fonte: ${f.fonte}.` : ''}`,
    };
  }
  if (f.tipo === 'transferidor') {
    const marca = f.base === 'direita' ? f.abertura : 180 - f.abertura;
    return {
      curta: 'Um ângulo desenhado sobre um transferidor, com o vértice no centro e um lado na linha de base.',
      completa: `O lado da base aponta para a ${f.base}. O outro lado passa pela marca que, na escala de dentro, é ${marca} e, na escala de fora, é ${180 - marca}. A escala de dentro começa em zero à direita; a de fora, à esquerda.`,
    };
  }
  if (f.tipo === 'planta') {
    return {
      curta: 'Desenho visto de cima sobre uma malha quadriculada, com o Norte no alto.',
      completa: `Cada quadradinho mede ${f.cada || 1} m. Malha de ${f.cols} por ${f.linhas}. ${f.comodos.map((q) => `${q.nome}: começa ${q.x} quadradinhos a partir da esquerda e ${q.y} a partir do alto, com ${q.w} de largura e ${q.h} de altura`).join('. ')}.${(f.portas || []).map((p) => ` Há uma porta na parede ${p.dir === 'h' ? 'deitada' : 'em pé'} que começa no ponto (${p.x}, ${p.y}).`).join('')}`,
    };
  }
  if (f.tipo === 'retas') {
    return {
      curta: 'Segmentos de reta identificados por letras, desenhados sobre uma malha quadriculada.',
      completa: f.retas.map((r) => {
        const dx = r.ate[0] - r.de[0], dy = r.de[1] - r.ate[1];
        return `A reta ${r.nome} sai do ponto (${r.de[0]}, ${r.de[1]}) e anda ${Math.abs(dx)} para a ${dx < 0 ? 'esquerda' : 'direita'} e ${Math.abs(dy)} para ${dy < 0 ? 'baixo' : 'cima'}.`;
      }).join(' '),
    };
  }
  return {
    curta: `${f.quadros.length === 1 ? 'Um quadro' : 'Quadros'} de dez casas (5 em cima e 5 embaixo), com algumas fichas.`,
    completa: f.quadros.map((n, i) => `Quadro ${i + 1}: ${n} ${n === 1 ? 'ficha' : 'fichas'} e ${10 - n} ${10 - n === 1 ? 'casa vazia' : 'casas vazias'}.`).join(' '),
  };
}

export function validarFigura(f) {
  const bad = (m) => { throw new Error(`figura inválida: ${m}`); };
  if (!f || !TIPOS_FIGURA.includes(f.tipo)) bad('tipo desconhecido');
  const int = (v, a, b, nome) => { if (!Number.isInteger(v) || v < a || v > b) bad(`${nome} fora de ${a}..${b}`); };
  if (f.tipo === 'colecao') {
    int(f.n, 1, f.dispersar ? 96 : 60, 'n');
    if (f.forma && !FORMAS.includes(f.forma)) bad('forma');
    if (f.agrupar !== undefined) int(f.agrupar, 0, 10, 'agrupar');
  } else if (f.tipo === 'dois_conjuntos') {
    for (const k of ['a', 'b']) {
      int(f[k]?.n, 0, 20, `${k}.n`);
      if (!FORMAS.includes(f[k].forma)) bad(`${k}.forma`);
      if (f[k].rotulo !== undefined && !/^[A-Z]$/.test(f[k].rotulo)) bad(`${k}.rotulo (uma letra maiúscula)`);
    }
    if (f.a.forma === f.b.forma) bad('os dois conjuntos precisam de formas diferentes (não só cor)');
  } else if (f.tipo === 'reta') {
    int(f.min, -1000, 1000, 'min'); int(f.max, f.min + 1, 1000, 'max'); int(f.rotulo_cada, 1, 100, 'rotulo_cada');
    if (f.min < 0 && f.min % f.rotulo_cada !== 0) bad('com mínimo negativo, min precisa ser múltiplo de rotulo_cada, para o zero ser escrito');
    if (f.passo !== undefined) int(f.passo, 1, 100, 'passo');
    if (f.partes !== undefined) {
      int(f.partes, 2, 10, 'partes');
      if (f.rotulo_cada !== f.partes || f.min % f.partes !== 0 || f.max % f.partes !== 0 || (f.passo ?? 1) !== 1) bad('com partes, rotulo_cada = partes, min e max inteiros e um traço por parte');
    }
    if (!Array.isArray(f.marcas) || !f.marcas.length || f.marcas.length > 4) bad('marcas');
    for (const m of f.marcas) { int(m.valor, f.min, f.max, 'valor'); if (!/^[A-Z]$/.test(m.rotulo)) bad('rótulo'); }
    if ((f.max - f.min) / (f.passo || 1) > 120) bad('ticks demais');
  } else if (f.tipo === 'blocos') {
    int(f.c ?? 0, 0, 9, 'c'); int(f.d ?? 0, 0, 20, 'd'); int(f.u ?? 0, 0, 20, 'u');
  } else if (f.tipo === 'quadro_de_dez') {
    if (!Array.isArray(f.quadros) || f.quadros.length < 1 || f.quadros.length > 3) bad('quadros');
    for (const q of f.quadros) int(q, 0, 10, 'ficha');
  } else if (f.tipo === 'grafico') {
    const cabe = (t, n, nome) => { if (t !== undefined && (typeof t !== 'string' || !t || t.length > n)) bad(`${nome} com mais de ${n} letras`); };
    cabe(f.titulo, 52, 'título'); cabe(f.eixo_categorias, 40, 'eixo'); cabe(f.eixo_valores, 28, 'eixo'); cabe(f.fonte, 60, 'fonte');
    if (!Array.isArray(f.categorias) || f.categorias.length < 2 || f.categorias.length > 6) bad('categorias');
    for (const k of f.categorias) cabe(k, f.deitado ? 12 : Math.floor(370 / f.categorias.length / 7.5), 'categoria');
    if (!Array.isArray(f.series) || f.series.length < 1 || f.series.length > 2) bad('séries');
    int(f.passo, 1, 1000, 'passo'); int(f.max, f.passo, 10000, 'max');
    if (f.max % f.passo || f.max / f.passo > 10) bad('escala');
    for (const sr of f.series) {
      if (f.series.length > 1) cabe(sr.nome ?? '', 18, 'nome da série');
      if (!Array.isArray(sr.valores) || sr.valores.length !== f.categorias.length) bad('valores');
      // todo valor cai exatamente em uma linha da escala: a leitura não pode depender de olhômetro
      for (const v of sr.valores) { int(v, 0, f.max, 'valor'); if (v % f.passo) bad('valor fora das linhas da escala'); }
    }
  } else if (f.tipo === 'tabela') {
    if (!Array.isArray(f.colunas) || f.colunas.length < 2 || f.colunas.length > 4) bad('colunas');
    if (!Array.isArray(f.linhas) || !f.linhas.length || f.linhas.length > 7) bad('linhas');
    for (const l of [f.colunas, ...f.linhas]) {
      if (!Array.isArray(l) || l.length !== f.colunas.length) bad('linha incompleta');
      for (const v of l) if (String(v).length > Math.floor(424 / f.colunas.length / 8)) bad(`célula larga: ${v}`);
    }
    if (f.titulo && f.titulo.length > 52) bad('título');
  } else if (f.tipo === 'transferidor') {
    int(f.abertura, 5, 175, 'abertura');
    if (f.abertura % 5) bad('abertura fora das marcas de 5 graus');
    if (!['direita', 'esquerda'].includes(f.base)) bad('base');
  } else if (f.tipo === 'planta') {
    int(f.cols, 3, 12, 'cols'); int(f.linhas, 3, 10, 'linhas');
    if (f.cada !== undefined) int(f.cada, 1, 100, 'cada');
    if (!Array.isArray(f.comodos) || !f.comodos.length || f.comodos.length > 8) bad('cômodos');
    const usado = new Set(), nomes = new Set();
    for (const q of f.comodos) {
      int(q.x, 0, f.cols - 1, 'x'); int(q.y, 0, f.linhas - 1, 'y'); int(q.w, 1, f.cols - q.x, 'w'); int(q.h, 1, f.linhas - q.y, 'h');
      if (typeof q.nome !== 'string' || !q.nome || q.nome.length * 8.5 > q.w * 36) bad(`nome não cabe: ${q.nome}`);
      if (nomes.has(q.nome)) bad('nome repetido');
      nomes.add(q.nome);
      for (let i = q.x; i < q.x + q.w; i++) for (let j = q.y; j < q.y + q.h; j++) { if (usado.has(`${i},${j}`)) bad('cômodos sobrepostos'); usado.add(`${i},${j}`); }
    }
    for (const p of f.portas || []) {
      if (!['h', 'v'].includes(p.dir)) bad('porta');
      int(p.x, 0, p.dir === 'h' ? f.cols - 1 : f.cols, 'porta.x'); int(p.y, 0, p.dir === 'v' ? f.linhas - 1 : f.linhas, 'porta.y');
    }
  } else if (f.tipo === 'transversal') {
    int(f.angulo, 40, 140, 'angulo');
    if (f.angulo === 90) bad('transversal perpendicular');
    if (!Array.isArray(f.marcas) || f.marcas.length < 1 || f.marcas.length > 4) bad('marcas');
    const usadas = new Set();
    for (const m of f.marcas) {
      if (!ONDE[m.onde] || !LADO[m.lado] || usadas.has(m.onde + m.lado)) bad('posição da marca');
      usadas.add(m.onde + m.lado);
      if (!/^(\d{1,3}°|[a-z])$/.test(m.texto)) bad('texto da marca');
      // um número escrito no desenho tem de ser a medida que o desenho mostra naquela região
      if (m.texto.endsWith('°') && Number(m.texto.slice(0, -1)) !== medidaNa(f.angulo, m.lado)) bad('medida não confere com o desenho');
    }
  } else if (f.tipo === 'plano') {
    int(f.alcance, 4, 12, 'alcance');
    const nomes = new Set(), dentro = (v) => { int(v?.[0], -f.alcance, f.alcance, 'x'); int(v?.[1], -f.alcance, f.alcance, 'y'); };
    const nome = (n) => { if (!/^[A-Z]'?$/.test(n) || nomes.has(n)) bad('nome no plano'); nomes.add(n); };
    if (!(f.poligonos?.length || f.pontos?.length || f.linhas?.length)) bad('plano vazio');
    for (const l of f.linhas || []) {
      if (!/^[a-z]$/.test(l.nome) || nomes.has(l.nome)) bad('nome da reta no plano');
      nomes.add(l.nome); dentro(l.de); dentro(l.ate);
      if (l.de[0] === l.ate[0] && l.de[1] === l.ate[1]) bad('reta sem comprimento');
    }
    for (const p of f.poligonos || []) {
      nome(p.nome);
      if (!Array.isArray(p.vertices) || p.vertices.length < 3 || p.vertices.length > 8) bad('vértices');
      p.vertices.forEach(dentro);
      if (p.letras && p.letras.length !== p.vertices.length) bad('letras');
    }
    for (const p of f.pontos || []) { nome(p.nome); dentro([p.x, p.y]); }
  } else if (f.tipo === 'setores') {
    if (!f.titulo || !Array.isArray(f.setores) || f.setores.length < 2 || f.setores.length > 6) bad('setores');
    for (const s of f.setores) { if (!s.nome || s.nome.length > 16) bad('nome do setor'); int(s.pct, 1, 99, 'pct'); }
    if (f.setores.reduce((a, s) => a + s.pct, 0) !== 100) bad('os setores precisam somar 100%');
  } else if (f.tipo === 'retas') {
    int(f.cols, 4, 14, 'cols'); int(f.linhas, 4, 12, 'linhas');
    if (!Array.isArray(f.retas) || f.retas.length < 2 || f.retas.length > 5) bad('retas');
    const nomes = new Set();
    for (const r of f.retas) {
      if (!/^[a-z]$/.test(r.nome) || nomes.has(r.nome)) bad('nome da reta');
      nomes.add(r.nome);
      for (const p of [r.de, r.ate]) { int(p?.[0], 0, f.cols, 'x'); int(p?.[1], 0, f.linhas, 'y'); }
      if (Math.hypot(r.ate[0] - r.de[0], r.ate[1] - r.de[1]) < 2) bad('reta curta');
    }
  }
  if (f.tipo === 'malha') {
    int(f.cols, 3, 14, 'cols'); int(f.linhas, 2, 12, 'linhas');
    if (!(f.formas?.length || f.poligonos?.length || f.marcas?.length)) bad('malha vazia');
    const usadas = new Set();
    const celula = (p) => { int(p?.[0], 0, f.cols - 1, 'x'); int(p?.[1], 0, f.linhas - 1, 'y'); if (usadas.has(String(p))) bad('quadradinho repetido'); usadas.add(String(p)); };
    for (const q of f.formas || []) {
      if (q.nome !== undefined && !/^[A-Z]$/.test(q.nome)) bad('nome da figura na malha');
      if (!((q.celulas?.length || 0) + (q.metades?.length || 0))) bad('figura sem quadradinhos');
      (q.celulas || []).forEach(celula); (q.metades || []).forEach(celula);
    }
    for (const p of f.poligonos || []) {
      if (p.nome !== undefined && !/^[A-Z]$/.test(p.nome)) bad('nome do polígono na malha');
      if (!Array.isArray(p.vertices) || p.vertices.length < 3 || p.vertices.length > 8) bad('vértices');
      for (const v of p.vertices) { int(v?.[0], 0, f.cols, 'x'); int(v?.[1], 0, f.linhas, 'y'); }
      if (p.letras && p.letras.length !== p.vertices.length) bad('letras');
    }
    for (const m of f.marcas || []) { if (!/^[A-Z]$/.test(m.texto)) bad('letra da marca'); celula([m.x, m.y]); }
    if (f.eixo) { if (!['v', 'h'].includes(f.eixo.dir)) bad('eixo'); int(f.eixo.em, 1, (f.eixo.dir === 'v' ? f.cols : f.linhas) - 1, 'eixo.em'); }
  }
  if (f.tipo === 'fila') {
    if (!Array.isArray(f.itens) || !f.itens.length || f.itens.length > 10) bad('fila de 1 a 10 figuras');
    for (const i of f.itens) {
      if (!FORMAS_FILA.includes(i.forma)) bad('forma da fila');
      if (i.tam !== undefined && !TAMANHOS[i.tam]) bad('tamanho');
      if (i.giro !== undefined) int(i.giro, 1, 359, 'giro');
      if (i.nome !== undefined && !/^[A-Z]$/.test(i.nome)) bad('letra na fila');
    }
  }
  if (f.tipo === 'calendario') {
    if (typeof f.mes !== 'string' || !f.mes || f.mes.length > 12) bad('mês');
    int(f.ano, 2000, 2100, 'ano'); int(f.inicio, 0, 6, 'inicio'); int(f.dias, 28, 31, 'dias');
    for (const d of f.marcas || []) int(d, 1, f.dias, 'dia marcado');
  }
  return f;
}

let contador = 0;
/**
 * HTML da figura: <figure> com <svg role="img"> e, se pedido, a descrição completa em texto.
 * Sem `teste: true`, os atributos data-* (que contam elementos e trazem valores) são removidos.
 */
export function renderFigura(f, { descricaoCompleta = false, teste = false } = {}) {
  validarFigura(f);
  const g = f.tipo === 'colecao' ? svgColecao(f)
    : f.tipo === 'dois_conjuntos' ? svgDoisConjuntos(f)
    : f.tipo === 'reta' ? svgReta({ passo: 1, ...f })
    : f.tipo === 'blocos' ? svgBlocos(f) : f.tipo === 'quadro_de_dez' ? svgQuadroDeDez(f)
    : f.tipo === 'grafico' ? svgGrafico(f) : f.tipo === 'tabela' ? svgTabela(f)
    : f.tipo === 'transferidor' ? svgTransferidor(f) : f.tipo === 'planta' ? svgPlanta(f) : f.tipo === 'transversal' ? svgTransversal(f) : f.tipo === 'plano' ? svgPlano(f) : f.tipo === 'setores' ? svgSetores(f) : f.tipo === 'malha' ? svgMalha(f) : f.tipo === 'fila' ? svgFila(f) : f.tipo === 'calendario' ? svgCalendario(f) : svgRetas(f);
  const d = descricoes(f);
  const id = `fig${++contador}`;
  const corpo = teste ? g.corpo : g.corpo.replace(/ data-[a-z]+="[^"]*"/g, '');
  return `<figure class="figura"><svg role="img" aria-labelledby="${id}t" viewBox="0 0 ${g.w} ${g.h}" width="100%" style="max-width:${Math.min(g.w, 480)}px" xmlns="http://www.w3.org/2000/svg"><title id="${id}t">${esc(d.curta)}</title><rect x="0" y="0" width="${g.w}" height="${g.h}" fill="#ffffff"/>${corpo}</svg>${descricaoCompleta ? `<figcaption><strong>Descrição completa da figura:</strong> ${esc(d.completa)}</figcaption>` : ''}</figure>`;
}

/** Elementos do SVG de teste que têm o atributo pedido, com todos os atributos e o texto. */
function elementos(html, atributo) {
  return [...html.matchAll(/<(line|rect|text|polygon|path)\b([^>]*?)\/?>([^<]*)/g)]
    .map((m) => ({ ...Object.fromEntries([...m[2].matchAll(/([a-z0-9-]+)="([^"]*)"/g)].map((a) => [a[1], a[2]])), texto: m[3] }))
    .filter((e) => atributo in e);
}

/** Lê do DESENHO (posições e tamanhos, não do objeto da figura) o que o estudante enxerga. */
function lerDesenho(html) {
  const n = Number;
  const grade = elementos(html, 'data-grade');
  let barras = [];
  if (grade.length) {
    const deitado = grade[0].x1 === grade[0].x2;
    const pos = (g) => n(deitado ? g.x1 : g.y1);
    const [g0, g1] = [grade[0], grade[grade.length - 1]];
    const porPixel = (n(g1['data-grade']) - n(g0['data-grade'])) / (pos(g1) - pos(g0));
    barras = elementos(html, 'data-barra').map((b) => ({ serie: n(b['data-barra']), cat: n(b['data-cat']), valor: Math.round(n(deitado ? b.width : b.height) * Math.abs(porPixel)) }));
  }
  const lados = Object.fromEntries(elementos(html, 'data-lado').map((l) => [l['data-lado'], Math.atan2(n(l.y1) - n(l.y2), n(l.x2) - n(l.x1))]));
  // paralelas e transversal: a inclinação e a região de cada marca saem das coordenadas desenhadas
  const trans = elementos(html, 'data-trans')[0];
  let marcas = [];
  if (trans) {
    const [x1, y1, x2, y2] = [trans.x1, trans.y1, trans.x2, trans.y2].map(n);
    const inclinacao = (Math.atan2(y1 - y2, x2 - x1) * 180) / Math.PI;
    const alturas = Object.fromEntries(elementos(html, 'data-paralela').map((l) => [l['data-paralela'], n(l.y1)]));
    marcas = elementos(html, 'data-marca').map((m) => {
      const y = alturas[m['data-marca']], x = x1 + ((x2 - x1) * (y - y1)) / (y2 - y1);
      const direcao = ((Math.atan2(y - (n(m.y) - 5), n(m.x) - x) * 180) / Math.PI + 360) % 360;
      const naAbertura = direcao % 180 < inclinacao;
      return { onde: m['data-marca'], texto: m.texto, medida: Math.round(naAbertura ? inclinacao : 180 - inclinacao) };
    });
  }
  // plano cartesiano: origem pelos eixos, unidade pela posição do número escrito no eixo x
  const eixos = Object.fromEntries(elementos(html, 'data-planoeixo').map((e) => [e['data-planoeixo'], e]));
  let plano = null;
  if (eixos.x) {
    const ox = n(eixos.y.x1), oy = n(eixos.x.y1), tick = elementos(html, 'data-tick').at(-1);
    const u = (n(tick.x) - ox) / n(tick['data-tick']);
    const coord = (x, y) => [Math.round((x - ox) / u), Math.round((oy - y) / u)];
    plano = {
      poligonos: elementos(html, 'data-poligono').map((p) => ({ nome: p['data-poligono'], vertices: p.points.split(' ').map((s) => coord(...s.split(',').map(n))) })),
      linhas: elementos(html, 'data-retaplano').map((l) => ({ nome: l['data-retaplano'], de: coord(n(l.x1), n(l.y1)), ate: coord(n(l.x2), n(l.y2)) })),
      pontos: elementos(html, 'data-pontoplano').map((p) => ({ nome: p['data-pontoplano'], em: coord(n(p.x) + 4, n(p.y) + 4) })),
    };
  }
  // setores: a porcentagem sai do ângulo entre os dois raios desenhados
  const setores = elementos(html, 'data-setor').map((s) => {
    const [cx, cy, x1, y1, , , , grande, , x2, y2] = s.d.match(/-?\d+(\.\d+)?/g).map(n);
    let volta = Math.atan2(x2 - cx, cy - y2) - Math.atan2(x1 - cx, cy - y1);
    if (volta <= 0) volta += 2 * Math.PI;
    return { pct: Math.round((volta / (2 * Math.PI)) * 100), grande };
  });
  const malha = elementos(html, 'data-cel')[0];
  const cel = malha ? n(malha['data-cel']) : 0;
  return {
    barras,
    marcas,
    plano,
    setores: setores.map((s) => s.pct),
    categorias: elementos(html, 'data-nomecat').map((e) => e.texto),
    legenda: elementos(html, 'data-legenda').map((e) => e.texto),
    titulo: elementos(html, 'data-titulo')[0]?.texto ?? null,
    fonte: elementos(html, 'data-fonte')[0]?.texto ?? null,
    eixos: Object.fromEntries(elementos(html, 'data-eixo').map((e) => [e['data-eixo'], e.texto])),
    celulas: elementos(html, 'data-celula').reduce((t, e) => { const [i, j] = e['data-celula'].split(',').map(n); (t[i] ||= [])[j] = e.texto; return t; }, []),
    angulo: lados.base === undefined ? null : Math.round((Math.acos(Math.cos(lados.movel - lados.base)) * 180) / Math.PI),
    ladoBase: lados.base === undefined ? null : Math.cos(lados.base) > 0 ? 'direita' : 'esquerda',
    comodos: elementos(html, 'data-comodo').map((r) => ({ nome: r['data-comodo'], x: (n(r.x) - n(malha.x)) / cel, y: (n(r.y) - n(malha.y)) / cel, w: n(r.width) / cel, h: n(r.height) / cel })),
    portas: elementos(html, 'data-porta').map((e) => e['data-porta']),
    retas: elementos(html, 'data-reta').map((l) => ({ nome: l['data-reta'], dx: (n(l.x2) - n(l.x1)) / n(l['data-cel']), dy: (n(l.y1) - n(l.y2)) / n(l['data-cel']) })),
  };
}

/** Conta os elementos desenhados (só testes: exige renderFigura com teste: true). */
export function contarDesenho(html) {
  const c = (re) => (html.match(re) || []).length;
  return {
    objetos: c(/data-obj="(estrela|circulo|quadrado|triangulo)"/g),
    porForma: Object.fromEntries(FORMAS.map((k) => [k, c(new RegExp(`data-obj="${k}"`, 'g'))])),
    fichas: c(/data-obj="ficha"/g),
    centenas: c(/data-bloco="centena"/g), dezenas: c(/data-bloco="dezena"/g), unidades: c(/data-bloco="unidade"/g),
    conjuntoA: c(/data-conjunto="A"/g), conjuntoB: c(/data-conjunto="B"/g), pares: c(/data-par="1"/g),
    grupos: [...html.matchAll(/data-grupo="(\d+)"/g)].map((m) => Number(m[1])),
    pontos: [...html.matchAll(/data-ponto="([A-Z])" data-valor="(-?\d+)"/g)].map((m) => ({ rotulo: m[1], valor: Number(m[2]) })),
    quadros: c(/data-quadro="\d+"/g),
    ...lerDesenho(html),
  };
}
