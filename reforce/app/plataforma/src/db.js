import { DatabaseSync } from 'node:sqlite';
import { readdirSync, readFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { definirDiario, NOME_DIARIO } from './diario.js';

const aqui = dirname(fileURLToPath(import.meta.url));
export const RAIZ_PLATAFORMA = join(aqui, '..');
export const RAIZ_PROJETO = join(RAIZ_PLATAFORMA, '..');

/** Abre o banco, liga chaves estrangeiras e aplica as migrações pendentes. */
export const caminhoDoBanco = () => process.env.CAMINHO_BANCO || join(RAIZ_PLATAFORMA, 'dados', 'curso.db');

export function abrir(caminho = caminhoDoBanco(), { diario = caminho === ':memory:' ? null : join(dirname(caminho), NOME_DIARIO) } = {}) {
  if (caminho !== ':memory:') mkdirSync(dirname(caminho), { recursive: true });
  const db = new DatabaseSync(caminho);
  db.exec('PRAGMA foreign_keys = ON; PRAGMA secure_delete = ON'); // dados apagados são sobrescritos no arquivo
  if (caminho !== ':memory:') db.exec('PRAGMA journal_mode = WAL');
  db.exec('PRAGMA busy_timeout = 5000'); // um backup ou comando em paralelo não derruba o pedido
  migrar(db);
  definirDiario(db, diario);
  return db;
}

/** Aplica, em ordem e em transação, cada migração NNN_nome.sql ainda não registrada. */
export function migrar(db, pasta = join(RAIZ_PLATAFORMA, 'migrations')) {
  db.exec(
    'CREATE TABLE IF NOT EXISTS schema_migrations (versao INTEGER PRIMARY KEY, nome TEXT NOT NULL, aplicada_em TEXT NOT NULL)'
  );
  const feitas = new Set(db.prepare('SELECT versao FROM schema_migrations').all().map((r) => r.versao));
  const aplicadas = [];
  for (const arquivo of readdirSync(pasta).filter((f) => /^\d+_.+\.sql$/.test(f)).sort()) {
    const versao = parseInt(arquivo, 10);
    if (feitas.has(versao)) continue;
    db.exec('BEGIN');
    try {
      db.exec(readFileSync(join(pasta, arquivo), 'utf8'));
      db.prepare('INSERT INTO schema_migrations (versao, nome, aplicada_em) VALUES (?, ?, ?)').run(
        versao,
        arquivo,
        new Date().toISOString()
      );
      db.exec('COMMIT');
      aplicadas.push(arquivo);
    } catch (erro) {
      db.exec('ROLLBACK');
      throw new Error(`Migração ${arquivo} falhou: ${erro.message}`);
    }
  }
  return aplicadas;
}

/** Executa fn dentro de uma transação. */
export function transacao(db, fn) {
  db.exec('BEGIN');
  try {
    const r = fn();
    db.exec('COMMIT');
    return r;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}
