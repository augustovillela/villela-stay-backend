// Login único Academia → Reforce. A Academia confere e-mail e senha (a conta é uma só) e entrega ao Reforce
// um passe assinado, de 60 segundos e uso único. O Reforce roda em processo separado e NÃO recebe o JWT_SECRET:
// a chave que ele recebe é DERIVADA (HMAC com rótulo), serve só para este passe e não revela o segredo original.
'use strict';
const crypto = require('crypto');

const derivarChave = (jwtSecret) => crypto.createHmac('sha256', String(jwtSecret)).update('reforce-sso-v1').digest('hex');

function criarPasse(chave, { uid, nome, email, verificado, temCurso }, agora = Date.now()) {
  // `h`: marca (SHA-256) do e-mail, só se a Academia já o confirmou — é o que reconhece o estudante convidado pelo responsável
  const h = verificado && email ? crypto.createHash('sha256').update(String(email).trim().toLowerCase()).digest('hex') : undefined;
  const corpo = Buffer.from(JSON.stringify({ h, c: temCurso ? 1 : 0, u: String(uid), nome: String(nome || '').slice(0, 80), n: crypto.randomBytes(12).toString('base64url'), e: agora + 60_000 })).toString('base64url');
  const sig = crypto.createHmac('sha256', chave).update(`passe.${corpo}`).digest('base64url');
  return `passe.${corpo}.${sig}`;
}

/** academia.<domínio> → reforce.<domínio>; qualquer outro host não serve de ponte. */
const hostDoReforce = (host) => (/^academia\./i.test(String(host || '')) ? String(host).replace(/^academia\./i, 'reforce.') : null);

const PAGINA_ENTRAR = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Entrar · Villela Academy</title>
<style>body{font-family:system-ui,sans-serif;background:#f4f7fc;margin:0;display:grid;place-items:center;min-height:100vh}main{background:#fff;max-width:22rem;margin:1rem;padding:1.5rem;border-radius:14px;box-shadow:0 4px 20px #0001}h1{font-size:1.3rem;margin:0 0 .5rem}label{display:block;margin:.7rem 0}input{width:100%;box-sizing:border-box;padding:.6rem;font-size:1rem;border:1px solid #9aa7bd;border-radius:8px}button{width:100%;padding:.8rem;font-size:1rem;font-weight:700;color:#fff;background:#163a73;border:0;border-radius:10px;margin-top:.5rem}.erro{color:#a40000;min-height:1.2rem}</style></head>
<body><main><h1>Entrar na Villela Academy</h1><p>Use a mesma conta do curso. Depois você volta ao Reforce.</p>
<form id="f"><label>E-mail <input name="email" type="email" autocomplete="username" required></label><label>Senha <input name="senha" type="password" autocomplete="current-password" required></label>
<label id="c2" hidden>Código do autenticador <input name="codigo" inputmode="numeric" autocomplete="one-time-code"></label><p class="erro" id="e" role="alert"></p><button>Entrar</button></form>
<p><a href="/academy">Ainda não tenho conta na Academy</a></p></main>
<script>document.getElementById('f').addEventListener('submit',function(ev){ev.preventDefault();var f=ev.target,e=document.getElementById('e');e.textContent='';
fetch('/academy/api/login',{method:'POST',headers:{'content-type':'application/json'},credentials:'same-origin',body:JSON.stringify({email:f.email.value,senha:f.senha.value,codigo:f.codigo.value})})
.then(function(r){return r.json().then(function(d){return{ok:r.ok,d:d}})}).then(function(x){if(x.ok){location.reload();return}if(x.d.precisa_2fa)document.getElementById('c2').hidden=false;e.textContent=x.d.erro||'Não foi possível entrar.'})
.catch(function(){e.textContent='Sem conexão. Tente de novo.'})});</script></body></html>`;

let entradaUnica = null;

/** `resolver(req)` devolve { usuario } ou null (do verificador de sessão da Academia). */
function registrar(app, { jwtSecret, resolver, temCurso = () => true, validarLogin = null }) {
  const chave = derivarChave(jwtSecret);
  // Entrada direta pelo formulário do Reforce: confere e-mail e senha na Academia e devolve o passe, sem tela intermediária.
  entradaUnica = validarLogin ? (d) => {
    const r = validarLogin(d);
    if (!r.ok) return r;
    const u = r.usuario;
    return { ok: true, passe: criarPasse(chave, { uid: u.id, nome: u.nome, email: u.email, verificado: !!u.email_verificado, temCurso: !!temCurso(u) }) };
  } : null;
  app.get('/academy/reforce/entrar', (req, res) => {
    const destino = hostDoReforce(req.hostname);
    if (!destino) return res.status(404).send('Não encontrado.');
    res.setHeader('Cache-Control', 'no-store');
    const s = resolver(req);
    if (!s) return res.status(200).type('html').send(PAGINA_ENTRAR);
    // Uma conta só: o passe diz se a pessoa TEM o curso (`c`). Quem decide o que fazer com isso é o Reforce:
    // responsável exige o curso; estudante convidado pelo responsável entra sem comprar nada.
    const passe = criarPasse(chave, { uid: s.usuario.id, nome: s.usuario.nome, email: s.usuario.email, verificado: !!s.usuario.email_verificado, temCurso: !!temCurso(s.usuario) });
    res.redirect(302, `https://${destino}/sso?t=${encodeURIComponent(passe)}`);
  });
}

/** { ok, passe } ou { ok:false, erro } — `erro`: senha | codigo | codigo_errado | bloqueio | indisponivel. */
const entrar = (d) => (entradaUnica ? entradaUnica(d) : { ok: false, erro: 'indisponivel' });

module.exports = { derivarChave, criarPasse, hostDoReforce, registrar, entrar };
