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

/** Tipos que a cozinha escolhe ao criar uma categoria; cada um vira a seção e o tipo dos pratos dela. */
const TIPOS_CATEGORIA = {
  pastel: 'pasteis',
  doce: 'pasteis',
  bebida: 'bebidas',
  combo: 'combos',
  outro: 'outros',
};

const LIMITE_NOME_CATEGORIA = 40;

/** "Porções & Petiscos" -> "porcoes-petiscos": id estável para o endereço e os filtros. */
function idDoNome(nome) {
  return nome
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

function aceitaAdicionais(item) {
  return TIPOS_COM_ADICIONAIS.has(item.tipo);
}

/** O tipo do item sai da categoria: define se aceita adicionais e como conta no "pedido grande". */
function tipoDoGrupo(grupo) {
  if (grupo.tipo) {
    return grupo.tipo;
  }

  if (grupo.id === 'doces') {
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
    this.store.estado.cardapio ??= { edicoes: {}, novos: [], categorias: [] };
    this.dados.edicoes ??= {};
    this.dados.novos ??= [];
    this.dados.categorias ??= [];
  }

  get dados() {
    return this.store.estado.cardapio;
  }

  /** Categorias do cardápio original e, antes de Adicionais, as criadas pela cozinha. */
  grupos() {
    const novas = this.dados.categorias.map((categoria) => ({ ...categoria, nova: true }));
    const originais = GRUPOS.map((grupo) => ({ ...grupo, nova: false }));
    const fim = originais.findIndex((grupo) => grupo.id === 'adicionais');

    return [...originais.slice(0, fim), ...novas, ...originais.slice(fim)];
  }

  buscarGrupo(id) {
    return this.grupos().find((grupo) => grupo.id === id) ?? null;
  }

  criarCategoria(entrada) {
    const nome = texto(entrada?.nome, LIMITE_NOME_CATEGORIA);
    const tipo = String(entrada?.tipo ?? '');

    if (nome.length < 2) {
      throw erros.entradaInvalida('Informe o nome da categoria.');
    }

    if (!Object.hasOwn(TIPOS_CATEGORIA, tipo)) {
      throw erros.entradaInvalida('Escolha o tipo da categoria.');
    }

    const base = idDoNome(nome);
    const grupos = this.grupos();

    if (!base) {
      throw erros.entradaInvalida('Use letras ou números no nome da categoria.');
    }

    if (grupos.some((grupo) => idDoNome(grupo.nome) === base)) {
      throw erros.conflito(`Já existe a categoria "${nome}".`);
    }

    let id = base;

    for (let numero = 2; grupos.some((grupo) => grupo.id === id); numero += 1) {
      id = `${base}-${numero}`;
    }

    const categoria = { id, nome, secao: TIPOS_CATEGORIA[tipo], tipo };

    this.dados.categorias.push(categoria);
    this.store.salvar();

    return this.buscarGrupo(id);
  }

  /** Só categorias criadas pela cozinha e sem pratos podem ser removidas. */
  removerCategoria(id) {
    const indice = this.dados.categorias.findIndex((categoria) => categoria.id === id);

    if (indice === -1) {
      throw erros.conflito('Só categorias criadas pela cozinha podem ser removidas.');
    }

    if (this.itens().some((item) => item.grupo === id)) {
      throw erros.conflito('Remova os pratos da categoria antes de removê-la.');
    }

    this.dados.categorias.splice(indice, 1);
    this.store.salvar();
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
      grupos: this.grupos().map((grupo) => ({
        ...grupo,
        itens: itens
          .filter((item) => item.grupo === grupo.id)
          .map((item) => ({ ...item, aceitaAdicionais: aceitaAdicionais(item), imagem: urlImagem(item.codigo) })),
      })),
    };
  }

  criar(entrada) {
    const grupo = this.buscarGrupo(String(entrada?.grupo ?? ''));

    if (!grupo) {
      throw erros.entradaInvalida('Escolha a categoria do prato.');
    }

    const campos = validarCampos(entrada, { parcial: false });
    const tipo = tipoDoGrupo(grupo);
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
