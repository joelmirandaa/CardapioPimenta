'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { describe, it, beforeEach } = require('node:test');

const { Store } = require('../../shared/store');
const { PedidosService, dataLocal } = require('../pedidos/pedidos.service');
const { RelatoriosService, planilhaCsv } = require('./relatorios.service');

describe('Relatório de caixa do dia (RF-028)', () => {
  let pedidos;
  let relatorios;

  beforeEach(() => {
    const store = new Store(fs.mkdtempSync(path.join(os.tmpdir(), 'pimenta-teste-')));

    store.carregar();
    pedidos = new PedidosService(store);
    relatorios = new RelatoriosService(store);
  });

  function pedidoEntregue(pagamento, quantidade, cliente = '') {
    const pedido = pedidos.criar({ mesa: 1, cliente, pagamento, itens: [{ codigo: 1, quantidade }] });

    return pedidos.alterarStatus(pedido.id, 'entregue');
  }

  it('soma por forma de pagamento só os pedidos entregues e conta cancelados e em aberto', () => {
    const pix = pedidoEntregue('pix', 2);
    const cartao = pedidoEntregue('cartao', 1);
    const cancelado = pedidos.criar({ mesa: 2, pagamento: 'especie', itens: [{ codigo: 1, quantidade: 1 }] });

    pedidos.alterarStatus(cancelado.id, 'cancelado');
    pedidos.criar({ mesa: 3, pagamento: 'especie', itens: [{ codigo: 1, quantidade: 1 }] });

    const relatorio = relatorios.gerar();

    assert.equal(relatorio.data, dataLocal());
    assert.deepEqual(relatorio.porPagamento.pix, { quantidade: 1, total: pix.total });
    assert.deepEqual(relatorio.porPagamento.cartao, { quantidade: 1, total: cartao.total });
    assert.deepEqual(relatorio.porPagamento.especie, { quantidade: 0, total: 0 });
    assert.equal(relatorio.total, pix.total + cartao.total);
    assert.equal(relatorio.quantidadePedidos, 2);
    assert.equal(relatorio.cancelados, 1);
    assert.equal(relatorio.emAberto, 1);
    assert.deepEqual(relatorio.pedidos.map((pedido) => pedido.numero), [pix.numero, cartao.numero]);
  });

  it('fica salvo por dia: gerar de novo no mesmo dia substitui, e o dia aparece uma vez na lista', () => {
    pedidoEntregue('pix', 1);
    relatorios.gerar();

    const segundo = pedidoEntregue('especie', 1);
    const atualizado = relatorios.gerar();

    assert.equal(atualizado.porPagamento.especie.total, segundo.total);
    assert.equal(relatorios.listar().length, 1);
    assert.equal(relatorios.listar()[0].pedidos, undefined);
    assert.equal(relatorios.buscar(dataLocal()).quantidadePedidos, 2);
    assert.throws(() => relatorios.buscar('2000-01-01'), /Não há relatório/);
    assert.throws(() => relatorios.buscar('../banco'), /Data inválida/);
  });

  it('planilha: separador ";", vírgula decimal, acentos e nome de cliente que não vira fórmula', () => {
    pedidoEntregue('pix', 1, '=SOMA(A1)');

    const csv = planilhaCsv(relatorios.gerar());

    assert.ok(csv.startsWith('﻿'));
    assert.match(csv, /Forma de pagamento;Pedidos;Valor \(R\$\)/);
    assert.match(csv, /\r\nPix;1;\d+,\d{2}\r\n/);
    assert.match(csv, /;'=SOMA\(A1\);Pix;/);
  });
});
