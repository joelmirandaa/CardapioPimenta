# Arquitetura

Diagramas no modelo [C4](https://c4model.com/), escritos em Mermaid.

## Nível 1 — Contexto

```mermaid
flowchart LR
  cliente([Cliente no celular]) -->|escaneia QR, pede, chama garçom| sistema[Cardápio Pimenta<br/>servidor local]
  cozinha([Cozinha / dono]) -->|comandas, tempo, status, mesas| sistema
  salao([TV do salão / garçons]) -->|vê prontos e chamados| sistema
  sistema -.->|sem internet| internet[(Internet)]
```

## Nível 2 — Containers

```mermaid
flowchart LR
  subgraph rede[Rede Wi-Fi do restaurante]
    celular[Tela 1 — Cliente<br/>navegador do celular]
    tablet[Tela 2 — Cozinha/Admin<br/>navegador do tablet/PC]
    tv[Tela 3 — Painel<br/>navegador da TV]
    subgraph pc[Computador do restaurante]
      app[Executável Node.js<br/>HTTP :3000 + SSE]
      db[(dados/banco.json)]
    end
  end

  celular -->|HTTP JSON + SSE mesa:n| app
  tablet -->|HTTP JSON + SSE cozinha<br/>cookie de sessão| app
  tv -->|HTTP JSON + SSE painel<br/>cookie de sessão| app
  app -->|leitura/gravação atômica| db
```

## Nível 3 — Componentes do servidor

```mermaid
flowchart TB
  main[main.js<br/>inicia, mostra IPs e senhas] --> app[app.js<br/>rotas e páginas]
  app --> http[shared/http.js<br/>roteador, estáticos, cabeçalhos]
  app --> auth[shared/auth.js<br/>senhas scrypt, sessões, IPs, limite]
  app --> sse[shared/sse.js<br/>canais de eventos]
  app --> cardapio[modules/cardapio]
  app --> pedidos[modules/pedidos]
  app --> mesas[modules/mesas]
  app --> chamados[modules/chamados]
  app --> configs[modules/configuracoes]
  pedidos --> cardapio
  pedidos & mesas & chamados & configs & auth --> store[shared/store.js<br/>JSON em memória + disco]
```

## Fluxo principal

```mermaid
sequenceDiagram
  participant C as Cliente (mesa 7)
  participant S as Servidor
  participant K as Cozinha
  participant P as Painel
  C->>S: POST /api/mesas/7/pedidos?t=TOKEN
  S-->>K: SSE pedido (comanda completa)
  K->>S: PATCH estimativa 20 min
  S-->>C: SSE pedido (em espera, prazo)
  K->>S: PATCH status em_preparo / pronto
  S-->>C: SSE pedido (pronto)
  S-->>P: SSE pedido (Pedido 15 · Mesa 7)
  C->>S: POST /api/mesas/7/chamados
  S-->>K: SSE chamado
  S-->>P: SSE chamado
```

## Rede

O sistema atende pelo IP do computador na rede local, exibido ao iniciar (ex.: `http://192.168.0.10:3000`).

**Checklist de implantação na rede de visitante**

1. O computador do sistema precisa estar na **mesma rede** que os celulares dos clientes.
2. Desative o **isolamento de clientes** (AP isolation / client isolation / "permitir que convidados vejam uns aos outros") na rede de visitante; sem isso, o celular não alcança o computador.
3. Reserve um **IP fixo** para o computador no roteador (reserva DHCP). Se o IP mudar, os QR Codes impressos param de funcionar; em último caso escolha o novo endereço em Cozinha → Configurações e reimprima.
4. Libere a porta (padrão 3000) no **firewall** do computador para redes privadas.
5. Para proteger a administração, fixe também os IPs do tablet da cozinha e da TV e coloque-os em `ADMIN_IPS` no `.env`.

**Por que não `localhost` nos QR Codes:** `localhost` no celular é o próprio celular. O endereço do QR Code é escolhido nesta ordem: configuração na tela da cozinha → `APP_URL` no `.env` → primeiro IP `192.168.x.x`/`10.x.x.x` detectado.

## Segurança

| Ameaça | Controle |
| --- | --- |
| Cliente abre `/cozinha` pelo IP | Sessão por senha obrigatória; `ADMIN_IPS` opcional; 403/redirect |
| Força bruta de senha | 5 tentativas por IP a cada 5 min; scrypt com sal |
| Roubo de sessão por script | Cookie `HttpOnly`, `SameSite=Strict`; CSP `script-src 'self'` sem inline |
| Pedido para outra mesa | Token aleatório por mesa no QR Code (RN-001) |
| Preço adulterado | Total recalculado no servidor (RN-003) |
| Spam de pedidos | 10 pedidos/mesa/10 min; limites de tamanho (RN-010); corpo máx. 32 KB |
| Path traversal | Normalização e checagem do caminho dentro de `public/` |
| Clickjacking | `X-Frame-Options: DENY`, `frame-ancestors 'none'` |

## Decisões

As decisões que moldam esta arquitetura estão em [../adr/](../adr/).
