# Requisitos Funcionais (RF)

Descrevem **o que** o sistema deve fazer. Cada requisito tem um ID estável — nunca reutilize um ID removido.

**Prioridade (MoSCoW):** Must (obrigatório) · Should (importante) · Could (desejável) · Won't (fora do escopo agora)
**Status:** Proposto · Aprovado · Em desenvolvimento · Concluído · Descartado

## Resumo

| ID | Nome | Módulo / Tela | Prioridade | Status |
| --- | --- | --- | --- | --- |
| RF-001 | Exibir o cardápio completo | Cardápio · Tela 1 | Must | Concluído |
| RF-002 | Abrir o cardápio da mesa pelo QR Code | Mesas · Tela 1 | Must | Concluído |
| RF-003 | Montar o pedido (quantidade, adicionais, observação, bebidas) | Pedidos · Tela 1 | Must | Concluído |
| RF-004 | Finalizar com forma de pagamento e valor final | Pedidos · Tela 1 | Must | Concluído |
| RF-005 | Acompanhar o pedido com tempo de espera em cores | Pedidos · Tela 1 | Must | Concluído |
| RF-006 | Receber comandas e definir tempo estimado | Pedidos · Tela 2 | Must | Concluído |
| RF-007 | Chamar o garçom | Chamados · Telas 1 e 3 | Must | Concluído |
| RF-008 | Atualizar o status do pedido | Pedidos · Tela 2 | Must | Concluído |
| RF-009 | Gerenciar mesas e gerar QR Codes | Mesas · Tela 2 | Must | Concluído |
| RF-010 | Painel com avisos e pedidos prontos | Painel · Tela 3 | Must | Concluído |
| RF-011 | Acesso restrito às telas 2 e 3 | Autenticação | Must | Concluído |
| RF-012 | Configurações operacionais | Configurações · Tela 2 | Should | Concluído |
| RF-013 | Mensagem da cozinha para o cliente | Pedidos · Telas 1 e 2 | Should | Concluído |
| RF-014 | Imprimir comanda | Pedidos · Tela 2 | Should | Concluído |
| RF-015 | Alertas sonoros | Telas 2 e 3 | Could | Concluído |
| RF-016 | Resumo de vendas do dia | Pedidos · Tela 2 | Could | Concluído |
| RF-017 | Marcar item como esgotado | Cardápio · Tela 2 | Could | Proposto |
| RF-018 | Editar cardápio (criar pratos, preço, ingredientes, foto) | Cardápio · Tela 2 | Should | Concluído |
| RF-019 | Relatórios de vendas por período | Relatórios | Could | Proposto |
| RF-020 | Pedido de delivery pelo sistema | Delivery | Won't | — |
| RF-021 | Pagamento online (Pix/cartão integrados) | Pagamentos | Won't | — |
| RF-022 | Foto de cada item do cardápio | Cardápio · Telas 1 e 2 | Should | Concluído |
| RF-023 | Mesas livres e ocupadas no painel (com chamado de garçom) | Mesas · Tela 3 | Should | Concluído |
| RF-024 | Configurar a comanda impressa (taxas, desconto, dados da loja, rodapé) | Configurações · Tela 2 | Should | Concluído |
| RF-025 | Cabeçalho do cardápio (capa, contato, WhatsApp, Instagram, avaliação), busca e produtos em cards | Cardápio · Tela 1 | Should | Concluído |
| RF-026 | Voltar à tela anterior (navegador, celular e botão "Voltar") | Navegação · Telas 1, 2 e 3 | Should | Concluído |
| RF-027 | Criar categoria do cardápio junto do novo prato | Cardápio · Tela 2 | Should | Concluído |
| RF-028 | Relatório de caixa do dia (Pix, cartão, espécie), salvo por dia, em planilha ou PDF | Pedidos · Tela 2 | Should | Concluído |

---

## RF-001 — Exibir o cardápio completo

- **Descrição:** O sistema deve exibir os 89 itens do cardápio físico (fotos em `docs/assets/mockups/`), agrupados por grupo, com número, nome, ingredientes, tamanho e preço.
- **Ator(es):** Cliente
- **Prioridade:** Must
- **Regras de negócio relacionadas:** RN-003, RN-011
- **Requisitos não funcionais relacionados:** RNF-002, RNF-007
- **Fluxo principal:**
  1. O cliente abre o cardápio (pelo QR Code ou pela raiz `/`).
  2. Toca numa categoria (os filtros ficam numa linha presa no topo, rolando para o lado, com Sucos e Outras
     bebidas primeiro) ou busca pelo nome; aparece só a categoria escolhida, em cards, dois por linha (RF-025). Ao lado
     do título da categoria, setinhas animadas mostram que dá para passar para o lado (na última, apontam para
     trás).
- **Critérios de aceite:**
  - [x] Todos os itens de 1 a 89 aparecem com o preço do cardápio físico.
  - [x] Pastéis mostram "22 cm"; especiais mostram os ingredientes descritos no cardápio.
  - [x] Sem QR Code de mesa, o cardápio é só para consulta e avisa como pedir.

## RF-002 — Abrir o cardápio da mesa pelo QR Code

- **Descrição:** Cada mesa tem um QR Code com número e token. Ao escanear, o cliente abre o cardápio já vinculado àquela mesa.
- **Ator(es):** Cliente
- **Regras de negócio relacionadas:** RN-001
- **Critérios de aceite:**
  - [x] Dado o QR da mesa 7, quando o cliente abre, então o selo "Mesa 7" aparece e o pedido vai para a mesa 7.
  - [x] Dado um token inválido ou antigo, quando abre, então vê "Mesa não encontrada" e não consegue pedir.

## RF-003 — Montar o pedido

- **Descrição:** O cliente adiciona itens ao pedido escolhendo quantidade (1 a 20), adicionais (só pastéis salgados) e observação (até 140 caracteres). Bebidas e combos entram da mesma forma, sem adicionais.
- **Ator(es):** Cliente
- **Regras de negócio relacionadas:** RN-003, RN-004
- **Fluxo principal:**
  1. Toca no item → escolhe quantidade, adicionais e observação → "Adicionar".
  2. A barra inferior mostra quantidade de itens e total parcial.
  3. No carrinho, pode aumentar, diminuir ou remover itens.
- **Fluxos alternativos:** O carrinho fica salvo no celular (por mesa) se a página for recarregada.
- **Critérios de aceite:**
  - [x] O preço do item soma os adicionais escolhidos × quantidade.
  - [x] Bebidas, doces e combos não mostram adicionais.

## RF-004 — Finalizar com forma de pagamento e valor final

- **Descrição:** Antes de enviar, o cliente vê o valor final, informa o nome (opcional) e escolhe a forma de pagamento: Espécie, Pix ou Cartão. Ao enviar, a comanda chega na cozinha com número do pedido, mesa e forma de pagamento.
- **Ator(es):** Cliente
- **Regras de negócio relacionadas:** RN-002, RN-003, RN-005, RN-009, RN-010
- **Critérios de aceite:**
  - [x] Sem forma de pagamento, o envio é bloqueado com mensagem.
  - [x] O total mostrado é igual ao total calculado no servidor.
  - [x] Pedido grande mostra o aviso "Seu pedido é grande…".

## RF-005 — Acompanhar o pedido com tempo de espera em cores

- **Descrição:** Na tela do cliente, a seção "Seus pedidos" mostra o status e o tempo de espera enviado pela cozinha ("Seu pedido sai em cerca de X minutos"), atualizado em tempo real.
- **Ator(es):** Cliente
- **Regras de negócio relacionadas:** RN-006, RN-007, RN-009
- **Critérios de aceite:**
  - [x] Verde enquanto está no prazo; amarelo com atraso até a tolerância; vermelho além da tolerância.
  - [x] Sem estimativa ainda: "A cozinha está confirmando o tempo de preparo".
  - [x] Quando fica pronto, aparece "Pronto!" e um aviso na tela.

## RF-006 — Receber comandas e definir tempo estimado

- **Descrição:** A cozinha recebe cada pedido na hora, com itens, adicionais, observações, bebidas, mesa, nome e pagamento. O pedido novo já entra "em espera" na faixa "Novos". Ao marcar "Em preparo", ele passa para a faixa "Em preparo" e o tempo começa no tempo padrão (20 min, ajustável em Configurações); ali a cozinha muda o tempo com os botões rápidos (20′, 30′, 45′) ou com "Definir", ao lado da contagem, digitando os minutos. O tempo é enviado à tela do cliente. As faixas "Novos" e "Em preparo" rolam para o lado; os prontos ficam numa lista resumida embaixo, com uma setinha para abrir o pedido.
- **Ator(es):** Cozinha
- **Regras de negócio relacionadas:** RN-006
- **Critérios de aceite:**
  - [x] Pedido novo aparece em "Novos" sem recarregar a página, com destaque e som (se ativado).
  - [x] Ao marcar "Em preparo", o pedido recebe o tempo padrão e o cliente vê a contagem.
  - [x] O tempo pode ser ajustado depois; o prazo recomeça a contar do ajuste.

## RF-007 — Chamar o garçom

- **Descrição:** O cliente toca em "Garçom"; a cozinha e o painel mostram "Mesa X solicita o garçom". Quem atender marca "Atendido" e o cliente é avisado.
- **Ator(es):** Cliente, garçom, cozinha
- **Regras de negócio relacionadas:** RN-008
- **Critérios de aceite:**
  - [x] Tocar de novo antes do atendimento não cria um segundo chamado.
  - [x] O chamado aparece na cozinha e no painel em tempo real.

## RF-008 — Atualizar o status do pedido

- **Descrição:** A cozinha dá o "check" de cada etapa: em espera tem "Em preparo" e "Pronto"; em preparo, só "Pronto"; pronto, só "Entregue". "Cancelar" fica disponível até entregar. Ao marcar "Pronto", o cliente vê na hora "Seu pedido está pronto! O garçom já vai levar até a sua mesa." Cada mudança chega na hora ao cliente e ao painel.
- **Ator(es):** Cozinha
- **Regras de negócio relacionadas:** RN-006
- **Critérios de aceite:**
  - [x] Cancelar pede confirmação.
  - [x] Pedido entregue ou cancelado vai para "Finalizados hoje" e não muda mais.

## RF-009 — Gerenciar mesas e gerar QR Codes

- **Descrição:** A cozinha cria mesas (número automático ou escolhido), remove mesas, gera novo QR Code (invalida o antigo) e imprime placas com logo, número da mesa, QR Code, espaço embaixo do QR Code para colar uma tag NFC que abre o cardápio da mesa e, embaixo e menor, o QR Code do Wi-Fi com nome e senha da rede. Na primeira execução são criadas as mesas 1 a 13.
- **Ator(es):** Cozinha / administrador
- **Regras de negócio relacionadas:** RN-001
- **Critérios de aceite:**
  - [x] O QR Code aponta para o IP da rede local configurado.
  - [x] Não é possível criar duas mesas com o mesmo número.
  - [x] Com o nome do Wi-Fi preenchido, a placa traz o QR Code que conecta o celular à rede; sem nome, ficam linhas para escrever à mão.

## RF-010 — Exibir painel de pedidos prontos

- **Descrição:** Tela para TV/monitor com duas colunas — "Avisos" e "Prontos". Em Avisos, no topo e piscando, ficam os chamados de garçom ("Mesa N solicita garçom", saem só com o botão Atendido) e os pedidos que acabaram de chegar ("Mesa N fez um pedido", com som). Quando a cozinha define o tempo, o pedido desce como "Iniciado", sem piscar, e sai de Avisos quando fica pronto. Coluna "Prontos" (Pedido N, Mesa M, primeiro nome). Prontos em ordem de chegada: o mais recente no centro, piscando; os que ficaram prontos ao mesmo tempo (até 15 s de diferença) aparecem juntos; até 3 anteriores menores embaixo. Atualiza em tempo real, com som opcional, tela cheia e modo claro/escuro. Os chamados de garçom aparecem só no painel. No rodapé ficam as mesas livres e ocupadas (RF-023).
- **Ator(es):** Clientes no salão, garçons
- **Regras de negócio relacionadas:** RN-012
- **Critérios de aceite:**
  - [x] Pedido marcado "Pronto" na cozinha aparece no painel sem recarregar.
  - [x] O painel não mostra itens nem valores.

## RF-011 — Acesso restrito às telas 2 e 3

- **Descrição:** As telas da cozinha e do painel exigem senha. É uma senha só, a da cozinha, que abre as duas telas; trocar a senha encerra todas as sessões abertas. Opcionalmente, a administração só abre a partir de IPs autorizados.
- **Ator(es):** Cozinha, painel
- **Requisitos não funcionais relacionados:** RNF-004, RNF-005
- **Critérios de aceite:**
  - [x] Sem login, `/cozinha` e `/painel` redirecionam para `/login` e a API responde 401.
  - [x] A mesma senha abre `/cozinha` e `/painel`; a antiga senha separada do painel não vale mais.
  - [x] Após 5 senhas erradas, o IP espera 5 minutos.

## RF-012 — Configurações operacionais

- **Descrição:** A cozinha ajusta: tempo padrão sugerido, tolerância de atraso (amarelo → vermelho), quantidade de pastéis para "pedido grande", endereço de rede usado nos QR Codes e as senhas.

## RF-013 — Mensagem da cozinha para o cliente

- **Descrição:** A cozinha envia um aviso curto ao cliente de um pedido (ex.: "Seu pedido é grande, vai demorar um pouco mais"). O aviso aparece no cartão do pedido na tela do cliente.

## RF-014 — Imprimir comanda

- **Descrição:** Botão "Comanda" imprime o pedido em formato de cupom (72 mm) pelo diálogo de impressão do navegador, com as taxas, o desconto, os dados da loja e o rodapé configurados (RF-024).

## RF-015 — Alertas sonoros

- **Descrição:** Cozinha e painel tocam um bipe em pedido novo, pedido pronto e chamado de garçom, depois que o usuário ativa o som (exigência dos navegadores).

## RF-016 — Resumo de vendas do dia

- **Descrição:** A cozinha vê a lista de pedidos finalizados do dia e o total vendido (soma dos entregues).

## RF-018 — Editar cardápio

- **Descrição:** Aba "Editar cardápio" da cozinha. Adiciona prato novo (categoria, nome, preço, ingredientes,
  descrição) e edita nome, preço, ingredientes, descrição e foto de qualquer prato. O cardápio do cliente se atualiza
  sozinho. Pratos do cardápio original não podem ser removidos, só editados; os pratos novos podem ser removidos.
- **Regras:** o tipo do prato sai da categoria (pastel aceita adicionais; bebida não). Preço validado e guardado em
  centavos no servidor, que continua sendo a única fonte de preço dos pedidos (RN-003). O cardápio original fica em
  `cardapio.data.js`; edições e pratos novos ficam em `dados/banco.json` (chave `cardapio`).

## RF-017 e RF-019 — Próximas versões

Esgotar item e relatórios por período estão no backlog do [plano do projeto](../plano-do-projeto.md).

## RF-022 — Foto de cada item do cardápio

- **Descrição:** Na aba "Editar cardápio" a cozinha envia, troca ou remove a foto de cada item (JPG, PNG ou WEBP, até 3 MB).
  A foto aparece na lista do cardápio e no detalhe do item na tela do cliente.
- **Critérios de aceite:** formato validado pelo conteúdo do arquivo no backend; só quem entrou com a senha envia; arquivos ficam em
  `dados/imagens/` e sobrevivem a reinícios.

## RF-023 — Mesas livres e ocupadas no painel

- **Descrição:** No rodapé do painel (`/painel`, tela 3), abaixo das colunas Avisos e Prontos, ficam todas as mesas
  cadastradas, numeradas, 7 por linha e centralizadas, para ver pedidos e mesas numa única tela. Cor da mesa:
  **verde** livre e **vermelha** ocupada. Ao tocar numa mesa, o garçom marca a mesa como livre ou ocupada. Quando o
  cliente chama o garçom (RF-007), a mesa pisca na cor em que está e a janela da mesa mostra o botão "Atendido", o
  mesmo da coluna Avisos. Atualiza em tempo real. O antigo endereço `/atendimento` leva ao painel.
- **Ator(es):** Garçons e cozinha (senha da cozinha)
- **Regras de negócio relacionadas:** RN-008, RN-013
- **Critérios de aceite:**
  - [x] A quantidade de mesas na tela é a das mesas cadastradas em Mesas e QR Codes.
  - [x] Pedido feito numa mesa livre deixa a mesa vermelha (ocupada) sozinho.
  - [x] O token do QR Code da mesa não aparece no painel.

## RF-024 — Configurar a comanda impressa

- **Descrição:** Em Configurações, a área "Comanda impressa" liga/desliga e define a porcentagem da taxa de serviço
  (garçom), da taxa de cartão e do desconto no Pix, e guarda endereço, telefone e CNPJ da loja e uma mensagem de
  rodapé. A comanda impressa (RF-014) mostra os dados da loja no topo, subtotal, cada taxa ou desconto, o total a
  pagar e o rodapé.
- **Ator(es):** Cozinha / administrador
- **Regras de negócio relacionadas:** RN-003, RN-014
- **Critérios de aceite:**
  - [x] As taxas aparecem só na comanda impressa; o total que o cliente vê no celular não muda.
  - [x] Taxa de cartão só em pedido pago com cartão; desconto só em pedido pago com Pix.
  - [x] Porcentagens de 0 a 50%, com até duas casas decimais, validadas no servidor.

## RF-025 — Cabeçalho do cardápio, busca e produtos em cards

- **Descrição:** No topo do cardápio do cliente: foto do restaurante (capa) e foto de perfil, as duas enviadas em
  Configurações → "Cardápio do cliente" (sem capa, um degradê da marca; sem foto de perfil, a logo). Ao escolher a
  foto (ou tocar na atual), abre uma janela para arrastar e dar zoom (botões, roda do mouse ou dois dedos); a foto é
  recortada no navegador no formato do topo do cardápio e só então enviada. Ao lado da foto
  de perfil, na mesma linha e do mesmo tamanho, o nome e a mesa ("Pastel do Pimenta · Mesa 5"). O botão "Salvar
  contato" traz o telefone embaixo, mais apagado, e salva o contato: no iPhone, o `.vcf` abre a tela de novo contato com
  nome e número; no Android, abre o discador com o número (o navegador só baixaria o `.vcf`); ao lado, um botão de WhatsApp. O telefone é o mesmo dos dados da loja da comanda (RF-024). Abaixo, dois
  cards de link: Instagram e avaliação no Google, que abrem os links configurados em Configurações. O Wi-Fi não
  aparece no cardápio (fica só nas placas das mesas).
  Cada elemento só aparece se o dado estiver configurado. Depois vêm a busca de produtos (nome, ingredientes, número ou
  categoria, sem diferenciar acentos) e os filtros numa linha presa no topo, com Sucos e Outras bebidas primeiro; os
  produtos aparecem em cards, dois por linha, com foto, valor, tamanho e descrição.
- **Ator(es):** Cliente; cozinha (configura)
- **Critérios de aceite:**
  - [x] Os links do Instagram e da avaliação são configurados pela cozinha e validados no servidor (só https; o do
    Instagram só com endereço do instagram.com).
  - [x] A foto de capa aceita JPG, PNG ou WEBP de até 3 MB, conferidos pelo conteúdo do arquivo.
  - [x] Sucos e Outras bebidas são os primeiros filtros; o cardápio abre em Queijo.
  - [x] Nome e senha do Wi-Fi das placas ficam gravados com maiúsculas e minúsculas como foram digitados.

## RF-026 — Voltar à tela anterior

- **Descrição:** O botão voltar do navegador e do celular leva à tela anterior, em vez de sair do sistema ou cair na
  tela de senha. Cada seção da cozinha tem endereço próprio (`/cozinha#configuracoes`) e cada categoria do cardápio
  aberta entra no histórico. O painel (para quem veio da cozinha) e a página de QR Codes têm um botão "Voltar" e abrem
  na mesma aba do navegador. O link "Painel" da cozinha leva a seção de onde a pessoa saiu (`/painel?voltar=mesas`):
  mesmo aberto em outra aba, o botão "Voltar" do painel aparece e leva àquela seção.
- **Ator(es):** Cliente, garçons e cozinha
- **Critérios de aceite:**
  - [x] Pedidos → Configurações → Painel → voltar mostra Configurações; voltar de novo mostra Pedidos.
  - [x] Painel aberto em outra aba a partir da cozinha: o botão "Voltar" aparece e abre a seção de onde saiu.
  - [x] Painel aberto direto (TV), sem vir da cozinha: não mostra o botão "Voltar".
  - [x] Depois de entrar com a senha, voltar não mostra a tela de senha.
  - [x] Com uma janela aberta (item, carrinho, comanda, mesa, foto), voltar fecha só a janela.
  - [x] Recarregar a cozinha mantém a seção aberta.

## RF-027 — Criar categoria do cardápio

- **Descrição:** No "Novo prato" da aba "Editar cardápio", o link "+ Nova categoria" abre, logo abaixo, os campos
  nome e tipo da categoria. Ao criar, a categoria já fica escolhida para o prato que vai ser adicionado.
- **Ator(es):** Cozinha
- **Regras:** o tipo (pastel salgado, pastel doce, bebida, combo ou outro) vira o tipo dos pratos da categoria e decide
  se aceitam adicionais (só pastel salgado). Não pode repetir o nome de uma categoria existente, sem contar acentos e
  maiúsculas. A categoria nova entra no fim do cardápio do cliente e só aparece para ele quando tiver um prato. Só
  categorias criadas pela cozinha e sem pratos podem ser removidas; as do cardápio original não. Ficam em
  `dados/banco.json` (chave `cardapio.categorias`).
- **Critérios de aceite:**
  - [x] Criar "Porções" e, em seguida, adicionar um prato nela sem sair do formulário.
  - [x] Nome repetido ("Frango", "frango") é recusado com mensagem.
  - [x] Categoria vazia não aparece no cardápio do cliente.
  - [x] "Remover categoria" só aparece em categoria criada pela cozinha e vazia.

## RF-028 — Relatório de caixa do dia

- **Descrição:** Na aba Pedidos, ao lado de "Finalizados hoje", o botão "Gerar relatório" mostra quanto entrou no dia
  em Pix, em cartão e em espécie (quantidade de pedidos e valor), o total, o dia e a data e hora em que foi gerado. O
  relatório fica salvo por dia; a janela tem a lista dos dias salvos para consultar os anteriores. Dá para baixar em
  planilha (CSV, abre no Excel e no Google Planilhas, com a lista dos pedidos) e salvar em PDF (pela impressão do
  navegador, em folha A4).
- **Ator(es):** Cozinha / dono
- **Regras:** entram os pedidos **entregues** feitos no dia, pelo valor dos itens (o mesmo "Total vendido" da tela;
  as taxas da comanda impressa não entram). Cancelados são só contados. Pedidos ainda em aberto não entram e o
  relatório avisa quantos eram; gerar de novo no mesmo dia substitui o relatório daquele dia. Os relatórios ficam em
  `dados/banco.json` (chave `relatorios`) e não são apagados com os pedidos antigos.
- **Critérios de aceite:**
  - [x] Gerar mostra Pix, Cartão, Espécie e o total, com dia e hora.
  - [x] Gerar de novo no mesmo dia atualiza o relatório do dia, sem duplicar.
  - [x] Os dias anteriores aparecem em "Dias salvos".
  - [x] "Baixar planilha" baixa `relatorio-AAAA-MM-DD.csv`; "Salvar PDF" abre a impressão em A4.
  - [x] Só a cozinha (com senha) gera e baixa relatórios.

## RF-020 e RF-021 — Fora do escopo

Delivery e pagamento online não fazem parte desta versão: o delivery continua pelo telefone/WhatsApp e o pagamento é feito no balcão/mesa na forma escolhida.
