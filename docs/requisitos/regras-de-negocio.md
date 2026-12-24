# Regras de Negócio (RN)

Políticas, restrições e cálculos que vêm **do negócio**, não da tecnologia.

> Regra de ouro: toda regra de negócio é validada **no backend**. O frontend pode repetir a validação apenas para melhorar a experiência.

## Resumo

| ID | Nome | Módulo | Origem | Status |
| --- | --- | --- | --- | --- |
| RN-001 | Pedido só pela mesa com QR Code válido | Mesas | Dono | Ativa |
| RN-002 | Forma de pagamento obrigatória | Pedidos | Dono | Ativa |
| RN-003 | Preço vem do cardápio do servidor | Pedidos | Dono | Ativa |
| RN-004 | Adicionais só em pastéis salgados | Pedidos | Cardápio físico | Ativa |
| RN-005 | Numeração diária dos pedidos | Pedidos | Dono | Ativa |
| RN-006 | Fluxo de status da comanda | Pedidos | Dono | Ativa |
| RN-007 | Cores do tempo de espera | Pedidos | Dono | Ativa |
| RN-008 | Um chamado de garçom aberto por mesa | Chamados | Dono | Ativa |
| RN-009 | Pedido grande | Pedidos | Dono | Ativa |
| RN-010 | Limites de pedido | Pedidos | Técnica (antiabuso) | Ativa |
| RN-011 | Tamanho padrão do pastel | Cardápio | Cardápio físico | Ativa |
| RN-012 | Painel mostra o mínimo | Painel | Privacidade | Ativa |
| RN-013 | Pedido ocupa a mesa livre | Mesas | Dono | Ativa |
| RN-014 | Taxas e desconto da comanda impressa | Pedidos | Dono | Ativa |

---

## RN-001 — Pedido só pela mesa com QR Code válido

- **Descrição:** O pedido é vinculado à mesa pelo número **e** por um token secreto presente no QR Code.
- **Aplica-se a:** RF-002, RF-004, RF-009
- **Ação / resultado:** Token inválido → "Mesa não encontrada". Gerar novo QR Code invalida o anterior.
- **Exemplo:** Trocar `/mesa/3?t=abc` por `/mesa/4?t=abc` não permite pedir para a mesa 4.

## RN-002 — Forma de pagamento obrigatória

- **Descrição:** Todo pedido informa uma forma de pagamento: **Espécie**, **Pix** ou **Cartão**. Ela aparece na comanda da cozinha.
- **Aplica-se a:** RF-004

## RN-003 — Preço vem do cardápio do servidor

- **Descrição:** Total = Σ (preço do item + Σ preço dos adicionais) × quantidade. Qualquer preço enviado pelo navegador é ignorado. Valores guardados em centavos.
- **Exemplo:** Carne com queijo (R$ 18,00) + bacon (R$ 5,00) + palmito (R$ 7,00), ×2 = R$ 60,00.

## RN-004 — Adicionais só em pastéis salgados

- **Descrição:** Adicionais (itens 68 a 78) só podem ser escolhidos dentro de um pastel salgado (inclui os Especiais). Não valem para pastéis doces, bebidas e combos, e não são vendidos avulsos. Máximo de 6 adicionais diferentes por item, sem repetir.

## RN-005 — Numeração diária dos pedidos

- **Descrição:** Os pedidos são numerados 1, 2, 3… e a numeração recomeça a cada dia (data local do computador). O número é o que aparece no painel ("Pedido 15 · Mesa 8").

## RN-006 — Fluxo de status da comanda

- **Descrição:** `Recebido → Em espera → Em preparo → Pronto → Indo para a mesa → Entregue`, ou `Cancelado` a qualquer momento antes de entregue. A cozinha pode voltar etapas intermediárias (ex.: Pronto → Em preparo), mas **Entregue** e **Cancelado** são finais.
- **Na cozinha:** o pedido "Recebido" aparece como "Em espera"; os botões seguem `Em espera → Em preparo → Pronto → Entregue` (pode pular de "Em espera" direto para "Pronto"). "Indo para a mesa" continua aceito pela API, mas a tela da cozinha não oferece mais esse passo.
- **Tempo estimado:** a cozinha define de 1 a 180 minutos; o prazo conta a partir do momento em que foi definido. Ao entrar em "Em preparo" sem tempo definido, o pedido recebe o tempo padrão das configurações. Definir o tempo num pedido "Recebido" o move para "Em espera".

## RN-007 — Cores do tempo de espera

- **Descrição:**
  - **Verde:** dentro do prazo ("Seu pedido sai em cerca de X minutos").
  - **Amarelo:** passou do prazo em até *T* minutos ("pouco atraso").
  - **Vermelho:** passou do prazo em mais de *T* minutos ("muito atraso").
  - *T* = tolerância de atraso, configurável na cozinha (padrão 10 min).
- **Exemplo:** prazo 20 min, T = 10 → aos 25 min está amarelo; aos 31 min está vermelho.

## RN-008 — Um chamado de garçom aberto por mesa

- **Descrição:** Enquanto a mesa tem chamado aberto, tocar de novo não cria outro. Cozinha ou painel marcam "Atendido".

## RN-009 — Pedido grande

- **Descrição:** Pedido com *N* ou mais pastéis (padrão 5, configurável) é "pedido grande": o cliente vê "Seu pedido é grande, pode levar um pouco mais de tempo" e a cozinha vê a etiqueta 🔥. Combos contam os pastéis que trazem (Combo 1 = 2, Combo 2 = 3).

## RN-010 — Limites de pedido

- **Descrição:** Até 30 itens por pedido, 1 a 20 unidades por item, observação até 140 caracteres, nome até 40 caracteres, e no máximo 10 pedidos por mesa a cada 10 minutos.

## RN-011 — Tamanho padrão do pastel

- **Descrição:** Todos os pastéis (salgados, doces e especiais) têm 22 cm, conforme o cardápio.

## RN-012 — Painel mostra o mínimo

- **Descrição:** O painel público exibe só número do pedido, mesa, primeiro nome (se informado) e status. Itens e valores nunca aparecem.

## RN-013 — Pedido ocupa a mesa livre

- **Descrição:** Quando chega um pedido de uma mesa livre, ela passa a ocupada (vermelha) nas mesas do painel.
  Mesa já ocupada não muda. Só o garçom ou a cozinha liberam a mesa, pelo painel.

## RN-014 — Taxas e desconto da comanda impressa

- **Descrição:** Valores calculados no servidor, em centavos e arredondados ao centavo, só para a comanda impressa:
  taxa de serviço sobre o valor dos itens (em qualquer pagamento, impressa como opcional); desconto no Pix sobre o
  valor dos itens, só no Pix; taxa de cartão sobre itens + serviço, só no cartão. Total = itens + serviço − desconto +
  taxa de cartão.
