# Assets — Arquivos Visuais do Projeto

Arquivos visuais oficiais do projeto: logo, imagens, ícones, fontes e referências. São a **fonte original**. O código usa cópias otimizadas em `public/`, `static/` ou `src/assets/`, conforme a stack.

As regras de uso (cores, onde aplicar a logo, estilo de imagem) estão no [guia de design](../design/guia-de-design.md).

## Estrutura

| Pasta | O que guardar | Formatos preferidos |
| --- | --- | --- |
| [logo/](logo/) | Logo oficial e variações (horizontal, vertical, símbolo, monocromática, negativa) | SVG (original), PNG com fundo transparente |
| [favicon/](favicon/) | Favicon e ícones de app (PWA, Apple touch) | SVG, ICO, PNG 32/180/192/512 px |
| [icones/](icones/) | Ícones próprios que não vêm de biblioteca | SVG |
| [imagens/](imagens/) | Fotos, banners, ilustrações e imagens de fundo | WebP/AVIF para uso, JPG/PNG como original |
| [fontes/](fontes/) | Arquivos de fontes locais e a licença de cada uma | WOFF2 |
| [mockups/](mockups/) | Prints, wireframes e referências visuais das telas | PNG, PDF, link do Figma |

## Padrão de nomes

`kebab-case`, sem acentos ou espaços, do geral para o específico:

```
logo-horizontal-colorida.svg
logo-simbolo-branco.svg
banner-home-desktop.webp
banner-home-mobile.webp
icone-carrinho.svg
favicon-512.png
```

## Regras

- Não altere a logo oficial: cores, proporção e espaçamento seguem o guia de design.
- Guarde o arquivo original em alta qualidade e gere versões otimizadas para o site.
- Imagens para web: WebP/AVIF, redimensionadas para o tamanho em que aparecem.
- Toda fonte, imagem ou ícone de terceiros precisa de licença de uso. Registre a origem na tabela abaixo.
- Não suba arquivos de trabalho gigantes (PSD, AI, vídeos brutos). Deixe um link para eles.

## Inventário

| Arquivo | Descrição | Origem / autor | Licença |
| --- | --- | --- | --- |
| `logo/logo-pastel-do-pimenta-original.jpg` | Logo oficial circular (1183×1185) | Pastel do Pimenta | Própria |
| `favicon/favicon-{32,180,192,512}.png` | Favicons gerados da logo | Derivado da logo | Própria |
| `mockups/cardapio-01-pasteis.jpg` | Foto do cardápio — pastéis 1 a 45 | Pastel do Pimenta | Própria |
| `mockups/cardapio-02-especiais-combos.jpg` | Foto do cardápio — especiais 79 a 87 e combos | Pastel do Pimenta | Própria |
| `mockups/cardapio-03-bebidas-adicionais.jpg` | Foto do cardápio — sucos, bebidas e adicionais | Pastel do Pimenta | Própria |
| `../../public/assets/logo-{256,512}.webp` | Logo otimizada usada nas telas | Derivado da logo | Própria |

## Fotos ilustrativas de teste (cardápio)

Fotos usadas temporariamente nos itens 3 a 7 (Carne moída e Cupim), só para teste. São **meramente ilustrativas**
e não mostram o produto real do Pastel do Pimenta. Ficam em `dados/imagens/` (fora do Git) e podem ser trocadas ou
removidas na aba "Editar cardápio" da cozinha. A licença CC BY-SA exige crédito ao autor:

| Itens | Arquivo original | Autor | Licença |
| --- | --- | --- | --- |
| 3, 7 | [Pastel de Feira 01.jpg](https://commons.wikimedia.org/wiki/File:Pastel_de_Feira_01.jpg) | Avelludo | CC BY-SA 4.0 |
| 5, 6 | [Pastel de Feira 02.jpg](https://commons.wikimedia.org/wiki/File:Pastel_de_Feira_02.jpg) | Avelludo | CC BY-SA 4.0 |
| 4 | [Brazilian pastel.jpg](https://commons.wikimedia.org/wiki/File:Brazilian_pastel.jpg) | BuenosAiresPhotographer | CC BY-SA 2.0 |
