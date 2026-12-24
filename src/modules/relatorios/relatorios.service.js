'use strict';

const { erros } = require('../../shared/erros');
const { FORMAS_PAGAMENTO, STATUS_FINAIS, dataLocal } = require('../pedidos/pedidos.service');

// BOM no começo do arquivo: o Excel reconhece o UTF-8 e mostra os acentos certos.
const BOM = '\uFEFF';
/** Ordem das formas de pagamento no relatório. */
const ORDEM_PAGAMENTO = ['pix', 'cartao', 'especie'];
const FORMATO_DATA = /^\d{4}-\d{2}-\d{2}$/;

/** Momento em que o pedido foi entregue (último registro "entregue" no histórico). */
function entregueEm(pedido) {
  return pedido.historico.findLast((item) => item.status === 'entregue')?.em ?? pedido.atualizadoEm;
}

/**
 * Relatório de caixa do dia (RF-028): quanto entrou em cada forma de pagamento, contando os pedidos entregues
 * feitos no dia. Valores em centavos, pelo valor dos itens (o mesmo "Total vendido" da cozinha; taxas da comanda
 * impressa não entram). Gerar de novo no mesmo dia substitui o relatório daquele dia.
 */
class RelatoriosService {
  constructor(store) {
    this.store = store;
  }

  get relatorios() {
    return this.store.estado.relatorios;
  }

  gerar(data = dataLocal()) {
    const doDia = this.store.estado.pedidos.filter((pedido) => dataLocal(new Date(pedido.criadoEm)) === data);
    const entregues = doDia
      .filter((pedido) => pedido.status === 'entregue')
      .sort((a, b) => a.numero - b.numero);
    const porPagamento = Object.fromEntries(
      ORDEM_PAGAMENTO.map((forma) => {
        const daForma = entregues.filter((pedido) => pedido.pagamento === forma);

        return [forma, { quantidade: daForma.length, total: daForma.reduce((soma, pedido) => soma + pedido.total, 0) }];
      }),
    );

    const relatorio = {
      data,
      geradoEm: new Date().toISOString(),
      porPagamento,
      total: entregues.reduce((soma, pedido) => soma + pedido.total, 0),
      quantidadePedidos: entregues.length,
      cancelados: doDia.filter((pedido) => pedido.status === 'cancelado').length,
      emAberto: doDia.filter((pedido) => !STATUS_FINAIS.has(pedido.status)).length,
      pedidos: entregues.map((pedido) => ({
        numero: pedido.numero,
        mesa: pedido.mesa,
        cliente: pedido.cliente,
        pagamento: pedido.pagamento,
        total: pedido.total,
        criadoEm: pedido.criadoEm,
        entregueEm: entregueEm(pedido),
      })),
    };

    const indice = this.relatorios.findIndex((item) => item.data === data);

    if (indice === -1) {
      this.relatorios.push(relatorio);
    } else {
      this.relatorios[indice] = relatorio;
    }

    this.store.salvar();

    return relatorio;
  }

  /** Dias com relatório salvo, mais recente primeiro (sem a lista de pedidos). */
  listar() {
    return this.relatorios
      .map(({ pedidos: _pedidos, ...resumo }) => resumo)
      .sort((a, b) => b.data.localeCompare(a.data));
  }

  buscar(data) {
    if (!FORMATO_DATA.test(data)) {
      throw erros.entradaInvalida('Data inválida.');
    }

    const relatorio = this.relatorios.find((item) => item.data === data);

    if (!relatorio) {
      throw erros.naoEncontrado('Não há relatório salvo para esse dia.');
    }

    return relatorio;
  }
}

/** Centavos em "1.234,56" (sem "R$", para a planilha somar). */
function valorPlanilha(centavos) {
  return (centavos / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function dataHora(iso) {
  return new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
}

function hora(iso) {
  return new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

/** Texto digitado pelo cliente: apóstrofo antes de = + - @ para o Excel não tratar o nome como fórmula. */
function textoSeguro(valor) {
  const conteudo = String(valor ?? '');

  return /^[=+\-@\t\r]/.test(conteudo) ? `'${conteudo}` : conteudo;
}

/** Célula da planilha, entre aspas quando tem ";", aspas ou quebra de linha. */
function celula(valor) {
  const conteudo = String(valor ?? '');

  return /[";\n\r]/.test(conteudo) ? `"${conteudo.replaceAll('"', '""')}"` : conteudo;
}

/** Planilha CSV (separador ";" e vírgula decimal, como o Excel em português abre direto). */
function planilhaCsv(relatorio) {
  const [ano, mes, dia] = relatorio.data.split('-');
  const linhas = [
    ['Relatório de caixa - Pastel do Pimenta'],
    ['Dia', `${dia}/${mes}/${ano}`],
    ['Gerado em', dataHora(relatorio.geradoEm)],
    [],
    ['Forma de pagamento', 'Pedidos', 'Valor (R$)'],
    ...ORDEM_PAGAMENTO.map((forma) => [
      FORMAS_PAGAMENTO[forma],
      relatorio.porPagamento[forma].quantidade,
      valorPlanilha(relatorio.porPagamento[forma].total),
    ]),
    ['Total', relatorio.quantidadePedidos, valorPlanilha(relatorio.total)],
    [],
    ['Pedidos cancelados', relatorio.cancelados],
    ['Pedidos em aberto na hora do relatório', relatorio.emAberto],
    [],
    ['Pedido', 'Mesa', 'Cliente', 'Pagamento', 'Valor (R$)', 'Hora do pedido', 'Hora da entrega'],
    ...relatorio.pedidos.map((pedido) => [
      pedido.numero,
      pedido.mesa,
      textoSeguro(pedido.cliente),
      FORMAS_PAGAMENTO[pedido.pagamento],
      valorPlanilha(pedido.total),
      hora(pedido.criadoEm),
      hora(pedido.entregueEm),
    ]),
  ];

  return `${BOM}${linhas.map((linha) => linha.map(celula).join(';')).join('\r\n')}\r\n`;
}

module.exports = { RelatoriosService, planilhaCsv };
