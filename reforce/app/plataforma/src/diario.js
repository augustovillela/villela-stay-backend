/** Diário de exclusões: um arquivo ao lado do banco que sobrevive à restauração de um backup antigo. */
import { closeSync, existsSync, fsyncSync, openSync, readFileSync, writeSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';

export const NOME_DIARIO = 'exclusoes.jsonl';
const caminhos = new WeakMap();

export const resumoDoId = (id) => createHash('sha256').update(String(id)).digest('hex');
export const definirDiario = (db, caminho) => { if (caminho) caminhos.set(db, caminho); else caminhos.delete(db); };
export const diarioDoBanco = (db) => caminhos.get(db) ?? null;

function anotar(caminho, registro) {
  const fd = openSync(caminho, 'a');
  try {
    // quebra de linha ANTES também: um registro cortado por queda não gruda no próximo
    writeSync(fd, '\n' + JSON.stringify(registro) + '\n');
    fsyncSync(fd); // chega ao disco antes de o banco confirmar a exclusão
  } finally {
    closeSync(fd);
  }
}

/** Anota ANTES de apagar: se a anotação falhar, a exclusão falha junto e o erro aparece. */
export function anotarExclusao(db, id, agora) {
  const caminho = caminhos.get(db);
  if (caminho) anotar(caminho, { id: resumoDoId(id), em: agora });
}

/**
 * Retiradas da autorização de IA ficam em arquivo SEPARADO: todo resumo que estiver no diário de
 * exclusões apaga o estudante inteiro, e retirar a autorização não pode fazer isso.
 */
export const NOME_REVOGACOES = 'revogacoes-ia.jsonl';
export function anotarRevogacaoIa(db, id, agora) {
  const caminho = caminhos.get(db);
  if (caminho) anotar(join(dirname(caminho), NOME_REVOGACOES), { ia: resumoDoId(id), em: agora });
}

/** Resumo do identificador → data da retirada mais recente. */
export function revogacoesIa(caminho) {
  const ultimas = new Map();
  const texto = caminho && existsSync(caminho) ? readFileSync(caminho, 'utf8') : '';
  for (const [, id, em] of texto.matchAll(/"ia":"([0-9a-f]{64})","em":"([^"]+)"/g)) if (!(ultimas.get(id) >= em)) ultimas.set(id, em);
  return ultimas;
}

/** Todos os resumos do diário. Lê por padrão, e não por JSON, para uma linha estragada não travar a leitura. */
export const resumosDoDiario = (caminho) => new Set(caminho && existsSync(caminho) ? readFileSync(caminho, 'utf8').match(/[0-9a-f]{64}/g) : []);
