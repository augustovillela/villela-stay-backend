// Login único com a Villela Academy.
// A Academia (outro domínio) confere e-mail e senha e devolve um passe assinado, de vida curta e uso único.
// O Reforce NÃO recebe segredos do backend: a chave aqui é derivada (HMAC) e só serve para este passe.
import { createHmac, timingSafeEqual, randomBytes } from 'node:crypto';
import { randomUUID } from 'node:crypto';
import { esc, pagina } from './html.js';
import { hashSenha } from './seguranca.js';

export const chaveSso = () => process.env.SSO_SEGREDO || '';
const assina = (chave, texto) => createHmac('sha256', chave).update(texto).digest('base64url');

/** `tipo.dados.assinatura` — o tipo entra na assinatura, então passe e vínculo não se confundem. */
export function criarToken(chave, tipo, dados, agora, ttlMs) {
  const corpo = Buffer.from(JSON.stringify({ ...dados, n: dados.n || randomBytes(12).toString('base64url'), e: new Date(agora).getTime() + ttlMs })).toString('base64url');
  return `${tipo}.${corpo}.${assina(chave, `${tipo}.${corpo}`)}`;
}

export function lerToken(chave, tipo, token, agora) {
  if (!chave || typeof token !== 'string' || token.length > 2000) return null;
  const [t, corpo, sig, resto] = token.split('.');
  if (t !== tipo || !corpo || !sig || resto !== undefined) return null;
  const esperado = Buffer.from(assina(chave, `${t}.${corpo}`));
  const recebido = Buffer.from(sig);
  if (esperado.length !== recebido.length || !timingSafeEqual(esperado, recebido)) return null;
  try {
    const d = JSON.parse(Buffer.from(corpo, 'base64url').toString('utf8'));
    return d && typeof d.u === 'string' && d.u && typeof d.n === 'string' && d.e > new Date(agora).getTime() ? d : null;
  } catch { return null; }
}

/** Marca o passe como usado. Devolve false se já tinha sido (repetição do mesmo link). */
export function consumir(db, d, agora) {
  db.prepare('DELETE FROM sso_usados WHERE expira_em < ?').run(agora);
  return db.prepare('INSERT OR IGNORE INTO sso_usados (nonce, expira_em) VALUES (?,?)').run(d.n, new Date(d.e + 3600000).toISOString()).changes === 1;
}

export const contaDaAcademy = (db, uid) => db.prepare('SELECT id, papel FROM contas WHERE academy_id = ?').get(uid);

export function criarResponsavelDaAcademy(db, uid, nome, agora) {
  const id = randomUUID();
  const login = `a-${randomBytes(5).toString('hex')}`;
  const apelido = String(nome || '').trim().split(/\s+/)[0].slice(0, 30) || 'Responsável';
  // senha aleatória que ninguém conhece: esta conta entra só pela Academia
  db.prepare("INSERT INTO contas (id, papel, nome_exibicao, criada_em, login, segredo_hash, academy_id) VALUES (?,'responsavel',?,?,?,?,?)")
    .run(id, apelido, agora, login, hashSenha(randomBytes(24).toString('base64url')), uid);
  return { id, papel: 'responsavel' };
}

export const urlAcademia = (req) => {
  const host = String(req.headers.host || '');
  return /^reforce\./i.test(host) ? `https://${host.replace(/^reforce\./i, 'academia.')}/academy/reforce/entrar` : null;
};

export const urlCriarContaAcademia = (req) => {
  const host = String(req.headers.host || '');
  return /^reforce\./i.test(host) ? `https://${host.replace(/^reforce\./i, 'academia.')}/academy` : null;
};

export const urlCursoAcademia = (req) => {
  const host = String(req.headers.host || '');
  return /^reforce\./i.test(host) ? `https://${host.replace(/^reforce\./i, 'academia.')}/academy/cursos/reforce` : null;
};

/** A conta da Academy é válida, mas não tem o curso e não foi convidada por um responsável. */
export const paginaSemCurso = (req) => pagina({ titulo: 'Falta o curso', trilha: [{ nome: 'Início', href: '/' }, { nome: 'Entrar' }], corpo: `<div class="caixa"><p>Esta conta da Villela Academy ainda não tem o curso Reforce.</p>
<p><strong>Se você é estudante:</strong> peça ao responsável para cadastrar o seu e-mail aqui no Reforce e confirme o e-mail na Academy (o link chega na caixa de entrada quando você cria a conta). Depois toque de novo em “Entrar com a conta da Academy”.</p>
<p><strong>Se você é responsável:</strong> ${urlCursoAcademia(req) ? `<a href="${esc(urlCursoAcademia(req))}">veja o curso Reforce na Academy</a>` : 'veja o curso Reforce na Academy'}.</p></div>` });

export const botaoAcademia = (req) => (chaveSso() && urlAcademia(req)
  ? `<p class="grande"><a class="botao grande" href="${esc(urlAcademia(req))}">Entrar com a conta da Academy</a></p><p class="recado">Mesmo e-mail e senha da Villela Academy, onde fica o curso.</p>`
  : '');

export const paginaPasseInvalido = (req) => pagina({ titulo: 'Link vencido', trilha: [{ nome: 'Início', href: '/' }, { nome: 'Entrar' }], corpo: `<div class="caixa"><p>Este link de entrada venceu ou já foi usado.</p><p class="grande"><a class="botao grande" href="/entrar">Entrar de novo</a></p></div>` });

export const paginaVincular = (req, tokenVinculo, nome) => pagina({
  titulo: 'Primeiro acesso', trilha: [{ nome: 'Início', href: '/' }, { nome: 'Primeiro acesso' }],
  corpo: `<div class="caixa"><p>Olá${nome ? `, ${esc(String(nome).split(/\s+/)[0])}` : ''}! Sua conta da Academy está certa. Falta ligá-la ao Reforce.</p>
<h2>Já tenho usuário no Reforce</h2>
<form method="post" action="/sso/vincular"><input type="hidden" name="v" value="${esc(tokenVinculo)}">
<p><label>Usuário do Reforce <input name="login" autocomplete="username" autocapitalize="none" required></label></p>
<p><label>Senha do Reforce <input name="senha" type="password" autocomplete="current-password" required></label></p>
<p class="grande"><button>Ligar minhas contas</button></p></form>
<h2>Sou responsável e é meu primeiro acesso</h2>
<form method="post" action="/sso/novo"><input type="hidden" name="v" value="${esc(tokenVinculo)}">
<p class="grande"><button>Criar minha conta de responsável</button></p></form></div>
<p class="recado">Contas de crianças são criadas pelo responsável, dentro do Reforce.</p>`,
});

/** Entra de fato: o cookie é Strict, então a página abre o destino por meta refresh (um redirect vindo da Academia não levaria o cookie). */
export const paginaEntrando = (destino) => pagina({ titulo: 'Entrando', trilha: [{ nome: 'Entrando' }], corpo: `<meta http-equiv="refresh" content="0;url=${esc(destino)}"><div class="caixa"><p>Entrando…</p><p><a href="${esc(destino)}">Continuar</a></p></div>` });
