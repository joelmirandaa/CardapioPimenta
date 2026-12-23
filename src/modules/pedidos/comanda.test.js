'use strict';

const assert = require('node:assert/strict');
const { describe, it } = require('node:test');

const { calcularComanda } = require('./comanda');

function comanda({ servico = false, cartao = false, pix = false } = {}) {
  return {
    taxaServico: { ativa: servico, percentual: 10 },
    taxaCartao: { ativa: cartao, percentual: 5 },
    descontoPix: { ativo: pix, percentual: 2.5 },
    loja: { endereco: '', telefone: '', cnpj: '' },
    rodape: '',
  };
}

describe('Comanda impressa (RF-024, RN-014)', () => {
  it('sem taxas ligadas, o total é o valor dos itens e não há linhas extras', () => {
    const resultado = calcularComanda({ total: 3200, pagamento: 'cartao' }, comanda());

    assert.deepEqual(resultado, { subtotal: 3200, linhas: [], total: 3200 });
  });

  it('taxa de serviço entra em qualquer pagamento', () => {
    const resultado = calcularComanda({ total: 3200, pagamento: 'especie' }, comanda({ servico: true }));

    assert.equal(resultado.total, 3520);
    assert.equal(resultado.linhas[0].valor, 320);
    assert.match(resultado.linhas[0].rotulo, /10%/);
  });

  it('taxa de cartão só no cartão, calculada sobre itens + serviço', () => {
    const ligadas = comanda({ servico: true, cartao: true });

    // 3200 + 320 de serviço = 3520; 5% de 3520 = 176.
    assert.equal(calcularComanda({ total: 3200, pagamento: 'cartao' }, ligadas).total, 3696);
    assert.equal(calcularComanda({ total: 3200, pagamento: 'pix' }, ligadas).total, 3520);
  });

  it('desconto no Pix só no Pix, sobre os itens, com casas decimais e arredondado ao centavo', () => {
    const ligada = comanda({ pix: true });
    const pix = calcularComanda({ total: 1999, pagamento: 'pix' }, ligada);

    // 2,5% de 1999 = 49,975 → 50 centavos.
    assert.deepEqual(pix.linhas, [{ rotulo: 'Desconto Pix 2,5%', valor: -50 }]);
    assert.equal(pix.total, 1949);
    assert.equal(calcularComanda({ total: 1999, pagamento: 'especie' }, ligada).total, 1999);
  });
});
