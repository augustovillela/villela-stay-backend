import { abrir, migrar, caminhoDoBanco } from './db.js';
import { criarAvisador, validarUrlDeAviso } from './avisos.js';
import { fazerBackup, restaurar, reaplicarExclusoes, temCopiaRecente, DIAS_DE_BACKUP_PADRAO } from './backup.js';
import { carregarCatalogo } from './carga.js';
import { carregarConteudo } from './conteudo.js';
import { criarContasDemonstrativas, SENHA_DEMO } from './semente.js';
import { criarServidor } from './server.js';
import { aplicarRetencao, criarResponsavel, redefinirSenha } from './contas.js';
import { liberarSemRevisao } from './liberacao.js';
import { criarCorretor } from './corretor.js';
import { criarRevisor, exportarDecisoes, importarDecisoes, juntarDecisoes } from './revisao.js';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { RAIZ_PROJETO } from './db.js';

const [comando = 'ajuda'] = process.argv.slice(2);
const porta = Number(process.env.PORTA || process.env.PORT || 3000);
const producao = process.env.NODE_ENV === 'production';
const DECISOES = join(RAIZ_PROJETO, 'docs', 'revisao', 'decisoes.json');

if (comando === 'migrar') {
  console.log('Migrações aplicadas agora:', migrar(abrir()).join(', ') || '(nenhuma, banco em dia)');
} else if (comando === 'carregar') {
  const db = abrir();
  console.log('Catálogo:', carregarCatalogo(db, { ampliacao: process.env.REFORCE_AMPLIACAO === '1' }));
  console.log('Conteúdo:', carregarConteudo(db, { ampliacao: process.env.REFORCE_AMPLIACAO === '1' }));
} else if (comando === 'semente') {
  if (producao || process.env.PERMITIR_SEMENTE !== '1') {
    console.error('A semente cria contas com senha pública e só roda em desenvolvimento: defina PERMITIR_SEMENTE=1 (e nunca NODE_ENV=production).');
    process.exit(1);
  }
  const ids = criarContasDemonstrativas(abrir());
  console.log('Contas SINTÉTICAS de desenvolvimento (senha única:', SENHA_DEMO + '):', Object.keys(ids).join(', '));
} else if (comando === 'retencao') {
  console.log(aplicarRetencao(abrir()));
} else if (comando === 'backup') {
  const pasta = process.argv[3] || process.env.PASTA_BACKUP;
  if (!pasta) { console.error('Uso: node src/cli.js backup <pasta>  (ou defina PASTA_BACKUP)'); process.exit(1); }
  console.log(fazerBackup(abrir(), pasta, { dias: Number(process.env.DIAS_DE_BACKUP || DIAS_DE_BACKUP_PADRAO) }));
} else if (comando === 'restaurar') {
  const arquivo = process.argv[3];
  if (!arquivo || process.argv[4] !== '--servidor-parado') {
    console.error('Uso: node src/cli.js restaurar <arquivo.db> --servidor-parado [--sem-diario]\nPare o servidor antes: restaurar com ele rodando corrompe o banco.\n--sem-diario: aceita não ter a lista de exclusões (estudantes apagados podem voltar).');
    process.exit(1);
  }
  try {
    console.log(restaurar(arquivo, caminhoDoBanco(), { semDiario: process.argv.includes('--sem-diario'), pastaPreservado: process.env.PASTA_BACKUP }));
  } catch (e) { console.error(e.message); process.exit(1); }
} else if (comando === 'revisor') {
  try {
    const r = criarRevisor(abrir(), process.argv[3]);
    console.log(`Revisor criado. Usuário: ${r.login}\nSenha (mostrada só agora, guarde): ${r.senha}`);
  } catch (e) { console.error(e.message); process.exit(1); }
} else if (comando === 'responsavel') {
  try {
    const r = criarResponsavel(abrir(), process.argv[3]);
    console.log(`Responsável criado. Usuário: ${r.login}
Senha (mostrada só agora, entregue por canal seguro): ${r.senha}`);
  } catch (e) { console.error(e.message); process.exit(1); }
} else if (comando === 'senha') {
  try {
    const r = redefinirSenha(abrir(), process.argv[3]);
    console.log(`Senha redefinida (${r.papel} ${r.login}). Sessões encerradas.\nSenha nova (mostrada só agora, entregue por canal seguro): ${r.senha}`);
  } catch (e) { console.error(e.message); process.exit(1); }
} else if (comando === 'aviso-teste') {
  if (!process.env.AVISO_URL) { console.error('Defina AVISO_URL.'); process.exit(1); }
  const saiu = await criarAvisador({ url: validarUrlDeAviso(process.env.AVISO_URL) }).avisar('teste', { titulo: '🎒 Reforce: aviso de teste', fazer: 'Nada: é só a conferência do canal de avisos.' });
  console.log(saiu ? 'Aviso entregue ao endereço configurado. Confira se chegou no destino.' : 'O aviso não saiu.');
  process.exitCode = saiu ? 0 : 1;
} else if (comando === 'ia-teste') {
  // UMA chamada paga, com um problema inventado: confere chave, modelo e formato antes de ligar para estudantes
  const corretor = criarCorretor();
  if (!corretor) { console.error('Defina REFORCE_IA_CHAVE.'); process.exit(1); }
  const r = await corretor.avaliar({ serie: '7º ano', habilidade: 'EF07MA04', textoHabilidade: 'Resolver e elaborar problemas que envolvam operações com números inteiros.', problema: 'A temperatura era de 3 graus e caiu 8 graus. Qual é a temperatura agora?', resposta: '-5' });
  console.log(r.ok ? { modelo: r.modelo, ...r.avaliacao } : `Falhou: ${r.codigo}`);
  process.exitCode = r.ok ? 0 : 1;
} else if (comando === 'revisoes-exportar') {
  // arquivo ilegível interrompe aqui, antes de qualquer escrita
  const anteriores = existsSync(DECISOES) ? JSON.parse(readFileSync(DECISOES, 'utf8')) : [];
  const d = juntarDecisoes(anteriores, exportarDecisoes(abrir()));
  mkdirSync(dirname(DECISOES), { recursive: true });
  writeFileSync(DECISOES, JSON.stringify(d, null, 1) + '\n');
  console.log(`${d.length} decisão(ões) gravada(s) em ${DECISOES}`);
} else if (comando === 'revisoes-importar') {
  const db = abrir();
  console.log(importarDecisoes(db, JSON.parse(readFileSync(DECISOES, 'utf8'))));
} else if (comando === 'servir') {
  // Cookie Secure é o padrão. Sem HTTPS (desenvolvimento local), COOKIE_SEGURO=0 desliga, mas nunca em produção.
  // Avisos primeiro: a partir daqui, recusa ou falha na partida e queda chegam a quem opera.
  const avisador = criarAvisador({ url: process.env.AVISO_URL ? validarUrlDeAviso(process.env.AVISO_URL) : undefined, estado: join(dirname(caminhoDoBanco()), 'avisos.json') });
  let caindo = false;
  process.on('uncaughtException', async (e) => {
    process.exitCode = 1;
    console.error(e);
    if (caindo) return;
    caindo = true;
    setTimeout(() => process.exit(1), 10_000).unref();
    // só o código do erro: a mensagem fica no log, para nada pessoal sair no aviso
    await avisador.avisar('queda', { titulo: '🎒 Reforce: o servidor caiu ou não conseguiu subir', campos: [['Erro', e?.code || e?.name || 'desconhecido']], fazer: 'Ver o log do serviço na hospedagem e conferir se o site voltou.' });
    process.exit(1);
  });
  const seguro = process.env.COOKIE_SEGURO !== '0';
  if (producao && !seguro) throw new Error('Recusando iniciar: COOKIE_SEGURO=0 não é permitido com NODE_ENV=production.');
  const semRevisao = process.env.LIBERAR_SEM_REVISAO === '1';
  // Em produção, liberar conteúdo sem revisão é decisão do responsável pela operação e fica registrada: a data do aceite.
  if (producao && semRevisao && !/^\d{4}-\d{2}-\d{2}$/.test(process.env.ACEITE_SEM_REVISAO || '')) throw new Error('Recusando iniciar: LIBERAR_SEM_REVISAO=1 em produção exige ACEITE_SEM_REVISAO=AAAA-MM-DD (data da decisão de publicar sem revisão humana).');
  if (producao && !process.env.AVISO_URL) console.log('ATENÇÃO: AVISO_URL não definida; falhas só aparecem no log.');
  const db = abrir();
  if (semRevisao) {
    liberarSemRevisao(db);
    console.log('ATENÇÃO: conteúdo SEM revisão humana liberado ao estudante.' + (producao ? ` Decisão registrada em ${process.env.ACEITE_SEM_REVISAO}.` : ''));
  }
  // Toda partida carrega o que houver de novo (é idempotente). Conteúdo alterado vira versão nova e volta a
  // esperar revisão humana. Se a carga falhar, o servidor não sobe: melhor que servir conteúdo pela metade.
  carregarCatalogo(db, { ampliacao: process.env.REFORCE_AMPLIACAO === '1' });
  const carga = carregarConteudo(db, { ampliacao: process.env.REFORCE_AMPLIACAO === '1' });
  console.log(`Conteúdo: ${carga.novas} novo(s), ${carga.novas_versoes} com versão nova, ${carga.inalteradas} sem mudança.`);
  const pastaBackup = process.env.PASTA_BACKUP;
  const reapagados = reaplicarExclusoes(db, { pastaBackup });
  if (reapagados) avisador.avisar(`reapagados:${new Date().toISOString()}`, { titulo: '🎒 Reforce: estudantes apagados tinham voltado ao banco', campos: [['Quantidade', reapagados]], fazer: 'Já foram apagados de novo. Descobrir por que o banco voltou no tempo.' });
  const copiar = () => {
    if (!pastaBackup || temCopiaRecente(pastaBackup)) return;
    try { const r = fazerBackup(db, pastaBackup, { dias: Number(process.env.DIAS_DE_BACKUP || DIAS_DE_BACKUP_PADRAO) }); console.log('Backup:', r.arquivo); avisador.resolvido('backup'); } catch (e) {
      console.error('FALHA NO BACKUP:', e.message);
      avisador.avisar('backup', { titulo: '🎒 Reforce: o backup falhou', campos: [['Erro', e.code || e.name]], fazer: 'Conferir espaço e permissão do disco e rodar "node src/cli.js backup".' });
    }
  };
  if (producao && !pastaBackup) console.log('ATENÇÃO: PASTA_BACKUP não definida; nenhum backup automático será feito.');
  // A promessa de exclusão após 365 dias sem uso só vale se a rotina roda: executa na partida e a cada 24 h.
  const retencao = () => { try { const r = aplicarRetencao(db); if (r.excluidos) console.log('Retenção: contas excluídas por inatividade:', r.excluidos); avisador.resolvido('retencao'); } catch (e) {
    console.error('Falha na retenção:', e.message);
    avisador.avisar('retencao', { titulo: '🎒 Reforce: a exclusão de contas sem uso falhou', campos: [['Erro', e.code || e.name]], fazer: 'Ver o log e rodar "node src/cli.js retencao"; o prazo de 365 dias é promessa feita aos responsáveis.' });
  } };
  retencao();
  copiar();
  setInterval(retencao, 24 * 3600 * 1000).unref();
  setInterval(copiar, 3600 * 1000).unref(); // copia quando a última tiver mais de 20 h, mesmo após reinícios
  // Fora da máquina local só com HOST declarado (o hospedeiro precisa de 0.0.0.0).
  const host = process.env.HOST || '127.0.0.1';
  const corretor = criarCorretor();
  if (corretor) console.log(`Avaliação de problemas por IA LIGADA (modelo ${corretor.modelo}): cada envio é cobrado. Só vale para quem o responsável autorizar.`);
  const servidor = criarServidor(db, { corretor, limiteIaDia: /^\s*\d+\s*$/.test(process.env.REFORCE_IA_LIMITE_DIA || '') ? Number(process.env.REFORCE_IA_LIMITE_DIA) : undefined,seguro, confiarProxy: Number(process.env.CONFIAR_PROXY || 0), pastaBackup,
    aoFalhar: ({ status, area }) => avisador.avisar(`erro:${area}`, { titulo: '🎒 Reforce: erro no servidor', campos: [['Área', area], ['Código', status]], fazer: 'Ver o log do serviço na hospedagem.' }, { novoAposHoras: 1 }),
  });
  let saindo = false;
  const encerrar = () => { if (saindo) return; saindo = true; servidor.close(() => { db.close(); process.exit(0); }); setTimeout(() => process.exit(1), 10_000).unref(); };
  process.on('SIGTERM', encerrar);
  process.on('SIGINT', encerrar);
  // meia hora no ar: a próxima queda é um problema novo e avisa na hora
  servidor.once('listening', () => setTimeout(() => avisador.resolvido('queda'), 30 * 60_000).unref());
  servidor.listen(porta, host, () => console.log(`Plataforma em http://${host}:${porta}${seguro ? ' (cookies Secure; use HTTPS ou COOKIE_SEGURO=0 só em desenvolvimento)' : ''}`));
} else {
  console.log('Uso: node src/cli.js migrar | carregar | semente | retencao | backup <pasta> | restaurar <arquivo> | servir | revisor <login> | responsavel <login> | senha <login> | aviso-teste | ia-teste | revisoes-exportar | revisoes-importar   (PORTA=3000)');
}
