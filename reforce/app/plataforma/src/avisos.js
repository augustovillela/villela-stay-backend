/**
 * Avisos de falha para quem opera. Sai um POST em JSON para `AVISO_URL` (um webhook que repassa ao
 * WhatsApp ou e-mail). Sem `AVISO_URL`, o aviso só vai para o log.
 *
 * Formato da casa (docs/integracoes/notificacoes.md): sistema e evento, dados, "O QUE FAZER".
 * Uma linha só e até 880 caracteres, para caber em modelo do WhatsApp.
 * NENHUM dado de estudante ou responsável entra num aviso.
 */
import { readFileSync, renameSync, writeFileSync } from 'node:fs';

const TETO = 880;
const HORAS_PARA_REPETIR = 24;
const umaLinha = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();

export function montarTexto({ titulo, campos = [], fazer }) {
  const fim = ` | O QUE FAZER: ${umaLinha(fazer)}`;
  const inicio = [titulo, ...campos.map(([k, v]) => `${k}: ${umaLinha(v).slice(0, 300)}`)].map(umaLinha).join(' | ');
  return inicio.slice(0, Math.max(0, TETO - fim.length)) + fim; // corta os dados, nunca a providência
}

/** `https` obrigatório (o endereço é uma senha de fato); `http` só para a própria máquina. */
export function validarUrlDeAviso(url) {
  let u;
  try { u = new URL(url); } catch { throw new Error('AVISO_URL inválida'); } // o erro do Node repetiria o endereço no log
  if (u.protocol !== 'https:' && !(u.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(u.hostname))) throw new Error('AVISO_URL precisa ser https');
  return u.href;
}

/**
 * `avisar(chave, aviso)` manda uma vez e repete no máximo a cada 24 h enquanto o problema durar.
 * `resolvido(chave)` esquece o problema: se voltar, avisa de novo. O estado fica em arquivo para um
 * servidor reiniciando em sequência não disparar um aviso por partida. Envio que falha espera 5, 10, 20, 40
 * e no máximo 60 minutos antes de tentar de novo. Com `novoAposHoras`, um tempo sem ocorrências faz a próxima
 * contar como problema novo.
 */
export function criarAvisador({ url, estado, agora = () => Date.now(), buscar = fetch, registrar = console.error } = {}) {
  let enviados = {};
  try { enviados = JSON.parse(readFileSync(estado, 'utf8')); } catch { /* primeira vez, ou arquivo ilegível */ }
  const emVoo = new Set();
  const falhas = new Map(); // chave -> { n, ate }
  const vistoEm = new Map();
  const gravar = () => {
    if (!estado) return;
    try { writeFileSync(`${estado}.tmp`, JSON.stringify(enviados)); renameSync(`${estado}.tmp`, estado); } catch (e) { registrar(`Não gravei o estado dos avisos: ${e.code || e.name}`); } // disco cheio: segue só na memória
  };

  async function enviar(texto, evento) {
    const r = await buscar(url, {
      method: 'POST', headers: { 'content-type': 'application/json' }, redirect: 'error',
      body: JSON.stringify({ sistema: 'reforce', evento, texto, em: new Date(agora()).toISOString() }),
      signal: AbortSignal.timeout(8000),
    });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
  }

  return {
    /** Nunca lança: avisar não pode derrubar quem está avisando. Devolve true se o aviso saiu. */
    async avisar(chave, aviso, { novoAposHoras } = {}) {
      const antes = vistoEm.get(chave);
      vistoEm.set(chave, agora());
      if (novoAposHoras && antes !== undefined && agora() - antes >= novoAposHoras * 3600000) delete enviados[chave];
      if (emVoo.has(chave) || agora() < (falhas.get(chave)?.ate ?? 0) || agora() - (enviados[chave] ?? -Infinity) < HORAS_PARA_REPETIR * 3600000) return false;
      const texto = montarTexto(aviso);
      registrar(`AVISO${url ? '' : ' (sem AVISO_URL, só no log)'}: ${texto}`);
      if (!url) { enviados[chave] = agora(); return false; }
      emVoo.add(chave);
      try {
        await enviar(texto, chave);
        enviados[chave] = agora();
        falhas.delete(chave);
        gravar();
        return true;
      } catch (e) {
        const n = (falhas.get(chave)?.n ?? 0) + 1;
        falhas.set(chave, { n, ate: agora() + Math.min(60, 5 * 2 ** (n - 1)) * 60000 });
        // o endereço nunca vai para o log
        registrar(`O aviso NÃO saiu: ${e.cause?.code || (e.message.startsWith('HTTP ') ? e.message : e.name)}`);
        return false;
      } finally {
        emVoo.delete(chave);
      }
    },
    resolvido(chave) {
      falhas.delete(chave);
      if (!(chave in enviados)) return;
      delete enviados[chave];
      gravar();
    },
  };
}
