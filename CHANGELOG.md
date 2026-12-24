# Changelog

Todas as mudanças relevantes deste projeto são registradas aqui.

Formato baseado em [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/) e versionamento [SemVer](https://semver.org/lang/pt-BR/).

## [Não lançado]

### Adicionado
- Relatório de caixa do dia (RF-028): botão "Gerar relatório" em "Finalizados hoje" com quanto entrou em Pix, cartão e
  espécie, o total, o dia e a hora. Fica salvo por dia (lista "Dias salvos") e pode ser baixado em planilha (CSV) ou
  salvo em PDF.
- Novo layout do cardápio do cliente (RF-025): foto do restaurante editável em Configurações → "Cardápio do cliente",
  foto de perfil editável com o nome e a mesa na mesma linha, botão "Salvar contato" com o telefone da comanda
  dentro e botão de WhatsApp, cards de link do Instagram e da avaliação no Google (configurados em Configurações), busca de produtos, filtros numa linha presa no topo (Sucos e
  Outras bebidas primeiro) e produtos em cards, dois por linha, com foto, valor, tamanho e descrição.

- Janela de ajuste da foto de capa e de perfil do cardápio: ao escolher a foto, arrasta para posicionar e dá zoom
  antes de enviar; tocar na foto atual ajusta de novo.
- Cardápio: setinhas animadas ao lado do título da categoria indicando que dá para passar para o lado.
- Criar categoria do cardápio (RF-027): no "Novo prato", "+ Nova categoria" pede o nome e o tipo (pastel salgado, pastel
  doce, bebida, combo ou outro) e já deixa a categoria escolhida para o prato. Categoria criada e vazia pode ser
  removida; sem pratos, ela não aparece para o cliente.
- Configurações → "Comanda impressa": telefone e CNPJ se formatam enquanto digita, nos padrões (00) 00000-0000
  (ou (00) 0000-0000 para fixo) e 00.000.000/0000-00.

- Voltar (RF-026): o botão voltar do navegador e do celular leva à tela anterior em todas as telas. Na cozinha volta de
  seção em seção, no cardápio volta à categoria anterior e, com uma janela aberta, fecha só a janela. Botão "Voltar" no
  painel (para quem veio da cozinha) e na página de QR Codes.

### Alterado
- Painel: o botão "Voltar" não some mais quando o painel é aberto em outra aba. O link "Painel" da cozinha leva a
  seção atual e o voltar do painel (botão e navegador) traz de volta para ela.
- Cozinha, aba Pedidos: novo fluxo e layout em faixas. O pedido novo já entra em espera (saiu o botão "Em espera"),
  com "Em preparo" e "Pronto". Em preparo, o tempo começa no padrão (20 min), com atalhos 20′/30′/45′ e "Definir"
  ao lado da contagem; saíram os +5′/+10′/+15′ e o "Somar". Prontos ficam numa lista resumida com setinha para abrir
  o pedido e só o botão "Entregue" (saíram "Avisar cliente" e "Indo para a mesa"). As faixas Novos e Em preparo
  rolam para o lado. No cliente, o pronto avisa que o garçom já vai levar até a mesa.
- Painel: a coluna Avisos ganhou barra de rolagem própria; com muitos avisos, rola só ela e a tela fica parada.
- Cardápio, "Seus pedidos": enquanto a cozinha não confirma o tempo, a caixa fica dourada com uma ampulheta animada e
  "Aguarde" pequeno embaixo (antes o texto vazava da caixa cinza).
- "Salvar contato" no Android abre o discador com o número, em vez de baixar o arquivo `.vcf`. No iPhone continua o
  `.vcf`, que o Safari já abre como novo contato com nome e número.
- Uma senha só: a senha da cozinha abre a cozinha e o painel. A senha separada do painel e a variável `SENHA_PAINEL`
  deixam de existir; trocar a senha em Configurações encerra todas as sessões, inclusive a TV do painel.
- Configurações: saíram os avisos "Taxas só na comanda" e "O telefone é o mesmo da comanda"; "Senhas de acesso" virou
  "Senha de acesso", sem escolher cozinha ou painel.
- "Abrir painel" saiu dos ícones do topo da cozinha e virou o item "Painel" no menu, depois de Configurações. No painel,
  o "Voltar" virou ícone de seta, junto dos ícones de tema, som e tela cheia.
- Tema, som, "Abrir painel" e tela cheia viraram botões de ícone na cozinha, no painel e no cardápio; "Sair" ganhou ícone.
  O botão de som agora também silencia.
- Textos de ajuda da cozinha e das configurações removidos ou resumidos; na página de QR Codes, "Voltar" e "Imprimir"
  ficam alinhados aos campos do Wi-Fi e com a mesma altura.
- Painel e "Imprimir QR Codes" abrem na mesma aba do navegador, para o voltar funcionar.
- A tela de senha não fica no histórico: voltar não cai mais nela depois de entrar.
- Títulos das abas do navegador sem "— Pastel do Pimenta": só o nome da tela (Cardápio, Painel de pedidos,
  Mesa 5). Na cozinha o título acompanha a seção aberta: Pedidos, Mesas e QR Codes, Cardápio, Configurações.

### Corrigido
- Nome e senha do Wi-Fi apareciam só em maiúsculas nos campos e na placa impressa; agora ficam como foram digitados.
  O Wi-Fi das placas fica salvo no servidor, não só no navegador.
- Finalizados hoje: botão "Ver comanda" em cada pedido abre a comanda na tela (com taxas e totais) e permite
  imprimir de novo.
- Configurações → "Comanda impressa" (RF-024): taxa de serviço do garçom, taxa de cartão (só no cartão) e desconto
  no Pix (só no Pix), cada um com liga/desliga e porcentagem, mais endereço, telefone, CNPJ e mensagem de rodapé. A
  comanda impressa mostra subtotal, taxas e total a pagar; o total do cliente no celular não muda (RN-014).
- Mesas no rodapé do painel (RF-023): todas as mesas numeradas em verde (livre) e vermelho (ocupada), 7 por linha,
  com botões livre/ocupada, para ver pedidos e mesas numa única tela. Pedido novo deixa a mesa livre ocupada
  (RN-013); chamado de garçom faz a mesa piscar na cor dela, com botão "Atendido". O endereço `/atendimento` leva ao
  painel.
- Aba "Editar cardápio" na cozinha: criar pratos novos e editar nome, preço, ingredientes, descrição e foto (RF-018).
  O cardápio do cliente se atualiza sozinho.
- Tempo manual na cozinha: digitar os minutos ("Definir") e somar tempo ao prazo (+5′, +10′, +15′ ou "Somar").
- Painel: pedido novo aparece na hora em Avisos ("Mesa N fez um pedido"), piscando; ao iniciar o tempo desce como
  "Iniciado" e sai quando fica pronto.
- Modo claro e escuro com botão no cardápio, na cozinha e no painel.
- Fotos dos itens do cardápio, enviadas pela cozinha (RF-022).
- Placa do QR Code com campos de nome e senha do Wi-Fi (ou linhas em branco para preencher à mão).
- Placa da mesa: QR Code em cima, espaço redondo embaixo para colar a tag NFC do cardápio ("Aproxime o celular"),
  textos de chamada numa caixa e QR Code do Wi-Fi, menor, embaixo, que conecta o celular à rede
  (rota `POST /api/cozinha/wifi/qrcode`).

### Alterado
- Fonte Saira Semi Condensed embutida e todo o texto em caixa alta.
- Cardápio: topo só com logo e número da mesa; uma categoria por vez, trocando pelos filtros, pelas setas ou arrastando
  para o lado; rodapé com contatos na mesma fonte e cor e crédito "Desenvolvido por Joel M. Miranda"; seção de
  adicionais removida da lista (continuam no pedido do pastel); bebidas sem texto de exemplo na observação.
- Cozinha: chamados de garçom saíram da cozinha; QR Code das mesas sem o link escrito.
- Painel: coluna "Em preparo" virou "Avisos" (chamados de garçom); prontos em ordem de chegada, o mais recente no
  centro piscando (vários ao mesmo tempo aparecem juntos) e até 3 anteriores menores embaixo.

### Removido
- Todos os emojis da interface.

## [1.0.0] - 2026-12-18

### Adicionado
- Tela 1 (cliente): cardápio completo com 89 itens, pedido com quantidade, adicionais e observação, bebidas e combos,
  forma de pagamento (Espécie, Pix, Cartão), acompanhamento com tempo de espera em cores e botão "Chamar garçom".
- Tela 2 (cozinha/admin): comandas em tempo real, tempo estimado, status, mensagem ao cliente, impressão de comanda,
  mesas com QR Code (13 iniciais), placas para impressão, configurações e troca de senhas.
- Tela 3 (painel): pedidos em preparo e prontos, chamados de garçom, som e tela cheia.
- Login com senhas da cozinha e do painel, restrição opcional por IP (`ADMIN_IPS`) e limite de tentativas.
- Executáveis para Windows e Linux com atalhos de inicialização.
- Documentação: requisitos, regras de negócio, design system, ADRs, arquitetura, modelo de dados, API e plano.

<!--
Categorias: Adicionado | Alterado | Descontinuado | Removido | Corrigido | Segurança

## [1.0.0] - AAAA-MM-DD
### Adicionado
- ...
-->

[Não lançado]: https://github.com/joelmirandaa/CardapioPimenta/compare/v1.0.0...HEAD
[1.0.0]: https://github.com/joelmirandaa/CardapioPimenta/releases/tag/v1.0.0
