/* =====================================================================
 * Villela Academy — SPA do painel (aluno/produtor/afiliado/admin).
 * Servido em /academy/app.js e inicializado por bootAcademy() no shell
 * (paginas.js). Fala com /academy/api. Sem build, JS clássico.
 * FASE 2: biblioteca+player do aluno, builder do produtor, moderação.
 * ===================================================================== */
(function () {
  'use strict';
  var ME = null;
  function esc(t) { return String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'); }
  function brl(c) { return 'R$ ' + (Number(c || 0) / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2 }); }
  function dt(t) { return t ? String(t).slice(0, 10).split('-').reverse().join('/') : '—'; }
  function centavos(v) { return Math.round(Number(String(v).replace(',', '.') || 0) * 100); }
  function el(id) { return document.getElementById(id); }
  function val(id) { var e = el(id); return e ? e.value : ''; }
  // erro de ação: escreve na caixa .erro E rola até ela — a mensagem que explica
  // por que o botão não fez nada (ex.: falta aula para enviar à revisão) costumava
  // ficar fora da tela e o produtor achava que o sistema estava quebrado.
  function falha(id, e) {
    var alvo = el(id);
    if (!alvo) return alert(e.message);
    alvo.classList.remove('ok');
    alvo.textContent = e.message;
    if (alvo.scrollIntoView) alvo.scrollIntoView({ block: 'center' });
  }
  // mesmo elemento .erro reusado para confirmar sucesso (fica verde, não vermelho)
  function okMsg(id, texto) {
    var alvo = el(id);
    if (!alvo) return;
    alvo.classList.add('ok');
    alvo.textContent = texto;
  }

  // ABA ABERTA DURANTE UM DEPLOY: toda resposta da API traz a versão da tela que o servidor está servindo
  // (cabeçalho X-Academy-Tela); a página sabe a versão com que foi carregada (window.ACADEMY_TELA). Diferentes →
  // um aviso discreto, com o botão "Atualizar". NUNCA recarrega sozinha: o aluno pode estar no meio de uma prova
  // ou com um texto em edição — quem decide a hora é ele.
  var avisouVersao = false;
  function conferirVersao(r) {
    try {
      var nova = r && r.headers && r.headers.get('X-Academy-Tela'), minha = window.ACADEMY_TELA;
      if (!nova || !minha || nova === minha || avisouVersao) return;
      avisouVersao = true;
      var a = document.createElement('div');
      a.id = 'ac-versao'; a.setAttribute('role', 'status');
      a.style.cssText = 'position:fixed;left:50%;top:10px;transform:translateX(-50%);z-index:9500;max-width:calc(100% - 24px);background:#1B2A4A;color:#fff;border-radius:99px;padding:8px 8px 8px 16px;font:500 .86rem Inter,sans-serif;box-shadow:0 10px 30px rgba(16,24,40,.3);display:flex;gap:10px;align-items:center';
      a.innerHTML = '<span>Há uma versão nova desta tela.</span>' +
        '<button type="button" id="ac-versao-ir" style="border:0;border-radius:99px;padding:6px 14px;background:#D97706;color:#fff;font:600 .84rem Inter,sans-serif;cursor:pointer">Atualizar</button>' +
        '<button type="button" id="ac-versao-x" aria-label="Fechar o aviso de versão nova" style="border:0;background:none;color:#fff;font-size:1.1rem;cursor:pointer;padding:0 8px">×</button>';
      document.body.appendChild(a);
      el('ac-versao-ir').onclick = function () {
        // no meio de uma prova, ou com algo ainda por salvar, o aluno confirma antes
        if (document.body.classList.contains('es-em-prova') && !window.confirm('Você está no meio de uma prova. As respostas já salvas ficam guardadas e a prova continua de onde parou. Atualizar agora?')) return;
        location.reload();
      };
      el('ac-versao-x').onclick = function () { if (a.parentNode) a.parentNode.removeChild(a); };
    } catch (e) { /* aviso é cortesia */ }
  }
  // SEQ cresce a cada troca de aba: leitura que volta depois de o usuário já
  // ter mudado de aba não pinta por cima da aba nova.
  var SEQ = 0;
  // IA paga (carteira-ia.js): quando o servidor responde 402 com um orçamento, o usuário
  // vê o valor e decide; aceito, a MESMA chamada é refeita levando o valor no cabeçalho
  // X-IA-Aceite. É aqui, e não em cada tela, para nenhuma função de IA ficar sem a pergunta.
  function api(m, p, b, aceite) {
    var meu = SEQ, CI = window.AcademyCarteiraUI, cab = { 'Content-Type': 'application/json' };
    var teto = aceite || (CI ? CI.aceiteGuardado() : 0);
    if (teto) cab['X-IA-Aceite'] = String(teto);
    return fetch('/academy/api' + p, { method: m, headers: cab, body: b ? JSON.stringify(b) : undefined })
      .then(function (r) { conferirVersao(r); return r.json().then(function (d) {
        if (r.status === 402 && d && d.orcamento_milesimos && CI && !aceite) {
          return CI.pedir(d).then(function (ok) {
            if (!ok) throw new Error(d.motivo === 'saldo_insuficiente' ? 'Sem saldo de IA para esta ação — nada foi cobrado.' : 'Ação cancelada — nada foi cobrado.');
            return api(m, p, b, d.orcamento_milesimos);
          });
        }
        // o erro leva o código e o corpo da resposta: quem trata um caso (ex.: 409 de duas abas, com o texto que está
        // no servidor — app-estudo.js › salvarSozinho) lê `e.status` e `e.dados`; para os demais nada muda
        if (!r.ok) { var falhou = new Error(d && d.erro || ('erro ' + r.status)); falhou.status = r.status; falhou.dados = d || null; throw falhou; }
        // houve cobrança nesta chamada: mostra quanto saiu de verdade
        if (CI && teto && m !== 'GET' && /\/(tutor|ia|lab|ferramentas|pedidos)\b/.test(p) && !/\/ia\/carteira/.test(p)) setTimeout(CI.depois, 300);
        return d;
      }); })
      .then(function (d) { return (m === 'GET' && meu !== SEQ) ? new Promise(function () {}) : d; });
  }
  var root = function () { return el('app'); };
  var view = function () { return el('c'); };
  function setView(html) { var v = view(); if (v) v.innerHTML = html; }

  // ROTA — o endereço diz onde o usuário está (#/aluno, #/curso/<id>, #/curso/<id>/estude/<percurso>/<aba>…).
  // Sem isso, F5 e o botão Voltar devolviam à primeira tela e o aluno tinha de achar a aula de novo.
  // Enquanto uma rota está sendo APLICADA ninguém grava: reabrir a tela não pode empilhar histórico.
  var ROTA = { aplicando: false };
  function rotaAtual() {
    var h = String(location.hash || '');
    if (h.indexOf('#/') !== 0) return [];
    try { return h.slice(2).split('/').map(decodeURIComponent).filter(function (x) { return x !== ''; }); } catch (e) { return []; }
  }
  // "VOLTAR PARA ONDE ESTAVA, SEMPRE" (auditoria de 11/10/2026): cada passo do histórico leva um ESTADO — a rolagem
  // em que o aluno deixou aquela tela (`y`) e o que a tela quiser lembrar (`es`: disciplinas abertas, de onde veio).
  // O estado mora no próprio histórico do navegador (history.state): sobrevive ao F5 e ao Voltar, e não usa
  // localStorage. A rolagem é gravada no passo ATUAL no instante em que se sai dele para um passo novo.
  function copia(o) { var n = {}, k; for (k in (o || {})) if (Object.prototype.hasOwnProperty.call(o, k)) n[k] = o[k]; return n; }
  function rolagemAgora() { try { return (document.scrollingElement || document.documentElement).scrollTop || 0; } catch (e) { return 0; } }
  function guardarNoPasso(dados) {
    try { var st = copia(history.state), k; for (k in dados) st[k] = dados[k]; history.replaceState(st, '', location.href); } catch (e) { /* sem histórico, só não guarda o lugar */ }
  }
  function gravarRota(partes, substituir, estado) {
    if (ROTA.aplicando) return;
    var h = '#/' + partes.map(function (x) { return encodeURIComponent(String(x)); }).join('/');
    if (h === location.hash) { if (estado) guardarNoPasso(estado); return; } // mesmo endereço: só atualiza o que a tela lembra
    if (!substituir) guardarNoPasso({ y: rolagemAgora() });
    try { history[substituir ? 'replaceState' : 'pushState'](estado || null, '', h); } catch (e) { /* sem histórico, só não guarda o lugar */ }
  }
  // Uma tela que NÃO muda o endereço (as portas da barra do curso: Largada, Simulações, Lab, material, audiobook…)
  // entra no histórico como um passo a mais no MESMO endereço: o Voltar do navegador devolve ao passo de baixo,
  // que tem o endereço e a rolagem de onde o aluno saiu — e não a um passo antes dele.
  function empilhar(estado) {
    try {
      var y = rolagemAgora(), st = copia(history.state), k;
      guardarNoPasso({ y: y });
      st.y = y; for (k in (estado || {})) st[k] = estado[k];
      history.pushState(st, '', location.href);
      return true;
    } catch (e) { return false; }
  }
  // `sobrepostos`: telas por cima da página (aula interativa, mapa que se desenha) que empilharam um passo só para o
  // Voltar fechá-las. Enquanto houver uma, o Voltar é DELAS: o painel não remonta a página — qualquer que seja a
  // ordem em que o navegador avisa os ouvintes.
  // A ROLAGEM é reposta pela própria tela SÓ no Estude (ele carrega e depois rola). Nas outras telas do painel
  // (produtor, afiliado, biblioteca, conta) quem repõe é o navegador — com o modo manual valendo para o painel
  // inteiro, o Voltar passava a abrir essas telas sempre no topo. O Estude liga ao abrir e desliga ao sair.
  function rolagemManual(sim) { try { if ('scrollRestoration' in history) history.scrollRestoration = sim ? 'manual' : 'auto'; } catch (e) { /* navegador sem o recurso */ } }
  window.AcademyRota = { ler: rotaAtual, gravar: gravarRota, guardar: guardarNoPasso, empilhar: empilhar, estado: function () { return copia(history.state); }, sobrepostos: 0, rolagemManual: rolagemManual };
  // o endereço é do Estude (F5 ou link direto): a rolagem já nasce manual, antes de o navegador tentar repor
  if (/\/estude\//.test(String(location.hash || ''))) rolagemManual(true);
  function esqueleto() {
    return '<div class="vx-skel vx-skel--linha"></div><div class="vx-skel vx-skel--linha"></div>' +
      '<div class="vx-skel vx-skel--bloco"></div>';
  }
  function erroBox(e) {
    setView('<div class="vx-alerta vx-alerta--danger" role="alert">' +
      '<span class="vx-alerta-ico" aria-hidden="true">⚠️</span>' +
      '<div><b>Não foi possível carregar esta tela</b>' +
      '<p class="vx-mb0">' + esc(e && e.message ? e.message : 'Erro inesperado.') + '</p>' +
      '<button class="vx-btn vx-btn--sec vx-btn--sm" id="ac-retry" style="margin-top:8px">Tentar novamente</button></div></div>');
    var b = el('ac-retry');
    if (b) b.onclick = function () { irPara(ABA); };
  }

  var STATUS_PERFIL = { em_analise: '⏳ em análise', aprovado: '✅ aprovado', rejeitado: '❌ rejeitado', suspenso: '⚠️ suspenso', bloqueado: '🚫 bloqueado' };
  var STATUS_PRODUTO = { rascunho: '📝 rascunho', em_revisao: '⏳ em revisão', aprovado: '✅ aprovado', rejeitado: '❌ rejeitado', publicado: '🟢 publicado', pausado: '⏸️ pausado', suspenso: '⚠️ suspenso', removido: '🗑️ removido' };
  var TIPOS_PROD = { curso: '🎓 Curso', ebook: '📖 E-book', pdf: '📄 PDF', audio: '🎧 Áudio', pacote: '📦 Pacote', mentoria: '🧭 Mentoria', clube: '🔁 Clube' };
  var STATUS_ASSINATURA = { pendente: '⏳ aguardando pagamento', ativa: '🟢 ativa', pausada: '⚠️ pausada (pagamento)', cancelada: '🚫 cancelada' };
  var barra = function (pct) {
    return '<div style="background:#E2E6EC;border-radius:8px;height:10px;overflow:hidden"><div style="background:#D97706;height:10px;width:' + (pct || 0) + '%"></div></div>';
  };

  // ---------------- login / cadastro / boot ----------------
  function bootAcademy() {
    // F5 com tela sobreposta ou com uma porta do Estude aberta: o passo do topo é o da tela que não volta
    try {
      var st0 = history.state;
      if (!bootAcademy.pulou && st0 && (st0.esSobreposto || st0.porta)) { bootAcademy.pulou = true; pularPassoFantasma(); }
    } catch (e) { /* sem histórico */ }
    api('GET', '/me').then(render).catch(function () {
      (location.hash === '#cadastro' ? renderCadastro : renderLogin)();
    });
  }
  // Login e cadastro não recarregam a página: avisa o widget de comunicados (botão Ajuda e post-it de
  // dicas), que ao abrir como visitante não desenhou nada. Sem isto ele só aparecia minutos depois.
  function entrou() {
    try { window.dispatchEvent(new CustomEvent('vs:sessao')); } catch (e) { /* sem o widget, nada a fazer */ }
    bootAcademy();
  }
  // painel de valor ao lado do formulário: quem abre esta tela pode ser um lead
  // que ainda não comprou — a entrada é a primeira impressão da escola.
  function vitrineEntrada() {
    var itens = [
      'Aulas em vídeo com material para baixar e usar no trabalho',
      'Seu progresso salvo, do celular ao computador',
      'Certificado da Villela Academy',
      'Acesso de 1 ano ao que você comprar',
    ];
    var tick = '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M9 16.2 4.8 12l-1.4 1.4L9 19 21 7l-1.4-1.4z"/></svg>';
    return '<div class="vitrine"><p class="al-rotulo" style="color:var(--al-ouro)">Villela Academy</p>' +
      '<h3>Formação que cabe na sua semana.</h3>' +
      '<p>A escola online do Grupo Villela Stay: método, material de trabalho e certificado.</p>' +
      '<ul>' + itens.map(function (x) { return '<li>' + tick + '<span>' + esc(x) + '</span></li>'; }).join('') + '</ul>' +
      '<p style="margin:24px 0 0"><a href="/academy/marketplace" style="color:var(--al-ouro);font-weight:600;text-decoration:none">Ver os cursos disponíveis →</a></p></div>';
  }

  function renderLogin() {
    root().innerHTML = '<div class="al"><div class="al-entrar">' + vitrineEntrada() +
      '<div class="form"><h3>Entrar na sua conta</h3>' +
      '<p class="al-sub">Seus cursos, o progresso e os materiais continuam exatamente onde você parou.</p>' +
      '<label for="em">E-mail</label>' +
      '<input id="em" type="email" autocomplete="username" autocapitalize="off" spellcheck="false">' +
      '<label for="sn">Senha</label>' +
      '<input id="sn" type="password" autocomplete="current-password">' +
      '<div id="fa-box" style="display:none"><label for="fa-cod">Código do app autenticador (2FA)</label>' +
      '<input id="fa-cod" inputmode="numeric" autocomplete="one-time-code"></div>' +
      '<button class="al-bt" id="b-entrar">Entrar</button><p id="msg" class="erro" role="alert"></p>' +
      '<p class="troca">Novo por aqui? <a href="#cadastro" id="b-cad">Crie sua conta grátis</a><br>' +
      '<a href="#" id="b-esqueci" style="color:var(--al-tinta3)">Esqueci minha senha</a></p></div></div></div>';
    el('b-entrar').onclick = function () {
      el('msg').textContent = '';
      var corpo = { email: val('em'), senha: val('sn') };
      if (val('fa-cod')) corpo.codigo = val('fa-cod');
      fetch('/academy/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) })
        .then(function (r) { return r.json().then(function (d) { if (!r.ok) { var e = new Error(d.erro || 'erro'); e.precisa_2fa = d.precisa_2fa; throw e; } }); })
        .then(entrou)
        .catch(function (e) { if (e.precisa_2fa) el('fa-box').style.display = ''; el('msg').textContent = e.message; });
    };
    el('b-cad').onclick = function (e) { e.preventDefault(); renderCadastro(); };
    el('b-esqueci').onclick = function (e) {
      e.preventDefault();
      var em = prompt('Qual o seu e-mail de cadastro?', val('em'));
      if (!em) return;
      api('POST', '/senha/esquecer', { email: em })
        .then(function () { alert('Se este e-mail tiver conta, o link de redefinição chega em instantes.'); })
        .catch(function (er) { alert(er.message); });
    };
  }
  function renderCadastro() {
    var caixa = function (id, txt) {
      return '<label style="display:flex;gap:9px;align-items:flex-start;margin:14px 0 0;font-weight:400;color:var(--al-tinta2)">' +
        '<input type="checkbox" id="' + id + '" style="width:auto;margin:3px 0 0"><span>' + txt + '</span></label>';
    };
    root().innerHTML = '<div class="al"><div class="al-entrar">' + vitrineEntrada() +
      '<div class="form"><h3>Criar a sua conta</h3>' +
      '<p class="al-sub">É grátis: você só paga quando comprar um curso.</p>' +
      '<label for="nm">Seu nome *</label><input id="nm" autocomplete="name">' +
      '<label for="em">E-mail *</label><input id="em" type="email" autocomplete="email" autocapitalize="off" spellcheck="false">' +
      '<label for="sn">Senha * <span class="al-fino">(8 caracteres ou mais)</span></label><input id="sn" type="password" autocomplete="new-password">' +
      '<label for="tl">Telefone/WhatsApp</label><input id="tl" autocomplete="tel">' +
      caixa('tm', 'Li e aceito os <a href="/academy/termos" target="_blank">Termos</a> e a <a href="/academy/privacidade" target="_blank">Política de Privacidade</a> *') +
      caixa('mk', 'Quero receber novidades por e-mail/WhatsApp') +
      '<button class="al-bt" id="b-criar">Criar conta grátis</button><p id="msg" class="erro" role="alert"></p>' +
      '<p class="troca">Já tem conta? <a href="#" id="b-log">Entrar</a></p></div></div></div>';
    el('b-criar').onclick = function () {
      el('msg').textContent = '';
      api('POST', '/signup', { nome: val('nm'), email: val('em'), senha: val('sn'), telefone: val('tl'), aceite_termos: el('tm').checked, marketing: el('mk').checked })
        .then(entrou).catch(function (e) { el('msg').textContent = e.message; });
    };
    el('b-log').onclick = function (e) { e.preventDefault(); renderLogin(); };
  }
  // SAIR também esvazia o que o aparelho guardou para o modo offline (o cache do service worker): em aparelho
  // compartilhado, a próxima pessoa não pode abrir o app sem rede e ver a tela de quem saiu.
  function limparCacheDoAparelho() {
    try { if (navigator.serviceWorker && navigator.serviceWorker.controller) navigator.serviceWorker.controller.postMessage({ tipo: 'limpar-cache' }); } catch (e) { /* sem service worker */ }
    try {
      if (!window.caches) return Promise.resolve();
      return caches.keys().then(function (ks) { return Promise.all(ks.filter(function (k) { return k.indexOf('villela-pwa-academy-') === 0; }).map(function (k) { return caches.delete(k); })); }).catch(function () {});
    } catch (e) { return Promise.resolve(); }
  }
  function sair() { api('POST', '/logout').catch(function () {}).then(limparCacheDoAparelho).then(function () { location.hash = ''; location.reload(); }); }

  // ---------------- shell autenticado ----------------
  // [id, grupo do menu, ícone, rótulo, view] — o papel do usuário decide quais entram
  var ABA = 'aluno';
  var MAPA_VIEWS = {};
  var ORDEM_GRUPOS = ['Aprender', 'Vender', 'Administração', 'Conta'];
  var NAV_COLAPSADA = (function () { try { return localStorage.getItem('vx-nav') === 'colapsada'; } catch (_) { return false; } })();

  function tabsDoUsuario(me) {
    var papeis = me.papeis_ativos || [];
    var tabs = [['aluno', 'Aprender', '🎓', 'Meus cursos', vAluno]];
    // ecossistema do aluno: trilhas, bibliotecas por formato, lives e comunidade (app-ecossistema.js)
    tabs.push(['trilhas', 'Aprender', '🧭', 'Trilhas', function () { var e = eco(); e && e.trilhas(); }]);
    tabs.push(['express', 'Aprender', '⚡', 'Villela Express', function () { var e = eco(); e && e.express(); }]);
    tabs.push(['faca', 'Aprender', '🛠️', 'Faça comigo', function () { var e = eco(); e && e.facaComigo(); }]);
    tabs.push(['lives', 'Aprender', '📡', 'Lives', function () { var e = eco(); e && e.lives(); }]);
    tabs.push(['comunidade', 'Aprender', '💬', 'Comunidade', function () { var e = eco(); e && e.comunidade(); }]);
    if (papeis.indexOf('produtor') >= 0) tabs.push(['produtor', 'Vender', '🎬', 'Produtor', vProdutor]);
    if (papeis.indexOf('afiliado') >= 0) tabs.push(['afiliado', 'Vender', '🤝', 'Afiliado', vAfiliado]);
    if (papeis.indexOf('admin') >= 0) tabs.push(['admin', 'Administração', '🛠️', 'Admin', vAdmin]);
    tabs.push(['conta', 'Conta', '👤', 'Conta e pagamentos', vConta]);
    return tabs;
  }
  function montarNav(me) {
    var tabs = tabsDoUsuario(me), html = '';
    ORDEM_GRUPOS.forEach(function (g) {
      var doGrupo = tabs.filter(function (t) { return t[1] === g; });
      if (!doGrupo.length) return;
      html += '<div class="vx-nav-grupo">' + esc(g) + '</div>';
      doGrupo.forEach(function (t) {
        html += '<button type="button" class="vx-nav-item" data-nav="' + t[0] + '" title="' + esc(t[3]) + '"' +
          (ABA === t[0] ? ' aria-current="page"' : '') + '>' +
          '<span class="vx-nav-ico" aria-hidden="true">' + t[2] + '</span>' +
          '<span class="vx-nav-rot">' + esc(t[3]) + '</span></button>';
      });
    });
    html += '<hr class="vx-sep" style="margin:8px 4px">' +
      '<button type="button" class="vx-nav-item vx-nav-toggle" data-colapsar="1" aria-label="' +
      (NAV_COLAPSADA ? 'Expandir menu' : 'Recolher menu') + '">' +
      '<span class="vx-nav-ico" aria-hidden="true">' + (NAV_COLAPSADA ? '»' : '«') + '</span>' +
      '<span class="vx-nav-rot">Recolher menu</span></button>';
    return html;
  }
  function ligarNav(me) {
    Array.prototype.forEach.call(document.querySelectorAll('#ac-nav [data-nav]'), function (b) {
      b.onclick = function () { irPara(b.getAttribute('data-nav')); };
    });
    var t = document.querySelector('#ac-nav [data-colapsar]');
    if (t) t.onclick = function () { alternarNav(me); };
  }
  function alternarNav(me) {
    NAV_COLAPSADA = !NAV_COLAPSADA;
    try { localStorage.setItem('vx-nav', NAV_COLAPSADA ? 'colapsada' : 'aberta'); } catch (_) {}
    var a = el('ac-app'); if (a) a.setAttribute('data-nav', NAV_COLAPSADA ? 'colapsada' : 'aberta');
    var nav = el('ac-nav'); if (nav) { nav.innerHTML = montarNav(me); ligarNav(me); }
  }
  function ctxDaAba() {
    var achado = null;
    tabsDoUsuario(ME).forEach(function (t) { if (t[0] === ABA) achado = t; });
    return achado || ['aluno', 'Aprender', '🎓', 'Meus cursos', vAluno];
  }
  function pintarCabecalho() {
    var c = ctxDaAba(), h = el('ac-head');
    if (!h) return;
    h.innerHTML = '<div class="vx-crumb"><span>Villela Academy</span>' +
      '<span aria-hidden="true">›</span><span>' + esc(c[1]) + '</span></div>' +
      '<h1>' + c[2] + ' ' + esc(c[3]) + '</h1>';
  }
  function irPara(id, semVista) {
    ABA = MAPA_VIEWS[id] ? id : 'aluno';
    SEQ++;
    // Trocar de aba sai do curso: o post-it de dicas volta a só sortear as gerais.
    try {
      if (document.documentElement.hasAttribute('data-vs-curso')) {
        document.documentElement.removeAttribute('data-vs-curso');
        window.dispatchEvent(new CustomEvent('vs:contexto'));
      }
    } catch (e) { /* sem o widget, nada a fazer */ }
    Array.prototype.forEach.call(document.querySelectorAll('#ac-nav [data-nav]'), function (b) {
      if (b.getAttribute('data-nav') === ABA) b.setAttribute('aria-current', 'page');
      else b.removeAttribute('aria-current');
    });
    pintarCabecalho();
    // sair do Estude por aqui (menu do painel) também desliga o relógio da prova, o microfone e a marca "em prova"
    if (!semVista && window.AcademyEstudeSair) { try { window.AcademyEstudeSair(); } catch (e) { /* o Estude não estava aberto */ } }
    setView(esqueleto());
    if (semVista) return; // quem chamou vai pôr a própria tela (ex.: reabrir um curso pela rota)
    gravarRota([ABA], !rotaAtual().length);
    (MAPA_VIEWS[ABA] || vAluno)();
  }
  // Reabre a tela que o endereço descreve. Devolve false se o endereço não diz nada que se reconheça.
  function aplicarRota() {
    var r = rotaAtual();
    if (!r.length) return false;
    try { document.documentElement.style.overflow = ''; } catch (e) { /* leitor de tela cheia que ficou para trás */ }
    ROTA.aplicando = true;
    try {
      if (r[0] === 'curso' && r[1]) {
        var a = aluno();
        if (!a) return false;
        irPara('aluno', true);
        // o estado do passo (rolagem e o que o Estude lembrava) vai junto: é o que devolve o aluno ao MESMO lugar
        var st = history.state || {};
        a.curso(r[1], r[2] === 'aula' && r[3] ? r[3] : undefined, r[2] === 'estude' && r[3] ? { estude: { slug: r[3], aba: r[4] || 'hoje', arg: r[5] || '', extra: r[6] || '', y: Number(st.y) || 0, es: st.es || null, pelaRota: true } } : null);
        return true;
      }
      if (MAPA_VIEWS[r[0]]) { ROTA.aplicando = false; irPara(r[0]); return true; }
      return false;
    } finally { ROTA.aplicando = false; }
  }
  // PASSO FANTASMA: uma tela sobreposta (aula animada, mapa) empilha um passo no MESMO endereço só para o Voltar
  // fechá-la. Depois de fechada — ou de um F5 —, esse passo continua no histórico: o Avançar caía nele e a página
  // era remontada (um quiz pela metade se perdia), e o F5 deixava um Voltar que "não fazia nada". Agora o passo
  // fantasma é PULADO: volta-se ao passo de baixo, sem remontar nada.
  var pulandoPasso = false;
  function pularPassoFantasma() { pulandoPasso = true; try { history.back(); } catch (e) { pulandoPasso = false; } }
  window.addEventListener('popstate', function () {
    if (pulandoPasso) { pulandoPasso = false; return; } // chegou ao passo de baixo: a tela já é a dele
    if (window.AcademyRota.sobrepostos > 0) return; // o Voltar é da tela sobreposta (ela se fecha; a página fica como está)
    if (history.state && history.state.esSobreposto) return pularPassoFantasma(); // o Avançar caiu no passo de uma tela que já fechou
    if (!ME || !el('c')) return;
    if (aplicarRota()) return;
    ROTA.aplicando = true;
    try { irPara('aluno'); } finally { ROTA.aplicando = false; }
  });

  function render(me) {
    ME = me;
    if (window.AcademyCarteiraUI) window.AcademyCarteiraUI.iniciar({ api: api, esc: esc, irParaConta: function () { irPara('conta'); } });
    var papeis = me.papeis_ativos || [];
    var tabs = tabsDoUsuario(me);
    MAPA_VIEWS = {};
    tabs.forEach(function (t) { MAPA_VIEWS[t[0]] = t[4]; });
    ABA = 'aluno';
    var bannerVerif = me.usuario.email_verificado ? '' :
      '<div class="vx-alerta vx-alerta--warn"><span class="vx-alerta-ico" aria-hidden="true">📧</span>' +
      '<div><b>Confirme seu e-mail</b><p class="vx-mb0">É por ele que chegam os avisos de compra e de acesso. ' +
      '<a href="#" id="b-reenv">Reenviar link</a> <span id="rv-msg"></span></p></div></div>';
    root().innerHTML =
      '<div class="vx-app" id="ac-app" data-nav="' + (NAV_COLAPSADA ? 'colapsada' : 'aberta') + '">' +
        '<nav class="vx-nav" id="ac-nav" aria-label="Seções do painel">' + montarNav(me) + '</nav>' +
        '<div class="vx-main">' +
          '<div class="vx-page-head">' +
            '<div id="ac-head"></div>' +
            '<div class="vx-acoes">' +
              papeis.map(function (p) { return '<span class="vx-badge">' + esc(p) + '</span>'; }).join('') +
              '<button class="vx-btn vx-btn--ghost vx-btn--sm" id="b-sino" title="Notificações">🔔<span id="sino-n" class="vx-badge vx-badge--accent" style="display:none;margin-left:6px"></span></button>' +
              '<button class="vx-btn vx-btn--sec vx-btn--sm" id="pwa-btn" style="display:none" title="Instalar a Villela Academy como app no celular">📲 Instalar app</button>' +
              '<button class="vx-btn vx-btn--sec vx-btn--sm" id="push-btn" style="display:none" title="Receber avisos no celular">🔔 Avisos</button>' +
              '<button class="vx-btn vx-btn--ghost vx-btn--sm" id="b-sair">Sair</button>' +
            '</div>' +
          '</div>' +
          '<p class="vx-hint">Conectado como ' + esc(me.usuario.nome) + ' · ' + esc(me.usuario.email) + '</p>' +
          bannerVerif + '<div id="sino-box" style="display:none"></div>' +
          '<div id="c"></div>' +
        '</div>' +
      '</div>';
    el('b-sair').onclick = function (e) { e.preventDefault(); sair(); };
    if (el('b-reenv')) el('b-reenv').onclick = function (e) {
      e.preventDefault();
      api('POST', '/me/reenviar-verificacao').then(function () { el('rv-msg').textContent = '✅ enviado!'; }).catch(function (er) { el('rv-msg').textContent = er.message; });
    };
    // sininho (F8)
    api('GET', '/notificacoes').then(function (d) {
      if (d.nao_lidas > 0) { var b = el('sino-n'); b.style.display = ''; b.textContent = d.nao_lidas; }
      el('b-sino').onclick = function (e) {
        e.preventDefault();
        var box = el('sino-box');
        if (box.style.display !== 'none') { box.style.display = 'none'; return; }
        box.style.display = '';
        box.innerHTML = d.itens.length
          ? d.itens.map(function (n) {
            return '<div class="lin"' + (n.lida ? ' style="opacity:.6"' : '') + '><b>' + esc(n.titulo) + '</b><br><span class="sub" style="text-align:left;margin:0">' + esc(n.texto) + ' · ' + dt(n.criado_em) + '</span></div>';
          }).join('')
          : '<p class="sub" style="text-align:left">Nenhuma notificação.</p>';
        if (d.nao_lidas > 0) api('POST', '/notificacoes/lidas').then(function () { el('sino-n').style.display = 'none'; d.nao_lidas = 0; }).catch(function () {});
      };
    }).catch(function () {});
    ligarNav(me);
    pintarBotaoPush();
    pintarBotaoInstalar();
    if (!aplicarRota()) irPara(ABA);
  }

  // ---- instalar como app (PWA) — prompt no Android/Chrome, instrução no iPhone ----
  var PWA_EVT = null; // beforeinstallprompt pode disparar antes do render()
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); PWA_EVT = e; pintarBotaoInstalar(); });
  function emModoApp() { return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true; }
  function ehIOS() { return /iphone|ipad|ipod/i.test(navigator.userAgent); }
  function pintarBotaoInstalar() {
    var btn = el('pwa-btn');
    if (!btn) return;
    if (emModoApp()) { btn.style.display = 'none'; return; }
    if (PWA_EVT || ehIOS()) { btn.style.display = ''; btn.onclick = instalarApp; }
  }
  function instalarApp() {
    if (PWA_EVT) {
      PWA_EVT.prompt();
      PWA_EVT.userChoice
        .then(function (r) { if (r && r.outcome === 'accepted') { PWA_EVT = null; pintarBotaoInstalar(); } })
        .catch(function () {});
      return;
    }
    alert('Para instalar no iPhone:\n1. Toque em Compartilhar (o quadrado com a seta ↑)\n2. Escolha "Adicionar à Tela de Início"');
  }

  // ---- notificações push do painel (PWA) — espelham o sininho no celular ----
  function pushOk() { return ('serviceWorker' in navigator) && ('PushManager' in window) && ('Notification' in window); }
  function b64ParaU8(b) {
    var pad = '='.repeat((4 - b.length % 4) % 4);
    var s = (b + pad).replace(/-/g, '+').replace(/_/g, '/');
    var raw = atob(s); var a = new Uint8Array(raw.length);
    for (var i = 0; i < raw.length; i++) a[i] = raw.charCodeAt(i);
    return a;
  }
  function pushAssinado() {
    return navigator.serviceWorker.ready
      .then(function (reg) { return reg.pushManager.getSubscription(); })
      .catch(function () { return null; });
  }
  function pintarBotaoPush() {
    var btn = el('push-btn');
    if (!btn || !pushOk()) return;
    pushAssinado().then(function (sub) {
      btn.style.display = '';
      btn.textContent = sub ? '🔔 Avisos ✓' : '🔔 Avisos';
      btn.title = sub ? 'Notificações ativadas — toque para desativar' : 'Receber os avisos do sininho no celular';
      btn.onclick = alternarPush;
    });
  }
  function alternarPush() {
    pushAssinado().then(function (sub) {
      if (sub) {
        return api('POST', '/push/unsubscribe', { endpoint: sub.endpoint })
          .catch(function () {})
          .then(function () { return sub.unsubscribe(); });
      }
      return api('GET', '/push/chave').then(function (d) {
        if (!d.publicKey) { alert('As notificações ainda não estão disponíveis. Tente mais tarde.'); return; }
        return Notification.requestPermission().then(function (perm) {
          if (perm !== 'granted') { alert('Permissão negada. Libere as notificações deste site nas configurações do navegador.'); return; }
          return navigator.serviceWorker.ready.then(function (reg) {
            return reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ParaU8(d.publicKey) });
          }).then(function (nova) { return api('POST', '/push/subscribe', { subscription: nova.toJSON() }); });
        });
      });
    }).catch(function (e) { alert(e.message); }).then(pintarBotaoPush);
  }

  // ================= ALUNO: biblioteca + estúdio de aula =================
  // A experiência do aluno (biblioteca, player, grade do curso, materiais e
  // recomendações) vive em app-aluno.js — é a tela mais trabalhada do painel e
  // ficaria ilegível misturada com produtor/afiliado/admin. Aqui ficam só as
  // dependências que ela recebe e os dois pontos de entrada.
  var ALUNO = null;
  var ECO = null;
  function eco() {
    if (!ECO && window.AcademyEcossistema) {
      ECO = window.AcademyEcossistema({
        api: api, esc: esc, el: el, brl: brl, setView: setView, erroBox: erroBox,
        // abre o estúdio do curso já na aula (ou na primeira pendente)
        abrirAula: function (pid, lid) { var a = aluno(); if (!a) return; irPara('aluno'); a.curso(pid, lid || undefined); },
      });
    }
    if (!ECO) setView('<div class="aviso">Não consegui carregar esta área. Atualize a página.</div>');
    return ECO;
  }
  function aluno() {
    if (!ALUNO) {
      if (!window.AcademyAluno) return null;
      ALUNO = window.AcademyAluno({
        api: api, esc: esc, el: el, brl: brl, setView: setView, erroBox: erroBox,
        okMsg: okMsg, falha: falha, me: function () { return ME; },
        TIPOS_PROD: TIPOS_PROD, STATUS_ASSINATURA: STATUS_ASSINATURA,
        // o convite para virar produtor/afiliado é do painel, não da biblioteca:
        // entra depois que a biblioteca pinta, sem que o módulo do aluno o conheça.
        aoMontarBiblioteca: function () {
          var raiz = document.querySelector('.al');
          if (!raiz) return;
          var cx = document.createElement('div');
          cx.style.marginTop = '30px';
          cx.innerHTML = cartaoVireProdutorAfiliado();
          raiz.appendChild(cx);
          ligarOnboarding();
        },
      });
    }
    return ALUNO;
  }
  function vAluno() {
    var a = aluno();
    if (a) a.biblioteca();
    else setView('<div class="aviso">Não consegui carregar a área do aluno. Atualize a página.</div>');
  }
  function vCurso(pid, aulaId) { var a = aluno(); if (a) a.curso(pid, aulaId); }

  // convite para virar produtor/afiliado — aparece no fim da biblioteca do aluno
  function cartaoVireProdutorAfiliado() {
    var pp = ME.perfil_produtor, pa = ME.perfil_afiliado;
    var estado = function (perfil, aba) {
      return '<p class="al-sub">Cadastro: <b>' + (STATUS_PERFIL[perfil.status] || esc(perfil.status)) + '</b>' +
        (perfil.status === 'aprovado' ? ' — use a aba ' + aba + '.' : ' — você será avisado quando a análise terminar.') + '</p>';
    };
    var h = '<div class="al-secao"><h3>Também dá para ensinar e indicar</h3></div>';
    h += secaoHTML('video', 'Vender na Academy', 'publique cursos, e-books e mentorias',
      pp ? estado(pp, '🎬 Produtor')
        : '<p class="al-sub" style="margin-bottom:8px">Você cria, a plataforma cuida de página de venda, pagamento e área de membros. ' +
          'Publicar é grátis: a comissão só existe quando há venda.</p>' +
          '<div class="pr-campos">' +
          '<div><label>Nome público / marca *</label><input id="pp-nome"></div>' +
          '<div><label>CPF ou CNPJ</label><input id="pp-doc"></div>' +
          '<div><label>Site ou rede social</label><input id="pp-site"></div>' +
          '<div><label>O que você ensina?</label><input id="pp-bio"></div></div>',
      pp ? '' : '<button class="al-bt" id="b-prod">Quero ser produtor</button><span id="pp-msg" class="erro"></span>');
    h += secaoHTML('pessoas', 'Divulgar e ganhar comissão', 'links rastreáveis, comissão por venda',
      pa ? estado(pa, '🤝 Afiliado')
        : '<p class="al-sub" style="margin-bottom:8px">Indique os cursos com o seu link e receba por cada venda aprovada.</p>' +
          '<div class="pr-campos">' +
          '<div><label>Nome público *</label><input id="pa-nome"></div>' +
          '<div><label>Onde você divulga?</label><input id="pa-canais" placeholder="Instagram, YouTube, lista..."></div></div>',
      pa ? '' : '<button class="al-bt" id="b-afil">Quero ser afiliado</button><span id="pa-msg" class="erro"></span>');
    return h;
  }
  function ligarOnboarding() {
    if (el('b-prod')) el('b-prod').onclick = function () {
      api('POST', '/tornar-se-produtor', { nome_publico: val('pp-nome'), documento: val('pp-doc'), site: val('pp-site'), bio: val('pp-bio') })
        .then(bootAcademy).catch(function (e) { el('pp-msg').textContent = e.message; });
    };
    if (el('b-afil')) el('b-afil').onclick = function () {
      api('POST', '/tornar-se-afiliado', { nome_publico: val('pa-nome'), canais: val('pa-canais') })
        .then(bootAcademy).catch(function (e) { el('pa-msg').textContent = e.message; });
    };
  }

  // ================= PRODUTOR: produtos + builder + alunos =================
  // ícones do painel do produtor (o módulo do aluno tem os dele; aqui só o que se usa)
  var PR_ICO = {
    caixa: 'M20 6h-2.2a3 3 0 0 0-4.8-3.4L12 3.4l-1-.8A3 3 0 0 0 6.2 6H4a1 1 0 0 0-1 1v3h18V7a1 1 0 0 0-1-1zM11 20v-8H4v7a1 1 0 0 0 1 1zm2 0h6a1 1 0 0 0 1-1v-7h-7z',
    globo: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm6.9 6h-2.9a15.6 15.6 0 0 0-1.4-3.6A8 8 0 0 1 18.9 8zM12 4c.8 1.2 1.4 2.5 1.8 4h-3.6c.4-1.5 1-2.8 1.8-4zM4.3 14a8 8 0 0 1 0-4h3.3a16.5 16.5 0 0 0 0 4zm.8 2h2.9c.3 1.3.8 2.5 1.4 3.6A8 8 0 0 1 5.1 16zm2.9-8H5.1a8 8 0 0 1 4.3-3.6C8.8 5.5 8.3 6.7 8 8zM12 20c-.8-1.2-1.4-2.5-1.8-4h3.6c-.4 1.5-1 2.8-1.8 4zm2.2-6H9.8a14.7 14.7 0 0 1 0-4h4.4a14.7 14.7 0 0 1 0 4zm.4 5.6c.6-1.1 1.1-2.3 1.4-3.6h2.9a8 8 0 0 1-4.3 3.6zM16.4 14a16.5 16.5 0 0 0 0-4h3.3a8 8 0 0 1 0 4z',
    pessoas: 'M16 11c1.7 0 3-1.3 3-3s-1.3-3-3-3-3 1.3-3 3 1.3 3 3 3zm-8 0c1.7 0 3-1.3 3-3S9.7 5 8 5 5 6.3 5 8s1.3 3 3 3zm0 2c-2.3 0-7 1.2-7 3.5V19h14v-2.5C15 14.2 10.3 13 8 13zm8 0c-.3 0-.6 0-1 .1 1.2.8 2 1.9 2 3.4V19h6v-2.5c0-2.3-4.7-3.5-7-3.5z',
    dinheiro: 'M12 1v2.2c-2.3.2-4 1.6-4 3.6 0 2.4 2.1 3.2 4.5 3.8 2.2.5 2.9 1 2.9 1.9 0 .8-.8 1.6-2.4 1.6-1.8 0-2.6-.8-2.7-1.9H7.8c.1 2.2 1.7 3.5 4.2 3.8V18h2v-2c2.4-.3 4-1.7 4-3.7 0-2.6-2.4-3.4-4.6-4-2-.5-2.8-1-2.8-1.8 0-.8.7-1.5 2.3-1.5 1.7 0 2.4.8 2.4 1.8h2.4c0-1.9-1.4-3.3-3.7-3.6V1z',
    lapis: 'M3 17.2V21h3.8L17.8 10 14 6.2zm17.7-10.4a1 1 0 0 0 0-1.4l-2.1-2.1a1 1 0 0 0-1.4 0L15.1 5.1 18.9 9z',
    blocos: 'M3 3h8v8H3zm10 0h8v5h-8zM3 13h8v8H3zm10 3h8v5h-8zm0-6h8v4h-8z',
    video: 'M17 10.5V7a1 1 0 0 0-1-1H4a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-3.5l4 4v-11z',
    imagem: 'M21 19V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2zM8.9 13.1l2 2.4 3-3.9 3.9 5.2H6z',
    loja: 'M20 4H4v2h16zm1 10v-2l-1-5H4l-1 5v2h1v6h10v-6h4v6h2v-6zM6 18v-4h6v4z',
    robo: 'M20 9V7a2 2 0 0 0-2-2h-3V3h-2v2H9a2 2 0 0 0-2 2v2a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-6a2 2 0 0 0-2-2zm-9 7H9v-2h2zm4 0h-2v-2h2zm-6-7V7h8v2z',
    mais: 'M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6z',
    pessoa: 'M12 12a5 5 0 1 0 0-10 5 5 0 0 0 0 10zm0 2c-3.3 0-10 1.7-10 5v3h20v-3c0-3.3-6.7-5-10-5z',
    recibo: 'M19 2H5a1 1 0 0 0-1 1v19l3-2 2 2 2-2 2 2 2-2 3 2V3a1 1 0 0 0-1-1zM8 7h8v2H8zm0 4h8v2H8zm0 4h5v2H8z',
    chapeu2: 'M12 3 1 9l11 6 9-4.9V17h2V9zM5 13.2V17c0 1.7 3.1 3 7 3s7-1.3 7-3v-3.8l-7 3.8z',
    escudo2: 'M12 1 3 5v6c0 5.5 3.8 10.7 9 12 5.2-1.3 9-6.5 9-12V5zm0 19c-3.7-1.2-7-5.5-7-9V6.3l7-3.1 7 3.1V11c0 3.5-3.3 7.8-7 9z',
    chave: 'M12.6 10A5.5 5.5 0 1 0 7 15.5c.6 0 1.2-.1 1.7-.3l1.8 1.8H13v2h2v2h4v-4l-6.4-6.4zM6.5 12a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3z',
    suporte: 'M12 2a9 9 0 0 0-9 9v5a3 3 0 0 0 3 3h2v-8H5v-.2A7 7 0 0 1 19 11v.2h-3v8h2a3 3 0 0 0 3-3v-5a9 9 0 0 0-9-9z',
  };
  function prIco(n, tam) {
    return '<svg viewBox="0 0 24 24" width="' + (tam || 18) + '" height="' + (tam || 18) + '" fill="currentColor" aria-hidden="true"><path d="' + PR_ICO[n] + '"/></svg>';
  }
  // seção do painel: cabeçalho com ícone, dica opcional e rodapé de ação
  function secaoHTML(ico, titulo, dica, corpo, rodape) {
    return '<div class="pr-sec"><header>' + prIco(ico) + '<h3>' + titulo + '</h3>' +
      (dica ? '<span class="dica">' + dica + '</span>' : '') + '</header>' +
      '<div class="in">' + corpo + '</div>' +
      (rodape ? '<div class="pr-rodape">' + rodape + '</div>' : '') + '</div>';
  }

  function cicloProduto(p) {
    return p.tipo==='clube' ? (p.slug==='villela-concursos-anual' ? '/ano' : '/mês') : '';
  }
  function precoDoProdutor(p) {
    var promo = p.preco_promo_centavos && p.preco_promo_centavos < p.preco_centavos;
    var valor = promo ? p.preco_promo_centavos : p.preco_centavos;
    return (promo ? '<s style="font-size:.78em;font-weight:400;opacity:.8">'+brl(p.preco_centavos)+'</s> ' : '') +
      (valor ? '<strong>'+brl(valor)+cicloProduto(p)+'</strong>' : 'Grátis');
  }
  function prCapa(p) { return p.capa_media_id ? 'background-image:url(/academy/api/media/' + esc(p.capa_media_id) + ')' : ''; }
  function prStatus(p) {
    var rot = { rascunho: 'rascunho', em_revisao: 'em revisão', aprovado: 'aprovado', publicado: 'publicado', pausado: 'pausado', rejeitado: 'rejeitado', suspenso: 'suspenso', removido: 'removido', excluido: 'excluído' };
    return '<span class="pr-st ' + esc(p.status) + '">' + esc(rot[p.status] || p.status) + '</span>';
  }

  function vProdutor() {
    document.body.classList.remove('aluno-amplo');
    Promise.all([api('GET', '/produtor/dashboard'), api('GET', '/produtor/produtos')]).then(function (rs) {
      var db = rs[0].dashboard, lp = rs[1];
      var kpi = function (ico, rot, valor, nota, destaque) {
        return '<div class="pr-kpi' + (destaque ? ' destaque' : '') + '"><span class="rot">' + prIco(ico, 16) + ' ' + rot + '</span>' +
          '<b>' + valor + '</b><span class="nota">' + nota + '</span></div>';
      };
      var h = '<div class="al">' +
        '<div class="al-topo"><p class="al-sub">' + (lp.produtos.length ? lp.produtos.length + ' produto' + (lp.produtos.length > 1 ? 's' : '') + ' no catálogo' : 'comece publicando o primeiro produto') + '</p>' +
        '<button class="al-bt" id="b-novo">' + prIco('mais', 17) + ' Novo produto</button></div>' +
        '<div class="pr-kpis">' +
          kpi('caixa', 'Produtos', db.produtos, db.produtos ? 'no seu catálogo' : 'crie o primeiro') +
          kpi('globo', 'Publicados', db.publicados, db.publicados ? 'à venda no marketplace' : 'nenhum à venda ainda') +
          kpi('pessoas', 'Alunos', db.alunos, 'com acesso aos seus cursos') +
          kpi('dinheiro', 'Líquido no mês', brl(db.vendas_mes_centavos), 'já descontada a comissão', true) +
        '</div>' +
        '<div class="pr-sec" id="pr-novo-box" style="display:none"><header>' + prIco('mais') + '<h3>Novo produto</h3>' +
          '<span class="dica">nasce em rascunho — nada fica público</span></header><div class="in">' +
          '<div class="pr-campos"><div><label>Título</label>' +
          '<input id="np-titulo" placeholder="Ex.: Contratos na Prática"></div>' +
          '<div><label>Tipo</label><select id="np-tipo">' +
            Object.keys(TIPOS_PROD).map(function (x) { return '<option value="' + x + '">' + TIPOS_PROD[x] + '</option>'; }).join('') +
          '</select></div></div></div>' +
          '<div class="pr-rodape"><button class="al-bt" id="b-np">Criar rascunho</button>' +
          '<button class="al-bt fan" id="b-np-cancela">Cancelar</button><span id="np-msg" class="erro"></span></div></div>';

      h += lp.produtos.length
        ? AcademyBusca.html(lp.produtos.map(function (p) { return { id: p.id, titulo: p.titulo }; })) +
          '<div class="al-grade">' + lp.produtos.map(function (p) {
            return '<div class="pr-prod" data-bc-id="' + esc(p.id) + '" data-bc-nome="' + esc(AcademyBusca.semAcento(p.titulo)) + '"><div class="capa" style="' + prCapa(p) + '">' +
              (p.capa_media_id ? '' : prIco('imagem', 34)) + '</div>' +
              '<div class="corpo"><div class="linha">' + prStatus(p) + '<span>' + esc(TIPOS_PROD[p.tipo] || p.tipo) + '</span></div>' +
              '<h4>' + esc(p.titulo) + '</h4>' +
              (p.status === 'rejeitado' && p.motivo_status ? '<p class="al-fino">Motivo: ' + esc(p.motivo_status) + '</p>' : '') +
              '<div class="linha"><span class="preco">' + precoDoProdutor(p) + '</span></div>' +
              '<div class="acoes"><button class="al-bt peq" data-abre="' + p.id + '">' + prIco('lapis', 15) + ' Editar</button>' +
              (p.status === 'publicado' ? '<a class="al-bt peq fan" href="/academy/cursos/' + esc(p.slug) + '" target="_blank" rel="noopener">Ver página</a>' : '') +
              '</div></div></div>';
          }).join('') + '</div>'
        : '<div class="al-vazio">' + prIco('caixa', 32) + '<h3 style="margin:10px 0 6px">Seu catálogo está vazio</h3>' +
          '<p class="al-sub">Crie o primeiro produto: ele nasce em rascunho e só vai ao ar quando você publicar.</p>' +
          '<p style="margin-top:14px"><button class="al-bt" id="b-novo2">' + prIco('mais', 17) + ' Criar o primeiro produto</button></p></div>';

      h += '<div id="pr-quarentena"></div>';
      h += '<div class="al-secao"><h3>Vendas recentes</h3><span class="al-fino">valor cheio e o seu líquido, já sem a comissão</span></div>' +
        '<div class="al-caixa" style="padding:6px 8px"><div id="pd-vendas"><p class="al-sub" style="padding:14px">Carregando…</p></div></div></div>';
      setView(h);
      AcademyBusca.ligar();

      var abrirNovo = function () {
        el('pr-novo-box').style.display = '';
        el('np-titulo').focus();
      };
      el('b-novo').onclick = abrirNovo;
      if (el('b-novo2')) el('b-novo2').onclick = abrirNovo;
      el('b-np-cancela').onclick = function () { el('pr-novo-box').style.display = 'none'; };
      el('b-np').onclick = function () {
        api('POST', '/produtor/produtos', { titulo: val('np-titulo'), tipo: val('np-tipo') })
          .then(function (r) { vProduto(r.produto.id); }).catch(function (e) { falha('np-msg', e); });
      };
      Array.prototype.forEach.call(document.querySelectorAll('[data-abre]'), function (b) {
        b.onclick = function () { vProduto(b.getAttribute('data-abre')); };
      });
      pintarQuarentena();
      api('GET', '/produtor/vendas').then(function (dv) {
        el('pd-vendas').innerHTML = dv.vendas.length
          ? '<table class="pr-tab"><tr><th>Produto</th><th>Comprador</th><th>Valor</th><th>Seu líquido</th><th>Status</th><th>Data</th></tr>' + dv.vendas.map(function (o) {
            return '<tr><td>' + esc(o.produto_titulo) + '</td><td>' + esc(o.comprador_nome) + '</td><td>' + brl(o.valor_centavos) +
              '</td><td><b>' + brl(o.liquido_produtor_centavos) + '</b></td><td>' + (STATUS_PEDIDO[o.status] || esc(o.status)) + '</td><td>' + dt(o.criado_em) + '</td></tr>';
          }).join('') + '</table>'
          : '<p class="al-sub" style="padding:14px">Nenhuma venda ainda. Publique o produto e divulgue a página dele — o link fica no cartão, em “Ver página”.</p>';
      }).catch(function (e) { el('pd-vendas').innerHTML = '<p class="erro">' + esc(e.message) + '</p>'; });
    }).catch(erroBox);
  }

  // ---- QUARENTENA: cursos excluídos, com a data limite de cada um ----
  function pintarQuarentena() {
    api('GET', '/produtor/quarentena').then(function (d) {
      var box = el('pr-quarentena');
      if (!box || !d.produtos.length) return;
      box.innerHTML = secaoHTML('caixa', 'Quarentena (' + d.produtos.length + ')', 'excluídos: fora da vitrine, nada foi apagado',
        '<p class="al-sub" style="margin-bottom:10px">Você tem ' + d.dias + ' dias para restaurar. Depois disso o conteúdo continua guardado, mas só a plataforma restaura.</p>' +
        '<table class="pr-tab"><tr><th>Curso</th><th>Excluído em</th><th>Restaurar até</th><th>Alunos</th><th></th></tr>' +
        d.produtos.map(function (p) {
          return '<tr><td>' + esc(p.titulo) + '</td><td>' + dt(p.excluido_em) + '</td><td><b>' + dt(p.restaurar_ate) + '</b><br><span class="al-fino">' +
            (p.expirado ? 'prazo vencido' : p.excluido_por === 'admin' ? 'excluído pela plataforma' : 'faltam ' + p.dias_restantes + (p.dias_restantes === 1 ? ' dia' : ' dias')) +
            '</span></td><td>' + p.matriculados + '</td><td>' +
            (p.pode_restaurar ? '<button class="al-bt peq" style="white-space:nowrap" data-restaura="' + esc(p.id) + '">♻️ Restaurar</button>' : '<span class="al-fino">fale com o suporte</span>') +
            '</td></tr>';
        }).join('') + '</table><span id="qt-msg" class="erro"></span>');
      Array.prototype.forEach.call(box.querySelectorAll('[data-restaura]'), function (b) {
        b.onclick = function () {
          var id = b.getAttribute('data-restaura');
          var p = d.produtos.filter(function (x) { return x.id === id; })[0];
          if (!window.confirm('Restaurar “' + p.titulo + '”? Ele volta como estava' +
            (p.excluido_status === 'publicado' ? ' — PUBLICADO, ou seja, à venda na vitrine na mesma hora.' : '.'))) return;
          b.disabled = true;
          api('POST', '/produtor/quarentena/' + id + '/restaurar').then(function () { vProdutor(); })
            .catch(function (e) { b.disabled = false; falha('qt-msg', e); });
        };
      });
    }).catch(function (e) { var box = el('pr-quarentena'); if (box) box.innerHTML = '<p class="erro">Quarentena: ' + esc(e.message) + '</p>'; });
  }

  // Qual curso é este: há duplicatas com nome parecido com o do original, e só o título não distingue.
  function fichaExclusao(p, d) {
    var mods = d.estrutura || [], aulas = mods.reduce(function (n, m) { return n + m.aulas.length; }, 0);
    var v = d.vinculos || {};
    var num = function (n, um, varios) { return n + ' ' + (n === 1 ? um : varios); };
    var linha = function (rot, valor) { return '<div><span class="al-fino">' + rot + ':</span> <b>' + valor + '</b></div>'; };
    return (p.status === 'publicado' || p.status === 'pausado'
        ? '<p style="margin:8px 0;color:#B91C1C"><b>ATENÇÃO: este curso está ' + (p.status === 'publicado' ? 'PUBLICADO e à venda' : 'na vitrine (em breve)') +
          '. Se a intenção era apagar uma cópia, confira se é este mesmo.</b></p>' : '') +
      '<div style="margin:8px 0">' + linha('Status', prStatus(p)) +
      linha('Conteúdo', num(mods.length, 'módulo', 'módulos') + ', ' + num(aulas, 'aula', 'aulas')) +
      linha('Alunos matriculados', v.matriculados || 0) + linha('Compras pagas', v.compras || 0) +
      linha('Preço', (p.preco_promo_centavos || p.preco_centavos) ? brl(p.preco_promo_centavos || p.preco_centavos) + cicloProduto(p) : 'Grátis') +
      linha('Criado em', dt(p.criado_em)) + linha('Código', esc(p.id)) + '</div>';
  }

  // ---- EXCLUIR: o alerta diz o que acontece e só libera com o nome digitado ----
  function ligarExclusao(p, v) {
    var abre = el('b-excluir'), cx = el('x-box'), nome = el('x-nome'), ok = el('x-ok');
    var igual = function (t) { return String(t).normalize('NFC').replace(/\s+/g, ' ').trim().toLowerCase(); };
    abre.onclick = function () {
      cx.style.display = '';
      cx.scrollIntoView({ block: 'center' });
      nome.focus();
    };
    el('x-nao').onclick = function () { cx.style.display = 'none'; nome.value = ''; ok.disabled = true; };
    nome.oninput = function () { ok.disabled = igual(nome.value) !== igual(p.titulo); };
    ok.onclick = function () {
      ok.disabled = true;
      api('POST', '/produtor/produtos/' + p.id + '/excluir', { confirmacao: nome.value })
        .then(function () { vProdutor(); })
        .catch(function (e) { ok.disabled = false; falha('x-msg', e); });
    };
  }

  function upload(inputEl) { // lê o <input type=file> e sobe via base64; retorna Promise<media_id>
    return new Promise(function (resolve, reject) {
      var f = inputEl.files && inputEl.files[0];
      if (!f) return reject(new Error('Escolha um arquivo.'));
      if (String(f.type).indexOf('video/') === 0) return resolve(uploadGrande(f)); // vídeo → direto ao bucket
      if (f.size > 10 * 1024 * 1024) return reject(new Error('Arquivo acima de 10 MB (vídeos vão pelo upload direto).'));
      var rd = new FileReader();
      rd.onload = function () {
        var b64 = String(rd.result).split(',')[1] || '';
        api('POST', '/produtor/upload', { nome: f.name, mime: f.type, conteudo_base64: b64 })
          .then(function (r) { resolve(r.id); }).catch(reject);
      };
      rd.onerror = function () { reject(new Error('Falha ao ler o arquivo.')); };
      rd.readAsDataURL(f);
    });
  }
  // F7: vídeo sobe DIRETO ao storage (presigned PUT), sem passar pelo servidor
  function uploadGrande(f) {
    var mediaId;
    return api('POST', '/produtor/upload-grande', { nome: f.name, mime: f.type, tamanho: f.size })
      .then(function (r) {
        mediaId = r.id;
        return fetch(r.upload_url, { method: 'PUT', headers: { 'Content-Type': f.type }, body: f });
      })
      .then(function (r) { if (!r.ok) throw new Error('Falha ao enviar o vídeo ao storage (' + r.status + ').'); })
      .then(function () { return api('POST', '/produtor/upload-grande/' + mediaId + '/confirmar'); })
      .then(function () { return mediaId; });
  }

  // ============ material do curso (prateleira do produto) ============
  // Lista, remove e reordena. Fica em função própria porque a lista se repinta
  // sozinha depois de cada ação — recarregar a tela inteira do produto aqui
  // apagaria a fila de vídeos que o produtor pode ter montado ao lado.
  function pintarMateriaisCurso(pid) {
    var box = el('mc-lista'); if (!box) return;
    api('GET', '/produtor/produtos/' + pid + '/material-curso').then(function (r) {
      var ms = r.materiais || [];
      if (!ms.length) {
        box.innerHTML = '<p class="al-sub">Nenhum material do curso ainda. Caderno, apostila, planilha — o que vale para o curso inteiro entra aqui.</p>';
        return;
      }
      box.innerHTML = '<div class="pr-mats">' + ms.map(function (m, i) {
        // KB abaixo de 1 MB: "0.0 MB" não diz nada sobre um arquivo de 40 KB.
        var mb = !m.tamanho ? '' : m.tamanho >= 1048576 ? (m.tamanho / 1048576).toFixed(1) + ' MB'
          : Math.max(1, Math.round(m.tamanho / 1024)) + ' KB';
        return '<div class="pr-mat"><span class="nm"><b>' + esc(m.nome) + '</b>' +
          (m.descricao ? '<span class="al-sub">' + esc(m.descricao) + '</span>' : '') +
          '<span class="al-sub">' + esc(String(m.mime || '').split('/').pop().toUpperCase()) + (mb ? ' · ' + mb : '') + '</span></span>' +
          '<span class="bts">' +
            (i > 0 ? '<button class="al-bt peq fan mc-sobe" data-i="' + i + '" title="subir">↑</button>' : '') +
            (i < ms.length - 1 ? '<button class="al-bt peq fan mc-desce" data-i="' + i + '" title="descer">↓</button>' : '') +
            '<button class="al-bt peq fan mc-del" data-id="' + esc(m.id) + '" title="remover">✕</button>' +
          '</span></div>';
      }).join('') + '</div>';

      function reordenar(de, para) {
        var ids = ms.map(function (x) { return x.id; });
        ids.splice(para, 0, ids.splice(de, 1)[0]);
        api('POST', '/produtor/produtos/' + pid + '/material-curso/ordem', { ids: ids })
          .then(function () { pintarMateriaisCurso(pid); }).catch(function (e) { falha('mc-msg', e); });
      }
      [].forEach.call(box.querySelectorAll('.mc-sobe'), function (b) {
        b.onclick = function () { var i = Number(b.getAttribute('data-i')); reordenar(i, i - 1); };
      });
      [].forEach.call(box.querySelectorAll('.mc-desce'), function (b) {
        b.onclick = function () { var i = Number(b.getAttribute('data-i')); reordenar(i, i + 1); };
      });
      [].forEach.call(box.querySelectorAll('.mc-del'), function (b) {
        b.onclick = function () {
          // O arquivo some da prateleira do aluno na hora: vale confirmar.
          if (!window.confirm('Tirar este material do curso? O aluno deixa de ver na Biblioteca do curso.')) return;
          api('DELETE', '/produtor/produtos/' + pid + '/material-curso/' + b.getAttribute('data-id'))
            .then(function () { pintarMateriaisCurso(pid); }).catch(function (e) { falha('mc-msg', e); });
        };
      });
    }).catch(function (e) { box.innerHTML = '<p class="erro">' + esc(e.message) + '</p>'; });
  }

  // ============ envio de vídeos em lote (1 arquivo = 1 aula) ============
  // Regra que rege tudo aqui: NADA do que já foi feito se perde por causa de um
  // erro depois. O media_id de um vídeo que já subiu fica guardado no item da
  // fila, então "tentar de novo" retoma da etapa que falhou — não reenvia 80 MB.
  // E um arquivo que falha não derruba os outros da fila.
  var FILA = [];
  var FILA_RODANDO = false;
  var FILA_PID = '';

  function tituloDeArquivo(nome) {
    return String(nome).replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ')
      .replace(/\b1080p\b|\bcaptions?\b|\bwith captions\b/gi, '')
      .replace(/\s{2,}/g, ' ').replace(/[\s—–_-]+$/, '').trim() || 'Aula';
  }
  function tamanhoMB(b) { return (b / 1048576).toFixed(1).replace('.', ',') + ' MB'; }

  function putComProgresso(url, arquivo, aoProgredir) {
    return new Promise(function (ok, err) {
      var x = new XMLHttpRequest();
      x.open('PUT', url);
      x.setRequestHeader('Content-Type', arquivo.type || 'video/mp4');
      x.upload.onprogress = function (e) { if (e.lengthComputable) aoProgredir(Math.round(e.loaded / e.total * 100)); };
      x.onload = function () {
        if (x.status >= 200 && x.status < 300) return ok();
        err(new Error('o storage recusou o arquivo (HTTP ' + x.status + '). O envio pode ser repetido.'));
      };
      x.onerror = function () { err(new Error('a conexão caiu durante o envio — clique em “tentar de novo”.')); };
      x.onabort = function () { err(new Error('envio cancelado.')); };
      x.send(arquivo);
    });
  }

  function pintarFila() {
    var box = el('fv-lista');
    if (!box) return;
    if (!FILA.length) { box.innerHTML = '<p class="sub" style="text-align:left;margin:6px 0 0">Nenhum vídeo na fila.</p>'; return; }
    var rot = { aguardando: '⏳ na fila', enviando: '⬆️ enviando', criando: '🧱 criando a aula', pronto: '✅ aula criada', erro: '⚠️ falhou' };
    box.innerHTML = FILA.map(function (it, i) {
      return '<div class="lin" style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">' +
        '<span style="flex:1;min-width:220px">' +
          '<input class="fv-titulo" data-i="' + i + '" value="' + esc(it.titulo) + '" ' + (it.status === 'pronto' ? 'disabled' : '') + ' style="margin:0">' +
          '<span class="sub" style="text-align:left;margin:2px 0 0;display:block">' + esc(it.arquivo.name) + ' · ' + tamanhoMB(it.arquivo.size) +
          (it.media_id ? ' · <b>vídeo já enviado</b>' : '') + '</span>' +
        '</span>' +
        '<span style="min-width:150px">' + (it.status === 'enviando' ? barra(it.pct) + '<span class="sub" style="text-align:left;margin:0">' + it.pct + '%</span>' : (rot[it.status] || it.status)) + '</span>' +
        '<label style="display:inline;font-weight:400;white-space:nowrap"><input type="checkbox" class="fv-gratis" data-i="' + i + '" ' + (it.gratis ? 'checked' : '') + ' ' + (it.status === 'pronto' ? 'disabled' : '') + ' style="width:auto"> degustação</label> ' +
        (it.status === 'erro' ? '<button class="btn peq" data-fvretry="' + i + '">↻ tentar de novo</button> ' : '') +
        (it.status === 'pronto' || FILA_RODANDO ? '' : '<button class="btn peq secund" data-fvrm="' + i + '">🗑️</button>') +
        (it.erro ? '<div class="erro" style="flex-basis:100%">' + esc(it.erro) + '</div>' : '') +
      '</div>';
    }).join('');
    Array.prototype.forEach.call(box.querySelectorAll('.fv-titulo'), function (inp) {
      inp.oninput = function () { FILA[+inp.getAttribute('data-i')].titulo = inp.value; };
    });
    Array.prototype.forEach.call(box.querySelectorAll('.fv-gratis'), function (c) {
      c.onchange = function () { FILA[+c.getAttribute('data-i')].gratis = c.checked; };
    });
    Array.prototype.forEach.call(box.querySelectorAll('[data-fvrm]'), function (b) {
      b.onclick = function () { FILA.splice(+b.getAttribute('data-fvrm'), 1); pintarFila(); };
    });
    // retry ligado aqui (e não num listener no document) para não empilhar
    // um handler novo a cada re-render da tela do produto
    Array.prototype.forEach.call(box.querySelectorAll('[data-fvretry]'), function (b) {
      b.onclick = function () {
        if (FILA_RODANDO) return;
        var it = FILA[+b.getAttribute('data-fvretry')], sel = el('fv-modulo');
        if (!it) return;
        if (!sel || !sel.value) return falha('fv-msg', new Error('Escolha o módulo antes de tentar de novo.'));
        FILA_RODANDO = true; pintarFila();
        enviarItem(it, FILA_PID, sel.value).then(function () { FILA_RODANDO = false; pintarFila(); });
      };
    });
  }

  function enviarItem(it, pid, modId) {
    it.erro = '';
    var etapa = Promise.resolve();
    if (!it.media_id) { // ainda não subiu: faz iniciar → PUT → confirmar
      it.status = 'enviando'; it.pct = 0; pintarFila();
      var pendente;
      etapa = api('POST', '/produtor/upload-grande', { nome: it.arquivo.name, mime: it.arquivo.type || 'video/mp4', tamanho: it.arquivo.size })
        .then(function (r) {
          pendente = r.id;
          return putComProgresso(r.upload_url, it.arquivo, function (p) { it.pct = p; pintarFila(); });
        })
        .then(function () { return api('POST', '/produtor/upload-grande/' + pendente + '/confirmar'); })
        .then(function () { it.media_id = pendente; it.pct = 100; }); // guardado: retry não reenvia
    }
    return etapa
      .then(function () {
        it.status = 'criando'; pintarFila();
        return api('POST', '/produtor/produtos/' + pid + '/modulos/' + modId + '/aulas',
          { titulo: it.titulo || tituloDeArquivo(it.arquivo.name), tipo: 'video', media_id: it.media_id, gratuita: it.gratis });
      })
      .then(function () { it.status = 'pronto'; pintarFila(); })
      .catch(function (e) { it.status = 'erro'; it.erro = e.message; pintarFila(); });
  }

  function processarFila(pid) {
    if (FILA_RODANDO) return;
    var sel = el('fv-modulo');
    var modId = sel ? sel.value : '';
    if (!modId) return falha('fv-msg', new Error('Escolha (ou crie) o módulo que vai receber as aulas.'));
    var pendentes = FILA.filter(function (i) { return i.status !== 'pronto'; });
    if (!pendentes.length) return falha('fv-msg', new Error('Nada na fila para enviar.'));
    FILA_RODANDO = true; el('fv-msg').textContent = ''; el('fv-enviar').disabled = true; pintarFila();
    var seq = Promise.resolve();
    pendentes.forEach(function (it) { seq = seq.then(function () { return enviarItem(it, pid, modId); }); });
    seq.then(function () {
      FILA_RODANDO = false; el('fv-enviar').disabled = false;
      var falhou = FILA.filter(function (i) { return i.status === 'erro'; }).length;
      var ok = FILA.filter(function (i) { return i.status === 'pronto'; }).length;
      pintarFila();
      if (!falhou) { FILA = []; vProduto(pid); return; } // tudo certo: recarrega já com as aulas
      // com falha, a tela FICA como está — a fila e os vídeos já enviados continuam ali
      falha('fv-msg', new Error(ok + ' aula(s) criada(s), ' + falhou + ' com falha. Nada do que já subiu foi perdido — “tentar de novo” retoma da etapa que falhou, sem reenviar o vídeo.'));
    });
  }

  function addArquivos(lista) {
    var recusados = [];
    Array.prototype.forEach.call(lista, function (f) {
      if (String(f.type).indexOf('video/') !== 0) { recusados.push(f.name); return; }
      FILA.push({ arquivo: f, titulo: tituloDeArquivo(f.name), gratis: false, status: 'aguardando', pct: 0, media_id: '', erro: '' });
    });
    pintarFila();
    if (recusados.length) falha('fv-msg', new Error('Fora da fila (não são vídeo): ' + recusados.join(', ') + '. PDF, imagem e áudio entram pelo “+ Aula” do módulo.'));
  }

  // O que ainda falta para o botão "enviar para revisão" funcionar — dito ANTES do
  // clique, com as mesmas regras do servidor (repo-conteudo: 1 aula; clube: preço + itens).
  function checklistRevisao(p, estrutura) {
    if (['rascunho', 'rejeitado'].indexOf(p.status) < 0) return '';
    var aulas = (estrutura || []).reduce(function (n, m) { return n + m.aulas.length; }, 0);
    var itens = [
      [!!p.titulo, 'Título preenchido'],
      [p.tipo === 'clube' ? (p.preco_centavos > 0) : true, p.tipo === 'clube' ? 'Preço da assinatura maior que zero' : null],
      [aulas > 0, 'Pelo menos 1 aula publicada em um módulo' + (aulas ? ' (você tem ' + aulas + ')' : ' — hoje: nenhuma')],
    ].filter(function (i) { return i[1]; });
    var faltam = itens.filter(function (i) { return !i[0]; }).length;
    return '<div class="aviso" style="' + (faltam ? '' : 'background:#eaf7ef;border-color:#b7e0c4') + '">' +
      '<b>' + (faltam ? '📋 Falta para enviar à revisão:' : '✅ Pronto para enviar à revisão') + '</b>' +
      '<div style="margin-top:6px">' + itens.map(function (i) {
        return '<div>' + (i[0] ? '✅' : '⬜') + ' ' + esc(i[1]) + '</div>';
      }).join('') + '</div>' +
      (faltam ? '' : '<div style="margin-top:6px">Depois de enviar, a plataforma aprova e aí você publica.</div>') + '</div>';
  }

  function vProduto(pid) {
    if (FILA_PID !== pid) { FILA = []; FILA_PID = pid; } // trocou de produto: fila não viaja junto
    api('GET', '/produtor/produtos/' + pid).then(function (d) {
      var p = d.produto;
      var acoes = { rascunho: [['em_revisao', '📤 Enviar para revisão']], rejeitado: [['em_revisao', '📤 Reenviar para revisão']], aprovado: [['publicado', '🟢 Publicar']], publicado: [['pausado', '⏸️ Pausar']], pausado: [['publicado', '🟢 Republicar'], ['rascunho', '🗄️ Retirar da vitrine']] }[p.status] || [];
      var sec = function (ico, titulo, dica, corpo, rodape) {
        return '<div class="pr-sec"><header>' + prIco(ico) + '<h3>' + titulo + '</h3>' +
          (dica ? '<span class="dica">' + dica + '</span>' : '') + '</header>' +
          '<div class="in">' + corpo + '</div>' +
          (rodape ? '<div class="pr-rodape">' + rodape + '</div>' : '') + '</div>';
      };
      var cats = d.categorias || [];
      var minhas = p.categorias && p.categorias.length ? p.categorias : (p.categoria ? [p.categoria] : []);

      var html = '<div class="al">' +
        '<a href="#" class="al-volta" id="b-volta">← seus produtos</a>' +
        '<div class="al-topo"><div><p class="al-rotulo">' + esc(TIPOS_PROD[p.tipo] || p.tipo) + '</p>' +
        '<h2>' + esc(p.titulo) + '</h2>' +
        '<p class="al-sub" style="margin-top:6px">' + prStatus(p) +
        (p.status === 'publicado' ? ' · <a href="/academy/cursos/' + esc(p.slug) + '" target="_blank" rel="noopener">ver a página pública →</a>' : '') + '</p></div>' +
        '<div style="display:flex;gap:9px;flex-wrap:wrap">' +
        acoes.map(function (a) { return '<button class="al-bt" data-st="' + a[0] + '">' + a[1] + '</button>'; }).join('') +
        '<button class="al-bt fan" id="b-excluir" style="color:#B91C1C;border-color:#FCA5A5">🗑️ Excluir ' + (p.tipo === 'curso' ? 'curso' : 'produto') + '</button></div></div>' +
        '<div id="x-box" class="aviso" role="alertdialog" aria-labelledby="x-tit" style="display:none;border:2px solid #DC2626;background:#FEF2F2">' +
          '<b id="x-tit">⚠️ Excluir “' + esc(p.titulo) + '”?</b>' +
          fichaExclusao(p, d) +
          '<p style="margin:8px 0">Ele sai da vitrine, da busca e das suas listas, e fica <b>30 dias em quarentena</b>, onde dá para restaurar. Nada é apagado.' +
          (d.vinculos && d.vinculos.matriculados
            ? ' <b>' + d.vinculos.matriculados + (d.vinculos.matriculados === 1 ? ' aluno matriculado continua' : ' alunos matriculados continuam') + ' com acesso</b>' +
              (d.vinculos.compras ? ' (' + d.vinculos.compras + (d.vinculos.compras === 1 ? ' compra paga' : ' compras pagas') + ')' : '') + '.'
            : ' Ninguém está matriculado.') + '</p>' +
          '<label for="x-nome">Para confirmar, digite o nome: <b>' + esc(p.titulo) + '</b></label>' +
          '<input id="x-nome" autocomplete="off" style="max-width:520px;display:block">' +
          '<div style="display:flex;gap:9px;flex-wrap:wrap;margin-top:8px">' +
            '<button class="al-bt" id="x-ok" style="background:#B91C1C;color:#fff" disabled>Excluir e mandar para a quarentena</button>' +
            '<button class="al-bt fan" id="x-nao">Cancelar</button></div><span id="x-msg" class="erro"></span></div>' +
        (p.status === 'rejeitado' && p.motivo_status ? '<div class="aviso">Motivo da rejeição: ' + esc(p.motivo_status) + '</div>' : '') +
        checklistRevisao(p, d.estrutura);

      // ---- identidade ----
      html += sec('lapis', 'Identidade', '* = exigido para enviar à revisão',
        '<div class="pr-campos">' +
          '<div class="largo"><label>Título *</label><input id="e-titulo" value="' + esc(p.titulo) + '"></div>' +
          '<div class="largo"><label>Subtítulo</label><input id="e-sub" value="' + esc(p.subtitulo) + '">' +
            '<p class="pr-ajuda">Uma linha que completa o título — aparece abaixo dele na página de venda.</p></div>' +
          '<div class="largo"><label>Áreas (o aluno te acha por elas — pode marcar mais de uma)</label>' +
            '<div class="pr-areas" id="e-areas">' +
            cats.map(function (c) {
              return '<button type="button" class="pr-chip' + (minhas.indexOf(c.slug) >= 0 ? ' on' : '') + '" data-cat="' + esc(c.slug) + '">' + esc(c.rotulo) + '</button>';
            }).join('') +
            '<button type="button" class="pr-chip nova" id="b-cat-nova">+ nova área</button></div>' +
            '<div id="e-cat-nova-box" style="display:none;margin:6px 0 10px;display:none">' +
              '<div style="display:flex;gap:8px;flex-wrap:wrap"><input id="e-cat-nova" placeholder="Nome da área (ex.: Fotografia)" maxlength="40" style="max-width:280px">' +
              '<button class="al-bt peq" id="b-cat-criar">Criar e marcar</button></div>' +
              '<p class="pr-ajuda">Ela vale já no seu produto. No filtro público do marketplace aparece quando tiver produto publicado.</p></div></div>' +
          '<div class="largo"><label>Descrição curta (é o texto do cartão na vitrine)</label>' +
            '<input id="e-curta" value="' + esc(p.descricao_curta) + '"></div>' +
          '<div class="largo"><label>Descrição longa</label><textarea id="e-longa" rows="5">' + esc(p.descricao_longa) + '</textarea></div>' +
        '</div>',
        '<button class="al-bt" id="b-salvar">Salvar alterações</button><span id="e-msg" class="erro"></span>');

      // ---- preço ----
      html += sec('dinheiro', 'Preço e afiliados', p.tipo === 'clube' ? 'Assinatura com renovação automática' : '0,00 publica como gratuito',
        '<div class="pr-campos">' +
          '<div><label for="e-preco">Preço de tabela (R$)' + cicloProduto(p) + '</label>' +
            '<input id="e-preco" value="' + (p.preco_centavos / 100).toFixed(2).replace('.', ',') + '">' +
            (p.preco_promo_centavos && p.preco_promo_centavos < p.preco_centavos ?
              '<p class="pr-ajuda"><strong>Preço promocional na vitrine</strong><br>'+precoDoProdutor(p)+'</p>' : '') + '</div>' +
          '<div><label>Comissão do afiliado (%)</label><input id="e-afpct" value="' + (p.afiliado_pct == null ? '' : p.afiliado_pct) + '">' +
            '<p class="pr-ajuda">Vazio = padrão da plataforma. 0 = este produto não aceita afiliados.</p></div>' +
        '</div>',
        '<button class="al-bt" id="b-salvar2">Salvar alterações</button><span class="al-fino">a plataforma cobra 8,9% + R$ 1 por venda aprovada</span>');

      // ---- conteúdo: módulos e aulas ----
      var builder = '<div id="builder">' + d.estrutura.map(function (mo) {
        return '<div class="pr-mod"><div class="cab">' + prIco('blocos', 16) + '<span>' + esc(mo.titulo) + '</span>' +
          '<span class="qt">' + mo.aulas.length + (mo.aulas.length === 1 ? ' conteúdo' : ' conteúdos') + '</span>' +
          '<button class="al-bt peq fan" data-delmod="' + mo.id + '">remover</button></div>' +
          mo.aulas.map(function (a) {
            return '<div class="item">' + (a.gratuita ? '🎁' : prIco('video', 15)) + '<span>' + esc(a.titulo) + '</span>' +
              '<span class="tipo">' + esc(a.tipo) + (a.materiais.length ? ' · ' + a.materiais.length + (a.materiais.length > 1 ? ' materiais' : ' material') : '') + '</span>' +
              '<span class="dir"><button class="al-bt peq fan" data-delaula="' + a.id + '">remover</button></span></div>';
          }).join('') +
          '<div class="pr-nova-aula">' +
          '<input class="na-titulo" data-mod="' + mo.id + '" placeholder="Título do novo conteúdo" style="max-width:260px"> ' +
          '<select class="na-tipo" data-mod="' + mo.id + '" style="max-width:120px">' + d.tipos_aula.map(function (x) { return '<option>' + x + '</option>'; }).join('') + '</select> ' +
          '<input class="na-url" data-mod="' + mo.id + '" placeholder="URL (vídeo/link)" style="max-width:200px"> ' +
          '<input class="na-file" data-mod="' + mo.id + '" type="file" style="max-width:200px"> ' +
          '<label style="display:inline-flex;align-items:center;gap:6px;font-weight:500;margin:0"><input class="na-gratis" data-mod="' + mo.id + '" type="checkbox" style="width:auto;margin:0"> degustação</label> ' +
          '<button class="al-bt peq" data-addaula="' + mo.id + '">+ Conteúdo</button></div></div>';
      }).join('') + '</div>' +
        '<div style="display:flex;gap:9px;flex-wrap:wrap;align-items:center;margin-top:12px">' +
        '<input id="nm-titulo" placeholder="Título da nova aula (ex.: Aula 03 — Prompts)" style="max-width:320px;margin:0"> ' +
        '<button class="al-bt peq" id="b-addmod">+ Aula</button> <span id="bl-msg" class="erro"></span></div>';
      html += sec('blocos', 'Conteúdo', 'cada aula é um bloco; dentro dela entram vídeo, PDF e materiais', builder);

      // ---- material do CURSO (a prateleira que não é de nenhuma aula) ----
      // Fica ANTES do envio de vídeos porque é a pergunta mais comum de quem
      // acabou de montar o curso: "onde ponho o caderno/apostila que vale para
      // tudo?". Antes disto a resposta era pendurar na aula 1 — e sumir para
      // quem estivesse em qualquer outra.
      html += sec('caixa', 'Material do curso',
        'vale para o curso inteiro e aparece na Biblioteca do curso do aluno, fora das aulas · arquivo grande vai direto ao storage',
        '<div id="mc-lista"><p class="al-sub">Carregando…</p></div>' +
        '<div class="pr-linha" style="margin-top:12px;display:flex;gap:9px;flex-wrap:wrap;align-items:center">' +
          '<input type="file" id="mc-file" style="max-width:300px;margin:0">' +
          '<input id="mc-nome" placeholder="Nome que o aluno vê (ex.: Caderno visual (PDF))" style="max-width:320px;margin:0">' +
        '</div>' +
        '<input id="mc-desc" placeholder="Descrição (opcional) — para que serve, o que tem dentro" style="margin-top:9px">' +
        '<div style="display:flex;gap:9px;align-items:center;margin-top:10px">' +
          '<button class="al-bt peq" id="mc-add">+ Publicar material</button>' +
          '<span id="mc-msg" class="erro"></span></div>',
        '<span class="al-sub">Republicar com o MESMO nome troca o arquivo (versão nova), em vez de deixar duas cópias.</span>');

      // ---- envio de vídeos em lote ----
      html += sec('video', 'Enviar vídeos', 'cada arquivo vira um conteúdo da aula escolhida',
        '<label>Aula que vai receber os vídeos *</label>' +
        '<div style="display:flex;gap:9px;flex-wrap:wrap;align-items:center">' +
        '<select id="fv-modulo" style="max-width:320px;margin:0">' +
          (d.estrutura.length ? d.estrutura.map(function (mo) { return '<option value="' + mo.id + '">' + esc(mo.titulo) + '</option>'; }).join('')
                              : '<option value="">— crie uma aula primeiro —</option>') +
        '</select>' +
        '<input id="fv-novomod" placeholder="ou o nome de uma aula nova" style="max-width:260px;margin:0"> ' +
        '<button class="al-bt peq fan" id="fv-criamod">+ criar</button></div>' +
        '<div id="fv-drop" class="pr-drop">' + prIco('video', 30) +
          '<b style="display:block;margin-top:6px">Arraste os vídeos aqui</b>' +
          '<span class="al-fino">ou clique para escolher — pode selecionar vários. MP4 ou WebM, até 2 GB cada.<br>' +
          'O título vem do nome do arquivo e dá para editar antes de enviar.</span>' +
          '<input id="fv-file" type="file" accept="video/mp4,video/webm" multiple style="display:none"></div>' +
        '<div id="fv-lista" style="margin-top:10px"></div><span id="fv-msg" class="erro"></span>',
        '<button class="al-bt" id="fv-enviar">Enviar a fila</button>' +
        '<span class="al-fino">vídeo já enviado não sobe duas vezes — dá para tentar de novo sem medo</span>');

      if (p.tipo === 'clube') {
        html += sec('caixa', 'Produtos incluídos no clube', '', '<div id="cl-box"><p class="al-sub">Carregando…</p></div>');
      }

      // ---- capa ----
      html += sec('imagem', 'Capa', '16:9 — jpg, png ou webp, até 10 MB',
        (p.capa_media_id
          ? '<img src="/academy/api/media/' + p.capa_media_id + '" alt="Capa do produto" style="width:100%;max-width:340px;aspect-ratio:16/9;object-fit:cover;border-radius:12px;display:block;margin-bottom:12px">'
          : '<p class="al-sub" style="margin-bottom:10px">Sem capa. É ela que aparece no cartão da vitrine e quando alguém compartilha o link.</p>') +
        '<div style="display:flex;gap:9px;flex-wrap:wrap;align-items:center">' +
        '<input id="capa-file" type="file" accept="image/*" style="max-width:300px;margin:0"> ' +
        '<button class="al-bt peq" id="b-capa">Enviar capa</button></div><span id="capa-msg" class="erro"></span>');

      // ---- página de venda ----
      html += sec('loja', 'Página de venda', 'o que o comprador lê antes de decidir', '<div id="pv-box"><p class="al-sub">Carregando…</p></div>');

      // ---- alunos ----
      html += sec('pessoas', 'Alunos', '',
        '<div id="pd-alunos"><p class="al-sub">Carregando…</p></div>' +
        '<div style="display:flex;gap:9px;flex-wrap:wrap;align-items:center;margin-top:12px">' +
        '<input id="mt-email" type="email" placeholder="e-mail de quem já tem conta na Academy" style="max-width:320px;margin:0"> ' +
        '<button class="al-bt peq" id="b-mt">Dar acesso de cortesia</button></div><span id="mt-msg" class="erro"></span>');

      // ---- IA ----
      html += sec('robo', 'Assistente do produtor', 'a IA sugere, você revisa e aplica',
        '<div style="display:flex;gap:9px;flex-wrap:wrap">' +
        '<button class="al-bt peq fan" id="ia-estr">Estruturar curso</button>' +
        '<button class="al-bt peq fan" id="ia-copy">Gerar página de venda</button>' +
        '<button class="al-bt peq fan" id="ia-ped">Sugestões pedagógicas</button></div>' +
        '<span id="ia-msg" class="erro"></span><div id="ia-out"></div>') + '</div>';

      setView(html);
      el('b-volta').onclick = function (e) { e.preventDefault(); vProdutor(); };
      ligarExclusao(p, d);
      // áreas: chips que ligam e desligam (o produto pode estar em mais de uma)
      Array.prototype.forEach.call(document.querySelectorAll('#e-areas .pr-chip[data-cat]'), function (b) {
        b.onclick = function () { b.classList.toggle('on'); };
      });
      el('b-cat-nova').onclick = function () {
        var cx = el('e-cat-nova-box');
        cx.style.display = cx.style.display === 'none' ? 'block' : 'none';
        if (cx.style.display === 'block') el('e-cat-nova').focus();
      };
      el('b-cat-criar').onclick = function () {
        api('POST', '/produtor/categorias', { rotulo: val('e-cat-nova') }).then(function (r) {
          // a área nova já entra marcada; salvar leva ela junto com as outras
          var b = document.createElement('button');
          b.type = 'button'; b.className = 'pr-chip on'; b.setAttribute('data-cat', r.categoria.slug);
          b.textContent = r.categoria.rotulo;
          b.onclick = function () { b.classList.toggle('on'); };
          el('e-areas').insertBefore(b, el('b-cat-nova'));
          el('e-cat-nova').value = ''; el('e-cat-nova-box').style.display = 'none';
        }).catch(function (e) { falha('e-msg', e); });
      };
      var salvar = function () {
        var areas = Array.prototype.map.call(document.querySelectorAll('#e-areas .pr-chip.on[data-cat]'), function (b) {
          return b.getAttribute('data-cat');
        });
        // a PRINCIPAL (trilha, SEO, 1ª etiqueta) é a que já era, se continuar marcada:
        // marcar uma área nova não pode trocar a principal por baixo do produtor.
        if (p.categoria && areas.indexOf(p.categoria) > 0) {
          areas = [p.categoria].concat(areas.filter(function (x) { return x !== p.categoria; }));
        }
        api('PATCH', '/produtor/produtos/' + pid, {
          titulo: val('e-titulo'), subtitulo: val('e-sub'), categorias: areas,
          descricao_curta: val('e-curta'), descricao_longa: val('e-longa'),
          preco_centavos: centavos(val('e-preco')), afiliado_pct: val('e-afpct'),
        }).then(function () { vProduto(pid); }).catch(function (e) { falha('e-msg', e); });
      };
      el('b-salvar').onclick = salvar;
      if (el('b-salvar2')) el('b-salvar2').onclick = salvar;
      Array.prototype.forEach.call(document.querySelectorAll('[data-st]'), function (b) {
        b.onclick = function () {
          if (b.getAttribute('data-st') === 'rascunho' && !window.confirm('Retirar da vitrine? O curso volta a rascunho e a página pública sai do ar. Conteúdo, preço e acesso de quem já está matriculado ficam como estão. Para vender de novo, é preciso reenviar para revisão.')) return;
          api('POST', '/produtor/produtos/' + pid + '/status', { status: b.getAttribute('data-st') })
            .then(function () { vProduto(pid); }).catch(function (e) { falha('e-msg', e); });
        };
      });
      el('b-addmod').onclick = function () {
        api('POST', '/produtor/produtos/' + pid + '/modulos', { titulo: val('nm-titulo') })
          .then(function () { vProduto(pid); }).catch(function (e) { falha('bl-msg', e); });
      };

      // ---- fiação do material do curso ----
      pintarMateriaisCurso(pid);
      el('mc-add').onclick = function () {
        var f = el('mc-file').files && el('mc-file').files[0];
        var nome = val('mc-nome') || (f ? f.name : '');
        if (!f) return falha('mc-msg', new Error('Escolha o arquivo.'));
        if (!nome) return falha('mc-msg', new Error('Dê um nome ao material — é ele que o aluno lê.'));
        var bt = el('mc-add'); bt.disabled = true;
        el('mc-msg').textContent = 'Enviando ' + (f.size / 1048576).toFixed(1) + ' MB…';
        el('mc-msg').className = 'al-sub';
        // Acima de 10 MB o arquivo NÃO cabe na requisição (vai em base64): vai
        // direto ao storage, pelo mesmo caminho do vídeo. É o que permite um
        // caderno de 58 MB sem comprimir.
        var envio = f.size > 10 * 1024 * 1024 ? uploadGrande(f) : upload(el('mc-file'));
        Promise.resolve(envio)
          .then(function (mediaId) {
            return api('POST', '/produtor/produtos/' + pid + '/material-curso',
              { nome: nome, descricao: val('mc-desc'), media_id: mediaId });
          })
          .then(function (r) {
            el('mc-msg').textContent = r.substituido ? 'Arquivo trocado (mesmo nome).' : 'Material publicado.';
            el('mc-file').value = ''; el('mc-nome').value = ''; el('mc-desc').value = '';
            pintarMateriaisCurso(pid);
          })
          .catch(function (e) { falha('mc-msg', e); })
          .then(function () { bt.disabled = false; });
      };

      // ---- fiação do envio em lote ----
      pintarFila();
      var drop = el('fv-drop'), inputArq = el('fv-file');
      drop.onclick = function () { inputArq.click(); };
      inputArq.onchange = function () { addArquivos(inputArq.files); inputArq.value = ''; };
      ['dragenter', 'dragover'].forEach(function (ev) {
        drop.addEventListener(ev, function (e) { e.preventDefault(); drop.style.background = '#fdf3dd'; drop.style.borderColor = '#B45309'; });
      });
      ['dragleave', 'drop'].forEach(function (ev) {
        drop.addEventListener(ev, function (e) { e.preventDefault(); drop.style.background = '#fffdf7'; drop.style.borderColor = '#d9c9a8'; });
      });
      drop.addEventListener('drop', function (e) { if (e.dataTransfer && e.dataTransfer.files) addArquivos(e.dataTransfer.files); });
      // criar módulo SEM recarregar a tela — recarregar aqui apagaria a fila montada
      el('fv-criamod').onclick = function () {
        var t = val('fv-novomod');
        if (!t) return falha('fv-msg', new Error('Digite o nome do módulo novo.'));
        api('POST', '/produtor/produtos/' + pid + '/modulos', { titulo: t }).then(function (r) {
          var sel = el('fv-modulo'), o = document.createElement('option');
          o.value = r.id; o.textContent = t;
          if (sel.options.length === 1 && !sel.options[0].value) sel.innerHTML = '';
          sel.appendChild(o); sel.value = r.id;
          el('fv-novomod').value = ''; okMsg('fv-msg', '✅ módulo “' + t + '” criado e selecionado.');
        }).catch(function (e) { falha('fv-msg', e); });
      };
      el('fv-enviar').onclick = function () { processarFila(pid); };
      Array.prototype.forEach.call(document.querySelectorAll('[data-delmod]'), function (b) {
        b.onclick = function () { if (confirm('Remover módulo e suas aulas?')) api('DELETE', '/produtor/produtos/' + pid + '/modulos/' + b.getAttribute('data-delmod')).then(function () { vProduto(pid); }).catch(function (e) { alert(e.message); }); };
      });
      Array.prototype.forEach.call(document.querySelectorAll('[data-delaula]'), function (b) {
        b.onclick = function () { if (confirm('Remover aula?')) api('DELETE', '/produtor/produtos/' + pid + '/aulas/' + b.getAttribute('data-delaula')).then(function () { vProduto(pid); }).catch(function (e) { alert(e.message); }); };
      });
      Array.prototype.forEach.call(document.querySelectorAll('[data-addaula]'), function (b) {
        b.onclick = function () {
          var mid = b.getAttribute('data-addaula');
          var q = function (cls) { return document.querySelector('.' + cls + '[data-mod="' + mid + '"]'); };
          var corpo = { titulo: q('na-titulo').value, tipo: q('na-tipo').value, url_externa: q('na-url').value, gratuita: q('na-gratis').checked };
          var fileEl = q('na-file');
          var fluxo = (fileEl.files && fileEl.files[0])
            ? upload(fileEl).then(function (mediaId) { corpo.media_id = mediaId; })
            : Promise.resolve();
          fluxo.then(function () { return api('POST', '/produtor/produtos/' + pid + '/modulos/' + mid + '/aulas', corpo); })
            .then(function () { vProduto(pid); }).catch(function (e) { falha('bl-msg', e); });
        };
      });
      api('GET', '/produtor/produtos/' + pid + '/alunos').then(function (da) {
        el('pd-alunos').innerHTML = da.alunos.length
          ? '<table><tr><th>Nome</th><th>E-mail</th><th>Origem</th><th>Status</th><th>Desde</th><th></th></tr>' + da.alunos.map(function (a) {
            return '<tr><td>' + esc(a.nome) + '</td><td>' + esc(a.email) + '</td><td>' + esc(a.origem) + '</td><td>' + esc(a.status) + '</td><td>' + dt(a.criado_em) +
              '</td><td>' + (a.status === 'ativa' ? '<button class="btn peq secund" data-rev="' + a.id + '">Revogar</button>' : '') + '</td></tr>';
          }).join('') + '</table>' : '<p class="sub" style="text-align:left">Nenhum aluno ainda.</p>';
        Array.prototype.forEach.call(document.querySelectorAll('[data-rev]'), function (b) {
          b.onclick = function () { api('POST', '/produtor/produtos/' + pid + '/matriculas/' + b.getAttribute('data-rev') + '/revogar').then(function () { vProduto(pid); }).catch(function (e) { alert(e.message); }); };
        });
      });
      el('b-mt').onclick = function () {
        api('POST', '/produtor/produtos/' + pid + '/matricular', { email: val('mt-email') })
          .then(function () { vProduto(pid); }).catch(function (e) { falha('mt-msg', e); });
      };
      el('b-capa').onclick = function () {
        upload(el('capa-file')).then(function (mediaId) {
          return api('PATCH', '/produtor/produtos/' + pid, { capa_media_id: mediaId });
        }).then(function () { vProduto(pid); }).catch(function (e) { falha('capa-msg', e); });
      };
      editorPaginaVenda(pid);
      if (p.tipo === 'clube') gestorClube(pid);
      ligarIAProdutor(pid);
    }).catch(erroBox);
  }

  function ligarIAProdutor(pid) {
    var out = function (html) { el('ia-out').innerHTML = html; };
    var ocupado = function (b) { el('ia-msg').textContent = b ? '⏳ pensando…' : ''; };
    el('ia-estr').onclick = function () {
      var tema = prompt('Tema/foco do curso (vazio = usar o título):') || '';
      ocupado(true);
      api('POST', '/ia/produtor/estruturar', { product_id: pid, tema: tema }).then(function (d) {
        ocupado(false);
        var e = d.estrutura;
        out('<div class="aviso"><b>Estrutura sugerida:</b>' + (e.modulos || []).map(function (m) {
          return '<br><b>📚 ' + esc(m.titulo) + '</b>' + (m.aulas || []).map(function (a) {
            return '<br>&nbsp;&nbsp;▫️ ' + esc(a.titulo) + ' <span class="chip">' + esc(a.tipo || 'texto') + '</span>' + (a.objetivo ? ' — ' + esc(a.objetivo) : '');
          }).join('');
        }).join('') + (e.observacoes ? '<br><i>' + esc(e.observacoes) + '</i>' : '') +
          '<p><button class="btn peq" id="ia-aplicar">✅ Aplicar (cria módulos/aulas rascunho)</button></p></div>');
        el('ia-aplicar').onclick = function () {
          api('POST', '/ia/produtor/estruturar/aplicar', { product_id: pid, estrutura: e })
            .then(function (r) { alert(r.modulos + ' módulo(s) e ' + r.aulas + ' aula(s) criados.'); vProduto(pid); })
            .catch(function (er) { alert(er.message); });
        };
      }).catch(function (e) { ocupado(false); falha('ia-msg', e); });
    };
    el('ia-copy').onclick = function () {
      ocupado(true);
      api('POST', '/ia/produtor/copy', { product_id: pid }).then(function (d) {
        ocupado(false);
        var sc = d.secoes;
        out('<div class="aviso"><b>Página de venda sugerida:</b><br><b>' + esc(sc.headline || '') + '</b><br>' + esc(sc.subheadline || '') +
          '<br>' + esc(sc.promessa || '') + '<br>✅ ' + (sc.beneficios || []).map(esc).join(' · ') +
          (sc.observacoes ? '<br><i>' + esc(sc.observacoes) + '</i>' : '') +
          '<p><button class="btn peq" id="ia-copy-apl">✅ Aplicar na página de venda</button></p></div>');
        el('ia-copy-apl').onclick = function () {
          api('PUT', '/produtor/produtos/' + pid + '/pagina', sc)
            .then(function () { alert('Página de venda atualizada — revise no editor abaixo.'); vProduto(pid); })
            .catch(function (er) { alert(er.message); });
        };
      }).catch(function (e) { ocupado(false); falha('ia-msg', e); });
    };
    el('ia-ped').onclick = function () {
      ocupado(true);
      api('POST', '/ia/produtor/pedagogico', { product_id: pid }).then(function (d) {
        ocupado(false);
        out('<div class="aviso"><b>Avaliação pedagógica:</b> ' + esc(d.avaliacao || '') +
          '<br><b>Sugestões:</b> ' + (d.sugestoes || []).map(esc).join(' · ') +
          ((d.quiz || []).length ? '<br><b>Quiz sugerido:</b>' + d.quiz.map(function (q, i) {
            return '<br>' + (i + 1) + '. ' + esc(q.pergunta) + ' <span class="chip">' + esc(q.aula || '') + '</span>';
          }).join('') : '') + '</div>');
      }).catch(function (e) { ocupado(false); falha('ia-msg', e); });
    };
  }

  function gestorClube(pid) {
    api('GET', '/produtor/produtos/' + pid + '/clube').then(function (d) {
      var itens = d.itens.map(function (i) {
        return '<div class="lin">' + (TIPOS_PROD[i.tipo] || '') + ' ' + esc(i.titulo) +
          ' <button class="btn peq secund" data-clrm="' + i.product_id + '">Remover</button></div>';
      }).join('') || '<p class="sub" style="text-align:left">Nenhum produto incluído ainda.</p>';
      var opts = d.candidatos.filter(function (c) { return !d.itens.some(function (i) { return i.product_id === c.id; }); })
        .map(function (c) { return '<option value="' + c.id + '">' + esc(c.titulo) + '</option>'; }).join('');
      el('cl-box').innerHTML = itens +
        (opts ? '<p style="margin-top:10px"><select id="cl-add" style="max-width:320px">' + opts + '</select> <button class="btn peq" id="b-cladd">+ Incluir no clube</button> <span id="cl-msg" class="erro"></span></p>'
          : '<p class="sub" style="text-align:left">Publique outros produtos seus para poder incluí-los.</p>') +
        '<p class="sub" style="text-align:left">Assinantes ativos têm acesso a tudo que está incluído + ao conteúdo próprio do clube.</p>';
      if (el('b-cladd')) el('b-cladd').onclick = function () {
        api('POST', '/produtor/produtos/' + pid + '/clube/itens', { product_id: val('cl-add') })
          .then(function () { gestorClube(pid); }).catch(function (e) { falha('cl-msg', e); });
      };
      Array.prototype.forEach.call(document.querySelectorAll('[data-clrm]'), function (b) {
        b.onclick = function () {
          api('DELETE', '/produtor/produtos/' + pid + '/clube/itens/' + b.getAttribute('data-clrm'))
            .then(function () { gestorClube(pid); }).catch(function (e) { alert(e.message); });
        };
      });
    }).catch(function (e) { el('cl-box').innerHTML = '<p class="erro">' + esc(e.message) + '</p>'; });
  }

  // editor da página de venda: listas em textarea (1 item por linha);
  // depoimentos "Nome | texto" e FAQ "Pergunta | Resposta"
  function editorPaginaVenda(pid) {
    api('GET', '/produtor/produtos/' + pid + '/pagina').then(function (d) {
      var sp = d.secoes || {};
      var linhas = function (arr) { return (arr || []).join('\n'); };
      var pares = function (arr, a, b) { return (arr || []).map(function (x) { return (x[a] || '') + ' | ' + (x[b] || ''); }).join('\n'); };
      el('pv-box').innerHTML =
        (d.url_publica ? '<p class="sub" style="text-align:left">🌐 Página pública: <a href="' + d.url_publica + '" target="_blank">' + d.url_publica + '</a></p>'
          : '<p class="sub" style="text-align:left">A página pública aparece no marketplace quando o produto for publicado.</p>') +
        '<label>Headline</label><input id="pv-head" value="' + esc(sp.headline || '') + '">' +
        '<label>Sub-headline</label><input id="pv-sub" value="' + esc(sp.subheadline || '') + '">' +
        '<label>Vídeo de vendas (YouTube/Vimeo)</label><input id="pv-video" value="' + esc(sp.video_url || '') + '">' +
        '<label>Promessa</label><textarea id="pv-prom" rows="2">' + esc(sp.promessa || '') + '</textarea>' +
        '<label>Benefícios (1 por linha)</label><textarea id="pv-benef" rows="3">' + esc(linhas(sp.beneficios)) + '</textarea>' +
        '<label>Para quem é (1 por linha)</label><textarea id="pv-quem" rows="2">' + esc(linhas(sp.para_quem)) + '</textarea>' +
        '<label>O que vai aprender (1 por linha)</label><textarea id="pv-apr" rows="3">' + esc(linhas(sp.aprender)) + '</textarea>' +
        '<label>Bônus (1 por linha)</label><textarea id="pv-bonus" rows="2">' + esc(linhas(sp.bonus)) + '</textarea>' +
        '<label>Depoimentos (Nome | texto — 1 por linha)</label><textarea id="pv-dep" rows="3">' + esc(pares(sp.depoimentos, 'nome', 'texto')) + '</textarea>' +
        '<label>FAQ (Pergunta | Resposta — 1 por linha)</label><textarea id="pv-faq" rows="3">' + esc(pares(sp.faq, 'p', 'r')) + '</textarea>' +
        '<label>Texto da garantia</label><input id="pv-gar" value="' + esc(sp.garantia_texto || '') + '">' +
        '<p><button class="btn peq" id="pv-salvar">💾 Salvar página de venda</button> <span id="pv-msg" class="erro"></span></p>';
      var deLinhas = function (id) { return val(id).split('\n').map(function (x) { return x.trim(); }).filter(Boolean); };
      var dePares = function (id, a, b) {
        return val(id).split('\n').map(function (x) {
          var i = x.indexOf('|'); if (i < 0) return null;
          var o = {}; o[a] = x.slice(0, i).trim(); o[b] = x.slice(i + 1).trim(); return o;
        }).filter(Boolean);
      };
      el('pv-salvar').onclick = function () {
        api('PUT', '/produtor/produtos/' + pid + '/pagina', {
          headline: val('pv-head'), subheadline: val('pv-sub'), video_url: val('pv-video'), promessa: val('pv-prom'),
          beneficios: deLinhas('pv-benef'), para_quem: deLinhas('pv-quem'), aprender: deLinhas('pv-apr'), bonus: deLinhas('pv-bonus'),
          depoimentos: dePares('pv-dep', 'nome', 'texto'), faq: dePares('pv-faq', 'p', 'r'), garantia_texto: val('pv-gar'),
        }).then(function () { okMsg('pv-msg', '✅ salvo'); }).catch(function (e) { falha('pv-msg', e); });
      };
    }).catch(function (e) { el('pv-box').innerHTML = '<p class="erro">' + esc(e.message) + '</p>'; });
  }

  // ================= AFILIADO =================
  var STATUS_COMISSAO = { pendente: '⏳ pendente (garantia)', disponivel: '💵 disponível', paga: '✅ paga', cancelada: '🚫 cancelada (reembolso)' };
  function vAfiliado() {
    Promise.all([api('GET', '/afiliado/dashboard'), api('GET', '/afiliado/links'), api('GET', '/afiliado/produtos'), api('GET', '/afiliado/extrato')]).then(function (rs) {
      var db = rs[0].dashboard, links = rs[1].links, prods = rs[2].produtos, ext = rs[3];
      var base = location.origin;
      var html = '<div class="card"><h3>🤝 Painel do afiliado</h3>' +
        '<span class="kpi"><b>' + db.cliques + '</b>cliques</span>' +
        '<span class="kpi"><b>' + db.conversoes + '</b>vendas</span>' +
        '<span class="kpi"><b>' + brl(ext.saldos.pendente_centavos) + '</b>pendente</span>' +
        '<span class="kpi"><b>' + brl(ext.saldos.disponivel_centavos) + '</b>disponível</span>' +
        '<span class="kpi"><b>' + brl(ext.saldos.paga_centavos) + '</b>recebido</span>' +
        '<p class="sub" style="text-align:left">Cookie de atribuição: ' + rs[2].cookie_dias + ' dias · comissão pendente libera quando a garantia do produto vence.</p></div>';
      html += '<div class="card"><h3>🔗 Meus links</h3>' + (links.length
        ? '<table><tr><th>Produto</th><th>Link</th><th>Cliques</th><th>Vendas</th></tr>' + links.map(function (l) {
          var url = base + '/academy/cursos/' + l.slug + '?ref=' + l.id;
          return '<tr><td>' + esc(l.titulo) + '</td><td><input readonly value="' + esc(url) + '" style="max-width:280px;margin:0" onclick="this.select()"> ' +
            '<button class="btn peq secund" data-copia="' + esc(url) + '">copiar</button></td><td>' + l.cliques + '</td><td>' + l.conversoes + '</td></tr>';
        }).join('') + '</table>' : '<p class="sub" style="text-align:left">Nenhum link ainda — gere abaixo.</p>') + '</div>';
      html += '<div class="card"><h3>🛍️ Produtos para divulgar</h3>' + (prods.length
        ? '<table><tr><th>Produto</th><th>Produtor</th><th>Preço</th><th>Sua comissão</th><th></th></tr>' + prods.map(function (p) {
          var v = p.preco_promo_centavos || p.preco_centavos;
          return '<tr><td>' + esc(p.titulo) + '</td><td>' + esc(p.produtor_nome) + '</td><td>' + brl(v) + '</td><td>' + p.pct_efetivo + '% (' + brl(Math.round(v * p.pct_efetivo / 100)) + ')' +
            '</td><td><button class="btn peq" data-gera="' + p.id + '">Gerar link</button></td></tr>';
        }).join('') + '</table>' : '<p class="sub" style="text-align:left">Nenhum produto afiliável publicado ainda.</p>') + '</div>';
      html += '<div class="card"><h3>💰 Extrato de comissões</h3>' + (ext.comissoes.length
        ? '<table><tr><th>Produto</th><th>Valor</th><th>%</th><th>Status</th><th>Data</th></tr>' + ext.comissoes.map(function (cm) {
          return '<tr><td>' + esc(cm.produto_titulo) + '</td><td>' + brl(cm.valor_centavos) + '</td><td>' + cm.pct + '%</td><td>' +
            (STATUS_COMISSAO[cm.status] || esc(cm.status)) + '</td><td>' + dt(cm.criado_em) + '</td></tr>';
        }).join('') + '</table><p class="sub" style="text-align:left">O repasse do saldo disponível é feito pela plataforma (Pix) e marcado como pago aqui.</p>'
        : '<p class="sub" style="text-align:left">Nenhuma comissão ainda — divulgue seus links!</p>') + '</div>';
      setView(html);
      Array.prototype.forEach.call(document.querySelectorAll('[data-gera]'), function (b) {
        b.onclick = function () {
          api('POST', '/afiliado/links', { product_id: b.getAttribute('data-gera') }).then(vAfiliado).catch(function (e) { alert(e.message); });
        };
      });
      Array.prototype.forEach.call(document.querySelectorAll('[data-copia]'), function (b) {
        b.onclick = function () {
          (navigator.clipboard ? navigator.clipboard.writeText(b.getAttribute('data-copia')) : Promise.reject())
            .then(function () { b.textContent = '✅'; }).catch(function () { alert(b.getAttribute('data-copia')); });
        };
      });
    }).catch(erroBox);
  }

  // ================= ADMIN =================
  function vAdmin() {
    Promise.all([api('GET', '/admin/dashboard'), api('GET', '/admin/produtos?status=em_revisao')]).then(function (rs) {
      var d = rs[0], r = d.dashboard, pend = d.pendentes, prods = rs[1].produtos;
      var linhaPerfil = function (tipo, p) {
        return '<tr><td>' + esc(p.nome) + '<br><span class="sub" style="text-align:left;margin:0">' + esc(p.email) + '</span></td>' +
          '<td>' + tipo + '</td><td>' + esc(p.nome_publico || '') + '</td><td>' + dt(p.criado_em) + '</td>' +
          '<td><button class="btn peq" data-ap="' + tipo + ':' + p.user_id + '">Aprovar</button> ' +
          '<button class="btn peq secund" data-rj="' + tipo + ':' + p.user_id + '">Rejeitar</button></td></tr>';
      };
      var pendentes = (pend.produtores || []).map(function (p) { return linhaPerfil('produtor', p); })
        .concat((pend.afiliados || []).map(function (p) { return linhaPerfil('afiliado', p); })).join('');
      var html = '<div class="card"><h3>🛠️ Plataforma</h3>' +
        '<span class="kpi"><b>' + r.usuarios + '</b>usuários</span>' +
        '<span class="kpi"><b>' + r.produtores_aprovados + '</b>produtores</span>' +
        '<span class="kpi"><b>' + r.afiliados_aprovados + '</b>afiliados</span>' +
        '<span class="kpi"><b>' + r.produtos + '</b>produtos</span>' +
        '<span class="kpi"><b>' + r.cursos_publicados + '</b>publicados</span>' +
        '<span class="kpi"><b>' + r.matriculas_ativas + '</b>matrículas</span>' +
        '<span class="kpi"><b>' + r.perfis_em_analise + '</b>perfis em análise</span>' +
        '<span class="kpi"><b>' + r.produtos_em_revisao + '</b>produtos em revisão</span>' +
        '<span class="kpi"><b>' + r.leads_novos + '</b>leads novos</span>' +
        '<span class="kpi"><b>' + brl(r.gmv_centavos) + '</b>GMV</span>' +
        '<span class="kpi"><b>' + brl(r.receita_plataforma_centavos) + '</b>receita plataforma</span>' +
        '<span class="kpi"><b>' + r.vendas + '</b>vendas</span>' +
        '<span class="kpi"><b>' + r.reembolsos + '</b>reembolsos</span>' +
        '<span class="kpi"><b>' + r.assinaturas_ativas + '</b>assinaturas</span>' +
        '<span class="kpi"><b>' + brl(r.mrr_centavos) + '</b>MRR</span></div>';
      html += '<div class="card"><h3>🔁 Assinaturas</h3><div id="adm-subs"><p class="sub">Carregando…</p></div></div>';
      html += '<div class="card"><h3>📈 Relatórios (6 meses)</h3><div id="adm-rep"><p class="sub">Carregando…</p></div></div>' +
        '<div class="card"><h3>🎧 Tickets de suporte</h3><div id="adm-tk"><p class="sub">Carregando…</p></div></div>';
      html += '<div class="card"><h3>🤖 Relatório executivo (IA)</h3>' +
        '<p><button class="btn peq" id="ia-rel">Gerar relatório</button> <span id="ia-rel-msg" class="erro"></span></p><div id="ia-rel-out"></div></div>';
      html += '<div class="card"><h3>🧾 Pedidos</h3><div id="adm-ped"><p class="sub">Carregando…</p></div></div>' +
        '<div class="card"><h3>💸 Comissões de afiliados</h3><div id="adm-com"><p class="sub">Carregando…</p></div></div>';
      html += '<div class="card"><h3>🧐 Produtos aguardando revisão</h3>' + (prods.length
        ? '<table><tr><th>Produto</th><th>Produtor</th><th>Tipo</th><th>Preço</th><th></th></tr>' + prods.map(function (p) {
          return '<tr><td>' + esc(p.titulo) + '</td><td>' + esc(p.produtor_nome) + '</td><td>' + (TIPOS_PROD[p.tipo] || esc(p.tipo)) + '</td><td>' + brl(p.preco_centavos) +
            '</td><td><button class="btn peq" data-pap="' + p.id + '">Aprovar</button> <button class="btn peq secund" data-prj="' + p.id + '">Rejeitar</button></td></tr>';
        }).join('') + '</table>' : '<p class="sub" style="text-align:left">Nada aguardando revisão.</p>') + '</div>';
      html += '<div class="card"><h3>⏳ Perfis pendentes</h3>' +
        (pendentes ? '<table><tr><th>Quem</th><th>Tipo</th><th>Nome público</th><th>Desde</th><th></th></tr>' + pendentes + '</table>' : '<p class="sub" style="text-align:left">Nada pendente.</p>') + '</div>' +
        '<div class="card"><h3>🚩 Denúncias abertas</h3><div id="adm-den"><p class="sub">Carregando…</p></div></div>' +
        '<div class="card"><h3>⭐ Avaliações (moderação)</h3><div id="adm-rev"><p class="sub">Carregando…</p></div></div>' +
        '<div class="card"><h3>👥 Usuários</h3><div id="adm-users"><p class="sub">Carregando…</p></div></div>' +
        '<div class="card"><h3>📜 Auditoria (últimos eventos)</h3><div id="adm-audit"><p class="sub">Carregando…</p></div></div>';
      setView(html);
      api('GET', '/admin/pedidos?n=50').then(function (dp) {
        el('adm-ped').innerHTML = dp.pedidos.length
          ? '<table><tr><th>Produto</th><th>Comprador</th><th>Valor</th><th>Status</th><th>Data</th><th></th></tr>' + dp.pedidos.map(function (o) {
            return '<tr><td>' + esc(o.produto_titulo) + '</td><td>' + esc(o.comprador_email) + '</td><td>' + (o.valor_centavos ? brl(o.valor_centavos) : 'grátis') +
              '</td><td>' + (STATUS_PEDIDO[o.status] || esc(o.status)) + '</td><td>' + dt(o.criado_em) +
              '</td><td>' + (o.status === 'paga' && o.valor_centavos ? '<button class="btn peq secund" data-reemb="' + o.id + '">↩️ Reembolsar</button>' : '') + '</td></tr>';
          }).join('') + '</table>'
          : '<p class="sub" style="text-align:left">Nenhum pedido ainda.</p>';
        Array.prototype.forEach.call(document.querySelectorAll('[data-reemb]'), function (b) {
          b.onclick = function () {
            var motivo = prompt('Motivo do reembolso (o comprador perde o acesso):');
            if (motivo == null) return;
            api('POST', '/admin/pedidos/' + b.getAttribute('data-reemb') + '/reembolsar', { motivo: motivo }).then(vAdmin).catch(function (e) { alert(e.message); });
          };
        });
      }).catch(function (e) { el('adm-ped').innerHTML = '<p class="erro">' + esc(e.message) + '</p>'; });
      api('GET', '/admin/relatorios').then(function (dr) {
        el('adm-rep').innerHTML = '<table><tr><th>Mês</th><th>GMV</th><th>Receita</th><th>Vendas</th><th>Novos usuários</th><th>Matrículas</th></tr>' +
          dr.serie_mensal.map(function (m) {
            return '<tr><td>' + esc(m.mes) + '</td><td>' + brl(m.gmv_centavos) + '</td><td>' + brl(m.receita_centavos) + '</td><td>' + m.vendas + '</td><td>' + m.novos_usuarios + '</td><td>' + m.novas_matriculas + '</td></tr>';
          }).join('') + '</table>' +
          '<p class="sub" style="text-align:left">Conversão de pedidos: <b>' + (dr.conversao.pct == null ? '—' : dr.conversao.pct + '%') + '</b> (' + dr.conversao.pagos + '/' + dr.conversao.pedidos + ')' +
          ' · Churn do mês: <b>' + (dr.churn.pct == null ? '—' : dr.churn.pct + '%') + '</b>' +
          ' · Tickets abertos: <b>' + dr.tickets_abertos + '</b> · Certificados: <b>' + dr.certificados_emitidos + '</b></p>';
      }).catch(function (e) { el('adm-rep').innerHTML = '<p class="erro">' + esc(e.message) + '</p>'; });
      function carregarTicketsAdm() {
        api('GET', '/admin/tickets?n=30').then(function (dt2) {
          el('adm-tk').innerHTML = dt2.tickets.length
            ? '<table><tr><th>Assunto</th><th>Quem</th><th>Categoria</th><th>Status</th><th></th></tr>' + dt2.tickets.map(function (t) {
              return '<tr><td>' + esc(t.assunto) + '</td><td>' + esc(t.email) + '</td><td>' + esc(t.categoria) + '</td><td>' + esc(t.status) +
                '</td><td><button class="btn peq" data-tka="' + t.id + '">Responder</button> ' +
                (t.status !== 'fechado' ? '<button class="btn peq secund" data-tkf="' + t.id + '">Fechar</button>' : '') + '</td></tr>';
            }).join('') + '</table>'
            : '<p class="sub" style="text-align:left">Nenhum ticket.</p>';
          Array.prototype.forEach.call(document.querySelectorAll('[data-tka]'), function (b) {
            b.onclick = function () {
              api('GET', '/admin/tickets/' + b.getAttribute('data-tka')).then(function (r) {
                var msgs = r.ticket.mensagens.map(function (m) { return (m.lado === 'plataforma' ? '🎧 ' : '🙋 ') + esc(m.texto); }).join('\n\n');
                var resp = prompt(msgs + '\n\nResposta da plataforma:');
                if (resp) api('POST', '/admin/tickets/' + r.ticket.id + '/responder', { texto: resp }).then(carregarTicketsAdm).catch(function (e) { alert(e.message); });
              }).catch(function (e) { alert(e.message); });
            };
          });
          Array.prototype.forEach.call(document.querySelectorAll('[data-tkf]'), function (b) {
            b.onclick = function () {
              api('POST', '/admin/tickets/' + b.getAttribute('data-tkf') + '/status', { status: 'fechado' }).then(carregarTicketsAdm).catch(function (e) { alert(e.message); });
            };
          });
        }).catch(function (e) { el('adm-tk').innerHTML = '<p class="erro">' + esc(e.message) + '</p>'; });
      }
      carregarTicketsAdm();
      el('ia-rel').onclick = function () {
        el('ia-rel-msg').textContent = '⏳ analisando…';
        api('POST', '/ia/admin/relatorio').then(function (d) {
          el('ia-rel-msg').textContent = '';
          el('ia-rel-out').innerHTML = '<div class="aviso">' + esc(d.resumo || '') +
            ((d.destaques || []).length ? '<br><b>Destaques:</b> ' + d.destaques.map(esc).join(' · ') : '') +
            ((d.alertas || []).length ? '<br><b>⚠️ Alertas:</b> ' + d.alertas.map(esc).join(' · ') : '') +
            ((d.recomendacoes || []).length ? '<br><b>👉 Recomendações:</b> ' + d.recomendacoes.map(esc).join(' · ') : '') + '</div>';
        }).catch(function (e) { el('ia-rel-msg').textContent = e.message; });
      };
      api('GET', '/admin/assinaturas?n=50').then(function (ds) {
        el('adm-subs').innerHTML = ds.assinaturas.length
          ? '<table><tr><th>Clube</th><th>Assinante</th><th>Mensalidade</th><th>Status</th><th>Desde</th><th></th></tr>' + ds.assinaturas.map(function (a) {
            return '<tr><td>' + esc(a.produto_titulo) + '</td><td>' + esc(a.assinante_email) + '</td><td>' + brl(a.valor_centavos) +
              '</td><td>' + (STATUS_ASSINATURA[a.status] || esc(a.status)) + '</td><td>' + dt(a.criado_em) +
              '</td><td>' + (['ativa', 'pausada', 'pendente'].indexOf(a.status) >= 0 ? '<button class="btn peq secund" data-subcanc="' + a.id + '">Cancelar</button>' : '') + '</td></tr>';
          }).join('') + '</table>'
          : '<p class="sub" style="text-align:left">Nenhuma assinatura ainda.</p>';
        Array.prototype.forEach.call(document.querySelectorAll('[data-subcanc]'), function (b) {
          b.onclick = function () {
            if (!confirm('Cancelar esta assinatura? O assinante perde o acesso.')) return;
            api('POST', '/admin/assinaturas/' + b.getAttribute('data-subcanc') + '/cancelar').then(vAdmin).catch(function (e) { alert(e.message); });
          };
        });
      }).catch(function (e) { el('adm-subs').innerHTML = '<p class="erro">' + esc(e.message) + '</p>'; });
      api('GET', '/admin/comissoes?n=50').then(function (dc) {
        el('adm-com').innerHTML = dc.comissoes.length
          ? '<table><tr><th>Afiliado</th><th>Produto</th><th>Valor</th><th>Status</th><th>Libera em</th><th></th></tr>' + dc.comissoes.map(function (cm) {
            return '<tr><td>' + esc(cm.afiliado_nome) + '<br><span class="sub" style="text-align:left;margin:0">' + esc(cm.afiliado_email) + '</span></td><td>' + esc(cm.produto_titulo) +
              '</td><td>' + brl(cm.valor_centavos) + ' (' + cm.pct + '%)</td><td>' + (STATUS_COMISSAO[cm.status] || esc(cm.status)) + '</td><td>' + dt(cm.disponivel_em) +
              '</td><td>' + (cm.status === 'disponivel' ? '<button class="btn peq" data-cpag="' + cm.id + '">💸 Marcar paga</button>' : '') + '</td></tr>';
          }).join('') + '</table><p class="sub" style="text-align:left">Repasse manual (Pix) — marque como paga após transferir.</p>'
          : '<p class="sub" style="text-align:left">Nenhuma comissão ainda.</p>';
        Array.prototype.forEach.call(document.querySelectorAll('[data-cpag]'), function (b) {
          b.onclick = function () {
            if (!confirm('Confirma que o repasse já foi transferido ao afiliado?')) return;
            api('POST', '/admin/comissoes/' + b.getAttribute('data-cpag') + '/pagar').then(vAdmin).catch(function (e) { alert(e.message); });
          };
        });
      }).catch(function (e) { el('adm-com').innerHTML = '<p class="erro">' + esc(e.message) + '</p>'; });
      api('GET', '/admin/denuncias').then(function (dd) {
        el('adm-den').innerHTML = dd.denuncias.length
          ? '<table><tr><th>Produto</th><th>Motivo</th><th>Descrição</th><th></th></tr>' + dd.denuncias.map(function (x) {
            return '<tr><td>' + esc(x.produto_titulo) + '</td><td>' + esc(x.motivo) + '</td><td>' + esc(x.texto || '') +
              '</td><td><button class="btn peq" data-denr="' + x.id + '">Resolver</button> <button class="btn peq secund" data-dend="' + x.id + '">Descartar</button></td></tr>';
          }).join('') + '</table>'
          : '<p class="sub" style="text-align:left">Nenhuma denúncia aberta.</p>';
        var acaoDen = function (attr, status) {
          Array.prototype.forEach.call(document.querySelectorAll('[data-' + attr + ']'), function (b) {
            b.onclick = function () {
              var res = prompt('Resolução (registrada na denúncia):') || '';
              api('POST', '/admin/denuncias/' + b.getAttribute('data-' + attr) + '/resolver', { status: status, resolucao: res }).then(vAdmin).catch(function (e) { alert(e.message); });
            };
          });
        };
        acaoDen('denr', 'resolvida'); acaoDen('dend', 'descartada');
      }).catch(function (e) { el('adm-den').innerHTML = '<p class="erro">' + esc(e.message) + '</p>'; });
      api('GET', '/admin/avaliacoes?n=30').then(function (dr) {
        el('adm-rev').innerHTML = dr.avaliacoes.length
          ? '<table><tr><th>Produto</th><th>Aluno</th><th>Nota</th><th>Texto</th><th>Status</th><th></th></tr>' + dr.avaliacoes.map(function (r) {
            return '<tr><td>' + esc(r.produto_titulo) + '</td><td>' + esc(r.nome) + '</td><td>' + r.nota + '★</td><td>' + esc(r.texto || '') + '</td><td>' + esc(r.status) +
              '</td><td><button class="btn peq secund" data-mod="' + r.id + ':' + (r.status === 'publicada' ? 'oculta' : 'publicada') + '">' + (r.status === 'publicada' ? 'Ocultar' : 'Republicar') + '</button></td></tr>';
          }).join('') + '</table>'
          : '<p class="sub" style="text-align:left">Nenhuma avaliação ainda.</p>';
        Array.prototype.forEach.call(document.querySelectorAll('[data-mod]'), function (b) {
          b.onclick = function () {
            var kv = b.getAttribute('data-mod').split(':');
            api('POST', '/admin/avaliacoes/' + kv[0] + '/moderar', { status: kv[1] }).then(vAdmin).catch(function (e) { alert(e.message); });
          };
        });
      }).catch(function (e) { el('adm-rev').innerHTML = '<p class="erro">' + esc(e.message) + '</p>'; });
      var decidirPerfil = function (attr, status) {
        Array.prototype.forEach.call(document.querySelectorAll('[data-' + attr + ']'), function (b) {
          b.onclick = function () {
            var kv = b.getAttribute('data-' + attr).split(':');
            var motivo = status === 'rejeitado' ? (prompt('Motivo da rejeição (o solicitante vê):') || '') : '';
            api('POST', '/admin/perfis/' + kv[0] + '/' + kv[1] + '/decidir', { status: status, motivo: motivo }).then(vAdmin).catch(function (e) { alert(e.message); });
          };
        });
      };
      decidirPerfil('ap', 'aprovado'); decidirPerfil('rj', 'rejeitado');
      var decidirProduto = function (attr, status) {
        Array.prototype.forEach.call(document.querySelectorAll('[data-' + attr + ']'), function (b) {
          b.onclick = function () {
            var motivo = status === 'rejeitado' ? (prompt('Motivo da rejeição (o produtor vê):') || '') : '';
            api('POST', '/admin/produtos/' + b.getAttribute('data-' + attr) + '/decidir', { status: status, motivo: motivo }).then(vAdmin).catch(function (e) { alert(e.message); });
          };
        });
      };
      decidirProduto('pap', 'aprovado'); decidirProduto('prj', 'rejeitado');
      api('GET', '/admin/usuarios?n=50').then(function (du) {
        el('adm-users').innerHTML = '<table><tr><th>Nome</th><th>E-mail</th><th>Papéis</th><th>Status</th><th>Criado</th></tr>' +
          du.usuarios.map(function (u) {
            return '<tr><td>' + esc(u.nome) + '</td><td>' + esc(u.email) + '</td><td>' + (u.papeis || []).map(function (p) { return '<span class="chip">' + esc(p) + '</span>'; }).join(' ') +
              '</td><td>' + esc(u.status) + '</td><td>' + dt(u.criado_em) + '</td></tr>';
          }).join('') + '</table>';
      }).catch(function (e) { el('adm-users').innerHTML = '<p class="erro">' + esc(e.message) + '</p>'; });
      api('GET', '/admin/auditoria?n=30').then(function (da) {
        el('adm-audit').innerHTML = '<table><tr><th>Quando</th><th>Quem</th><th>Ação</th><th>Detalhe</th></tr>' +
          da.eventos.map(function (ev) {
            return '<tr><td>' + esc(String(ev.quando).slice(0, 16).replace('T', ' ')) + '</td><td>' + esc(ev.quem) + '</td><td>' + esc(ev.acao) + '</td><td>' + esc(ev.detalhe || '') + '</td></tr>';
          }).join('') + '</table>';
      }).catch(function (e) { el('adm-audit').innerHTML = '<p class="erro">' + esc(e.message) + '</p>'; });
    }).catch(erroBox);
  }

  var STATUS_PEDIDO = { pendente: '⏳ pendente', paga: '✅ paga', recusada: '❌ recusada', cancelada: '🚫 cancelada', reembolsada: '↩️ reembolsada', expirada: '⌛ expirada' };

  // ================= CONTA (dados, compras, senha, LGPD) =================
  function vConta() {
    var u = ME.usuario;
    setView('<div class="al al-conta">' +
      '<div class="al-topo"><p class="al-sub">Dados, compras, certificados, segurança e privacidade</p>' +
      '<p class="al-sub">' + esc(u.email) + '</p></div>' +

      secaoHTML('pessoa', 'Meus dados', '',
        '<div class="pr-campos">' +
        '<div><label>Nome</label><input id="c-nome" value="' + esc(u.nome) + '"></div>' +
        '<div><label>Telefone / WhatsApp</label><input id="c-tel" value="' + esc(u.telefone || '') + '"></div>' +
        '<div class="largo"><label>E-mail</label><input value="' + esc(u.email) + '" disabled>' +
        '<p class="pr-ajuda">O e-mail é a chave da sua conta e dos seus acessos — para trocar, fale com o suporte.</p></div>' +
        '</div>',
        '<button class="al-bt" id="b-salvar">Salvar dados</button><span id="c-msg" class="erro"></span>') +

      secaoHTML('recibo', 'Minhas compras', 'pagamentos e reembolsos', '<div id="c-compras"><p class="al-sub">Carregando…</p></div>') +

      secaoHTML('recibo', 'Créditos de IA', 'saldo do Tutor, do mentor e das ferramentas', '<div id="c-ia"><p class="al-sub">Carregando…</p></div>') +

      secaoHTML('chapeu2', 'Meus certificados', 'emitidos ao concluir 100% de um curso',
        '<div id="c-certs"><p class="al-sub">Carregando…</p></div>') +

      secaoHTML('chave', 'Segurança', '',
        '<div class="pr-campos">' +
        '<div><label>Senha atual</label><input id="s-atual" type="password" autocomplete="current-password"></div>' +
        '<div><label>Nova senha <span class="al-fino">(8+)</span></label><input id="s-nova" type="password" autocomplete="new-password"></div>' +
        '<div class="largo"><p class="pr-ajuda">Trocar a senha desconecta todos os aparelhos — inclusive este.</p>' +
        '<button class="al-bt peq" id="b-senha">Trocar senha</button> <span id="s-msg" class="erro"></span></div>' +
        '</div>' +
        '<div style="margin-top:18px;padding-top:16px;border-top:1px solid var(--al-borda2)" id="c-2fa">' +
        '<b style="display:block;margin-bottom:6px">Verificação em duas etapas (2FA)</b>' +
        (u.totp_ativo
          ? '<p class="al-sub" style="margin-bottom:10px">Está <b>ativa</b>: além da senha, o login pede o código do seu app autenticador.</p>' +
            '<div style="display:flex;gap:9px;flex-wrap:wrap;align-items:center">' +
            '<input id="fa-des" placeholder="Código para desativar" style="max-width:200px;margin:0"> ' +
            '<button class="al-bt peq fan" id="b-2fa-des">Desativar</button></div><span id="fa-msg" class="erro"></span>'
          : '<p class="al-sub" style="margin-bottom:10px">Proteja a conta exigindo um código do app autenticador no login.</p>' +
            '<button class="al-bt peq" id="b-2fa-ger">Ativar 2FA</button> <span id="fa-msg" class="erro"></span><div id="fa-setup"></div>') +
        '</div>') +

      secaoHTML('suporte', 'Suporte', 'respondemos por aqui e pelo e-mail da conta',
        '<div id="c-tickets"><p class="al-sub">Carregando…</p></div>' +
        '<div style="margin-top:16px;padding-top:14px;border-top:1px solid var(--al-borda2)">' +
        '<div class="pr-campos"><div><label>Assunto</label><input id="tk-assunto" placeholder="Ex.: não consigo abrir o material"></div>' +
        '<div><label>Categoria</label><select id="tk-cat"><option value="geral">Geral</option><option value="pagamento">Pagamento</option>' +
        '<option value="conteudo">Conteúdo</option><option value="conta">Conta</option></select></div>' +
        '<div class="largo"><label>Descreva o que aconteceu</label><textarea id="tk-texto" rows="3"></textarea></div></div>' +
        '<button class="al-bt peq" id="b-ticket">Abrir chamado</button> <span id="tk-msg" class="erro"></span></div>') +

      secaoHTML('escudo2', 'Privacidade e dados (LGPD)', '',
        '<p class="al-sub">Você pode levar seus dados embora a qualquer momento.</p>' +
        '<p style="margin:12px 0 0"><a class="al-bt peq fan" href="/academy/api/me/exportar">Exportar meus dados (JSON)</a></p>' +
        '<div style="margin-top:18px;padding-top:16px;border-top:1px solid var(--al-borda2)">' +
        '<b style="display:block;margin-bottom:4px">Excluir a conta</b>' +
        '<p class="al-sub" style="margin-bottom:10px">A exclusão anonimiza seus dados pessoais de forma <b>irreversível</b>. ' +
        'Compras e certificados deixam de ser acessíveis.</p>' +
        '<div style="display:flex;gap:9px;flex-wrap:wrap;align-items:center">' +
        '<input id="x-senha" type="password" placeholder="Confirme sua senha" style="max-width:260px;margin:0"> ' +
        '<button class="al-bt peq" style="background:#B4243C" id="b-excluir">Excluir minha conta</button></div>' +
        '<span id="x-msg" class="erro"></span></div>') + '</div>');
    api('GET', '/aluno/certificados').then(function (d) {
      el('c-certs').innerHTML = d.certificados.length
        ? d.certificados.map(function (c) {
          if (c.revogado_em) return '<div class="lin">🎓 ' + esc(c.produto_titulo) + ' <span class="chip">' + esc(c.id) + '</span> · <b>revogado</b> em ' + dt(c.revogado_em) + ' (o acesso ao curso foi encerrado)</div>';
          return '<div class="lin">🎓 <a href="/academy/certificados/' + esc(c.id) + '" target="_blank">' + esc(c.produto_titulo) + '</a> <span class="chip">' + esc(c.id) + '</span> · ' + dt(c.emitido_em) + '</div>';
        }).join('')
        : '<p class="sub" style="text-align:left">Conclua 100% de um curso para emitir o certificado.</p>';
    }).catch(function () { el('c-certs').innerHTML = ''; });
    function carregarTickets() {
      api('GET', '/tickets').then(function (d) {
        el('c-tickets').innerHTML = d.tickets.length
          ? d.tickets.map(function (t) {
            return '<div class="lin"><b>' + esc(t.assunto) + '</b> <span class="chip">' + esc(t.status) + '</span> · ' + dt(t.atualizado_em) +
              ' <button class="btn peq secund" data-tk="' + t.id + '">Ver</button></div>';
          }).join('')
          : '<p class="sub" style="text-align:left">Nenhum ticket. Precisa de ajuda? Abra um abaixo.</p>';
        Array.prototype.forEach.call(document.querySelectorAll('[data-tk]'), function (b) {
          b.onclick = function () {
            api('GET', '/tickets/' + b.getAttribute('data-tk')).then(function (r) {
              var msgs = r.ticket.mensagens.map(function (m) { return (m.lado === 'plataforma' ? '🎧 ' : '🙋 ') + esc(m.texto); }).join('\n\n');
              var resp = prompt(msgs + '\n\nResponder (vazio = só fechar a janela):');
              if (resp) api('POST', '/tickets/' + r.ticket.id + '/responder', { texto: resp }).then(carregarTickets).catch(function (e) { alert(e.message); });
            }).catch(function (e) { alert(e.message); });
          };
        });
      }).catch(function () { el('c-tickets').innerHTML = ''; });
    }
    carregarTickets();
    el('b-ticket').onclick = function () {
      api('POST', '/tickets', { assunto: val('tk-assunto'), categoria: val('tk-cat'), texto: val('tk-texto') })
        .then(function () { el('tk-msg').textContent = '✅ aberto!'; carregarTickets(); })
        .catch(function (e) { el('tk-msg').textContent = e.message; });
    };
    if (el('b-2fa-ger')) el('b-2fa-ger').onclick = function () {
      api('POST', '/me/2fa/gerar').then(function (d) {
        el('fa-setup').innerHTML = '<div class="aviso">1) Adicione no app autenticador (Google Authenticator, 1Password...):<br>' +
          '<b style="word-break:break-all">' + esc(d.secret) + '</b><br><span class="sub" style="text-align:left;margin:0;word-break:break-all">' + esc(d.otpauth) + '</span><br>' +
          '2) Digite o código gerado: <input id="fa-cod-atv" placeholder="000000" style="max-width:120px"> <button class="btn peq" id="b-2fa-atv">Confirmar</button></div>';
        el('b-2fa-atv').onclick = function () {
          api('POST', '/me/2fa/ativar', { codigo: val('fa-cod-atv') })
            .then(function () { alert('2FA ativado! O código será pedido no próximo login.'); bootAcademy(); })
            .catch(function (e) { el('fa-msg').textContent = e.message; });
        };
      }).catch(function (e) { el('fa-msg').textContent = e.message; });
    };
    if (el('b-2fa-des')) el('b-2fa-des').onclick = function () {
      api('POST', '/me/2fa/desativar', { codigo: val('fa-des') })
        .then(function () { alert('2FA desativado.'); bootAcademy(); })
        .catch(function (e) { el('fa-msg').textContent = e.message; });
    };
    api('GET', '/pedidos').then(function (d) {
      el('c-compras').innerHTML = d.pedidos.length
        ? '<table><tr><th>Produto</th><th>Valor</th><th>Status</th><th>Data</th></tr>' + d.pedidos.map(function (o) {
          return '<tr><td>' + esc(o.produto_titulo) + '</td><td>' + (o.valor_centavos ? brl(o.valor_centavos) : 'grátis') +
            '</td><td>' + (STATUS_PEDIDO[o.status] || esc(o.status)) + '</td><td>' + dt(o.criado_em) + '</td></tr>';
        }).join('') + '</table>'
        : '<p class="sub" style="text-align:left">Nenhuma compra ainda — explore o <a href="/academy/marketplace">marketplace</a>.</p>';
    }).catch(function (e) { el('c-compras').innerHTML = '<p class="erro">' + esc(e.message) + '</p>'; });
    if (window.AcademyCarteiraUI) window.AcademyCarteiraUI.secao(el('c-ia'));
    el('b-salvar').onclick = function () {
      api('PATCH', '/me', { nome: val('c-nome'), telefone: val('c-tel') }).then(bootAcademy).catch(function (e) { el('c-msg').textContent = e.message; });
    };
    el('b-senha').onclick = function () {
      api('POST', '/me/senha', { senha_atual: val('s-atual'), senha_nova: val('s-nova') })
        .then(function () { alert('Senha trocada. Entre de novo.'); location.reload(); })
        .catch(function (e) { el('s-msg').textContent = e.message; });
    };
    el('b-excluir').onclick = function () {
      if (!confirm('Tem certeza? Esta ação é irreversível.')) return;
      api('POST', '/me/excluir', { senha: val('x-senha') })
        .then(function () { alert('Conta excluída.'); location.href = '/academy'; })
        .catch(function (e) { el('x-msg').textContent = e.message; });
    };
  }

  window.bootAcademy = bootAcademy;
})();
