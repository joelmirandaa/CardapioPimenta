'use strict';

const crypto = require('node:crypto');

const { erros } = require('../../shared/erros');

const NUMERO_MAXIMO_MESA = 999;

function gerarTokenMesa() {
  return crypto.randomBytes(12).toString('base64url');
}

/**
 * Mesas identificadas por número e por um token secreto que vai no QR Code (RN-001).
 * O token impede que alguém faça pedido para outra mesa só trocando o número na URL.
 */
class MesasService {
  constructor(store) {
    this.store = store;
  }

  get mesas() {
    return this.store.estado.mesas;
  }

  /** Na primeira execução, cria as mesas 1..quantidade. */
  garantirMesasIniciais(quantidade) {
    if (this.mesas.length > 0) {
      return;
    }

    for (let numero = 1; numero <= quantidade; numero += 1) {
      this.mesas.push({ numero, token: gerarTokenMesa(), criadaEm: new Date().toISOString() });
    }

    this.store.salvar();
  }

  listar() {
    return [...this.mesas].sort((a, b) => a.numero - b.numero);
  }

  buscar(numero) {
    return this.mesas.find((mesa) => mesa.numero === numero) ?? null;
  }

  /** Valida número + token vindos do QR Code. Lança erro se não conferirem. */
  validarAcesso(numero, token) {
    const mesa = this.buscar(numero);
    const tokenValido =
      mesa &&
      typeof token === 'string' &&
      token.length === mesa.token.length &&
      crypto.timingSafeEqual(Buffer.from(token), Buffer.from(mesa.token));

    if (!tokenValido) {
      throw erros.naoEncontrado('Mesa não encontrada. Escaneie novamente o QR Code da sua mesa.');
    }

    return mesa;
  }

  criar(numeroDesejado) {
    const numero = numeroDesejado ?? this.proximoNumero();

    if (!Number.isInteger(numero) || numero < 1 || numero > NUMERO_MAXIMO_MESA) {
      throw erros.entradaInvalida(`O número da mesa deve ser de 1 a ${NUMERO_MAXIMO_MESA}.`);
    }

    if (this.buscar(numero)) {
      throw erros.conflito(`A mesa ${numero} já existe.`);
    }

    const mesa = { numero, token: gerarTokenMesa(), criadaEm: new Date().toISOString() };

    this.mesas.push(mesa);
    this.store.salvar();

    return mesa;
  }

  proximoNumero() {
    return this.mesas.reduce((maior, mesa) => Math.max(maior, mesa.numero), 0) + 1;
  }

  remover(numero) {
    const indice = this.mesas.findIndex((mesa) => mesa.numero === numero);

    if (indice === -1) {
      throw erros.naoEncontrado('Mesa não encontrada.');
    }

    this.mesas.splice(indice, 1);
    this.store.salvar();
  }

  /** Gera um novo token: o QR Code antigo da mesa deixa de funcionar. */
  regenerarToken(numero) {
    const mesa = this.buscar(numero);

    if (!mesa) {
      throw erros.naoEncontrado('Mesa não encontrada.');
    }

    mesa.token = gerarTokenMesa();
    this.store.salvar();

    return mesa;
  }
}

module.exports = { MesasService };
