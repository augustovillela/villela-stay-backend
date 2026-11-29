// =====================================================================
// Villela Academy — QUARENTENA de produtos ("Excluir curso", 29/11/2026).
//
// Excluir NÃO apaga nada: o produto passa ao status 'excluido', que nenhuma
// listagem pública aceita (vitrine, busca, categorias, produtor, sitemap e
// recomendação filtram por 'publicado'/'pausado'). Aulas, materiais, mídia,
// matrículas, progresso, pedidos e certificados ficam onde estão, e quem já
// tinha acesso CONTINUA com acesso. Restaurar devolve o status anterior.
//
// Prazo: 30 dias para o produtor restaurar. Vencido o prazo, só o admin da
// plataforma restaura. NADA é apagado automaticamente — nem banco, nem R2:
// eliminação definitiva é decisão do Augusto e não está implementada.
// =====================================================================
'use strict';
const { db, nowISO } = require('./db');
const ct = require('./repo-conteudo');

const DIAS = 30;
const norm = (t) => String(t == null ? '' : t).normalize('NFC').replace(/\s+/g, ' ').trim().toLowerCase();
const erro = (msg, status = 400) => { const e = new Error(msg); e.status = status; return e; };

const prazoDe = (excluidoEm) => new Date(Date.parse(excluidoEm) + DIAS * 864e5).toISOString();

// vínculos que a tela de confirmação mostra antes de excluir
function vinculos(productId) {
  const n = (sql) => db.prepare(sql).get(productId).n;
  return {
    matriculados: n("SELECT COUNT(*) n FROM enrollments WHERE product_id = ? AND status = 'ativa'"),
    compras: n("SELECT COUNT(*) n FROM orders WHERE product_id = ? AND status = 'paga' AND valor_centavos > 0"),
  };
}

// o produtor dono OU o admin; para qualquer outro o produto "não existe" (anti-IDOR)
function doAtor(productId, { producerId, admin } = {}) {
  const p = ct.Produtos.obter(String(productId || ''));
  if (!p || (!admin && (!producerId || p.producer_id !== producerId))) throw erro('Produto não encontrado.', 404);
  return p;
}

function excluir(productId, { producerId, admin, confirmacao } = {}) {
  const p = doAtor(productId, { producerId, admin });
  if (p.status === 'excluido') throw erro('Este curso já está na quarentena.');
  if (norm(confirmacao) !== norm(p.titulo)) throw erro('Para excluir, digite o nome do curso exatamente como aparece.');
  // clube com assinatura viva seguiria cobrando mensalidade de um produto excluído
  const assinando = db.prepare(`SELECT COUNT(*) n FROM subscriptions WHERE product_id = ?
    AND (status IN ('ativa', 'pausada') OR (status = 'pendente' AND criado_em > ?))`)
    .get(p.id, new Date(Date.now() - 2 * 864e5).toISOString()).n;
  if (assinando) throw erro(`Há ${assinando} assinatura(s) em andamento neste clube. Cancele-as antes de excluir, para ninguém continuar sendo cobrado.`);
  const agora = nowISO();
  // `atualizado_em` e `motivo_status` ficam intactos: restaurar devolve o produto como estava
  db.prepare("UPDATE products SET status = 'excluido', excluido_status = ?, excluido_em = ?, excluido_por = ? WHERE id = ?")
    .run(p.status, agora, admin ? 'admin' : 'produtor', p.id);
  return { id: p.id, titulo: p.titulo, status_anterior: p.status, excluido_em: agora, restaurar_ate: prazoDe(agora), ...vinculos(p.id) };
}

function restaurar(productId, { producerId, admin } = {}) {
  const p = doAtor(productId, { producerId, admin });
  if (p.status !== 'excluido') throw erro('Este curso não está na quarentena.');
  if (!admin && p.excluido_por === 'admin') throw erro('Este curso foi excluído pela plataforma. Fale com o suporte para restaurá-lo.', 403);
  if (!admin && nowISO() > prazoDe(p.excluido_em)) throw erro(`O prazo de ${DIAS} dias para restaurar venceu. Fale com o suporte: o conteúdo continua guardado.`, 403);
  db.prepare("UPDATE products SET status = ?, excluido_status = '', excluido_em = '', excluido_por = '' WHERE id = ?")
    .run(p.excluido_status || 'rascunho', p.id);
  return ct.Produtos.obter(p.id);
}

// sem producerId = todos (admin). Os vencidos continuam listados: nada some em silêncio.
function listar({ producerId } = {}) {
  const sql = `SELECT p.id, p.titulo, p.tipo, p.slug, p.producer_id, p.excluido_em, p.excluido_status, p.excluido_por, u.nome AS produtor_nome
    FROM products p JOIN users u ON u.id = p.producer_id WHERE p.status = 'excluido'${producerId ? ' AND p.producer_id = ?' : ''}
    ORDER BY p.excluido_em DESC`;
  const agora = Date.now();
  return db.prepare(sql).all(...(producerId ? [producerId] : [])).map((p) => {
    const ate = prazoDe(p.excluido_em), resta = Date.parse(ate) - agora;
    const expirado = resta < 0;
    return { ...p, restaurar_ate: ate, expirado, dias_restantes: expirado ? 0 : Math.ceil(resta / 864e5),
      pode_restaurar: !producerId || (!expirado && p.excluido_por !== 'admin'), ...vinculos(p.id) };
  });
}

module.exports = { DIAS, excluir, restaurar, listar, vinculos, prazoDe };
