# ADR-0003: Tempo real com Server-Sent Events (SSE)

- **Status:** Aceito
- **Data:** 2026-12-18
- **Decisores:** Dono do projeto

## Contexto
As três telas precisam ficar sincronizadas: pedido novo na cozinha, tempo/status no cliente, pronto no painel, chamados de garçom.

## Decisão
Usar **Server-Sent Events** (`EventSource`), com canais `cozinha`, `painel` e `mesa:<n>`. Ações (criar pedido, mudar status) continuam como requisições HTTP normais; o servidor publica o resultado nos canais interessados. Ao (re)conectar, cada tela recarrega o estado completo pela API, para não perder eventos ocorridos durante uma queda de Wi-Fi.

## Consequências
- **Positivas:** nativo no navegador e no Node, sem biblioteca; reconexão automática; atravessa qualquer rede que aceite HTTP.
- **Negativas / custos:** comunicação servidor → cliente apenas (suficiente aqui); cada tela aberta mantém uma conexão (dezenas, irrelevante para o Node).

## Alternativas consideradas
- **WebSocket / Socket.IO:** bidirecional, mas exige dependência e não traz ganho para este fluxo.
- **Polling:** mais simples, porém atrasa as atualizações e gera tráfego constante.
