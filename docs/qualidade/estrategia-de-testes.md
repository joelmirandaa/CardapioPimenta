# Estratégia de Testes

## Pirâmide

| Nível | O que cobre | Ferramenta (ex.) | Onde fica | Quando roda |
| --- | --- | --- | --- | --- |
| Unitário | Funções, services, regras de negócio isoladas | Vitest / Jest / Pytest / PHPUnit / JUnit | ao lado do código | pre-commit |
| Integração | API + banco, integrações externas mockadas | Supertest / Testcontainers | `tests/integration` | antes do push |
| E2E | Fluxos críticos do usuário no navegador | Playwright / Cypress | `tests/e2e` | antes de publicar |
| Performance | Carga e estresse | k6 / Artillery | `tests/performance` | antes de publicar |
| Segurança | Dependências, SAST | npm audit, Semgrep, Dependabot | — | antes do push |

## Neste projeto

| Nível | Ferramenta | Onde | Comando |
| --- | --- | --- | --- |
| Unitário | `node:test` | `src/**/*.test.js` | `npm test` |
| Integração (API real em porta aleatória) | `node:test` + `fetch` | `tests/integration/` | `npm test` |
| Lint | ESLint 9 | todo o projeto | `npm run lint` |
| Manual ponta a ponta | Navegador (celular 375 px, desktop 1280 px) | roteiro abaixo | — |

**Roteiro manual antes de cada versão:** pedir pela mesa (com adicional e bebida) → cozinha define tempo → cliente vê
verde → marcar pronto → painel mostra "Pedido N · Mesa M" → chamar garçom e atender → reiniciar o app e conferir que os
dados continuam.

## Metas de cobertura

- Regras de negócio (services/domínio): **≥ 80%**
- Projeto geral: **≥ 70%**
- Nenhuma mudança deve **diminuir** a cobertura total.

## O que sempre precisa de teste

- Toda regra de negócio (RN-xxx) tem ao menos um teste com o ID no nome: `RN-001: recusa e-mail duplicado`.
- Todo bug corrigido ganha um teste que reproduz o bug.
- Fluxos de autenticação, autorização e pagamento têm testes E2E.

## Boas práticas

- Padrão AAA (Arrange, Act, Assert); um comportamento por teste.
- Testes independentes entre si e determinísticos (sem depender de horário ou ordem).
- Dados de teste via factories/fixtures; nunca dados reais de produção.
