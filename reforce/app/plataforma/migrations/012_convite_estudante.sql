-- Estudante convidado pelo e-mail da Academy: guarda só o HASH do e-mail (nunca o endereço) até a primeira entrada.
ALTER TABLE contas ADD COLUMN convite_hash TEXT;
CREATE UNIQUE INDEX idx_contas_convite ON contas(convite_hash) WHERE convite_hash IS NOT NULL;
