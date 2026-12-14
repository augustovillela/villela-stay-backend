# Reforce dentro do backend

Curso de reforço escolar em `reforce.villelastay.com.br`, acesso só por convite.

- `app/` é **cópia** de `dados/academy/curso-reforco/plataforma` (src, migrations). Não editar aqui: editar lá e copiar.
- Conteúdo e lista de vídeos: `pacote/conteudo.json.gz` no bucket privado `reforce-videos`
  (`node scripts/publicar_conteudo_r2.mjs` no projeto do curso). **Este repositório é público: conteúdo não entra aqui.**
- Envs: `REFORCE_R2_ENDPOINT`, `REFORCE_R2_BUCKET`, `REFORCE_R2_CHAVE`, `REFORCE_R2_SEGREDO`. `REFORCE_OFF=1` desliga.
- Conta de família: `POST /staff/api/reforce/conta` `{ "usuario": "...", "novaSenha": false }` (admin ou PUBLISH_KEY; `novaSenha` só admin).
