import { MAPA, percurso, FRASE } from './visual.js';
import { createServer } from 'node:http';
import { esc, pagina, rotuloPapel } from './html.js';
import * as q from './consultas.js';
import { tratarApp } from './rotas.js';
import { sessaoDoPedido } from './seguranca.js';
import { aulaDaHabilidade } from './conteudo.js';
import { criarLimitador } from './seguranca.js';
import { temCopiaRecente } from './backup.js';

const html = (res, status, corpo) => {
  res.writeHead(status, {
    'content-type': 'text/html; charset=utf-8', 'x-content-type-options': 'nosniff', 'referrer-policy': 'same-origin',
    'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
  });
  res.end(corpo);
};
const json = (res, status, obj) => {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'x-content-type-options': 'nosniff' });
  res.end(JSON.stringify(obj));
};
const naoEncontrado = (res, quer) =>
  quer === 'json'
    ? json(res, 404, { erro: 'não encontrado' })
    : html(res, 404, pagina({ titulo: 'Página não encontrada', trilha: [{ nome: 'Início', href: '/' }], corpo: '<p>Não encontramos esta página. <a href="/">Voltar ao início</a>.</p>' }));

/** Cria o servidor HTTP do catálogo. Não escuta em nenhuma porta: quem chama decide. */
export function criarServidor(db, opcoes = {}) {
  const limitador = opcoes.limitador || criarLimitador();
  const limitadorIp = opcoes.limitadorIp || criarLimitador({ max: 30 });
  const seguro = opcoes.seguro ?? true;
  const servidor = createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost');
      if (seguro) res.setHeader('strict-transport-security', 'max-age=31536000'); // o navegador só obedece sob HTTPS
      if (url.pathname !== '/saude/backup') {
        // qualquer resposta 5xx, venha de onde vier, chega a quem opera (só a área do site, sem endereço nem dados)
        res.on('finish', () => {
          if (res.statusCode < 500) return;
          const area = /^\/(?:api\/)?([a-z]{1,20})(?:\/|$)/.exec(url.pathname)?.[1] || 'início';
          opcoes.aoFalhar?.({ status: res.statusCode, area });
        });
      }
      if (url.pathname === '/saude/backup') { // para um vigia externo: há cópia nas últimas 48 h?
        const ok = !!opcoes.pastaBackup && temCopiaRecente(opcoes.pastaBackup, { agora: (opcoes.agora || (() => new Date().toISOString()))(), horas: 48 });
        return json(res, ok ? 200 : 503, { ok });
      }
      if (url.pathname === '/saude') { // para o hospedeiro saber se o processo e o banco respondem
        try { db.prepare('SELECT 1 FROM series LIMIT 1').get(); return json(res, 200, { ok: true }); } catch (e) { console.error(e); return json(res, 503, { ok: false }); }
      }
      // Rotas de conta, aluno e responsável (login, sessão, CSRF) ficam em rotas.js.
      if (await tratarApp(db, req, res, url, { agora: opcoes.agora, limitador, limitadorIp, seguro: opcoes.seguro ?? true, confiarProxy: Number(opcoes.confiarProxy) || 0, corretor: opcoes.corretor || null, limiteIaDia: opcoes.limiteIaDia })) return;
      if (req.method !== 'GET' && req.method !== 'HEAD') return json(res, 405, { erro: 'método não permitido' });
      const partes = url.pathname.split('/').filter(Boolean).map(decodeURIComponent);
      const [a, b, c] = partes;
      const api = a === 'api';
      const rota = api ? partes.slice(1) : partes;
      const [r0, r1, r2] = rota;
      // as aulas (vídeo, texto e questões) abrem para o estudante que entrou; quem visita vê o sumário
      const papel = () => sessaoDoPedido(db, req, (opcoes.agora || (() => new Date().toISOString()))())?.conta.papel;

      if (!r0) {
        const series = q.listarSeries(db);
        if (api) return json(res, 200, { series });
        const bloco = (etapa) =>
          `<h2>${esc(etapa)}</h2><ul class="grade">${series
            .filter((s) => s.etapa === etapa)
            .map((s) => `<li><a class="cartao" href="/serie/${esc(s.id)}"><strong>${esc(s.rotulo)}</strong><span>${esc(s.faixa_etaria)}</span></a></li>`)
            .join('')}</ul>`;
        return html(res, 200, pagina({ titulo: 'Cada treino conta', semTitulo: true, corpo: `<div class="abertura"><div><h1>Cada treino conta</h1>
<p>Entenda o que parecia difícil, pratique no seu ritmo e veja o quanto você já avançou.</p>
<div class="acoes"><a class="botao grande" href="${papel() === 'estudante' ? '/trilha' : '/entrar'}">Começar minha atividade</a><a class="botao claro" href="#series">Ver o que se estuda</a></div></div>${MAPA}</div>
<h2>Um lugar para entender, ganhar confiança e criar o hábito</h2>${percurso()}
<p class="recado">${FRASE.comecar}</p>
<p>O acesso é criado pela família. Quem já tem usuário entra e encontra a próxima atividade pronta.</p>
<h2 id="series">Escolha uma série</h2><p>Escolha a série e a matéria para ver as aulas. Para assistir e praticar, entre com o usuário do estudante.</p>${bloco('Ensino Fundamental').replace('<h2>', '<h3>').replace('</h2>', '</h3>')}${bloco('Ensino Médio').replace('<h2>', '<h3>').replace('</h2>', '</h3>')}` }));
      }

      if (r0 === 'serie' && r1 && !r2) {
        const s = q.buscarSerie(db, r1);
        if (!s) return naoEncontrado(res, api ? 'json' : '');
        const grade = q.gradeDaSerie(db, s.id);
        if (api) return json(res, 200, { serie: s, materias: grade });
        const itens = grade
          .map((g) => `<li><a class="cartao" href="/serie/${esc(s.id)}/${esc(g.id)}"><strong>${esc(g.nome)}${g.opcional ? ' (opcional)' : ''}</strong><span>${g.unidades} unidades · ${g.habilidades} habilidades</span></a></li>`)
          .join('');
        return html(res, 200, pagina({
          titulo: `${s.etapa} · ${s.rotulo}`,
          trilha: [{ nome: 'Início', href: '/' }, { nome: s.etapa }, { nome: s.rotulo }],
          corpo: `<p>Matérias desta série. Escolha uma matéria inteira ou uma unidade específica.</p><ul class="grade">${itens}</ul>`,
        }));
      }

      if (r0 === 'serie' && r1 && r2) {
        const s = q.buscarSerie(db, r1);
        const comp = q.buscarComponente(db, r2);
        if (!s || !comp) return naoEncontrado(res, api ? 'json' : '');
        const unidades = q.unidadesDoComponente(db, s.id, comp.id);
        if (!unidades.length) return naoEncontrado(res, api ? 'json' : '');
        if (api) return json(res, 200, { serie: s, componente: comp, unidades });
        const aluno = papel() === 'estudante';
        const abrirAula = (codigo) => {
          const aula = aulaDaHabilidade(db, codigo);
          if (!aula) return '';
          return `<strong>${esc(aula.titulo)}</strong> ${aluno ? `<a href="/trilha/licao/${esc(codigo)}">Assistir e praticar</a>` : '<a href="/entrar">Entre para assistir</a>'}<br>`;
        };
        const corpo = unidades
          .map(
            (u) => `<section aria-labelledby="${esc(u.id)}"><h2 id="${esc(u.id)}">${esc(u.nome)}</h2><ul>${u.habilidades
              .map(
                (h) => `<li class="hab">${abrirAula(h.codigo_oficial)}<a href="/habilidade/${esc(h.codigo_oficial)}"><strong>${esc(h.codigo_oficial)}</strong></a>
 <span class="papel">${esc(rotuloPapel[h.papel] || h.papel)}</span> ${esc(h.texto_oficial)}</li>`
              )
              .join('')}</ul></section>`
          )
          .join('');
        return html(res, 200, pagina({
          titulo: `${comp.nome} · ${s.rotulo}`,
          trilha: [{ nome: 'Início', href: '/' }, { nome: s.rotulo, href: `/serie/${s.id}` }, { nome: comp.nome }],
          corpo,
        }));
      }

      if (r0 === 'habilidade' && r1) {
        const h = q.buscarHabilidade(db, r1);
        if (!h) return naoEncontrado(res, api ? 'json' : '');
        const series = q.seriesDaHabilidade(db, h.id);
        if (api) return json(res, 200, { habilidade: h, series });
        const lista = series.map((s) => `<li><a href="/serie/${esc(s.id)}/${esc(h.componente_id)}">${esc(s.rotulo)}</a>: ${esc(rotuloPapel[s.papel] || s.papel)}</li>`).join('');
        return html(res, 200, pagina({
          titulo: h.codigo_oficial,
          trilha: [{ nome: 'Início', href: '/' }, { nome: h.componente_nome }, { nome: h.codigo_oficial }],
          corpo: `<p>${esc(h.texto_oficial)}</p>
<dl><dt>Componente</dt><dd>${esc(h.componente_nome)}</dd><dt>Ano ou bloco oficial</dt><dd>${esc(h.bloco_oficial)}</dd>
${h.unidade_oficial ? `<dt>Unidade temática ou prática</dt><dd>${esc(h.unidade_oficial)}</dd>` : ''}
${h.objeto_conhecimento ? `<dt>Objeto de conhecimento</dt><dd>${esc(h.objeto_conhecimento)}</dd>` : ''}
<dt>Fonte</dt><dd>${esc(h.fonte)}</dd></dl>
<h2>Séries do curso</h2><ul>${lista}</ul>
`,
        }));
      }

      if (r0 === 'busca') {
        const termo = url.searchParams.get('q') || '';
        const serie = url.searchParams.get('serie') || '';
        const componente = url.searchParams.get('componente') || '';
        const achados = q.buscar(db, { q: termo, serie, componente });
        if (api) return json(res, 200, { resultados: achados });
        const itens = achados
          .map((h) => `<li class="hab"><a href="/habilidade/${esc(h.codigo_oficial)}"><strong>${esc(h.codigo_oficial)}</strong></a> <span class="papel">${esc(h.componente_nome)}</span> ${esc(h.texto_oficial)}</li>`)
          .join('');
        const opS = ['<option value="">Todas as séries</option>', ...q.listarSeries(db).map((s) => `<option value="${esc(s.id)}"${s.id === serie ? ' selected' : ''}>${esc(s.rotulo)} (${esc(s.etapa === 'Ensino Médio' ? 'Médio' : 'Fund.')})</option>`)].join('');
        const opC = ['<option value="">Todas as matérias</option>', ...q.listarComponentes(db).map((c) => `<option value="${esc(c.id)}"${c.id === componente ? ' selected' : ''}>${esc(c.nome)}</option>`)].join('');
        return html(res, 200, pagina({
          titulo: 'Busca no catálogo',
          trilha: [{ nome: 'Início', href: '/' }, { nome: 'Busca' }],
          corpo: `<form class="busca" action="/busca" method="get"><label>Tema ou código <input name="q" value="${esc(termo)}"></label>
<label>Série <select name="serie">${opS}</select></label><label>Matéria <select name="componente">${opC}</select></label><button>Buscar</button></form>
<p role="status">${achados.length} resultado(s)${achados.length === 50 ? ' (mostrando os 50 primeiros)' : ''}.</p><ul>${itens}</ul>`,
        }));
      }

      return naoEncontrado(res, api ? 'json' : '');
    } catch (erro) {
      if (erro instanceof URIError) return json(res, 400, { erro: 'endereço inválido' });
      console.error(erro);
      return json(res, 500, { erro: 'erro interno' });
    }
  });
  servidor.requestTimeout = 30_000; // pedido que não termina de chegar não prende conexão por minutos
  servidor.headersTimeout = 15_000;
  return servidor;
}
