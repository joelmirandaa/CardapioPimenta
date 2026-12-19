# ADR-0001: Registrar decisões de arquitetura com ADRs

- **Status:** Aceito
- **Data:** 2026-12-18

## Contexto
Decisões técnicas importantes se perdem em conversas e o time (e os agentes de IA) não sabe por que algo foi feito de determinada forma.

## Decisão
Toda decisão de arquitetura relevante será registrada em `docs/adr/NNNN-titulo-em-kebab-case.md`, usando o template [0000-template.md](0000-template.md). ADRs não são apagados: quando uma decisão muda, cria-se um novo ADR que substitui o anterior.

## Consequências
- Histórico claro do porquê das escolhas.
- Pequeno custo de escrita a cada decisão.
