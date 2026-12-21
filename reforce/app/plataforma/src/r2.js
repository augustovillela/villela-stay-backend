/** Endereços assinados (AWS SigV4) para o Cloudflare R2, sem dependências. Os vídeos saem direto de lá. */
import { createHash, createHmac } from 'node:crypto';

const sha = (t) => createHash('sha256').update(t).digest('hex');
const hmac = (k, t) => createHmac('sha256', k).update(t).digest();
const cod = (s) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());

export function assinar(metodo, endereco, { chave, segredo, regiao = 'auto', agora = new Date(), validade = 3600 }) {
  const u = new URL(endereco);
  const data = agora.toISOString().replace(/[-:]|\.\d{3}/g, '');
  const escopo = `${data.slice(0, 8)}/${regiao}/s3/aws4_request`;
  const consulta = Object.entries({ 'X-Amz-Algorithm': 'AWS4-HMAC-SHA256', 'X-Amz-Credential': `${chave}/${escopo}`, 'X-Amz-Date': data, 'X-Amz-Expires': String(validade), 'X-Amz-SignedHeaders': 'host' })
    .sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => `${cod(k)}=${cod(v)}`).join('&');
  const pedido = [metodo, u.pathname, consulta, `host:${u.host}\n`, 'host', 'UNSIGNED-PAYLOAD'].join('\n');
  const aAssinar = ['AWS4-HMAC-SHA256', data, escopo, sha(pedido)].join('\n');
  const k = [data.slice(0, 8), regiao, 's3', 'aws4_request'].reduce((acc, parte) => hmac(acc, parte), 'AWS4' + segredo);
  return `${u.origin}${u.pathname}?${consulta}&X-Amz-Signature=${hmac(k, aAssinar).toString('hex')}`;
}

/** Configuração dos vídeos no R2, ou null quando vêm do disco local. */
export function configR2(env = process.env) {
  const { VIDEOS_R2_ENDPOINT: endpoint, VIDEOS_R2_BUCKET: bucket, VIDEOS_R2_CHAVE: chave, VIDEOS_R2_SEGREDO: segredo } = env;
  if (!endpoint || !bucket || !chave || !segredo) return null;
  return { endpoint: endpoint.replace(/\/+$/, ''), bucket, chave, segredo };
}
export const enderecoDoVideo = (cfg, codigo, metodo = 'GET') => assinar(metodo, `${cfg.endpoint}/${cfg.bucket}/aulas/${codigo}.mp4`, { chave: cfg.chave, segredo: cfg.segredo, validade: 4 * 3600 });
export const enderecoDoAudio = (cfg, codigo, metodo = 'GET') => assinar(metodo, `${cfg.endpoint}/${cfg.bucket}/audios/${codigo}.mp3`, { chave: cfg.chave, segredo: cfg.segredo, validade: 4 * 3600 });
