'use strict';
const {db}=require('./db');
const campanha=require('./ofertas');
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const css=`<style>
.vc{margin:24px auto;padding:0;border:0;scroll-margin-top:70px;text-align:left;color:#102f33}
.vc .vc-top{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;margin-bottom:14px}
.vc .vc-top h2{font:bold clamp(24px,3vw,34px)/1.12 Georgia;margin:0;color:#102f33;letter-spacing:-.03em}
.vc .vc-top a,.vc .vc-help a{color:#126358;text-decoration:underline;font-weight:600}
.vc-list{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(250px,100%),1fr));gap:16px;align-items:start}
.vc .vc-card{background:white;border:1px solid #d9e1dd;border-radius:16px;overflow:hidden;box-shadow:0 4px 14px #163b3510;max-width:520px;width:100%;margin:auto}
.vc .vc-card img{display:block;width:100%;aspect-ratio:16/9;object-fit:cover}
.vc .vc-body{padding:15px;font:15px/1.4 system-ui,sans-serif}
.vc .vc-body h3{font:bold 18px/1.2 system-ui,sans-serif;letter-spacing:-.02em;margin:0 0 6px;min-height:2.4em;color:#102f33}
.vc .vc-body details{font-size:14px;margin:0;padding:0;border:0;background:none}
.vc .vc-body summary{cursor:pointer;color:#196459;font-size:14px;font-weight:600}
.vc .vc-body ol{padding-left:22px;max-height:220px;overflow:auto}
.vc .vc-body li{margin:5px 0}
.vc .vc-price{margin:14px 0 10px;font-size:13px;color:#415754}
.vc .vc-price b{font-size:21px;color:#102f33}
.vc .vc-body a{display:block;background:#103e3c;color:white;text-align:center;padding:12px 4px;border-radius:9px;text-decoration:none;font-weight:700}
.vc .vc-body a:hover{background:#14665c}
.vc .vc-help{margin:14px 0;font:15px/1.5 system-ui,sans-serif;color:#415754}
</style>`;
function vitrine(area='index',q='',categoria=''){
  if(!campanha.publicados.size)return '';
  const norm=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
  const termos=norm(q||'').split(/\s+/);
  const cards=[];
  const itens=db.prepare(`SELECT c.slug,c.titulo,c.categoria FROM products p JOIN club_items ci ON ci.club_product_id=p.id
    JOIN products c ON c.id=ci.product_id WHERE p.id=? AND p.status='publicado' AND c.status='publicado'
    AND p.preco_centavos=? AND NOT COALESCE(p.preco_promo_centavos,0) ORDER BY c.titulo`);
  for(const [slug,titulo,valor,lista,plano] of campanha.produtos){
    const grupo=plano?'concursos':slug.startsWith('ia-')?'formacao-ia':'viver-de-chacara';
    if(!['index','marketplace',grupo].includes(area) && !(area==='claude-advogados'&&slug==='ia-advocacia') && !(area==='biblioteca-ia'&&slug==='ia-completa-livros'))continue;
    if(!campanha.publicados.has(slug))continue;
    const cursos=itens.all('of-'+slug,valor);
    if(cursos.length!==lista.length||!cursos.every(c=>lista.includes(c.slug)))continue;
    if(categoria&&!cursos.some(c=>c.categoria===categoria))continue;
    const livros=campanha.pdfs[slug]||[];
    if(!livros.every(campanha.arquivo))continue;
    const busca=norm([titulo,grupo,plano?'assinaturas planos':'combos pacotes',grupo==='formacao-ia'?'inteligência artificial':'',...cursos.map(c=>c.titulo)].join(' '));
    if(!termos.every(t=>busca.includes(t)))continue;
    const nomes=cursos.map(c=>c.titulo).concat(livros.map(s=>'PDF · '+require('../livraria/repo').Books.porSlug(s).titulo));
    const anual=slug===campanha.anual;
    cards.push(`<div class="vc-card" id="combo-${slug}">
      <img loading="lazy" src="/academy/capa/of-${slug}" alt="" width="640" style="height:auto">
      <div class="vc-body"><h3>${esc(titulo)}</h3>
      <details><summary>Ver ${plano?'18 preparatórios e 30 disciplinas':cursos.length+' cursos'}${livros.length?' e 8 PDFs':''}</summary>
      <ol tabindex="0">${nomes.map(n=>'<li>'+esc(n)+'</li>').join('')}</ol></details>
      <div class="vc-price"><b>R$ ${(valor/100).toFixed(2).replace('.',',')}</b> ${plano?(anual?'por ano':'por mês'):'pagamento único'}</div>
      <a data-event="${anual?'anual':'checkout'}" href="/academy/checkout/${slug}" aria-label="${plano?'Assinar':'Comprar'} ${esc(titulo)}">${plano?'Assinar plano '+(anual?'anual':'mensal'):'Comprar combo'}</a></div></div>`);
  }
  if(!cards.length)return '';
  const link=area==='index'?'<a href="/academy/marketplace">Ver cursos avulsos</a>':'<a href="/academy/ofertas/index.html#combos">Ver todas as ofertas</a>';
  return css+`<section class="vc" id="combos"><div class="vc-top"><h2>${area==='concursos'?'Escolha seu plano':area==='marketplace'||area==='index'?'Combos e assinaturas':'Combos em oferta'}</h2>${link}</div>
    <div class="vc-list">${cards.join('')}</div>
    <p class="vc-help">Após a confirmação do pagamento, entre na <a href="/academy/app">área do aluno</a> com a conta usada na compra para acessar os cursos incluídos.${cards.some(c=>c.includes('Assinar plano'))?' As assinaturas têm renovação automática e podem ser canceladas no painel.':''}</p></section>`;
}
module.exports=vitrine;
