-- Descrição completa das figuras (acessibilidade). Desligada por padrão: a descrição completa diz a quantidade
-- de elementos e, em itens de contagem, entrega a resposta. O responsável liga para quem precisar.
ALTER TABLE contas ADD COLUMN descricao_completa INTEGER NOT NULL DEFAULT 0;
