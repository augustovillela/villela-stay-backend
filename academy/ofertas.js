'use strict';
const {db, transacao, nowISO}=require('./db');
const {concursos,ia,chacara,livros,musica,pessoal,gastronomia}=require('./campanha.json');
const fs=require('node:fs'), path=require('node:path');
const mensal='villela-concursos-mensal', anual='villela-concursos-anual';
const produtos=[
  [mensal,'Concursos Ilimitado mensal',2990,concursos.map(x=>x.slug),true],
  [anual,'Concursos Ilimitado anual',23990,concursos.map(x=>x.slug),true],
  ['ia-completa-livros','Formação Completa em IA + 8 livros',17990,ia],
  ['ia-completa','Formação Completa em IA',14990,ia],
  ['ia-ferramentas','ChatGPT + Claude + Google',8990,ia.slice(0,3)],
  ['ia-advocacia','Claude + Claude Jurídico',7990,[ia[1],ia[3]]],
  ['chacara-completa','Viver de Chácara • 12 cursos',14990,chacara]
];
const valores=new Map([...concursos.map(c=>[c.slug,c.preco]),...ia.map((s,i)=>[s,[3990,3990,3990,5990,5990,5990,3990,4990][i]]),...chacara.map(s=>[s,3990]),...musica.map(s=>[s,4990]),...pessoal.map(s=>[s,4990]),[gastronomia,5990]]);
const pdfs={'ia-completa-livros':livros,[ia[3]]:livros.slice(3,5),[ia[4]]:['o-locador-inteligente',livros[7]]};
const relacionados=new Map([[ia[0],livros[0]],[ia[1],livros[2]],[ia[2],livros[6]],[ia[3],livros[3]],[ia[4],livros[7]]]);
const publicados=new Set();
const ids=new Set();
const id=s=>'of-'+s;
function instalar(){
  const curso=db.prepare("SELECT * FROM products WHERE slug=? AND tipo='curso' AND status='publicado'");
  const dono=curso.get(ia[0])?.producer_id;
  if(!dono)return;
  const lista=new Map([...valores.keys()].map(s=>[s,curso.get(s)]).filter(([,p])=>p?.producer_id===dono));
  const prontos=[];
  transacao(()=>{
    for(const [slug,titulo,valor,itens,clube] of produtos){
      if(!itens.every(s=>lista.has(s)))continue;
      db.prepare("INSERT OR IGNORE INTO products(id,producer_id,tipo,titulo,slug,preco_centavos,status,criado_em,atualizado_em) VALUES(?,?,?,?,?,?,'publicado',?,?)")
        .run(id(slug),dono,clube?'clube':'pacote',titulo,slug,valor,nowISO(),nowISO());
      const row=db.prepare("SELECT * FROM products WHERE slug=? AND id=? AND producer_id=? AND status='publicado'").get(slug,id(slug),dono);
      if(!row || row.preco_centavos!==valor || row.preco_promo_centavos)continue;
      const add=db.prepare("INSERT OR IGNORE INTO club_items(club_product_id,product_id,criado_em) VALUES(?,?,?)");
      for(const s of itens)add.run(row.id,lista.get(s).id,nowISO());
      if(db.prepare("SELECT count(*) n FROM club_items WHERE club_product_id=?").get(row.id).n!==itens.length)throw Error('Composição divergente '+slug);
      prontos.push(slug);
    }
  });
  for(const s of prontos)publicados.add(s);
  // As imagens são locais e vinculadas pela mesma tabela usada pelos uploads.
  // Preserva capas enviadas pelo produtor e recompõe arquivos ausentes no disco.
  for(const [slug] of produtos){
    try{instalarCapa(slug,dono)}catch(e){console.error('[academy] capa indisponível',slug,e.message)}
  }
  for(const p of lista.values())ids.add(p.id);
}
function instalarCapa(slug,dono){
  const p=db.prepare("SELECT id,capa_media_id FROM products WHERE id=? AND slug=? AND producer_id=?").get(id(slug),slug,dono);
  if(!p)return;
  const mediaId='capa-'+slug;
  if(p.capa_media_id && p.capa_media_id!==mediaId)return;
  const storage=require('./storage');
  const rel=mediaId+'.jpg';
  const bytes=Buffer.from(require('./capas-ofertas.json')[slug],'base64');
  const hash=require('node:crypto').createHash('sha256').update(bytes).digest('hex');
  const anterior=db.prepare('SELECT * FROM media_files WHERE id=?').get(mediaId);
  if(anterior && (anterior.owner_user_id!==dono || anterior.file_path!==rel || anterior.sha256!==hash))return;
  if(!anterior || !fs.existsSync(storage.caminhoLocal(rel)) || fs.statSync(storage.caminhoLocal(rel)).size!==bytes.length)fs.writeFileSync(storage.caminhoLocal(rel),bytes);
  transacao(()=>{
    db.prepare("INSERT OR IGNORE INTO media_files (id,owner_user_id,nome,mime,tamanho,sha256,file_path,storage,confirmado,criado_em) VALUES (?,?,?,'image/jpeg',?,?,?,'local',1,?)")
      .run(mediaId,dono,rel,bytes.length,hash,rel,nowISO());
    db.prepare("UPDATE products SET capa_media_id=? WHERE id=? AND COALESCE(capa_media_id,'')=''").run(mediaId,p.id);
  });
}
function preco(p){
  if(p && ids.has(p.id) && valores.has(p.slug) && p.status==='publicado' && p.preco_centavos>valores.get(p.slug) && (!p.preco_promo_centavos||p.preco_promo_centavos>valores.get(p.slug)))p.preco_promo_centavos=valores.get(p.slug);
  return p;
}
function alternativas(p){
  if(!ids.has(p.id)||!concursos.some(c=>c.slug===p.slug)||!publicados.has(mensal)||!publicados.has(anual))return '';
  return '<div style="margin:12px 0;padding:14px;background:#f2f6f4;color:#153634"><b>Compra avulsa</b> · Somente este curso, pelo preço acima.<hr><b>Concursos Ilimitado</b><br>18 preparatórios e 30 disciplinas, incluindo OAB.<br><a href="/academy/checkout/'+mensal+'">R$ 29,90 por mês</a> ou <a href="/academy/checkout/'+anual+'">R$ 239,90 por ano</a></div>';
}
function acesso(uid,pid){
  return !!db.prepare("SELECT 1 FROM orders o JOIN club_items c ON c.club_product_id=o.product_id WHERE o.user_id=? AND o.status='paga' AND o.tipo!='assinatura' AND o.product_id LIKE 'of-%' AND c.product_id=?").get(uid,pid);
}
function biblioteca(uid,rows){
  const extras=db.prepare(`SELECT DISTINCT p.id product_id,p.titulo,p.tipo,p.slug,p.capa_media_id,p.status product_status FROM products p JOIN club_items c ON c.product_id=p.id
    WHERE p.status='publicado' AND c.club_product_id LIKE 'of-%' AND (c.club_product_id IN (SELECT product_id FROM orders WHERE user_id=? AND status='paga' AND tipo!='assinatura') OR c.club_product_id IN (SELECT product_id FROM subscriptions WHERE user_id=? AND status='ativa'))`).all(uid,uid);
  const todos=rows.filter(r=>!r.product_id.startsWith('of-'));
  for(const x of extras)if(!todos.some(r=>r.product_id===x.product_id))todos.push({...x,id:'',user_id:uid,origem:'pacote',status:'ativa',criado_em:''});
  return todos;
}
function arquivos(uid){
  const lista=new Set();
  for(const p of db.prepare("SELECT DISTINCT p.slug FROM orders o JOIN products p ON p.id=o.product_id WHERE o.user_id=? AND o.status='paga'").all(uid))
    for(const slug of pdfs[p.slug]||[])lista.add(slug);
  return [...lista].map(slug=>({slug,titulo:require('../livraria/repo').Books.porSlug(slug)?.titulo||slug}));
}
function arquivo(slug){
  const {Books,Files}=require('../livraria/repo');
  const b=Books.porSlug(slug);
  const f=b?.ativo && Files.ativo(b.id);
  if(!f || path.basename(f.filename)!==f.filename)return null;
  const local=path.join(require('../livraria/db').PDF_DIR,f.filename);
  return fs.existsSync(local)?local:null;
}
function valorFinal(p,uid){
  preco(p);
  const valor=p.preco_promo_centavos||p.preco_centavos||0;
  if(!ids.has(p.id)||!relacionados.has(p.slug))return valor;
  const user=db.prepare("SELECT email FROM users WHERE id=? AND email_verificado=1 AND status='ativo'").get(uid);
  if(!user)return valor;
  const pago=require('../livraria/db').db.prepare(`SELECT 1 FROM orders o JOIN customers c ON c.id=o.customer_id JOIN order_items i ON i.order_id=o.id JOIN books b ON b.id=i.book_id
    WHERE lower(c.email)=lower(?) AND o.status='pago' AND o.teste=0 AND i.tipo='pdf' AND b.slug=? AND o.valor_total=1900 AND i.preco_unit=1900 AND o.desconto=0
    AND datetime(o.pago_em) BETWEEN datetime('now','-30 days') AND datetime('now')`).get(user.email,relacionados.get(p.slug));
  return pago && valor>1900 ? valor-1900 : valor;
}
function montar(app,auth,staff,admin){
  db.exec('CREATE TABLE IF NOT EXISTS campanha_eventos(dia TEXT,pagina TEXT,evento TEXT,n INTEGER,PRIMARY KEY(dia,pagina,evento))');
  db.exec('CREATE TABLE IF NOT EXISTS campanha_pendente(id TEXT PRIMARY KEY, url TEXT NOT NULL)');
  instalar();
  const paginas=['concursos','biblioteca-ia','claude-advogados','formacao-ia','viver-de-chacara','musique','index'];
  const destinos=[mensal,null,ia[3],'ia-completa-livros','chacara-completa'];
  paginas.forEach((s,i)=>{
    let html=fs.readFileSync(path.join(__dirname,'ofertas',s+'.html'),'utf8');
    let url;
    if(i===1&&livros.every(arquivo))url='https://livros.villelastay.com.br/checkout?pacote=biblioteca-ia-campanha';
    const d=destinos[i];
    if((publicados.has(d)||i===2&&ids.has(db.prepare('SELECT id FROM products WHERE slug=?').get(d)?.id))&&(!pdfs[d]||pdfs[d].every(arquivo)))url='/academy/checkout/'+d;
    if(url)html=html.replace(/data-event="contato" href="[^"]+"/g,'data-event="checkout" href="'+url+'"')
      .replace('Atendimento pelo WhatsApp da Villela.','Pagamento pelo Mercado Pago.')
      .replace('Escolha a oferta e envie a mensagem pronta pelo WhatsApp. A equipe Villela orienta o pagamento e o acesso. Abrir a conversa não gera cobrança.','Abra a oferta, confira os dados e o valor antes de confirmar o pagamento. '+(i===0?'A renovação é automática conforme o intervalo escolhido.':'O acesso é liberado após a confirmação do pagamento.'));
    if(i===3&&publicados.has('ia-completa'))html=html.replace('Os oito cursos juntos custam R$ 149,90.', '<a href="/academy/checkout/ia-completa">Comprar somente os oito cursos por R$ 149,90</a>.');
    if(i===0&&publicados.has(anual))html=html.replace(/data-event="anual" href="[^"]+"/,'data-event="anual" href="/academy/checkout/'+anual+'"');
    if(s!=='index')html=html.replace('<nav>','<a href="/academy/ofertas/index.html#combos">Combos e assinaturas</a><nav>').replace('Escolha entre oito cursos e oito livros digitais.', 'Estude com oito cursos e oito livros digitais.');
    app.get('/academy/ofertas/'+s+'.html',(req,res)=>{
      const cards=s==='musique'?'':require('./vitrine-combos')(s);
      const corpo=s==='index'
        ? html.replace('<h1>Campanhas Villela</h1>',()=>'<h1>Ofertas Villela Academy</h1>'+cards+'<h2>Conheça cada campanha</h2>')
        : html.replace('</article>',()=>'</article>'+cards);
      res.type('html').send(corpo);
    });
  });
  app.get('/academy/ofertas/',(req,res)=>res.redirect('/academy/ofertas/index.html'));
  app.post('/academy/ofertas/evento',(req,res)=>{
    const {pagina,evento}=req.body||{};
    if(!paginas.includes(pagina)||!['visita','interesse','amostra','contato','anual','checkout'].includes(evento))return res.sendStatus(400);
    db.prepare("INSERT INTO campanha_eventos VALUES(date('now','-3 hours'),?,?,1) ON CONFLICT(dia,pagina,evento) DO UPDATE SET n=n+1").run(pagina,evento);
    res.sendStatus(204);
  });
  app.get('/staff/api/academy/campanhas',staff,admin,(req,res)=>res.json({
    eventos:db.prepare('SELECT * FROM campanha_eventos ORDER BY dia DESC LIMIT 3000').all(),
    livros:require('../livraria/db').db.prepare("SELECT cupom_codigo pacote,status,count(*) n,sum(valor_total) centavos FROM orders WHERE teste=0 AND cupom_codigo LIKE 'PACOTE%' AND tem_impresso=0 GROUP BY cupom_codigo,status").all(),
    vendas:db.prepare("SELECT product_id,produto_titulo produto,status,count(*) n,sum(valor_centavos) valor FROM orders WHERE product_id LIKE 'of-%' OR product_id IN (SELECT id FROM products WHERE slug='claude-ai-na-pratica-juridica') GROUP BY product_id,produto_titulo,status").all(),
    assinaturas:db.prepare("SELECT product_id,status,count(*) n FROM subscriptions WHERE product_id LIKE 'of-%' GROUP BY product_id,status").all()
  }));
  app.get('/academy/api/ofertas/preco/:id',auth,(req,res)=>{
    const p=db.prepare("SELECT * FROM products WHERE id=? AND status='publicado'").get(req.params.id);
    if(!p)return res.sendStatus(404);
    res.set('Cache-Control','no-store').json({valor:valorFinal(p,req.usuario.id)});
  });
  app.get('/academy/api/ofertas/pdf/:slug',auth,(req,res)=>{
    const slug=req.params.slug;
    if(!arquivos(req.usuario.id).some(b=>b.slug===slug))return res.sendStatus(403);
    const local=arquivo(slug);
    if(!local)return res.sendStatus(404);
    res.set('Cache-Control','private, no-store').download(local,slug+'.pdf');
  });
}
module.exports={montar,instalar,preco,alternativas,acesso,biblioteca,arquivos,arquivo,pdfs,valorFinal,mensal,anual,produtos,publicados};
