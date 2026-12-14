/**
 * O que pode chegar ao estudante. Padrão: FECHADO. Uma habilidade só é liberada quando TODO o conteúdo ativo dela
 * (aula e itens) tem como decisão mais recente "aprovado". A unidade é a habilidade inteira porque sondagem,
 * prática, transferência e reavaliação foram desenhadas como conjunto.
 *
 * `liberarSemRevisao(db)` desliga a trava para aquela conexão: só desenvolvimento e testes (a CLI recusa em produção).
 */
const semRevisao = new WeakSet();
export const liberarSemRevisao = (db) => { semRevisao.add(db); return db; };
export const exigeRevisao = (db) => !semRevisao.has(db);

/** Decisão mais recente de uma atividade; `alias` é a linha de `atividades` consultada. */
export const sqlDecisao = (alias, coluna = 'decisao') =>
  `(SELECT r.${coluna} FROM revisoes_conteudo r WHERE r.atividade_id = ${alias}.id AND r.atividade_versao = ${alias}.versao
     ORDER BY r.decidida_em DESC, r.rowid DESC LIMIT 1)`;

/** Condição SQL sobre a linha `alias` de `atividades`: a habilidade dela está liberada. */
export const sqlLiberada = (db, alias = 'a') =>
  semRevisao.has(db)
    ? '1'
    : `NOT EXISTS (SELECT 1 FROM atividades p WHERE p.habilidade_id = ${alias}.habilidade_id AND p.ativa = 1
         AND COALESCE(${sqlDecisao('p')}, '') <> 'aprovado')`;

/** Uma versão de item já emitida ainda pode ser mostrada e corrigida? */
export const podeServir = (db, itemId, versao) =>
  semRevisao.has(db) ||
  !!db.prepare(`SELECT 1 FROM atividades a WHERE a.id = ? AND a.versao = ? AND a.ativa = 1 AND ${sqlLiberada(db)}`).get(itemId, versao);
