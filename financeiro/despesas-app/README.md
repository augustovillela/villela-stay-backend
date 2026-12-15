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

O aplicativo abre pela aba **Despesas** no painel assinante. O link depende do
deploy normal do backend. As tabelas são criadas na inicialização do Finance.
O teste integrado cobre captura, classificação, segregação por conta, download,
eliminação, propaganda e reenvio idempotente. A suíte roda com npm run test:finance.
