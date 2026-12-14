-- Revisão humana do conteúdo. Registro append-only: vale a decisão mais recente de cada (atividade, versão).
-- Conteúdo alterado ganha versão nova e volta a ficar pendente.

CREATE TABLE revisoes_conteudo (
  id               TEXT PRIMARY KEY,
  atividade_id     TEXT NOT NULL,
  atividade_versao INTEGER NOT NULL,
  decisao          TEXT NOT NULL CHECK (decisao IN ('aprovado','devolvido')),
  observacao       TEXT NOT NULL DEFAULT '',
  revisor_nome     TEXT NOT NULL,                  -- sem chave para contas: decisões importadas sobrevivem a outro banco
  decidida_em      TEXT NOT NULL,
  FOREIGN KEY (atividade_id, atividade_versao) REFERENCES atividades(id, versao)
);
CREATE INDEX idx_revisoes_conteudo ON revisoes_conteudo(atividade_id, atividade_versao, decidida_em);
