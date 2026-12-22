// =====================================================================
// Clientes — uma tela só com quem paga e quem estuda no grupo:
// compradores de livros (Livraria), alunos dos cursos (Academy) e
// assinantes de cada sistema. Portal Staff → Administração → 👥 Clientes.
//
//   GET /staff/api/clientes       lista normalizada + totais + estado das fontes
//   GET /staff/api/clientes.csv   a mesma seleção, em planilha
//   POST /staff/api/clientes/uiclap   recebe o extrato da Uiclap (só grava)
//   POST /staff/api/clientes/scale    recebe repasses da parceria com a Scale (só grava)
//
// Os produtos são SOMENTE LIDOS, e a lista SÓ SAI COM SESSÃO DE ADMIN. A
// PUBLISH_KEY não lê nada aqui:
// chave de automação não lê base de clientes (é dado pessoal de todos os
// sistemas de uma vez). Montagem no server.js:
//
//   require('./clientes').montar(app, { requireAuth, requireAdmin, requirePublishOrAdmin, registrarAuditoria,
//     emailsInternos: () => lerUsuarios().map((u) => u.email) });
// =====================================================================
'use strict';
const motor = require('./motor');
const uiclap = require('./uiclap');
const scale = require('./scale');

const R = '/staff/api/clientes';

function montar(app, deps = {}) {
  const { requireAuth, requireAdmin, requirePublishOrAdmin, registrarAuditoria = () => {}, emailsInternos, origena } = deps;
  if (!requireAuth || !requireAdmin) throw new Error('clientes.montar: faltam deps (requireAuth, requireAdmin).');
  motor.configurar({ ...(emailsInternos ? { emailsInternos } : {}), ...(origena ? { origena } : {}) });

  // A chave que serve às automações não lê cliente. Recusa ANTES de olhar a
  // sessão quando o pedido vem só com a chave — 403, e não 401, para ficar
  // claro que não é falta de login: é proibido por esse caminho.
  const semChave = (req, res, next) => {
    res.set('Cache-Control', 'no-store, private');
    res.set('X-Robots-Tag', 'noindex');
    if (req.headers['x-publish-key'] && !(req.cookies && req.cookies.staff_token)) {
      return res.status(403).json({ erro: 'A chave de automação não dá acesso à base de clientes. Entre no Portal Staff como administrador.' });
    }
    return next();
  };
  const admin = [semChave, requireAuth, requireAdmin];
  const erro = (res, e) => res.status(500).json({ erro: 'Falha ao montar a lista de clientes.', detalhe: String((e && e.message) || '').slice(0, 200) });

  app.get(R, ...admin, async (req, res) => {
    try { res.json(await motor.consultar(req.query)); } catch (e) { erro(res, e); }
  });
  app.get(`${R}.csv`, ...admin, async (req, res) => {
    try {
      const { texto, linhas } = await motor.csv(req.query);
      // Auditoria SEM dado pessoal: quem exportou, quantas linhas e com que recorte.
      const f = motor.lerFiltros(req.query);
      registrarAuditoria(req, 'clientes.exportar', `${linhas} linha(s)${f.sistema.length ? ' · ' + f.sistema.join(',') : ''}${f.de || f.ate ? ` · ${f.de || '…'} a ${f.ate || '…'}` : ''}`);
      res.set('Content-Type', 'text/csv; charset=utf-8');
      res.set('Content-Disposition', `attachment; filename="clientes-grupo-villela-stay-${new Date().toISOString().slice(0, 10)}.csv"`);
      res.send(texto);
    } catch (e) { erro(res, e); }
  });
  // Entrada do extrato da Uiclap. Aceita a chave de automação porque SÓ GRAVA
  // venda (sem dado de comprador) e responde apenas contagens.
  if (requirePublishOrAdmin) {
    app.post(`${R}/uiclap`, requirePublishOrAdmin, (req, res) => {
      try {
        const r = uiclap.importar(req.body && req.body.linhas);
        motor._int.limparCache();
        registrarAuditoria(req, 'clientes.uiclap', `${r.novas} venda(s) nova(s) de ${r.vendas}`);
        res.json(r);
      } catch (e) {
        res.status(e.invalido ? 400 : 500).json({ erro: e.invalido ? e.message : 'Falha ao gravar o extrato.' });
      }
    });
  }
  // Repasses da parceria com a Scale Ltda (lançados à mão). Mesma lógica: só grava.
  if (requirePublishOrAdmin) {
    app.post(`${R}/scale`, requirePublishOrAdmin, (req, res) => {
      try {
        const r = scale.importar(req.body && req.body.repasses);
        motor._int.limparCache();
        registrarAuditoria(req, 'clientes.scale', `${r.novos} repasse(s) novo(s) de ${r.recebidos}`);
        res.json(r);
      } catch (e) {
        res.status(e.invalido ? 400 : 500).json({ erro: e.invalido ? e.message : 'Falha ao gravar o repasse.' });
      }
    });
  }
  console.log('[clientes] montado —', `${motor.catalogo().length} fontes no catálogo`);
}

module.exports = { montar, motor };
