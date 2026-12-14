-- Trilha guiada: testes (entrada, lição, unidade e revisão), liberação com nota mínima, reforço e professor.
CREATE TABLE provas (
  id            TEXT PRIMARY KEY,
  estudante_id  TEXT NOT NULL REFERENCES contas(id),
  tipo          TEXT NOT NULL CHECK (tipo IN ('entrada','licao','bloco','revisao')),
  componente_id TEXT NOT NULL REFERENCES componentes(id),
  serie_id      TEXT NOT NULL REFERENCES series(id),
  alvo          TEXT,                 -- código da habilidade (lição) ou identificador da unidade (bloco)
  nota          REAL,                 -- 0 a 1; NULL enquanto aberta
  criada_em     TEXT NOT NULL,
  concluida_em  TEXT
);
CREATE INDEX idx_provas_estudante ON provas(estudante_id, componente_id, criada_em);

CREATE TABLE prova_questoes (
  prova_id      TEXT NOT NULL REFERENCES provas(id) ON DELETE CASCADE,
  ordem         INTEGER NOT NULL,
  habilidade_id TEXT NOT NULL REFERENCES habilidades(id),
  tentativa_id  TEXT,
  correta       INTEGER,
  PRIMARY KEY (prova_id, ordem)
);

-- Habilidade liberada (nota mínima atingida). Volta em 7, 21 e 60 dias; errar na revisão retira a liberação.
CREATE TABLE liberacoes_hab (
  estudante_id    TEXT NOT NULL REFERENCES contas(id),
  habilidade_id   TEXT NOT NULL REFERENCES habilidades(id),
  nota            REAL NOT NULL,
  liberada_em     TEXT NOT NULL,
  proxima_revisao TEXT,
  etapa           INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (estudante_id, habilidade_id)
);

-- Fila do que está fraco. prioridade 2 = pré-requisito puxado porque os erros se repetiram.
CREATE TABLE reforcos (
  estudante_id  TEXT NOT NULL REFERENCES contas(id),
  habilidade_id TEXT NOT NULL REFERENCES habilidades(id),
  prioridade    INTEGER NOT NULL DEFAULT 1,
  motivo        TEXT NOT NULL,
  criado_em     TEXT NOT NULL,
  PRIMARY KEY (estudante_id, habilidade_id)
);

-- Resultado do teste de entrada: de que série em diante a trilha cobra.
CREATE TABLE entradas (
  estudante_id  TEXT NOT NULL REFERENCES contas(id),
  componente_id TEXT NOT NULL REFERENCES componentes(id),
  serie_inicio  TEXT NOT NULL REFERENCES series(id),
  concluida_em  TEXT NOT NULL,
  PRIMARY KEY (estudante_id, componente_id)
);

-- Professor: conta de adulto marcada; só enxerga estudantes que um responsável vinculou a ele.
CREATE TABLE professores (
  conta_id TEXT PRIMARY KEY REFERENCES contas(id)
);
CREATE TABLE vinculos_professor (
  professor_id TEXT NOT NULL REFERENCES contas(id),
  estudante_id TEXT NOT NULL REFERENCES contas(id),
  criado_em    TEXT NOT NULL,
  PRIMARY KEY (professor_id, estudante_id)
);
