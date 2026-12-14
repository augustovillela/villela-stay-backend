-- Tentativas emitidas pelo servidor: o cliente não escolhe id, item nem contexto.
-- Uma tentativa pertence a um estudante e a um item; só pode ser respondida uma vez.

CREATE TABLE tentativas (
  id              TEXT PRIMARY KEY,
  estudante_id    TEXT NOT NULL REFERENCES contas(id),
  habilidade_id   TEXT NOT NULL REFERENCES habilidades(id),
  item_id         TEXT NOT NULL,
  item_versao     INTEGER NOT NULL,
  contexto        TEXT NOT NULL CHECK (contexto IN ('diagnostico','pratica','reavaliacao','revisao')),
  percurso_id     TEXT REFERENCES percursos(id),
  item_repetido   INTEGER NOT NULL DEFAULT 0,
  emitida_em      TEXT NOT NULL,
  respondida_em   TEXT,
  FOREIGN KEY (item_id, item_versao) REFERENCES atividades(id, versao)
);
CREATE INDEX idx_tentativas_estudante ON tentativas(estudante_id, emitida_em);
CREATE INDEX idx_tentativas_abertas ON tentativas(estudante_id, habilidade_id, contexto) WHERE respondida_em IS NULL;

-- Pistas são consultadas por tentativa a cada resposta.
CREATE INDEX idx_eventos_pista ON eventos(json_extract(payload_json, '$.tentativa_id')) WHERE tipo = 'pista';
