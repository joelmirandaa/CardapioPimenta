# Modelo de Dados

O estado fica em `dados/banco.json` ([ADR-0004](../adr/0004-banco-local-em-arquivo-json.md)). O cardápio original é código-fonte versionado em [`src/modules/cardapio/cardapio.data.js`](../../src/modules/cardapio/cardapio.data.js). O que a cozinha muda pela tela fica no banco, por cima dele: `cardapio.edicoes` (alterações por código do prato), `cardapio.novos` (pratos criados, códigos a partir de 90) e `imagens` (formato e versão da foto de cada prato; os arquivos ficam em `dados/imagens/`). Valores monetários sempre em **centavos** (inteiros); datas em ISO 8601 UTC.

## Diagrama

```mermaid
erDiagram
  MESAS ||--o{ PEDIDOS : recebe
  MESAS ||--o{ CHAMADOS : abre
  PEDIDOS ||--|{ ITENS_PEDIDO : contem
  ITENS_PEDIDO }o--|| CARDAPIO : referencia
  ITENS_PEDIDO }o--o{ CARDAPIO : adicionais

  MESAS {
    int numero PK
    string token "secreto, vai no QR Code"
    datetime criadaEm
  }
  PEDIDOS {
    uuid id PK
    int numero "sequência diária (RN-005)"
    int mesa FK
    string cliente "opcional, até 40"
    string pagamento "especie | pix | cartao"
    int total "centavos"
    int quantidadePasteis
    bool pedidoGrande
    string status
    int estimativaMin
    datetime prazoEm
    string mensagem
    datetime criadoEm
    datetime atualizadoEm
  }
  ITENS_PEDIDO {
    int codigo FK
    string nome
    string tipo
    int quantidade
    int precoBase
    int precoUnitario
    int subtotal
    string observacao
  }
  CHAMADOS {
    uuid id PK
    int mesa FK
    string status "aberto | atendido"
    datetime criadoEm
    datetime atendidoEm
  }
  CARDAPIO {
    int codigo PK "1 a 89"
    string grupo
    string tipo "pastel | doce | bebida | combo | adicional"
    string nome
    int preco
    string tamanho
    list ingredientes
  }
```

## Estrutura do `banco.json`

```json
{
  "versao": 1,
  "configuracoes": {
    "tempoPadraoMin": 20,
    "toleranciaAtrasoMin": 10,
    "limitePedidoGrande": 5,
    "enderecoBase": ""
  },
  "senhas": {
    "cozinha": { "sal": "hex", "hash": "hex (scrypt 64 bytes)" }
  },
  "mesas": [{ "numero": 1, "token": "base64url", "criadaEm": "..." }],
  "pedidos": [
    {
      "id": "uuid",
      "numero": 15,
      "mesa": 8,
      "cliente": "Ana",
      "pagamento": "pix",
      "itens": [
        {
          "codigo": 4,
          "nome": "Carne com queijo",
          "tipo": "pastel",
          "quantidade": 2,
          "precoBase": 1800,
          "adicionais": [{ "codigo": 76, "nome": "Bacon", "preco": 500 }],
          "observacao": "bem passado",
          "precoUnitario": 2300,
          "subtotal": 4600
        }
      ],
      "total": 4600,
      "quantidadePasteis": 2,
      "pedidoGrande": false,
      "status": "em_preparo",
      "estimativaMin": 20,
      "prazoEm": "...",
      "mensagem": "",
      "criadoEm": "...",
      "atualizadoEm": "...",
      "historico": [{ "status": "recebido", "em": "..." }]
    }
  ],
  "chamados": [{ "id": "uuid", "mesa": 8, "status": "aberto", "criadoEm": "...", "atendidoEm": null }],
  "contador": { "data": "2026-12-18", "ultimo": 15 },
  "relatorios": [
    {
      "data": "2026-12-18",
      "geradoEm": "...",
      "porPagamento": {
        "pix": { "quantidade": 5, "total": 32300 },
        "cartao": { "quantidade": 2, "total": 6400 },
        "especie": { "quantidade": 1, "total": 4800 }
      },
      "total": 43500,
      "quantidadePedidos": 8,
      "cancelados": 1,
      "emAberto": 0,
      "pedidos": [{ "numero": 1, "mesa": 10, "cliente": "Joel", "pagamento": "pix", "total": 19300, "criadoEm": "...", "entregueEm": "..." }]
    }
  ]
}
```

## Status do pedido

| Valor | Rótulo | Final |
| --- | --- | --- |
| `recebido` | Recebido | não |
| `em_espera` | Em espera | não |
| `em_preparo` | Em preparo | não |
| `pronto` | Pronto | não |
| `indo_para_mesa` | Indo para a mesa | não |
| `entregue` | Entregue | sim |
| `cancelado` | Cancelado | sim |

## Cardápio (resumo)

| Códigos | Grupo | Tipo | Preços |
| --- | --- | --- | --- |
| 1–2 | Queijo | pastel | R$ 16–22 |
| 3–5 | Carne moída | pastel | R$ 16–20 |
| 6–7 | Cupim | pastel | R$ 25–27 |
| 8–9 | Carne de panela | pastel | R$ 24–26 |
| 10–16 | Frango | pastel | R$ 16–27 |
| 17–21 | Calabresa | pastel | R$ 17–22 |
| 22–24 | Picanha | pastel | R$ 30–32 |
| 25–29 | Filé mignon | pastel | R$ 30–32 |
| 30–34 | Charque | pastel | R$ 25–32 |
| 35–39 | Camarão rosa | pastel | R$ 32–37 |
| 40–43 | Caranguejo | pastel | R$ 27–33 |
| 44–45 | Pastéis doces | doce | R$ 20–22 |
| 46–60 | Sucos | bebida | R$ 10–12 |
| 61–67 | Outras bebidas | bebida | R$ 3–12 |
| 68–78 | Adicionais | adicional | R$ 5–7 |
| 79–87 | Especiais do Pimenta | pastel | R$ 20–38 |
| 88–89 | Combos | combo | R$ 55 / R$ 86 |

Todos os pastéis têm 22 cm (RN-011).

## Migrações

- `versao` no topo do arquivo identifica o esquema. Ao mudar a estrutura, incremente a versão e trate a conversão em `Store.carregar()`.
- Campos novos de `configuracoes` recebem o valor padrão automaticamente (merge com o estado inicial).

## Convenções

- Chaves em `camelCase` (código em português, ver STYLEGUIDE).
- Dados pessoais: apenas o nome opcional do cliente; pedidos e chamados com mais de 60 dias são apagados ao iniciar (LGPD, RNF-013).
