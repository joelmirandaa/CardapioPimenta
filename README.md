# Cardápio Pimenta

> Cardápio digital com pedido pela mesa, comandas da cozinha e painel de pedidos prontos do **Pastel do Pimenta**, rodando na rede Wi-Fi local, sem internet.

## Sobre

O cliente escaneia o QR Code da mesa, monta o pedido no celular (pastéis de 22 cm, adicionais, bebidas e combos), escolhe a forma de pagamento e envia direto para a cozinha. A cozinha recebe a comanda com número da mesa e forma de pagamento, define o tempo estimado e avança o status; o cliente acompanha em tempo real com cores (verde, amarelo, vermelho). Um painel no salão mostra os pedidos prontos e os chamados de garçom.

Pastel do Pimenta · *Muito recheio, muito sabor* · Mais de 50 sabores · Rua 23 de Novembro, anexo ao estádio — Cametá/PA · (91) 98187-4332 · Instagram [@PasteldoPimenta](https://www.instagram.com/pasteldopimenta/) · Temos delivery.

**As três telas**

| Tela | Endereço | Quem usa | Acesso |
| --- | --- | --- | --- |
| 1 — Cliente | `/mesa/<n>?t=<token>` (QR Code da mesa) | Cliente, no celular | Público, mas só pede quem tem o QR da mesa |
| 2 — Cozinha / Admin | `/cozinha` | Cozinha e dono | Senha da cozinha (+ lista de IPs opcional) |
| 3 — Painel | `/painel` | TV do salão, garçons | Senha do painel ou da cozinha |
| 4 — Atendimento | `/atendimento` | Garçons, no tablet ou celular | Senha do painel ou da cozinha |

**Principais funcionalidades**

- Cardápio completo (89 itens: 45 pastéis + 9 especiais, sucos, bebidas, adicionais, combos) com preço, ingredientes e grupo.
- Pedido com quantidade, adicionais, observação e bebidas; forma de pagamento Espécie, Pix ou Cartão; total calculado no servidor.
- Tempo de espera enviado pela cozinha, com cores: verde (no prazo), amarelo (pouco atraso), vermelho (muito atraso); aviso de pedido grande.
- Botão "Chamar garçom" integrado à cozinha e ao painel.
- Cozinha: comandas em tempo real, status (em espera, em preparo, pronto, indo para a mesa, entregue, cancelado), mensagem ao cliente, impressão de comanda, som de alerta.
- Administração de mesas com QR Code (criar, remover, gerar novo QR, imprimir placas).
- Painel de pedidos prontos ("Pedido 15 · Mesa 8 · Ana") e chamados de garçom.

## Stack

| Camada | Tecnologia |
| --- | --- |
| Linguagem | JavaScript (Node.js ≥ 20 no servidor, ES2024 no navegador) |
| Servidor | `node:http` nativo, sem framework ([ADR-0002](docs/adr/0002-node-sem-framework-e-executavel-unico.md)) |
| Tempo real | Server-Sent Events ([ADR-0003](docs/adr/0003-tempo-real-com-server-sent-events.md)) |
| Banco de dados | Arquivo JSON local com gravação atômica ([ADR-0004](docs/adr/0004-banco-local-em-arquivo-json.md)) |
| Frontend | HTML, CSS e JavaScript puros (sem build) |
| QR Code | [`qrcode`](https://www.npmjs.com/package/qrcode) (única dependência de produção) |
| Testes | `node:test` (nativo) |
| Lint | ESLint 9 |
| Executável | [`@yao-pkg/pkg`](https://github.com/yao-pkg/pkg) (Windows e Linux) |

## Usar no restaurante (sem instalar nada)

1. Baixe a pasta `dist/` gerada pelo build (ou a release do GitHub) no computador do caixa/cozinha.
2. Conecte esse computador **na mesma rede Wi-Fi dos clientes**.
3. Windows: dois cliques em `iniciar-windows.bat` (permita o acesso no Firewall, em **redes privadas**). Linux: `./iniciar-linux.sh`.
4. Na primeira execução a janela mostra as **senhas da cozinha e do painel**. Anote. Esqueceu: `redefinir-senhas-windows.bat`.
5. Abra o endereço "Cozinha" mostrado na janela → **Mesas e QR Codes** → **Imprimir QR Codes** e cole nas mesas.
6. Na TV do salão, abra o endereço "Painel".

> ⚠️ **Rede de visitante:** muitos roteadores ativam o *isolamento de clientes* (AP/client isolation) na rede de visitante, o que impede o celular de falar com o computador do restaurante. Desative essa opção no roteador, ou ligue o computador do sistema na própria rede de visitante (por cabo ou Wi-Fi). Fixe o IP do computador no roteador (reserva DHCP) para o QR Code não mudar. Detalhes em [docs/arquitetura/README.md](docs/arquitetura/README.md#rede).

## Pré-requisitos (desenvolvimento)

- Git
- Node.js `>= 20` (desenvolvido com Node 24)

## Instalação

```bash
git clone https://github.com/joelmirandaa/CardapioPimenta.git
cd CardapioPimenta
cp .env.example .env   # opcional: porta, senhas, IPs da administração
npm ci
```

## Rodando localmente

```bash
npm run dev     # reinicia sozinho ao salvar
npm start       # modo normal
npm run senha   # gera novas senhas da cozinha e do painel
```

A aplicação fica disponível em `http://localhost:3000` e, na rede, no IP que aparece no console (ex.: `http://192.168.0.10:3000`).

## Testes

```bash
npm test        # unitários + integração (node:test)
npm run lint    # ESLint
```

## Build (executáveis)

```bash
npm run build          # Linux + Windows + atalhos em dist/
npm run build:linux
npm run build:windows
npm run build:mac      # Apple Silicon
```

## Estrutura de pastas

```
.
├── agents/                 # instruções dos agentes de IA
├── docs/                   # requisitos, ADRs, arquitetura, design, API, dados, plano
├── public/                 # frontend servido pelo app
│   ├── assets/             # logo e favicons otimizados
│   ├── css/base.css        # design system (tokens e componentes)
│   ├── js/                 # utilitários compartilhados (api, SSE, tempo, som)
│   ├── cliente/            # tela 1 — cardápio e pedido
│   ├── cozinha/            # tela 2 — comandas, mesas/QR, configurações
│   ├── painel/             # tela 3 — pedidos prontos e chamados
│   └── login/
├── scripts/                # empacotamento e atalhos de distribuição
├── src/
│   ├── config/             # leitura do .env
│   ├── modules/            # cardapio, pedidos, mesas, chamados, configuracoes
│   ├── shared/             # http, auth, sse, store, logger, rede, erros
│   ├── app.js              # rotas e montagem da aplicação
│   └── main.js             # ponto de entrada
├── tests/integration/      # testes da API
├── AGENTS.md · CHANGELOG.md · CONTRIBUTING.md · STYLEGUIDE.md
└── package.json
```

Índice da documentação: [docs/README.md](docs/README.md) · Plano do projeto: [docs/plano-do-projeto.md](docs/plano-do-projeto.md).
