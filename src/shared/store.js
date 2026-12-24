'use strict';

const fs = require('node:fs');
const path = require('node:path');

const { logger } = require('./logger');

const VERSAO_ESQUEMA = 1;
const ATRASO_GRAVACAO_MS = 300;
const DIAS_RETENCAO_PEDIDOS = 60;

function estadoInicial() {
  return {
    versao: VERSAO_ESQUEMA,
    configuracoes: {
      tempoPadraoMin: 20,
      toleranciaAtrasoMin: 10,
      limitePedidoGrande: 5,
      enderecoBase: '',
    },
    senhas: {},
    mesas: [],
    pedidos: [],
    chamados: [],
    imagens: {},
    cardapio: { edicoes: {}, novos: [], categorias: [] },
    contador: { data: '', ultimo: 0 },
    // Relatórios de caixa, um por dia (RF-028). Ficam guardados mesmo depois que os pedidos antigos são apagados.
    relatorios: [],
  };
}

/**
 * Banco local em arquivo JSON (ADR-0003). Mantém o estado em memória e grava no disco de forma atômica
 * (arquivo temporário + rename) com pequeno atraso para agrupar gravações.
 */
class Store {
  constructor(pastaDados) {
    this.pastaDados = pastaDados;
    this.arquivo = path.join(pastaDados, 'banco.json');
    this.estado = estadoInicial();
    this.temporizador = null;
  }

  carregar() {
    fs.mkdirSync(this.pastaDados, { recursive: true });

    if (fs.existsSync(this.arquivo)) {
      const conteudo = JSON.parse(fs.readFileSync(this.arquivo, 'utf8'));
      const base = estadoInicial();

      this.estado = {
        ...base,
        ...conteudo,
        configuracoes: { ...base.configuracoes, ...conteudo.configuracoes },
      };
    }

    this.removerPedidosAntigos();

    return this.estado;
  }

  removerPedidosAntigos() {
    const limite = Date.now() - DIAS_RETENCAO_PEDIDOS * 24 * 60 * 60 * 1000;

    this.estado.pedidos = this.estado.pedidos.filter((pedido) => Date.parse(pedido.criadoEm) >= limite);
    this.estado.chamados = this.estado.chamados.filter((chamado) => Date.parse(chamado.criadoEm) >= limite);
  }

  /** Agenda a gravação no disco. */
  salvar() {
    if (this.temporizador) {
      return;
    }

    this.temporizador = setTimeout(() => {
      this.temporizador = null;
      this.gravarAgora();
    }, ATRASO_GRAVACAO_MS);
  }

  gravarAgora() {
    if (this.temporizador) {
      clearTimeout(this.temporizador);
      this.temporizador = null;
    }

    const temporario = `${this.arquivo}.tmp`;

    try {
      fs.writeFileSync(temporario, JSON.stringify(this.estado, null, 2));
      fs.renameSync(temporario, this.arquivo);
    } catch (erro) {
      logger.error('falha ao gravar banco local', { erro: erro.message });
    }
  }
}

module.exports = { Store, estadoInicial };
