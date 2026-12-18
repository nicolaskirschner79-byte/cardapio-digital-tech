# Cardápio Digital 3D
Site estático (sem build) + Supabase (projeto `qldymbvmzvkuukdmakfe`, sa-east-1). Bibliotecas ficam em `js/vendor` (sem CDN, exceto o model-viewer, carregado só ao abrir o 3D).

## Publicar
Vercel: preset "Other", sem comando de build. Local: `npx serve .`
Supabase > Authentication > URL Configuration: coloque a URL publicada em Site URL e Redirect URLs. Configure um SMTP próprio (o e-mail padrão só envia para a equipe).

## Banco
Aplicar em ordem: `supabase/schema.sql`, `supabase/v2.sql` (já aplicados no projeto).
Preço: com tamanhos, vale o preço do tamanho (promoção não se aplica). Pedido e total são recalculados no servidor.

## Testes
`npm i && npm test` (telas em jsdom + cliente Supabase real com rede simulada + QR). Banco: testado direto no Postgres com rollback.
Fora do alcance dos testes automáticos: AR em Android/iPhone, upload real, e-mail, tempo real entre abas.

## Modelos 3D
GLB em metros, até 15 MB. Se enviar USDZ, a escala do painel não vale nele (no iPhone sem USDZ o sistema converte e aplica a escala).

## Não implementado
Subcategorias, galeria, biblioteca 3D, horário automático, vários usuários por restaurante, tipografia e estilo de cards configuráveis, PDF gerado pelo sistema (usa impressão), limite de pedidos por minuto.
