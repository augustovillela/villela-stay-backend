'use strict';
const fs=require('fs'),path=require('path'),assert=require('node:assert/strict');
process.env.DATA_DIR=fs.mkdtempSync(path.join(require('os').tmpdir(),'villela-ofertas-'));
const {db,nowISO}=require('./db'),lv=require('../livraria/repo'),ldb=require('../livraria/db');
const packs=require('../livraria/pacotes'),of=require('./ofertas'),ct=require('./repo-conteudo'),bill=require('./billing');
const cfg=require('./campanha.json'),express=require('express'),app=express();
const u={id:'aluno',email:'aluno@example.org',nome:'Aluno'};
for(const id of ['prod','aluno'])db.prepare('INSERT INTO users(id,nome,email,criado_em,email_verificado) VALUES(?,?,?,?,1)').run(id,id,id+'@example.org',nowISO());
db.prepare("INSERT INTO producer_profiles(user_id,nome_publico,status,criado_em) VALUES('prod','Villela Academy','aprovado',?)").run(nowISO());
for(const [i,s] of [...cfg.concursos.map(c=>c.slug),...cfg.ia,...cfg.chacara,...cfg.musica,...cfg.pessoal,cfg.gastronomia].entries())
 db.prepare("INSERT INTO products(id,producer_id,slug,titulo,status,preco_centavos,criado_em) VALUES(?,'prod',?,?,'publicado',14900,?)").run('p'+i,s,s,nowISO());
for(const slug of ['o-locador-inteligente',...cfg.livros]){
  const b=lv.Books.criar({titulo:slug,autor:'Villela',preco_pdf:1900,preco_combo:8600,ativo:1});
  ldb.db.prepare('UPDATE books SET slug=? WHERE id=?').run(slug,b.id);
  fs.writeFileSync(path.join(ldb.PDF_DIR,b.id+'.pdf'),'%PDF-1.4');
  lv.Files.adicionar(b.id,{filename:b.id+'.pdf',original_name:'livro.pdf',mime:'application/pdf',tamanho:8});
}
const cliente={nome:u.nome,email:u.email};
for(const p of require('../livraria/digitais.json')){
  const exp=packs.expandir(lv,{pacotes:[p.slug]});
  const ped=lv.Orders.criar({customer:cliente,items:exp.items,desconto_pacote:exp.desconto,rotulo_pacote:exp.rotulo});
  assert.equal(ped.valor_total,p.preco);assert(!ped.tem_impresso);assert(ped.tem_pdf);
  assert.equal(exp.items.length,p.livros.length);
}
console.log('7 preços digitais e itens sem impressão OK');
const api=(req,res,next)=>{req.usuario=u;next()};
app.use(express.urlencoded({extended:true}));
of.montar(app,api,api,api);of.instalar();
require('./paginas').registrarPaginas(app,{notificar:async()=>{}});
function produtor(req,res,next){req.usuario={id:'prod',papeis:['produtor']};next()}
require('./rotas-conteudo').registrarRotasConteudo(app,{requireUsuario:produtor,requirePapel:()=>produtor});
const piloto=require('../nucleo/piloto-precos');
piloto.registrar(app,api,api);
for(const [name,[slug,regular,oferta]] of Object.entries(piloto.planos)){
 const col=name==='music'?'preco_cents':'preco_centavos';
 const sample={slug,[col]:regular};
 const mock={prepare:()=>({get:id=>id==='existente'})};
 for(const conta of ['nova','existente'])db.prepare("INSERT INTO piloto_preco VALUES(?,?,datetime('now'))").run(name,conta);
 assert.equal(piloto.aplicar(mock,name,'nova',sample)[col],oferta);
 assert.equal(piloto.aplicar(mock,name,'existente',sample)[col],regular);
 assert.equal(piloto.aplicar(mock,name,'outra',sample)[col],regular);
}
console.log('Pilotos de seis sistemas OK');
assert.equal(of.publicados.size,7);
assert.equal(ct.Marketplace.listar().length,82);
assert.equal(ct.Marketplace.porSlug(cfg.ia[3]).preco_promo_centavos,5990);
const id='of-'+of.anual;
let mp;
bill.configurar({mpFetch:async(url,opts)=>{mp=JSON.parse(opts.body);return {id:'mock',init_point:'https://example.org'}}});
async function rodar(){
 const server=app.listen(0,'127.0.0.1');
 await new Promise(r=>server.once('listening',r));
 try{
  const base='http://127.0.0.1:'+server.address().port+'/academy/ofertas/';
  for(const s of ['concursos','biblioteca-ia','claude-advogados','formacao-ia','viver-de-chacara','musique']){
   const html=await (await fetch(base+s+'.html')).text();assert(html.includes('<h1>'),s);if(s!=='musique')assert(html.includes('checkout'),s);
   assert.equal((await fetch(base+'evento',{method:'POST',body:new URLSearchParams({pagina:s,evento:'visita'})})).status,204);
  }
  assert.equal(db.prepare('SELECT SUM(n) n FROM campanha_eventos').get().n,6);
  for(const [url,n] of [['../marketplace',7],['index.html',7],['formacao-ia.html',4],['concursos.html',2],['claude-advogados.html',1],['biblioteca-ia.html',1],['viver-de-chacara.html',1],['../marketplace?q=combos',5]]){
    const html=await (await fetch(base+url)).text();
    assert.equal(html.split('class="vc-card"').length-1,n,url);
    if(n===7)for(const [slug] of of.produtos)assert(html.includes('href="/academy/checkout/'+slug+'"'),slug);
  }
  const lista=await (await fetch(base+'../api/produtor/produtos')).json();
  const precos=new Map(ct.Marketplace.listar().map(p=>[p.id,p.preco_promo_centavos]));
  assert.equal(precos.size,82);
  for(const p of lista.produtos){
    if(precos.has(p.id)){
      assert(p.preco_promo_centavos>0);
      assert.equal(p.preco_promo_centavos,precos.get(p.id));
      assert.equal(p.preco_centavos,14900);
    }
  }
  const edicao=await (await fetch(base+'../api/produtor/produtos/p51')).json();
  assert.equal(edicao.produto.preco_promo_centavos,5990);
  assert.equal(edicao.produto.preco_centavos,14900);
  for(const [slug] of of.produtos){
    const p=lista.produtos.find(p=>p.slug===slug);
    assert.equal(p.capa_media_id,'capa-'+slug);
    for(const url of ['../capa/'+p.id,'../api/media/'+p.capa_media_id]){
      const r=await fetch(base+url);assert.equal(r.status,200);
      assert.equal(r.headers.get('content-type'),'image/jpeg');
      const jpg=Buffer.from(await r.arrayBuffer());
      assert.equal(jpg.toString('base64'),require('./capas-ofertas.json')[slug]);
    }
  }
  console.log('Preços do produtor, editor, vitrine e sete capas públicas e privadas OK');
  for(const c of cfg.concursos){
    const html=await (await fetch(base+'../cursos/'+c.slug)).text();
    assert(html.includes('Compra avulsa')&&html.includes('29,90 por mês')&&html.includes('239,90 por ano'),c.slug);
  }
  for(const [slug] of of.produtos){
    const html=await (await fetch(base+'../checkout/'+slug)).text();
    assert(html.includes('cx-box'),slug);
    if(slug===of.anual)assert(html.includes('/ano')&&!html.includes('Assinatura mensal'));
  }
  console.log('48 páginas de cursos e 7 checkouts OK');
  const painel=await (await fetch(base+'../../staff/api/academy/campanhas')).json();
  assert.equal(painel.eventos.length,6);
  assert.equal(painel.livros.length,7);
  assert.equal(painel.assinaturas.length,0);
  const a=await bill.criarAssinatura(u,id,base);assert.equal(mp.auto_recurring.frequency,12);assert.equal(mp.auto_recurring.transaction_amount,239.9);
  assert.equal(ct.temAcesso(u.id,'p0'),false);
  const pre=status=>bill.aplicarPreapproval({status,external_reference:'academy-sub:'+a.assinatura_id,id:'mock'});
  await pre('authorized');assert(ct.temAcesso(u.id,'p0'));assert.equal(ct.Matriculas.doAlunoComAcesso(u.id).length,48);
  await bill.aplicarPagamento({id:'abc',external_reference:'academy-sub:'+a.assinatura_id,status:'approved',transaction_amount:239.90,currency_id:'BRL'});
  await pre('cancelled');assert.equal(ct.Matriculas.doAlunoComAcesso(u.id).length,0);assert(!ct.temAcesso(u.id,'p0'));
  await bill.criarAssinatura(u,'of-'+of.mensal,base);assert.equal(mp.auto_recurring.frequency,1);assert.equal(mp.auto_recurring.transaction_amount,29.9);
  console.log('Planos, cancelamento, 48 acessos, páginas e métricas OK');
  const livro=lv.Books.porSlug(cfg.livros[3]);
  const compra=lv.Orders.criar({customer:cliente,items:[{book_id:livro.id,tipo:'pdf'}]});
  const preco=()=>of.valorFinal(ct.Produtos.obter('p51'),u.id);
  assert.equal(preco(),5990);
  ldb.db.prepare("UPDATE orders SET status='pago',pago_em=? WHERE id=?").run(nowISO(),compra.id);
  assert.equal(preco(),4090);
  ldb.db.prepare("UPDATE orders SET status='reembolsado' WHERE id=?").run(compra.id);assert.equal(preco(),5990);
  const pedido=await bill.criarCheckout(u,'of-ia-completa-livros',base);
  assert.equal(mp.items[0].unit_price,179.9);
  const ev={id:'mock',external_reference:'academy:'+pedido.order_id,status:'approved',transaction_amount:179.9,currency_id:'BRL'};
  await bill.aplicarPagamento({...ev,transaction_amount:1});assert(!ct.temAcesso(u.id,'p48'));
  await bill.aplicarPagamento(ev);assert(ct.temAcesso(u.id,'p48'));assert.equal(of.arquivos(u.id).length,8);
  assert.equal(ct.Matriculas.doAlunoComAcesso(u.id).length,8);
  await bill.aplicarPagamento({...ev,status:'refunded'});assert.equal(of.arquivos(u.id).length,0);assert(!ct.temAcesso(u.id,'p48'));
  console.log('Crédito de PDF, preço, cursos, PDFs e reembolso OK');
 }finally{server.close()}
}
rodar().catch(e=>{console.error(e);process.exitCode=1});
