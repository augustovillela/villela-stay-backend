// =====================================================================
// Musique — páginas server-rendered, sem build (padrão da casa).
//
// ⚠️ IDENTIDADE: a Musique NÃO tem brand book (ADR-0005). Nada aqui
// inventa paleta, tipografia ou logo próprios. A página usa os tokens
// OFICIAIS do Grupo Villela Stay — navy #1B2A4A, gold #C9A227, ice
// #F8F9FA, graphite #1F2933, Lora + Inter — sem acento de vertical,
// porque a vertical ainda não tem um atribuído. Quando houver book, a
// troca é neste arquivo e no `--acento`.
//
// ⚠️ COMUNICAÇÃO: por decisão Q6 do Augusto, esta página NÃO menciona
// geração de música com IA — não há fornecedor com API pública, e
// prometer prazo que não existe queima o produto. O que se comunica é a
// cadeia simbólica e as ferramentas de estudo.
//
// Textos jurídicos nascem com a tarja MINUTA (regra 5 do CLAUDE.md).
// =====================================================================
'use strict';
const path = require('node:path');
const repo = require('./repo');
const router = require('./ia/router');

const esc = (v) => String(v == null ? '' : v)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const CSS = `
:root{--navy:#1B2A4A;--gold:#C9A227;--ice:#F8F9FA;--graphite:#1F2933;
--suave:#5B6478;--borda:#E4E7EC;--card:#FFFFFF;--acento:var(--navy);--raio:14px}
*{box-sizing:border-box}
body{margin:0;background:var(--ice);color:var(--graphite);
  font:16px/1.65 Inter,system-ui,'Segoe UI',Roboto,sans-serif}
h1,h2,h3,.marca{font-family:Lora,Georgia,'Times New Roman',serif}
a{color:var(--acento)}
.wrap{max-width:1000px;margin:0 auto;padding:0 20px}
header.topo{background:var(--navy);color:#fff}
header.topo a{color:#fff}
.topo .wrap{display:flex;align-items:center;justify-content:space-between;padding:16px 20px;gap:16px;flex-wrap:wrap}
.marca{font-size:22px;font-weight:600;letter-spacing:.02em;text-decoration:none}
.marca small{display:block;font-family:Inter,sans-serif;font-size:11px;letter-spacing:.14em;
  text-transform:uppercase;color:#C9C9C9;font-weight:500}
.btn{display:inline-block;background:var(--navy);color:#fff;border:0;border-radius:999px;
  padding:12px 24px;font-weight:600;text-decoration:none;cursor:pointer;font-size:15px}
.btn:hover{background:#132039}
.btn.claro{background:transparent;color:#fff;border:1px solid rgba(255,255,255,.5)}
.hero{padding:56px 0 34px}
.hero h1{font-size:clamp(30px,5vw,46px);line-height:1.2;margin:0 0 14px;font-weight:600}
.hero p.sub{font-size:19px;color:var(--suave);max-width:620px;margin:0 0 26px}
.selo{display:inline-block;background:#FEF3C7;border:1px solid #FDE68A;color:#8A5A08;
  border-radius:999px;padding:6px 14px;font-weight:600;font-size:13px;margin-bottom:18px}
.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:16px;margin:30px 0}
.card{background:var(--card);border:1px solid var(--borda);border-radius:var(--raio);padding:22px}
.card h3{margin:6px 0 8px;font-size:18px;font-weight:600}
.card p{margin:0;color:var(--suave);font-size:15px}
.card .ico{font-size:26px}
.faixa{background:var(--card);border-top:1px solid var(--borda);border-bottom:1px solid var(--borda);
  padding:44px 0;margin:38px 0}
h2.titulo{font-size:clamp(23px,3.6vw,31px);margin:0 0 10px;font-weight:600}
.nota{background:#F1F5F9;border-left:3px solid var(--navy);padding:16px 18px;border-radius:8px;
  color:var(--suave);font-size:15px;margin:22px 0}
footer{padding:34px 0;color:var(--suave);font-size:14px;border-top:1px solid var(--borda)}
.minuta{background:#FEF2F2;border:1px solid #FECACA;color:#991B1B;padding:12px 16px;
  border-radius:8px;font-weight:600;margin:20px 0}
table.st{width:100%;border-collapse:collapse;font-size:14px;margin:16px 0}
table.st th,table.st td{border-bottom:1px solid var(--borda);padding:8px 10px;text-align:left}
@media (max-width:620px){.hero{padding:38px 0 24px}}
.planos{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:16px;margin:10px 0 40px}
.plano{background:#fff;border:1px solid var(--borda);border-radius:var(--raio);padding:22px}
.plano.destaque{border:2px solid var(--gold);box-shadow:0 10px 28px rgba(27,42,74,.08)}
.plano-nome{font-weight:700;color:var(--suave);text-transform:uppercase;letter-spacing:.06em;font-size:13px}
.plano-preco{font:600 34px/1.2 Lora,Georgia,serif;margin:6px 0}
.plano-preco small{font:500 15px Inter,sans-serif;color:var(--suave)}
.plano ul{padding-left:18px;margin:10px 0 18px;color:var(--graphite)}
.plano li{margin:4px 0}
`;

// CSS do app do músico. Fica aqui, junto do resto da casca, para que
// haja um lugar só onde a cor e a tipografia do produto são decididas.
const CSS_APP = `
.menu{display:flex;gap:8px;flex-wrap:wrap;margin:0 0 24px;border-bottom:1px solid var(--borda);padding-bottom:14px}
.aba{background:transparent;border:1px solid var(--borda);border-radius:999px;padding:9px 18px;
  font:600 15px Inter,sans-serif;color:var(--graphite);cursor:pointer}
.aba.on{background:var(--navy);color:#fff;border-color:var(--navy)}
h2{font-size:clamp(22px,3.4vw,30px);margin:22px 0 6px;font-weight:600}
h3{font-size:18px;margin:20px 0 8px;font-weight:600}
p.sub{color:var(--suave);margin:0 0 16px}
p.peq,.peq{font-size:13px;color:var(--suave)}
p.vazio{color:var(--suave);padding:24px 0}
.kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px;margin:16px 0 24px}
.kpi{background:#fff;border:1px solid var(--borda);border-radius:var(--raio);padding:16px}
.kpi .n{font:600 30px/1 Lora,Georgia,serif}
.kpi .rot{font-size:13px;color:var(--suave);margin-top:4px}
.kpi .obs{font-size:12px;color:var(--suave);margin-top:6px}
.grade{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:12px;margin:12px 0 24px}
.item{display:flex;flex-direction:column;gap:6px;text-align:left;background:#fff;border:1px solid var(--borda);
  border-radius:var(--raio);padding:16px;cursor:pointer;font:inherit;color:inherit}
.item:hover{border-color:var(--navy)}
.item b{font-size:16px}
.item span{font-size:14px;color:var(--suave)}
.topo-item{display:flex;align-items:center;gap:10px}
.ico-mini{display:inline-grid;place-items:center;width:24px;height:24px;border-radius:7px;font-size:13px;vertical-align:middle}
.vazio-card{text-align:center;padding:30px 20px}
.banda-vagas{margin-top:12px;border-top:1px solid var(--borda);padding-top:10px}
.banda-vagas .vaga{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:6px 0;border-bottom:1px dashed var(--borda)}
.banda-vagas .vaga-nova{display:flex;gap:8px;margin-top:10px}
.banda-vagas .vaga-nova input{flex:1;border:1px solid var(--borda);border-radius:10px;padding:8px 10px;font:15px Inter,sans-serif}
.assin-card{border-left:4px solid #C9A227;background:linear-gradient(135deg,#fff,#FDF8EA)}
.vazio-card .vazio-ico{font-size:46px;line-height:1;margin-bottom:8px}
.card{transition:box-shadow .15s ease}
@keyframes mq-surgir{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
.grade>.item,.kpis>.kpi,.card{animation:mq-surgir .32s ease both}
.grade>.item:nth-child(2),.kpis>.kpi:nth-child(2){animation-delay:40ms}
.grade>.item:nth-child(3),.kpis>.kpi:nth-child(3){animation-delay:80ms}
.grade>.item:nth-child(4),.kpis>.kpi:nth-child(4){animation-delay:120ms}
.grade>.item:nth-child(n+5){animation-delay:160ms}
.item{transition:transform .15s ease,box-shadow .15s ease,border-color .15s ease}
.item:hover{transform:translateY(-2px);box-shadow:0 8px 20px rgba(27,42,74,.08)}
.aba{transition:background .15s ease,transform .12s ease}
.aba:hover{transform:translateY(-1px)}
@media (prefers-reduced-motion:reduce){.grade>.item,.kpis>.kpi,.card{animation:none}.item:hover,.aba:hover{transform:none}}
.ico{flex:none;width:36px;height:36px;border-radius:10px;display:grid;place-items:center;font-size:19px;line-height:1}
.ico.g{width:46px;height:46px;border-radius:13px;font-size:25px}
.item.trilha{padding-top:14px}
.passos{display:flex;flex-wrap:wrap;gap:6px;margin:4px 0 2px}
.passo{width:30px;height:30px;border-radius:50%;display:grid;place-items:center;font-size:15px;line-height:1;
  border:2px solid transparent}
.passo.concluido{opacity:.75}
.passo.atual{border-width:3px;box-shadow:0 0 0 3px #fff inset;transform:scale(1.08)}
/* Travada continua com a cor da família (clara e tracejada): numa conta
   nova quase tudo está travado, e cinza deixava a página sem cor. */
.passo.travado{opacity:.5;border-style:dashed;border-width:1px}
.kpi{position:relative}
.kpi-ico{position:absolute;top:12px;right:12px;font-size:22px;line-height:1}
a.item{text-decoration:none}
.cartao-conta{background:#fff;border:1px solid var(--borda);border-radius:var(--raio);padding:18px 20px;margin:0 0 14px;max-width:560px}
.cartao-conta h3{margin-top:0}
.cartao-conta label{display:flex;flex-direction:column;gap:5px;font-size:14px;font-weight:600;margin:0 0 10px}
.qr-2fa svg{width:200px;height:200px;background:#fff;border:1px solid var(--borda);border-radius:10px;padding:6px}
.codigos-rec{background:#F1F5F9;border-radius:10px;padding:12px 16px;font:15px/1.8 ui-monospace,Consolas,monospace;margin:0 0 12px}
.cartao-conta input{border:1px solid var(--borda);border-radius:10px;padding:10px 12px;font:16px Inter,sans-serif}
.barra{height:6px;background:#EDF0F4;border-radius:3px;overflow:hidden;margin:6px 0}
.barra i{display:block;height:100%;background:var(--navy)}
.chip{display:inline-block;background:#EEF2F7;border-radius:999px;padding:3px 10px;font-size:12px;
  font-weight:600;color:var(--suave);width:fit-content}
.chip.alerta{background:#FEF3C7;color:#7A4E06}
.card{background:#fff;border:1px solid var(--borda);border-radius:var(--raio);padding:20px;margin:0 0 14px}
.card h3{margin-top:0}
.card .nota{font:600 34px/1 Lora,Georgia,serif;color:var(--navy)}
.alerta{background:#F1F5F9;border-left:3px solid var(--navy);padding:14px 16px;border-radius:8px;margin:14px 0}
.alerta.bom{background:#ECFDF5;border-left-color:#0F9D58}
.alerta.ruim{background:#FEF2F2;border-left-color:#B3261E}
.alerta ul{margin:6px 0 0;padding-left:18px}
.contrato{background:#FBFCFD;border:1px dashed var(--borda);border-radius:10px;padding:14px 16px;margin:16px 0}
.contrato b{font-size:14px}
.contrato p{margin:6px 0 0;font-size:14px;color:var(--suave)}
.enunciado{margin-top:10px}
.cabec-ex{margin-bottom:6px}
.opcoes{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px;margin:18px 0}
.opc{background:#fff;border:1px solid var(--borda);border-radius:12px;padding:16px;font:600 16px Inter,sans-serif;
  cursor:pointer;color:var(--graphite)}
.opc:hover{border-color:var(--navy);background:#F7F9FC}
.opc:disabled{opacity:.55;cursor:default}
.resposta{margin:18px 0}
.linha{display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin:10px 0}
input[type=text],input[type=number],input[type=date],textarea,select{border:1px solid var(--borda);
  border-radius:10px;padding:10px 12px;font:15px Inter,sans-serif;background:#fff;color:var(--graphite)}
textarea{width:100%;resize:vertical}
.campo{display:flex;flex-direction:column;gap:6px;margin:0 0 12px;max-width:520px}
.campo label{font-size:14px;font-weight:600}
.check{display:flex;gap:8px;align-items:center;margin:8px 0 16px;font-size:14px}
.btn.sec{background:#fff;color:var(--navy);border:1px solid var(--navy)}
.btn.peq{padding:6px 14px;font-size:13px}
.btn:disabled{opacity:.5;cursor:not-allowed}
.micinfo{font-size:14px;color:var(--suave);min-height:20px}
.criterio{margin:14px 0;font-size:14px}
.criterio summary{cursor:pointer;color:var(--navy);font-weight:600}
.criterio pre{background:#F7F9FC;border:1px solid var(--borda);border-radius:8px;padding:10px;
  overflow:auto;font-size:12px;max-height:220px}
.pauta{background:#fff;border:1px solid var(--borda);border-radius:var(--raio);padding:10px;
  display:inline-block;margin:14px 0}
.tab{width:100%;border-collapse:collapse;font-size:14px;margin:10px 0 22px}
.tab th,.tab td{border-bottom:1px solid var(--borda);padding:9px 10px;text-align:left}
.tab th{font-size:12px;text-transform:uppercase;letter-spacing:.06em;color:var(--suave)}
audio{display:block;margin:10px 0;width:100%}
input[type=search]{border:1px solid var(--borda);border-radius:10px;padding:10px 12px;
  font:15px Inter,sans-serif;min-width:240px;flex:1 1 240px}
.chip-b{background:#fff;border:1px solid var(--borda);border-radius:999px;padding:6px 14px;
  font:600 13px Inter,sans-serif;cursor:pointer;color:var(--suave)}
.chip-b.on{background:var(--navy);color:#fff;border-color:var(--navy)}
.chips{display:flex;gap:8px;flex-wrap:wrap;margin-top:6px}
.controles{background:#fff;border:1px solid var(--borda);border-radius:var(--raio);padding:14px 16px;margin:14px 0}

/* CIFRA: o acorde fica ACIMA da silaba onde entra. Cada parte e um
   inline-block com acorde em cima e texto embaixo — e e isso que amarra
   os dois. Com o acorde numa linha separada, transpor desalinha tudo,
   que e exatamente o problema da cifra guardada em texto puro.
   (Sem crase neste arquivo: o CSS mora dentro de um template literal.) */
.cifra{background:#fff;border:1px solid var(--borda);border-radius:var(--raio);padding:18px;
  font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:16px;line-height:1.35;overflow-x:auto}
.cf-linha{white-space:pre;margin:0 0 4px}
.cf-par{display:inline-block;vertical-align:bottom}
.cf-ac{display:block;font-weight:700;color:var(--navy);min-height:1.25em}
.cf-tx{display:block;white-space:pre}
.cf-vazia{height:12px}
.cf-com{color:var(--suave);font-style:italic;margin:8px 0}
.cf-sec{font-weight:700;color:var(--navy);margin:12px 0 4px;text-transform:uppercase;font-size:13px;letter-spacing:.08em}
.diagramas{display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:12px;margin:12px 0 24px}
.diag{background:#fff;border:1px solid var(--borda);border-radius:12px;padding:10px;text-align:center}
.diag b{display:block;margin-bottom:4px}

/* MODO PALCO: usado em pé, com pouca luz e mãos ocupadas. Fundo escuro
   para não ofuscar, fonte grande, e controles grandes o bastante para o
   dedo achar sem olhar. */
body.em-palco{overflow:hidden}
.palco{position:fixed;inset:0;z-index:9999;background:#0E1420;color:#F2F4F7;display:flex;
  flex-direction:column;font-family:ui-monospace,SFMono-Regular,Menlo,monospace}
.palco-topo{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;
  padding:12px 18px;background:#111A2B;border-bottom:1px solid #22304A;font-family:Inter,sans-serif}
.palco-topo b{font-size:19px}
.palco-tom{display:block;font-size:13px;color:#9BA7BC}
.palco-nav{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.palco-nav .btn{padding:10px 16px;font-size:14px}
.palco-nav .btn.sec{background:transparent;color:#F2F4F7;border-color:#3A4A66}
.palco-pos{color:#9BA7BC;font-size:14px}
.palco-offline{background:#4A3A0E;color:#FFE9A8;padding:10px 18px;font:600 14px Inter,sans-serif}
.palco-nota{background:#152238;color:#CFE0FF;padding:10px 18px;font:600 15px Inter,sans-serif}
.palco-recado{background:#233046;color:#E7EEFB;padding:10px 18px;font:600 15px Inter,sans-serif}
.palco-corpo{flex:1;overflow-y:auto;padding:20px 18px 60vh;font-size:clamp(18px,2.6vw,26px);line-height:1.4}
.palco-corpo .cf-ac{color:#FFC94D}
.palco-corpo .cf-sec{color:#9BC7FF}
.palco-corpo .cf-com{color:#9BA7BC}
.palco-sem{color:#9BA7BC;font-family:Inter,sans-serif}
@media (prefers-reduced-motion: reduce){*{animation:none !important;transition:none !important}}
`;

// Host canônico do produto (ADR-0005, decidido em 25/08/2026). As páginas
// respondem por três subdomínios e por caminho solto; sem `canonical` o
// buscador trataria isso como conteúdo duplicado em quatro endereços.
const HOST_CANONICO = process.env.MUSIC_HOST || 'https://musique.villelastay.com.br';

// Manifest + service worker do produto (pwa.js). O modo palco depende
// disto: sem app instalado e sem casca em cache, quem sobe no palco com
// internet ruim não abre o setlist.
const tagsPwa = () => {
  try {
    const pwa = require('../pwa');
    const p = pwa.PRODUTOS.find((x) => x.slug === 'music');
    return p ? pwa.tagsPwa(p) : '';
  } catch (_) { return ''; }
};

// ---------------------------------------------------------------------
// CABEÇALHO ÚNICO do Musique. Toda página pública usa ESTE — inclusive as
// das Cifras, que montam o próprio HTML. Estilo autocontido (classe
// própria), para funcionar em qualquer página sem depender do CSS dela.
// ---------------------------------------------------------------------
const CSS_TOPO = `.mq-topo{background:#1B2A4A;color:#fff}.mq-topo *{box-sizing:border-box}
.mq-topo .mq-w{max-width:1000px;margin:0 auto;display:flex;align-items:center;justify-content:space-between;padding:16px 20px;gap:16px;flex-wrap:wrap}
.mq-topo a{color:#fff;text-decoration:none}
.mq-marca{font:600 22px Lora,Georgia,'Times New Roman',serif;letter-spacing:.02em}
.mq-marca small{display:block;font:500 11px Inter,system-ui,sans-serif;letter-spacing:.14em;text-transform:uppercase;color:#C9C9C9}
.mq-topo nav{display:flex;gap:8px;flex-wrap:wrap}
.mq-topo nav a{border:1px solid rgba(255,255,255,.5);border-radius:999px;padding:10px 20px;font:600 15px Inter,system-ui,sans-serif;line-height:1.2}
.mq-topo nav a:hover{background:rgba(255,255,255,.12)}
.mq-topo nav a[aria-current="page"]{background:#fff;color:#1B2A4A;border-color:#fff}
.mq-cursos{background:#fff;border-bottom:1px solid #e4ebf1}.mq-cursos-w{max-width:1000px;margin:0 auto;display:flex;align-items:center;gap:4px;flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none;padding:6px 20px}.mq-cursos-w::-webkit-scrollbar{display:none}.mq-cursos a,.mq-cursos span{display:inline-flex;align-items:center;justify-content:center;flex:0 0 102px;width:102px;white-space:nowrap;text-decoration:none;color:#26384d;font:600 11px Inter,system-ui,sans-serif;padding:6px 5px;border-radius:8px;height:32px;box-sizing:border-box}.mq-cursos a:hover,.mq-cursos a:focus-visible{background:#eef5fb}.mq-cursos a:not(.mq-cursos-titulo){background:#e8f1fb;border:1px solid #b8d0ea}.mq-cursos-titulo{font-size:11px!important;letter-spacing:normal;color:#26384d!important;margin-right:0}.mq-curso-botao{background:#e8f1fb;border:1px solid #b8d0ea}.mq-curso-botao:hover,.mq-curso-botao:focus-visible{background:#d7e8f8!important;box-shadow:0 0 0 2px rgba(39,96,153,.15)}.mq-cursos span{opacity:.68}.mq-cursos small{display:none}
@media (max-width:620px){.mq-topo nav a{padding:8px 14px;font-size:14px}}`;
  const CURSOS_TOPO = `<nav class="mq-cursos" aria-label="Cursos de música"><div class="mq-cursos-w"><a class="mq-cursos-titulo mq-curso-botao" href="/music/cursos">Cursos</a><a href="/music/curso/teoria">🎓 Teoria</a><a href="/music/curso-violao">🪕 Violão</a><a href="/music/curso/guitarra">🎸 Guitarra</a><a href="/music/curso/bateria">🥁 Bateria</a><a href="/music/curso/piano">🎹 Piano</a><a href="/music/curso/contrabaixo">🎸 Contrabaixo</a><a href="/music/curso/cavaquinho">🪕 Cavaquinho</a><a href="/music/curso/ukulele">🎵 Ukulele</a><a href="/music/curso/bandolim">🪕 Bandolim</a></div></nav>`;
const LAB_SECOES = /^\/music\/(laboratorio|aprender|explorar|praticar|jogar|criar|referencia|escalas|acordes|tonalidades|intervalos|notas|ensinar|buscar|atividade)(\/|$)/;
function secaoDe(caminho) {
  const c = String(caminho || '');
  if (/^\/music\/curso(-|\/)teoria(\/|$)/.test(c)) return 'teoria';
  if (LAB_SECOES.test(c)) return 'laboratorio';
  if (/^\/music\/(cifras-publicas|p\/|c\/)/.test(c)) return 'cifras';
  if (/^\/music\/ferramentas/.test(c)) return 'ferramentas';
  return '';
}
function cabecalho({ noApp = false, atual = '' } = {}) {
  const item = (id, url, txt) => `<a href="${url}"${atual === id ? ' aria-current="page"' : ''}>${txt}</a>`;
  return `<style>${CSS_TOPO}.mq-cursos a,.mq-cursos span{flex-basis:90px;width:90px;font-size:10px;padding-left:3px;padding-right:3px}.mq-cursos-titulo{font-size:10px!important}</style><header class="mq-topo"><div class="mq-w">
  <a class="mq-marca" href="/music" style="display:inline-flex;align-items:center;gap:10px"><img src="/assets/brand/villela-music/icone-192.png" alt="" width="44" height="44" style="border-radius:9px"><span>Musique<small>por Villela Music</small></span></a>
  <nav aria-label="Musique">${item('teoria', '/music/curso/teoria', 'Teoria')} ${item('laboratorio', '/music/laboratorio', 'Laboratório')} ${item('cifras', '/music/cifras-publicas', 'Cifras')} ${item('ferramentas', '/music/ferramentas', 'Ferramentas')}
       ${noApp ? '<a href="/music/app#conta">Minha conta</a>' : '<a href="/music/entrar">Entrar</a>'}</nav>
</div></header>`;
}

const layout = (titulo, corpo, { descricao = '', caminho = '/music', noApp = false } = {}) => `<!doctype html>
<html lang="pt-BR"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(titulo)}</title>
<!-- Ícone da aba: faltava em TODAS as páginas do Musique (visto em 28/09/2026). -->
<link rel="icon" type="image/svg+xml" href="/assets/brand/musique/simbolo-v.svg"><link rel="icon" type="image/png" sizes="192x192" href="/assets/brand/grupo-villela/favicon-192.png"><link rel="apple-touch-icon" href="/assets/brand/grupo-villela/favicon-192.png">
<meta name="description" content="${esc(descricao)}">
<link rel="canonical" href="${esc(HOST_CANONICO + caminho)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Musique">
<meta property="og:title" content="${esc(titulo)}">
<meta property="og:description" content="${esc(descricao)}">
<meta property="og:url" content="${esc(HOST_CANONICO + caminho)}">
<meta property="og:locale" content="pt_BR">
<meta property="og:image" content="${HOST_CANONICO}/assets/brand/musique/og-image.png">
<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="robots" content="index,follow,max-image-preview:large">
<script type="application/ld+json">${JSON.stringify({
  '@context': 'https://schema.org', '@type': 'WebSite', inLanguage: 'pt-BR',
  name: 'Musique', url: HOST_CANONICO + '/music',
  description: 'Academia musical, biblioteca do músico e sala de prática: exercícios avaliados, cifras e partituras com transposição exata, metrônomo e afinador.',
  publisher: { '@type': 'Organization', name: 'Grupo Villela Stay', url: 'https://villelastay.com.br' },
}).replace(/</g, '\\u003c')}</script>
${tagsPwa()}
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Lora:wght@500;600&display=swap" rel="stylesheet">
<style>${CSS}</style></head><body>
${cabecalho({ noApp, atual: secaoDe(caminho) })}
${CURSOS_TOPO}
${corpo}
<footer><div class="wrap">
  <p><strong>Musique</strong> · por Villela Music — uma empresa do Grupo Villela Stay ·
     CNPJ 56.776.526/0001-12</p>
  <p><a href="/music/laboratorio">Laboratório Musical</a> · <a href="/music/ferramentas">Ferramentas</a> · <a href="/music/termos">Termos</a> ·
     <a href="/music/privacidade">Privacidade</a> · <a href="https://academia.villelastay.com.br/academy">Cursos na Academia</a></p>
</div></footer></body></html>`;

// Preço da assinatura como a landing e os termos mostram: vem da config
// (o staff muda sem deploy), com o padrão aprovado pelo Augusto.
const brlMusic = (x) => 'R$ ' + (x / 100).toFixed(2).replace('.', ',');
/** Os planos pagos como a landing mostra (preço vem da config; o staff muda sem deploy). */
function planosPagos() {
  try { return require('./assinatura').catalogo(); } catch (_) {
    return [{ slug: 'starter', nome: 'Starter', preco_cents: 3900, vagas: 1 }, { slug: 'professional', nome: 'Professional', preco_cents: 5900, vagas: 3 },
      { slug: 'business', nome: 'Business', preco_cents: 6900, vagas: 5 }, { slug: 'enterprise', nome: 'Enterprise', preco_cents: 9900, vagas: 10 }];
  }
}
function diasDeTeste() {
  try { return require('./assinatura').plano().teste_dias; } catch (_) { return 15; }
}
/** Menor preço de assinatura (o do Starter), para o "a partir de". */
function precoAssinatura() { return brlMusic(planosPagos()[0].preco_cents); }

function registrarPaginas(app) {
  // ---- landing ----
  app.get('/music', (req, res) => {
    const p = repo.Config.get('produto', {}) || {};
    res.set('Content-Type', 'text/html; charset=utf-8').send(layout(
      'Musique · estudo, biblioteca e prática musical',
      `<div class="wrap hero">
        <span class="selo">Academia · biblioteca · cifras · palco</span>
        <h1>Estude, organize e toque —<br>tudo num lugar só.</h1>
        <p class="sub">A Musique reúne o estudo de música, a sua biblioteca de cifras e partituras
        e as ferramentas de prática. Você começa aprendendo e continua no mesmo lugar quando já
        estiver tocando.</p>
        <a class="btn" href="/music/app">Abrir o Musique</a>
        <a class="btn claro" href="/music/app#cifras" style="background:transparent;color:var(--navy);border:1px solid var(--navy);margin-left:8px">Minhas cifras</a>
        <a class="btn claro" href="/music/ferramentas" style="background:transparent;color:var(--navy);border:1px solid var(--navy);margin-left:8px">Afinador e metrônomo</a>
        <p style="color:var(--suave);font-size:14px;margin-top:12px">Ainda não tem conta? <a href="/music/entrar#criar">Teste grátis por ${esc(String(diasDeTeste()))} dias</a>, sem cartão. Depois, ${esc(precoAssinatura())}/mês com os cursos de música da Academia.</p>
      </div>

      <div class="faixa"><div class="wrap">
        <h2 class="titulo">O que vem primeiro</h2>
        <div class="cards">
          <div class="card"><div class="ico">🎓</div><h3>Academia musical</h3>
            <p>Exercícios de ouvido, leitura, ritmo e afinação que <strong>medem de verdade</strong> —
            e dizem o que mediram. Trilhas, revisão espaçada, tarefa do professor e nota.</p></div>
          <div class="card"><div class="ico">🎸</div><h3>Cifras, banda e palco</h3>
            <p>Encontre, importe (texto, PDF, Word, foto ou página) e edite cifras com o acorde
            preso na sílaba. Transponha na hora, veja no <strong>seu</strong> instrumento — violão,
            guitarra, cavaquinho, ukulele, teclado ou baixo —, monte setlists, e toque no
            <strong>modo palco sem internet</strong>. Na banda, o maestro conduz e cada um lê do seu jeito.</p></div>
          <div class="card"><div class="ico">🎼</div><h3>Sua biblioteca</h3>
            <p>Cifras, partituras, MusicXML e MIDI que são seus, com transposição exata,
            capotraste, instrumento transpositor e versões. <strong>Privada por padrão</strong> —
            e transpor nunca altera o arquivo que você guardou.</p></div>
          <div class="card"><div class="ico">🎧</div><h3>Sala de prática</h3>
            <p>Metrônomo, afinador e gerador de tons — <a href="/music/ferramentas">funcionando
            agora, sem cadastro</a>. Diário de estudo e metas ficam na sua conta.</p></div>
        </div>
        <div class="nota"><strong>Como a gente trata a sua música.</strong> O que você sobe é seu e
        fica privado. Cifra de música de outro artista fica no seu acervo e só circula na banda que
        você escolher — a Musique não a publica. A sua gravação de voz nunca é usada para treinar
        modelo nenhum.</div>
      </div></div>

      <div class="wrap" id="planos">
        <h2 class="titulo">Planos</h2>
        <div class="planos">
          <div class="plano">
            <span class="plano-nome">Grátis, sem conta</span>
            <div class="plano-preco">R$ 0</div>
            <p>Para qualquer pessoa, sem cadastro:</p>
            <ul><li><a href="/music/ferramentas">Afinador, metrônomo e gerador de tons</a></li>
              <li><a href="/music/cifras-publicas">Cifras públicas</a> que os músicos abriram para todos</li></ul>
            <a class="btn claro" href="/music/ferramentas" style="background:transparent;color:var(--navy);border:1px solid var(--navy)">Abrir as ferramentas</a>
          </div>
          <div class="plano">
            <span class="plano-nome">Avaliação (15 dias)</span>
            <div class="plano-preco">R$ 0</div>
            <p>${esc(String(diasDeTeste()))} dias grátis para testar, sem cartão, com tudo liberado.</p>
            <a class="btn claro" href="/music/entrar#criar" style="background:transparent;color:var(--navy);border:1px solid var(--navy)">Começar o teste grátis</a>
          </div>
          ${planosPagos().map((p) => `<div class="plano${p.slug === 'professional' ? ' destaque' : ''}">
            <span class="plano-nome">${esc(p.nome)}</span>
            <div class="plano-preco">${esc(brlMusic(p.preco_cents))}<small>/mês</small></div>
            ${p.preco_anual_cents ? `<p class="sub">ou ${esc(brlMusic(p.preco_anual_cents))}/ano (2 meses grátis)</p>` : ''}
            <p>${p.vagas === 1 ? '<b>1 pessoa</b>' : `<b>Até ${esc(String(p.vagas))} pessoas</b> (${esc(brlMusic(Math.round(p.preco_cents / p.vagas)))} por pessoa)`}, cada uma com tudo liberado.</p>
            <ul><li>Acervo de cifras, transposição, banda, setlists e Modo Maestro</li>
              <li>Academia: trilhas, exercícios, escolas e turmas</li>
              <li><b>Todos os cursos de música da Academia Villela</b>, na conta da Academia com o seu e-mail</li>
              ${p.vagas > 1 ? '<li>Quem contrata escolhe quem ocupa as vagas e troca quando quiser</li>' : ''}
              <li>Cancele quando quiser e use até o fim do mês pago</li></ul>
            <a class="btn" href="/music/app#conta">Assinar o ${esc(p.nome)}</a>
          </div>`).join('')}
        </div>
      </div>

      <div class="faixa" style="background:transparent;border:0"><div class="wrap">
        <h2 class="titulo">Como a nota é dada aqui</h2>
        <p style="color:var(--suave);max-width:680px">Todo exercício avaliado por áudio diz
        <strong>o que vai medir e com que tolerância antes de você tocar</strong>. Quando a medida
        não é confiável o bastante — microfone sem calibrar, ambiente barulhento, ou execução com
        mais de uma nota ao mesmo tempo — o resultado sai como <strong>indicação</strong>, e a tela
        diz isso. Nota que conta em curso tem revisão do professor, e você pode contestar.</p>
      </div></div>

      <div class="wrap">
        <h2 class="titulo">O que ainda não está aqui</h2>
        <p style="color:var(--suave);max-width:640px">A reprodução com timbres de instrumento de
        verdade — hoje é síntese simples, e a tela diz isso. Cada coisa só aparece aqui quando
        estiver funcionando, não antes.</p>
        <p style="color:var(--suave);font-size:14px">Fase atual: ${esc(p.fase != null ? p.fase : 0)}${p.fase_nome ? ' — ' + esc(p.fase_nome) : ''} ·
        Recursos de IA disponíveis hoje: ${router.disponiveis().length}</p>
      </div>`,
      { descricao: 'Musique — academia musical, biblioteca de cifras e partituras, e sala de prática. Por Villela Music.',
        caminho: '/music' },
    ));
  });

  // ---- app do músico (SPA sem build; telas em app-cliente.js) ----
  app.get('/music/app', (req, res) => {
    res.set('Content-Type', 'text/html; charset=utf-8').send(layout('Musique — meu espaço',
      `<style>${CSS_APP}</style>
<div class="wrap" style="padding:26px 20px 60px">
  <div id="menu" class="menu" role="navigation" aria-label="Áreas"></div>
  <div id="corpo"><p class="vazio">Carregando…</p></div>
</div>
<script src="/music/telemetria-cliente.js"></script>
<script src="/music/uso-cliente.js"></script>
<script src="/music/audio.js"></script>
<script src="/music/app.js"></script>
<script src="/music/biblioteca.js"></script>
<script src="/music/escolas.js"></script>
<link rel="stylesheet" href="/music/cifras.css">
<script src="/music/motor-cifras.js"></script>
<script src="/music/cifras.js"></script>
<script src="/music/comunicados.js" data-cor="#3B2A6B" defer></script>`, { caminho: '/music/app', noApp: true }));
  });

  // ---- textos legais (MINUTA até a OAB validar) ----
  const legal = (titulo, corpo) => (req, res) =>
    res.set('Content-Type', 'text/html; charset=utf-8').send(layout(`Musique — ${titulo}`,
      `<div class="wrap" style="padding:40px 20px;max-width:760px">
        <h1>${esc(titulo)}</h1>
        <div class="minuta">⚠️ MINUTA — texto preliminar, ainda sem validação de advogado.
        Não use como documento definitivo.</div>
        ${corpo}
      </div>`));

  app.get('/music/termos', legal('Termos de uso', `
    <p>A Musique é uma plataforma de estudo, organização e prática musical do Grupo Villela Stay.
    O acesso usa uma conta própria do Musique, independente da conta da Academia Villela: ter uma
    não dá acesso à outra. Os cursos anunciados no Musique são vendidos e ministrados pela
    Academia Villela, com as regras e a conta de lá.</p>
    <h3>O que é seu</h3>
    <p>O conteúdo que você cria ou envia continua seu. A plataforma armazena e processa esse
    conteúdo apenas para prestar o serviço, e sob o seu comando.</p>
    <h3>O que você declara ao enviar</h3>
    <p>Ao enviar uma obra, você declara a titularidade dela. Obra de terceiro fica em
    <strong>acervo privado</strong>: não é publicada e não é oferecida a outros usuários. Ela só
    pode ser compartilhada com uma <strong>banda fechada</strong> (grupo por convite) da qual você
    faz parte, para uso de ensaio e apresentação do grupo.</p>
    <h3>Importação</h3>
    <p>Ao importar uma cifra de arquivo, foto ou página da web, você declara que tem direito de
    usá-la para o seu estudo e o do seu grupo. A Musique guarda de onde cada cifra veio.</p>
    <h3>Assinatura</h3>
    <p>O uso do Musique é pago por assinatura mensal, no valor informado na página de planos no momento
    da contratação, cobrado todo mês pelo Mercado Pago até o cancelamento. Conta nova tem um período de
    teste gratuito, informado na página de planos e na sua conta; ao fim dele, o uso depende da
    assinatura, e os seus dados continuam guardados e exportáveis. A assinatura dá acesso de cortesia
    aos cursos de música da Academia Villela (o período de teste não dá), na conta da Academia com o
    mesmo e-mail, que precisa estar confirmado no Musique. Se um pagamento falhar, o acesso continua
    por um período de tolerância informado na sua conta e, depois dele, é suspenso até a regularização.</p>
    <p>Você pode cancelar a qualquer momento em "Minha conta"; o cancelamento interrompe as próximas
    cobranças, e o acesso ao Musique e aos cursos continua até o fim do período já pago. Nas contratações feitas pela internet, vale o
    direito de arrependimento de 7 (sete) dias previsto no art. 49 do Código de Defesa do Consumidor,
    com devolução do valor pago. A conta e os termos da Academia Villela são próprios e continuam
    valendo para o uso dos cursos lá.</p>
    <h3>Voz e gravação</h3>
    <p>Suas gravações são privadas por padrão e nunca são usadas para treinar modelos. Usos que
    envolvam a sua voz exigem consentimento específico, revogável a qualquer momento.</p>`));

  app.get('/music/privacidade', legal('Política de privacidade', `
    <p>Tratamos dados pessoais conforme a LGPD (Lei 13.709/2018).</p>
    <h3>Conta</h3>
    <p>Para criar a conta pedimos nome, e-mail, senha (guardada só como hash) e, se você quiser,
    celular. A conta do Musique é separada da conta da Academia Villela: os dados de uma não são
    compartilhados com a outra. A única exceção é o vínculo de professor, que você faz por
    escolha própria em "Minha conta", e que guarda apenas a identificação da sua conta de
    produtor da Academia — nunca a senha de lá.</p>
    <h3>Menores de idade</h3>
    <p>A conta de aluno menor de idade é sempre do responsável, com consentimento parental
    registrado (art. 14 da LGPD).</p>
    <h3>Seus direitos</h3>
    <p>Você pode exportar o seu conteúdo em formatos abertos (MusicXML, MIDI, ChordPro e o áudio
    original) e pedir a exclusão da sua conta e dos seus arquivos.</p>
    <h3>Gravações</h3>
    <p>Gravações de voz e de instrumento são privadas por padrão, guardadas com acesso restrito e
    entregues apenas por links temporários vinculados à sua sessão.</p>
    <h3>Recursos de inteligência artificial</h3>
    <p>Quando você usa um recurso de IA (por exemplo, ler a foto de uma cifra ou revisar acordes),
    o conteúdo necessário para aquele pedido é enviado ao provedor de IA contratado, apenas para
    responder ao pedido. O resultado é sempre uma sugestão para você revisar.</p>`));

  // Ferramentas abertas (afinador, metrônomo, gerador de tons). Sem
  // login de propósito: é a porta de entrada do produto — quem chega
  // usa o afinador antes de decidir se cria conta.
  require('./paginas-ferramentas').registrar(app);
  // Entrada com conta PRÓPRIA do Musique (ADR-0011).
  require('./entrada').registrar(app, layout);
  // Biblioteca de áudio do cliente (compartilhada pelas ferramentas e
  // pelos exercícios) e o app do músico.
  require('./audio-cliente').registrar(app);
  // Emissor de telemetria técnica anônima (app, Tocar junto e Laboratório).
  app.get('/music/telemetria-cliente.js', (req, res) => {
    res.set('Content-Type', 'application/javascript; charset=utf-8').set('Cache-Control', 'no-cache')
      .sendFile(path.join(__dirname, 'telemetria-cliente.js'));
  });
  // Pulso de tempo de uso da pessoa logada (app, Tocar junto e Laboratório).
  app.get('/music/uso-cliente.js', (req, res) => {
    res.set('Content-Type', 'application/javascript; charset=utf-8').set('Cache-Control', 'no-cache')
      .sendFile(path.join(__dirname, 'uso-cliente.js'));
  });
  require('./app-cliente').registrar(app);
  require('./biblioteca-cliente').registrar(app);
  require('./escolas-cliente').registrar(app);

  // ---- saúde do módulo (usado pelo controladoria-ti e pelo selftest) ----
  app.get('/music/saude', (req, res) => {
    const fila = require('./fila');
    const storage = require('./storage');
    res.json({
      ok: true, produto: 'Musique', plataforma: 'Villela Music',
      fila: fila.resumo(), handlers: fila.tiposRegistrados(),
      ia_disponivel: router.disponiveis(),
      armazenamento: storage.ativo() ? 'pronto' : `faltando: ${storage.faltando().join(', ')}`,
      // Conta própria (ADR-0011): só diz SE a conta do dono existe — nunca qual é.
      contas: { propria: true, dono_semeado: !!require('./db').db.prepare("SELECT 1 FROM contas_music WHERE origem = 'dono'").get() },
    });
  });
}

// `layout` e `CSS` são exportados para as outras páginas do módulo
// (ferramentas, app) usarem a MESMA casca — cabeçalho, rodapé e
// tokens do grupo em um lugar só.
module.exports = { registrarPaginas, layout, CSS, esc, cabecalho, secaoDe };
