'use strict';

const { GRUPOS, ITENS, LOJA, TAMANHO_PASTEL } = require('./cardapio.data');
const { erros } = require('../../shared/erros');

/** Tipos que aceitam adicionais (RN-004). */
const TIPOS_COM_ADICIONAIS = new Set(['pastel']);

const LIMITES_ITEM = {
  nome: 60,
  descricao: 120,
  ingrediente: 40,
  ingredientes: 12,
  tamanho: 20,
  precoMaximo: 100000,
};

const GRUPOS_POR_ID = new Map(GRUPOS.map((grupo) => [grupo.id, grupo]));

function aceitaAdicionais(item) {
  return TIPOS_COM_ADICIONAIS.has(item.tipo);
}

/** O tipo do item sai da categoria: define se aceita adicionais e como conta no "pedido grande". */
function tipoDoGrupo(grupoId) {
  const grupo = GRUPOS_POR_ID.get(grupoId);

  if (grupoId === 'doces') {
    return 'doce';
  }

  return { pasteis: 'pastel', combos: 'combo', bebidas: 'bebida', adicionais: 'adicional' }[grupo.secao];
}

function texto(valor, limite) {
  return String(valor ?? '')
    .replace(/\p{Cc}/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, limite);
}

/** Valida e normaliza os campos editáveis de um item. Preço sempre em centavos. */
function validarCampos(entrada, { parcial }) {
  const campos = {};

  if (!parcial || entrada.nome !== undefined) {
    campos.nome = texto(entrada.nome, LIMITES_ITEM.nome);

    if (campos.nome.length < 2) {
      throw erros.entradaInvalida('Informe o nome do prato.');
    }
  }

  if (!parcial || entrada.preco !== undefined) {
    const preco = Number(entrada.preco);

    if (!Number.isInteger(preco) || preco < 1 || preco > LIMITES_ITEM.precoMaximo) {
      throw erros.entradaInvalida('Informe um preço válido.');
    }

    campos.preco = preco;
  }

  if (!parcial || entrada.ingredientes !== undefined) {
    const lista = Array.isArray(entrada.ingredientes)
      ? entrada.ingredientes
      : String(entrada.ingredientes ?? '').split(',');

    campos.ingredientes = lista
      .map((ingrediente) => texto(ingrediente, LIMITES_ITEM.ingrediente))
      .filter(Boolean)
      .slice(0, LIMITES_ITEM.ingredientes);
  }

  if (!parcial || entrada.descricao !== undefined) {
    campos.descricao = texto(entrada.descricao, LIMITES_ITEM.descricao);
  }

  if (entrada.tamanho !== undefined) {
    campos.tamanho = texto(entrada.tamanho, LIMITES_ITEM.tamanho);
  }

  return campos;
}

/**
 * Cardápio editável (RF-018). O cardápio original fica em cardapio.data.js; as alterações feitas pela cozinha
 * (preço, nome, ingredientes) e os pratos novos ficam no banco, por cima dele. É a única fonte de preço dos pedidos.
 */
class CardapioService {
  constructor(store) {
    this.store = store;
    this.store.estado.cardapio ??= { edicoes: {}, novos: [] };
    this.dados.edicoes ??= {};
    this.dados.novos ??= [];
  }

  get dados() {
    return this.store.estado.cardapio;
  }

  itens() {
    const originais = ITENS.map((item) => ({ ...item, ...this.dados.edicoes[item.codigo], novo: false }));

    return [...originais, ...this.dados.novos.map((item) => ({ ...item, novo: true }))];
  }

  buscarItem(codigo) {
    return this.itens().find((item) => item.codigo === codigo) ?? null;
  }

  /** Cardápio agrupado, no formato da tela do cliente. urlImagem(codigo) devolve a URL da foto, ou null. */
  obter(urlImagem = () => null) {
    const itens = this.itens();

    return {
      loja: LOJA,
      grupos: GRUPOS.map((grupo) => ({
        ...grupo,
        itens: itens
          .filter((item) => item.grupo === grupo.id)
          .map((item) => ({ ...item, aceitaAdicionais: aceitaAdicionais(item), imagem: urlImagem(item.codigo) })),
      })),
    };
  }

  criar(entrada) {
    const grupo = GRUPOS_POR_ID.get(String(entrada?.grupo ?? ''));

    if (!grupo) {
      throw erros.entradaInvalida('Escolha a categoria do prato.');
    }

    const campos = validarCampos(entrada, { parcial: false });
    const tipo = tipoDoGrupo(grupo.id);
    const codigo = Math.max(...this.itens().map((item) => item.codigo)) + 1;
    const item = {
      codigo,
      grupo: grupo.id,
      tipo,
      tamanho: tipo === 'pastel' || tipo === 'doce' ? TAMANHO_PASTEL : '',
      ...campos,
    };

    this.dados.novos.push(item);
    this.store.salvar();

    return this.buscarItem(codigo);
  }

  editar(codigo, entrada) {
    const item = this.buscarItem(codigo);

    if (!item) {
      throw erros.naoEncontrado('Prato não encontrado.');
    }

    const campos = validarCampos(entrada ?? {}, { parcial: true });

    if (item.novo) {
      Object.assign(
        this.dados.novos.find((novo) => novo.codigo === codigo),
        campos,
      );
    } else {
      this.dados.edicoes[codigo] = { ...this.dados.edicoes[codigo], ...campos };
    }

    this.store.salvar();

    return this.buscarItem(codigo);
  }

  /** Só pratos criados pela cozinha podem ser removidos; os do cardápio original só são editados. */
  remover(codigo) {
    const indice = this.dados.novos.findIndex((item) => item.codigo === codigo);

    if (indice === -1) {
      throw erros.conflito('Só pratos adicionados pela cozinha podem ser removidos.');
    }

    this.dados.novos.splice(indice, 1);
    this.store.salvar();
  }
}

module.exports = { CardapioService, aceitaAdicionais, LIMITES_ITEM };
