-- Consentimento do responsável (LGPD, art. 14) e registro de exclusões sem dados pessoais.

CREATE TABLE consentimentos (
  id             TEXT PRIMARY KEY,
  responsavel_id TEXT NOT NULL REFERENCES contas(id),
  estudante_id   TEXT NOT NULL REFERENCES contas(id),
  versao_texto   TEXT NOT NULL,        -- qual redação foi aceita (o texto fica em src/contas.js; a validar com advogado)
  aceito_em      TEXT NOT NULL
);
CREATE INDEX idx_consent_estudante ON consentimentos(estudante_id);

-- Prova de que a exclusão aconteceu, SEM identificar ninguém.
CREATE TABLE exclusoes_log (
  id              TEXT PRIMARY KEY,
  executada_em    TEXT NOT NULL,
  motivo          TEXT NOT NULL,       -- pedido_do_responsavel | retencao_inatividade
  eventos_apagados INTEGER NOT NULL
);
