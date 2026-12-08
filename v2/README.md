# Meu Controle Financeiro 2.0

A interface React utiliza o mesmo documento `public.orcamentos` e a mesma RPC `save_orcamento` da versão publicada. Os lançamentos, regras mensais, exceções, compras, parcelas e históricos mantêm o formato existente. A projeção de um ano futuro é calculada ao consultar a planilha e não grava cópias dos lançamentos recorrentes.

## Desenvolvimento e verificação

Execute na pasta `v2` com Node.js 20 ou superior:

```sh
npm ci
npm test
npm run build
npm run dev
```

Para testar autenticação e persistência, copie `.env.example` para `.env.local` e configure a URL e a chave publicável de um projeto Supabase de teste. Esse projeto deve usar o esquema em `../db/schema.sql`. Cadastre a URL da aplicação nas URLs de redirecionamento permitidas pelo Auth. O build lê as variáveis do Vite e o projeto de destino é definido em tempo de compilação. Sem configuração, a interface não abre uma conexão com o Supabase.

## Compatibilidade

O orçamento e os editores usam as regras compartilhadas com a aplicação da raiz. A aba Cartões filtra as linhas da planilha, com os totais do orçamento completo preservados. Mudar a aba, o tema, o ano ou o mês de referência não salva alterações financeiras.

Na aba Orçamento anual, ative **Editar na célula** ou pressione **F2** em uma célula de conta. **Enter** salva o valor ou a soma para o mês selecionado. **Esc** ou sair da célula cancela a edição. O formulário de detalhes continua disponível quando o modo de edição na célula está desativado. As faturas continuam no editor de cartões.

Ao repetir uma conta ou cobrança de cartão, é possível informar o último mês, inclusive. Para alterar essa data em uma recorrência existente, escolha **Este mês e os próximos**. Um último mês vazio mantém a recorrência sem data de término.

## Conflito de revisão

Quando outra sessão salva primeiro, a API devolve HTTP 409 com o código `PT409` e a interface pede para atualizar os dados. Para instalações existentes, use a [migração da função de salvamento](../db/migrations/20261203185739_budget_revision_http_conflict.sql) no ambiente de teste. Ela substitui a definição de `save_orcamento`, preservando as permissões, o formato do documento e as linhas existentes. Instalações novas já recebem a função atualizada pelo `db/schema.sql`.

## Testar pelo GitHub

Abra a branch [v2-react no GitHub](https://github.com/raphdis-git/meu-controle-financeiro/tree/v2-react) e escolha **Code → Codespaces → Create codespace on v2-react**. A configuração instala as dependências, inicia o Vite e encaminha a porta 5173 de forma privada. Quando o ambiente estiver pronto, abra **Meu Controle Financeiro v2** na aba **Ports**. Use uma conta de teste e valores fictícios.

## Publicar no GitHub Pages

Na pasta `v2`, execute `npm run build:pages`. O comando usa a configuração pública do Supabase definida para a v2 e atualiza o `index.html` na raiz e os arquivos compilados em `web-v2/assets`. Inclua esses arquivos no commit da publicação. O endereço principal serve a v2. A versão anterior está em `legacy.html`, com sua configuração de banco original.

## Importar o orçamento do Excel

Em **Orçamento anual → Importar lote**, selecione a planilha `.xlsx` com a aba **Orçamento Raphael & Aira** ou um lote JSON já preparado. O navegador lê o arquivo e mostra a conferência antes de gravar. A leitura usa os valores salvos no Excel, associa detalhes de cartão quando conciliados e inclui **Divórcio · Casa** e **Divórcio · Empréstimo** quando a aba correspondente está presente. Fórmulas com erro, comentários e abas de credenciais ficam fora. O arquivo original permanece no navegador.
