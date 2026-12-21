// Reforce (curso de reforço escolar) — roda como PROCESSO SEPARADO dentro deste serviço, em reforce.<domínio>.
// Separado de propósito: carga de conteúdo ou falha dele não trava o resto, e ele NÃO recebe as variáveis
// (segredos) do backend. O conteúdo (questões e gabaritos) NÃO fica neste repositório, que é público: vem de um
// pacote no bucket privado do R2, baixado a cada partida. Banco em DATA_DIR/reforce/curso.db.
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const zlib = require('zlib');
const { spawn, execFile } = require('child_process');
const { pathToFileURL } = require('url');

let ssoChave = '';
const PORTA = Number(process.env.REFORCE_PORTA || 3917);
const PACOTE = 'pacote/conteudo.json.gz';
const RAIZ = path.join(os.tmpdir(), 'reforce-app');
const CLI = path.join(RAIZ, 'plataforma', 'src', 'cli.js');

const r2 = () => {
  const { REFORCE_R2_ENDPOINT: endpoint, REFORCE_R2_BUCKET: bucket, REFORCE_R2_CHAVE: chave, REFORCE_R2_SEGREDO: segredo } = process.env;
  return endpoint && bucket && chave && segredo ? { endpoint: endpoint.replace(/\/+$/, ''), bucket, chave, segredo } : null;
};

function ambiente(dataDir) {
  const c = r2();
  return {
    PATH: process.env.PATH, TZ: process.env.TZ || 'UTC', NODE_ENV: 'production', HOST: '127.0.0.1', PORTA: String(PORTA), CONFIAR_PROXY: '1',
    SSO_SEGREDO: ssoChave,
    CAMINHO_BANCO: path.join(dataDir, 'reforce', 'curso.db'),
    // Decisão do responsável pela operação: publicar sem revisão humana, com aviso em todas as páginas.
    LIBERAR_SEM_REVISAO: '1', ACEITE_SEM_REVISAO: '2026-12-14',
    // O ambiente do filho é fechado: sem repassar, a variável ligada no Render nunca chega e a ampliação não carrega.
    REFORCE_AMPLIACAO: process.env.REFORCE_AMPLIACAO === '1' ? '1' : '0',
    VIDEOS_R2_ENDPOINT: c.endpoint, VIDEOS_R2_BUCKET: c.bucket, VIDEOS_R2_CHAVE: c.chave, VIDEOS_R2_SEGREDO: c.segredo,
    // Correção por IA do problema escrito pelo estudante: só liga com REFORCE_IA_CHAVE (e o responsável autoriza por estudante).
    ...(process.env.REFORCE_IA_CHAVE ? { REFORCE_IA_CHAVE: process.env.REFORCE_IA_CHAVE } : {}),
    ...(process.env.REFORCE_IA_MODELO ? { REFORCE_IA_MODELO: process.env.REFORCE_IA_MODELO } : {}),
    ...(process.env.REFORCE_IA_LIMITE_DIA ? { REFORCE_IA_LIMITE_DIA: process.env.REFORCE_IA_LIMITE_DIA } : {}),
  };
}

/** Monta em pasta temporária o código deste repositório mais o conteúdo baixado do R2. */
async function preparar() {
  fs.rmSync(RAIZ, { recursive: true, force: true });
  fs.cpSync(path.join(__dirname, 'app'), RAIZ, { recursive: true });
  const { assinar } = await import(pathToFileURL(path.join(RAIZ, 'plataforma', 'src', 'r2.js')).href);
  const c = r2();
  const resp = await fetch(assinar('GET', `${c.endpoint}/${c.bucket}/${PACOTE}`, { chave: c.chave, segredo: c.segredo }));
  if (!resp.ok) throw new Error(`pacote de conteúdo: HTTP ${resp.status}`);
  const arquivos = JSON.parse(zlib.gunzipSync(Buffer.from(await resp.arrayBuffer())).toString('utf8'));
  for (const [nome, texto] of Object.entries(arquivos)) {
    const destino = path.resolve(RAIZ, nome);
    if (!destino.startsWith(RAIZ + path.sep)) throw new Error('pacote de conteúdo com caminho inválido');
    fs.mkdirSync(path.dirname(destino), { recursive: true });
    fs.writeFileSync(destino, texto);
  }
}

let pronto = false;
let espera = 5000;
async function ligar(dataDir) {
  try {
    await preparar();
    fs.mkdirSync(path.join(dataDir, 'reforce'), { recursive: true });
    const filho = spawn(process.execPath, [CLI, 'servir'], { env: ambiente(dataDir), stdio: ['ignore', 'pipe', 'pipe'] });
    const log = (b) => String(b).split('\n').filter(Boolean).forEach((l) => { if (l.includes('Plataforma em')) { pronto = true; espera = 5000; } console.log('[reforce]', l); });
    filho.stdout.on('data', log);
    filho.stderr.on('data', log);
    const matar = () => filho.kill();
    process.once('exit', matar);
    filho.on('exit', (codigo) => { pronto = false; process.removeListener('exit', matar); console.error('[reforce] processo saiu, código', codigo); tentarDeNovo(dataDir); });
  } catch (e) { console.error('[reforce] não subiu:', e.message); tentarDeNovo(dataDir); }
}
function tentarDeNovo(dataDir) {
  setTimeout(() => ligar(dataDir), espera).unref();
  espera = Math.min(espera * 2, 10 * 60_000);
}

const texto = (res, status, corpo, extra = {}) => { res.writeHead(status, { 'content-type': 'text/plain; charset=utf-8', ...extra }); res.end(corpo); };

/** Repassa tudo que chega em reforce.* para o processo do Reforce. Montar ANTES dos leitores de corpo. */
function repassar(req, res, next) {
  if (!String(req.hostname || '').toLowerCase().startsWith('reforce.')) return next();
  // o Render testa a saúde com um dos domínios do serviço: /health é SEMPRE do backend (14/12/2026: derrubou o deploy)
  if (req.path === '/health') return next();
  if (req.path === '/robots.txt') return texto(res, 200, 'User-agent: *\nDisallow: /\n'); // acesso só por convite
  if (!pronto) return texto(res, 503, 'O Reforce está ligando. Tente de novo em um minuto.', { 'retry-after': '60' });
  const headers = { ...req.headers, 'x-forwarded-for': req.ip || '' };
  const saida = http.request({ host: '127.0.0.1', port: PORTA, method: req.method, path: req.originalUrl, headers }, (r) => {
    res.writeHead(r.statusCode, r.headers);
    r.pipe(res);
  });
  saida.on('error', () => { if (!res.headersSent) texto(res, 502, 'O Reforce não respondeu. Tente de novo.'); else res.destroy(); });
  req.pipe(saida);
}

/** Cria a conta de uma família (ou gera senha nova). A senha volta uma única vez. */
function conta(dataDir, { usuario, novaSenha }) {
  return new Promise((ok, falha) => {
    if (!/^[a-z0-9._-]{3,30}$/.test(String(usuario || ''))) return falha(new Error('usuário: 3 a 30 caracteres entre a-z, 0-9, ponto, hífen e sublinhado'));
    if (!pronto) return falha(new Error('o Reforce ainda está ligando'));
    execFile(process.execPath, [CLI, novaSenha ? 'senha' : 'responsavel', usuario], { env: ambiente(dataDir), timeout: 30_000 }, (e, out, err) => (e ? falha(new Error((err || e.message).trim().split('\n').pop())) : ok(out.trim())));
  });
}

function iniciar(dataDir, jwtSecret) {
  if (jwtSecret) ssoChave = require('./sso').derivarChave(jwtSecret);
  if (process.env.REFORCE_OFF === '1' || !r2()) { console.log('[reforce] desligado (sem REFORCE_R2_* ou REFORCE_OFF=1)'); return; }
  ligar(dataDir);
}

module.exports = { repassar, iniciar, conta, estado: () => ({ pronto }) };
