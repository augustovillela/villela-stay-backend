/** Revisão humana: dados, decisões e as telas do revisor (papel `editor`). */
import { randomUUID, randomBytes } from 'node:crypto';
import { esc, pagina } from './html.js';
import { renderFigura } from './figuras.js';
import { rotuloErro } from './avaliacao.js';
import { sqlDecisao } from './liberacao.js';
import { transacao } from './db.js';
import { hashSenha } from './seguranca.js';

export const MAX_OBSERVACAO = 500;
const ORDEM_FUNCAO = { aula: 0, sondagem: 1, pratica: 2, transferencia: 3, reavaliacao: 4 };
const ROTULO_FUNCAO = { aula: 'Aula', sondagem: 'Sondagem', pratica: 'Prática', transferencia: 'Transferência', reavaliacao: 'Reavaliação' };
const ROTULO_SITUACAO = { liberada: 'Liberada', devolvida: 'Com devolução', pendente: 'Pendente' };

/** Uma linha por habilidade com conteúdo ativo: quantos elementos há, quantos aprovados e devolvidos. */
export function resumoDaRevisao(db) {
  return db
    .prepare(
      `SELECT h.codigo_oficial AS codigo, c.nome AS componente, s.rotulo AS serie, s.ordem,
              COUNT(*) AS total,
              SUM(COALESCE(${sqlDecisao('a')}, '') = 'aprovado') AS aprovados,
              SUM(COALESCE(${sqlDecisao('a')}, '') = 'devolvido') AS devolvidos
         FROM atividades a
         JOIN habilidades h ON h.id = a.habilidade_id
         JOIN componentes c ON c.id = h.componente_id
         JOIN series s ON s.id = (SELECT serie_id FROM habilidade_serie WHERE habilidade_id = h.id ORDER BY introducao DESC, serie_id LIMIT 1)
        WHERE a.ativa = 1
        GROUP BY h.id
        ORDER BY s.ordem, c.nome, h.codigo_oficial`
    )
    .all()
    .map((l) => ({ ...l, situacao: l.devolvidos ? 'devolvida' : l.aprovados === l.total ? 'liberada' : 'pendente' }));
}

/** Aula e itens ativos de uma habilidade, com a decisão em vigor. Não passa pela trava: o revisor vê tudo. */
export function conteudoParaRevisao(db, codigo) {
  return db
    .prepare(
      `SELECT a.id, a.versao, a.tipo, a.funcao, a.conteudo_json, ${sqlDecisao('a', 'id')} AS revisao_id,
              ${sqlDecisao('a')} AS decisao, ${sqlDecisao('a', 'observacao')} AS observacao,
              ${sqlDecisao('a', 'revisor_nome')} AS revisor, ${sqlDecisao('a', 'decidida_em')} AS decidida_em
         FROM atividades a JOIN habilidades h ON h.id = a.habilidade_id
        WHERE h.codigo_oficial = ? AND a.ativa = 1`
    )
    .all(codigo)
    .map((l) => ({ ...l, conteudo: JSON.parse(l.conteudo_json), grupo: l.tipo === 'aula' ? 'aula' : l.funcao }))
    .sort((a, b) => ORDEM_FUNCAO[a.grupo] - ORDEM_FUNCAO[b.grupo] || a.id.localeCompare(b.id, 'pt-BR', { numeric: true }));
}

/**
 * Grava as decisões do formulário (campos d.<id>, v.<id> = versão vista, r.<id> = decisão em vigor quando a página
 * foi aberta, o.<id> = observação). O que não puder ser gravado volta em `problemas`; o resto é gravado.
 * `reler` marca o que mudou desde a abertura: a escolha antiga não volta marcada na tela.
 */
export function registrarDecisoes(db, codigo, campos, { revisor, agora = new Date().toISOString() }) {
  const problemas = new Map();
  const reler = new Set();
  const gravar = [];
  const recusar = (id, motivo) => { problemas.set(id, motivo); reler.add(id); };
  for (const el of conteudoParaRevisao(db, codigo)) {
    const decisao = campos[`d.${el.id}`];
    if (!decisao) continue;
    const observacao = String(campos[`o.${el.id}`] ?? '').replace(/\r\n/g, '\n').trim();
    if (!['aprovado', 'devolvido'].includes(decisao)) problemas.set(el.id, 'decisão inválida');
    else if (Number(campos[`v.${el.id}`]) !== el.versao) recusar(el.id, 'o conteúdo mudou depois que a página foi aberta; leia de novo antes de decidir');
    else if (decisao === el.decisao && observacao === (el.observacao ?? '')) continue;
    else if (String(campos[`r.${el.id}`] ?? '') !== (el.revisao_id ?? '')) recusar(el.id, 'a decisão sobre este elemento foi mudada em outra tela depois que a página foi aberta; confira antes de gravar');
    else if (observacao.length > MAX_OBSERVACAO) problemas.set(el.id, `a observação passa de ${MAX_OBSERVACAO} caracteres`);
    else if (decisao === 'devolvido' && !observacao) problemas.set(el.id, 'para devolver, escreva o que precisa ser corrigido');
    else gravar.push({ el, decisao, observacao });
  }
  transacao(db, () => {
    const ins = db.prepare(
      'INSERT INTO revisoes_conteudo (id, atividade_id, atividade_versao, decisao, observacao, revisor_nome, decidida_em) VALUES (?,?,?,?,?,?,?)'
    );
    for (const { el, decisao, observacao } of gravar) ins.run(randomUUID(), el.id, el.versao, decisao, observacao, revisor, agora);
  });
  return { gravadas: gravar.length, problemas, reler };
}

/** Cria a conta de revisor e devolve a senha gerada, mostrada uma única vez. */
export function criarRevisor(db, login, { agora = new Date().toISOString() } = {}) {
  if (!/^[a-z0-9._-]{3,30}$/.test(login ?? '')) throw new Error('login do revisor: 3 a 30 caracteres entre a-z, 0-9, ponto, hífen e sublinhado');
  if (db.prepare('SELECT 1 FROM contas WHERE login = ?').get(login)) throw new Error('já existe uma conta com esse login');
  const senha = randomBytes(12).toString('base64url');
  db.prepare("INSERT INTO contas (id, papel, nome_exibicao, criada_em, login, segredo_hash) VALUES (?,'editor',?,?,?,?)")
    .run(randomUUID(), login, agora, login, hashSenha(senha));
  return { login, senha };
}

/** Decisões em formato independente do banco: a chave é (id, hash do conteúdo), não o número da versão. */
export function exportarDecisoes(db) {
  return db
    .prepare(
      `SELECT r.atividade_id, a.hash_conteudo, r.decisao, r.observacao, r.revisor_nome, r.decidida_em
         FROM revisoes_conteudo r JOIN atividades a ON a.id = r.atividade_id AND a.versao = r.atividade_versao
        ORDER BY r.decidida_em, r.atividade_id`
    )
    .all();
}

/** Junta o arquivo já existente com o banco: decisões que este banco não conhece continuam no arquivo. */
export function juntarDecisoes(anteriores, atuais) {
  const chave = (d) => [d.atividade_id, d.hash_conteudo, d.decisao, d.decidida_em].join('|');
  const mapa = new Map([...anteriores, ...atuais].map((d) => [chave(d), d]));
  return [...mapa.values()].sort((a, b) => a.decidida_em.localeCompare(b.decidida_em) || a.atividade_id.localeCompare(b.atividade_id));
}

/** Reaplica decisões exportadas. Conteúdo que mudou desde a revisão fica de fora (continua pendente). */
export function importarDecisoes(db, decisoes) {
  const alvo = db.prepare('SELECT versao FROM atividades WHERE id = ? AND hash_conteudo = ? ORDER BY versao DESC LIMIT 1');
  const ja = db.prepare('SELECT 1 FROM revisoes_conteudo WHERE atividade_id = ? AND atividade_versao = ? AND decisao = ? AND decidida_em = ?');
  const ins = db.prepare(
    'INSERT INTO revisoes_conteudo (id, atividade_id, atividade_versao, decisao, observacao, revisor_nome, decidida_em) VALUES (?,?,?,?,?,?,?)'
  );
  const r = { importadas: 0, repetidas: 0, sem_conteudo_igual: 0 };
  transacao(db, () => {
    for (const d of decisoes) {
      const a = alvo.get(d.atividade_id, d.hash_conteudo);
      if (!a) r.sem_conteudo_igual++;
      else if (ja.get(d.atividade_id, a.versao, d.decisao, d.decidida_em)) r.repetidas++;
      else { ins.run(randomUUID(), d.atividade_id, a.versao, d.decisao, d.observacao, d.revisor_nome, d.decidida_em); r.importadas++; }
    }
  });
  return r;
}

// ---------------- telas ----------------
const sair = (s) => `<form method="post" action="/sair"><input type="hidden" name="csrf" value="${esc(s.csrf)}"><button>Sair</button></form>`;
const trilha = (...resto) => [{ nome: 'Início', href: '/' }, { nome: 'Revisão', href: '/revisao' }, ...resto];

export function listaHtml(db, sessao, filtro = '') {
  const todas = resumoDaRevisao(db);
  const conta = (s) => todas.filter((l) => l.situacao === s).length;
  const linhas = todas.filter((l) => !filtro || l.situacao === filtro);
  const filtros = [['', `Todas (${todas.length})`], ...Object.entries(ROTULO_SITUACAO).map(([k, v]) => [k, `${v} (${conta(k)})`])]
    .map(([k, v]) => (k === filtro ? `<strong aria-current="page">${v}</strong>` : `<a href="/revisao${k ? `?situacao=${k}` : ''}">${v}</a>`))
    .join(' · ');
  const tabela = linhas.length
    ? `<table><thead><tr><th>Habilidade</th><th>Série</th><th>Matéria</th><th>Aprovados</th><th>Situação</th></tr></thead><tbody>${linhas
      .map((l) => `<tr><td><a href="/revisao/${esc(l.codigo)}">${esc(l.codigo)}</a></td><td>${esc(l.serie)}</td><td>${esc(l.componente)}</td><td>${l.aprovados} de ${l.total}</td><td>${ROTULO_SITUACAO[l.situacao]}</td></tr>`)
      .join('')}</tbody></table>`
    : '<p>Nenhuma habilidade nesta situação.</p>';
  return pagina({
    titulo: 'Revisão do conteúdo', trilha: [{ nome: 'Início', href: '/' }, { nome: 'Revisão' }],
    corpo: `<p>Uma habilidade só chega ao estudante quando a aula e todas as questões dela estão aprovadas. Se o conteúdo mudar, o que mudou volta a ficar pendente.</p>
<p>${filtros}</p>${tabela}<p><a href="/conta/senha">Trocar minha senha</a></p>${sair(sessao)}`,
  });
}

function aulaHtml(a) {
  const apresentacoes = Object.entries(a.apresentacoes)
    .map(([nome, ap]) => `<h3>Apresentação: ${esc(nome === 'crianca' ? 'criança' : nome)}</h3>
${ap.intro ? `<p>${esc(ap.intro)}</p>` : ''}${ap.mediacao ? `<p class="aviso">${esc(ap.mediacao)}</p>` : ''}
${ap.blocos.map((b) => `<h4>${esc(b.titulo)}</h4><p>${esc(b.texto)}</p>${b.figura ? renderFigura(b.figura, { descricaoCompleta: true }) : ''}`).join('')}`)
    .join('');
  return `<p><strong>${esc(a.titulo)}</strong>${a.duracao_min ? ` · ${esc(a.duracao_min)} min` : ''}</p>${apresentacoes}`;
}

function itemHtml(it) {
  const resposta = it.tipo === 'escolha'
    ? `<ul>${it.opcoes.map((o) => (o.id === it.resposta.opcao
      ? `<li><strong>${esc(o.texto)} (gabarito)</strong></li>`
      : `<li>${esc(o.texto)} <span class="papel">${esc(rotuloErro(o.erro))}</span></li>`)).join('')}</ul>`
    : `<p><strong>Gabarito: ${esc(it.resposta.valor)}</strong></p>${Object.keys(it.erros_por_valor).length
      ? `<ul>${Object.entries(it.erros_por_valor).map(([v, e]) => `<li>${esc(v)} <span class="papel">${esc(rotuloErro(e))}</span></li>`).join('')}</ul>`
      : ''}`;
  return `<p><strong>${esc(it.enunciado)}</strong></p>
${it.enunciado_adolescente ? `<p>Versão para adolescente: ${esc(it.enunciado_adolescente)}</p>` : ''}
${it.figura ? renderFigura(it.figura, { descricaoCompleta: true }) : ''}${resposta}
<p>Pistas:</p><ol>${it.pistas.map((p) => `<li>${esc(p)}</li>`).join('')}</ol>
<p>Explicação: ${esc(it.explicacao)}</p>`;
}

/** Página de uma habilidade. `envio` traz o que o revisor mandou e não pôde ser gravado, para não perder o texto. */
export function habilidadeHtml(db, habilidade, sessao, { envio = {}, resultado } = {}) {
  const elementos = conteudoParaRevisao(db, habilidade.codigo_oficial);
  const resumo = resumoDaRevisao(db);
  const proxima = resumo.find((l) => l.situacao === 'pendente' && l.codigo !== habilidade.codigo_oficial);
  const aprovados = elementos.filter((e) => e.decisao === 'aprovado').length;
  const blocos = elementos.map((el) => {
    const problema = resultado?.problemas.get(el.id);
    const marcada = problema && !resultado.reler.has(el.id) ? envio[`d.${el.id}`] : el.decisao || '';
    const nota = (problema && envio[`o.${el.id}`]) || el.observacao || '';
    const radio = (valor, texto) => `<label><input type="radio" name="d.${esc(el.id)}" value="${valor}"${marcada === valor ? ' checked' : ''}> ${texto}</label>`;
    const estado = el.decisao
      ? `${el.decisao === 'aprovado' ? 'Aprovado' : 'Devolvido'} por ${esc(el.revisor)} em ${esc(el.decidida_em.slice(0, 10))}`
      : 'Pendente';
    return `<section class="revisar" aria-labelledby="${esc(el.id)}">
<h2 id="${esc(el.id)}">${ROTULO_FUNCAO[el.grupo]} · ${esc(el.id)}${el.tipo === 'item' ? ` <span class="papel">dificuldade ${el.conteudo.dificuldade}</span>` : ''}</h2>
<p><span class="papel">${estado}</span></p>
${el.tipo === 'aula' ? aulaHtml(el.conteudo) : itemHtml(el.conteudo)}
<details><summary>Todos os dados gravados</summary><pre>${esc(JSON.stringify(el.conteudo, null, 1))}</pre></details>
${problema ? `<p class="aviso" role="alert">Não gravado: ${esc(problema)}.</p>` : ''}
<input type="hidden" name="v.${esc(el.id)}" value="${el.versao}"><input type="hidden" name="r.${esc(el.id)}" value="${esc(el.revisao_id || '')}">
<fieldset><legend>Decisão sobre ${esc(el.id)}</legend>${el.decisao ? '' : radio('', 'Decidir depois')} ${radio('aprovado', 'Aprovar')} ${radio('devolvido', 'Devolver')}
<p><label>Observação (obrigatória para devolver)<br><textarea name="o.${esc(el.id)}" rows="2" cols="60" maxlength="${MAX_OBSERVACAO}">${esc(nota)}</textarea></label></p></fieldset>
</section>`;
  }).join('');
  const aviso = resultado
    ? `<p class="aviso" role="status">${resultado.gravadas} decisão(ões) gravada(s).${resultado.problemas.size ? ` ${resultado.problemas.size} não gravada(s): ${[...resultado.problemas.keys()].map((id) => `<a href="#${esc(id)}">${esc(id)}</a>`).join(', ')}.` : ''}</p>`
    : '';
  return pagina({
    titulo: `Revisar ${habilidade.codigo_oficial}`, trilha: trilha({ nome: habilidade.codigo_oficial }),
    corpo: `${aviso}<p><em>${esc(habilidade.texto_oficial)}</em></p>
<p>${aprovados} de ${elementos.length} aprovados. ${aprovados === elementos.length ? '<strong>Liberada ao estudante.</strong>' : 'Ainda não chega ao estudante.'}
${proxima ? ` <a href="/revisao/${esc(proxima.codigo)}">Próxima pendente: ${esc(proxima.codigo)}</a>` : ''}</p>
<form method="post" action="/revisao/${esc(habilidade.codigo_oficial)}"><input type="hidden" name="csrf" value="${esc(sessao.csrf)}">
${blocos}<p><button>Gravar decisões</button></p></form>${sair(sessao)}`,
  });
}
