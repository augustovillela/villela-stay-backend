-- Conteúdo versionado (aulas e itens), pré-requisitos e acesso (login, sessões).

ALTER TABLE atividades ADD COLUMN funcao        TEXT;                 -- sondagem | pratica | transferencia | reavaliacao (itens)
ALTER TABLE atividades ADD COLUMN familia       TEXT;
ALTER TABLE atividades ADD COLUMN dificuldade   INTEGER;
ALTER TABLE atividades ADD COLUMN transferencia INTEGER NOT NULL DEFAULT 0;
ALTER TABLE atividades ADD COLUMN ativa         INTEGER NOT NULL DEFAULT 1;
ALTER TABLE atividades ADD COLUMN hash_conteudo TEXT;
CREATE INDEX idx_atividades_hab ON atividades(habilidade_id, tipo, ativa);

-- Um percurso pode mirar uma habilidade específica (ex.: recuperar EF01MA05 dentro de Matemática).
ALTER TABLE percursos ADD COLUMN habilidade_id TEXT REFERENCES habilidades(id);

-- Pré-requisitos entre habilidades (decisão pedagógica do curso, a revisar).
CREATE TABLE pre_requisitos (
  habilidade_id TEXT NOT NULL REFERENCES habilidades(id),
  requisito_id  TEXT NOT NULL REFERENCES habilidades(id),
  origem        TEXT NOT NULL,
  PRIMARY KEY (habilidade_id, requisito_id),
  CHECK (habilidade_id <> requisito_id)
);

ALTER TABLE contas ADD COLUMN login        TEXT;
ALTER TABLE contas ADD COLUMN segredo_hash TEXT;                    -- scrypt: sal$hash
CREATE UNIQUE INDEX idx_contas_login ON contas(login) WHERE login IS NOT NULL;

CREATE TABLE sessoes (
  token_hash TEXT PRIMARY KEY,           -- sha256 do token; o token em si nunca é gravado
  conta_id   TEXT NOT NULL REFERENCES contas(id),
  csrf       TEXT NOT NULL,
  criada_em  TEXT NOT NULL,
  expira_em  TEXT NOT NULL
);
CREATE INDEX idx_sessoes_conta ON sessoes(conta_id);

-- Evita registrar duas vezes a mesma tentativa (reenvio de formulário, clique duplo).
-- Só tentativas e reavaliações: uma tentativa pode ter várias pistas (mesmo tentativa_id, tipo 'pista').
CREATE UNIQUE INDEX idx_eventos_tentativa ON eventos(json_extract(payload_json, '$.tentativa_id'))
  WHERE tipo IN ('tentativa', 'reavaliacao') AND json_extract(payload_json, '$.tentativa_id') IS NOT NULL;
