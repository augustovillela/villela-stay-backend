-- Contas, vínculos, percursos e eventos pedagógicos.
-- Princípios: dados mínimos, pseudônimo no lugar de nome real, exclusão agendável, nenhum dado de terceiros.

CREATE TABLE contas (
  id             TEXT PRIMARY KEY,
  papel          TEXT NOT NULL CHECK (papel IN ('responsavel','estudante','editor')),
  nome_exibicao  TEXT NOT NULL,                     -- apelido; não exigir nome civil
  criada_em      TEXT NOT NULL,
  excluir_apos   TEXT                               -- retenção: data a partir da qual os dados podem ser apagados
);

-- Só o vínculo explícito dá a um responsável acesso ao estudante.
CREATE TABLE vinculos (
  responsavel_id TEXT NOT NULL REFERENCES contas(id),
  estudante_id   TEXT NOT NULL REFERENCES contas(id),
  criado_em      TEXT NOT NULL,
  PRIMARY KEY (responsavel_id, estudante_id)
);

-- Série em que o estudante está matriculado na escola (distinta da série do conteúdo que estuda).
CREATE TABLE matriculas (
  estudante_id TEXT PRIMARY KEY REFERENCES contas(id),
  serie_id     TEXT NOT NULL REFERENCES series(id),
  ano_letivo   INTEGER NOT NULL
);

CREATE TABLE percursos (
  id                TEXT PRIMARY KEY,
  estudante_id      TEXT NOT NULL REFERENCES contas(id),
  tipo              TEXT NOT NULL CHECK (tipo IN ('recuperacao','reforco','adiantamento','manutencao')),
  componente_id     TEXT NOT NULL REFERENCES componentes(id),
  serie_conteudo_id TEXT NOT NULL REFERENCES series(id),
  unidade_id        TEXT REFERENCES unidades(id),
  estado            TEXT NOT NULL DEFAULT 'ativo',
  origem            TEXT NOT NULL DEFAULT 'escolha',   -- escolha | recomendacao
  criado_em         TEXT NOT NULL
);
CREATE INDEX idx_percurso_estudante ON percursos(estudante_id);

-- Atividade versionada: o evento aponta para a versão exata que o estudante viu.
CREATE TABLE atividades (
  id            TEXT NOT NULL,
  versao        INTEGER NOT NULL,
  tipo          TEXT NOT NULL,                       -- aula | pratica | sondagem | diagnostico | reavaliacao
  habilidade_id TEXT NOT NULL REFERENCES habilidades(id),
  conteudo_json TEXT NOT NULL,
  criada_em     TEXT NOT NULL,
  PRIMARY KEY (id, versao)
);

-- Registro append-only: reconstrói o percurso sem depender de estado derivado.
CREATE TABLE eventos (
  id                TEXT PRIMARY KEY,
  estudante_id      TEXT NOT NULL REFERENCES contas(id),
  percurso_id       TEXT REFERENCES percursos(id),
  habilidade_id     TEXT NOT NULL REFERENCES habilidades(id),
  serie_conteudo_id TEXT NOT NULL REFERENCES series(id),
  atividade_id      TEXT,
  atividade_versao  INTEGER,
  tipo              TEXT NOT NULL,                   -- tentativa | feedback | revisao_agendada | reavaliacao
  resultado         TEXT,                            -- correta | incorreta | parcial | avaliacao_humana
  pistas_usadas     INTEGER NOT NULL DEFAULT 0,
  transferencia     INTEGER NOT NULL DEFAULT 0,      -- item em formato ou contexto novo
  payload_json      TEXT NOT NULL DEFAULT '{}',
  ocorrido_em       TEXT NOT NULL,
  FOREIGN KEY (atividade_id, atividade_versao) REFERENCES atividades(id, versao)
);
CREATE INDEX idx_evento_estudante ON eventos(estudante_id, habilidade_id, ocorrido_em);

CREATE TABLE revisoes_agendadas (
  id            TEXT PRIMARY KEY,
  estudante_id  TEXT NOT NULL REFERENCES contas(id),
  habilidade_id TEXT NOT NULL REFERENCES habilidades(id),
  prevista_para TEXT NOT NULL,
  intervalo_dias INTEGER NOT NULL,
  realizada_em  TEXT
);
