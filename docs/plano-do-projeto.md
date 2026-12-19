# Plano do Projeto — Cardápio Pimenta

- **Repositório remoto:** <https://github.com/joelmirandaa/CardapioPimenta> (branch `main`, fluxo trunk-based do [CONTRIBUTING](../CONTRIBUTING.md))
- **Versão atual:** 1.0.0 (MVP funcional)
- **Atualizado em:** 2026-12-18

## 1. Visão

Levar o cardápio do Pastel do Pimenta para o celular do cliente: ele pede pela mesa, paga na forma escolhida e acompanha o tempo de espera; a cozinha recebe a comanda na hora e o salão vê quem está na vez. Tudo rodando num computador do restaurante, pela rede Wi-Fi, sem internet.

## 2. Escopo

**Dentro (v1.0):** as 3 telas (cliente, cozinha/admin, painel), mesas com QR Code, tempo de espera com cores, chamar garçom, senhas, executável Windows/Linux. Detalhes em [requisitos funcionais](requisitos/requisitos-funcionais.md) (RF-001 a RF-016), [não funcionais](requisitos/requisitos-nao-funcionais.md) (RNF-001 a RNF-017) e [regras de negócio](requisitos/regras-de-negocio.md) (RN-001 a RN-012).

**Fora (por enquanto):** delivery pelo app (RF-020), pagamento online (RF-021), app nas lojas, acesso pela internet.

## 3. Rastreabilidade (requisito → implementação → teste)

| Requisito | Implementação | Teste |
| --- | --- | --- |
| RF-001 Cardápio | `src/modules/cardapio/*`, `public/cliente/*` | `pedidos.service.test.js` (89 itens, preços) |
| RF-002 / RN-001 QR por mesa | `mesas.service.js`, `app.js` (`/api/mesas/:n`) | `api.test.js` (token inválido, novo QR) |
| RF-003, RF-004 / RN-002–004, RN-010 Pedido | `pedidos.service.js` (`criar`, `montarItem`) | `pedidos.service.test.js` (RN-002, RN-003, RN-004, RN-010) |
| RF-005 / RN-007 Cores do tempo | `public/js/comum.js` (`situacaoTempo`) | Verificação manual no navegador (verde/amarelo/vermelho) |
| RF-006, RF-008 / RN-006 Status e tempo | `pedidos.service.js`, `public/cozinha/*` | `pedidos.service.test.js` (RN-006), `api.test.js` (fluxo completo) |
| RF-007 / RN-008 Garçom | `chamados.service.js` | `api.test.js` (RF-007 / RN-008) |
| RF-009 Mesas e QR | `mesas.service.js`, `public/cozinha/qrcodes.*` | `api.test.js` (13 mesas, SVG) |
| RF-010 / RN-012 Painel | `public/painel/*`, `visaoPainel` | `api.test.js` (painel sem itens) |
| RF-011 / RNF-004–005 Acesso | `shared/auth.js` | `api.test.js` (401, 403, IPs, cookie) |
| RNF-010 Executável | `package.json` (`pkg`), `scripts/` | Linux testado; Windows pendente |

## 4. Fases e entregas

| Fase | Entregas | Status |
| --- | --- | --- |
| **0. Descoberta** | Transcrição do cardápio (fotos → dados), paleta da logo, requisitos RF/RNF/RN | ✅ Concluída |
| **1. Fundação** | Servidor HTTP, store JSON, autenticação, SSE, ADRs 0002–0004 | ✅ Concluída |
| **2. Tela 1 — Cliente** | Cardápio, carrinho, adicionais, pagamento, acompanhamento com cores, chamar garçom | ✅ Concluída |
| **3. Tela 2 — Cozinha/Admin** | Comandas em colunas, tempo estimado, status, mensagem, impressão, mesas e QR, configurações, senhas | ✅ Concluída |
| **4. Tela 3 — Painel** | Em preparo / prontos, chamados, som, tela cheia | ✅ Concluída |
| **5. Qualidade** | 23 testes automatizados, ESLint, teste manual ponta a ponta no navegador | ✅ Concluída |
| **6. Distribuição** | Executáveis Windows/Linux, atalhos `.bat`/`.sh`, LEIA-ME | ✅ Gerados — Windows a validar |
| **7. Piloto no restaurante** | Instalar no PC do caixa, IP fixo, imprimir QR Codes, treinar equipe, 1 semana de uso assistido | ⏳ Próxima |
| **8. Evolução (v1.1+)** | Backlog abaixo, priorizado com o feedback do piloto | 📋 Planejada |

### Checklist do piloto (fase 7)

- [ ] Rodar `pastel-do-pimenta-windows.exe` no PC do restaurante e permitir no Firewall (rede privada).
- [ ] Reservar IP fixo do PC no roteador; conferir isolamento de clientes **desligado** na rede de visitante.
- [ ] Trocar as senhas geradas em Cozinha → Configurações.
- [ ] Preencher `ADMIN_IPS` com os IPs do tablet da cozinha e da TV.
- [ ] Imprimir e plastificar as 13 placas de QR Code.
- [ ] Testar com 3 celulares diferentes (Android e iPhone) em mesas diferentes.
- [ ] Definir rotina de backup da pasta `dados/` (pendrive semanal).
- [ ] Coletar feedback: tempos padrão, tolerância de atraso, limite de pedido grande.

## 5. Backlog (v1.1+)

| Prioridade | Item | Requisito |
| --- | --- | --- |
| Alta | Marcar item como esgotado (some do cardápio na hora) | RF-017 |
| Alta | Release no GitHub com os executáveis anexados (GitHub Actions) | RNF-010 |
| Média | Editar preços e itens pela tela da cozinha | RF-018 |
| Média | Relatório de vendas por período e por forma de pagamento | RF-019 |
| Média | Fotos dos pastéis no cardápio | — |
| Baixa | Ícone/janela de bandeja no Windows (iniciar com o sistema) | RNF-010 |
| Baixa | Migrar armazenamento para `node:sqlite` se o volume crescer | ADR-0004 |

## 6. Riscos

| Risco | Impacto | Mitigação |
| --- | --- | --- |
| Rede de visitante com isolamento de clientes | Celular não alcança o servidor | Checklist de rede; desligar isolamento ou usar rede própria do salão |
| IP do computador muda | QR Codes impressos param | Reserva DHCP; endereço configurável na tela |
| Computador desligado/fechado | Sistema fora do ar | Atalho na inicialização do Windows; avisar a equipe |
| Perda do arquivo de dados | Histórico perdido | Gravação atômica + backup semanal da pasta `dados/` |
| Cliente tenta acessar a cozinha | Mudança indevida de pedidos | Senha, `ADMIN_IPS`, limite de tentativas |
| Executável Windows bloqueado pelo SmartScreen/antivírus | Não abre | "Mais informações → Executar assim mesmo"; futuramente assinar o executável |

## 7. Repositório remoto e fluxo de trabalho

```bash
git remote -v                    # origin https://github.com/joelmirandaa/CardapioPimenta.git
git pull --rebase origin main
npm ci && npm run lint && npm test
git add -A && git commit -m "feat: descricao curta"
git push origin main
```

- Commits no padrão `tipo: descrição` ([CONTRIBUTING](../CONTRIBUTING.md)).
- Versões com tag `vX.Y.Z` e entrada no [CHANGELOG](../CHANGELOG.md).
- `dist/`, `dados/`, `.env` e `node_modules/` **não** são versionados (ver `.gitignore`). Os executáveis devem ser publicados como anexos de uma *Release* do GitHub.
