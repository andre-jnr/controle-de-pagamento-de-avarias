# Controle de pagamento de avarias

Controle do saldo de avaria de hortifruti por fornecedor (Divino e Carlos Adriano):

> **saldo do último fechamento + inclusões (avarias) − abatimentos (produtos pagos pelo fornecedor) = saldo atual**

## Fechamentos

Um **fechamento** é cada vez que o saldo é enviado ao fornecedor (tela *Fechamentos* → **Registrar fechamento**):

- escolhe-se a data até onde vai o fechamento (normalmente o dia do envio);
- o sistema mostra saldo anterior + inclusões − abatimentos = saldo a enviar;
- se o saldo combinado com o fornecedor for outro, marca-se "saldo diferente" e informa o valor (a diferença fica registrada como ajuste);
- o **saldo enviado vira o saldo inicial do próximo fechamento**;
- lançamentos até a data do fechamento ficam **travados** (cadeado). Para corrigir, desfaz-se o último fechamento.

Se o último envio aconteceu antes de usar o sistema, registre esse envio como fechamento, com a data e o saldo informado.

No topo dá para ver **por Fechamento** (padrão: período em aberto ou um fechamento anterior) ou **por Mês** (calendário).
Os fechamentos entram no backup.

- **Porta:** 3015 (`PORT` no `.env`)
- **Dados do SISMOURA (somente leitura):** unidade **Parque Dez**, definida no `.env`
- **Iniciar local:** `Abrir Controle de Avarias.bat` ou `python app.py` → http://localhost:3015

## Publicar no servidor (Windows)

1. Copie a pasta do projeto para o servidor (o servidor precisa enxergar o SQL Server do Parque Dez).
2. Tenha o Python 3.10+ instalado.
3. Crie o `.env` a partir do `.env.example` (ou copie o `.env` deste computador).
4. Clique duas vezes em `servidor\instalar.bat` e confirme o pedido de administrador.

Sobe sozinho ao ligar o computador (tarefa agendada "Controle de avarias (3015)"), reinicia se cair,
e fica acessível em http://NOME-DO-SERVIDOR:3015. Log: `logs\servidor.log`.
Para atualizar: copie os arquivos novos e rode o `instalar.bat` de novo.
Para remover: `servidor\desinstalar.bat` (não apaga dados).

> Os lançamentos de avaria e abatimento ficam no navegador de **cada computador** que acessar.
> Defina um computador para os lançamentos (ou use o backup para levar os dados).

## De onde vem cada informação

| Informação | Origem |
| --- | --- |
| Produtos do fornecedor | SISMOURA: tudo o que o fornecedor já entregou nas notas de entrada (`Entrada_Produto` / `Entrada_Produto_Itens`) |
| Histórico de compras | SISMOURA: itens das notas de entrada do fornecedor (data, nota, item, quantidade, valor unitário, valor final) |
| Preço sugerido na avaria/abatimento | Última compra do item com aquele fornecedor até a data do lançamento |
| Avarias, abatimentos, saldo de implantação | Lançados na página, salvos no navegador (localStorage) |

Cada fornecedor tem um **código SISMOURA** (`Codigo_Fornecedor` das notas), configurado em *Fornecedores e dados*:

| Fornecedor | Código SISMOURA (Parque Dez) |
| --- | --- |
| Divino | 3563 (DIVINO HORTIFRUTI) |
| Carlos Adriano | 442 (CARLOS ADRIANO RODRIGUES DA ROCHA) |

Para um fornecedor novo: *Fornecedores e dados → Novo fornecedor*, informe o código e clique em **Buscar**. O nome é conferido no SISMOURA.

## Telas

| Tela | Para quê |
| --- | --- |
| **Painel** | Saldo do período escolhido (em aberto, um fechamento ou um mês), por fornecedor; lista de fechamentos (ou evolução mês a mês); itens com mais avaria; extrato com saldo corrido (imprimir/exportar). |
| **Fechamentos** | Período em aberto de cada fornecedor, registro de fechamento (envio ao fornecedor) e histórico com desfazer. |
| **Avarias** | Lançar a avaria: data, fornecedor, item (pesquisa pelo código ou nome entre os produtos do fornecedor), quantidade, valor unitário da época, valor total. |
| **Abatimentos** | Lançar o que o fornecedor entregou para abater, com o valor unitário da época do pagamento. |
| **Histórico de compras** | Notas de entrada do fornecedor no SISMOURA, por mês ou histórico completo. Botão **Atualizar** busca de novo no banco. |
| **Produtos** | Produtos que o fornecedor entrega, com a última compra, o número de compras e as avarias lançadas. |
| **Fornecedores e dados** | Código SISMOURA, saldo de implantação, backup e restauração. |

## Atalhos e avisos

- **Tab** no campo Item escolhe a primeira sugestão e vai para a quantidade; **↑ ↓ Enter** navegam na lista.
- **Esc** cancela a edição de um lançamento. **Ctrl+B** recolhe/expande o menu lateral.
- Avaria de um item cuja **última compra foi de outro fornecedor**: aparece um aviso com o botão "Trocar para…", e o sistema pede confirmação ao lançar.
- Lançamento **repetido** (mesmo dia, fornecedor, item e quantidade) e **data no futuro** também são avisados.
- Excluir um lançamento mostra **Desfazer** por alguns segundos.
- Sair de uma tela com algo digitado e não salvo pede confirmação.
- Em telas pequenas o menu vira uma gaveta (botão ☰).

## Primeira instalação

1. Python 3 instalado. Na pasta do projeto: `pip install -r requirements.txt`
2. Crie o `.env` a partir do `.env.example` (porta, unidade e login do banco). Já está criado para o Parque Dez.
3. Teste a conexão: `python app.py --testar`
4. Abra com `Abrir Controle de Avarias.bat`.
5. Em *Fornecedores e dados*, informe o saldo de avaria que já está em aberto com cada fornecedor e o mês de início.

## Onde ficam os lançamentos

Avarias e abatimentos ficam no `localStorage` do navegador **deste computador**, para o endereço `http://localhost:3015`. Por isso:

- use sempre o mesmo navegador/computador e o mesmo endereço;
- faça **backup** com frequência em *Fornecedores e dados → Baixar backup* (arquivo `.json`);
- para levar para outro computador, restaure o backup lá.

Produtos e compras não entram no backup: vêm sempre do SISMOURA.

## Estrutura

```
app.py                     servidor (Flask; Waitress com --producao) e rotas da API
.env / .env.example        porta, unidade e login do banco (o .env não vai para o git nem para o navegador)
requirements.txt
backend/
  config.py                lê o .env
  banco.py                 conexão somente leitura com o SQL Server
  consultas.py             fornecedor (Pessoa) e itens das notas de entrada
web/                       tudo o que o navegador recebe
  index.html
  assets/favicon.svg
  css/                     base, layout, componentes, impressão
  js/
    utils.js               formatação de moeda, datas, CSV
    store.js               avarias, abatimentos, fornecedores (localStorage) e cálculo do saldo
    sismoura.js            busca produtos e compras na API e guarda em memória
    ui.js                  ícones, avisos, modal e busca de produtos
    app.js                 navegação e filtros
    periodo.js             período do topo (fechamento em aberto, fechamento anterior ou mês)
    views/                 painel, fechamentos, lançamentos, compras, produtos, fornecedores
```

## API

| Rota | Retorno |
| --- | --- |
| `GET /api/status` | unidade e se o `.env` está completo |
| `GET /api/fornecedor/<codigo>` | nome do fornecedor no SISMOURA |
| `GET /api/fornecedor/<codigo>/compras` | itens das notas de entrada (cache de `CACHE_MINUTOS`; `?atualizar=1` força nova consulta) |
