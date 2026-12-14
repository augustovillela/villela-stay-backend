import { scrypt, scryptSync, randomBytes, timingSafeEqual, createHash } from 'node:crypto';
import { promisify } from 'node:util';

const scryptAsync = promisify(scrypt);
const sha = (s) => createHash('sha256').update(s).digest('hex');
const SESSAO_HORAS = 8;
export const TAM_MAX_LOGIN = 64;
export const TAM_MAX_SENHA = 200;

export function hashSenha(senha) {
  const sal = randomBytes(16).toString('hex');
  return `${sal}$${scryptSync(senha, sal, 32).toString('hex')}`;
}

/** Hash de mentira, usado quando o usuário não existe: o tempo de resposta não revela quais logins existem. */
const HASH_FALSO = hashSenha(randomBytes(8).toString('hex'));

/** Verificação assíncrona (scrypt roda fora do laço de eventos, então uma enxurrada de logins não trava o servidor). */
export async function verificarSenha(senha, armazenado) {
  const alvo = armazenado && armazenado.includes('$') ? armazenado : HASH_FALSO;
  const [sal, hash] = alvo.split('$');
  const esperado = Buffer.from(hash, 'hex');
  const calculado = await scryptAsync(String(senha).slice(0, TAM_MAX_SENHA), sal, esperado.length);
  return alvo === armazenado && timingSafeEqual(esperado, calculado);
}

/** Com `seHash`, só cria se a senha conferida ainda for a da conta (senão devolve null): trocar senha derruba também quem estava entrando. */
export function criarSessao(db, contaId, agora = new Date().toISOString(), { seHash } = {}) {
  const token = randomBytes(32).toString('hex');
  const csrf = randomBytes(16).toString('hex');
  const expira = new Date(new Date(agora).getTime() + SESSAO_HORAS * 3600000).toISOString();
  const r = db
    .prepare('INSERT INTO sessoes (token_hash, conta_id, csrf, criada_em, expira_em) SELECT ?,?,?,?,? FROM contas WHERE id = ? AND (? IS NULL OR segredo_hash = ?)')
    .run(sha(token), contaId, csrf, agora, expira, contaId, seHash ?? null, seHash ?? null);
  return r.changes ? { token, csrf, expira } : null;
}

export function lerCookies(req) {
  const saida = {};
  for (const par of String(req.headers.cookie || '').split(';')) {
    const i = par.indexOf('=');
    if (i <= 0) continue;
    try { saida[par.slice(0, i).trim()] = decodeURIComponent(par.slice(i + 1).trim()); } catch { /* cookie malformado é ignorado */ }
  }
  return saida;
}

/** Cookie de sessão. Secure por padrão; só desligue explicitamente em desenvolvimento sem HTTPS. */
export const cookieSessao = (token, { seguro = true, maxAge = SESSAO_HORAS * 3600 } = {}) =>
  `sid=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${maxAge}${seguro ? '; Secure' : ''}`;

/** Sessão válida do pedido, com a conta. Sessões expiradas são removidas. */
export function sessaoDoPedido(db, req, agora = new Date().toISOString()) {
  const token = lerCookies(req).sid;
  if (!token || token.length > 128) return null;
  const s = db
    .prepare('SELECT s.token_hash, s.csrf, s.expira_em, c.id, c.papel, c.nome_exibicao, c.login FROM sessoes s JOIN contas c ON c.id = s.conta_id WHERE s.token_hash = ?')
    .get(sha(token));
  if (!s) return null;
  if (s.expira_em <= agora) { db.prepare('DELETE FROM sessoes WHERE token_hash = ?').run(s.token_hash); return null; }
  return { csrf: s.csrf, conta: { id: s.id, papel: s.papel, nome: s.nome_exibicao, login: s.login }, token_hash: s.token_hash };
}

export const encerrarSessao = (db, tokenHash) => db.prepare('DELETE FROM sessoes WHERE token_hash = ?').run(tokenHash);

/** Limite de tentativas em memória, com purga por tempo e teto de chaves (não cresce sem limite). */
export function criarLimitador({ max = 5, janelaMs = 15 * 60000, maxChaves = 5000 } = {}) {
  const m = new Map();
  const limpa = (agora) => {
    for (const [k, v] of m) {
      const vivos = v.filter((t) => agora - t < janelaMs);
      if (vivos.length) m.set(k, vivos); else m.delete(k);
    }
    while (m.size > maxChaves) m.delete(m.keys().next().value); // descarta as mais antigas
  };
  return {
    bloqueado(chave, agora = Date.now()) {
      if (m.size > maxChaves / 2) limpa(agora);
      const l = (m.get(chave) || []).filter((t) => agora - t < janelaMs);
      return l.length >= max;
    },
    falha(chave, agora = Date.now()) {
      if (m.size >= maxChaves) limpa(agora);
      m.set(chave, [...(m.get(chave) || []).filter((t) => agora - t < janelaMs), agora]);
      while (m.size > maxChaves) m.delete(m.keys().next().value);
    },
    zera(chave) { m.delete(chave); },
    tamanho: () => m.size,
  };
}

export function csrfConfere(sessao, enviado) {
  if (!sessao || !enviado) return false;
  const a = Buffer.from(sessao.csrf), b = Buffer.from(String(enviado));
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Defesa em profundidade contra CSRF (inclusive no login): se o pedido traz Origin, ele precisa ser o próprio host. */
export function origemConfere(req) {
  const o = req.headers.origin;
  if (!o) return true; // navegação sem Origin (ou cliente não-navegador); o token CSRF e o SameSite cobrem o resto
  try { return new URL(o).host === req.headers.host; } catch { return false; }
}

/** Endereço do cliente. Só confia em X-Forwarded-For quando o operador declara que há um proxy de confiança. */
export function ipDoPedido(req, confiarProxy = false) {
  const saltos = Number(confiarProxy); // quantos proxies NOSSOS há na frente (true = 1)
  if (saltos > 0) {
    // Cada proxy acrescenta ao fim da lista quem falou com ele. O começo da lista o próprio cliente escreve.
    const lista = String(req.headers['x-forwarded-for'] || '').split(',').map((s) => s.trim()).filter(Boolean);
    const x = lista[lista.length - saltos];
    if (x) return x.slice(0, 64);
  }
  return String(req.socket.remoteAddress || 'desconhecido').slice(0, 64);
}
