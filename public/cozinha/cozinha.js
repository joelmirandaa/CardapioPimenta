import {
  api,
  escapar,
  horaCurta,
  minutosDesde,
  mostrarToast,
  ouvirEventos,
  reais,
  situacaoTempo,
} from '/js/comum.js';
import { editarFoto, lerArquivo } from '/cozinha/editor-foto.js';
import { aplicarMascara, formatarCnpj, formatarTelefone } from '/cozinha/mascaras.js';
import { abrirDialogo, marcarCozinha } from '/js/navegacao.js';
import { configurarBotaoSom, tocar } from '/js/som.js';

// Na cozinha, o pedido que acabou de chegar já está "em espera" (aguardando ir para o preparo).
const NOMES_STATUS = {
  recebido: 'Em espera',
  em_espera: 'Em espera',
  em_preparo: 'Em preparo',
  pronto: 'Pronto',
  indo_para_mesa: 'Indo para a mesa',
  entregue: 'Entregue',
  cancelado: 'Cancelado',
};

const NOMES_PAGAMENTO = { especie: 'Espécie', pix: 'Pix', cartao: 'Cartão' };

const COLUNAS = {
  novos: ['recebido', 'em_espera'],
  preparo: ['em_preparo'],
  prontos: ['pronto', 'indo_para_mesa'],
};

const FINAIS = ['entregue', 'cancelado'];

const VAZIO_COLUNA = {
  novos: 'Nenhum pedido esperando.',
  preparo: 'Nada em preparo.',
  prontos: 'Nenhum pedido pronto.',
};

/** Próximos passos oferecidos em cada status (o "check" da cozinha). */
const ACOES_STATUS = {
  recebido: ['em_preparo', 'pronto'],
  em_espera: ['em_preparo', 'pronto'],
  em_preparo: ['pronto'],
};

const ESTIMATIVAS_RAPIDAS = [20, 30, 45];

const estado = {
  pedidos: new Map(),
  configuracoes: { tempoPadraoMin: 20, toleranciaAtrasoMin: 10 },
  pedidoMensagem: null,
  relatorio: null,
  // Pedidos com o campo "Definir" aberto e prontos abertos ("mostrar mais"): sobrevivem ao redesenho da tela.
  definindoTempo: new Set(),
  prontosAbertos: new Set(),
};

const $ = (seletor) => document.querySelector(seletor);

// ---------- Abas ----------

const TITULOS_ABAS = {
  pedidos: 'Pedidos',
  mesas: 'Mesas e QR Codes',
  cardapio: 'Cardápio',
  configuracoes: 'Configurações',
};

let abaAtual = 'pedidos';
let pedidosAbertos = 0;

// O título da aba do navegador acompanha a seção aberta. Em Pedidos, o número
// entre parênteses avisa de pedidos em aberto mesmo com a janela minimizada.
function atualizarTitulo() {
  const titulo = TITULOS_ABAS[abaAtual];
  document.title = abaAtual === 'pedidos' && pedidosAbertos ? `(${pedidosAbertos}) ${titulo}` : titulo;
}

/** A aba fica no endereço (/cozinha#configuracoes): voltar e recarregar mantêm a pessoa no lugar certo. */
function abaDoEndereco() {
  const nome = location.hash.slice(1);

  return Object.hasOwn(TITULOS_ABAS, nome) ? nome : 'pedidos';
}

function mostrarAba(nome) {
  document.querySelectorAll('[data-aba]').forEach((aba) => {
    aba.setAttribute('aria-selected', String(aba.dataset.aba === nome));
    $(`#aba-${aba.dataset.aba}`).classList.toggle('oculto', aba.dataset.aba !== nome);
  });

  abaAtual = nome;
  atualizarTitulo();
  // O painel recebe a seção atual no link, para o "voltar" dele trazer a pessoa de volta aqui (RF-026).
  $('#link-painel').href = `/painel?voltar=${nome}`;

  if (nome === 'mesas') {
    carregarMesas();
  }

  if (nome === 'cardapio') {
    carregarEditorCardapio();
  }

  if (nome === 'configuracoes') {
    carregarConfiguracoes();
  }
}

function configurarAbas() {
  document.querySelectorAll('[data-aba]').forEach((aba) => {
    aba.addEventListener('click', () => {
      if (aba.dataset.aba !== abaAtual) {
        history.pushState(null, '', `#${aba.dataset.aba}`);
      }

      mostrarAba(aba.dataset.aba);
    });
  });

  // Fechar um diálogo também passa por aqui: só troca (e recarrega) a aba se ela mudou.
  window.addEventListener('popstate', () => {
    if (abaDoEndereco() !== abaAtual) {
      mostrarAba(abaDoEndereco());
    }
  });
}

// ---------- Pedidos ----------

function htmlItens(pedido) {
  return pedido.itens
    .map(
      (item) => `
        <li>
          <span class="qtd">${item.quantidade}×</span>
          <span>
            <strong>${escapar(item.nome)}</strong> <small>nº ${item.codigo}</small>
            ${item.adicionais.length ? `<span class="adicionais-item">+ ${escapar(item.adicionais.map((a) => a.nome).join(', '))}</span>` : ''}
            ${item.observacao ? `<span class="obs-item">Obs.: ${escapar(item.observacao)}</span>` : ''}
          </span>
        </li>`,
    )
    .join('');
}

function htmlTempo(pedido) {
  const situacao = situacaoTempo(pedido, estado.configuracoes.toleranciaAtrasoMin);

  return `<span class="pilula-tempo tempo-${situacao.cor}" title="${escapar(situacao.detalhe)}">${escapar(situacao.texto)}</span>`;
}

/** Contagem do pedido em preparo com o "Definir" ao lado; o campo de minutos só aparece quando pedido. */
function htmlCabecalhoTempo(pedido) {
  if (pedido.status !== 'em_preparo') {
    return htmlTempo(pedido);
  }

  const aberto = estado.definindoTempo.has(pedido.id);

  return `
    <div class="tempo-cabecalho">
      ${htmlTempo(pedido)}
      ${aberto
        ? `<label class="sr-only" for="tempo-${pedido.id}">Minutos</label>
          <input id="tempo-${pedido.id}" class="entrada entrada-minutos" type="number" min="1" max="180"
            inputmode="numeric" placeholder="Min" data-tempo-manual>
          <button class="botao botao-pequeno botao-dourado" type="button" data-acao="definir-tempo">OK</button>`
        : `<button class="botao botao-pequeno botao-contorno" type="button" data-acao="abrir-definir"
            title="Escolher outro tempo">Definir</button>`}
    </div>`;
}

function htmlAcoes(pedido) {
  const estimativas = pedido.status === 'em_preparo'
    ? `
      <div class="grupo-acoes" role="group" aria-label="Tempo estimado">
        <span class="rotulo-acoes">Tempo para o cliente</span>
        ${ESTIMATIVAS_RAPIDAS.map(
          (minutos) => `
            <button class="botao botao-pequeno ${minutos === pedido.estimativaMin ? 'botao-dourado' : 'botao-contorno'}"
              type="button" data-estimativa="${minutos}">${minutos}′</button>`,
        ).join('')}
      </div>`
    : '';

  const status = ACOES_STATUS[pedido.status]
    .map(
      (proximo, indice) => `
        <button class="botao ${indice === 0 ? 'botao-primario' : 'botao-contorno'}" type="button"
          data-status="${proximo}">${NOMES_STATUS[proximo]}</button>`,
    )
    .join('');

  return `
    ${estimativas}
    <div class="grupo-acoes grupo-status">
      ${status}
    </div>
    <div class="grupo-acoes grupo-secundario">
      <button class="botao botao-pequeno botao-contorno" type="button" data-acao="mensagem">Avisar cliente</button>
      <button class="botao botao-pequeno botao-contorno" type="button" data-acao="imprimir">Imprimir</button>
      <button class="botao botao-pequeno botao-contorno botao-perigo" type="button" data-status="cancelado">Cancelar</button>
    </div>`;
}

function htmlPedido(pedido) {
  return `
    <article class="pedido status-${pedido.status} ${pedido.pedidoGrande ? 'pedido-grande' : ''}" data-id="${pedido.id}">
      <header class="pedido-cabecalho">
        <div>
          <h3>#${pedido.numero} <span class="pedido-mesa">Mesa ${pedido.mesa}</span></h3>
          <p class="pedido-meta">
            ${pedido.cliente ? `${escapar(pedido.cliente)} · ` : ''}${horaCurta(pedido.criadoEm)} (há ${minutosDesde(pedido.criadoEm)} min)
          </p>
        </div>
        ${htmlCabecalhoTempo(pedido)}
      </header>

      <p class="pedido-etiquetas">
        <span class="etiqueta etiqueta-pagamento">${NOMES_PAGAMENTO[pedido.pagamento]}</span>
        ${pedido.pedidoGrande ? `<span class="etiqueta etiqueta-grande">Pedido grande (${pedido.quantidadePasteis} pastéis)</span>` : ''}
      </p>

      <ul class="pedido-itens">${htmlItens(pedido)}</ul>

      ${pedido.mensagem ? `<p class="pedido-mensagem">Recado enviado: ${escapar(pedido.mensagem)}</p>` : ''}

      <p class="pedido-total">Total <strong>${reais(pedido.total)}</strong></p>

      <div class="pedido-acoes">${htmlAcoes(pedido)}</div>
    </article>`;
}

/** Momento em que o pedido ficou pronto (último registro "pronto" no histórico). */
function prontoEm(pedido) {
  return pedido.historico?.findLast((item) => item.status === 'pronto')?.em ?? pedido.atualizadoEm;
}

/** Pronto em forma de linha; a setinha abre os itens do pedido. */
function htmlPronto(pedido) {
  const aberto = estado.prontosAbertos.has(pedido.id);
  const quantidade = pedido.itens.reduce((soma, item) => soma + item.quantidade, 0);

  return `
    <article class="pronto-linha ${aberto ? 'aberto' : ''}" data-id="${pedido.id}">
      <div class="pronto-resumo">
        <button class="botao-seta" type="button" data-acao="alternar-pronto" aria-expanded="${aberto}"
          aria-controls="itens-pronto-${pedido.id}" aria-label="${aberto ? 'Mostrar menos' : 'Mostrar mais'} do pedido #${pedido.numero}">
          <svg class="icone" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
        </button>
        <strong class="pronto-numero">#${pedido.numero}</strong>
        <span class="pedido-mesa">Mesa ${pedido.mesa}</span>
        <span class="pronto-cliente">${escapar(pedido.cliente || '—')}</span>
        <span class="pronto-info">${quantidade} ${quantidade === 1 ? 'item' : 'itens'} · ${reais(pedido.total)}</span>
        <span class="pronto-info">Pronto há ${minutosDesde(prontoEm(pedido))} min</span>
        <button class="botao botao-pequeno botao-primario" type="button" data-status="entregue">Entregue</button>
      </div>
      ${aberto
        ? `<div id="itens-pronto-${pedido.id}" class="pronto-detalhe">
            <ul class="pedido-itens">${htmlItens(pedido)}</ul>
            <div class="grupo-acoes">
              <span class="etiqueta etiqueta-pagamento">${NOMES_PAGAMENTO[pedido.pagamento]}</span>
              <button class="botao botao-pequeno botao-contorno" type="button" data-acao="imprimir">Imprimir</button>
            </div>
          </div>`
        : ''}
    </article>`;
}

/** Guarda o que está sendo digitado nos campos de minutos, para o redesenho da tela não apagar. */
function guardarCamposDeTempo() {
  const valores = new Map();

  document.querySelectorAll('[data-tempo-manual]').forEach((campo) => {
    if (campo.value) {
      valores.set(campo.id, campo.value);
    }
  });

  return { valores, foco: document.activeElement?.matches('[data-tempo-manual]') ? document.activeElement.id : null };
}

function restaurarCamposDeTempo({ valores, foco }) {
  for (const [id, valor] of valores) {
    const campo = document.getElementById(id);

    if (campo) {
      campo.value = valor;
    }
  }

  if (foco) {
    document.getElementById(foco)?.focus();
  }
}

function renderizarPedidos() {
  const camposDeTempo = guardarCamposDeTempo();
  const pedidos = [...estado.pedidos.values()];
  // Mais antigo primeiro: a fila da cozinha segue a ordem de chegada.
  const porChegada = (a, b) => Date.parse(a.criadoEm) - Date.parse(b.criadoEm);
  const esqueceSeSaiu = (conjunto, status) =>
    conjunto.forEach((id) => !status.includes(estado.pedidos.get(id)?.status) && conjunto.delete(id));

  esqueceSeSaiu(estado.definindoTempo, COLUNAS.preparo);
  esqueceSeSaiu(estado.prontosAbertos, COLUNAS.prontos);

  let abertos = 0;

  for (const [coluna, status] of Object.entries(COLUNAS)) {
    const lista = pedidos.filter((pedido) => status.includes(pedido.status)).sort(porChegada);

    abertos += lista.length;
    $(`#qtd-${coluna}`).textContent = lista.length;
    $(`#coluna-${coluna}`).innerHTML = lista.length
      ? lista.map(coluna === 'prontos' ? htmlPronto : htmlPedido).join('')
      : `<p class="vazio">${VAZIO_COLUNA[coluna]}</p>`;
  }

  const finalizados = pedidos
    .filter((pedido) => FINAIS.includes(pedido.status))
    .sort((a, b) => Date.parse(b.atualizadoEm) - Date.parse(a.atualizadoEm));
  const totalDia = finalizados
    .filter((pedido) => pedido.status === 'entregue')
    .reduce((soma, pedido) => soma + pedido.total, 0);

  $('#contador-abertos').textContent = abertos;
  $('#qtd-finalizados').textContent = finalizados.length;
  $('#total-dia').textContent = reais(totalDia);
  $('#lista-finalizados').innerHTML = finalizados
    .map(
      (pedido) => `
        <div class="linha-finalizado" data-id="${pedido.id}">
          <strong>#${pedido.numero}</strong>
          <span>Mesa ${pedido.mesa}</span>
          <span>${escapar(pedido.cliente || '—')}</span>
          <span>${NOMES_PAGAMENTO[pedido.pagamento]}</span>
          <span>${reais(pedido.total)}</span>
          <span class="etiqueta">${NOMES_STATUS[pedido.status]} ${horaCurta(pedido.atualizadoEm)}</span>
          <button class="botao botao-pequeno botao-contorno" type="button" data-acao="ver-comanda">Ver comanda</button>
        </div>`,
    )
    .join('');

  restaurarCamposDeTempo(camposDeTempo);
  pedidosAbertos = abertos;
  atualizarTitulo();
}

function receberPedido(pedido) {
  const novo = !estado.pedidos.has(pedido.id);

  estado.pedidos.set(pedido.id, pedido);
  renderizarPedidos();

  if (novo) {
    tocar([880, 1175, 1568]);
    mostrarToast(`Novo pedido #${pedido.numero} — Mesa ${pedido.mesa}`);
  }
}

async function executarAcao(id, caminho, corpo) {
  try {
    const pedido = await api(`/api/cozinha/pedidos/${id}/${caminho}`, { method: 'PATCH', corpo });

    estado.pedidos.set(pedido.id, pedido);
    renderizarPedidos();
  } catch (erro) {
    mostrarToast(erro.message);
  }
}

/** Valor com sinal para o desconto (ex.: "- R$ 1,60"). */
function valorDaLinha(centavos) {
  return centavos < 0 ? `- ${reais(-centavos)}` : reais(centavos);
}

/** Busca no servidor os valores da comanda (taxas, desconto, dados da loja e rodapé, RF-024). */
async function buscarComanda(pedido) {
  try {
    return await api(`/api/cozinha/pedidos/${pedido.id}/comanda`);
  } catch (erro) {
    mostrarToast(erro.message);

    return null;
  }
}

/** Mesmo conteúdo para a impressão e para ver na tela. */
function htmlComanda(pedido, comanda) {
  const { loja } = comanda;
  const linhaValor = (rotulo, valor, classe = '') =>
    `<p class="comanda-linha ${classe}"><span>${escapar(rotulo)}</span><span>${valor}</span></p>`;

  return `
    <h1>Pastel do Pimenta</h1>
    ${loja.endereco ? `<p class="comanda-loja">${escapar(loja.endereco)}</p>` : ''}
    ${loja.telefone ? `<p class="comanda-loja">Tel.: ${escapar(loja.telefone)}</p>` : ''}
    ${loja.cnpj ? `<p class="comanda-loja">CNPJ: ${escapar(loja.cnpj)}</p>` : ''}
    <hr>
    <p class="comanda-destaque">PEDIDO #${pedido.numero} · MESA ${pedido.mesa}</p>
    <p>${new Date(pedido.criadoEm).toLocaleString('pt-BR')}</p>
    ${pedido.cliente ? `<p>Cliente: ${escapar(pedido.cliente)}</p>` : ''}
    <hr>
    <ul>${htmlItens(pedido)}</ul>
    <hr>
    <p>Pagamento: ${NOMES_PAGAMENTO[pedido.pagamento]}</p>
    ${comanda.linhas.length ? linhaValor('Subtotal', reais(comanda.subtotal)) : ''}
    ${comanda.linhas.map((linha) => linhaValor(linha.rotulo, valorDaLinha(linha.valor))).join('')}
    ${linhaValor('TOTAL', reais(comanda.total), 'comanda-destaque')}
    ${comanda.rodape ? `<hr><p class="comanda-rodape">${escapar(comanda.rodape)}</p>` : ''}`;
}

/** Imprime o conteúdo. "relatorio" usa folha A4 em vez do papel estreito da comanda; o título vira o nome do PDF. */
function imprimirHtml(html, { formato = 'comanda', titulo } = {}) {
  const tituloAnterior = document.title;

  $('#comanda-impressao').innerHTML = html;
  $('#comanda-impressao').classList.toggle('formato-relatorio', formato === 'relatorio');

  if (titulo) {
    document.title = titulo;
  }

  window.print();
  document.title = tituloAnterior;
}

async function imprimirComanda(pedido) {
  const comanda = await buscarComanda(pedido);

  if (comanda) {
    imprimirHtml(htmlComanda(pedido, comanda));
  }
}

/** Finalizados hoje: mostra a comanda do pedido numa janela, com opção de imprimir. */
async function verComanda(pedido) {
  const comanda = await buscarComanda(pedido);

  if (!comanda) {
    return;
  }

  $('#titulo-ver-comanda').textContent = `Comanda do pedido #${pedido.numero}`;
  $('#previa-comanda').innerHTML = htmlComanda(pedido, comanda);
  abrirDialogo($('#dialogo-comanda'));
}

function configurarPedidos() {
  $('#botao-imprimir-previa').addEventListener('click', () => imprimirHtml($('#previa-comanda').innerHTML));

  $('#aba-pedidos').addEventListener('click', (evento) => {
    const botao = evento.target.closest('button');
    const cartao = evento.target.closest('[data-id]');

    if (!botao || !cartao) {
      return;
    }

    const pedido = estado.pedidos.get(cartao.dataset.id);

    const minutosDigitados = Number(cartao.querySelector('[data-tempo-manual]')?.value);

    if (botao.dataset.estimativa) {
      executarAcao(pedido.id, 'estimativa', { minutos: Number(botao.dataset.estimativa) });
    } else if (botao.dataset.acao === 'abrir-definir') {
      estado.definindoTempo.add(pedido.id);
      renderizarPedidos();
      document.getElementById(`tempo-${pedido.id}`)?.focus();
    } else if (botao.dataset.acao === 'definir-tempo') {
      if (!minutosDigitados) {
        mostrarToast('Digite os minutos.');

        return;
      }

      estado.definindoTempo.delete(pedido.id);
      executarAcao(pedido.id, 'estimativa', { minutos: minutosDigitados });
    } else if (botao.dataset.acao === 'alternar-pronto') {
      if (!estado.prontosAbertos.delete(pedido.id)) {
        estado.prontosAbertos.add(pedido.id);
      }

      renderizarPedidos();
    } else if (botao.dataset.status) {
      const cancelar = botao.dataset.status === 'cancelado';

      if (cancelar && !confirm(`Cancelar o pedido #${pedido.numero} da mesa ${pedido.mesa}?`)) {
        return;
      }

      executarAcao(pedido.id, 'status', { status: botao.dataset.status });
    } else if (botao.dataset.acao === 'mensagem') {
      estado.pedidoMensagem = pedido.id;
      $('#texto-mensagem').value = pedido.mensagem;
      abrirDialogo($('#dialogo-mensagem'));
    } else if (botao.dataset.acao === 'imprimir') {
      imprimirComanda(pedido);
    } else if (botao.dataset.acao === 'ver-comanda') {
      verComanda(pedido);
    }
  });

  // No campo de minutos: Enter confirma, Esc fecha sem mudar o tempo.
  $('#aba-pedidos').addEventListener('keydown', (evento) => {
    if (!evento.target.matches('[data-tempo-manual]')) {
      return;
    }

    const cartao = evento.target.closest('[data-id]');

    if (evento.key === 'Enter') {
      cartao.querySelector('[data-acao="definir-tempo"]').click();
    } else if (evento.key === 'Escape') {
      estado.definindoTempo.delete(cartao.dataset.id);
      renderizarPedidos();
    }
  });

  $('#sugestoes-mensagem').addEventListener('click', (evento) => {
    if (evento.target.matches('button')) {
      $('#texto-mensagem').value = evento.target.textContent;
    }
  });

  $('#form-mensagem').addEventListener('submit', (evento) => {
    if (evento.submitter?.value === 'enviar') {
      executarAcao(estado.pedidoMensagem, 'mensagem', { mensagem: $('#texto-mensagem').value });
    }
  });
}

// ---------- Relatório do dia (RF-028) ----------

/** "2026-12-24" → "24/12/2026". */
function diaPorExtenso(data) {
  const [ano, mes, dia] = data.split('-');

  return `${dia}/${mes}/${ano}`;
}

function htmlRelatorio(relatorio) {
  const gerado = new Date(relatorio.geradoEm);
  const linhas = ['pix', 'cartao', 'especie']
    .map(
      (forma) => `
        <tr>
          <th scope="row">${NOMES_PAGAMENTO[forma]}</th>
          <td>${relatorio.porPagamento[forma].quantidade}</td>
          <td>${reais(relatorio.porPagamento[forma].total)}</td>
        </tr>`,
    )
    .join('');

  return `
    <h1>Relatório de caixa</h1>
    <p class="relatorio-meta">
      Dia <strong>${diaPorExtenso(relatorio.data)}</strong> · gerado em
      ${gerado.toLocaleDateString('pt-BR')} às ${horaCurta(relatorio.geradoEm)}
    </p>
    <table class="tabela-relatorio">
      <thead><tr><th scope="col">Pagamento</th><th scope="col">Pedidos</th><th scope="col">Valor</th></tr></thead>
      <tbody>${linhas}</tbody>
      <tfoot>
        <tr><th scope="row">Total</th><td>${relatorio.quantidadePedidos}</td><td>${reais(relatorio.total)}</td></tr>
      </tfoot>
    </table>
    <p class="relatorio-nota">
      Pedidos entregues, pelo valor dos itens. Cancelados: ${relatorio.cancelados}.
      ${relatorio.emAberto
        ? `<strong>${relatorio.emAberto} ${relatorio.emAberto === 1 ? 'pedido estava' : 'pedidos estavam'} em aberto</strong>
          na hora do relatório e não ${relatorio.emAberto === 1 ? 'entrou' : 'entraram'}; gere de novo depois de entregar.`
        : ''}
    </p>`;
}

async function mostrarRelatorio(data) {
  try {
    const relatorio = await api(`/api/cozinha/relatorios/${data}`);

    estado.relatorio = relatorio;
    $('#conteudo-relatorio').innerHTML = htmlRelatorio(relatorio);
    $('#botao-planilha').href = `/api/cozinha/relatorios/${relatorio.data}/planilha`;
  } catch (erro) {
    mostrarToast(erro.message);
  }
}

/** Gera (ou atualiza) o relatório de hoje, que fica salvo, e abre a janela com os dias salvos. */
async function gerarRelatorio() {
  const botao = $('#botao-relatorio');

  botao.disabled = true;

  try {
    const hoje = await api('/api/cozinha/relatorios', { method: 'POST' });
    const dias = await api('/api/cozinha/relatorios');

    $('#relatorio-dia').innerHTML = dias
      .map(
        (dia) => `
          <option value="${dia.data}">${diaPorExtenso(dia.data)}${dia.data === hoje.data ? ' (hoje)' : ''} · ${reais(dia.total)}</option>`,
      )
      .join('');
    $('#relatorio-dia').value = hoje.data;
    await mostrarRelatorio(hoje.data);
    abrirDialogo($('#dialogo-relatorio'));
  } catch (erro) {
    mostrarToast(erro.message);
  } finally {
    botao.disabled = false;
  }
}

function configurarRelatorio() {
  $('#botao-relatorio').addEventListener('click', gerarRelatorio);
  $('#relatorio-dia').addEventListener('change', (evento) => mostrarRelatorio(evento.target.value));
  $('#botao-pdf').addEventListener('click', () => {
    if (estado.relatorio) {
      imprimirHtml(htmlRelatorio(estado.relatorio), {
        formato: 'relatorio',
        titulo: `Relatorio ${estado.relatorio.data}`,
      });
    }
  });
}

// ---------- Mesas ----------

async function carregarMesas() {
  try {
    const mesas = await api('/api/cozinha/mesas');
    const versao = Date.now();

    $('#grade-mesas').innerHTML = mesas
      .map(
        (mesa) => `
          <article class="mesa" data-mesa="${mesa.numero}">
            <h3>Mesa ${mesa.numero}</h3>
            <img src="/api/cozinha/mesas/${mesa.numero}/qrcode.svg?v=${versao}" alt="QR Code da mesa ${mesa.numero}"
              width="180" height="180" loading="lazy">
            <div class="grupo-acoes">
              <button class="botao botao-pequeno botao-contorno" type="button" data-acao-mesa="novo-qrcode">Novo QR</button>
              <button class="botao botao-pequeno botao-contorno botao-perigo" type="button" data-acao-mesa="remover">Remover</button>
            </div>
          </article>`,
      )
      .join('');
  } catch (erro) {
    $('#erro-mesas').textContent = erro.message;
  }
}

function configurarMesas() {
  $('#form-mesa').addEventListener('submit', async (evento) => {
    evento.preventDefault();
    $('#erro-mesas').textContent = '';

    try {
      const valor = $('#numero-nova-mesa').value;
      const mesa = await api('/api/cozinha/mesas', { method: 'POST', corpo: { numero: valor || null } });

      $('#numero-nova-mesa').value = '';
      mostrarToast(`Mesa ${mesa.numero} criada.`);
      carregarMesas();
    } catch (erro) {
      $('#erro-mesas').textContent = erro.message;
    }
  });

  $('#grade-mesas').addEventListener('click', async (evento) => {
    const botao = evento.target.closest('[data-acao-mesa]');

    if (!botao) {
      return;
    }

    const numero = botao.closest('[data-mesa]').dataset.mesa;
    const remover = botao.dataset.acaoMesa === 'remover';
    const pergunta = remover
      ? `Remover a mesa ${numero}? O QR Code dela deixa de funcionar.`
      : `Gerar um novo QR Code para a mesa ${numero}? O QR Code impresso atual deixa de funcionar.`;

    if (!confirm(pergunta)) {
      return;
    }

    try {
      await api(remover ? `/api/cozinha/mesas/${numero}` : `/api/cozinha/mesas/${numero}/novo-qrcode`, {
        method: remover ? 'DELETE' : 'POST',
      });
      carregarMesas();
    } catch (erro) {
      $('#erro-mesas').textContent = erro.message;
    }
  });
}

// ---------- Editar cardápio ----------

/** "16,50" ou "16.50" → 1650 centavos; null se inválido. */
function lerPreco(texto) {
  const normalizado = String(texto).trim().replace(/\s|R\$/gi, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.');
  const valor = Number(normalizado);

  return normalizado && Number.isFinite(valor) && valor > 0 ? Math.round(valor * 100) : null;
}

function precoParaCampo(centavos) {
  return (centavos / 100).toFixed(2).replace('.', ',');
}

function htmlPratoEditavel(item) {
  return `
    <form class="prato" data-codigo="${item.codigo}">
      <div class="prato-foto">
        ${item.imagem
          ? `<img src="${escapar(item.imagem)}" alt="" width="96" height="96" loading="lazy">`
          : '<span class="sem-foto">Sem foto</span>'}
        <label class="botao botao-pequeno botao-contorno">
          ${item.imagem ? 'Trocar foto' : 'Enviar foto'}
          <input class="sr-only" type="file" accept="image/jpeg,image/png,image/webp" data-enviar-foto>
        </label>
        ${item.imagem
          ? '<button class="botao botao-pequeno botao-contorno" type="button" data-remover-foto>Tirar foto</button>'
          : ''}
      </div>
      <div class="prato-campos">
        <p class="prato-codigo">Nº ${item.codigo}${item.novo ? ' · <span class="etiqueta">Novo</span>' : ''}</p>
        <div class="campos-prato">
          <div class="campo">
            <label for="nome-${item.codigo}">Nome</label>
            <input id="nome-${item.codigo}" class="entrada" name="nome" maxlength="60" value="${escapar(item.nome)}" required>
          </div>
          <div class="campo">
            <label for="preco-${item.codigo}">Preço (R$)</label>
            <input id="preco-${item.codigo}" class="entrada" name="preco" inputmode="decimal"
              value="${precoParaCampo(item.preco)}" required>
          </div>
          <div class="campo campo-largo">
            <label for="ingredientes-${item.codigo}">Ingredientes (separe por vírgula)</label>
            <input id="ingredientes-${item.codigo}" class="entrada" name="ingredientes" maxlength="400"
              value="${escapar(item.ingredientes.join(', '))}">
          </div>
          <div class="campo campo-largo">
            <label for="descricao-${item.codigo}">Descrição</label>
            <input id="descricao-${item.codigo}" class="entrada" name="descricao" maxlength="120"
              value="${escapar(item.descricao)}">
          </div>
        </div>
        <div class="grupo-acoes">
          <button class="botao botao-pequeno botao-primario" type="submit">Salvar</button>
          ${item.novo
            ? '<button class="botao botao-pequeno botao-contorno botao-perigo" type="button" data-remover-prato>Remover prato</button>'
            : ''}
        </div>
      </div>
    </form>`;
}

async function carregarEditorCardapio() {
  try {
    const cardapio = await api('/api/cardapio');
    const selecionado = $('#novo-grupo').value;

    $('#novo-grupo').innerHTML = cardapio.grupos
      .map((grupo) => `<option value="${grupo.id}">${escapar(grupo.nome)}</option>`)
      .join('');

    if (selecionado) {
      $('#novo-grupo').value = selecionado;
    }

    $('#lista-cardapio').innerHTML = cardapio.grupos
      .map(
        (grupo) => `
          <details class="grupo-editor">
            <summary>${escapar(grupo.nome)} <span class="contador">${grupo.itens.length}</span></summary>
            ${grupo.nova && grupo.itens.length === 0
              ? `<div class="categoria-vazia">
                  <p>Nenhum prato nesta categoria ainda.</p>
                  <button class="botao botao-pequeno botao-contorno botao-perigo" type="button"
                    data-remover-categoria="${grupo.id}">Remover categoria</button>
                </div>`
              : `<div class="lista-pratos">${grupo.itens.map(htmlPratoEditavel).join('')}</div>`}
          </details>`,
      )
      .join('');
  } catch (erro) {
    $('#erro-cardapio').textContent = erro.message;
  }
}

/** Reabre as categorias que estavam abertas depois de recarregar a lista. */
async function recarregarMantendoAbertas() {
  const abertas = [...document.querySelectorAll('.grupo-editor[open] summary')].map((resumo) => resumo.firstChild.textContent.trim());

  await carregarEditorCardapio();

  document.querySelectorAll('.grupo-editor').forEach((grupo) => {
    if (abertas.includes(grupo.querySelector('summary').firstChild.textContent.trim())) {
      grupo.open = true;
    }
  });
}

async function enviarFoto(codigo, arquivo) {
  const resposta = await fetch(`/api/cozinha/cardapio/${codigo}/imagem`, {
    method: 'PUT',
    headers: { 'Content-Type': arquivo.type || 'application/octet-stream' },
    body: arquivo,
  });

  if (!resposta.ok) {
    const corpo = await resposta.json().catch(() => ({}));

    throw new Error(corpo.mensagem ?? 'Não foi possível enviar a foto.');
  }
}

function mostrarNovaCategoria(mostrar) {
  $('#nova-categoria').classList.toggle('oculto', !mostrar);
  $('#botao-nova-categoria').setAttribute('aria-expanded', String(mostrar));
  $('#erro-categoria').textContent = '';

  if (mostrar) {
    $('#categoria-nome').focus();
  } else {
    $('#categoria-nome').value = '';
  }
}

async function criarCategoria() {
  $('#erro-categoria').textContent = '';

  try {
    const categoria = await api('/api/cozinha/categorias', {
      method: 'POST',
      corpo: { nome: $('#categoria-nome').value, tipo: $('#categoria-tipo').value },
    });

    mostrarNovaCategoria(false);
    await recarregarMantendoAbertas();
    $('#novo-grupo').value = categoria.id;
    mostrarToast(`Categoria "${categoria.nome}" criada. Agora adicione o prato.`);
    $('#novo-nome').focus();
  } catch (erro) {
    $('#erro-categoria').textContent = erro.message;
  }
}

function configurarEditorCardapio() {
  $('#botao-nova-categoria').addEventListener('click', () => {
    mostrarNovaCategoria($('#nova-categoria').classList.contains('oculto'));
  });
  $('#botao-cancelar-categoria').addEventListener('click', () => mostrarNovaCategoria(false));
  $('#botao-criar-categoria').addEventListener('click', criarCategoria);

  // Enter no nome da categoria cria a categoria, em vez de enviar o prato.
  $('#categoria-nome').addEventListener('keydown', (evento) => {
    if (evento.key === 'Enter') {
      evento.preventDefault();
      criarCategoria();
    }
  });

  $('#form-novo-prato').addEventListener('submit', async (evento) => {
    evento.preventDefault();
    $('#erro-novo-prato').textContent = '';

    const preco = lerPreco($('#novo-preco').value);

    if (!preco) {
      $('#erro-novo-prato').textContent = 'Preço inválido. Use, por exemplo, 18,00.';

      return;
    }

    try {
      const item = await api('/api/cozinha/cardapio', {
        method: 'POST',
        corpo: {
          grupo: $('#novo-grupo').value,
          nome: $('#novo-nome').value,
          preco,
          ingredientes: $('#novo-ingredientes').value,
          descricao: $('#novo-descricao').value,
        },
      });

      ['#novo-nome', '#novo-preco', '#novo-ingredientes', '#novo-descricao'].forEach((campo) => {
        $(campo).value = '';
      });
      mostrarToast(`Prato Nº ${item.codigo} adicionado. Envie a foto na lista abaixo.`);
      await carregarEditorCardapio();

      const formulario = document.querySelector(`.prato[data-codigo="${item.codigo}"]`);

      formulario.closest('details').open = true;
      formulario.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } catch (erro) {
      $('#erro-novo-prato').textContent = erro.message;
    }
  });

  $('#lista-cardapio').addEventListener('submit', async (evento) => {
    evento.preventDefault();

    const formulario = evento.target;
    const codigo = formulario.dataset.codigo;
    const preco = lerPreco(formulario.elements.preco.value);

    $('#erro-cardapio').textContent = '';

    if (!preco) {
      $('#erro-cardapio').textContent = `Nº ${codigo}: preço inválido. Use, por exemplo, 18,00.`;
      formulario.elements.preco.focus();

      return;
    }

    try {
      await api(`/api/cozinha/cardapio/${codigo}`, {
        method: 'PATCH',
        corpo: {
          nome: formulario.elements.nome.value,
          preco,
          ingredientes: formulario.elements.ingredientes.value,
          descricao: formulario.elements.descricao.value,
        },
      });
      mostrarToast(`Nº ${codigo} salvo.`);
    } catch (erro) {
      $('#erro-cardapio').textContent = `Nº ${codigo}: ${erro.message}`;
    }
  });

  $('#lista-cardapio').addEventListener('change', async (evento) => {
    const entrada = evento.target.closest('[data-enviar-foto]');
    const arquivo = entrada?.files[0];

    if (!arquivo) {
      return;
    }

    $('#erro-cardapio').textContent = '';

    try {
      await enviarFoto(entrada.closest('[data-codigo]').dataset.codigo, arquivo);
      mostrarToast('Foto salva.');
      recarregarMantendoAbertas();
    } catch (erro) {
      $('#erro-cardapio').textContent = erro.message;
    }
  });

  $('#lista-cardapio').addEventListener('click', async (evento) => {
    const categoria = evento.target.closest('[data-remover-categoria]');

    if (categoria) {
      const nome = categoria.closest('details').querySelector('summary').firstChild.textContent.trim();

      if (confirm(`Remover a categoria "${nome}"?`)) {
        try {
          await api(`/api/cozinha/categorias/${encodeURIComponent(categoria.dataset.removerCategoria)}`, { method: 'DELETE' });
          recarregarMantendoAbertas();
        } catch (erro) {
          $('#erro-cardapio').textContent = erro.message;
        }
      }

      return;
    }

    const botao = evento.target.closest('[data-remover-foto], [data-remover-prato]');

    if (!botao) {
      return;
    }

    const codigo = botao.closest('[data-codigo]').dataset.codigo;
    const removerPrato = botao.matches('[data-remover-prato]');

    if (!confirm(removerPrato ? `Remover o prato Nº ${codigo} do cardápio?` : `Tirar a foto do prato Nº ${codigo}?`)) {
      return;
    }

    try {
      await api(removerPrato ? `/api/cozinha/cardapio/${codigo}` : `/api/cozinha/cardapio/${codigo}/imagem`, {
        method: 'DELETE',
      });
      recarregarMantendoAbertas();
    } catch (erro) {
      $('#erro-cardapio').textContent = erro.message;
    }
  });
}

// ---------- Configurações ----------

async function carregarConfiguracoes() {
  const dados = await api('/api/cozinha/configuracoes');
  const opcoes = new Set(dados.ipsDisponiveis);

  if (dados.enderecoBase) {
    opcoes.add(dados.enderecoBase);
  }

  $('#tempo-padrao').value = dados.tempoPadraoMin;
  $('#tolerancia').value = dados.toleranciaAtrasoMin;
  $('#limite-grande').value = dados.limitePedidoGrande;
  $('#endereco-base').innerHTML = [
    `<option value="">Automático (${escapar(dados.ipsDisponiveis[0] ?? 'localhost')})</option>`,
    ...[...opcoes].map(
      (endereco) =>
        `<option value="${escapar(endereco)}" ${endereco === dados.enderecoBase ? 'selected' : ''}>${escapar(endereco)}</option>`,
    ),
  ].join('');
  $('#endereco-em-uso').textContent = `Em uso: ${dados.enderecoEmUso}`;
  preencherComanda(dados.comanda);
  preencherPerfil(dados.perfil);
  await mostrarFotosLoja();
}

function preencherPerfil(perfil) {
  $('#perfil-instagram').value = perfil.linkInstagram;
  $('#perfil-avaliacao').value = perfil.linkAvaliacao;
}

/** Capa e foto de perfil: as URLs vêm nas configurações públicas, as mesmas que o cardápio do cliente usa. */
async function mostrarFotosLoja() {
  const { perfil } = (await api('/api/cardapio')).configuracoes;
  const urls = { capa: perfil.capa, perfil: perfil.foto };

  document.querySelectorAll('[data-foto]').forEach((bloco) => {
    const url = urls[bloco.dataset.foto];

    bloco.querySelector('[data-previa]').classList.toggle('oculto', !url);
    bloco.querySelector('[data-vazia]').classList.toggle('oculto', Boolean(url));
    bloco.querySelector('[data-remover]').classList.toggle('oculto', !url);
    bloco.querySelector('[data-texto-enviar]').textContent = url ? 'Trocar foto' : 'Enviar foto';

    if (url) {
      bloco.querySelector('[data-previa]').src = url;
    }
  });
}

function preencherComanda(comanda) {
  $('#servico-ativa').checked = comanda.taxaServico.ativa;
  $('#servico-percentual').value = comanda.taxaServico.percentual;
  $('#cartao-ativa').checked = comanda.taxaCartao.ativa;
  $('#cartao-percentual').value = comanda.taxaCartao.percentual;
  $('#pix-ativo').checked = comanda.descontoPix.ativo;
  $('#pix-percentual').value = comanda.descontoPix.percentual;
  $('#loja-endereco').value = comanda.loja.endereco;
  $('#loja-telefone').value = formatarTelefone(comanda.loja.telefone);
  $('#loja-cnpj').value = formatarCnpj(comanda.loja.cnpj);
  $('#comanda-rodape').value = comanda.rodape;
}

/** Abre a janela de ajuste; se a cozinha confirmar, envia a foto já recortada. */
async function ajustarEEnviarFoto(tipo, url) {
  const recortada = await editarFoto(url, tipo);

  if (!recortada) {
    return;
  }

  const resposta = await fetch(`/api/cozinha/fotos/${tipo}`, {
    method: 'PUT',
    headers: { 'Content-Type': recortada.type },
    body: recortada,
  });

  if (!resposta.ok) {
    const corpo = await resposta.json().catch(() => ({}));

    throw new Error(corpo.mensagem ?? 'Não foi possível enviar a foto.');
  }

  await mostrarFotosLoja();
  mostrarToast('Foto enviada.');
}

function configurarPerfil() {
  $('#form-perfil').addEventListener('submit', async (evento) => {
    evento.preventDefault();
    $('#msg-perfil').textContent = '';

    try {
      const perfil = await api('/api/cozinha/configuracoes/perfil', {
        method: 'PUT',
        corpo: {
          linkInstagram: $('#perfil-instagram').value,
          linkAvaliacao: $('#perfil-avaliacao').value,
        },
      });

      preencherPerfil(perfil);
      mostrarToast('Cardápio do cliente salvo.');
    } catch (erro) {
      $('#msg-perfil').textContent = erro.message;
    }
  });

  $('#form-perfil').addEventListener('change', async (evento) => {
    if (!evento.target.matches('[data-arquivo]')) {
      return;
    }

    const tipo = evento.target.closest('[data-foto]').dataset.foto;
    const arquivo = evento.target.files[0];

    evento.target.value = '';

    if (arquivo) {
      $('#msg-perfil').textContent = '';

      try {
        await ajustarEEnviarFoto(tipo, await lerArquivo(arquivo));
      } catch (erro) {
        $('#msg-perfil').textContent = erro.message;
      }
    }
  });

  // Toque na foto atual: ajusta de novo o enquadramento.
  $('#form-perfil').addEventListener('click', async (evento) => {
    const previa = evento.target.closest('[data-editar]');

    if (!previa) {
      return;
    }

    $('#msg-perfil').textContent = '';

    try {
      await ajustarEEnviarFoto(previa.closest('[data-foto]').dataset.foto, previa.src);
    } catch (erro) {
      $('#msg-perfil').textContent = erro.message;
    }
  });

  $('#form-perfil').addEventListener('click', async (evento) => {
    const botao = evento.target.closest('[data-remover]');

    if (!botao) {
      return;
    }

    $('#msg-perfil').textContent = '';

    try {
      await api(`/api/cozinha/fotos/${botao.closest('[data-foto]').dataset.foto}`, { method: 'DELETE' });
      await mostrarFotosLoja();
    } catch (erro) {
      $('#msg-perfil').textContent = erro.message;
    }
  });
}

function configurarConfiguracoes() {
  configurarPerfil();
  $('#form-comanda').addEventListener('submit', async (evento) => {
    evento.preventDefault();
    $('#msg-comanda').textContent = '';

    // Campo vazio vira 0; a validação dos valores é feita no servidor.
    const percentual = (seletor) => Number($(seletor).value || 0);

    try {
      const comanda = await api('/api/cozinha/configuracoes/comanda', {
        method: 'PUT',
        corpo: {
          taxaServico: { ativa: $('#servico-ativa').checked, percentual: percentual('#servico-percentual') },
          taxaCartao: { ativa: $('#cartao-ativa').checked, percentual: percentual('#cartao-percentual') },
          descontoPix: { ativo: $('#pix-ativo').checked, percentual: percentual('#pix-percentual') },
          loja: {
            endereco: $('#loja-endereco').value,
            telefone: $('#loja-telefone').value,
            cnpj: $('#loja-cnpj').value,
          },
          rodape: $('#comanda-rodape').value,
        },
      });

      preencherComanda(comanda);
      mostrarToast('Comanda salva.');
    } catch (erro) {
      $('#msg-comanda').textContent = erro.message;
    }
  });

  $('#form-config').addEventListener('submit', async (evento) => {
    evento.preventDefault();
    $('#msg-config').textContent = '';

    try {
      const dados = await api('/api/cozinha/configuracoes', {
        method: 'PUT',
        corpo: {
          tempoPadraoMin: Number($('#tempo-padrao').value),
          toleranciaAtrasoMin: Number($('#tolerancia').value),
          limitePedidoGrande: Number($('#limite-grande').value),
          enderecoBase: $('#endereco-base').value,
        },
      });

      estado.configuracoes = dados;
      renderizarPedidos();
      $('#endereco-em-uso').textContent = `Em uso: ${dados.enderecoEmUso}`;
      mostrarToast('Configurações salvas.');
    } catch (erro) {
      $('#msg-config').textContent = erro.message;
    }
  });

  $('#form-senha').addEventListener('submit', async (evento) => {
    evento.preventDefault();
    $('#msg-senha').textContent = '';

    try {
      await api('/api/cozinha/senhas', { method: 'PUT', corpo: { senha: $('#nova-senha').value } });
      $('#nova-senha').value = '';
      mostrarToast('Senha alterada.');
      // Trocar a senha encerra todas as sessões, inclusive esta: entra de novo com a senha nova.
      location.replace('/login?destino=/cozinha');
    } catch (erro) {
      $('#msg-senha').textContent = erro.message;
    }
  });
}

// ---------- Inicialização ----------

async function sincronizar() {
  const [dados, cardapio] = await Promise.all([api('/api/cozinha/pedidos'), api('/api/cardapio')]);

  estado.configuracoes = cardapio.configuracoes;
  estado.pedidos = new Map(dados.pedidos.map((pedido) => [pedido.id, pedido]));
  renderizarPedidos();
}

function atualizarConexao(conectado) {
  $('#indicador-conexao').classList.toggle('conectado', conectado);
  $('#texto-conexao').textContent = conectado ? 'Ao vivo' : 'Reconectando…';
}

function iniciar() {
  marcarCozinha(true);
  configurarAbas();
  aplicarMascara($('#loja-telefone'), formatarTelefone);
  aplicarMascara($('#loja-cnpj'), formatarCnpj);
  configurarPedidos();
  configurarRelatorio();
  configurarEditorCardapio();
  configurarMesas();
  configurarConfiguracoes();

  if (abaDoEndereco() !== abaAtual) {
    mostrarAba(abaDoEndereco());
  }

  configurarBotaoSom($('#botao-som'));

  $('#botao-sair').addEventListener('click', async () => {
    await api('/api/sessao', { method: 'DELETE' });
    marcarCozinha(false);
    location.replace('/login');
  });

  ouvirEventos(
    '/api/eventos/cozinha',
    {
      pedido: receberPedido,
      configuracoes: (configuracoes) => {
        estado.configuracoes = configuracoes;
        renderizarPedidos();
      },
    },
    {
      aoConectar: () =>
        sincronizar().catch((erro) => {
          if (erro.status === 401 || erro.status === 403) {
            location.replace('/login?destino=/cozinha');
          }
        }),
      aoMudarConexao: atualizarConexao,
    },
  );

  // Atualiza os cronômetros a cada 20 segundos.
  setInterval(renderizarPedidos, 20000);
}

iniciar();
