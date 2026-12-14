/**
 * Telas da trilha guiada (estudante), da jornada (pais e professores), do professor e dos vídeos.
 * Sessão, origem e CSRF já foram conferidos em rotas.js.
 */
import { createReadStream, statSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { randomBytes, randomUUID } from 'node:crypto';
import { esc, pagina } from './html.js';
import { RAIZ_PROJETO, transacao } from './db.js';
import { ErroPublico } from './erros.js';
import { hashSenha } from './seguranca.js';
import { slug } from './carga.js';
import { aulaDaHabilidade } from './conteudo.js';
import { habilidadePorCodigo, serieDaHabilidade } from './aprendizagem.js';
import { itemParaEstudante } from './avaliacao.js';
import { renderFigura } from './figuras.js';
import * as t from './trilha.js';
import { configR2, enderecoDoVideo } from './r2.js';

const pc = (n) => `${Math.round(n * 100)}%`;
const oculto = (s) => `<input type="hidden" name="csrf" value="${esc(s.csrf)}">`;
const sair = (s) => `<form method="post" action="/sair">${oculto(s)}<button>Sair</button></form>`;
const botao = (s, acao, texto, campos = {}) =>
  `<form method="post" action="${esc(acao)}">${oculto(s)}${Object.entries(campos).map(([k, v]) => `<input type="hidden" name="${k}" value="${esc(v)}">`).join('')}<button>${esc(texto)}</button></form>`;
const tela = (titulo, corpo, extra = []) =>
  pagina({ titulo, trilha: [{ nome: 'Início', href: '/' }, { nome: 'Minha trilha', href: '/trilha' }, ...extra, { nome: titulo }], corpo });

export const pastaVideos = () => process.env.PASTA_VIDEOS || join(RAIZ_PROJETO, 'videos', 'motor');
/** Lista dos vídeos já enviados ao R2, gravada pelo scripts/enviar_videos_r2.mjs. */
let noR2;
function codigosNoR2() {
  if (!noR2) {
    try { noR2 = new Set(readFileSync(process.env.VIDEOS_R2_LISTA || join(RAIZ_PROJETO, 'plataforma', 'videos_no_r2.txt'), 'utf8').split(/\s+/).filter(Boolean)); } catch { noR2 = new Set(); }
  }
  return noR2;
}
export const temVideo = (codigo) => (configR2() ? codigosNoR2().has(codigo) : !!arquivoDoVideo(codigo));
export function arquivoDoVideo(codigo, pasta = pastaVideos()) {
  if (!/^[A-Z0-9]{6,14}$/.test(codigo)) return null;
  const arq = join(pasta, `aula-${codigo}`, `aula-${codigo}.mp4`);
  try { return statSync(arq).isFile() ? arq : null; } catch { return null; }
}

/** Entrega o MP4 com suporte a trechos (o navegador precisa disso para avançar o vídeo). */
export function servirVideo(req, res, codigo) {
  const r2 = configR2();
  if (r2) {
    if (!codigosNoR2().has(codigo)) return false;
    res.writeHead(302, { location: enderecoDoVideo(r2, codigo), 'cache-control': 'private, no-store', 'referrer-policy': 'no-referrer' });
    res.end();
    return true;
  }
  const arq = arquivoDoVideo(codigo);
  if (!arq) return false;
  const tam = statSync(arq).size;
  const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
  const base = { 'content-type': 'video/mp4', 'accept-ranges': 'bytes', 'x-content-type-options': 'nosniff', 'cache-control': 'private, max-age=3600' };
  let ini = 0, fim = tam - 1, status = 200;
  if (m && (m[1] || m[2])) {
    ini = m[1] ? Number(m[1]) : Math.max(0, tam - Number(m[2]));
    fim = m[1] && m[2] ? Math.min(Number(m[2]), tam - 1) : tam - 1;
    if (ini > fim || ini >= tam) { res.writeHead(416, { 'content-range': `bytes */${tam}` }); res.end(); return true; }
    status = 206; base['content-range'] = `bytes ${ini}-${fim}/${tam}`;
  }
  res.writeHead(status, { ...base, 'content-length': fim - ini + 1 });
  if (req.method === 'HEAD') res.end(); else createReadStream(arq, { start: ini, end: fim }).on('error', () => res.destroy()).pipe(res);
  return true;
}

// ---------------- estudante ----------------
function inicioHtml(db, eid, s, agora) {
  const m = t.matriculaDe(db, eid);
  const comps = m ? t.componentesDisponiveis(db, m.ordem) : [];
  const cards = comps.map((c) => {
    const p = t.proximoPasso(db, eid, c.id, { agora });
    return `<li class="hab"><a href="/trilha/${esc(c.id)}"><strong>${esc(c.nome)}</strong></a><br>${esc(p.texto)}${p.tipo === 'em_dia' ? '' : botao(s, `/trilha/${c.id}/continuar`, 'Continuar')}</li>`;
  }).join('');
  const anos = t.seriesTodas(db).map((x) => `<option value="${esc(x.id)}"${x.id === m?.id ? ' selected' : ''}>${esc(x.rotulo)}${x.etapa === 'Ensino Médio' ? ' do Médio' : ''}</option>`).join('');
  return pagina({
    titulo: `Olá, ${s.conta.nome}`, trilha: [{ nome: 'Início', href: '/' }, { nome: 'Minha trilha' }],
    corpo: `<form method="post" action="/trilha/ano">${oculto(s)}<p><label>Em que ano você está? <select name="serie_id">${anos}</select></label> <button>Salvar</button></p></form>
<h2>Suas matérias</h2><p>Aperte <strong>Continuar</strong>: o curso escolhe o próximo passo. Com ${pc(t.NOTA_MINIMA)} ou mais, o conteúdo é liberado.</p>
<ul>${cards || '<li>Ainda não há conteúdo disponível para o seu ano.</li>'}</ul>
<p><a href="/trilha/minha-jornada">Ver minha jornada</a> · <a href="/aluno">Ver o detalhe por habilidade</a></p>${sair(s)}`,
  });
}

function materiaHtml(db, eid, comp, sid, s, agora) {
  const p = t.proximoPasso(db, eid, comp, { agora });
  const libs = t.liberacoesDe(db, eid);
  const m = t.matriculaDe(db, eid);
  const mapa = t.mapaDoComponente(db, comp);
  const existentes = new Set(mapa.map((h) => h.serie_id));
  const series = t.seriesTodas(db).filter((x) => existentes.has(x.id));
  const escolhida = series.find((x) => x.id === sid) || series.find((x) => x.id === m?.id) || series.at(-1);
  const links = series.map((x) => (x.id === escolhida.id ? `<strong>${esc(x.rotulo)}</strong>` : `<a href="/trilha/${esc(comp)}?serie=${esc(x.id)}">${esc(x.rotulo)}</a>`)).join(' · ');
  const blocos = t.blocosDe(db, comp, escolhida.id).map((b) => {
    const n = b.habs.filter((h) => libs.has(h.id)).length;
    const habs = b.habs.map((h) => `<li>${libs.has(h.id) ? '✅' : '⬜'} <a href="/trilha/licao/${esc(h.codigo_oficial)}">${esc(h.codigo_oficial)}</a> ${esc(h.texto_oficial.slice(0, 90))}</li>`).join('');
    return `<section class="revisar"><h3>${esc(b.titulo)}</h3><p>${n === b.habs.length ? '<strong>Unidade liberada.</strong>' : `${n} de ${b.habs.length} liberadas.`}</p><ul>${habs}</ul>${botao(s, `/trilha/${comp}/bloco`, n === b.habs.length ? 'Refazer a prova' : 'Fazer a prova da unidade', { serie_id: escolhida.id, bloco: b.id })}</section>`;
  }).join('');
  return tela(t.nomeComponente(db, comp), `<p><strong>Próximo passo:</strong> ${esc(p.texto)}${p.motivo ? ` (${esc(p.motivo)})` : ''}</p>${p.tipo === 'em_dia' ? '' : botao(s, `/trilha/${comp}/continuar`, 'Continuar')}
<h2>Escolher o ano</h2><p>Você pode estudar qualquer ano: ${links}</p>${blocos}`);
}

function licaoHtml(db, h, s, apresentacao, completa) {
  const aula = aulaDaHabilidade(db, h.codigo_oficial);
  const ap = aula?.apresentacoes[apresentacao] || aula?.apresentacoes.padrao;
  const video = temVideo(h.codigo_oficial)
    ? `<video controls preload="metadata" style="max-width:100%" src="/video/${esc(h.codigo_oficial)}">Seu navegador não toca este vídeo.</video>`
    : '<p class="aviso">Esta lição ainda não tem vídeo.</p>';
  const blocos = ap ? ap.blocos.map((b) => `<section><h3>${esc(b.titulo)}</h3><p>${esc(b.texto)}</p>${b.figura ? renderFigura(b.figura, { descricaoCompleta: completa }) : ''}</section>`).join('') : '';
  return tela(`${h.codigo_oficial} · ${aula?.titulo || 'Lição'}`, `<p><em>${esc(h.texto_oficial)}</em></p>${video}${ap?.intro ? `<p>${esc(ap.intro)}</p>` : ''}${ap?.mediacao ? `<p class="aviso">${esc(ap.mediacao)}</p>` : ''}${blocos}
<h2>Agora é sua vez</h2><p>São até 5 questões. Com ${pc(t.NOTA_MINIMA)} ou mais, esta habilidade é liberada.</p>${botao(s, `/trilha/licao/${h.codigo_oficial}`, 'Fazer o teste da lição')}`,
  [{ nome: t.nomeComponente(db, h.componente_id), href: `/trilha/${h.componente_id}?serie=${serieDaHabilidade(db, h.id)}` }]);
}

function questaoHtml(prova, q, s, apresentacao, completa) {
  const it = itemParaEstudante(q.item, { apresentacao, descricaoCompleta: completa });
  const resposta = it.tipo === 'escolha'
    ? `<fieldset><legend>Escolha uma resposta</legend>${it.opcoes.map((o) => `<p><label><input type="radio" name="opcao" value="${esc(o.id)}" required> ${esc(o.texto)}</label></p>`).join('')}</fieldset>`
    : '<p><label>Sua resposta (um número) <input name="valor" inputmode="decimal" autocomplete="off" required size="8"></label></p>';
  return tela(`${t.ROTULO_PROVA[prova.tipo]}: questão ${q.numero} de ${q.total}`, `<progress max="${q.total}" value="${q.numero - 1}" style="width:100%"></progress>
<p><strong>${esc(it.enunciado)}</strong></p>${it.figura_html || ''}<form method="post" action="/prova/${esc(prova.id)}">${oculto(s)}<input type="hidden" name="tentativa_id" value="${esc(q.tentativa.id)}">${resposta}<button>Responder</button></form>`);
}

function comentarioHtml(prova, out) {
  return tela(out.correta ? 'Resposta certa' : 'Ainda não foi desta vez', `<p role="status"><strong>${out.correta ? 'Você acertou.' : 'Resposta incorreta.'}</strong></p>${out.explicacao ? `<h2>Como pensar</h2><p>${esc(out.explicacao)}</p>` : ''}
<p><a class="cartao" href="/prova/${esc(prova.id)}"><strong>${out.concluida ? 'Ver o resultado' : 'Continuar'}</strong></a></p>`);
}

function resultadoHtml(db, prova, s) {
  const qs = t.questoesDe(db, prova.id);
  const certas = qs.filter((q) => q.correta === 1).length;
  const passou = prova.nota >= t.NOTA_MINIMA;
  const erradas = [...new Set(qs.filter((q) => q.correta !== 1).map((q) => q.habilidade_id))]
    .map((id) => db.prepare('SELECT codigo_oficial, texto_oficial FROM habilidades WHERE id = ?').get(id));
  const frase = prova.tipo === 'entrada'
    ? (passou ? 'Você está firme neste ano. A trilha começa daqui para a frente.' : 'Vamos reforçar a base antes de avançar.')
    : passou ? 'Conteúdo liberado. Muito bem!' : 'Ainda falta um pouco. O curso vai voltar ao que você errou.';
  return tela(`${t.ROTULO_PROVA[prova.tipo]}: resultado`, `<p role="status"><strong>${certas} de ${qs.length} (${pc(prova.nota)}).</strong> ${frase}</p>
${erradas.length ? `<h2>Para reforçar</h2><ul>${erradas.map((h) => `<li><a href="/trilha/licao/${esc(h.codigo_oficial)}">${esc(h.codigo_oficial)}</a> ${esc(h.texto_oficial.slice(0, 100))}</li>`).join('')}</ul>` : ''}
${botao(s, `/trilha/${prova.componente_id}/continuar`, 'Continuar')}<p><a href="/trilha">Voltar às matérias</a></p>`);
}

/** Bloco da jornada, igual para estudante, responsável e professor. */
export function jornadaHtml(j) {
  const materias = j.materias.map((m) => `<h3>${esc(m.componente)}</h3><p>${m.comeca_em ? `Pelo teste de entrada, a trilha começa no <strong>${esc(m.comeca_em)}</strong>.` : 'Teste de entrada ainda não concluído.'}</p>${m.series.length ? `<table><thead><tr><th>Ano</th><th>Habilidades liberadas</th></tr></thead><tbody>${m.series.map((x) => `<tr><td>${esc(x.serie)}</td><td>${x.liberadas} de ${x.total}</td></tr>`).join('')}</tbody></table>` : ''}`).join('');
  const testes = j.testes.map((p) => `<tr><td>${esc(p.concluida_em.slice(0, 10))}</td><td>${esc(p.teste)}</td><td>${esc(p.componente)}</td><td>${esc(p.serie)}</td><td>${pc(p.nota)} ${p.aprovado ? '✅' : '❌'}</td></tr>`).join('');
  return `<h2>Jornada</h2>${materias || '<p>Ainda não há testes feitos.</p>'}
<h2>O que está fraco</h2>${j.fracos.length ? `<ul>${j.fracos.map((f) => `<li><strong>${esc(f.habilidade)}</strong> (${esc(f.componente)}): ${esc(f.texto.slice(0, 90))} <em>${esc(f.motivo)}</em></li>`).join('')}</ul>` : '<p>Nada na fila de reforço.</p>'}
<h2>Notas dos testes</h2>${testes ? `<table><thead><tr><th>Data</th><th>Teste</th><th>Matéria</th><th>Ano</th><th>Nota</th></tr></thead><tbody>${testes}</tbody></table>` : '<p>Nenhum teste concluído.</p>'}`;
}

export function tratarEstudante({ db, req, res, r, corpo, url, sessao, agora, apresentacao, completa, html, redireciona }) {
  const eid = sessao.conta.id;
  const ehPost = req.method === 'POST';
  if (r[0] === 'video') return r[1] && !ehPost && servirVideo(req, res, r[1]) ? true : (html(res, 404, tela('Vídeo não encontrado', '')), true);
  if (r[0] === 'prova') {
    const prova = t.provaDoEstudante(db, eid, r[1]);
    if (!prova) { html(res, 404, tela('Teste não encontrado', '<p><a href="/trilha">Voltar às matérias</a></p>')); return true; }
    if (ehPost) {
      const resposta = corpo.opcao !== undefined ? { opcao: corpo.opcao } : { valor: corpo.valor };
      const out = t.responderProva(db, eid, prova.id, { tentativaId: corpo.tentativa_id, resposta, agora: agora() });
      // lição e prova comentam cada questão; entrada e revisão só mostram o resultado no fim
      if (['licao', 'bloco'].includes(prova.tipo) && out.correta !== undefined) html(res, 200, comentarioHtml(prova, out));
      else redireciona(res, `/prova/${prova.id}`);
      return true;
    }
    if (prova.concluida_em) { html(res, 200, resultadoHtml(db, prova, sessao)); return true; }
    const q = t.questaoAtual(db, eid, prova);
    if (q) { html(res, 200, questaoHtml(prova, q, sessao, apresentacao, completa)); return true; }
    db.prepare('DELETE FROM provas WHERE id = ?').run(prova.id); // todas as questões saíram do ar
    redireciona(res, `/trilha/${prova.componente_id}`);
    return true;
  }

  // ---- /trilha ----
  if (!r[1]) { html(res, 200, inicioHtml(db, eid, sessao, agora())); return true; }
  if (r[1] === 'ano' && ehPost) {
    if (!t.seriesTodas(db).some((s) => s.id === corpo.serie_id)) throw new ErroPublico('ano inexistente');
    const atual = t.matriculaDe(db, eid);
    if (atual?.id !== corpo.serie_id) {
      transacao(db, () => {
        db.prepare('UPDATE matriculas SET serie_id = ? WHERE estudante_id = ?').run(corpo.serie_id, eid);
        // ano novo pede teste de entrada novo; o histórico e o que já foi liberado continuam
        db.prepare('DELETE FROM entradas WHERE estudante_id = ?').run(eid);
        db.prepare("DELETE FROM provas WHERE estudante_id = ? AND (tipo = 'entrada' OR concluida_em IS NULL)").run(eid);
      });
    }
    redireciona(res, '/trilha');
    return true;
  }
  if (r[1] === 'minha-jornada') { html(res, 200, tela('Minha jornada', jornadaHtml(t.jornada(db, eid)))); return true; }
  if (r[1] === 'licao' && r[2]) {
    const h = habilidadePorCodigo(db, r[2]);
    if (!h || !aulaDaHabilidade(db, h.codigo_oficial)) { html(res, 404, tela('Lição não disponível', '<p><a href="/trilha">Voltar às matérias</a></p>')); return true; }
    if (ehPost) redireciona(res, `/prova/${t.iniciarLicao(db, eid, h.codigo_oficial, { agora: agora() })}`);
    else html(res, 200, licaoHtml(db, h, sessao, apresentacao, completa));
    return true;
  }
  const comp = r[1];
  if (!t.nomeComponente(db, comp) || !t.mapaDoComponente(db, comp).length) { html(res, 404, tela('Matéria não encontrada', '<p><a href="/trilha">Voltar às matérias</a></p>')); return true; }
  if (!r[2] && !ehPost) { html(res, 200, materiaHtml(db, eid, comp, url.searchParams.get('serie'), sessao, agora())); return true; }
  if (r[2] === 'continuar' && ehPost) {
    const p = t.proximoPasso(db, eid, comp, { agora: agora() });
    if (p.tipo === 'prova_aberta') redireciona(res, `/prova/${p.prova_id}`);
    else if (p.tipo === 'entrada') redireciona(res, `/prova/${t.iniciarEntrada(db, eid, comp, { agora: agora() })}`);
    else if (p.tipo === 'revisao') redireciona(res, `/prova/${t.iniciarRevisao(db, eid, comp, { agora: agora() })}`);
    else if (p.tipo === 'licao') redireciona(res, `/trilha/licao/${p.codigo}`);
    else redireciona(res, `/trilha/${comp}`);
    return true;
  }
  if (r[2] === 'bloco' && ehPost) { redireciona(res, `/prova/${t.iniciarBloco(db, eid, comp, corpo.serie_id, corpo.bloco, { agora: agora() })}`); return true; }
  html(res, 404, tela('Página não encontrada', ''));
  return true;
}

// ---------------- professor ----------------
export const ehProfessor = (db, contaId) => !!db.prepare('SELECT 1 FROM professores WHERE conta_id = ?').get(contaId);
export const MAX_PROFESSORES = 5;
export const professoresDe = (db, estudanteId) =>
  db.prepare('SELECT c.id, c.nome_exibicao AS nome, c.login FROM vinculos_professor v JOIN contas c ON c.id = v.professor_id WHERE v.estudante_id = ? ORDER BY c.nome_exibicao').all(estudanteId);

/** O responsável dá a um professor acesso de leitura: conta nova (senha mostrada uma vez) ou uma que já existe. */
export function convidarProfessor(db, { estudanteId, nome, login, autorizo, agora }) {
  if (!['1', 'on', 'true', true].includes(autorizo)) throw new ErroPublico('é preciso autorizar o professor a ver o progresso');
  if (professoresDe(db, estudanteId).length >= MAX_PROFESSORES) throw new ErroPublico('limite de professores atingido', 409);
  const vincular = (id) => db.prepare('INSERT OR IGNORE INTO vinculos_professor (professor_id, estudante_id, criado_em) VALUES (?,?,?)').run(id, estudanteId, agora);
  const existente = String(login ?? '').trim();
  if (existente) {
    const c = db.prepare('SELECT c.id FROM contas c JOIN professores p ON p.conta_id = c.id WHERE c.login = ?').get(existente);
    if (!c) throw new ErroPublico('não há professor com esse usuário', 404);
    vincular(c.id);
    return { login: existente, senha: null };
  }
  const n = String(nome ?? '').trim();
  if (!/^[\p{L} .-]{2,40}$/u.test(n)) throw new ErroPublico('escreva o nome do professor com 2 a 40 letras');
  const senha = randomBytes(9).toString('base64url');
  let novo;
  do { novo = `prof-${slug(n) || 'x'}-${randomBytes(2).toString('hex')}`; } while (db.prepare('SELECT 1 FROM contas WHERE login = ?').get(novo));
  const id = randomUUID();
  transacao(db, () => {
    db.prepare("INSERT INTO contas (id, papel, nome_exibicao, criada_em, login, segredo_hash) VALUES (?,'responsavel',?,?,?,?)").run(id, n, agora, novo, hashSenha(senha));
    db.prepare('INSERT INTO professores (conta_id) VALUES (?)').run(id);
    vincular(id);
  });
  return { login: novo, senha };
}

/** Retira o acesso; professor sem nenhum estudante deixa de ter conta. */
export function removerProfessor(db, estudanteId, professorId) {
  transacao(db, () => {
    db.prepare('DELETE FROM vinculos_professor WHERE estudante_id = ? AND professor_id = ?').run(estudanteId, professorId);
    apagarProfessoresSemAluno(db);
  });
}
export function apagarProfessoresSemAluno(db) {
  for (const { conta_id } of db.prepare('SELECT conta_id FROM professores p WHERE NOT EXISTS (SELECT 1 FROM vinculos_professor v WHERE v.professor_id = p.conta_id)').all()) {
    db.prepare('DELETE FROM sessoes WHERE conta_id = ?').run(conta_id);
    db.prepare('DELETE FROM professores WHERE conta_id = ?').run(conta_id);
    db.prepare('DELETE FROM contas WHERE id = ?').run(conta_id);
  }
}

export function tratarProfessor({ db, req, res, r, sessao, html, json }) {
  if (req.method === 'POST') { json(res, 405, { erro: 'método não permitido' }); return true; }
  const alunos = db.prepare(
    `SELECT c.id, c.nome_exibicao AS nome, s.rotulo AS serie FROM vinculos_professor v JOIN contas c ON c.id = v.estudante_id
       LEFT JOIN matriculas m ON m.estudante_id = c.id LEFT JOIN series s ON s.id = m.serie_id WHERE v.professor_id = ? ORDER BY c.nome_exibicao`
  ).all(sessao.conta.id);
  const casca = (titulo, corpo) => pagina({ titulo, trilha: [{ nome: 'Início', href: '/' }, { nome: 'Professor', href: '/professor' }, { nome: titulo }], corpo });
  if (!r[1]) {
    html(res, 200, casca('Meus estudantes', `<ul class="grade">${alunos.map((a) => `<li><a class="cartao" href="/professor/estudante/${esc(a.id)}"><strong>${esc(a.nome)}</strong><span>${esc(a.serie || '')}</span></a></li>`).join('')}</ul><p><a href="/conta/senha">Trocar minha senha</a></p>${sair(sessao)}`));
    return true;
  }
  const a = r[1] === 'estudante' && alunos.find((x) => x.id === r[2]);
  if (!a) { json(res, 404, { erro: 'não encontrado' }); return true; }
  html(res, 200, casca(`Progresso de ${a.nome}`, jornadaHtml(t.jornada(db, a.id))));
  return true;
}

export function professoresHtml(db, s, estId) {
  const lista = professoresDe(db, estId).map((p) => `<li>${esc(p.nome)} (usuário ${esc(p.login)}) ${botao(s, `/responsavel/estudante/${estId}/professor-remover`, 'Retirar acesso', { professor_id: p.id })}</li>`).join('');
  return `<h2>Professores</h2><p>O professor vê a jornada e as notas. Não altera nada, não exporta e não apaga.</p>${lista ? `<ul>${lista}</ul>` : '<p>Nenhum professor vinculado.</p>'}
<form method="post" action="/responsavel/estudante/${esc(estId)}/professor">${oculto(s)}<p><label>Nome do novo professor <input name="nome" maxlength="40"></label></p><p><label>Ou o usuário de um professor já cadastrado <input name="login" maxlength="60"></label></p>
<p><label><input type="checkbox" name="autorizo" value="1" required> Autorizo este professor a ver o progresso deste estudante.</label></p><button>Dar acesso</button></form>`;
}
