// Registro dos artigos do blog, na ordem de exibição do hub /blog.html.
// Para publicar um novo artigo: crie content/blog/<slug>.js (copie um existente)
// e adicione o require aqui. O build.js gera a página e atualiza hub, sitemap e menu.
module.exports = [
  // retirado do site a pedido do Augusto (21/12/2026): feito com aulas incompletas
  // require('./formacao-completa-gastronomia-villela-table'),
  require('./quantas-vezes-pedir-para-refazer'),
  require('./os-especialistas-mentem'),
  require('./ia-nao-substitui-voce'),
  require('./autismo-passo-a-passo'),
  require('./autismo-direitos-df'),
  require('./arquitetura'),
  require('./roteiros'),
  require('./gastronomia'),
  require('./paisagismo'),
  require('./personalidades'),
  require('./containers'),
  require('./domo-geodesico'),
  require('./hospedagem-profissional'),
];
