# Agentes

Instruções especializadas para agentes de IA. As regras gerais ficam no [AGENTS.md](../AGENTS.md); estes arquivos são usados quando a tarefa pede uma especialidade.

| Arquivo | Função | Gera |
| --- | --- | --- |
| [formatacao.md](formatacao.md) | Formatação e organização de código | — |
| [design.md](design.md) | Implementação de interfaces seguindo o guia de design | — |
| [otimizacao-performance.md](otimizacao-performance.md) | Auditoria e otimização de desempenho | `docs/auditoria-performance.md` |
| [auditoria-seguranca.md](auditoria-seguranca.md) | Auditoria completa de segurança | `docs/auditoria-seguranca.md` |

**Como usar:** peça ao agente, por exemplo, "siga `agents/auditoria-seguranca.md` e audite o projeto".

Todos os agentes leem antes os requisitos funcionais, não funcionais e as regras de negócio em [docs/requisitos/](../docs/requisitos/).
