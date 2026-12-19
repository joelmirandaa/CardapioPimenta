# ADR-0002: Servidor Node.js sem framework, empacotado em executável único

- **Status:** Aceito
- **Data:** 2026-12-18
- **Decisores:** Dono do projeto

## Contexto
O sistema precisa rodar **localmente**, num computador do restaurante, atendendo celulares, tablet e TV pela rede Wi-Fi, sem depender de internet. O dono quer "baixar e já rodar", sem instalar banco, runtime ou fazer configuração técnica.

## Decisão
- Servidor em **Node.js** usando só o módulo `node:http` nativo, com um roteador mínimo próprio (`src/shared/http.js`).
- Frontend em **HTML, CSS e JavaScript puros**, servidos pelo próprio servidor (sem etapa de build).
- Empacotamento com **`@yao-pkg/pkg`** em executáveis únicos para Windows x64 e Linux x64 (macOS opcional). A pasta `dados/` e o `.env` ficam ao lado do executável.
- Comunicação em **HTTP** na rede local (sem TLS), ouvindo em `0.0.0.0`.

## Consequências
- **Positivas:** 1 dependência de produção (`qrcode`); executável de ~60–75 MB que roda sem instalar nada; fácil de auditar.
- **Negativas / custos:** sem TLS, o tráfego na rede local não é criptografado (risco aceito, RNF-017); roteador próprio exige cuidado (coberto por testes).
- **Neutras:** para atualizar o app, troca-se o executável mantendo a pasta `dados/`.

## Alternativas consideradas
- **Express/Fastify:** conveniência que não compensa a dependência extra para ~25 rotas.
- **Electron:** executável de 150+ MB e mais complexo; o navegador do celular já é o cliente.
- **Hospedar na nuvem:** contraria o requisito de rodar localmente pelo Wi-Fi e sem internet.
- **HTTPS autoassinado:** celulares exibem alerta de segurança ao cliente; pior experiência.
