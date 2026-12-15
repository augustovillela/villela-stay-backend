# Despesas do Villela Finance

O aplicativo fica em /finance/despesas/ e usa a sessão do Villela Finance.
No iPhone, abra a página em Safari e use **Compartilhar → Adicionar à Tela de Início**.
No Galaxy, abra a página em Chrome ou Samsung Internet e use **Instalar** ou
**Adicionar à tela inicial** no menu do navegador. A captura e o envio usam
uma conexão com o Finance.

A despesa enviada fica pendente até ser processada. O cadastro guarda o nome,
a data, o local, a categoria, a moeda e o valor original em centavos. Categorias
são compartilhadas na empresa. Cada pasta pertence à categoria em que foi criada.
O comprovante é opcional e aceita foto ou PDF de até 8 MB. Apenas usuários
autenticados com acesso à empresa podem baixá-lo.

Na triagem, **Processar** abre a revisão das contas contábeis. Para a despesa em
USD o responsável informa o valor em reais a contabilizar. A despesa mantém os
dois valores. A confirmação grava o lote no razão e vincula o registro móvel
na mesma transação. O comprovante continua disponível na aba Contabilizadas.

**Só propaganda** arquiva o item e o comprovante em uma aba própria. **Eliminar**
retira o item da triagem e apaga o comprovante na base ativa. As duas ações deixam
registro de auditoria. Uma despesa contabilizada deve seguir o fluxo de estorno
do razão caso precise de correção.

## Leitura de cupom e locais

**Ler e enviar à triagem** tenta extrair o estabelecimento, a data, o valor total
e a moeda de uma foto antes de enviá-la. O app sugere uma categoria entre as
categorias já cadastradas quando há uma correspondência clara. Na ausência de
uma leitura confiável, o comprovante segue para a triagem com os campos pendentes.
O catálogo de locais pertence a cada empresa e fica disponível no seletor do
lançamento manual e da triagem. Na triagem é possível cadastrar um novo local
usando a sugestão lida como ponto de partida.

A leitura roda no navegador com Tesseract.js e um modelo em português servido
pelo próprio Finance. As fotos e os dados não são enviados a um serviço externo
de OCR. PDFs anexados seguem para revisão manual. Alguns formatos de imagem,
como HEIC, dependem de o navegador conseguir abrir a foto. Veja o registro da
[decisão técnica](OCR.md).

O aplicativo abre pela aba **Despesas** no painel assinante. O link depende do
deploy normal do backend. As tabelas são criadas na inicialização do Finance.
O teste integrado cobre captura, classificação, segregação por conta, download,
eliminação, propaganda e reenvio idempotente. A suíte roda com npm run test:finance.
