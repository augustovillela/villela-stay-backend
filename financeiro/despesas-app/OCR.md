# Decisão técnica — leitura de cupons no navegador

O fluxo precisa receber uma foto sem exigir a digitação de dados financeiros
e manter os campos sujeitos à revisão humana. O extrator do Villela Docs
lê texto embutido em documentos e não reconhece fotos de cupons.

Adotamos Tesseract.js com o modelo em português da mesma família de pacotes.
Os arquivos do motor e do modelo são servidos por caminhos estáticos
versionados do Villela Finance. Escolhemos a execução no navegador para que
a imagem não precise passar por outro provedor e para evitar trabalho de OCR
no processo Node do Finance. O extrator produz candidatos a partir do texto
da imagem. A transcrição integral não é armazenada pelo Finance.

A triagem aceita campos pendentes até a revisão. A migração copia todos os
registros existentes, com os anexos e vínculos contábeis, em uma transação.
O razão continua exigindo a classificação completa, valor e confirmação do
usuário. A leitura local tem um prazo e a triagem recebe o comprovante mesmo
se o motor não conseguir ler a foto ou se o navegador não abrir o formato.
