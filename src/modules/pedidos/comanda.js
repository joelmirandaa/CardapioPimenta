'use strict';

/**
 * Valores da comanda impressa (RF-024, RN-014). As taxas entram só no papel: o total do pedido que o cliente vê no
 * celular continua sendo o valor dos itens (RN-003). Tudo em centavos, arredondado ao centavo.
 *
 * - Taxa de serviço (garçom): sobre o valor dos itens.
 * - Desconto no Pix: sobre o valor dos itens, só se o pagamento for Pix.
 * - Taxa de cartão: sobre o que será cobrado (itens + serviço), só se o pagamento for Cartão.
 */
function calcularComanda(pedido, comanda) {
  const subtotal = pedido.total;
  const porcentagem = (base, percentual) => Math.round((base * percentual) / 100);
  const linhas = [];

  const servico = comanda.taxaServico.ativa ? porcentagem(subtotal, comanda.taxaServico.percentual) : 0;
  const desconto =
    comanda.descontoPix.ativo && pedido.pagamento === 'pix' ? porcentagem(subtotal, comanda.descontoPix.percentual) : 0;
  const cartao =
    comanda.taxaCartao.ativa && pedido.pagamento === 'cartao'
      ? porcentagem(subtotal + servico, comanda.taxaCartao.percentual)
      : 0;

  if (servico) {
    linhas.push({ rotulo: `Taxa de serviço ${formatarPercentual(comanda.taxaServico.percentual)} (opcional)`, valor: servico });
  }

  if (desconto) {
    linhas.push({ rotulo: `Desconto Pix ${formatarPercentual(comanda.descontoPix.percentual)}`, valor: -desconto });
  }

  if (cartao) {
    linhas.push({ rotulo: `Taxa de cartão ${formatarPercentual(comanda.taxaCartao.percentual)}`, valor: cartao });
  }

  return { subtotal, linhas, total: subtotal + servico - desconto + cartao };
}

function formatarPercentual(percentual) {
  return `${String(percentual).replace('.', ',')}%`;
}

module.exports = { calcularComanda };
