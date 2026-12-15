/**
 * "Você sabia?": um post-it com uma dica ainda não vista, para a criança e para o responsável.
 * Sem script: o post-it abre e fecha com <details>. A mesma dica fica por meia hora; depois vem outra.
 * A criança nunca lê aqui nada sobre ano anterior ou atraso.
 */
import { esc } from './html.js';

const MEIA_HORA = 30 * 60_000;
const d = (id, titulo, corpo, passos) => ({ id, titulo, corpo, passos });

export const DICAS = {
  estudante: [
    d('botao-verde', 'Você sabia que o botão verde já escolhe o próximo passo?', 'Você não precisa procurar o que estudar.', ['Abra "Minha trilha"', 'Aperte o botão verde']),
    d('dica-na-pergunta', 'Você sabia que dá para pedir uma dica?', 'Quando travar, a dica mostra por onde começar a pensar.', ['Leia a pergunta', 'Aperte "Travou? Peça uma dica"', 'Se precisar, peça outra']),
    d('leia-antes', 'Você sabia que a matéria fica em cima da pergunta?', 'É só ler antes de responder. A resposta fica mais fácil.', ['Leia "Primeiro, leia"', 'Toque no título para fechar ou abrir', 'Responda embaixo']),
    d('parar', 'Você sabia que pode parar no meio?', 'As respostas ficam guardadas.', ['Saia quando precisar', 'Na volta, aperte "Continuar estudando"']),
    d('errar', 'Você sabia que errar também ensina?', 'Depois de responder, aparece a explicação.', ['Responda com calma', 'Leia "Como pensar"', 'Aperte "Continuar"']),
    d('setenta', 'Você sabia que não precisa acertar tudo?', 'Com 70% ou mais o conteúdo é liberado.', ['Faça o teste da lição', 'Se faltar, reveja a matéria e tente de novo']),
    d('revisao', 'Você sabia que revisar ajuda a não esquecer?', 'Depois de alguns dias, o que você aprendeu volta num teste curto.', ['Tente lembrar primeiro', 'Se precisar, toque em "Quer relembrar?"']),
    d('materias', 'Você sabia que pode escolher a matéria?', 'O botão verde sugere uma, mas as outras também estão ali.', ['Desça até "Suas matérias"', 'Aperte "Continuar" na que quiser']),
    d('jornada', 'Você sabia que dá para ver o quanto já avançou?', 'Cada habilidade liberada fica contada.', ['Em "Minha trilha", desça até o fim', 'Aperte "Ver minha jornada"']),
    d('contar', 'Você sabia que explicar ajuda a aprender?', 'Quando você ensina alguém, a ideia fica mais firme.', ['Termine uma atividade', 'Conte a um adulto uma coisa que aprendeu']),
  ],
  responsavel: [
    d('situacao', 'Você sabia que há um quadro só para você?', '"Situação real" mostra onde o estudante está abaixo do ano escolar. Ele não vê esse quadro.', ['Toque no nome do estudante', 'Leia "Situação real"']),
    d('erradas', 'Você sabia que dá para ver as perguntas que ele errou?', 'Ajuda a conversar sobre o ponto certo, sem cobrança.', ['Abra o estudante', 'Vá em "Perguntas erradas"']),
    d('usuario', 'Você sabia onde está o usuário de cada estudante?', 'Ele aparece no cartão, logo abaixo do nome. A senha não é exibida.', ['Abra esta página inicial', 'Leia "Usuário para entrar"']),
    d('professor', 'Você sabia que pode dar acesso a um professor?', 'O professor vê o progresso, sem alterar nada.', ['Abra o estudante', 'Vá em "Professores"', 'Autorize e toque em "Dar acesso"']),
    d('senha', 'Você sabia que pode trocar a sua senha?', 'Faça isso se recebeu uma senha automática.', ['Abra o endereço /conta/senha', 'Digite a atual e a nova']),
    d('sem-pressa', 'Você sabia que poucos minutos por dia já ajudam?', 'Constância pesa mais que uma sessão longa.', ['Combinem um horário curto', 'Elogiem o esforço, não a nota']),
  ],
};

export const desligadas = (db, contaId) => !!db.prepare('SELECT 1 FROM dicas_desligadas WHERE conta_id = ?').get(contaId);
export function ligarDicas(db, contaId, ligar) {
  if (ligar) db.prepare('DELETE FROM dicas_desligadas WHERE conta_id = ?').run(contaId);
  else db.prepare('INSERT OR IGNORE INTO dicas_desligadas (conta_id) VALUES (?)').run(contaId);
}

/** A dica da vez: a mostrada há menos de meia hora ou uma nova. Mostrada conta como vista. */
export function proximaDica(db, contaId, publico, agora, sorte = Math.random) {
  const lista = DICAS[publico] || [];
  if (desligadas(db, contaId)) return null;
  const vistas = new Map(db.prepare('SELECT dica, vista_em FROM dicas_vistas WHERE conta_id = ?').all(contaId).map((v) => [v.dica, v.vista_em]));
  const recente = lista.find((x) => vistas.has(x.id) && Date.parse(agora) - Date.parse(vistas.get(x.id)) < MEIA_HORA);
  if (recente) return recente;
  const novas = lista.filter((x) => !vistas.has(x.id));
  if (!novas.length) return null;
  // a primeira da lista é a de boas-vindas; o resto é sorteado
  const nova = vistas.size ? novas[Math.floor(sorte() * novas.length)] : novas[0];
  db.prepare('INSERT OR REPLACE INTO dicas_vistas (conta_id, dica, vista_em) VALUES (?,?,?)').run(contaId, nova.id, agora);
  return nova;
}

const passos = (x) => `<p>${esc(x.corpo)}</p><ol>${x.passos.map((p) => `<li>${esc(p)}</li>`).join('')}</ol>`;
const oculto = (s) => `<input type="hidden" name="csrf" value="${esc(s.csrf)}">`;

export function postIt(db, sessao, publico, agora) {
  const x = proximaDica(db, sessao.conta.id, publico, agora);
  if (!x) return '';
  return `<aside class="postit"><details open><summary>💡 ${esc(x.titulo)}</summary>${passos(x)}
<p><a href="/dicas">Ver todas as dicas</a></p><form method="post" action="/dicas/desligar">${oculto(sessao)}<button class="claro">Não mostrar mais</button></form></details></aside>`;
}

export function todasHtml(db, sessao, publico) {
  const off = desligadas(db, sessao.conta.id);
  return `${(DICAS[publico] || []).map((x) => `<section class="revisar"><h2>${esc(x.titulo)}</h2>${passos(x)}</section>`).join('')}
<form method="post" action="/dicas/${off ? 'ligar' : 'desligar'}">${oculto(sessao)}<button>${off ? 'Voltar a mostrar o post-it' : 'Não mostrar o post-it'}</button></form>`;
}
