'use strict';
// ============================================================================
// Estatísticas dos canais do YouTube do Grupo Villela Stay.
//
// Quem COLETA é uma Tarefa do Windows local (stays\youtube-coletar.ps1), que lê
// a API do YouTube e manda um "retrato" do dia para cá. O servidor só guarda e
// calcula a evolução — nunca fala com o Google, então não guarda credencial.
//
//   POST /staff/api/youtube/retrato   (PUBLISH_KEY ou admin)  grava o retrato do dia
//   GET  /staff/api/youtube?dias=30   (marketing/ti/ceo)      relatório de evolução
//
// Um retrato por canal por dia (regravar no mesmo dia substitui). Só números
// públicos de canal e de vídeo: nenhum dado pessoal de espectador.
// ============================================================================
const fs = require('fs');
const path = require('path');

const ARQ = 'youtube-retratos.json';
const RETENCAO_DIAS = 800;

const ehDia = (s) => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));
const num = (v) => { const n = Number(v); return Number.isFinite(n) && n >= 0 ? Math.round(n) : 0; };
const texto = (v, max) => String(v == null ? '' : v).slice(0, max);

function recuar(dia, n) {
  const d = new Date(dia + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() - n);
  return d.toISOString().slice(0, 10);
}

/** Valida e normaliza o retrato de UM canal vindo do coletor. */
function normalizarCanal(c) {
  if (!c || !/^UC[\w-]{20,30}$/.test(String(c.id || ''))) return null;
  const videos = Array.isArray(c.videos) ? c.videos.slice(0, 600).map(v => ({
    id: texto(v.id, 20), titulo: texto(v.titulo, 120), publicado: texto(v.publicado, 25),
    views: num(v.views), likes: num(v.likes), comentarios: num(v.comentarios),
    playlist: texto(v.playlist, 80),
  })).filter(v => v.id) : [];
  return {
    id: c.id, nome: texto(c.nome, 80), inscritos: num(c.inscritos),
    inscritosOcultos: !!c.inscritosOcultos,
    views: num(c.views), totalVideos: num(c.totalVideos), videos,
  };
}

function criar(DATA_DIR) {
  const arq = path.join(DATA_DIR, ARQ);

  function ler() {
    try { return JSON.parse(fs.readFileSync(arq, 'utf8')); } catch { return { dias: {} }; }
  }
  function gravar(db) {
    const corte = recuar(new Date().toISOString().slice(0, 10), RETENCAO_DIAS);
    for (const d of Object.keys(db.dias)) if (d < corte) delete db.dias[d];
    const tmp = arq + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(db));
    fs.renameSync(tmp, arq);
  }

  /** Grava (ou substitui) o retrato do dia. Devolve quantos canais entraram. */
  function registrar(corpo) {
    const dia = ehDia(corpo && corpo.dia) ? corpo.dia : new Date().toISOString().slice(0, 10);
    const canais = (Array.isArray(corpo && corpo.canais) ? corpo.canais : []).map(normalizarCanal).filter(Boolean);
    if (!canais.length) throw new Error('Nenhum canal válido no retrato.');
    const db = ler();
    const doDia = db.dias[dia] || {};
    for (const c of canais) doDia[c.id] = c;
    db.dias[dia] = doDia;
    db.ultimo = { em: new Date().toISOString(), dia, canais: canais.length };
    gravar(db);
    return { dia, canais: canais.length };
  }

  /** Relatório de evolução no período pedido. */
  function relatorio(dias) {
    const db = ler();
    const diasGravados = Object.keys(db.dias).sort();
    if (!diasGravados.length) return { vazio: true, canais: [], ultimo: null };
    const hoje = diasGravados[diasGravados.length - 1];
    const de = recuar(hoje, dias);
    // retrato-base = o mais antigo dentro da janela (ou o primeiro que existir)
    const base = diasGravados.find(d => d >= de) || diasGravados[0];

    const ids = new Set();
    for (const d of diasGravados) Object.keys(db.dias[d]).forEach(i => ids.add(i));

    const canais = [...ids].map(id => {
      const atual = db.dias[hoje][id] || (() => { for (let i = diasGravados.length - 1; i >= 0; i--) if (db.dias[diasGravados[i]][id]) return db.dias[diasGravados[i]][id]; })();
      const ini = (db.dias[base] && db.dias[base][id]) || atual;
      const serie = diasGravados.filter(d => d >= de && db.dias[d][id]).map(d => ({
        dia: d, views: db.dias[d][id].views, inscritos: db.dias[d][id].inscritos, videos: db.dias[d][id].totalVideos,
      }));
      const antigos = {};
      (ini.videos || []).forEach(v => { antigos[v.id] = v; });
      const lista = (atual.videos || []).map(v => ({
        ...v, ganho: v.views - (antigos[v.id] ? antigos[v.id].views : 0), novo: !antigos[v.id],
      }));
      return {
        id, nome: atual.nome, inscritos: atual.inscritos, inscritosOcultos: atual.inscritosOcultos,
        views: atual.views, totalVideos: atual.totalVideos,
        ganhoViews: atual.views - ini.views, ganhoInscritos: atual.inscritos - ini.inscritos,
        ganhoVideos: atual.totalVideos - ini.totalVideos,
        comparavel: base !== hoje,
        serie,
        maisVistos: [...lista].sort((a, b) => b.views - a.views).slice(0, 10),
        emAlta: [...lista].filter(v => v.ganho > 0).sort((a, b) => b.ganho - a.ganho).slice(0, 10),
        curtidas: lista.reduce((s, v) => s + v.likes, 0),
        comentarios: lista.reduce((s, v) => s + v.comentarios, 0),
      };
    }).sort((a, b) => b.views - a.views);

    return { vazio: false, periodo: { de: base, ate: hoje, dias }, ultimo: db.ultimo || null, canais };
  }

  return { registrar, relatorio, ler };
}

module.exports = { criar, normalizarCanal };

/** Monta as rotas. deps: { DATA_DIR, requireAuth, podeArea, requirePublishOrAdmin }. */
module.exports.montarRotas = function montarRotas(app, deps) {
  const { DATA_DIR, requireAuth, podeArea, requirePublishOrAdmin } = deps;
  const yt = criar(DATA_DIR);

  app.post('/staff/api/youtube/retrato', requirePublishOrAdmin, (req, res) => {
    try { res.json({ ok: true, ...yt.registrar(req.body) }); }
    catch (e) { res.status(400).json({ erro: e.message }); }
  });

  app.get('/staff/api/youtube', requireAuth, (req, res) => {
    if (!['marketing', 'ti', 'ceo'].some(a => podeArea(req.user, a))) return res.status(403).json({ erro: 'Sem acesso.' });
    const dias = Math.min(400, Math.max(1, parseInt(req.query.dias, 10) || 30));
    try { res.json(yt.relatorio(dias)); }
    catch (e) { console.error('[youtube-stats]', e); res.status(500).json({ erro: e.message }); }
  });
};
