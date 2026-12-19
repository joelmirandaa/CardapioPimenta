# Fluxo de Trabalho (projeto solo)

Versão enxuta para quem trabalha sozinho: sem aprovação de PR, sem CODEOWNERS, sem revisão obrigatória. O foco é manter o histórico limpo e a `main` sempre funcionando.

## 1. Branches (trunk-based)

- `main` é a única branch permanente e deve estar sempre funcionando.
- Mudanças pequenas podem ir direto na `main`, desde que lint e testes passem.
- Para algo maior ou arriscado, crie uma branch curta e faça merge quando terminar:

```
feature/descricao-curta
fix/descricao-curta
```

- Apague a branch depois do merge.

## 2. Padrão de commits

```
tipo: descrição curta do que foi feito
```

| Tipo        | Quando usar                          |
| ----------- | ------------------------------------ |
| `feat:`     | Nova funcionalidade                  |
| `fix:`      | Correção de bugs                     |
| `chore:`    | Manutenção e dependências            |
| `refactor:` | Melhoria interna do código           |
| `style:`    | Ajustes visuais e formatação         |
| `docs:`     | Documentação                         |
| `test:`     | Testes                               |
| `perf:`     | Otimização de desempenho             |
| `ci:`       | Integração contínua e deploy         |

**Regras obrigatórias**

- Utilize letras minúsculas.
- Use verbos no presente.
- Escreva mensagens curtas e objetivas.
- Não misture tarefas diferentes no mesmo commit.
- Analise o `git diff` antes de realizar commits.
- Não inclua arquivos não relacionados ou informações sensíveis.
- Não descarte alterações existentes.
- Não faça push sem autorização.

**Exemplos**

```
feat: adiciona cadastro de usuarios
fix: corrige erro no login
perf: otimiza consultas do banco
refactor: simplifica servico de pagamentos
```

## 3. Autochecklist antes de dar push

- [ ] Lint e testes passando.
- [ ] Sem segredos, credenciais ou dados pessoais no código.
- [ ] `.env.example` atualizado se criei variável nova.
- [ ] Regra de negócio nova ou alterada tem teste.
- [ ] CHANGELOG atualizado (quando for versão nova).

## 4. Versões

- [SemVer](https://semver.org/lang/pt-BR/): `MAJOR.MINOR.PATCH`.
- Ao lançar uma versão: atualize o [CHANGELOG.md](CHANGELOG.md) e crie a tag `vX.Y.Z`.
