# Cardápio Digital Tech — Cardápio Digital 3D

Aplicação estática (HTML, CSS e JavaScript ES Modules) integrada ao Supabase. Não exige etapa de build.

## Estrutura publicada
- `index.html` e `style.css` na raiz.
- Aplicação em `js/main.js`, `js/admin.js`, `js/menu.js` e `js/lib.js`.
- Dependências empacotadas em `js/vendor/` (sem dependência de CDN para o Supabase e QR Code).
- Testes em `tests/app.test.mjs`.

## Publicação
Vercel: preset **Other**, sem comando de build e diretório de saída `.`.
Local: `npx serve .`.

Em Supabase > Authentication > URL Configuration, configure a URL publicada em Site URL e Redirect URLs. Para produção, configure SMTP próprio para confirmação e recuperação de senha.

## Banco de dados
Projeto Supabase: `qldymbvmzvkuukdmakfe` (região `sa-east-1`).
O esquema já aplicado está versionado nos arquivos `schema.sql` e `v2.sql`, na raiz deste repositório. Não reaplique esses scripts sobre um banco com dados sem revisar as migrações primeiro.

Com tamanhos cadastrados, o preço do tamanho é utilizado e a promoção não se aplica. O pedido e o total são recalculados no servidor.

## Testes
Execute `npm install` e `npm test`. Os testes cobrem o cardápio, integração cliente Supabase simulada, sacola, envio de pedido, QR Code e abas administrativas.
Fora do alcance dos testes automáticos: AR em aparelhos Android/iPhone, upload real, envio de e-mail e sincronização em tempo real entre dispositivos.

## Modelos 3D
Arquivos GLB devem utilizar medidas em metros e ter até 15 MB. No iPhone, USDZ é preferível; quando não existir USDZ, a compatibilidade depende do dispositivo e do navegador.

## Limitações funcionais conhecidas
Ainda não estão implementados: subcategorias, galeria de imagens por produto, biblioteca compartilhada de modelos 3D, horários automáticos, múltiplos usuários por restaurante, personalização de tipografia/estilo dos cards, geração de PDF diretamente pelo sistema (há impressão do navegador) e limite de pedidos por minuto.
