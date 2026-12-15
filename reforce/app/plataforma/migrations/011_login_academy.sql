-- Login único com a Villela Academy: a conta do Reforce passa a apontar para o usuário da Academy.
-- Só o identificador vai para cá — o Reforce continua sem guardar e-mail nem telefone.
ALTER TABLE contas ADD COLUMN academy_id TEXT;
CREATE UNIQUE INDEX idx_contas_academy ON contas(academy_id) WHERE academy_id IS NOT NULL;

-- Passes de entrada já usados (cada um vale uma vez só).
CREATE TABLE sso_usados (
  nonce     TEXT PRIMARY KEY,
  expira_em TEXT NOT NULL
);
