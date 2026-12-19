# Requisitos Não Funcionais (RNF)

Descrevem **como** o sistema deve se comportar: qualidade, restrições técnicas e operacionais.

## Resumo

| ID | Categoria | Requisito | Métrica / meta | Status |
| --- | --- | --- | --- | --- |
| RNF-001 | Implantação | Roda localmente, sem internet, na rede Wi-Fi do restaurante | Funciona com o roteador desconectado da internet | Atendido |
| RNF-002 | Desempenho | Tempo de resposta da API na rede local | p95 < 200 ms com 13 mesas ativas | Atendido (medição manual) |
| RNF-003 | Tempo real | Atraso entre ação da cozinha e atualização nas outras telas | < 2 s; reconexão automática em até 3 s | Atendido |
| RNF-004 | Segurança | Telas 2 e 3 protegidas por senha; senhas com hash forte | scrypt + sal; cookie HttpOnly, SameSite=Strict | Atendido |
| RNF-005 | Segurança | Administração inacessível pelo IP para clientes | Login obrigatório + lista de IPs opcional (`ADMIN_IPS`) + limite de 5 tentativas/5 min | Atendido |
| RNF-006 | Segurança | Validação e preços sempre no servidor | Total recalculado com o cardápio do servidor | Atendido |
| RNF-007 | Usabilidade | Responsivo | Celular 360 px (tela 1), tablet/desktop (tela 2), TV 1080p (tela 3) | Atendido |
| RNF-008 | Acessibilidade | Padrão de acessibilidade | WCAG 2.1 AA nas telas 1 e 2 (contraste, foco visível, rótulos, `prefers-reduced-motion`) | Parcial (sem auditoria formal) |
| RNF-009 | Compatibilidade | Navegadores | Chrome/Android e Safari/iOS das 2 últimas versões; Chrome/Edge no computador | Atendido |
| RNF-010 | Portabilidade | App "baixa e roda" | Executável único para Windows x64 e Linux x64, sem instalar Node | Atendido (Windows não testado em máquina real) |
| RNF-011 | Disponibilidade | Durante o expediente | Reinício preserva pedidos, mesas e configurações | Atendido |
| RNF-012 | Recuperação | Backup | Cópia manual da pasta `dados/`; gravação atômica evita arquivo corrompido | Atendido |
| RNF-013 | Privacidade | LGPD | Só o primeiro nome (opcional) do cliente; painel não mostra valores; pedidos apagados após 60 dias | Atendido |
| RNF-014 | Observabilidade | Logs | JSON por linha no console, sem senha, token ou dado pessoal | Atendido |
| RNF-015 | Manutenibilidade | Testes e lint | Regras de negócio com teste; ESLint sem erros | Atendido |
| RNF-016 | Leveza | Tamanho e dependências | 1 dependência de produção; páginas < 150 KB sem imagens | Atendido |
| RNF-017 | Segurança | Transporte | HTTP na rede local (sem TLS) — risco aceito, ver ADR-0002 | Risco aceito |

## Detalhamento

### RNF-001 — Funcionamento local pelo Wi-Fi
- **Descrição:** O servidor roda num computador do restaurante e atende todos os dispositivos da mesma rede pelo IP local (ex.: `http://192.168.0.10:3000`). Nenhum recurso é carregado da internet (sem CDN, sem fontes externas).
- **Como verificar:** Desconectar o roteador da internet e fazer um pedido completo.
- **Restrição da rede de visitante:** a rede precisa permitir comunicação entre dispositivos (isolamento de clientes desligado) e o computador do sistema precisa estar nela. Ver [arquitetura](../arquitetura/README.md#rede).

### RNF-005 — Isolamento da administração
- **Descrição:** O cliente que conhece o IP do servidor não consegue abrir `/cozinha` ou `/painel` nem chamar a API administrativa. Camadas: (1) sessão por senha; (2) `ADMIN_IPS` restringe a administração aos IPs dos dispositivos da equipe (127.0.0.1 é sempre aceito); (3) bloqueio após 5 tentativas erradas.
- **Recomendação de implantação:** fixar o IP do tablet da cozinha e da TV no roteador e preenchê-los em `ADMIN_IPS`.
- **Como verificar:** testes `RNF-004`/`RNF-005` em `tests/integration/api.test.js`.

### RNF-017 — HTTP sem TLS na rede local
- **Descrição:** Certificados válidos exigem domínio público; um certificado autoassinado gera alerta assustador no celular do cliente. Por isso o app usa HTTP na rede local.
- **Mitigação:** a senha só trafega no login; cookie HttpOnly/SameSite; recomenda-se rede Wi-Fi com WPA2/WPA3 e equipe em rede separada quando possível.
