import { randomUUID } from 'node:crypto';
import { esc, pagina, rotuloPapel } from './html.js';
import { verificarSenha, criarSessao, cookieSessao, sessaoDoPedido, encerrarSessao, csrfConfere, origemConfere, ipDoPedido, criarLimitador, TAM_MAX_LOGIN, TAM_MAX_SENHA } from './seguranca.js';
import { aulaDaHabilidade, buscarItem } from './conteudo.js';
import { habilidadePorCodigo, proximoItem, registrarPista, registrarResposta, estadoAtual, habilidadesComConteudo, pistasDaTentativa, tentativaDoEstudante, RETIRADA } from './aprendizagem.js';
import { ErroPublico, respostaDeErro } from './erros.js';
import { itemParaEstudante, rotuloErro } from './avaliacao.js';
import { recomendar, abrirPercurso, contextoDoEstudante } from './percursos.js';
import { jornada } from './trilha.js';
import { postIt, todasHtml, ligarDicas } from './dicas.js';
import { configR2 } from './r2.js';
import { chaveSso, criarToken, lerToken, consumir, contaDaAcademy, criarResponsavelDaAcademy, botaoAcademia, paginaPasseInvalido, paginaVincular, paginaEntrando, paginaSemCurso, urlCriarContaAcademia } from './sso.js';
import { tratarEstudante, tratarProfessor, ehProfessor, convidarProfessor, removerProfessor, professoresHtml, jornadaHtml, servirVideo, servirAudio } from './rotas-trilha.js';
import { estudantesDoResponsavel, podeVer, painel, exportar } from './responsavel.js';
import { ESTADOS } from './dominio.js';
import { criarEstudante, trocarSenha, trocarSenhaPropria, apagarEstudante, definirDescricaoCompleta, TEXTO_CONSENTIMENTO } from './contas.js';
import { renderFigura } from './figuras.js';
import { podeServir } from './liberacao.js';
import { registrarDecisoes, listaHtml, habilidadeHtml } from './revisao.js';
import { avaliarProblema, autorizouIa, definirConsentimentoIa, pedeElaborar, problemasDoEstudante, restamHoje, TEXTO_CONSENTIMENTO_IA, TAM_MAX_PROBLEMA, TAM_MAX_RESPOSTA, LIMITE_TOTAL_DIA } from './problemas.js';

const R2 = configR2();
const CSP = `default-src 'none'; media-src 'self'${R2 ? ` ${new URL(R2.endpoint).origin}` : ''}; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'`;
const CONTEXTOS = ['diagnostico', 'pratica', 'reavaliacao', 'revisao'];
const ROTULO_CONTEXTO = { diagnostico: 'Diagnóstico', pratica: 'Prática', reavaliacao: 'Reavaliação', revisao: 'Revisão' };
const ROTULO_TIPO = { recuperacao: 'Recuperação', reforco: 'Reforço no ano atual', adiantamento: 'Adiantamento', manutencao: 'Manutenção' };

const resp = (res, status, tipo, corpo, extra = {}) => {
  res.writeHead(status, { 'content-type': `${tipo}; charset=utf-8`, 'x-content-type-options': 'nosniff', 'referrer-policy': 'same-origin', 'cache-control': 'no-store', 'content-security-policy': CSP, ...extra });
  res.end(corpo);
};
const html = (res, s, corpo, extra) => resp(res, s, 'text/html', corpo, extra);
const json = (res, s, obj, extra) => resp(res, s, 'application/json', JSON.stringify(obj), extra);
const redireciona = (res, para, extra = {}) => { res.writeHead(303, { location: para, 'cache-control': 'no-store', ...extra }); res.end(); };

const erro = (res, e) => { const r = respostaDeErro(e); if (r.status === 500) console.error(e); json(res, r.status, r.corpo); };

/** Lê o corpo (até `limite` bytes) como objeto simples. Corpo malformado ou que não seja objeto vira ErroPublico, nunca silêncio. */
async function corpoDoPedido(req, limite = 20_000) {
  const partes = [];
  let tam = 0;
  for await (const p of req) { tam += p.length; if (tam > limite) throw new ErroPublico('corpo grande demais', 413); partes.push(p); }
  const bruto = Buffer.concat(partes).toString('utf8');
  if (!bruto) return {};
  let obj;
  if ((req.headers['content-type'] || '').includes('application/json')) {
    try { obj = JSON.parse(bruto); } catch { throw new ErroPublico('corpo JSON inválido'); }
  } else obj = Object.fromEntries(new URLSearchParams(bruto));
  if (obj === null || typeof obj !== 'object' || Array.isArray(obj)) throw new ErroPublico('o corpo deve ser um objeto');
  return obj;
}

const tempoRelativo = (dias) => (dias === null || dias === undefined ? 'sem evidência' : dias === 0 ? 'hoje' : dias === 1 ? 'há 1 dia' : `há ${dias} dias`);
const estadoHtml = (e) => `<strong>${esc(e.rotulo)}</strong>`;

function evidenciaHtml(ev) {
  return `${ev.independentes} sem pista, ${ev.com_pistas} com pista${ev.acerto_janela !== null ? `, acerto ${Math.round(ev.acerto_janela * 100)}%` : ''}, ${ev.dias_distintos} dia(s), situação nova: ${ev.transferencia_certas}${ev.com_descricao_completa ? `, ${ev.com_descricao_completa} com descrição completa da figura` : ''}; última ${tempoRelativo(ev.dias_desde_ultima)}${ev.evidencia_antiga ? ' (evidência antiga)' : ''}`;
}

/** Trata as rotas de conta, aluno e responsável. Devolve true se tratou o pedido. */
export async function tratarApp(db, req, res, url, { agora = () => new Date().toISOString(), limitador, limitadorIp, seguro = true, confiarProxy = false, corretor = null, limiteIaDia = LIMITE_TOTAL_DIA } = {}) {
  let partes;
  try { partes = url.pathname.split('/').filter(Boolean).map(decodeURIComponent); } catch { json(res, 400, { erro: 'endereço inválido' }); return true; }
  const api = partes[0] === 'api';
  const r = api ? partes.slice(1) : partes;
  const raiz = r[0];
  const donos = ['entrar', 'sair', 'aluno', 'estudar', 'atividade', 'percurso', 'responsavel', 'revisao', 'conta', 'criar', 'trilha', 'prova', 'video', 'audio', 'professor', 'dicas', 'sso'];
  if (!donos.includes(raiz)) return false;

  const sessao = sessaoDoPedido(db, req, agora());
  const professor = !!sessao && ehProfessor(db, sessao.conta.id);
  const exige = (papel) => {
    if (!sessao) { api ? json(res, 401, { erro: 'não autenticado' }) : redireciona(res, '/entrar'); return false; }
    if (sessao.conta.papel !== papel || (professor && papel === 'responsavel')) { json(res, 403, { erro: 'sem permissão' }); return false; }
    return true;
  };
  const ehPost = req.method === 'POST';
  if (!['GET', 'HEAD', 'POST'].includes(req.method)) { json(res, 405, { erro: 'método não permitido' }); return true; }
  if (ehPost && !origemConfere(req)) { json(res, 403, { erro: 'origem não permitida' }); return true; }
  let corpo = {};
  // O formulário de revisão leva até 16 observações de uma vez; só quem já é revisor pode mandar tanto.
  const limite = raiz === 'revisao' && sessao?.conta.papel === 'editor' ? 200_000 : 20_000;
  if (ehPost) { try { corpo = await corpoDoPedido(req, limite); } catch (e) { erro(res, e); return true; } }
  if (ehPost && raiz !== 'entrar' && raiz !== 'sso') { // sso: o vínculo assinado e de uso único já cumpre o papel do token CSRF
    const tok = req.headers['x-csrf-token'] || corpo.csrf;
    if (!csrfConfere(sessao, tok)) { json(res, 403, { erro: 'token de segurança inválido ou ausente' }); return true; }
  }

  // ---------------- dicas "você sabia?" ----------------
  if (raiz === 'dicas') {
    if (!sessao) { redireciona(res, '/entrar'); return true; }
    const publico = sessao.conta.papel;
    if (professor || !['estudante', 'responsavel'].includes(publico)) { json(res, 404, { erro: 'não encontrado' }); return true; }
    const volta = publico === 'estudante' ? '/trilha' : '/responsavel';
    if (ehPost && ['ligar', 'desligar'].includes(r[1])) { ligarDicas(db, sessao.conta.id, r[1] === 'ligar'); redireciona(res, volta); return true; }
    if (ehPost || r[1]) { json(res, 404, { erro: 'não encontrado' }); return true; }
    html(res, 200, pagina({ titulo: 'Você sabia?', trilha: [{ nome: 'Início', href: '/' }, { nome: 'Voltar', href: volta }, { nome: 'Você sabia?' }], corpo: todasHtml(db, sessao, publico) }));
    return true;
  }

  // ---------------- login único com a Academy ----------------
  if (raiz === 'sso') {
    const chaveS = chaveSso();
    if (!chaveS || api) { json(res, 404, { erro: 'não encontrado' }); return true; }
    const agoraS = agora();
    const entrar = (conta, extra = {}) => {
      const s = criarSessao(db, conta.id, agoraS);
      const destino = ehProfessor(db, conta.id) ? '/professor' : { responsavel: '/responsavel', editor: '/revisao' }[conta.papel] || '/trilha';
      html(res, 200, paginaEntrando(destino), { 'set-cookie': cookieSessao(s.token, { seguro }), ...extra });
    };
    if (!ehPost && r[1] === undefined) {
      const d = lerToken(chaveS, 'passe', url.searchParams.get('t'), agoraS);
      if (!d || !consumir(db, d, agoraS)) { html(res, 400, paginaPasseInvalido(req)); return true; }
      // Uma conta só: o passe diz se a pessoa tem o curso (`c`). Responsável e demais papéis exigem o curso;
      // o estudante, convidado pelo responsável, entra sem ele.
      const conta = contaDaAcademy(db, d.u);
      if (conta) { if (conta.papel !== 'estudante' && !d.c) { html(res, 200, paginaSemCurso(req)); return true; } entrar(conta); return true; }
      const convidada = d.h && db.prepare("SELECT id, papel FROM contas WHERE convite_hash = ? AND academy_id IS NULL").get(d.h);
      if (convidada) { db.prepare('UPDATE contas SET academy_id = ?, convite_hash = NULL WHERE id = ?').run(d.u, convidada.id); entrar(convidada); return true; }
      if (!d.c) { html(res, 200, paginaSemCurso(req)); return true; }
      // Primeiro acesso de quem TEM o curso: cria a conta de responsável na hora, sem tela de escolha.
      entrar(criarResponsavelDaAcademy(db, d.u, d.nome, agoraS));
      return true;
    }
    if (ehPost && (r[1] === 'vincular' || r[1] === 'novo')) {
      const d = lerToken(chaveS, 'vinc', String(corpo.v ?? ''), agoraS);
      if (!d) { html(res, 400, paginaPasseInvalido(req)); return true; }
      if (contaDaAcademy(db, d.u)) { html(res, 409, pagina({ titulo: 'Já ligada', corpo: '<div class="caixa"><p>Esta conta da Academy já está ligada a uma conta do Reforce. Volte e use “Entrar com a conta da Academy”.</p></div>' })); return true; }
      if (r[1] === 'novo') {
        if (!consumir(db, d, agoraS)) { html(res, 400, paginaPasseInvalido(req)); return true; }
        entrar(criarResponsavelDaAcademy(db, d.u, d.nome, agoraS));
        return true;
      }
      const ip = ipDoPedido(req, confiarProxy);
      const login = String(corpo.login ?? '').slice(0, TAM_MAX_LOGIN);
      const senha = String(corpo.senha ?? '').slice(0, TAM_MAX_SENHA);
      const chave = `l:${login.toLowerCase()}|${ip}`, chaveIp = `ip:${ip}`;
      if (limitador?.bloqueado(chave) || limitadorIp?.bloqueado(chaveIp)) { json(res, 429, { erro: 'muitas tentativas; aguarde alguns minutos' }); return true; }
      const c = db.prepare('SELECT id, papel, segredo_hash, academy_id FROM contas WHERE login = ?').get(login);
      if (!(await verificarSenha(senha, c?.segredo_hash)) || !c || c.academy_id) { limitador?.falha(chave); limitadorIp?.falha(chaveIp); json(res, 401, { erro: 'usuário ou senha inválidos' }); return true; }
      if (!consumir(db, d, agoraS)) { html(res, 400, paginaPasseInvalido(req)); return true; }
      db.prepare('UPDATE contas SET academy_id = ? WHERE id = ? AND academy_id IS NULL').run(d.u, c.id);
      limitador?.zera(chave);
      entrar(c);
      return true;
    }
    json(res, 404, { erro: 'não encontrado' });
    return true;
  }

  // ---------------- conta ----------------
  if (raiz === 'entrar') {
    if (!ehPost) {
      if (api) { json(res, 405, { erro: 'use POST' }); return true; }
      const e = url.searchParams.get('e') || '';
      const MSG = { senha: 'E-mail ou senha incorretos.', codigo: 'Digite o código do autenticador.', codigo_errado: 'Código do autenticador incorreto.', bloqueio: 'Muitas tentativas. Espere 15 minutos e tente de novo.', indisponivel: 'Não foi possível entrar agora. Tente de novo em instantes.' };
      const unica = !!chaveSso();
      const criar = urlCriarContaAcademia(req);
      html(res, 200, pagina({ titulo: 'Entrar', trilha: [{ nome: 'Início', href: '/' }, { nome: 'Entrar' }], corpo: `<div class="caixa">${MSG[e] ? `<p class="aviso" role="alert">${esc(MSG[e])}</p>` : ''}<p>${unica ? 'Entre com o e-mail e a senha da Villela Academy. É uma conta só, para responsável e estudante.' : 'Entre para ver a sua próxima atividade.'}</p><form method="post" action="/entrar"><p><label>${unica ? 'E-mail' : 'Usuário'} <input name="login" autocomplete="username" autocapitalize="none" required></label></p><p><label>Senha <input name="senha" type="password" autocomplete="current-password" required></label></p>${unica ? `<p><label>Código do autenticador (só se você ativou) <input name="codigo" inputmode="numeric" autocomplete="one-time-code"${e === 'codigo' || e === 'codigo_errado' ? ' autofocus' : ''}></label></p>` : ''}<p class="grande"><button>Entrar</button></p></form>${unica && criar ? `<p class="recado"><a href="${esc(criar)}">Ainda não tenho conta na Academy</a>. Usuário antigo do Reforce? Digite-o no campo de e-mail.</p>` : ''}</div><p class="recado">Contas de estudantes são cadastradas pelo responsável, com o e-mail do estudante.</p>` }));
      return true;
    }
    const ip = ipDoPedido(req, confiarProxy);
    const login = String(corpo.login ?? '').slice(0, TAM_MAX_LOGIN);
    const senha = String(corpo.senha ?? '').slice(0, TAM_MAX_SENHA);
    const chave = `l:${login.toLowerCase()}|${ip}`, chaveIp = `ip:${ip}`;
    if (limitador?.bloqueado(chave) || limitadorIp?.bloqueado(chaveIp)) { json(res, 429, { erro: 'muitas tentativas; aguarde alguns minutos' }); return true; }
    const c = db.prepare('SELECT id, papel, segredo_hash FROM contas WHERE login = ?').get(login);
    // Sempre roda o hash (falso se o usuário não existe): o tempo não revela quais logins existem.
    if (!(await verificarSenha(senha, c?.segredo_hash)) || !c) { limitador?.falha(chave); limitadorIp?.falha(chaveIp); json(res, 401, { erro: 'usuário ou senha inválidos' }); return true; }
    const s = criarSessao(db, c.id, agora(), { seHash: c.segredo_hash });
    if (!s) { json(res, 401, { erro: 'usuário ou senha inválidos' }); return true; } // a senha mudou enquanto era conferida
    limitador?.zera(chave);
    const cookie = { 'set-cookie': cookieSessao(s.token, { seguro }) };
    if (api) json(res, 200, { ok: true, papel: c.papel, csrf: s.csrf }, cookie);
    else redireciona(res, ehProfessor(db, c.id) ? '/professor' : { responsavel: '/responsavel', editor: '/revisao' }[c.papel] || '/trilha', cookie);
    return true;
  }
  if (raiz === 'sair') {
    if (!ehPost) { json(res, 405, { erro: 'use POST' }); return true; }
    if (sessao) encerrarSessao(db, sessao.token_hash);
    redireciona(res, '/', { 'set-cookie': cookieSessao('', { seguro, maxAge: 0 }) });
    return true;
  }

  // ---------------- senha do adulto ----------------
  if (raiz === 'conta') {
    if (r[1] !== 'senha' || r[2]) { json(res, 404, { erro: 'não encontrado' }); return true; }
    if (!sessao) { api ? json(res, 401, { erro: 'não autenticado' }) : redireciona(res, '/entrar'); return true; }
    if (!['responsavel', 'editor'].includes(sessao.conta.papel)) { json(res, 403, { erro: 'sem permissão' }); return true; }
    const volta = professor ? '/professor' : sessao.conta.papel === 'editor' ? '/revisao' : '/responsavel';
    const tela = (status, mensagem = '') => html(res, status, pagina({
      titulo: 'Trocar minha senha',
      trilha: [{ nome: 'Início', href: '/' }, { nome: 'Voltar', href: volta }, { nome: 'Trocar minha senha' }],
      corpo: `${mensagem ? `<p role="status" class="aviso">${esc(mensagem)}</p>` : ''}<form method="post" action="/conta/senha"><input type="hidden" name="csrf" value="${esc(sessao.csrf)}">
<p><label>Senha atual <input name="senha_atual" type="password" autocomplete="current-password" required></label></p>
<p><label>Senha nova (8 a 72 caracteres) <input name="nova_senha" type="password" minlength="8" maxlength="72" autocomplete="new-password" required></label></p>
<p><label>Repita a senha nova <input name="repetida" type="password" minlength="8" maxlength="72" autocomplete="new-password" required></label></p>
<button>Trocar senha</button></form><p>Ao trocar, os outros aparelhos conectados nesta conta precisam entrar de novo.</p>`,
    }));
    if (!ehPost) { if (api) json(res, 405, { erro: 'use POST' }); else tela(200); return true; }
    const falhar = (status, msg) => (api ? json(res, status, { erro: msg }) : tela(status, msg));
    const chave = `senha:${sessao.conta.id}`;
    if (limitador?.bloqueado(chave)) { falhar(429, 'muitas tentativas; aguarde alguns minutos'); return true; }
    if (!api && corpo.nova_senha !== corpo.repetida) { falhar(400, 'as duas senhas novas são diferentes'); return true; }
    try {
      await trocarSenhaPropria(db, sessao.conta.id, { atual: corpo.senha_atual, nova: corpo.nova_senha, sessaoAtual: sessao.token_hash });
      limitador?.zera(chave);
      if (api) json(res, 200, { ok: true }); else tela(200, 'Senha trocada.');
    } catch (e) {
      if (!(e instanceof ErroPublico)) throw e;
      if (e.status === 401) limitador?.falha(chave); // quem achou o aparelho aberto não testa senhas à vontade
      falhar(e.status, e.message);
    }
    return true;
  }

  // ---------------- professor ----------------
  if (raiz === 'professor') {
    if (!sessao) { redireciona(res, '/entrar'); return true; }
    if (!professor) { json(res, 403, { erro: 'sem permissão' }); return true; }
    return tratarProfessor({ db, req, res, r, sessao, html, json });
  }

  // ---------------- responsável ----------------
  if (raiz === 'responsavel') {
    if (!exige('responsavel')) return true;
    const rid = sessao.conta.id;
    if (!r[1] || r[1] === 'estudantes') {
      if (ehPost) {
        try {
          const novo = criarEstudante(db, { responsavelId: rid, apelido: corpo.apelido, serieId: corpo.serie_id, senha: corpo.senha, email: corpo.email, consentimento: corpo.consentimento, agora: agora() });
          if (api) { json(res, 201, novo); return true; }
          html(res, 201, pagina({ titulo: 'Conta criada', trilha: [{ nome: 'Início', href: '/' }, { nome: 'Responsável', href: '/responsavel' }, { nome: 'Conta criada' }], corpo: `<p>A conta de <strong>${esc(novo.apelido)}</strong> foi criada.</p>${novo.convidado ? '<p><strong>Um e-mail e uma senha só.</strong> O estudante entra aqui no Reforce com o e-mail e a senha da Villela Academy, os mesmos do Academy. Se ele ainda não tem conta, peça para criá-la na Academy com o e-mail que você informou e confirmar o e-mail pelo link que chega na caixa de entrada. Depois é só digitar o e-mail e a senha na tela de entrar do Reforce: a conta é reconhecida sozinha, sem pagar nada.</p>' : `<p>Usuário para entrar: <strong>${esc(novo.login)}</strong>. A senha é a que você definiu e não é exibida de novo.</p>`}<p><a href="/responsavel">Voltar</a></p>` }));
        } catch (e) { erro(res, e); }
        return true;
      }
      const lista = estudantesDoResponsavel(db, rid);
      if (api) { json(res, 200, { estudantes: lista }); return true; }
      const series = db.prepare('SELECT id, rotulo, etapa FROM series ORDER BY ordem').all();
      const form = `<h2>Cadastrar estudante</h2><form method="post" action="/responsavel/estudantes"><input type="hidden" name="csrf" value="${esc(sessao.csrf)}">
<p><label>Apelido (não use o nome completo) <input name="apelido" maxlength="30" required></label></p>
<p><label>Série em que está matriculado <select name="serie_id">${series.map((s) => `<option value="${esc(s.id)}">${esc(s.etapa === 'Ensino Médio' ? 'Médio' : 'Fundamental')} · ${esc(s.rotulo)}</option>`).join('')}</select></label></p>
<p><label>E-mail do estudante na Villela Academy <input name="email" type="email" maxlength="254" autocomplete="off" required></label></p>
<p class="recado">O estudante entra com este e-mail e a senha da Villela Academy, a mesma do Academy e do Reforce: não existe senha separada. O Reforce não guarda o e-mail, só uma marca dele para reconhecer o estudante. Se ele não tem e-mail, crie um para ele (por exemplo, o seu e-mail com “+nome”: seunome+pedro@gmail.com chega na sua caixa).</p>
<p class="aviso">${esc(TEXTO_CONSENTIMENTO)}</p>
<p><label><input type="checkbox" name="consentimento" value="true" required> Li e autorizo.</label></p><button>Criar conta</button></form>`;
      html(res, 200, pagina({ titulo: 'Estudantes que você acompanha', trilha: [{ nome: 'Início', href: '/' }, { nome: 'Responsável' }], corpo: `${postIt(db, sessao, 'responsavel', agora())}<ul class="grade">${lista.map((e) => `<li><a class="cartao" href="/responsavel/estudante/${esc(e.id)}"><strong>${esc(e.nome)}</strong><span>${esc(e.serie || 'sem matrícula')}</span><span>${e.por_academia ? (e.ligada ? 'Entra com a conta da Academy' : 'Aguardando a primeira entrada pela Academy') : `Usuário para entrar: ${esc(e.login)}`}</span></a></li>`).join('')}</ul>${form}<p><a href="/conta/senha">Trocar minha senha</a></p>${logout(sessao)}` }));
      return true;
    }
    if (r[1] === 'estudante' && r[2]) {
      if (!podeVer(db, rid, r[2])) { json(res, 404, { erro: 'não encontrado' }); return true; } // 404: não revela se o estudante existe
      if (ehPost && r[3] === 'senha') {
        try { trocarSenha(db, r[2], corpo.nova_senha); if (api) json(res, 200, { ok: true }); else redireciona(res, `/responsavel/estudante/${r[2]}`); } catch (e) { erro(res, e); }
        return true;
      }
      if (ehPost && r[3] === 'professor') {
        try {
          const p = convidarProfessor(db, { estudanteId: r[2], nome: corpo.nome, login: corpo.login, autorizo: corpo.autorizo, agora: agora() });
          if (api) { json(res, 201, p); return true; }
          html(res, 201, pagina({ titulo: 'Acesso do professor', trilha: [{ nome: 'Início', href: '/' }, { nome: 'Responsável', href: '/responsavel' }, { nome: 'Acesso do professor' }], corpo: `<p>Usuário do professor: <strong>${esc(p.login)}</strong></p>${p.senha ? `<p>Senha: <strong>${esc(p.senha)}</strong>. Ela aparece só agora; o professor pode trocá-la depois de entrar.</p>` : '<p>Ele entra com a senha que já tem.</p>'}<p><a href="/responsavel/estudante/${esc(r[2])}">Voltar</a></p>` }));
        } catch (e) { erro(res, e); }
        return true;
      }
      if (ehPost && r[3] === 'professor-remover') {
        removerProfessor(db, r[2], String(corpo.professor_id ?? ''));
        redireciona(res, `/responsavel/estudante/${r[2]}`);
        return true;
      }
      if (ehPost && r[3] === 'acessibilidade') {
        definirDescricaoCompleta(db, r[2], ['1', 'true', 'on', true].includes(corpo.descricao_completa));
        if (api) json(res, 200, { ok: true }); else redireciona(res, `/responsavel/estudante/${r[2]}`);
        return true;
      }
      if (ehPost && r[3] === 'ia') {
        const autoriza = ['1', 'true', 'on', true].includes(corpo.autorizo);
        if (autoriza && !corretor) { json(res, 409, { erro: 'a avaliação por inteligência artificial está desligada' }); return true; }
        definirConsentimentoIa(db, { responsavelId: rid, estudanteId: r[2], autoriza, agora: agora() });
        if (api) json(res, 200, { ok: true, autorizada: autoriza }); else redireciona(res, `/responsavel/estudante/${r[2]}`);
        return true;
      }
      if (ehPost && r[3] === 'excluir') {
        if (corpo.confirmo !== 'EXCLUIR') { json(res, 400, { erro: 'digite EXCLUIR para confirmar' }); return true; }
        const out = apagarEstudante(db, r[2], { motivo: 'pedido_do_responsavel', agora: agora() });
        if (api) json(res, 200, out); else redireciona(res, '/responsavel');
        return true;
      }
      if (ehPost) { json(res, 405, { erro: 'método não permitido' }); return true; }
      if (r[3] === 'exportar') {
        const dados = exportar(db, r[2], { agora: agora() });
        resp(res, 200, 'application/json', JSON.stringify(dados, null, 1), { 'content-disposition': 'attachment; filename="exportacao-estudante.json"' });
        return true;
      }
      const p = painel(db, r[2], { agora: agora() });
      if (api) { json(res, 200, p); return true; }
      html(res, 200, painelHtml(db, p, sessao, r[2], !!corretor));
      return true;
    }
    json(res, 404, { erro: 'não encontrado' });
    return true;
  }

  // ---------------- revisor ----------------
  if (raiz === 'revisao') {
    if (!exige('editor')) return true;
    if (api) { json(res, 404, { erro: 'não encontrado' }); return true; }
    if (!r[1] && !ehPost) { html(res, 200, listaHtml(db, sessao, url.searchParams.get('situacao') || '')); return true; }
    const h = r[1] && !r[2] ? habilidadePorCodigo(db, r[1]) : null;
    if (!h) { json(res, 404, { erro: 'não encontrado' }); return true; }
    if (!ehPost) { html(res, 200, habilidadeHtml(db, h, sessao)); return true; }
    try {
      const resultado = registrarDecisoes(db, h.codigo_oficial, corpo, { revisor: sessao.conta.nome, agora: agora() });
      html(res, 200, habilidadeHtml(db, h, sessao, { envio: corpo, resultado }));
    } catch (e) { erro(res, e); }
    return true;
  }

  // ---------------- vídeo para os adultos ----------------
  if (raiz === 'video' && sessao && sessao.conta.papel !== 'estudante') {
    if (!servirVideo(req, res, r[1] || '')) json(res, 404, { erro: 'não encontrado' });
    return true;
  }
  if (raiz === 'audio' && sessao && sessao.conta.papel !== 'estudante') {
    if (!servirAudio(req, res, r[1] || '')) json(res, 404, { erro: 'não encontrado' });
    return true;
  }

  // ---------------- aluno ----------------
  if (!exige('estudante')) return true;
  const eid = sessao.conta.id;
  const erroAluno = (e) => {
    if (api || e.message !== RETIRADA) return erro(res, e);
    html(res, 409, pagina({ titulo: 'Questão em revisão', trilha: [{ nome: 'Início', href: '/' }, { nome: 'Meu espaço', href: '/aluno' }], corpo: '<p>Esta questão foi retirada para revisão. Sua resposta não foi registrada. <a href="/aluno">Voltar ao meu espaço</a>.</p>' }));
  };

  if (['trilha', 'prova', 'video', 'audio'].includes(raiz)) {
    // vídeo é a única rota deste grupo que responde em fluxo; as demais são páginas
    try {
      return tratarEstudante({ db, req, res, r, corpo, url, sessao, agora, apresentacao: apresentacaoDe(db, eid), completa: descricaoCompletaDe(db, eid), html, redireciona });
    } catch (e) { erroAluno(e); return true; }
  }

  if (raiz === 'aluno' && r[1] === 'recomendacoes' && api) { json(res, 200, recomendar(db, eid, { agora: agora() })); return true; }
  if (raiz === 'aluno' && r[1] === 'proximo-item' && api) {
    const h = habilidadePorCodigo(db, url.searchParams.get('habilidade') || '');
    const ctx = url.searchParams.get('contexto') || 'pratica';
    if (!h || !CONTEXTOS.includes(ctx)) { json(res, 400, { erro: 'habilidade ou contexto inválido' }); return true; }
    try {
      const p = proximoItem(db, eid, h.id, ctx, { agora: agora() });
      json(res, 200, p.esgotado ? { esgotado: true } : { esgotado: false, tentativa_id: p.tentativa_id, item_repetido: p.item_repetido, item: itemParaEstudante(p.item, { apresentacao: apresentacaoDe(db, eid), descricaoCompleta: descricaoCompletaDe(db, eid) }) });
    } catch (e) { erro(res, e); }
    return true;
  }
  if (raiz === 'aluno' && !r[1]) {
    const rec = recomendar(db, eid, { agora: agora() });
    if (api) { json(res, 200, rec); return true; }
    html(res, 200, alunoHtml(db, eid, rec, sessao, agora()));
    return true;
  }

  if (raiz === 'criar' && r[1] && !r[2]) {
    const h = habilidadePorCodigo(db, r[1]);
    // mesma porta da aula: sem aula liberada, não há criação de problema
    if (!corretor || !h || !pedeElaborar(h) || !aulaDaHabilidade(db, h.codigo_oficial)) { json(res, 404, { erro: 'não encontrado' }); return true; }
    if (!autorizouIa(db, eid)) { json(res, 403, { erro: 'peça ao responsável para autorizar a avaliação por inteligência artificial' }); return true; }
    const tela = (status, extra = {}) => html(res, status, criarHtml(h, sessao, { restam: restamHoje(db, eid, agora()), ...extra }));
    if (!ehPost) { if (api) json(res, 405, { erro: 'use POST' }); else tela(200); return true; }
    const escrito = { problema: String(corpo.problema ?? ''), resposta: String(corpo.resposta ?? '') };
    try {
      const out = await avaliarProblema(db, corretor, { estudanteId: eid, habilidade: h, serie: db.prepare('SELECT bloco_oficial AS b FROM habilidades WHERE id = ?').get(h.id).b, ...escrito, agora: agora(), limiteTotal: limiteIaDia });
      const status = out.ok || out.codigo === 'recusa' ? 200 : out.codigo === 'sem_autorizacao' ? 403 : 503; // 503 também avisa quem opera
      if (api) json(res, status, out.ok ? { ok: true, avaliacao: out.avaliacao } : { ok: false, codigo: out.codigo });
      else tela(status, { ...escrito, saida: out });
    } catch (e) {
      if (!(e instanceof ErroPublico)) throw e;
      if (api) json(res, e.status, { erro: e.message }); else tela(e.status, { ...escrito, mensagem: e.message });
    }
    return true;
  }

  if (raiz === 'percurso' && r[1] === 'abrir' && ehPost) {
    try {
      const p = abrirPercurso(db, eid, { tipo: corpo.tipo, habilidade: corpo.habilidade, origem: corpo.origem === 'recomendacao' ? 'recomendacao' : 'escolha' }, { agora: agora() });
      if (api) json(res, 200, p); else redireciona(res, p.url);
    } catch (e) { erro(res, e); }
    return true;
  }

  if (raiz === 'estudar' && r[1] && r[2] && r[3]) {
    const [serie, comp, unidade] = [r[1], r[2], r[3]];
    const h = habilidadePorCodigo(db, url.searchParams.get('habilidade') || '');
    const ok = h && db.prepare('SELECT 1 FROM unidade_habilidade uh JOIN unidades u ON u.id = uh.unidade_id WHERE u.id = ? AND u.serie_id = ? AND u.componente_id = ? AND uh.habilidade_id = ?').get(unidade, serie, comp, h.id);
    if (!ok) { json(res, 404, { erro: 'unidade ou habilidade não encontrada' }); return true; }
    const aula = aulaDaHabilidade(db, h.codigo_oficial);
    const ctx = contextoDoEstudante(db, eid);
    const e = estadoAtual(db, eid, h.id, { agora: agora() });
    const pedida = url.searchParams.get('apresentacao');
    const apresentacao = aula && pedida && aula.apresentacoes[pedida] ? pedida : apresentacaoDe(db, eid);
    const rotuloSerie = db.prepare('SELECT rotulo FROM series WHERE id = ?').get(serie).rotulo;
    html(res, 200, estudarHtml(h, aula, ctx, e, rotuloSerie, apresentacao, sessao, url.searchParams.get('acao'), descricaoCompletaDe(db, eid), !!corretor && !!aula && pedeElaborar(h) && autorizouIa(db, eid)));
    return true;
  }

  if (raiz === 'atividade' && r[1] && !ehPost) {
    const h = habilidadePorCodigo(db, r[1]);
    const contexto = url.searchParams.get('contexto') || 'pratica';
    if (!h || !CONTEXTOS.includes(contexto)) { json(res, 404, { erro: 'não encontrado' }); return true; }
    try {
      // Só vale a tentativa emitida pelo servidor para este estudante, habilidade e contexto, ainda aberta.
      const t = tentativaDoEstudante(db, eid, url.searchParams.get('t'));
      const valida = t && !t.respondida_em && t.habilidade_id === h.id && t.contexto === contexto && podeServir(db, t.item_id, t.item_versao);
      if (!valida) {
        const p = proximoItem(db, eid, h.id, contexto, { agora: agora() });
        if (p.indisponivel) {
          html(res, 200, pagina({ titulo: `${ROTULO_CONTEXTO[contexto]} · ${h.codigo_oficial}`, trilha: [{ nome: 'Início', href: '/' }, { nome: 'Meu espaço', href: '/aluno' }, { nome: h.codigo_oficial }], corpo: '<p>As atividades desta habilidade ainda estão em revisão. Volte à <a href="/aluno">página inicial</a> e escolha outra.</p>' }));
          return true;
        }
        if (p.esgotado) {
          html(res, 200, pagina({ titulo: `${ROTULO_CONTEXTO[contexto]} · ${h.codigo_oficial}`, trilha: [{ nome: 'Início', href: '/' }, { nome: 'Meu espaço', href: '/aluno' }, { nome: h.codigo_oficial }], corpo: `<p>Você já respondeu todos os itens disponíveis desta habilidade neste tipo de atividade.</p><p class="aviso">O banco de itens do piloto é pequeno. Peça ao responsável para acompanhar com você e volte à <a href="/aluno">página inicial</a> para ver o que fazer em seguida.</p>` }));
          return true;
        }
        redireciona(res, `/atividade/${h.codigo_oficial}?contexto=${contexto}&t=${encodeURIComponent(p.tentativa_id)}`);
        return true;
      }
      const item = buscarItem(db, t.item_id, t.item_versao);
      html(res, 200, itemHtml(item, h, contexto, t.id, pistasDaTentativa(db, t.id), !!t.item_repetido, sessao, apresentacaoDe(db, eid), descricaoCompletaDe(db, eid)));
    } catch (e) { erro(res, e); }
    return true;
  }

  if (raiz === 'atividade' && r[1] === 'pista' && ehPost) {
    try {
      const pista = registrarPista(db, { estudanteId: eid, tentativaId: corpo.tentativa_id, agora: agora() });
      if (api) { json(res, 200, pista); return true; }
      const t = tentativaDoEstudante(db, eid, corpo.tentativa_id);
      const h = db.prepare('SELECT codigo_oficial FROM habilidades WHERE id = ?').get(t.habilidade_id);
      redireciona(res, `/atividade/${h.codigo_oficial}?contexto=${t.contexto}&t=${encodeURIComponent(t.id)}#pistas`);
    } catch (e) { erroAluno(e); }
    return true;
  }

  if (raiz === 'atividade' && r[1] === 'responder' && ehPost) {
    try {
      const t = tentativaDoEstudante(db, eid, corpo.tentativa_id);
      if (!t) throw new ErroPublico('tentativa inválida');
      const item = buscarItem(db, t.item_id, t.item_versao);
      const resposta = item.tipo === 'escolha' ? { opcao: corpo.opcao } : { valor: corpo.valor };
      const out = registrarResposta(db, { estudanteId: eid, tentativaId: t.id, resposta, agora: agora() });
      if (api) { json(res, 200, out); return true; }
      html(res, 200, feedbackHtml(item, out, t.contexto, sessao));
    } catch (e) { erroAluno(e); }
    return true;
  }

  json(res, 404, { erro: 'não encontrado' });
  return true;
}

// ---------------- páginas ----------------
const logout = (s) => `<form method="post" action="/sair"><input type="hidden" name="csrf" value="${esc(s.csrf)}"><button>Sair</button></form>`;

/** Apresentação padrão: mais madura quando a matrícula é do 6º ano em diante. */
function apresentacaoDe(db, eid) {
  const m = db.prepare('SELECT s.ordem FROM matriculas m JOIN series s ON s.id = m.serie_id WHERE m.estudante_id = ?').get(eid);
  return m && m.ordem >= 6 ? 'adolescente' : 'crianca';
}

function alunoHtml(db, eid, rec, s, agora) {
  const { matricula, percursos } = rec.contexto;
  const nome = esc(s.conta.nome);
  const ativos = percursos.length
    ? `<ul>${percursos.map((p) => `<li>${esc(ROTULO_TIPO[p.tipo])}: ${esc(p.componente)}, conteúdo do <strong>${esc(p.serie_conteudo)}</strong>${p.habilidade ? ` (${esc(p.habilidade)})` : ''}</li>`).join('')}</ul>`
    : '<p>Você ainda não abriu nenhum percurso.</p>';
  const cards = rec.recomendacoes.map((x) => `<li class="hab"><span class="papel">${esc(ROTULO_TIPO[x.tipo])}</span> <strong>${esc(x.habilidade)}</strong> · ${esc(x.componente)} · conteúdo do ${esc(db.prepare('SELECT rotulo FROM series WHERE id = ?').get(x.serie_conteudo).rotulo)}<br>${esc(x.motivo)}
<form method="post" action="/percurso/abrir"><input type="hidden" name="csrf" value="${esc(s.csrf)}"><input type="hidden" name="tipo" value="${esc(x.tipo)}"><input type="hidden" name="habilidade" value="${esc(x.habilidade)}"><input type="hidden" name="origem" value="recomendacao"><button>Abrir esta unidade</button></form></li>`).join('');
  const habs = habilidadesComConteudo(db);
  const opcoes = habs.map((h) => `<option value="${esc(h.codigo_oficial)}">${esc(h.codigo_oficial)}: ${esc(h.texto_oficial.slice(0, 70))}</option>`).join('');
  const revs = db.prepare('SELECT h.codigo_oficial, r.prevista_para FROM revisoes_agendadas r JOIN habilidades h ON h.id = r.habilidade_id WHERE r.estudante_id = ? AND r.realizada_em IS NULL ORDER BY r.prevista_para').all(eid);
  const prog = Object.entries(rec.estados || {}).map(([cod, e]) => `<tr><td>${esc(cod)}</td><td>${estadoHtml(e)}</td><td>${esc(evidenciaHtml(e.evidencias))}</td></tr>`).join('');
  return pagina({
    titulo: `Olá, ${nome}`, trilha: [{ nome: 'Início', href: '/' }, { nome: 'Meu espaço' }],
    corpo: `<p><a class="cartao" href="/trilha"><strong>Continuar minha trilha</strong></a></p><p>${matricula ? `Você está matriculado no <strong>${esc(matricula.rotulo)}</strong>.` : 'Sem matrícula registrada.'} O conteúdo que você estuda pode ser de outra série.</p>
<h2>O que você está estudando</h2>${ativos}
<h2>Próximos passos sugeridos</h2>${cards ? `<ul>${cards}</ul>` : '<p>Sem sugestões por enquanto. Escolha um percurso abaixo.</p>'}
<h2>Escolher meu percurso</h2><form method="post" action="/percurso/abrir"><input type="hidden" name="csrf" value="${esc(s.csrf)}">
<p><label>Tipo <select name="tipo">${Object.entries(ROTULO_TIPO).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label></p>
<p><label>Habilidade <select name="habilidade">${opcoes}</select></label></p><button>Abrir</button></form>
<h2>Revisões agendadas</h2>${revs.length ? `<ul>${revs.map((x) => `<li>${esc(x.codigo_oficial)}: ${esc(x.prevista_para.slice(0, 10))}</li>`).join('')}</ul>` : '<p>Nenhuma revisão agendada ainda.</p>'}
<h2>Meu progresso</h2><table><thead><tr><th>Habilidade</th><th>Estado</th><th>Evidências</th></tr></thead><tbody>${prog}</tbody></table>
<p class="aviso">O piloto tem poucas habilidades. Estas são estimativas do curso, não notas da escola.</p>${logout(s)}`,
  });
}

/** Conta com a opção "descrição completa das figuras" ligada pelo responsável (acessibilidade). */
function descricaoCompletaDe(db, eid) {
  return db.prepare('SELECT descricao_completa AS d FROM contas WHERE id = ?').get(eid)?.d === 1;
}

function estudarHtml(h, aula, ctx, e, serie, apresentacao, s, acao, completa = false, podeCriar = false) {
  const ap = aula?.apresentacoes[apresentacao] || aula?.apresentacoes.padrao;
  const blocos = ap
    ? ap.blocos.map((b) => `<section><h3>${esc(b.titulo)}</h3><p>${esc(b.texto)}</p>${b.figura ? renderFigura(b.figura, { descricaoCompleta: completa }) : ''}</section>`).join('')
    : '<p>Ainda não há aula disponível para esta habilidade.</p>';
  const botoes = [['diagnostico', 'Fazer o diagnóstico'], ['pratica', 'Praticar'], ['reavaliacao', 'Reavaliar'], ['revisao', 'Revisar']]
    .map(([c, t]) => `<li><a class="cartao" href="/atividade/${esc(h.codigo_oficial)}?contexto=${c}"><strong>${t}</strong></a></li>`).join('');
  const m = ctx.matricula;
  return pagina({
    titulo: `${h.codigo_oficial} · ${aula?.titulo || 'Habilidade'}`,
    trilha: [{ nome: 'Início', href: '/' }, { nome: 'Meu espaço', href: '/aluno' }, { nome: h.codigo_oficial }],
    corpo: `<p>Você está matriculado no <strong>${esc(m?.rotulo || '')}</strong> e estuda aqui conteúdo do <strong>${esc(serie)}</strong>.</p>
<p><em>${esc(h.texto_oficial)}</em></p><p>Seu estado nesta habilidade: ${estadoHtml(e)}. ${esc(e.motivo)}.</p>
${ap?.intro ? `<p>${esc(ap.intro)}</p>` : ''}${ap?.mediacao ? `<p class="aviso">${esc(ap.mediacao)}</p>` : ''}${blocos}
<h2>E agora?</h2><ul class="grade">${botoes}${podeCriar ? `<li><a class="cartao" href="/criar/${esc(h.codigo_oficial)}"><strong>Criar um problema</strong><span>Comentado por inteligência artificial</span></a></li>` : ''}</ul>${acao ? `<p>Sugestão do curso: <strong>${esc(acao)}</strong>.</p>` : ''}`,
  });
}

const AJUDA = '<p class="aviso">Se alguma coisa está te preocupando, converse com um adulto em quem você confia. Você também pode ligar de graça para o Disque 100 (proteção de crianças) ou para o 188 (CVV, para conversar).</p>';
const RESPOSTA_CONFERE = { sim: 'A resposta que você deu confere.', nao: 'Confira a resposta: ela não bateu com a conta.', nao_informada: 'Você não escreveu a resposta esperada.', nao_sei: 'Não deu para conferir a resposta.' };

/** Comentário da IA. Todo texto vindo dela é escapado, como o do estudante. */
function comentarioHtml(a) {
  if (a.precisa_de_adulto) return `<p>Não vou comentar este texto. Mostre o que você escreveu a um adulto.</p>${AJUDA}`;
  const item = (ok, sim, nao) => `<li>${ok ? sim : nao}</li>`;
  return `<ul>${item(a.tem_pergunta, 'Tem uma pergunta para resolver.', 'Falta deixar clara a pergunta.')}${item(a.dados_suficientes, 'Os dados bastam.', 'Faltam dados, ou há mais de uma resposta possível.')}${item(a.usa_a_habilidade, 'Usa o que você está estudando.', 'Ainda não usa o que você está estudando aqui.')}<li>${RESPOSTA_CONFERE[a.resposta_confere]}</li></ul>
<p><strong>O que ficou bom:</strong> ${esc(a.o_que_ficou_bom)}</p><p><strong>O que melhorar:</strong> ${esc(a.o_que_melhorar)}</p>`;
}

function criarHtml(h, s, { restam, problema = '', resposta = '', mensagem = '', saida = null }) {
  const resultado = !saida ? ''
    : saida.ok ? `<h2 id="comentario">Comentário</h2>${comentarioHtml(saida.avaliacao)}<p class="aviso">Comentário feito por inteligência artificial: pode errar e não vale nota. Mostre também a um adulto.</p>`
    : saida.codigo === 'recusa' ? `<p role="status">Não consegui comentar este texto. Mostre a um adulto.</p>${AJUDA}`
    : `<p role="status" class="aviso">Não consegui avaliar agora. Seu texto continua abaixo; mostre a um adulto ou tente mais tarde.</p>${AJUDA}`;
  return pagina({
    titulo: `Criar um problema · ${h.codigo_oficial}`, trilha: [{ nome: 'Início', href: '/' }, { nome: 'Meu espaço', href: '/aluno' }, { nome: h.codigo_oficial }],
    corpo: `<p><em>${esc(h.texto_oficial)}</em></p>${mensagem ? `<p role="status" class="aviso">${esc(mensagem)}</p>${AJUDA}` : ''}${resultado}
<p class="aviso">Invente a situação. Não escreva seu nome, endereço, telefone nem sua escola. Seu texto é lido por uma inteligência artificial e pelo seu responsável.</p>
<form method="post" action="/criar/${esc(h.codigo_oficial)}"><input type="hidden" name="csrf" value="${esc(s.csrf)}">
<p><label for="problema">Seu problema</label><br><textarea id="problema" name="problema" rows="6" cols="60" minlength="20" maxlength="${TAM_MAX_PROBLEMA}" required>${esc(problema)}</textarea></p>
<p><label>Qual resposta você espera? <input name="resposta" maxlength="${TAM_MAX_RESPOSTA}" value="${esc(resposta)}" autocomplete="off"></label></p>
<button>Pedir comentário</button></form><p>Avaliações que você ainda pode pedir hoje: ${restam}.</p>`,
  });
}

/** Autorização e textos, na tela do responsável. Aparece enquanto houver o que autorizar, retirar ou ler. */
function iaHtml(db, s, estId, ligada) {
  const autorizada = autorizouIa(db, estId);
  const lista = problemasDoEstudante(db, estId, 20);
  if (!ligada && !autorizada && !lista.length) return '';
  const textos = lista.map((x) => `<li>${x.precisa_de_adulto ? '<strong>Leia com atenção.</strong> ' : ''}${esc(x.criado_em.slice(0, 10))} · ${esc(x.habilidade)}<br>${esc(x.problema)}${x.resposta ? `<br>Resposta esperada: ${esc(x.resposta)}` : ''}${x.avaliacao && !x.precisa_de_adulto ? `<br>Comentário da IA: ${esc(x.avaliacao.o_que_ficou_bom)} ${esc(x.avaliacao.o_que_melhorar)}` : ''}</li>`).join('');
  return `<h2>Avaliação por inteligência artificial</h2><p class="aviso">${esc(TEXTO_CONSENTIMENTO_IA)}</p>
<form method="post" action="/responsavel/estudante/${esc(estId)}/ia"><input type="hidden" name="csrf" value="${esc(s.csrf)}"><p><label><input type="checkbox" name="autorizo" value="1"${autorizada ? ' checked' : ''}> Li e autorizo</label></p><button>Salvar</button></form>
<h3>Problemas criados</h3>${textos ? `<ul>${textos}</ul>` : '<p>Nenhum ainda.</p>'}`;
}

function itemHtml(item, h, contexto, t, nPistas, repetido, s, apresentacao, completa = false) {
  const it = itemParaEstudante(item, { apresentacao, descricaoCompleta: completa });
  const figura = it.figura_html || '';
  const pistas = item.pistas.slice(0, nPistas).map((p) => `<li>${esc(p)}</li>`).join('');
  const resposta = it.tipo === 'escolha'
    ? `<fieldset><legend>Escolha uma resposta</legend>${it.opcoes.map((o) => `<p><label><input type="radio" name="opcao" value="${esc(o.id)}" required> ${esc(o.texto)}</label></p>`).join('')}</fieldset>`
    : `<p><label>Sua resposta (um número) <input name="valor" inputmode="decimal" autocomplete="off" required size="8"></label></p>`;
  const oculto = `<input type="hidden" name="csrf" value="${esc(s.csrf)}"><input type="hidden" name="tentativa_id" value="${esc(t)}">`;
  return pagina({
    titulo: `${ROTULO_CONTEXTO[contexto]} · ${h.codigo_oficial}`, trilha: [{ nome: 'Início', href: '/' }, { nome: 'Meu espaço', href: '/aluno' }, { nome: h.codigo_oficial }],
    corpo: `${repetido ? '<p class="aviso">Os itens novos acabaram; este já apareceu antes. O curso precisa de mais itens.</p>' : ''}
<p><strong>${esc(it.enunciado)}</strong></p>${figura}
<form method="post" action="/atividade/responder">${oculto}${resposta}<button>Responder</button></form>
<h2 id="pistas">Pistas</h2><p>Usar pista é permitido, mas a resposta passa a contar como prática, não como prova de que você já sabe.</p>
<ol aria-live="polite">${pistas}</ol>
${nPistas < it.total_pistas ? `<form method="post" action="/atividade/pista">${oculto}<button>Pedir uma pista (${nPistas}/${it.total_pistas})</button></form>` : '<p>Você já viu todas as pistas deste item.</p>'}`,
  });
}

function feedbackHtml(item, out, contexto, s) {
  const e = out.estado;
  const prox = `<p><a class="cartao" href="/atividade/${esc(item.habilidade)}?contexto=${esc(contexto)}"><strong>Próximo item</strong></a></p><p><a href="/aluno">Voltar ao meu espaço</a></p>`;
  return pagina({
    titulo: out.correta ? 'Resposta certa' : 'Ainda não foi desta vez', trilha: [{ nome: 'Início', href: '/' }, { nome: 'Meu espaço', href: '/aluno' }, { nome: item.habilidade }],
    corpo: `<p role="status"><strong>${out.correta ? 'Você acertou.' : 'Resposta incorreta.'}</strong>${out.pistas_usadas ? ` Você usou ${out.pistas_usadas} pista(s); esta resposta conta como prática.` : ''}</p>
${out.correta ? '' : `<p>Tipo de engano: ${esc(rotuloErro(out.erro))}.</p>`}<h2>Como pensar</h2><p>${out.explicacao ? esc(out.explicacao) : 'Esta questão foi retirada para revisão.'}</p>
<p>Seu estado em ${esc(item.habilidade)}: ${estadoHtml(e)}. ${esc(e.motivo)}.</p>${out.repetida ? '<p class="aviso">Esta resposta já tinha sido registrada.</p>' : ''}${prox}`,
  });
}

function painelHtml(db, p, s, estId, iaLigada = false) {
  const nome = db.prepare('SELECT nome_exibicao FROM contas WHERE id = ?').get(estId).nome_exibicao;
  const resumo = Object.entries(p.resumo).map(([k, n]) => `<li>${esc(ESTADOS[k])}: ${n}</li>`).join('');
  const comp = p.componentes.map((c) => `<section><h2>${esc(c.componente)}</h2>${c.series.map((sr) => `<h3>Série do conteúdo: ${esc(sr.serie)}</h3><table><thead><tr><th>Habilidade</th><th>Estado</th><th>Evidências</th><th>Por quê</th></tr></thead><tbody>${sr.habilidades.map((h) => `<tr><td><strong>${esc(h.habilidade)}</strong><br>${esc(h.texto.slice(0, 90))}</td><td>${esc(h.rotulo)}</td><td>${esc(evidenciaHtml(h.evidencias))}</td><td>${esc(h.motivo)}</td></tr>`).join('')}</tbody></table>`).join('')}</section>`).join('');
  const hist = p.componentes.flatMap((c) => c.series.flatMap((sr) => sr.habilidades)).filter((h) => h.historico.length)
    .map((h) => `<details><summary>${esc(h.habilidade)}: ${h.historico.length} tentativa(s) recente(s)</summary><ul>${h.historico.map((t) => `<li>${esc(t.ocorrido_em.slice(0, 16).replace('T', ' '))} · ${esc(t.contexto || t.tipo)} · ${t.resultado === 'correta' ? 'certa' : 'errada'}${t.pistas_usadas ? ` · com ${t.pistas_usadas} pista(s)` : ''}${t.transferencia ? ' · situação nova' : ''}${t.descricao_completa === 1 ? ' · com descrição completa da figura' : ''}${t.erro && t.resultado === 'incorreta' ? ` · ${esc(rotuloErro(t.erro))}` : ''}</li>`).join('')}</ul></details>`).join('');
  const m = p.contexto.matricula;
  return pagina({
    titulo: `Progresso de ${nome}`, trilha: [{ nome: 'Início', href: '/' }, { nome: 'Responsável', href: '/responsavel' }, { nome }],
    corpo: `<p>${m ? `Matriculado no <strong>${esc(m.rotulo)}</strong>.` : ''} Percursos ativos: ${p.contexto.percursos.length ? p.contexto.percursos.map((x) => `${esc(ROTULO_TIPO[x.tipo])} em ${esc(x.componente)} (${esc(x.serie_conteudo)})`).join('; ') : 'nenhum'}.</p>
${jornadaHtml(jornada(db, estId))}
<h2>Resumo por habilidade</h2><ul>${resumo}</ul>${comp}
<h2>Lacunas</h2>${p.lacunas.length ? `<ul>${p.lacunas.map((l) => `<li><strong>${esc(l.habilidade)}</strong>: ${esc(l.estado)}. ${esc(l.motivo)}.</li>`).join('')}</ul>` : '<p>Nenhuma lacuna com evidência suficiente.</p>'}
<h2>Retenção e revisões</h2>${p.retencao.length ? `<ul>${p.retencao.map((x) => `<li>${esc(x.habilidade)}: próxima revisão em ${esc(x.proxima_revisao.slice(0, 10))}</li>`).join('')}</ul>` : '<p>Sem revisões agendadas.</p>'}
<h2>Próximos passos</h2>${p.proximos_passos.length ? `<ul>${p.proximos_passos.map((x) => `<li>${esc(ROTULO_TIPO[x.tipo])}: ${esc(x.habilidade)}. ${esc(x.motivo)}</li>`).join('')}</ul>` : '<p>Sem sugestões.</p>'}
<h2>Enganos mais frequentes</h2>${p.erros_frequentes.length ? `<ul>${p.erros_frequentes.map((x) => `<li>${esc(x.habilidade)}: ${esc(x.erro)} (${x.vezes}x)</li>`).join('')}</ul>` : '<p>Nenhum registrado.</p>'}
<h2>Histórico de tentativas</h2>${hist || '<p>Sem tentativas.</p>'}
<h2>Como calculamos</h2><ul>${p.como_calculamos.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>
<p class="aviso">${esc(p.aviso_conteudo)}</p>
<p><a href="/responsavel/estudante/${esc(estId)}/exportar">Exportar os dados deste estudante (JSON)</a></p>
<h2>Conta do estudante</h2>
<form method="post" action="/responsavel/estudante/${esc(estId)}/senha"><input type="hidden" name="csrf" value="${esc(s.csrf)}"><p><label>Nova senha (8 caracteres ou mais) <input name="nova_senha" type="password" minlength="8" autocomplete="new-password" required></label></p><button>Trocar senha</button></form>
<h2>Acessibilidade</h2><p>As figuras do curso têm uma descrição curta, que não revela contagens. A descrição completa diz o que cada figura mostra, com números: ela permite que quem não enxerga a figura resolva o item, mas entrega a resposta de todos os itens com figura (contagem, reta, blocos, comparação). As respostas dadas com ela ligada ficam marcadas no histórico e na exportação. Sem ela, quem não enxerga a figura precisa de mediação de um adulto.</p>
<form method="post" action="/responsavel/estudante/${esc(estId)}/acessibilidade"><input type="hidden" name="csrf" value="${esc(s.csrf)}"><p><label><input type="checkbox" name="descricao_completa" value="1"${db.prepare('SELECT descricao_completa d FROM contas WHERE id = ?').get(estId).d === 1 ? ' checked' : ''}> Mostrar a descrição completa das figuras</label></p><button>Salvar</button></form>
${professoresHtml(db, s, estId)}
${iaHtml(db, s, estId, iaLigada)}
<h2>Excluir dados</h2><p>Apaga a conta, as respostas, os percursos e as revisões deste estudante. Não dá para desfazer. Exporte antes, se quiser guardar uma cópia.</p>
<form method="post" action="/responsavel/estudante/${esc(estId)}/excluir"><input type="hidden" name="csrf" value="${esc(s.csrf)}"><p><label>Para confirmar, digite EXCLUIR <input name="confirmo" autocomplete="off" required></label></p><button>Excluir definitivamente</button></form>${logout(s)}`,
  });
}
