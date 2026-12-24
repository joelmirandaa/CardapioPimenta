'use strict';

const crypto = require('node:crypto');

const { CardapioService, aceitaAdicionais } = require('../cardapio/cardapio.service');
const { erros } = require('../../shared/erros');

const FORMAS_PAGAMENTO = {
  especie: 'Espécie',
  pix: 'Pix',
  cartao: 'Cartão',
};

/** Fluxo da comanda (RN-006). "entregue" e "cancelado" são finais. */
const STATUS = {
  recebido: 'Recebido',
  em_espera: 'Em espera',
  em_preparo: 'Em preparo',
  pronto: 'Pronto',
  indo_para_mesa: 'Indo para a mesa',
  entregue: 'Entregue',
  cancelado: 'Cancelado',
};

const STATUS_FINAIS = new Set(['entregue', 'cancelado']);

const LIMITES = {
  itensPorPedido: 30,
  quantidadePorItem: 20,
  adicionaisPorItem: 6,
  observacao: 140,
  nomeCliente: 40,
  mensagemCozinha: 140,
  estimativaMaxMin: 180,
  pedidosPorMesaNaJanela: 10,
  janelaPedidosMs: 10 * 60 * 1000,
};

/** Data local (AAAA-MM-DD) usada para reiniciar a numeração dos pedidos a cada dia (RN-005). */
function dataLocal(data = new Date()) {
  return data.toLocaleDateString('sv-SE');
}

function textoLimpo(valor, limite) {
  if (valor === undefined || valor === null) {
    return '';
  }

  if (typeof valor !== 'string') {
    throw erros.entradaInvalida('Texto inválido.');
  }

  // Remove caracteres de controle e espaços repetidos.
  return valor
    .replace(/\p{Cc}/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, limite);
}

/** Monta um item do pedido com preços do cardápio do servidor; nunca confia em preço vindo do cliente (RN-003). */
function montarItem(entrada, buscarItem) {
  const codigo = Number(entrada?.codigo);
  const quantidade = Number(entrada?.quantidade);
  const item = buscarItem(codigo);

  if (!item || item.tipo === 'adicional') {
    throw erros.entradaInvalida('Item do cardápio inválido.');
  }

  if (!Number.isInteger(quantidade) || quantidade < 1 || quantidade > LIMITES.quantidadePorItem) {
    throw erros.entradaInvalida(`A quantidade deve ser de 1 a ${LIMITES.quantidadePorItem}.`);
  }

  const codigosAdicionais = Array.isArray(entrada.adicionais) ? entrada.adicionais.map(Number) : [];

  if (codigosAdicionais.length > 0 && !aceitaAdicionais(item)) {
    throw erros.entradaInvalida(`"${item.nome}" não aceita adicionais.`);
  }

  if (new Set(codigosAdicionais).size !== codigosAdicionais.length) {
    throw erros.entradaInvalida('Adicional repetido no mesmo item.');
  }

  if (codigosAdicionais.length > LIMITES.adicionaisPorItem) {
    throw erros.entradaInvalida(`Escolha no máximo ${LIMITES.adicionaisPorItem} adicionais por item.`);
  }

  const adicionais = codigosAdicionais.map((codigoAdicional) => {
    const adicional = buscarItem(codigoAdicional);

    if (!adicional || adicional.tipo !== 'adicional') {
      throw erros.entradaInvalida('Adicional inválido.');
    }

    return { codigo: adicional.codigo, nome: adicional.nome, preco: adicional.preco };
  });

  const precoUnitario = item.preco + adicionais.reduce((soma, adicional) => soma + adicional.preco, 0);

  return {
    codigo: item.codigo,
    nome: item.tamanho && item.tipo === 'bebida' ? `${item.nome} ${item.tamanho}` : item.nome,
    tipo: item.tipo,
    quantidade,
    precoBase: item.preco,
    adicionais,
    observacao: textoLimpo(entrada.observacao, LIMITES.observacao),
    precoUnitario,
    subtotal: precoUnitario * quantidade,
  };
}

/** Quantidade de pastéis (combos contam pelos pastéis que trazem). */
function contarPasteis(itens) {
  const pasteisPorCombo = { 88: 2, 89: 3 };

  return itens.reduce((total, item) => {
    if (item.tipo === 'pastel' || item.tipo === 'doce') {
      return total + item.quantidade;
    }

    if (item.tipo === 'combo') {
      return total + (pasteisPorCombo[item.codigo] ?? 0) * item.quantidade;
    }

    return total;
  }, 0);
}

class PedidosService {
  constructor(store, cardapio = new CardapioService(store)) {
    this.store = store;
    this.cardapio = cardapio;
  }

  get pedidos() {
    return this.store.estado.pedidos;
  }

  get configuracoes() {
    return this.store.estado.configuracoes;
  }

  proximoNumero() {
    const hoje = dataLocal();
    const contador = this.store.estado.contador;

    if (contador.data !== hoje) {
      contador.data = hoje;
      contador.ultimo = 0;
    }

    contador.ultimo += 1;

    return contador.ultimo;
  }

  verificarLimiteDaMesa(mesa) {
    const inicioJanela = Date.now() - LIMITES.janelaPedidosMs;
    const recentes = this.pedidos.filter(
      (pedido) => pedido.mesa === mesa && Date.parse(pedido.criadoEm) >= inicioJanela,
    ).length;

    if (recentes >= LIMITES.pedidosPorMesaNaJanela) {
      throw erros.muitasTentativas('Muitos pedidos em pouco tempo. Chame o garçom se precisar de ajuda.');
    }
  }

  /** Cria a comanda a partir do carrinho do cliente (RF-003, RF-004). */
  criar({ mesa, cliente, pagamento, itens }) {
    if (!Object.hasOwn(FORMAS_PAGAMENTO, pagamento)) {
      throw erros.entradaInvalida('Escolha a forma de pagamento: Espécie, Pix ou Cartão.');
    }

    if (!Array.isArray(itens) || itens.length === 0) {
      throw erros.entradaInvalida('O pedido está vazio.');
    }

    if (itens.length > LIMITES.itensPorPedido) {
      throw erros.entradaInvalida(`O pedido pode ter no máximo ${LIMITES.itensPorPedido} itens.`);
    }

    this.verificarLimiteDaMesa(mesa);

    const itensMontados = itens.map((entrada) => montarItem(entrada, (codigo) => this.cardapio.buscarItem(codigo)));
    const agora = new Date().toISOString();
    const quantidadePasteis = contarPasteis(itensMontados);

    const pedido = {
      id: crypto.randomUUID(),
      numero: this.proximoNumero(),
      mesa,
      cliente: textoLimpo(cliente, LIMITES.nomeCliente),
      pagamento,
      itens: itensMontados,
      total: itensMontados.reduce((soma, item) => soma + item.subtotal, 0),
      quantidadePasteis,
      pedidoGrande: quantidadePasteis >= this.configuracoes.limitePedidoGrande,
      status: 'recebido',
      estimativaMin: null,
      prazoEm: null,
      mensagem: '',
      criadoEm: agora,
      atualizadoEm: agora,
      historico: [{ status: 'recebido', em: agora }],
    };

    this.pedidos.push(pedido);
    this.store.salvar();

    return pedido;
  }

  buscar(id) {
    const pedido = this.pedidos.find((item) => item.id === id);

    if (!pedido) {
      throw erros.naoEncontrado('Pedido não encontrado.');
    }

    return pedido;
  }

  /** Pedidos do dia (abertos e finalizados), mais recentes primeiro. */
  listarDoDia() {
    const hoje = dataLocal();

    return this.pedidos
      .filter((pedido) => dataLocal(new Date(pedido.criadoEm)) === hoje || !STATUS_FINAIS.has(pedido.status))
      .sort((a, b) => Date.parse(b.criadoEm) - Date.parse(a.criadoEm));
  }

  /** Pedidos da mesa que o cliente ainda precisa acompanhar: em aberto ou finalizados há menos de 2 horas. */
  listarDaMesa(mesa) {
    const limite = Date.now() - 2 * 60 * 60 * 1000;

    return this.pedidos
      .filter(
        (pedido) =>
          pedido.mesa === mesa && (!STATUS_FINAIS.has(pedido.status) || Date.parse(pedido.atualizadoEm) >= limite),
      )
      .sort((a, b) => Date.parse(b.criadoEm) - Date.parse(a.criadoEm));
  }

  alterarStatus(id, status) {
    if (!Object.hasOwn(STATUS, status)) {
      throw erros.entradaInvalida('Status inválido.');
    }

    const pedido = this.buscar(id);

    if (STATUS_FINAIS.has(pedido.status)) {
      throw erros.conflito(`O pedido #${pedido.numero} já está ${STATUS[pedido.status].toLowerCase()}.`);
    }

    const agora = new Date().toISOString();

    pedido.status = status;
    pedido.atualizadoEm = agora;
    pedido.historico.push({ status, em: agora });

    // Entrou em preparo sem tempo combinado: começa no tempo padrão, que a cozinha ajusta depois (RF-006).
    if (status === 'em_preparo' && !pedido.prazoEm) {
      const minutos = this.configuracoes.tempoPadraoMin;

      pedido.estimativaMin = minutos;
      pedido.prazoEm = new Date(Date.now() + minutos * 60 * 1000).toISOString();
    }

    this.store.salvar();

    return pedido;
  }

  /**
   * Define a estimativa de tempo enviada ao cliente (RF-006). O prazo conta a partir de agora.
   * Ao receber estimativa, um pedido "recebido" passa para "em espera".
   */
  definirEstimativa(id, minutos) {
    const valor = Number(minutos);

    if (!Number.isInteger(valor) || valor < 1 || valor > LIMITES.estimativaMaxMin) {
      throw erros.entradaInvalida(`A estimativa deve ser de 1 a ${LIMITES.estimativaMaxMin} minutos.`);
    }

    const pedido = this.buscar(id);

    if (STATUS_FINAIS.has(pedido.status)) {
      throw erros.conflito('Pedido já finalizado.');
    }

    pedido.estimativaMin = valor;
    pedido.prazoEm = new Date(Date.now() + valor * 60 * 1000).toISOString();

    if (pedido.status === 'recebido') {
      return this.alterarStatus(id, 'em_espera');
    }

    pedido.atualizadoEm = new Date().toISOString();
    this.store.salvar();

    return pedido;
  }

  /**
   * Soma minutos ao prazo atual (RF-006). Se o prazo já passou, conta a partir de agora,
   * para o cliente voltar a ver um tempo à frente.
   */
  adicionarTempo(id, minutos) {
    const valor = Number(minutos);

    if (!Number.isInteger(valor) || valor < 1 || valor > LIMITES.estimativaMaxMin) {
      throw erros.entradaInvalida(`Adicione de 1 a ${LIMITES.estimativaMaxMin} minutos.`);
    }

    const pedido = this.buscar(id);

    if (STATUS_FINAIS.has(pedido.status)) {
      throw erros.conflito('Pedido já finalizado.');
    }

    if (!pedido.prazoEm) {
      return this.definirEstimativa(id, valor);
    }

    const base = Math.max(Date.parse(pedido.prazoEm), Date.now());

    pedido.prazoEm = new Date(base + valor * 60 * 1000).toISOString();
    pedido.estimativaMin = Math.round((Date.parse(pedido.prazoEm) - Date.parse(pedido.criadoEm)) / 60000);
    pedido.atualizadoEm = new Date().toISOString();
    this.store.salvar();

    return pedido;
  }

  definirMensagem(id, mensagem) {
    const pedido = this.buscar(id);

    pedido.mensagem = textoLimpo(mensagem, LIMITES.mensagemCozinha);
    pedido.atualizadoEm = new Date().toISOString();
    this.store.salvar();

    return pedido;
  }
}

/** O que a mesa vê do pedido: sem id interno de outras mesas nem histórico completo. */
function visaoMesa(pedido) {
  return {
    id: pedido.id,
    numero: pedido.numero,
    mesa: pedido.mesa,
    cliente: pedido.cliente,
    pagamento: pedido.pagamento,
    itens: pedido.itens,
    total: pedido.total,
    pedidoGrande: pedido.pedidoGrande,
    status: pedido.status,
    estimativaMin: pedido.estimativaMin,
    prazoEm: pedido.prazoEm,
    mensagem: pedido.mensagem,
    criadoEm: pedido.criadoEm,
    atualizadoEm: pedido.atualizadoEm,
  };
}

/** O que o painel público (tela 3) exibe: só número, mesa, primeiro nome e status. */
/** Momento em que o pedido ficou pronto (ou saiu para a mesa direto), para ordenar por chegada no painel. */
function momentoPronto(pedido) {
  const registro = pedido.historico.findLast((item) => item.status === 'pronto' || item.status === 'indo_para_mesa');

  return registro?.em ?? pedido.atualizadoEm;
}

function visaoPainel(pedido) {
  return {
    prontoEm: momentoPronto(pedido),
    criadoEm: pedido.criadoEm,
    id: pedido.id,
    numero: pedido.numero,
    mesa: pedido.mesa,
    cliente: pedido.cliente.split(' ')[0] ?? '',
    status: pedido.status,
    atualizadoEm: pedido.atualizadoEm,
  };
}

module.exports = {
  PedidosService,
  dataLocal,
  FORMAS_PAGAMENTO,
  STATUS,
  STATUS_FINAIS,
  LIMITES,
  visaoMesa,
  visaoPainel,
  montarItem,
  contarPasteis,
};
