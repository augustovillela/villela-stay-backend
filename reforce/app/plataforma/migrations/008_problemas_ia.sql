-- Problemas elaborados pelo estudante e avaliados por IA. Só existe com autorização própria do responsável.
CREATE TABLE consentimentos_ia (
  estudante_id TEXT PRIMARY KEY REFERENCES contas(id),
  responsavel_id TEXT NOT NULL REFERENCES contas(id),
  versao_texto TEXT NOT NULL,
  aceito_em TEXT NOT NULL
);
CREATE TABLE problemas_criados (
  id TEXT PRIMARY KEY,
  estudante_id TEXT NOT NULL REFERENCES contas(id),
  habilidade TEXT NOT NULL,
  problema TEXT NOT NULL,
  resposta TEXT NOT NULL,
  avaliacao_json TEXT,
  precisa_de_adulto INTEGER NOT NULL DEFAULT 0,
  modelo TEXT,
  criado_em TEXT NOT NULL
);
CREATE INDEX problemas_criados_estudante ON problemas_criados (estudante_id, criado_em);
-- Contadores de chamadas (teto de gasto). Ficam fora dos textos: apagar o texto não zera o limite.
CREATE TABLE ia_uso (
  dia TEXT NOT NULL,
  estudante_id TEXT NOT NULL, -- '' é o total de todos
  total INTEGER NOT NULL,
  PRIMARY KEY (dia, estudante_id)
);
