-- Dicas "você sabia?" em post-it: o que cada conta já viu e quem pediu para não ver mais.
CREATE TABLE dicas_vistas (
  conta_id TEXT NOT NULL REFERENCES contas(id) ON DELETE CASCADE,
  dica     TEXT NOT NULL,
  vista_em TEXT NOT NULL,
  PRIMARY KEY (conta_id, dica)
);
CREATE TABLE dicas_desligadas (
  conta_id TEXT PRIMARY KEY REFERENCES contas(id) ON DELETE CASCADE
);
