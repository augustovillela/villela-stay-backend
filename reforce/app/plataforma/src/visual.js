/**
 * Identidade "Cada treino conta": folha de estilo, desenhos em SVG e as frases de cada momento.
 * Tudo é HTML e CSS puros: a política de segurança não permite script nem imagem de fora.
 */

export const CSS = `
:root{--fundo:#f7f9fd;--cartao:#fff;--texto:#132a52;--suave:#4a5a78;--marca:#153a7a;--marca2:#0f2c5f;--verde:#15803d;--verde-claro:#e3f6e8;--amarelo:#ffc83d;--amarelo-claro:#fff3cf;--borda:#d5deee;--aviso:#6b4500;--avisofundo:#fff4da}
*{box-sizing:border-box}
body{margin:0;font:1.0625rem/1.55 ui-rounded,"Segoe UI",system-ui,sans-serif;color:var(--texto);background:var(--fundo)}
a{color:var(--marca)}
a:focus-visible,button:focus-visible,input:focus-visible,select:focus-visible,textarea:focus-visible,summary:focus-visible{outline:3px solid #e08a00;outline-offset:3px}
.pular{position:absolute;left:-999px}.pular:focus{left:8px;top:8px;background:#fff;color:var(--marca);padding:.5rem;z-index:9}
header{background:var(--marca2);color:#fff;border-bottom:5px solid var(--amarelo)}
header .dentro{max-width:64rem;margin:0 auto;padding:.7rem 1rem;display:flex;align-items:center;justify-content:space-between;gap:.75rem;flex-wrap:wrap}
header a{color:#fff;text-decoration:none}
.marca-site{display:flex;align-items:center;gap:.55rem;font-weight:800;font-size:1.15rem}
.lema{font-size:.95rem;color:#ffe59a;font-weight:700}
main{max-width:64rem;margin:0 auto;padding:1rem 1rem 3rem}
h1{font-size:clamp(1.6rem,5vw,2.3rem);line-height:1.15;margin:.6rem 0 .8rem;letter-spacing:-.01em}
h2{font-size:1.35rem;margin:1.8rem 0 .7rem}h3{font-size:1.1rem;margin:1rem 0 .4rem}
nav[aria-label=Trilha] ol{list-style:none;padding:0;margin:0;display:flex;flex-wrap:wrap;gap:.3rem;font-size:.9rem;color:var(--suave)}
nav[aria-label=Trilha] li+li::before{content:"›";margin-right:.3rem}
.grade{display:grid;grid-template-columns:repeat(auto-fill,minmax(15rem,1fr));gap:.85rem;padding:0;list-style:none}
.cartao{display:block;border:1px solid var(--borda);border-bottom:4px solid var(--borda);border-radius:1rem;padding:.9rem 1rem;text-decoration:none;background:var(--cartao)}
a.cartao:hover{border-color:var(--marca)}
.cartao strong{display:block}.cartao span{display:block;color:var(--suave);font-size:.95rem}
input,select,textarea{font:inherit;padding:.6rem .7rem;border:2px solid var(--borda);border-radius:.7rem;background:#fff;color:var(--texto);max-width:100%}
input[type=radio],input[type=checkbox]{width:1.25rem;height:1.25rem;vertical-align:-.2rem}
button,.botao{display:inline-block;font:inherit;font-weight:700;min-height:3rem;padding:.65rem 1.25rem;background:var(--marca);color:#fff;border:0;border-bottom:4px solid var(--marca2);border-radius:.85rem;cursor:pointer;text-decoration:none;transition:transform .12s}
button.claro{background:#fff;color:var(--marca);border:2px solid var(--borda);border-bottom-width:4px}
button:hover,.botao:hover{transform:translateY(-1px)}button:active,.botao:active{transform:translateY(1px)}
.botao.grande,.grande button{font-size:1.2rem;min-height:3.5rem;padding:.8rem 1.8rem;background:var(--verde);border-color:#0d5c2a}
.botao.claro{background:#fff;color:var(--marca);border:2px solid var(--borda);border-bottom-width:4px}
.abertura{display:grid;grid-template-columns:1.1fr .9fr;gap:1.5rem;align-items:center;background:linear-gradient(140deg,#fff 55%,var(--amarelo-claro));border:1px solid var(--borda);border-radius:1.5rem;padding:clamp(1.1rem,4vw,2.2rem)}
.abertura h1{font-size:clamp(2.1rem,8vw,3.4rem);margin:.2rem 0 .6rem}
.abertura p{font-size:1.15rem;margin:.4rem 0 1rem}
.acoes{display:flex;gap:.7rem;flex-wrap:wrap;align-items:center}
.desenho{width:100%;height:auto;max-height:17rem}
.percurso{list-style:none;padding:0;display:grid;grid-template-columns:repeat(3,1fr);gap:.85rem;counter-reset:etapa}
.percurso li{background:var(--cartao);border:1px solid var(--borda);border-radius:1rem;padding:.9rem;text-align:center;position:relative}
.percurso li+li::before{content:"";position:absolute;left:-.95rem;top:2.4rem;width:1rem;border-top:4px dotted var(--amarelo)}
.percurso svg{width:3.2rem;height:3.2rem}.percurso strong{display:block;font-size:1.15rem}.percurso span{color:var(--suave);font-size:.95rem}
.proxima{background:var(--marca);color:#fff;border-radius:1.5rem;padding:clamp(1.1rem,4vw,1.8rem);margin:.5rem 0}
.proxima h2{margin:.1rem 0 .2rem;font-size:clamp(1.4rem,5vw,2rem)}
.proxima .materia{display:inline-block;background:var(--amarelo);color:var(--marca2);border-radius:2rem;padding:.1rem .8rem;font-weight:800;font-size:.9rem}
.proxima .frase{color:#dbe6ff;margin:.9rem 0 .5rem;font-size:1rem}
.marco{display:flex;gap:.7rem;align-items:center;background:var(--verde-claro);border:2px solid #8fd3a3;border-radius:1rem;padding:.7rem 1rem;font-weight:700;margin:.8rem 0}
.marco svg{flex:none;width:2.2rem;height:2.2rem}
.recado{background:var(--amarelo-claro);border-radius:1rem;padding:.8rem 1rem;margin:1rem 0}
.fora{display:flex;gap:.8rem;align-items:flex-start;background:var(--cartao);border:2px dashed var(--borda);border-radius:1rem;padding:.8rem 1rem;margin:1.5rem 0}
.fora h2{margin:0;font-size:1rem}.fora p{margin:.2rem 0 0}.fora svg{flex:none;width:2.4rem;height:2.4rem}
.materias{list-style:none;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(16rem,1fr));gap:.85rem}
.materias li{background:var(--cartao);border:1px solid var(--borda);border-bottom:4px solid var(--borda);border-radius:1rem;padding:.9rem 1rem;display:flex;flex-direction:column;gap:.5rem}
.materias li form{margin-top:auto}.materias p{margin:0;color:var(--suave)}
progress{width:100%;height:.8rem;accent-color:var(--verde)}
.caixa{background:var(--cartao);border:1px solid var(--borda);border-radius:1.2rem;padding:clamp(1rem,4vw,1.6rem);max-width:36rem}
.caixa input[type=text],.caixa input:not([type]),.caixa input[type=password]{width:100%}
fieldset{border:0;padding:0;margin:0}fieldset label{display:block;background:var(--cartao);border:2px solid var(--borda);border-radius:.85rem;padding:.75rem .9rem;cursor:pointer}
fieldset label:focus-within{border-color:var(--marca)}
video{width:100%;border-radius:1rem;background:#000}
.leitura{background:var(--cartao);border:1px solid var(--borda);border-left:6px solid var(--amarelo);border-radius:1rem;padding:.6rem 1rem;margin:.8rem 0}
.leitura summary{cursor:pointer;font-weight:800;padding:.4rem 0}.leitura h3{margin:.8rem 0 .1rem;font-size:1rem}.leitura p{margin:.2rem 0 .5rem}
.postit{background:#fff3a6;border-radius:.3rem .3rem 1.2rem .3rem;box-shadow:0 6px 16px rgba(19,42,82,.2);padding:.6rem 1rem;margin:1rem 0;transform:rotate(-.6deg)}
.postit summary{cursor:pointer;font-weight:800;padding:.4rem 0}.postit p{margin:.4rem 0}.postit ol{margin:.4rem 0;padding-left:1.3rem}
@media (min-width:75rem){.postit{position:fixed;right:1rem;bottom:1rem;width:19rem;max-height:75vh;overflow:auto;margin:0;z-index:5}}
.aviso{background:var(--avisofundo);color:var(--aviso);border-left:5px solid #e0a100;padding:.6rem .85rem;border-radius:.6rem}
.papel{font-size:.85rem;border:1px solid var(--borda);border-radius:1rem;padding:0 .5rem;white-space:nowrap}
figure.figura{margin:1rem 0}figcaption{margin-top:.5rem;font-size:.95rem}li.hab{margin:.5rem 0}
form.busca{display:flex;flex-wrap:wrap;gap:.5rem;margin:.5rem 0;align-items:center}
footer{margin-top:2.5rem;border-top:1px solid var(--borda);padding-top:.8rem;font-size:.95rem;color:var(--suave)}
section.revisar{background:var(--cartao);border:1px solid var(--borda);border-radius:1rem;padding:0 1rem 1rem;margin:1rem 0}
.tabela{overflow-x:auto}table{border-collapse:collapse;background:var(--cartao);max-width:100%}th,td{border:1px solid var(--borda);padding:.35rem .6rem;text-align:left}
pre{white-space:pre-wrap;overflow-wrap:anywhere;font-size:.85rem}
@media (max-width:42rem){.abertura{grid-template-columns:1fr}.desenho{max-height:11rem}.percurso{grid-template-columns:1fr}.percurso li{display:grid;grid-template-columns:3.2rem 1fr;gap:0 .8rem;text-align:left;align-items:center}.percurso svg{grid-row:span 2}.percurso li+li::before{left:2.4rem;top:-.95rem;width:0;height:.9rem;border-top:0;border-left:4px dotted var(--amarelo)}.proxima button,.acoes .botao{width:100%;text-align:center}table{font-size:.9rem}.lema{display:none}}
@media (prefers-reduced-motion:no-preference){.estrela{animation:brilho 3s ease-in-out infinite;transform-origin:center;transform-box:fill-box}@keyframes brilho{50%{transform:scale(1.18)}}}
@media (prefers-reduced-motion:reduce){*{transition:none!important;animation:none!important}}
`;

const svg = (vb, corpo, classe = '') => `<svg viewBox="${vb}" aria-hidden="true" focusable="false"${classe ? ` class="${classe}"` : ''}>${corpo}</svg>`;
const estrela = (x, y, r) => `<path class="estrela" fill="#ffc83d" stroke="#132a52" stroke-width="2" stroke-linejoin="round" d="M${x} ${y - r}l${r * 0.3} ${r * 0.65} ${r * 0.7} ${r * 0.1}-${r * 0.5} ${r * 0.48} ${r * 0.13} ${r * 0.7}-${r * 0.63}-${r * 0.35}-${r * 0.63} ${r * 0.35} ${r * 0.13}-${r * 0.7}-${r * 0.5}-${r * 0.48} ${r * 0.7}-${r * 0.1}z"/>`;
const traco = 'fill="none" stroke="#132a52" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"';

export const LOGO = svg('0 0 32 32', '<circle cx="16" cy="16" r="15" fill="#ffc83d"/><path d="M8 17l5 5 11-12" fill="none" stroke="#0f2c5f" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/>').replace('<svg', '<svg width="30" height="30"');

/** Mapa de percurso: caderno no começo, lápis no meio, bandeira no fim. Só ilustração. */
export const MAPA = svg('0 0 320 220', `
<path d="M40 180C100 210 150 150 120 122S90 60 170 62s60 90 108 60" fill="none" stroke="#15803d" stroke-width="7" stroke-linecap="round" stroke-dasharray="2 17"/>
<g ${traco}><rect x="14" y="132" width="52" height="62" rx="6" fill="#fff"/><path d="M28 132v62M38 150h18M38 163h18"/></g>
<g transform="rotate(38 138 96)" ${traco}><rect x="130" y="52" width="18" height="70" rx="3" fill="#ffc83d"/><path d="M130 122l9 18 9-18M130 66h18"/></g>
<g ${traco}><path d="M278 122V54"/><path d="M278 56h34l-10 13 10 13h-34" fill="#15803d"/></g>
${estrela(216, 32, 17)}${estrela(70, 72, 11)}${estrela(250, 180, 9)}`, 'desenho');

const ICONE = {
  estudar: `<g ${traco}><path d="M32 16c-7-5-15-5-22-2v34c7-3 15-3 22 2 7-5 15-5 22-2V14c-7-3-15-3-22 2z" fill="#dbe8ff"/><path d="M32 16v34"/></g>`,
  praticar: `<g ${traco}><path d="M14 50l4-14 24-24 10 10-24 24z" fill="#ffc83d"/><path d="M36 18l10 10"/></g>`,
  revisar: `<g ${traco}><path d="M50 30a18 18 0 1 1-6-13"/><path d="M46 6v12H34"/><path d="M24 33l6 6 11-13" stroke="#15803d"/></g>`,
};

export const percurso = () => `<ol class="percurso" aria-label="Como funciona o treino">
<li>${svg('0 0 64 64', ICONE.estudar)}<strong>Estudar</strong><span>Uma aula curta, no seu ritmo.</span></li>
<li>${svg('0 0 64 64', ICONE.praticar)}<strong>Praticar</strong><span>Poucas questões, com explicação.</span></li>
<li>${svg('0 0 64 64', ICONE.revisar)}<strong>Revisar</strong><span>Depois de um tempo, para não esquecer.</span></li>
</ol>`;

export const marco = (texto) => `<p class="marco" role="status">${svg('0 0 40 40', estrela(20, 21, 17))}<span>${texto}</span></p>`;

/** Uma frase por momento. */
export const FRASE = {
  comecar: 'Disciplina começa com um combinado simples. Qual atividade você vai fazer primeiro?',
  errar: 'Veja em qual passo você se confundiu. Depois, tente de novo.',
  voltar: 'Bom ter você de volta. Escolha uma atividade para retomar.',
  ajuda: 'Mostre onde você travou. Uma boa pergunta ajuda você a avançar.',
  explicar: 'Tente explicar com suas palavras. Se surgir uma dúvida, você já sabe o que revisar.',
  excelencia: 'Terminou? Revise um detalhe e veja o que ainda pode melhorar.',
  familia: 'Conte a alguém da sua família, ou a um adulto de confiança, uma coisa que você aprendeu hoje.',
  capricho: 'Faça sua parte com capricho. Prepare o material, cumpra o combinado e cuide do que é de todos.',
};

const DICAS = [
  ['Sono', 'Combine um horário para dormir e deixe o celular de lado quando estiver se preparando para deitar.'],
  ['Alimentação e água', 'Faça uma pausa para comer com calma e deixe água por perto enquanto estuda.'],
  ['Movimento', 'Entre duas atividades, levante, se espreguice ou dê uma volta.'],
  ['Foco', 'Escolha o que você quer entender antes de começar. No fim, tente dizer o que aprendeu.'],
  ['Respeito', 'Escute com atenção e explique com paciência. Todo mundo aprende melhor quando pode perguntar.'],
];
/** Só para quem está do 8º ano em diante (ordem 8+). */
const DICA_ADOLESCENTE = ['Álcool', 'Se alguém oferecer bebida alcoólica, você pode dizer “não, valeu” e procurar um adulto de confiança se insistirem.'];

/** Uma dica por dia, a mesma o dia inteiro. */
export function foraDaTela(agora, ordemDaSerie = 0) {
  const lista = ordemDaSerie >= 8 ? [...DICAS, DICA_ADOLESCENTE] : DICAS;
  const [tema, dica] = lista[Math.floor(Date.parse(agora) / 86_400_000) % lista.length];
  return `<aside class="fora">${svg('0 0 48 48', `<g ${traco}><circle cx="24" cy="24" r="9" fill="#ffc83d"/><path d="M24 4v6M24 38v6M4 24h6M38 24h6M10 10l4 4M34 34l4 4M38 10l-4 4M14 34l-4 4"/></g>`)}<div><h2>Fora da tela</h2><p><strong>${tema}.</strong> ${dica}</p></div></aside>`;
}
