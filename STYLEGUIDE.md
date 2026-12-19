# Style Guide — Padrões de Código

Define nomenclatura, estrutura de pastas, formatação e regras de lint. Base pública de referência: [Google Style Guides](https://google.github.io/styleguide/) e [Airbnb JavaScript Style Guide](https://github.com/airbnb/javascript). Regras detalhadas de formatação para agentes de IA: [agents/formatacao.md](agents/formatacao.md).

## 1. Princípios

- Legibilidade acima de esperteza: código é lido muito mais vezes do que escrito.
- Consistência com o que já existe no projeto vence preferência pessoal.
- Funções pequenas, com uma responsabilidade.
- Sem código morto, sem `console.log`/`print` de debug no commit.
- Comente o **porquê**, não o **o quê**.

## 2. Nomenclatura

| Elemento                         | Padrão              | Exemplo                       |
| -------------------------------- | ------------------- | ----------------------------- |
| Variáveis e funções (JS/TS/Java) | `camelCase`         | `calcularTotal`, `userId`     |
| Variáveis e funções (Python/PHP) | `snake_case`        | `calcular_total`              |
| Classes, tipos, componentes      | `PascalCase`        | `PedidoService`, `UserCard`   |
| Constantes                       | `UPPER_SNAKE_CASE`  | `MAX_TENTATIVAS`              |
| Arquivos (JS/TS)                 | `kebab-case`        | `pedido-service.ts`           |
| Arquivos de componente (React)   | `PascalCase`        | `UserCard.tsx`                |
| Tabelas e colunas (SQL)          | `snake_case`, plural nas tabelas | `pedidos.criado_em` |
| Variáveis de ambiente            | `UPPER_SNAKE_CASE`  | `DATABASE_URL`                |
| Branches                         | `tipo/ID-descricao` | `feature/123-login`           |

- Booleanos começam com `is`, `has`, `can`, `should` (ou `esta`, `tem`, `pode`).
- Funções começam com verbo: `buscarUsuario`, `validarCpf`.
- Evite abreviações confusas (`usr`, `tmp2`, `dt`).
- Idioma do código: **português** (variáveis, funções, arquivos, mensagens e commits), sem acentos nos identificadores.
  Termos técnicos consagrados ficam como são (`req`, `res`, `id`, `token`, `status`).

## 3. Formatação e indentação

| Linguagem             | Indentação                                  |
| --------------------- | ------------------------------------------- |
| HTML / XML            | 2 espaços                                   |
| CSS / SCSS            | 2 espaços                                   |
| JavaScript / TypeScript / Node.js | 2 espaços                       |
| PHP                   | 4 espaços (PHP puro), 2 na estrutura HTML   |
| Java                  | 4 espaços                                   |
| Python                | 4 espaços (PEP 8)                           |
| JSON / YAML           | 2 espaços                                   |
| SQL                   | Cláusulas em linhas separadas               |

- Limite de linha: **~120 caracteres** (respeitando a convenção da linguagem).
- Nunca misture tabs e espaços no mesmo arquivo (exceto `Makefile`).
- Arquivos terminam com uma linha em branco; sem espaços sobrando no fim da linha.
- Codificação UTF-8, fim de linha LF. Tudo isso está em [.editorconfig](.editorconfig).

**SQL**

```sql
SELECT
  p.id,
  p.total,
  c.nome
FROM pedidos AS p
INNER JOIN clientes AS c ON c.id = p.cliente_id
WHERE p.status = :status
ORDER BY p.criado_em DESC;
```

## 4. Estrutura de pastas

Organização por domínio, como está no projeto:

```
src/
├── config/config.js        # leitura do .env e caminhos
├── modules/                # um diretório por domínio
│   ├── cardapio/           # cardapio.data.js (itens) + cardapio.service.js
│   ├── pedidos/            # pedidos.service.js + pedidos.service.test.js
│   ├── mesas/
│   ├── chamados/
│   └── configuracoes/
├── shared/                 # http, auth, sse, store, logger, rede, erros
├── app.js                  # rotas: só validam acesso e chamam os services
└── main.js                 # ponto de entrada
public/                     # uma pasta por tela: cliente/, cozinha/, painel/, login/
├── css/base.css            # tokens do design system (não crie cores fora dele)
└── js/                     # módulos ES compartilhados entre as telas
tests/integration/          # testes da API
```

**Módulos:** servidor em CommonJS (`require`, `'use strict'`) por compatibilidade com o empacotador `pkg`;
navegador em módulos ES (`import`). Sem scripts nem estilos inline no HTML (a CSP bloqueia).

- Testes unitários ficam ao lado do arquivo testado; integração e E2E em `tests/`.
- Nada de lógica de negócio em controllers/rotas: ela vive nos services.

## 5. Linter e formatter

| Stack           | Linter                  | Formatter            |
| --------------- | ----------------------- | -------------------- |
| JS (este projeto) | ESLint 9 (`eslint.config.js`) | `.editorconfig` |
| JS / TS         | ESLint                  | Prettier             |
| Python          | Ruff / Flake8           | Black                |
| PHP             | PHP_CodeSniffer (PSR-12)| PHP-CS-Fixer         |
| Java            | Checkstyle              | google-java-format   |
| CSS             | Stylelint               | Prettier             |

- O lint roda no pre-commit (ex.: Husky + lint-staged / pre-commit) e no CI.
- Código com erro de lint não vai para a `main`.
- Desabilitar regra pontualmente exige comentário com justificativa.

## 6. Tratamento de erros e logs

- Nunca engula exceções em silêncio.
- Erros para o usuário: mensagem amigável, sem stack trace ou detalhe interno.
- Logs estruturados (JSON), com nível (`debug`, `info`, `warn`, `error`) e ID de correlação.
- Nunca logar senha, token, cartão, documento pessoal ou dado sensível.

## 7. Documentação no código

- Funções públicas e APIs documentadas com docstring (JSDoc, TSDoc, PHPDoc, Javadoc, docstring Python).
- Trechos não óbvios ganham um comentário curto explicando a decisão.
