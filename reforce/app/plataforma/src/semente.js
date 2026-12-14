import { randomUUID } from 'node:crypto';
import { hashSenha } from './seguranca.js';

export const SENHA_DEMO = 'demo-local-apenas';

/**
 * Contas SINTÉTICAS para desenvolvimento e testes. Nenhum dado real de criança entra aqui.
 * Recusa rodar em produção.
 */
export function criarContasDemonstrativas(db, { agora = new Date().toISOString(), senha = SENHA_DEMO } = {}) {
  if (process.env.NODE_ENV === 'production') throw new Error('contas demonstrativas não podem ser criadas em produção');
  const ids = {};
  const hash = hashSenha(senha);
  const conta = (login, papel, nome) => {
    const ja = db.prepare('SELECT id FROM contas WHERE login = ?').get(login);
    if (ja) return (ids[login] = ja.id);
    const id = randomUUID();
    db.prepare('INSERT INTO contas (id, papel, nome_exibicao, criada_em, login, segredo_hash) VALUES (?,?,?,?,?,?)').run(id, papel, nome, agora, login, hash);
    return (ids[login] = id);
  };
  const matricula = (id, serie) =>
    db.prepare('INSERT OR IGNORE INTO matriculas (estudante_id, serie_id, ano_letivo) VALUES (?,?,2026)').run(id, serie);
  const vinculo = (r, e) => db.prepare('INSERT OR IGNORE INTO vinculos (responsavel_id, estudante_id, criado_em) VALUES (?,?,?)').run(r, e, agora);

  const resp = conta('resp.demo', 'responsavel', 'Responsável Demo');
  const ana = conta('ana.demo', 'estudante', 'Ana (demo)');
  const bruno = conta('bruno.demo', 'estudante', 'Bruno (demo)');
  const carla = conta('carla.demo', 'estudante', 'Carla (demo)');
  const outro = conta('resp.outro', 'responsavel', 'Outro responsável (demo)');
  const dani = conta('dani.demo', 'estudante', 'Dani (demo)');
  conta('revisor.demo', 'editor', 'Revisor (demo)');
  matricula(ana, 'EF3'); matricula(bruno, 'EM1'); matricula(carla, 'EF7'); matricula(dani, 'EF3');
  vinculo(resp, ana); vinculo(resp, bruno); vinculo(resp, carla); vinculo(outro, dani);
  return ids;
}
