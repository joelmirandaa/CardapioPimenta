'use strict';

const { erros } = require('../../shared/erros');

const REGRAS = {
  tempoPadraoMin: { minimo: 1, maximo: 180, rotulo: 'Tempo padrão' },
  toleranciaAtrasoMin: { minimo: 1, maximo: 120, rotulo: 'Tolerância de atraso' },
  limitePedidoGrande: { minimo: 2, maximo: 100, rotulo: 'Limite de pedido grande' },
};

/** Configurações operacionais ajustáveis pela cozinha (RF-012). */
class ConfiguracoesService {
  constructor(store) {
    this.store = store;
  }

  obter() {
    return { ...this.store.estado.configuracoes };
  }

  /** Só o que a tela do cliente precisa para colorir o tempo de espera. */
  obterPublicas() {
    const { tempoPadraoMin, toleranciaAtrasoMin, limitePedidoGrande } = this.store.estado.configuracoes;

    return { tempoPadraoMin, toleranciaAtrasoMin, limitePedidoGrande };
  }

  atualizar(entrada) {
    const atual = this.store.estado.configuracoes;
    const novo = { ...atual };

    for (const [campo, regra] of Object.entries(REGRAS)) {
      if (entrada[campo] === undefined) {
        continue;
      }

      const valor = Number(entrada[campo]);

      if (!Number.isInteger(valor) || valor < regra.minimo || valor > regra.maximo) {
        throw erros.entradaInvalida(`${regra.rotulo} deve ser de ${regra.minimo} a ${regra.maximo}.`);
      }

      novo[campo] = valor;
    }

    if (entrada.enderecoBase !== undefined) {
      novo.enderecoBase = this.validarEndereco(entrada.enderecoBase);
    }

    this.store.estado.configuracoes = novo;
    this.store.salvar();

    return novo;
  }

  validarEndereco(valor) {
    if (valor === '') {
      return '';
    }

    let url;

    try {
      url = new URL(String(valor));
    } catch {
      throw erros.entradaInvalida('Endereço inválido. Exemplo: http://192.168.0.10:3000');
    }

    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      throw erros.entradaInvalida('O endereço deve começar com http:// ou https://');
    }

    return url.origin;
  }
}

module.exports = { ConfiguracoesService };
