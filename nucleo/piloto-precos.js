'use strict';
// Só novas adesões mensais de contas escolhidas pelo administrador.
// Nenhuma escrita em planos, cobranças anuais ou assinaturas já existentes.
const planos={
  crm:['starter',7900,3990],vsm:['starter',12900,5990],
  'legal-saas':['essencial',14900,7990],vdocs:['starter',9900,4990],
  vpe:['starter',14900,7990],music:['starter',3900,1990]
};
function init(db){
  db.exec("CREATE TABLE IF NOT EXISTS piloto_preco (sistema TEXT, conta TEXT, inicio TEXT, PRIMARY KEY(sistema,conta))");
}
function elegivel(db,sistema,conta){
  if(!conta||!Object.hasOwn(planos,sistema))return false;
  const sql=sistema==='music'?"SELECT 1 FROM assinaturas_music WHERE conta_id=? AND status IN ('ativa','cancelada','inadimplente','cortesia')":"SELECT 1 FROM subscriptions WHERE tenant_id=? AND status IN ('ativa','cancelada','inadimplente','pausada')";
  return !db.prepare(sql).get(conta);
}
function aplicar(db,sistema,conta,p){
  if(!p || !conta || !Object.hasOwn(planos,sistema))return p;
  const [slug,regular,oferta]=planos[sistema],col=sistema==='music'?'preco_cents':'preco_centavos';
  if(p.slug!==slug||p[col]!==regular)return p;
  const store=require('../academy/db').db;
  init(store);
  if(!store.prepare('SELECT 1 FROM piloto_preco WHERE sistema=? AND conta=?').get(sistema,conta)||!elegivel(db,sistema,conta))return p;
  return {...p,[col]:oferta};
}
function registrar(app,auth,admin){
  const store=require('../academy/db').db;
  init(store);
  app.post('/staff/api/academy/piloto-precos',auth,admin,(req,res)=>{
    const {sistema,conta,ativar}=req.body||{};
    if(!Object.hasOwn(planos,sistema)||typeof conta!=='string'||!/^[a-zA-Z0-9_-]{1,100}$/.test(conta)||typeof ativar!=='boolean')return res.sendStatus(400);
    if(ativar){
      const db=require('../'+sistema+'/db').db;
      const tabela=sistema==='music'?'contas_music':'tenants';
      if(!db.prepare('SELECT 1 FROM '+tabela+' WHERE id=?').get(conta))return res.status(404).json({erro:'Conta não encontrada nesse sistema.'});
      if(!elegivel(db,sistema,conta))return res.status(409).json({erro:'Conta com histórico de assinatura.'});
      store.prepare("INSERT OR IGNORE INTO piloto_preco VALUES(?,?,datetime('now'))").run(sistema,conta);
    }else store.prepare('DELETE FROM piloto_preco WHERE sistema=? AND conta=?').run(sistema,conta);
    res.json({sistema,ativar,preco_centavos:planos[sistema][ativar?2:1]});
  });
  app.get('/staff/api/academy/piloto-precos',auth,admin,(req,res)=>{
    const totais=[];
    for(const {sistema,contas} of store.prepare('SELECT sistema,COUNT(*) contas FROM piloto_preco GROUP BY sistema').all()){
      if(!Object.hasOwn(planos,sistema))continue;
      const db=require('../'+sistema+'/db').db;
      const rows=store.prepare('SELECT conta FROM piloto_preco WHERE sistema=?').all(sistema);
      const q=db.prepare(sistema==='music'?"SELECT 1 FROM assinaturas_music WHERE conta_id=? AND status='ativa' AND preco_cents=?":"SELECT 1 FROM subscriptions WHERE tenant_id=? AND status='ativa' AND valor_centavos=?");
      const ativas=rows.filter(x=>q.get(x.conta,planos[sistema][2])).length;
      totais.push({sistema,contas,ativas,mensal_centavos:ativas*planos[sistema][2]});
    }
    res.json(totais);
  });
}
module.exports={aplicar,registrar,planos};
