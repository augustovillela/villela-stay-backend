/** Problemas criados pelo estudante: autorização, filtro de dados pessoais, limites de uso e registro. */
import { randomUUID } from 'node:crypto';
import { transacao } from './db.js';
import { anotarRevogacaoIa } from './diario.js';
import { ErroPublico } from './erros.js';

export const VERSAO_TEXTO_IA = 'rascunho-ia-2026-12-08';
export const TEXTO_CONSENTIMENTO_IA =
  'Autorizo que os problemas de matemática escritos pelo estudante sejam enviados a uma inteligência artificial para serem comentados. ' +
  'Quem avalia é o Claude, da Anthropic, empresa dos Estados Unidos: são enviados a série, a habilidade estudada e o texto escrito, sem apelido nem usuário, e a Anthropic pode guardar o que recebe pelo prazo previsto nos termos dela. ' +
  'O comentário é feito por máquina, pode errar e não vale nota. O estudante não deve escrever nome, endereço, telefone nem escola. ' +
  'Os textos e comentários ficam aqui por até 90 dias, aparecem para mim e são apagados se eu retirar esta autorização; cópias de segurança já feitas podem guardá-los por até mais 30 dias.';
export const TAM_MAX_PROBLEMA = 600;
export const TAM_MAX_RESPOSTA = 80;
export const LIMITE_POR_ESTUDANTE_DIA = 5;
export const LIMITE_TOTAL_DIA = 100;
export const DIAS_DE_GUARDA = 90;

/** Só habilidades de Matemática cujo texto oficial pede para elaborar problemas. */
export const pedeElaborar = (h) => /elaborar/i.test(h.texto_oficial) && /^E[FM]\d{2}MA/.test(h.codigo_oficial);

export const autorizouIa = (db, estudanteId) =>
  !!db.prepare('SELECT 1 FROM consentimentos_ia WHERE estudante_id = ? AND versao_texto = ?').get(estudanteId, VERSAO_TEXTO_IA);

export function definirConsentimentoIa(db, { responsavelId, estudanteId, autoriza, agora }) {
  if (!autoriza) anotarRevogacaoIa(db, estudanteId, agora); // antes de apagar: sobrevive a um backup restaurado
  transacao(db, () => {
    db.prepare('DELETE FROM consentimentos_ia WHERE estudante_id = ?').run(estudanteId);
    if (autoriza) db.prepare('INSERT INTO consentimentos_ia (estudante_id, responsavel_id, versao_texto, aceito_em) VALUES (?,?,?,?)').run(estudanteId, responsavelId, VERSAO_TEXTO_IA, agora);
    else db.prepare('DELETE FROM problemas_criados WHERE estudante_id = ?').run(estudanteId);
  });
}

/**
 * Recusa o que parece dado pessoal antes de sair da plataforma. É um filtro simples: não reconhece nomes,
 * por isso o aviso na tela e a autorização do responsável continuam necessários.
 */
export function dadoPessoal(texto) {
  const t = String(texto);
  const achou = (...padroes) => padroes.some((p) => p.test(t));
  // Números soltos são matemática (anos, populações, "1939-1945"): só barra o que tem cara de contato ou documento.
  if (achou(/[\w.+-]+@[\w-]+\.\w+/, /[\w.+-]+\s?[([]\s?arroba\s?[)\]]\s?[\w-]+/i, /\barroba\s+(gmail|hotmail|outlook|yahoo)\b/i)) return 'um e-mail';
  if (achou(/(https?:\/\/|www\.)\S+/i, /(^|\s)@[A-Za-z_][\w.]{2,}/, /\bmeu\s+(insta(gram)?|tik ?tok|discord|snap(chat)?|nick)\s*(é|eh|:)/i)) return 'um endereço de internet ou perfil';
  if (achou(/\bminha senha\s*(é|eh|:)/i)) return 'uma senha';
  if (achou(
    /\d{3}\.\d{3}\.\d{3}-\d{2}/,
    /\d{10,}/,
    /\(\d{2}\)\s?9?\s?\d{4}[-\s]?\d{4}/,
    /\b\d{2}[\s-]9[\s-]?\d{4}[\s-]?\d{4}\b/,
    /\b\d{2}\s[2-5]\d{3}-\d{4}\b/,
    /\b9\d{4}-\d{4}\b/,
    /\b(zap(zap)?|whats(app)?|wpp|telefone|celular|fone)\b[^\n\d]{0,15}(\d[\s.()-]*){8,}/i,
    /\bcep\b\D{0,5}\d{5}-?\d{3}/i,
  )) return 'um número de telefone ou documento';
  if (achou(
    /\b(meu nome\s*(é|eh|:)|me chamo)/i,
    /\b[Ss]ou (o |a )?\p{Lu}\p{Ll}+ (d[aeo]s? )?\p{Lu}\p{Ll}+/u,
    /\bmor(o|amos)\s+(na|no|em)\s+(rua|quadra|qd|qi|qn|sqn|sqs|conjunto|lote|chácara|avenida|av\.|alameda|travessa|setor|bairro|condomínio)(?!\p{L})/iu,
    /\bmeu endereço\s*(é|eh|:)/i,
    /\b(QI|QL|QN|QS|QNM|SQN|SQS|SHIS|SHIN|SMDB)\s*\d+.{0,25}\b(conjunto|conj|casa|bloco|lote|apto|apartamento)\s*\w*\d/i,
    /\b([Ee]studo|[Ss]ou)\b[^.\n]{0,40}\b([Ee]scola|[Cc]ol[ée]gio) \p{Lu}/u,
    /\b([Ee]studo|[Ss]ou)\b[^.\n]{0,40}\b(CEF|CEM|CED)\s*\d/,
    /\b[Mm]inha escola (é|eh) (a |o )?(\p{Lu}|CEF|CEM|CED)/u,
  )) return 'uma informação sobre você';
  return null;
}

// O limite diário vira à meia-noite de Brasília (UTC−3), não à meia-noite de Londres.
const dia = (agora) => new Date(Date.parse(agora) - 3 * 3600_000).toISOString().slice(0, 10);
const usados = (db, d, quem) => db.prepare('SELECT total FROM ia_uso WHERE dia = ? AND estudante_id = ?').get(d, quem)?.total || 0;
export const restamHoje = (db, estudanteId, agora, limite = LIMITE_POR_ESTUDANTE_DIA) => Math.max(0, limite - usados(db, dia(agora), estudanteId));

/**
 * Envia um problema para avaliação. O uso é contado ANTES da chamada (pedidos simultâneos não furam o teto)
 * e o texto só é guardado se a autorização ainda valer quando a resposta chegar.
 */
export async function avaliarProblema(db, corretor, { estudanteId, habilidade, serie, problema, resposta, agora, limiteTotal = LIMITE_TOTAL_DIA }) {
  if (!corretor) throw new ErroPublico('a avaliação por inteligência artificial está desligada', 409);
  if (!autorizouIa(db, estudanteId)) throw new ErroPublico('peça ao responsável para autorizar a avaliação por inteligência artificial', 403);
  if (!pedeElaborar(habilidade)) throw new ErroPublico('esta habilidade não tem criação de problema', 404);
  const nome = db.prepare('SELECT nome_exibicao AS n FROM contas WHERE id = ?').get(estudanteId).n;
  // o apelido não precisa sair da plataforma; com menos de 3 letras ("a", "10") trocar estragaria o problema
  const semApelido = (s) => (nome.match(/\p{L}/gu)?.length || 0) < 3 ? s : s.replace(new RegExp(`(?<![\\p{L}\\p{N}])${nome.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'giu'), 'a criança');
  const p = String(problema ?? '').replace(/\r\n/g, '\n').trim();
  const r = String(resposta ?? '').trim();
  if (p.length < 20) throw new ErroPublico('escreva o problema completo, com a situação e a pergunta');
  if (p.length > TAM_MAX_PROBLEMA || r.length > TAM_MAX_RESPOSTA) throw new ErroPublico(`use até ${TAM_MAX_PROBLEMA} caracteres no problema e ${TAM_MAX_RESPOSTA} na resposta`);
  const pessoal = dadoPessoal(`${p}\n${r}`);
  if (pessoal) throw new ErroPublico(`seu texto parece ter ${pessoal}. Apague essa parte: nada foi enviado`);

  const d = dia(agora);
  transacao(db, () => {
    if (usados(db, d, estudanteId) >= LIMITE_POR_ESTUDANTE_DIA) throw new ErroPublico('você já usou as avaliações de hoje. Volte amanhã ou mostre o problema a um adulto', 429);
    if (usados(db, d, '') >= limiteTotal) throw new ErroPublico('as avaliações de hoje acabaram para todos. Mostre o problema a um adulto', 429);
    const soma = db.prepare('INSERT INTO ia_uso (dia, estudante_id, total) VALUES (?,?,1) ON CONFLICT (dia, estudante_id) DO UPDATE SET total = total + 1');
    soma.run(d, estudanteId);
    soma.run(d, '');
  });

  const saida = await corretor.avaliar({ serie, habilidade: habilidade.codigo_oficial, textoHabilidade: habilidade.texto_oficial, problema: semApelido(p), resposta: semApelido(r) });
  // Também sem comentário (falha ou recusa) o texto é guardado: o responsável precisa poder ler o que foi escrito.
  if (!autorizouIa(db, estudanteId)) return { ok: false, codigo: 'sem_autorizacao' };
  const alerta = saida.ok ? saida.avaliacao.precisa_de_adulto : saida.codigo === 'recusa';
  db.prepare('INSERT INTO problemas_criados (id, estudante_id, habilidade, problema, resposta, avaliacao_json, precisa_de_adulto, modelo, criado_em) VALUES (?,?,?,?,?,?,?,?,?)')
    .run(randomUUID(), estudanteId, habilidade.codigo_oficial, p, r, saida.ok ? JSON.stringify(saida.avaliacao) : null, alerta ? 1 : 0, saida.modelo || corretor.modelo, agora);
  return saida;
}

export const problemasDoEstudante = (db, estudanteId, limite = 200) =>
  db
    .prepare('SELECT habilidade, problema, resposta, avaliacao_json, precisa_de_adulto, modelo, criado_em FROM problemas_criados WHERE estudante_id = ? ORDER BY criado_em DESC LIMIT ?')
    .all(estudanteId, limite)
    .map(({ avaliacao_json, precisa_de_adulto, ...x }) => ({ ...x, precisa_de_adulto: precisa_de_adulto === 1, avaliacao: avaliacao_json ? JSON.parse(avaliacao_json) : null }));
