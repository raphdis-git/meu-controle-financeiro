# Integração Bradesco — prévia isolada

Esta função de teste recebe uma mensagem já encaminhada pelo Atalhos do iPhone e devolve os dados interpretados. **Não grava nenhum dado, não consulta a API bancária e não acessa o orçamento.** Não há dependências externas. O formato foi derivado de dois padrões de avisos de compra aprovada; exemplos versionados são fictícios.

## Teste local

Na raiz do repositório, execute:

    node --test supabase/functions/bradesco-preview/bradesco.test.mjs

## Implantação de teste (não realizada automaticamente)

Configure no painel Edge Functions > Secrets os valores privados:
- BRADESCO_PREVIEW_TOKEN: segredo aleatório, exclusivo da integração, com pelo menos 32 caracteres.
- BRADESCO_PREVIEW_SENDER: identificador exato devolvido pela variável Remetente do iOS. Em um teste com mensagem simulada, configure apenas o remetente de teste; troque para o identificador real posteriormente.
- BRADESCO_PREVIEW_CARD_LAST4: quatro últimos dígitos do cartão autorizado.

Nunca publique os valores, não use credenciais de banco e não compartilhe o token em capturas de tela. O remetente é um filtro adicional, não uma prova criptográfica de que o Bradesco enviou a mensagem.

No Supabase CLI, com o projeto de teste confirmado, implante apenas esta função com verificação JWT desativada (a função exige seu próprio token no cabeçalho x-integration-token):

    supabase functions deploy bradesco-preview --no-verify-jwt --project-ref REF_DO_PROJETO

Confirme com um POST sem token (401 quando configurada; 503 sem segredos) e um POST autorizado com dados de teste (200). Não utilize dados reais antes de validar os filtros e o funcionamento com o iPhone bloqueado.

## Atalho do iPhone

Gatilho Mensagem contém BRADESCO CARTOES: COMPRA APROVADA; execução imediata. Gere uma UUID a cada novo evento, antes da ação de rede. Use Obter Conteúdo de URL (POST, JSON):
- URL: https://REF_DO_PROJETO.supabase.co/functions/v1/bradesco-preview
- Cabeçalho x-integration-token: token privado
- message: Conteúdo da Mensagem
- sender: Remetente da Mensagem (representação textual exata, ainda a validar no iOS)
- eventId: UUID gerada antes do envio

O cliente deve reutilizar a mesma UUID em eventual reenvio técnico do mesmo evento. Não derive a UUID do texto: duas compras legítimas podem resultar em textos iguais. Ainda não há fila persistente no celular nem deduplicação de gravação — a prévia não grava.

## Semântica
- Valores em centavos inteiros.
- O numeral EM N X representa a quantidade de parcelas. O valor do SMS é provisoriamente interpretado como total, a confirmar com a fatura correspondente. Sem marcador de parcelas, assume-se uma parcela apenas para previsão.
- O valor total é distribuído exatamente em centavos; o banco pode aplicar outra distribuição ou encargos.
- A descrição conserva os dados de estabelecimento e local, sem supor que sabemos separá-los.
- Datas do SMS são tratadas como horário local sem aplicar um deslocamento UTC arbitrário.
- Não interpreta recusas, estornos, outras moedas ou mensagens fora do formato conhecido.
- O mês de cada parcela não é determinado, pois depende da data real de fechamento.

## Próximo passo antes de ativar produção

Confirmar formato do SMS, origem e captura no iPhone, comparar com a fatura correta, depois implementar uma caixa de entrada por usuário e cartão com RLS e chave única do evento, gravação atômica junto à revisão do orçamento, conciliação com lançamentos manuais, estornos e faturas. Manter o Apple Wallet fora da primeira versão. Nunca apagar compras por igualdade de data/valor/descrição. Não armazenar dados de cartão completos, senha bancária ou código de autenticação.
