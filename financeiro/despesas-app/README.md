# Despesas do Villela Finance

O aplicativo fica em /finance/despesas/ e usa a sessão do Villela Finance.
No iPhone, abra a página em Safari e use **Compartilhar → Adicionar à Tela de Início**.
No Galaxy, abra a página em Chrome ou Samsung Internet e use **Instalar** ou
**Adicionar à tela inicial** no menu do navegador. A captura e o envio usam
uma conexão com o Finance.

A despesa enviada aparece em **Gastos mensais** como pendente de triagem até ser processada. O cadastro guarda o nome,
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
de OCR. O Finance extrai o texto dos PDFs digitais, incluindo a tabela de itens da NFC-e. PDFs escaneados sem texto seguem para revisão manual.

Em **Ler código fiscal**, use a câmera, uma foto do código ou a chave de
acesso de 44 dígitos. Se as barras da foto estiverem ilegíveis, o leitor tenta recuperar a chave impressa na mesma foto. O Finance consulta automaticamente a NFC-e do DF
quando o portal entrega os dados. Se a Fazenda exigir CAPTCHA ou liberar
a consulta apenas no navegador, abra o portal oficial e anexe o PDF da nota
para continuar. A leitura direta guarda o link oficial na despesa. Alguns formatos de imagem,
como HEIC, dependem de o navegador conseguir abrir a foto. Veja o registro da
[decisão técnica](OCR.md).

O aplicativo abre pela aba **Despesas** no painel assinante. O link depende do
deploy normal do backend. As tabelas são criadas na inicialização do Finance.
O teste integrado cobre captura, classificação, segregação por conta, download,
eliminação, propaganda e reenvio idempotente. A suíte roda com npm run test:finance.

## Itens do cupom e gastos mensais

Quando o leitor identifica linhas de produto, ele registra o nome, a quantidade,
a unidade e o total da linha. Ele calcula a multiplicação quando a foto informa
quantidade e preço unitário e confere se os valores observados fecham com o
cupom. Um valor ambíguo que não fecha fica marcado para revisão.
Descontos e acréscimos encontrados nos totais do cupom são mostrados em separado. Os itens são independentes do
lançamento contábil. É possível corrigir, incluir ou remover itens no botão
**Itens do cupom** sem alterar o valor lançado no razão. Uma diferença entre
a soma dos itens e o total do cupom pode apontar descontos, acréscimos ou
linhas ilegíveis e merece revisão.

Para um comprovante que já estava no sistema, abra **Itens do cupom** e
escolha **Ler itens da foto** ou **Ler itens do PDF**. PDFs enviados antes da leitura automática podem ser recuperados com **Ler dados do PDF** na triagem. Fotos compridas são lidas em partes sobrepostas.
Revise os nomes e valores identificados antes de salvar a lista.

Em **Gastos mensais**, as despesas pendentes e contabilizadas aparecem no mês
da compra. Enquanto a data do cupom estiver pendente, vale o mês do envio.
A **Lista geral** soma os valores com moeda informada e a **Lista detalhada**
soma as linhas de produto registradas. As correções feitas na triagem atualizam
o mesmo registro, inclusive quando a alteração de data muda o mês. É possível filtrar por categoria, estabelecimento
e parte do nome do produto. Os valores originais de reais e dólares aparecem
separados. Na lista detalhada sem filtro por produto, a conferência mostra
cupons com ajustes ou com diferença restante e permite abrir cada comprovante.
As duas listas oferecem **Visualizar comprovante** em outra aba e
**Baixar comprovante**.

## Conciliar cupom com o extrato

Na triagem, **Conciliar com extrato** procura saídas já importadas de contas
ativas em reais do C6 e do Mercado Pago, pelo valor e por uma janela de dez
dias em torno da data do comprovante. Em um cupom em USD o usuário informa
o valor em reais que saiu da conta. A sugestão só vira vínculo depois que
o usuário escolhe e confirma a movimentação.

Quando existe um lote contábil compatível, a conciliação usa esse lote.
Para uma saída que ainda não entrou no razão, é preciso escolher a conta
contábil da despesa. O vínculo da saída e do cupom faz parte da gravação
do lote. Uma movimentação pode vincular um único comprovante. Se tanto a
saída quanto o cupom já tiverem lotes diferentes, o aplicativo exige revisar
os lançamentos existentes antes de associá-los.

## Variação de preços da cesta

Os itens do cupom podem ter quantidade, unidade e grupo do produto.
Gramas e mililitros são comparados em quilos e litros. Os grupos vêm da
categoria do cupom quando o produto ainda não tem um grupo consistente.
A identificação usa o nome normalizado do produto, a unidade e a moeda.
Vale revisar marcas e tamanhos no nome do item para manter comparações
entre os mesmos produtos.

Escolha um mês-base e um mês final. O painel calcula o preço médio pago
por medida em cada mês e compara produtos e grupos com o mês-base. A
variação da cesta usa as quantidades compradas no mês-base e informa a
cobertura dos produtos comparáveis em cada mês. Itens sem medida ou sem
observação em ambos os meses ficam fora do cálculo de variação. As
despesas ativas com data do cupom, medida e moeda abastecem o painel e as moedas ficam separadas.
