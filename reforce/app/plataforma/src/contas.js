import { randomUUID, randomBytes, createHash } from 'node:crypto';
import { hashSenha, verificarSenha } from './seguranca.js';
import { transacao } from './db.js';
import { slug } from './carga.js';
import { ErroPublico } from './erros.js';
import { anotarExclusao } from './diario.js';
import { apagarProfessoresSemAluno } from './rotas-trilha.js';
import { DIAS_DE_GUARDA } from './problemas.js';

/**
 * Texto de consentimento mostrado ao responsável. RASCUNHO: precisa de revisão por advogado antes de uso real
 * (LGPD art. 14: tratamento de dados de criança e adolescente no melhor interesse, com consentimento do responsável).
 */
export const VERSAO_TEXTO_CONSENTIMENTO = 'rascunho-2026-12-03';
export const TEXTO_CONSENTIMENTO =
  'Como responsável, autorizo o tratamento dos dados do estudante apenas para o funcionamento deste curso: apelido, série em que está matriculado e as respostas dadas nas atividades. ' +
  'Não são coletados nome civil, endereço, telefone, foto nem localização. Posso exportar ou excluir esses dados a qualquer momento. ' +
  'Contas sem uso por 365 dias são excluídas automaticamente pela rotina de retenção da plataforma.';
export const DIAS_INATIVIDADE_PADRAO = 365;
export const MAX_ESTUDANTES_POR_RESPONSAVEL = 10;

const agoraPadrao = () => new Date().toISOString();

/** Apelido: curto, sem e-mail e sem sequência de dígitos que lembre telefone ou documento. */
export function validarApelido(apelido) {
  const a = String(apelido ?? '').trim();
  if (!/^[\p{L}\p{N} ._-]{1,30}$/u.test(a)) return { ok: false, motivo: 'use de 1 a 30 letras, números, espaço, ponto, hífen ou sublinhado' };
  if ((a.match(/\d/g) || []).length > 4) return { ok: false, motivo: 'não use números longos (parecem telefone ou documento)' };
  return { ok: true, valor: a };
}

export function validarSenha(senha) {
  const s = String(senha ?? '');
  if (s.length < 8 || s.length > 72) return { ok: false, motivo: 'a senha deve ter de 8 a 72 caracteres' };
  return { ok: true };
}

/**
 * Conta do responsável, criada pela operação (não há autocadastro). A senha é gerada e mostrada uma única vez.
 * O login não aceita e-mail: a plataforma não guarda contato de ninguém.
 */
export function criarResponsavel(db, login, { agora = agoraPadrao() } = {}) {
  if (!/^[a-z0-9._-]{3,30}$/.test(login ?? '')) throw new Error('login do responsável: 3 a 30 caracteres entre a-z, 0-9, ponto, hífen e sublinhado');
  if (db.prepare('SELECT 1 FROM contas WHERE login = ?').get(login)) throw new Error('já existe uma conta com esse login');
  const id = randomUUID();
  const senha = randomBytes(12).toString('base64url');
  db.prepare("INSERT INTO contas (id, papel, nome_exibicao, criada_em, login, segredo_hash) VALUES (?,'responsavel',?,?,?,?)").run(id, login, agora, login, hashSenha(senha));
  return { id, login, senha };
}

/**
 * Senha esquecida de responsável ou revisor: a operação gera outra e encerra as sessões. Não há
 * autoatendimento porque a plataforma não guarda e-mail nem telefone. A do estudante quem troca é o responsável.
 */
export function redefinirSenha(db, login) {
  const c = db.prepare('SELECT id, papel FROM contas WHERE login = ?').get(String(login ?? ''));
  if (!c) throw new Error('não há conta com esse login');
  if (c.papel === 'estudante') throw new Error('senha de estudante é trocada pelo responsável, na tela dele');
  const senha = randomBytes(12).toString('base64url');
  transacao(db, () => {
    db.prepare('UPDATE contas SET segredo_hash = ? WHERE id = ?').run(hashSenha(senha), c.id);
    db.prepare('DELETE FROM sessoes WHERE conta_id = ?').run(c.id);
  });
  return { login, papel: c.papel, senha };
}

/** O adulto troca a própria senha, provando a atual. As outras sessões dele caem; a que está em uso fica. */
export async function trocarSenhaPropria(db, contaId, { atual, nova, sessaoAtual }) {
  const c = db.prepare("SELECT segredo_hash FROM contas WHERE id = ? AND papel <> 'estudante'").get(contaId);
  if (!c || !(await verificarSenha(String(atual ?? '').slice(0, 72), c.segredo_hash))) throw new ErroPublico('a senha atual não confere', 401);
  const v = validarSenha(nova);
  if (!v.ok) throw new ErroPublico(v.motivo);
  if (nova === atual) throw new ErroPublico('a senha nova precisa ser diferente da atual');
  transacao(db, () => {
    // se a operação redefiniu a senha (ou a sessão caiu) no meio do caminho, a troca não vale
    const r = db
      .prepare('UPDATE contas SET segredo_hash = ? WHERE id = ? AND segredo_hash = ? AND EXISTS (SELECT 1 FROM sessoes WHERE token_hash = ? AND conta_id = contas.id)')
      .run(hashSenha(String(nova)), contaId, c.segredo_hash, sessaoAtual);
    if (!r.changes) throw new ErroPublico('a senha desta conta mudou enquanto você trocava; entre de novo', 409);
    db.prepare('DELETE FROM sessoes WHERE conta_id = ? AND token_hash <> ?').run(contaId, sessaoAtual);
  });
}

/** Cria a conta do estudante a partir do responsável, com consentimento e vínculo. O login é gerado (não é o nome). */
export const hashEmail = (email) => createHash('sha256').update(String(email).trim().toLowerCase()).digest('hex');

export function criarEstudante(db, { responsavelId, apelido, serieId, senha, email, consentimento, anoLetivo, agora = agoraPadrao() }) {
  if (consentimento !== true && consentimento !== 'true' && consentimento !== 'on') throw new ErroPublico('é preciso aceitar o termo de consentimento');
  const ap = validarApelido(apelido);
  if (!ap.ok) throw new ErroPublico(`apelido inválido: ${ap.motivo}`);
  const mail = String(email ?? '').trim().toLowerCase();
  if (mail && !/^[^@\s]{1,64}@[^@\s]{1,200}\.[^@\s]{2,}$/.test(mail)) throw new ErroPublico('e-mail inválido');
  const convite = mail ? hashEmail(mail) : null;
  if (convite && db.prepare('SELECT 1 FROM contas WHERE convite_hash = ?').get(convite)) throw new ErroPublico('já existe um convite para esse e-mail', 409);
  if (mail && !senha) senha = randomBytes(18).toString('base64url'); // entra pela Academia; esta senha ninguém conhece
  const se = validarSenha(senha);
  if (!se.ok) throw new ErroPublico(se.motivo);
  if (!db.prepare('SELECT 1 FROM series WHERE id = ?').get(serieId)) throw new ErroPublico('série inexistente');
  const resp = db.prepare("SELECT 1 FROM contas WHERE id = ? AND papel = 'responsavel'").get(responsavelId);
  if (!resp) throw new ErroPublico('somente responsáveis criam contas de estudante', 403);

  if (db.prepare('SELECT COUNT(*) c FROM vinculos WHERE responsavel_id = ?').get(responsavelId).c >= MAX_ESTUDANTES_POR_RESPONSAVEL) throw new ErroPublico('limite de estudantes por responsável atingido', 409);
  let login;
  do { login = `${slug(ap.valor) || 'aluno'}-${randomBytes(2).toString('hex')}`; } while (db.prepare('SELECT 1 FROM contas WHERE login = ?').get(login));
  const id = randomUUID();
  transacao(db, () => {
    db.prepare("INSERT INTO contas (id, papel, nome_exibicao, criada_em, login, segredo_hash, convite_hash) VALUES (?,'estudante',?,?,?,?,?)").run(id, ap.valor, agora, login, hashSenha(senha), convite);
    db.prepare('INSERT INTO matriculas (estudante_id, serie_id, ano_letivo) VALUES (?,?,?)').run(id, serieId, anoLetivo || new Date(agora).getUTCFullYear());
    db.prepare('INSERT INTO vinculos (responsavel_id, estudante_id, criado_em) VALUES (?,?,?)').run(responsavelId, id, agora);
    db.prepare('INSERT INTO consentimentos (id, responsavel_id, estudante_id, versao_texto, aceito_em) VALUES (?,?,?,?,?)').run(randomUUID(), responsavelId, id, VERSAO_TEXTO_CONSENTIMENTO, agora);
  });
  return { id, login, apelido: ap.valor, serie_id: serieId, convidado: !!convite };
}

/** Liga ou desliga a descrição completa das figuras para o estudante (acessibilidade). */
export function definirDescricaoCompleta(db, estudanteId, ligado) {
  db.prepare("UPDATE contas SET descricao_completa = ? WHERE id = ? AND papel = 'estudante'").run(ligado ? 1 : 0, estudanteId);
}

export function trocarSenha(db, estudanteId, novaSenha) {
  const v = validarSenha(novaSenha);
  if (!v.ok) throw new ErroPublico(v.motivo);
  db.prepare("UPDATE contas SET segredo_hash = ? WHERE id = ? AND papel = 'estudante'").run(hashSenha(novaSenha), estudanteId);
  db.prepare('DELETE FROM sessoes WHERE conta_id = ?').run(estudanteId); // encerra sessões abertas
}

/** Apaga TODOS os dados do estudante. Grava só um contador anônimo em exclusoes_log. */
export function apagarEstudante(db, estudanteId, { motivo, agora = agoraPadrao() }) {
  if (db.prepare("SELECT 1 FROM contas WHERE id = ? AND papel = 'estudante'").get(estudanteId)) anotarExclusao(db, estudanteId, agora);
  return transacao(db, () => {
    const n = db.prepare('SELECT COUNT(*) c FROM eventos WHERE estudante_id = ?').get(estudanteId).c;
    for (const sql of [
      'DELETE FROM eventos WHERE estudante_id = ?',
      'DELETE FROM revisoes_agendadas WHERE estudante_id = ?',
      'DELETE FROM tentativas WHERE estudante_id = ?',
      'DELETE FROM percursos WHERE estudante_id = ?',
      'DELETE FROM matriculas WHERE estudante_id = ?',
      'DELETE FROM consentimentos WHERE estudante_id = ?',
      'DELETE FROM consentimentos_ia WHERE estudante_id = ?',
      'DELETE FROM problemas_criados WHERE estudante_id = ?',
      'DELETE FROM ia_uso WHERE estudante_id = ?',
      'DELETE FROM vinculos WHERE estudante_id = ?',
      'DELETE FROM vinculos_professor WHERE estudante_id = ?',
      'DELETE FROM provas WHERE estudante_id = ?',
      'DELETE FROM liberacoes_hab WHERE estudante_id = ?',
      'DELETE FROM reforcos WHERE estudante_id = ?',
      'DELETE FROM entradas WHERE estudante_id = ?',
      'DELETE FROM sessoes WHERE conta_id = ?',
      "DELETE FROM contas WHERE id = ? AND papel = 'estudante'",
    ]) db.prepare(sql).run(estudanteId);
    apagarProfessoresSemAluno(db);
    db.prepare('INSERT INTO exclusoes_log (id, executada_em, motivo, eventos_apagados) VALUES (?,?,?,?)').run(randomUUID(), agora, motivo, n);
    return { eventos_apagados: n };
  });
}

/** Retenção: exclui estudantes sem nenhuma atividade (evento, criação ou sessão) há `dias` dias. */
export function aplicarRetencao(db, { agora = agoraPadrao(), dias = DIAS_INATIVIDADE_PADRAO } = {}) {
  const limite = new Date(new Date(agora).getTime() - dias * 86400000).toISOString();
  const inativos = db
    .prepare(
      `SELECT c.id FROM contas c
        WHERE c.papel = 'estudante' AND c.criada_em < ?
          AND COALESCE((SELECT MAX(e.ocorrido_em) FROM eventos e WHERE e.estudante_id = c.id), '') < ?
          AND COALESCE((SELECT MAX(s.criada_em) FROM sessoes s WHERE s.conta_id = c.id), '') < ?`
    )
    .all(limite, limite, limite);
  for (const { id } of inativos) apagarEstudante(db, id, { motivo: 'retencao_inatividade', agora });
  // tentativas emitidas e nunca respondidas há mais de 2 dias não servem para nada
  db.prepare('DELETE FROM tentativas WHERE respondida_em IS NULL AND emitida_em < ?').run(new Date(new Date(agora).getTime() - 2 * 86400000).toISOString());
  // textos enviados à IA têm prazo próprio, mais curto; os contadores de uso só servem no dia
  db.prepare('DELETE FROM problemas_criados WHERE criado_em < ?').run(new Date(new Date(agora).getTime() - DIAS_DE_GUARDA * 86400000).toISOString());
  db.prepare('DELETE FROM ia_uso WHERE dia < ?').run(new Date(new Date(agora).getTime() - 7 * 86400000).toISOString().slice(0, 10));
  return { excluidos: inativos.length };
}
