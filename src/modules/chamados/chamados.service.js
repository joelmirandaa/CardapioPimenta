'use strict';

const crypto = require('node:crypto');

const { erros } = require('../../shared/erros');

/** Chamados de garçom feitos pela mesa (RF-007). Cada mesa tem no máximo um chamado aberto (RN-008). */
class ChamadosService {
  constructor(store) {
    this.store = store;
  }

  get chamados() {
    return this.store.estado.chamados;
  }

  abertoDaMesa(mesa) {
    return this.chamados.find((chamado) => chamado.mesa === mesa && chamado.status === 'aberto') ?? null;
  }

  /** Retorna { chamado, novo }: se a mesa já tem chamado aberto, devolve o existente. */
  abrir(mesa) {
    const existente = this.abertoDaMesa(mesa);

    if (existente) {
      return { chamado: existente, novo: false };
    }

    const chamado = {
      id: crypto.randomUUID(),
      mesa,
      status: 'aberto',
      criadoEm: new Date().toISOString(),
      atendidoEm: null,
    };

    this.chamados.push(chamado);
    this.store.salvar();

    return { chamado, novo: true };
  }

  atender(id) {
    const chamado = this.chamados.find((item) => item.id === id);

    if (!chamado) {
      throw erros.naoEncontrado('Chamado não encontrado.');
    }

    if (chamado.status === 'aberto') {
      chamado.status = 'atendido';
      chamado.atendidoEm = new Date().toISOString();
      this.store.salvar();
    }

    return chamado;
  }

  listarAbertos() {
    return this.chamados.filter((chamado) => chamado.status === 'aberto');
  }
}

module.exports = { ChamadosService };
