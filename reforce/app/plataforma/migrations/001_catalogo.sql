-- Catálogo curricular: séries, componentes, habilidades, unidades e histórico de versões.
-- Tudo aqui é derivado de ../catalogo/habilidades.json e pode ser recarregado sem perder dados de estudantes.

CREATE TABLE series (
  id           TEXT PRIMARY KEY,            -- EF1..EF9, EM1..EM3
  etapa        TEXT NOT NULL,
  rotulo       TEXT NOT NULL,
  ordem        INTEGER NOT NULL,
  faixa_etaria TEXT NOT NULL DEFAULT ''
);

CREATE TABLE componentes (
  id       TEXT PRIMARY KEY,                -- slug estável
  nome     TEXT NOT NULL,
  area     TEXT NOT NULL,
  opcional INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE catalogo_versoes (
  versao       TEXT PRIMARY KEY,            -- hash do arquivo de origem
  carregada_em TEXT NOT NULL,
  total        INTEGER NOT NULL,
  origem       TEXT NOT NULL
);

CREATE TABLE habilidades (
  id                            TEXT PRIMARY KEY,   -- HAB-<código oficial>, estável
  codigo_oficial                TEXT NOT NULL UNIQUE,
  componente_id                 TEXT NOT NULL REFERENCES componentes(id),
  etapa                         TEXT NOT NULL,
  bloco_oficial                 TEXT NOT NULL,      -- ano, bloco ou etapa como na fonte
  unidade_oficial               TEXT NOT NULL DEFAULT '',
  objeto_conhecimento           TEXT NOT NULL DEFAULT '',
  competencia_em                TEXT NOT NULL DEFAULT '',
  texto_oficial                 TEXT NOT NULL,
  texto_confiavel               INTEGER NOT NULL DEFAULT 1,
  fonte                         TEXT NOT NULL,
  localizacao_fonte             TEXT NOT NULL DEFAULT '',
  distribuicao                  TEXT NOT NULL,      -- nao_aplicavel | proposta_regra_v1_ordem_oficial | ...
  status_producao               TEXT NOT NULL DEFAULT 'nao_iniciada',
  status_verificacao_pedagogica TEXT NOT NULL DEFAULT 'nao_iniciada',
  status_revisao_humana         TEXT NOT NULL DEFAULT 'pendente',
  hash_registro                 TEXT NOT NULL,
  versao_catalogo               TEXT NOT NULL REFERENCES catalogo_versoes(versao)
);
CREATE INDEX idx_hab_componente ON habilidades(componente_id);

CREATE TABLE habilidade_versoes (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  habilidade_id   TEXT NOT NULL REFERENCES habilidades(id),
  versao_catalogo TEXT NOT NULL,
  registro_json   TEXT NOT NULL,                    -- como estava ANTES da mudança
  registrada_em   TEXT NOT NULL
);

-- Em quais séries do curso cada habilidade é trabalhada e com que papel.
CREATE TABLE habilidade_serie (
  habilidade_id TEXT NOT NULL REFERENCES habilidades(id),
  serie_id      TEXT NOT NULL REFERENCES series(id),
  papel         TEXT NOT NULL,                      -- introducao | consolidacao | aprofundamento | serie_unica
  introducao    INTEGER NOT NULL,
  PRIMARY KEY (habilidade_id, serie_id)
);
CREATE INDEX idx_hs_serie ON habilidade_serie(serie_id);

-- Unidade = (série, componente, unidade temática/prática/competência).
CREATE TABLE unidades (
  id            TEXT PRIMARY KEY,
  serie_id      TEXT NOT NULL REFERENCES series(id),
  componente_id TEXT NOT NULL REFERENCES componentes(id),
  nome          TEXT NOT NULL,
  ordem         INTEGER NOT NULL
);
CREATE INDEX idx_un_serie_comp ON unidades(serie_id, componente_id);

CREATE TABLE unidade_habilidade (
  unidade_id    TEXT NOT NULL REFERENCES unidades(id),
  habilidade_id TEXT NOT NULL REFERENCES habilidades(id),
  PRIMARY KEY (unidade_id, habilidade_id)
);
