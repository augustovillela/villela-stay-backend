/**
 * Backup e restauração do banco, respeitando a exclusão de dados (LGPD).
 *
 * Um backup guarda quem existia naquele dia. Restaurá-lo sozinho traria de volta estudantes que o
 * responsável apagou depois. Por isso cada exclusão é anotada num DIÁRIO ao lado do banco (só o
 * resumo SHA-256 do identificador e a data), copiado para a pasta de backup, e a restauração apaga
 * de novo todo mundo que estiver no diário.
 */
import { chmodSync, copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { dirname, join, resolve } from 'node:path';
import { abrir } from './db.js';
import { diarioDoBanco, NOME_DIARIO, NOME_REVOGACOES, resumoDoId, resumosDoDiario, revogacoesIa } from './diario.js';
import { apagarEstudante } from './contas.js';

export const DIAS_DE_BACKUP_PADRAO = 30;
const NOME = /^curso-(\d{8}T\d{6}Z)(-antes-de-restaurar)?\.db$/;
const carimbo = (agora) => agora.replace(/[-:]/g, '').replace(/\.\d+/, '');
const dataDoCarimbo = (c) => new Date(`${c.slice(0, 4)}-${c.slice(4, 6)}-${c.slice(6, 8)}T${c.slice(9, 11)}:${c.slice(11, 13)}:${c.slice(13, 15)}Z`);

const linhasDoDiario = (caminho) => (caminho && existsSync(caminho) ? readFileSync(caminho, 'utf8').split('\n').filter(Boolean) : []);

/** Junta dois diários sem repetir linha: nenhum lado pode apagar o que o outro sabe. */
function unirDiarios(destino, ...origens) {
  const linhas = [...new Set([destino, ...origens].flatMap(linhasDoDiario))];
  writeFileSync(`${destino}.tmp`, linhas.map((l) => l + '\n').join(''));
  renameSync(`${destino}.tmp`, destino);
}

/** Apaga todo estudante que consta na lista de exclusões. */
function apagarListados(db, resumos, motivo, agora) {
  let n = 0;
  for (const { id } of db.prepare("SELECT id FROM contas WHERE papel = 'estudante'").all()) {
    if (resumos.has(resumoDoId(id))) { apagarEstudante(db, id, { motivo, agora }); n++; }
  }
  return n;
}

/** Refaz as retiradas da autorização de IA. O que foi autorizado ou escrito DEPOIS da retirada fica. */
function reaplicarRevogacoesIa(db, revogacoes) {
  if (!revogacoes.size) return;
  for (const { id } of db.prepare("SELECT id FROM contas WHERE papel = 'estudante'").all()) {
    const em = revogacoes.get(resumoDoId(id));
    if (!em) continue;
    db.prepare('DELETE FROM consentimentos_ia WHERE estudante_id = ? AND aceito_em <= ?').run(id, em);
    db.prepare('DELETE FROM problemas_criados WHERE estudante_id = ? AND criado_em <= ?').run(id, em);
  }
}

/** Junta o arquivo de retiradas de `pastas` no da primeira e devolve o caminho dele. */
function unirRevogacoes(destino, ...pastas) {
  const arquivo = join(destino, NOME_REVOGACOES);
  const origens = pastas.map((p) => join(p, NOME_REVOGACOES)).filter(existsSync);
  if (origens.length) unirDiarios(arquivo, ...origens);
  return arquivo;
}

/**
 * Roda na partida do servidor: cobre o banco que voltou por fora do comando `restaurar` (cópia do arquivo,
 * snapshot parcial) e a queda entre anotar e apagar. `pastaBackup` traz as exclusões conhecidas lá.
 */
export function reaplicarExclusoes(db, { pastaBackup, agora = new Date().toISOString() } = {}) {
  const diario = diarioDoBanco(db);
  if (!diario) return 0;
  const externo = pastaBackup ? join(pastaBackup, NOME_DIARIO) : null;
  if (externo && existsSync(externo)) unirDiarios(diario, externo);
  reaplicarRevogacoesIa(db, revogacoesIa(unirRevogacoes(dirname(diario), ...(pastaBackup ? [pastaBackup] : []))));
  return apagarListados(db, resumosDoDiario(diario), 'reaplicada_na_partida', agora);
}

/** Já existe cópia feita há menos de `horas`? Evita que um servidor reiniciando sem parar encha o disco. */
export function temCopiaRecente(pasta, { agora = new Date().toISOString(), horas = 20 } = {}) {
  const limite = new Date(agora).getTime() - horas * 3600000;
  let nomes;
  try { nomes = readdirSync(pasta); } catch { return false; } // pasta ausente ou ilegível: não há cópia, e a tentativa de copiar é que reclama
  return nomes.some((f) => { const m = NOME.exec(f); return m && !m[2] && dataDoCarimbo(m[1]).getTime() > limite; });
}

/** Abre a cópia e confere se o SQLite a considera íntegra e se é mesmo um banco deste curso. */
export function conferirCopia(arquivo) {
  const db = new DatabaseSync(arquivo, { readOnly: true });
  try {
    const r = db.prepare('PRAGMA integrity_check').get().integrity_check;
    if (r !== 'ok') throw new Error(`cópia corrompida: ${r}`);
    return { contas: db.prepare('SELECT COUNT(*) c FROM contas').get().c, eventos: db.prepare('SELECT COUNT(*) c FROM eventos').get().c };
  } finally {
    db.close();
  }
}

/**
 * Copia o banco aberto para `pasta` (instantâneo consistente, mesmo com o servidor rodando),
 * confere a cópia e remove cópias mais velhas que `dias`. A mais nova nunca é removida.
 */
export function fazerBackup(db, pasta, { agora = new Date().toISOString(), dias = DIAS_DE_BACKUP_PADRAO } = {}) {
  mkdirSync(pasta, { recursive: true });
  const arquivo = join(pasta, `curso-${carimbo(agora)}.db`);
  const parcial = `${arquivo}.parcial`;
  rmSync(parcial, { force: true });
  let conferido;
  try {
    db.prepare('VACUUM INTO ?').run(parcial);
    conferido = conferirCopia(parcial);
    renameSync(parcial, arquivo); // só ganha o nome definitivo depois de conferida
  } catch (e) {
    rmSync(parcial, { force: true }); // sobra seria um banco inteiro que a retenção não enxerga
    throw e;
  }
  try { chmodSync(arquivo, 0o600); } catch { /* sistema sem permissões POSIX */ }
  const diario = diarioDoBanco(db);
  if (diario) {
    unirDiarios(join(pasta, NOME_DIARIO), diario);
    unirRevogacoes(pasta, dirname(diario));
  }
  return { arquivo, ...conferido, removidos: limparAntigos(pasta, { agora, dias }) };
}

export function limparAntigos(pasta, { agora = new Date().toISOString(), dias = DIAS_DE_BACKUP_PADRAO } = {}) {
  for (const f of readdirSync(pasta)) if (f.endsWith('.db.parcial')) rmSync(join(pasta, f), { force: true }); // sobra de processo morto
  const copias = readdirSync(pasta).filter((f) => NOME.test(f)).sort();
  const maisNova = copias.filter((f) => !f.includes('antes-de')).at(-1);
  const limite = new Date(agora).getTime() - dias * 86400000;
  const velhas = copias.filter((f) => f !== maisNova && dataDoCarimbo(NOME.exec(f)[1]).getTime() < limite);
  for (const f of velhas) rmSync(join(pasta, f), { force: true });
  return velhas.length;
}

/**
 * No modo WAL, o bloqueio exclusivo só sai se ninguém mais estiver com o banco aberto, mesmo ocioso.
 * Banco ilegível não conta como "em uso": é justamente o caso de restaurar.
 */
function recusarSeEmUso(destino) {
  if (!existsSync(destino)) return;
  let db;
  try {
    db = new DatabaseSync(destino);
    db.exec('PRAGMA busy_timeout = 0; PRAGMA locking_mode = EXCLUSIVE; BEGIN EXCLUSIVE; COMMIT');
  } catch (e) {
    if (e.errcode === 5 || e.errcode === 6) throw new Error('o banco está em uso: pare o servidor antes de restaurar');
  } finally {
    try { db?.close(); } catch { /* já fechado */ }
  }
}

/**
 * Restaura `backup` sobre `destino`. O SERVIDOR PRECISA ESTAR PARADO.
 * O banco que estava no destino é preservado na pasta do backup (com sufixo antes-de-restaurar),
 * e quem consta nos diários de exclusão é apagado da cópia antes de ela entrar em uso.
 */
export function restaurar(backup, destino, { agora = new Date().toISOString(), semDiario = false, pastaPreservado } = {}) {
  if (resolve(backup) === resolve(destino)) throw new Error('o backup e o destino são o mesmo arquivo');
  conferirCopia(backup);
  mkdirSync(dirname(destino), { recursive: true });
  const pastaBackup = dirname(backup);
  const diarioDestino = join(dirname(destino), NOME_DIARIO);
  const diarioBackup = join(pastaBackup, NOME_DIARIO);
  if (!semDiario && !existsSync(diarioDestino) && !existsSync(diarioBackup)) {
    throw new Error(`não achei ${NOME_DIARIO} ao lado do backup nem do banco: restaurar assim traria de volta estudantes apagados. Copie o arquivo para a pasta do backup.`);
  }
  recusarSeEmUso(destino);
  if (existsSync(diarioDestino) || existsSync(diarioBackup)) unirDiarios(diarioDestino, diarioBackup);

  const revogacoes = unirRevogacoes(dirname(destino), pastaBackup);

  const novo = `${destino}.restaurando`;
  for (const s of ['', '-wal', '-shm']) rmSync(novo + s, { force: true });
  copyFileSync(backup, novo);
  const db = abrir(novo, { diario: null }); // aplica migrações; reapagar não precisa anotar de novo
  let reapagados = 0;
  try {
    reapagados = apagarListados(db, resumosDoDiario(diarioDestino), 'reaplicada_na_restauracao', agora);
    reaplicarRevogacoesIa(db, revogacoesIa(revogacoes));
    db.exec('DELETE FROM sessoes'); // sessão antiga não volta a valer
    db.exec('PRAGMA wal_checkpoint(TRUNCATE); PRAGMA journal_mode = DELETE');
  } finally {
    db.close();
  }

  let preservado = null;
  const guardarEm = pastaPreservado || pastaBackup; // de preferência a pasta que a retenção limpa
  if (existsSync(destino)) {
    mkdirSync(guardarEm, { recursive: true });
    preservado = join(guardarEm, `curso-${carimbo(agora)}-antes-de-restaurar.db`);
    const atual = new DatabaseSync(destino);
    try { atual.prepare('VACUUM INTO ?').run(preservado); } catch (e) { preservado = null; console.error('Não consegui preservar o banco atual:', e.message); } finally { atual.close(); }
    if (!preservado) { // banco atual ilegível: guarda o arquivo como está
      preservado = join(guardarEm, `curso-${carimbo(agora)}-antes-de-restaurar.db`);
      copyFileSync(destino, preservado);
    }
  }
  // um -wal velho seria aplicado sobre o banco novo e o corromperia
  for (const s of ['-wal', '-shm']) rmSync(destino + s, { force: true });
  renameSync(novo, destino);
  return { destino, preservado, reapagados, ...conferirCopia(destino) };
}
