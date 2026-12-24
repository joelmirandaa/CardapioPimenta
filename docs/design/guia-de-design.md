# Guia de Design e Padrão Visual — Pastel do Pimenta

> Design system oficial do projeto. O agente de design ([agents/design.md](../../agents/design.md)) segue este documento. Os tokens estão implementados em [`public/css/base.css`](../../public/css/base.css).

## 1. Identificação do projeto

- **Nome do projeto:** Cardápio Pimenta
- **Descrição:** Cardápio digital com pedido pela mesa, comandas da cozinha e painel de pedidos prontos.
- **Objetivo principal:** Agilizar o pedido no salão e dar ao cliente visibilidade do tempo de espera.
- **Público-alvo:** Clientes do salão (celular), equipe da cozinha (tablet/computador), salão (TV).
- **Localização:** Rua 23 de Novembro, anexo ao estádio — Cametá, Pará.
- **Tipo de aplicação:** (x) Sistema Web local ( ) Site ( ) SaaS (x) Aplicativo (executável local)
- **Tecnologias utilizadas:** Node.js, HTML, CSS e JavaScript puros, Server-Sent Events.
- **Frameworks e bibliotecas:** Nenhum framework de UI. Única biblioteca: `qrcode` (servidor).
- **Responsável pelo projeto:** dono do repositório `joelmirandaa/CardapioPimenta`.

## 2. Identidade visual

- **Nome da marca:** Pastel do Pimenta
- **Slogan:** *Muito recheio, muito sabor* · Mais de 50 sabores
- **Descrição da identidade:** Mascote pimenta-chef sorridente segurando um pastel, letreiro dourado com serifa clássica sobre fundo preto. Clima de lanchonete paraense, divertido e caloroso.
- **Personalidade visual:** (x) Acolhedora (x) Moderna ( ) Minimalista ( ) Corporativa ( ) Tecnológica
- **Logo oficial:** [`docs/assets/logo/logo-pastel-do-pimenta-original.jpg`](../assets/logo/logo-pastel-do-pimenta-original.jpg); versões web em `public/assets/logo-256.webp` e `logo-512.webp`.
- **Variações da logo:** Só a versão circular colorida (não há versão horizontal ou monocromática ainda).
- **Regras de utilização:** Sempre sobre fundo escuro, recortada em círculo com anel dourado (`box-shadow: 0 0 0 2px var(--cor-dourado)`). Tamanho mínimo 44 px.
- **Elementos que devem ser preservados:** Pimenta-chef, pastel, letreiro "PASTEL DO PIMENTA", paleta vermelho/dourado/preto.
- **Elementos que devem ser evitados:** Esticar, recolorir, aplicar sobre fundo claro, sobrepor texto à logo.

## 3. Paleta de cores

Extraída da logo (vermelho da pimenta, dourado do letreiro) e do cardápio físico (fundo preto e painéis vinho).

| Aplicação | Token | Código HEX |
|---|---|---|
| Cor principal (ação, pimenta) | `--cor-primaria` | `#E0140A` |
| Principal — hover | `--cor-primaria-hover` | `#FF2F1F` |
| Principal — escura | `--cor-primaria-escura` | `#9E0D06` |
| Cor secundária (letreiro) | `--cor-dourado` | `#F0B43C` |
| Cor de destaque (preços) | `--cor-dourado-claro` | `#FFD98A` |
| Cor de fundo | `--cor-fundo` | `#0F0806` |
| Fundo de seções / diálogos | `--cor-superficie` | `#1B0C09` |
| Cartões (vinho do cardápio) | `--cor-cartao` | `#29120E` |
| Cartões em destaque | `--cor-cartao-destaque` | `#3A1912` |
| Texto principal (creme) | `--cor-texto` | `#F7ECD9` |
| Texto secundário | `--cor-texto-secundario` | `#C8AE94` |
| Bordas | `--cor-borda` | `#4D2A1F` |
| Sucesso / tempo no prazo | `--cor-sucesso` | `#2FBF71` |
| Alerta / pouco atraso | `--cor-alerta` | `#F5C518` |
| Erro / muito atraso | `--cor-erro` | `#FF4B3A` |
| Informação / em preparo | `--cor-info` | `#5AA9FF` |

Regras adicionais:
- **Contraste mínimo:** 4,5:1 para texto (creme sobre vinho ≈ 13:1; dourado sobre preto ≈ 10:1). Texto sobre as cores de tempo usa `#160805`.
- **Gradientes:** Só um brilho vermelho radial no topo da página e no cartão "Pronto" do painel.
- **Modo escuro e claro:** escuro por padrão, como o cardápio físico. Modo claro (fundo creme `#f8f1e7`) com o botão de sol/lua (`[data-alternar-tema]`) no cardápio, na cozinha e no painel; a escolha fica salva no aparelho (`public/js/tema.js`, atributo `data-tema="claro"` no `<html>`).
- **Cores de tempo (RN-007):** classes `.tempo-verde`, `.tempo-amarelo`, `.tempo-vermelho`, `.tempo-neutro`, `.tempo-pronto` definem `--cor-tempo`. Nunca comunicar só por cor: sempre há texto junto ("Seu pedido sai em…", "+12 min").

## 4. Tipografia

- **Fonte única:** Saira Semi Condensed (quadrada e condensada), pesos 400, 600 e 800, em `--fonte-titulo` e `--fonte-texto`.
- **Caixa alta:** todo texto da interface em maiúsculas (`text-transform: uppercase` no `body`), espaçamento 0,02em. Exceção: nome e senha do Wi-Fi na placa do QR Code, que diferenciam maiúsculas.
- **Peso dos títulos:** 800. **Peso dos textos:** 400; rótulos e botões 600–700.
- **Tamanhos:** títulos 20–30 px (celular), até 56 px no painel (`clamp`); texto 16 px; auxiliar 13–14 px.
- **Altura das linhas:** 1,5 no texto, 1,15 nos títulos.
- **Fontes locais ou externas:** Local, embutida em `public/fontes/` (licença OFL em `public/fontes/LICENCA-SAIRA-OFL.txt`) — o app funciona sem internet (RNF-001).

## 5. Estilo dos componentes

**Botões** (`.botao`)
- Pílula (`border-radius: 999px`), altura mínima 48 px (36 px no `.botao-pequeno`).
- Variações: `.botao-primario` (vermelho, ação principal), `.botao-dourado` (destaque secundário), `.botao-contorno` (neutro), `.botao-perigo` (cancelar/remover).
- Hover: borda dourada ou cor mais clara. Clique: `scale(.97)`. Desabilitado: 50% de opacidade. Carregando: texto muda ("Enviando…") e botão desabilita.

**Cartões**
- Fundo `--cor-cartao`, borda 1 px `--cor-borda`, raio 14 px (`--raio-m`) ou 22 px (`--raio-g`) para blocos.
- Sombra só em diálogos e flutuantes (`--sombra`). Espaçamento interno 12–20 px.
- Cartão de pedido (cliente): bloco colorido do tempo à esquerda + informações. Cartão de comanda (cozinha): faixa colorida à esquerda pelo status.

**Campos e formulários** (`.entrada`, `.campo`)
- Altura 48 px, fundo `--cor-superficie`, borda `--cor-borda`, raio 8 px; foco com borda dourada.
- Rótulo acima do campo, sempre visível. Erros em `.mensagem-erro` (vermelho, `role="alert"`).
- Opções (adicionais, pagamento) são cartões clicáveis com checkbox/radio; selecionado = borda dourada.

**Botão de ícone** (`.botao-barra`)
- Redondo, 44 px, para tema, som, painel e tela cheia. Sempre com `aria-label` e `title`; o ícone mostra o que o toque faz (tema) ou a situação atual (som, tela cheia).

**Ícones**
- Sem emojis em nenhuma tela. Ações e categorias usam texto; setas `‹ ›`, `×` para fechar e `−`/`+` para quantidade.

**Outros componentes**
- **Modais:** `<dialog>` nativo; no celular abre como *bottom sheet*, no desktop centralizado. Rodapé fixo com ação principal.
- **Tabelas:** lista de finalizados em grade simples.
- **Alertas:** `.aviso` (faixa dourada à esquerda). Chamados de garçom só no painel, na coluna "Avisos", em cartões dourados piscando.
- **Toast:** `.toast` creme sobre a barra inferior, some em ~3 s.
- **Abas:** pílulas na barra superior da cozinha (`role="tablist"`).
- **Etiquetas:** `.etiqueta` para status, pagamento, "22 cm".
- **Skeleton:** não usado; o cardápio é pequeno e carrega em < 1 s na rede local.

## 6. Estrutura de navegação

**Celular (tela 1):** cabeçalho com logo, nome, slogan e selo da mesa → "Seus pedidos" → menu de categorias fixo no topo com rolagem horizontal → cardápio → rodapé. Barra inferior fixa com "Garçom" e carrinho (quantidade + total).

**Tablet/desktop (tela 2):** barra superior fixa com marca, abas (Pedidos, Mesas e QR Codes, Configurações), status da conexão, som, link do painel e sair.

**TV (tela 3):** sem navegação; cabeçalho com logo, relógio, som e tela cheia.

## 7. Estrutura das páginas

**Página: Cardápio do cliente (`/mesa/<n>`)**
- Objetivo: pedir e acompanhar. Seções: cabeçalho, seus pedidos, categorias, grupos, adicionais, rodapé.
- Estados: carregando ("Carregando o cardápio…"), erro de rede, mesa inválida, sem mesa (só consulta), carrinho vazio (botão desabilitado).

**Página: Cozinha (`/cozinha`)**
- Objetivo: operar os pedidos. Três colunas (Novos · Em espera/preparo · Prontos/indo) + finalizados do dia. Abas de mesas e configurações.
- Estados: coluna vazia ("Nenhum pedido aqui."), desconectado ("Reconectando…").

**Página: Painel (`/painel`)**
- Objetivo: mostrar a vez de cada cliente. Colunas Em preparo (1/3) e Prontos (2/3), faixa de chamados.

**Página: Login (`/login`)** e **Placas de QR Code (`/cozinha/qrcodes`)** — impressão em A4, placas de 90 mm.

## 8. Layout e organização

- **Largura máxima:** 760 px na tela do cliente; tela cheia na cozinha e no painel.
- **Grid:** CSS Grid e Flexbox; cozinha em 3 colunas (≥ 1000 px), painel 1fr/2fr.
- **Espaçamento padrão:** 16 px (`--espaco`); múltiplos de 4.
- **Altura do cabeçalho:** ~64 px (cozinha); barra inferior do cliente ~80 px + área segura.

## 9. Responsividade

- **Celular (360–430 px):** 1 coluna; barra inferior compacta (< 420 px esconde o texto "Ver pedido").
- **Tablet (768 px):** cozinha em 1 coluna até 1000 px.
- **Desktop/TV (≥ 1000 px):** cozinha em 3 colunas; painel com tipografia fluida (`clamp`).
- Áreas de toque ≥ 44 px; sem rolagem horizontal (exceto menu de categorias, intencional).

## 10. Acessibilidade

- HTML semântico (`header`, `nav`, `main`, `section`, `dialog`, `fieldset/legend`).
- Foco visível dourado (`:focus-visible`), navegação por teclado nos diálogos nativos.
- `aria-live` em "Seus pedidos", chamados e painel; `role="alert"` em erros.
- Logo com `alt`; ícones decorativos com `aria-hidden`.
- `prefers-reduced-motion` desliga animações e pulsos.

## 11. Animações e interações

- Duração padrão 160 ms (`--duracao`); entrada de toast 200 ms; cartão "Pronto" do painel 600 ms (só quando aparece).
- Pulso (`pulsar`) em atraso vermelho, chamado de garçom e botão "Chamado ✓".
- Comanda nova na cozinha pisca a borda vermelha duas vezes.
- Feedback tátil: `navigator.vibrate` quando o pedido fica pronto (se suportado).

## 12. Imagens e recursos visuais

- Só a logo (WebP 256/512 px) e favicons PNG (32, 180, 192 px). Sem fotos de produto nesta versão.
- Originais em `docs/assets/`; versões otimizadas em `public/assets/`.

## 13. Privacidade e exibição de dados

- **Públicas:** cardápio, preços, contatos.
- **Da mesa:** pedidos da própria mesa (protegidos pelo token do QR).
- **Privadas:** comandas completas, valores do dia, configurações, mesas e QR Codes — só cozinha.
- **Painel:** número, mesa, primeiro nome, status (RN-012).

## 14. Tom de voz e textos

- Próximo, simpático, frases curtas, "você". Português do Brasil.
- Exemplos: "Seu pedido sai em cerca de 12 minutos." · "Só mais um pouquinho: estamos finalizando seu pedido." · "Garçom chamado! 🙋" · "Pedido #15 enviado para a cozinha! 🌶️"
- Erros explicam o que fazer: "Escolha a forma de pagamento." · "Mesa não encontrada. Escaneie novamente o QR Code da sua mesa."
- Evitar: jargão técnico, "erro 500", culpar o cliente.

## 15. Rodapé

- Logo circular, slogan, endereço, telefone `(91) 98187-4332` (link `tel:`), "Temos delivery", Instagram `@PasteldoPimenta`.

## 16. Referências visuais

- Cardápio físico: [`docs/assets/mockups/`](../assets/mockups/) (fundo preto, painéis vinho, títulos em serifa vermelha/dourada, preços alinhados à direita).
- Reproduzir: numeração dos itens, agrupamento por proteína, "22 centímetros" como selo.
- Não reproduzir: fundo branco da página de pastéis (no digital tudo segue o tema escuro).
