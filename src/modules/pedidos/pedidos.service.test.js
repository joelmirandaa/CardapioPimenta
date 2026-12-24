'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { describe, it, beforeEach } = require('node:test');

const { Store } = require('../../shared/store');
const { PedidosService, visaoPainel } = require('./pedidos.service');
const { ITENS } = require('../cardapio/cardapio.data');

function novoServico() {
  const store = new Store(fs.mkdtempSync(path.join(os.tmpdir(), 'pimenta-teste-')));

  store.carregar();

  return new PedidosService(store);
}

describe('cardápio', () => {
  it('tem os 89 itens numerados de 1 a 89, sem repetição', () => {
    const codigos = ITENS.map((item) => item.codigo).sort((a, b) => a - b);

    assert.equal(codigos.length, 89);
    assert.deepEqual(codigos, Array.from({ length: 89 }, (_, i) => i + 1));
  });

  it('confere preços de amostra do cardápio físico', () => {
    const preco = (codigo) => ITENS.find((item) => item.codigo === codigo).preco;

    assert.equal(preco(1), 1600);
    assert.equal(preco(39), 3700);
    assert.equal(preco(58), 1200);
    assert.equal(preco(81), 2800);
    assert.equal(preco(89), 8600);
  });
});

describe('PedidosService', () => {
  let servico;

  beforeEach(() => {
    servico = novoServico();
  });

  it('RN-003: calcula o total com os preços do servidor, incluindo adicionais', () => {
    const pedido = servico.criar({
      mesa: 3,
      pagamento: 'pix',
      itens: [
        { codigo: 4, quantidade: 2, adicionais: [76, 75], preco: 1 },
        { codigo: 65, quantidade: 1 },
      ],
    });

    // (18,00 + 5,00 bacon + 7,00 palmito) × 2 + 12,00 Coca-Cola 1 L
    assert.equal(pedido.total, 7200);
    assert.equal(pedido.itens[0].precoUnitario, 3000);
    assert.equal(pedido.itens[1].nome, 'Coca-Cola 1 L');
  });

  it('RN-002: exige forma de pagamento válida', () => {
    assert.throws(
      () => servico.criar({ mesa: 1, pagamento: 'fiado', itens: [{ codigo: 1, quantidade: 1 }] }),
      /forma de pagamento/,
    );
  });

  it('RN-004: recusa adicional em bebida e em pastel doce', () => {
    assert.throws(
      () => servico.criar({ mesa: 1, pagamento: 'pix', itens: [{ codigo: 46, quantidade: 1, adicionais: [71] }] }),
      /não aceita adicionais/,
    );
    assert.throws(
      () => servico.criar({ mesa: 1, pagamento: 'pix', itens: [{ codigo: 45, quantidade: 1, adicionais: [71] }] }),
      /não aceita adicionais/,
    );
  });

  it('recusa adicional pedido como item avulso, item inexistente e quantidade fora do limite', () => {
    const tentar = (item) => () => servico.criar({ mesa: 1, pagamento: 'pix', itens: [item] });

    assert.throws(tentar({ codigo: 68, quantidade: 1 }), /inválido/);
    assert.throws(tentar({ codigo: 999, quantidade: 1 }), /inválido/);
    assert.throws(tentar({ codigo: 1, quantidade: 0 }), /quantidade/);
    assert.throws(tentar({ codigo: 1, quantidade: 21 }), /quantidade/);
    assert.throws(tentar({ codigo: 1, quantidade: 1.5 }), /quantidade/);
  });

  it('recusa pedido vazio', () => {
    assert.throws(() => servico.criar({ mesa: 1, pagamento: 'pix', itens: [] }), /vazio/);
  });

  it('RN-005: numera os pedidos em sequência a cada dia', () => {
    const a = servico.criar({ mesa: 1, pagamento: 'pix', itens: [{ codigo: 1, quantidade: 1 }] });
    const b = servico.criar({ mesa: 2, pagamento: 'cartao', itens: [{ codigo: 2, quantidade: 1 }] });

    assert.equal(a.numero, 1);
    assert.equal(b.numero, 2);

    servico.store.estado.contador.data = '2000-01-01';

    const c = servico.criar({ mesa: 2, pagamento: 'especie', itens: [{ codigo: 2, quantidade: 1 }] });

    assert.equal(c.numero, 1);
  });

  it('RN-006: estimativa move "recebido" para "em espera" e define o prazo', () => {
    const pedido = servico.criar({ mesa: 1, pagamento: 'pix', itens: [{ codigo: 1, quantidade: 1 }] });
    const antes = Date.now();
    const atualizado = servico.definirEstimativa(pedido.id, 15);

    assert.equal(atualizado.status, 'em_espera');
    assert.equal(atualizado.estimativaMin, 15);
    assert.ok(Date.parse(atualizado.prazoEm) >= antes + 15 * 60 * 1000);
  });

  it('RN-006: ao entrar em preparo sem tempo, o pedido recebe o tempo padrão; com tempo, mantém o que foi definido', () => {
    const semTempo = servico.criar({ mesa: 1, pagamento: 'pix', itens: [{ codigo: 1, quantidade: 1 }] });
    const antes = Date.now();
    const padrao = servico.configuracoes.tempoPadraoMin;
    const emPreparo = servico.alterarStatus(semTempo.id, 'em_preparo');

    assert.equal(emPreparo.estimativaMin, padrao);
    assert.ok(Date.parse(emPreparo.prazoEm) >= antes + padrao * 60 * 1000);

    const comTempo = servico.criar({ mesa: 2, pagamento: 'pix', itens: [{ codigo: 1, quantidade: 1 }] });

    servico.definirEstimativa(comTempo.id, 45);

    assert.equal(servico.alterarStatus(comTempo.id, 'em_preparo').estimativaMin, 45);
  });

  it('RN-006: pedido entregue ou cancelado não muda mais de status', () => {
    const pedido = servico.criar({ mesa: 1, pagamento: 'pix', itens: [{ codigo: 1, quantidade: 1 }] });

    servico.alterarStatus(pedido.id, 'entregue');

    assert.throws(() => servico.alterarStatus(pedido.id, 'pronto'), /já está entregue/);
    assert.throws(() => servico.alterarStatus(pedido.id, 'inventado'), /Status inválido/);
  });

  it('RN-009: marca pedido grande pela quantidade de pastéis, contando os combos', () => {
    const grande = servico.criar({
      mesa: 1,
      pagamento: 'pix',
      itens: [
        { codigo: 89, quantidade: 1 },
        { codigo: 1, quantidade: 2 },
        { codigo: 60, quantidade: 4 },
      ],
    });
    const pequeno = servico.criar({ mesa: 1, pagamento: 'pix', itens: [{ codigo: 1, quantidade: 4 }] });

    assert.equal(grande.quantidadePasteis, 5);
    assert.equal(grande.pedidoGrande, true);
    assert.equal(pequeno.pedidoGrande, false);
  });

  it('RN-010: limita a quantidade de pedidos por mesa em pouco tempo', () => {
    const pedir = () => servico.criar({ mesa: 9, pagamento: 'pix', itens: [{ codigo: 1, quantidade: 1 }] });

    for (let i = 0; i < 10; i += 1) {
      pedir();
    }

    assert.throws(pedir, /Muitos pedidos/);
  });

  it('limpa textos livres e o painel mostra só o primeiro nome', () => {
    const pedido = servico.criar({
      mesa: 1,
      cliente: '  Maria   da\nSilva  ',
      pagamento: 'pix',
      itens: [{ codigo: 1, quantidade: 1, observacao: 'sem\u0000 sal' }],
    });

    assert.equal(pedido.cliente, 'Maria da Silva');
    assert.equal(pedido.itens[0].observacao, 'sem sal');
    assert.equal(visaoPainel(pedido).cliente, 'Maria');
  });
});
