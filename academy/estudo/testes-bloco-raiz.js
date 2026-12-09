// =====================================================================
// Villela Academy — ESTUDO · BLOCO POR RAIZ DO PROGRAMA (09/12/2026).
// Edital com "básicos" e "específicos" e número de questões por disciplina (Analista da DPDF: 21 + 49). As questões
// são reunidas de outros cursos e trazem o `bloco` DELES (I, II, III): o bloco deste edital sai do item do programa a
// que a questão se liga neste percurso, sem gravar nada na questão compartilhada.
// =====================================================================
'use strict';
const assert = require('assert');

async function rodar({ t, req }) {
  const { db } = require('../db');
  const pontuacao = require('./pontuacao');
  console.log('\n— estudo/bloco por raiz do programa: o simulado sai com as disciplinas e os blocos do edital —');

  const PROD = 'maria@t.com', SLUG = 'br-analista';
  const ALU = { nome: 'Rui da Raiz', email: 'rui.blocoraiz@t.com', senha: 'senha-forte-rui', aceite_termos: true };
  const COTAS = { LP: 2, DF: 3, CIV: 4, PEN: 6 };
  const regra = (extra = {}) => ({ modo: 'media_ponderada', escala: 25, pesos: { BAS: 5, ESP: 20 }, valor_certa: 1,
    formato: { questoes: 15, blocos: { BAS: 5, ESP: 10 } }, bloco_por: 'raiz', cotas: COTAS,
    minimos: [{ bloco: 'BAS', min_pontos: 3 }, { bloco: 'ESP', min_pontos: 5 }], aprovacao: { min_nota: 12.5 }, fonte: 'Edital de teste', ...extra });

  await t('bloco por raiz: regra torta é recusada', async () => {
    for (const [torta, msg] of [
      [{ bloco_por: 'raiz' }, /exige formato/],
      [regra({ cotas: { LP: 1.5 } }), /inteiro positivo/],
      [regra({ cotas: [] }), /deve ser um objeto/],
      [{ cotas: { LP: 1 } }, /só existe com bloco_por/],
      [{ regras_por_raiz: { R: { bloco_por: 'raiz', formato: { questoes: 1, blocos: { A: 1 } } } } }, /não pode ter bloco_por "raiz"/]]) {
      assert.throws(() => pontuacao.normalizarRegra(torta), msg, JSON.stringify(torta));
    }
  });

  let pid = '';
  const E = (extra = {}) => ({ produtor_email: PROD, produto_id: pid, ...extra });
  const chave = (m, rota, corpo) => req(m, rota, { semUser: true, chave: true, corpo });
  const esc = `/academy/api/aluno/cursos/`;
  const rota = () => `${esc}${pid}/estudo/${SLUG}`;
  const congelado = (id) => JSON.parse(db.prepare('SELECT congelado FROM est_tentativas WHERE id = ?').get(id).congelado);
  const ALTS = (i) => [{ texto: `certa ${i}`, correta: true, explicacao: 'Certa.' }, { texto: `errada ${i}a`, correta: false, explicacao: 'Errada.' }, { texto: `errada ${i}b`, correta: false, explicacao: 'Errada.' }];
  const DISC = ['LP', 'DF', 'CIV', 'PEN', 'MET'];
  const faixa = (d, n) => Array.from({ length: n }, (_, k) => ({ tipo: 'objetiva', origem: 'autoral', enunciado: `Raiz ${d}, questão ${k}: qual é a regra aplicável ao ponto?`, alternativas: ALTS(d + k), competencias: ['k' + d.toLowerCase()], bloco: 'II' }));
  const pacote = (r) => ({ escopo: { slug: SLUG, tipo: 'edital', titulo: 'Percurso por raiz', regra_pontuacao: r },
    programa: { documento: { nome: 'Edital de teste', tipo: 'edital' }, itens: [
      { codigo: 'BAS', texto: 'Básicos' }, { codigo: 'LP', pai: 'BAS', texto: 'Português' }, { codigo: 'DF', pai: 'BAS', texto: 'Distrito Federal' },
      { codigo: 'ESP', texto: 'Específicos' }, { codigo: 'CIV', pai: 'ESP', texto: 'Civil' }, { codigo: 'PEN', pai: 'ESP', texto: 'Penal' },
      { codigo: 'TRANS', texto: 'Método' }, { codigo: 'MET', pai: 'TRANS', texto: 'Como estudar' }] },
    competencias: DISC.map(d => ({ codigo: 'k' + d.toLowerCase(), resultado: `Diante de um caso de ${d}, o aluno aplica a regra e justifica a resposta.` })),
    vinculos: DISC.map(d => ({ item: d, competencia: 'k' + d.toLowerCase(), justificativa: 'O item é a própria regra.' })),
    questoes: faixa('LP', 12).concat(faixa('DF', 8), faixa('CIV', 12), faixa('PEN', 12), faixa('MET', 6)) });
  const iniciar = (corpo) => req('POST', `${rota()}/tentativas`, { jar: 'rui-r', corpo });
  const disciplina = (i) => i.publico.enunciado.split(',')[0].replace('Raiz ', '');
  const conta = (itens, f) => itens.reduce((o, i) => { o[f(i)] = (o[f(i)] || 0) + 1; return o; }, {});

  await t('bloco por raiz: a importação recusa bloco que não é raiz e cota que não fecha', async () => {
    let r = await chave('POST', '/staff/api/academy/importar-curso', { produtor_email: PROD,
      produto: { titulo: 'Curso do Bloco por Raiz', tipo: 'curso', categoria: 'desenvolvimento-pessoal', descricao_curta: 'Só o percurso' },
      modulos: [{ titulo: 'Comece por aqui', aulas: [{ titulo: 'Aula de orientação', tipo: 'texto', conteudo: 'O conteúdo está no Estude.' }] }] });
    assert.equal(r.st, 200, r.texto);
    pid = r.json.produto.id;
    r = await chave('POST', '/staff/api/academy/estudo/importar', E(pacote(regra({ cotas: { LP: 2, DF: 2, CIV: 4, PEN: 6 } }))));
    assert.deepEqual([r.st, /o bloco BAS pede 5 questões e as cotas somam 4/.test(r.json.erro)], [400, true], r.texto);
    r = await chave('POST', '/staff/api/academy/estudo/importar', E(pacote(regra({ cotas: { ...COTAS, MET: 1 } }))));
    assert.deepEqual([r.st, /"MET" não é disciplina de nenhum bloco/.test(r.json.erro)], [400, true], r.texto);
    r = await chave('POST', '/staff/api/academy/estudo/importar', E(pacote(regra({ pesos: { BAS: 1, LP: 1 }, formato: { questoes: 2, blocos: { BAS: 1, LP: 1 } }, minimos: [], cotas: undefined }))));
    assert.deepEqual([r.st, /"LP" não é raiz do programa/.test(r.json.erro)], [400, true], r.texto);
    r = await chave('POST', '/staff/api/academy/estudo/importar', E(pacote(regra())));
    assert.equal(r.st, 200, r.texto);
    r = await chave('POST', '/staff/api/academy/estudo/status', E({ escopo: SLUG, status: 'publicado', questoes: 'disponivel' }));
    assert.equal(r.st, 200, r.texto);
    r = await req('POST', '/academy/api/signup', { corpo: ALU, jar: 'rui-r' });
    assert.equal(r.st, 200, 'signup ' + r.texto);
    r = await req('POST', `/academy/api/produtor/produtos/${pid}/matricular`, { jar: 'maria', corpo: { email: ALU.email } });
    assert.equal(r.st, 200, 'matricula ' + r.texto);
  });

  await t('bloco por raiz: o simulado sai com o número de cada disciplina, na ordem do edital, com veredito', async () => {
    const r = await iniciar({ modo: 'simulado', n: 15 });
    assert.equal(r.st, 200, r.texto);
    const itens = congelado(r.json.id).itens;
    assert.equal(new Set(itens.map(i => i.id)).size, 15);
    assert.deepEqual(conta(itens, disciplina), { LP: 2, DF: 3, CIV: 4, PEN: 6 }, 'sem questão de método');
    assert.deepEqual(conta(itens, i => i.bloco), { BAS: 5, ESP: 10 }, 'o bloco não vem do campo da questão ("II")');
    assert.deepEqual([...new Set(itens.map(disciplina))], ['LP', 'DF', 'CIV', 'PEN']);
    assert.equal(r.json.sem_veredito, false);
    const res = (await req('POST', `${rota()}/tentativas/${r.json.id}/enviar`, { jar: 'rui-r' })).json.resultado;
    assert.equal(res.aprovado, false, JSON.stringify(res).slice(0, 300));
  });

  await t('bloco por raiz: falta de questão numa disciplina é dita (409), e o treino por matéria usa o bloco da raiz', async () => {
    let r = await iniciar({ modo: 'simulado', n: 45 });
    assert.equal(r.st, 409, r.texto);
    assert.ok(/no bloco DF há 8 questão\(ões\) elegível\(is\) para 9 pedida\(s\)/.test(r.json.erro), r.json.erro);
    r = await iniciar({ modo: 'treino', n: 4, competencias: ['kciv'] });
    assert.equal(r.st, 200, r.texto);
    assert.deepEqual(conta(congelado(r.json.id).itens, i => i.bloco), { ESP: 4 });
    await req('POST', `${rota()}/tentativas/${r.json.id}/enviar`, { jar: 'rui-r' });
  });
}

module.exports = { rodar };
