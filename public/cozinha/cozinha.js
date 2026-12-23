import {
  aplicarAjusteFoto,
  api,
  escapar,
  horaCurta,
  minutosDesde,
  mostrarToast,
  ouvirEventos,
  reais,
  situacaoTempo,
} from '/js/comum.js';
import { ativarSom, somAtivo, tocar } from '/js/som.js';

const NOMES_STATUS = {
  recebido: 'Recebido',
  em_espera: 'Em espera',
  em_preparo: 'Em preparo',
  pronto: 'Pronto',
  indo_para_mesa: 'Indo para a mesa',
  entregue: 'Entregue',
  cancelado: 'Cancelado',
};

const NOMES_PAGAMENTO = { especie: 'Espécie', pix: 'Pix', cartao: 'Cartão' };

const COLUNAS = {
  novos: ['recebido'],
  preparo: ['em_espera', 'em_preparo'],
  prontos: ['pronto', 'indo_para_mesa'],
};

const FINAIS = ['entregue', 'cancelado'];

/** Próximos passos oferecidos em cada status (o "check" da cozinha). */
const ACOES_STATUS = {
  recebido: ['em_espera', 'em_preparo', 'pronto'],
  em_espera: ['em_preparo', 'pronto'],
  em_preparo: ['pronto', 'em_espera'],
  pronto: ['indo_para_mesa', 'entregue'],
  indo_para_mesa: ['entregue', 'pronto'],
};

const ESTIMATIVAS_RAPIDAS = [10, 15, 20, 30, 45];

const estado = {
  pedidos: new Map(),
  configuracoes: { tempoPadraoMin: 20, toleranciaAtrasoMin: 10 },
  pedidoMensagem: null,
};

const $ = (seletor) => document.querySelector(seletor);

// ---------- Abas ----------

function configurarAbas() {
  document.querySelectorAll('[data-aba]').forEach((aba) => {
    aba.addEventListener('click', () => {
      document.querySelectorAll('[data-aba]').forEach((outra) => {
        outra.setAttribute('aria-selected', String(outra === aba));
        $(`#aba-${outra.dataset.aba}`).classList.toggle('oculto', outra !== aba);
      });

      if (aba.dataset.aba === 'mesas') {
        carregarMesas();
      }

      if (aba.dataset.aba === 'cardapio') {
        carregarEditorCardapio();
      }

      if (aba.dataset.aba === 'configuracoes') {
        carregarConfiguracoes();
      }
    });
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

function htmlAcoes(pedido) {
  if (FINAIS.includes(pedido.status)) {
    return '';
  }

  const precisaEstimativa = ['recebido', 'em_espera', 'em_preparo'].includes(pedido.status);
  const estimativas = precisaEstimativa
    ? `
      <div class="grupo-acoes" role="group" aria-label="Tempo estimado">
        <span class="rotulo-acoes">${pedido.prazoEm ? 'Ajustar tempo' : 'Tempo estimado'}</span>
        ${[...new Set([estado.configuracoes.tempoPadraoMin, ...ESTIMATIVAS_RAPIDAS])]
          .sort((a, b) => a - b)
          .map(
            (minutos) => `
              <button class="botao botao-pequeno ${minutos === estado.configuracoes.tempoPadraoMin ? 'botao-dourado' : 'botao-contorno'}"
                type="button" data-estimativa="${minutos}">${minutos}′</button>`,
          )
          .join('')}
      </div>
      <div class="grupo-acoes tempo-manual" role="group" aria-label="Tempo manual">
        ${pedido.prazoEm
          ? [5, 10, 15]
            .map(
              (minutos) => `
                <button class="botao botao-pequeno botao-contorno" type="button" data-tempo-extra="${minutos}">+${minutos}′</button>`,
            )
            .join('')
          : ''}
        <label class="sr-only" for="tempo-${pedido.id}">Minutos</label>
        <input id="tempo-${pedido.id}" class="entrada entrada-minutos" type="number" min="1" max="180"
          inputmode="numeric" placeholder="Min" data-tempo-manual>
        <button class="botao botao-pequeno botao-contorno" type="button" data-acao="definir-tempo">Definir</button>
        ${pedido.prazoEm
          ? '<button class="botao botao-pequeno botao-contorno" type="button" data-acao="somar-tempo">Somar</button>'
          : ''}
      </div>`
    : '';

  const status = ACOES_STATUS[pedido.status]
    .map(
      (proximo, indice) => `
        <button class="botao botao-pequeno ${indice === 0 ? 'botao-primario' : 'botao-contorno'}" type="button"
          data-status="${proximo}">${NOMES_STATUS[proximo]}</button>`,
    )
    .join('');

  return `
    ${estimativas}
    <div class="grupo-acoes">
      ${status}
    </div>
    <div class="grupo-acoes grupo-secundario">
      <button class="botao botao-pequeno botao-contorno" type="button" data-acao="mensagem">Avisar cliente</button>
      <button class="botao botao-pequeno botao-contorno" type="button" data-acao="imprimir">Imprimir comanda</button>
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
        ${htmlTempo(pedido)}
      </header>

      <p class="pedido-etiquetas">
        <span class="etiqueta">${NOMES_STATUS[pedido.status]}</span>
        <span class="etiqueta etiqueta-pagamento">${NOMES_PAGAMENTO[pedido.pagamento]}</span>
        ${pedido.pedidoGrande ? `<span class="etiqueta etiqueta-grande">Pedido grande (${pedido.quantidadePasteis} pastéis)</span>` : ''}
      </p>

      <ul class="pedido-itens">${htmlItens(pedido)}</ul>

      ${pedido.mensagem ? `<p class="pedido-mensagem">Recado enviado: ${escapar(pedido.mensagem)}</p>` : ''}

      <p class="pedido-total">Total <strong>${reais(pedido.total)}</strong></p>

      <div class="pedido-acoes">${htmlAcoes(pedido)}</div>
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

  let abertos = 0;

  for (const [coluna, status] of Object.entries(COLUNAS)) {
    const lista = pedidos.filter((pedido) => status.includes(pedido.status)).sort(porChegada);

    abertos += lista.length;
    $(`#qtd-${coluna}`).textContent = lista.length;
    $(`#coluna-${coluna}`).innerHTML = lista.length
      ? lista.map(htmlPedido).join('')
      : '<p class="vazio">Nenhum pedido aqui.</p>';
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
  document.title = abertos ? `(${abertos}) Cozinha — Pastel do Pimenta` : 'Cozinha — Pastel do Pimenta';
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

function imprimirHtml(html) {
  $('#comanda-impressao').innerHTML = html;
  window.print();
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
  $('#dialogo-comanda').showModal();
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
    } else if (botao.dataset.tempoExtra) {
      executarAcao(pedido.id, 'tempo-extra', { minutos: Number(botao.dataset.tempoExtra) });
    } else if (botao.dataset.acao === 'definir-tempo' || botao.dataset.acao === 'somar-tempo') {
      if (!minutosDigitados) {
        mostrarToast('Digite os minutos.');

        return;
      }

      cartao.querySelector('[data-tempo-manual]').value = '';
      executarAcao(pedido.id, botao.dataset.acao === 'definir-tempo' ? 'estimativa' : 'tempo-extra', {
        minutos: minutosDigitados,
      });
    } else if (botao.dataset.status) {
      const cancelar = botao.dataset.status === 'cancelado';

      if (cancelar && !confirm(`Cancelar o pedido #${pedido.numero} da mesa ${pedido.mesa}?`)) {
        return;
      }

      executarAcao(pedido.id, 'status', { status: botao.dataset.status });
    } else if (botao.dataset.acao === 'mensagem') {
      estado.pedidoMensagem = pedido.id;
      $('#texto-mensagem').value = pedido.mensagem;
      $('#dialogo-mensagem').showModal();
    } else if (botao.dataset.acao === 'imprimir') {
      imprimirComanda(pedido);
    } else if (botao.dataset.acao === 'ver-comanda') {
      verComanda(pedido);
    }
  });

  // Enter no campo de minutos = "Definir".
  $('#aba-pedidos').addEventListener('keydown', (evento) => {
    if (evento.key === 'Enter' && evento.target.matches('[data-tempo-manual]')) {
      evento.target.closest('[data-id]').querySelector('[data-acao="definir-tempo"]').click();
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
            <div class="lista-pratos">${grupo.itens.map(htmlPratoEditavel).join('')}</div>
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

function configurarEditorCardapio() {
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
  $('#endereco-em-uso').textContent = `Em uso agora: ${dados.enderecoEmUso}`;
  preencherComanda(dados.comanda);
  preencherPerfil(dados.perfil);
  await mostrarFotosLoja();
}

function preencherPerfil(perfil) {
  $('#perfil-wifi-nome').value = perfil.wifi.nome;
  $('#perfil-wifi-senha').value = perfil.wifi.senha;
  $('#perfil-avaliacao').value = perfil.linkAvaliacao;
}

/** Capa e foto de perfil: as URLs vêm nas configurações públicas, as mesmas que o cardápio do cliente usa. */
async function mostrarFotosLoja() {
  const { perfil } = (await api('/api/cardapio')).configuracoes;
  const fotos = {
    capa: { url: perfil.capa, ajuste: perfil.capaAjuste },
    perfil: { url: perfil.foto, ajuste: perfil.fotoAjuste },
  };

  document.querySelectorAll('[data-foto]').forEach((bloco) => {
    const { url, ajuste } = fotos[bloco.dataset.foto];

    bloco.querySelector('[data-previa]').classList.toggle('oculto', !url);
    bloco.querySelector('[data-vazia]').classList.toggle('oculto', Boolean(url));
    bloco.querySelector('[data-remover]').classList.toggle('oculto', !url);
    bloco.querySelector('[data-ajuste]').classList.toggle('oculto', !url);
    bloco.querySelector('[data-texto-enviar]').textContent = url ? 'Trocar foto' : 'Enviar foto';

    if (url) {
      bloco.querySelector('[data-previa]').src = url;
      mostrarAjuste(bloco, ajuste);
    }
  });
}

// ---------- Posição e zoom das fotos da loja ----------

function lerAjuste(bloco) {
  const valor = (eixo) => Number(bloco.querySelector(`[data-eixo="${eixo}"]`).value);

  return { x: valor('x'), y: valor('y'), zoom: valor('zoom') };
}

function mostrarAjuste(bloco, ajuste) {
  for (const [eixo, valor] of Object.entries(ajuste)) {
    bloco.querySelector(`[data-eixo="${eixo}"]`).value = valor;
  }

  aplicarAjusteFoto(bloco.querySelector('[data-previa]'), ajuste);
}

async function salvarAjuste(bloco) {
  $('#msg-perfil').textContent = '';

  try {
    const ajuste = await api(`/api/cozinha/fotos/${bloco.dataset.foto}/ajuste`, {
      method: 'PATCH',
      corpo: lerAjuste(bloco),
    });

    mostrarAjuste(bloco, ajuste);
  } catch (erro) {
    $('#msg-perfil').textContent = erro.message;
  }
}

/** Barras mudam a prévia na hora e salvam ao soltar; arrastar a foto move o ponto de foco. */
function configurarAjusteFotos() {
  document.querySelectorAll('[data-foto]').forEach((bloco) => {
    const moldura = bloco.querySelector('[data-moldura]');
    const imagem = bloco.querySelector('[data-previa]');
    let arraste = null;

    bloco.querySelectorAll('[data-eixo]').forEach((barra) => {
      barra.addEventListener('input', () => aplicarAjusteFoto(imagem, lerAjuste(bloco)));
      barra.addEventListener('change', () => salvarAjuste(bloco));
    });

    bloco.querySelector('[data-centralizar]').addEventListener('click', () => {
      mostrarAjuste(bloco, { x: 50, y: 50, zoom: 1 });
      salvarAjuste(bloco);
    });

    moldura.addEventListener('pointerdown', (evento) => {
      if (imagem.classList.contains('oculto')) {
        return;
      }

      moldura.setPointerCapture(evento.pointerId);
      arraste = { x: evento.clientX, y: evento.clientY, inicio: lerAjuste(bloco) };
    });

    moldura.addEventListener('pointermove', (evento) => {
      if (!arraste) {
        return;
      }

      // Arrastar para a direita mostra mais da esquerda da foto, como ao mover uma foto com o dedo.
      const { width, height } = moldura.getBoundingClientRect();
      const limitar = (valor) => Math.round(Math.min(100, Math.max(0, valor)));
      const ajuste = {
        ...arraste.inicio,
        x: limitar(arraste.inicio.x - ((evento.clientX - arraste.x) / width) * 100),
        y: limitar(arraste.inicio.y - ((evento.clientY - arraste.y) / height) * 100),
      };

      mostrarAjuste(bloco, ajuste);
    });

    const soltar = () => {
      if (arraste) {
        arraste = null;
        salvarAjuste(bloco);
      }
    };

    moldura.addEventListener('pointerup', soltar);
    moldura.addEventListener('pointercancel', soltar);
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
  $('#loja-telefone').value = comanda.loja.telefone;
  $('#loja-cnpj').value = comanda.loja.cnpj;
  $('#comanda-rodape').value = comanda.rodape;
}

function configurarPerfil() {
  configurarAjusteFotos();

  $('#form-perfil').addEventListener('submit', async (evento) => {
    evento.preventDefault();
    $('#msg-perfil').textContent = '';

    try {
      const perfil = await api('/api/cozinha/configuracoes/perfil', {
        method: 'PUT',
        corpo: {
          wifi: { nome: $('#perfil-wifi-nome').value, senha: $('#perfil-wifi-senha').value },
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

    if (!arquivo) {
      return;
    }

    $('#msg-perfil').textContent = '';

    try {
      const resposta = await fetch(`/api/cozinha/fotos/${tipo}`, {
        method: 'PUT',
        headers: { 'Content-Type': arquivo.type || 'application/octet-stream' },
        body: arquivo,
      });

      if (!resposta.ok) {
        const corpo = await resposta.json().catch(() => ({}));

        throw new Error(corpo.mensagem ?? 'Não foi possível enviar a foto.');
      }

      await mostrarFotosLoja();
      mostrarToast('Foto trocada.');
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
      $('#endereco-em-uso').textContent = `Em uso agora: ${dados.enderecoEmUso}`;
      mostrarToast('Configurações salvas.');
    } catch (erro) {
      $('#msg-config').textContent = erro.message;
    }
  });

  $('#form-senha').addEventListener('submit', async (evento) => {
    evento.preventDefault();
    $('#msg-senha').textContent = '';

    const papel = $('#papel-senha').value;

    try {
      await api('/api/cozinha/senhas', { method: 'PUT', corpo: { papel, senha: $('#nova-senha').value } });
      $('#nova-senha').value = '';
      mostrarToast('Senha alterada.');

      if (papel === 'cozinha') {
        location.href = '/login?destino=/cozinha';
      }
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
  configurarAbas();
  configurarPedidos();
  configurarEditorCardapio();
  configurarMesas();
  configurarConfiguracoes();

  $('#botao-som').addEventListener('click', async () => {
    await ativarSom();
    tocar([880]);
    $('#botao-som').textContent = somAtivo() ? 'Som ativo' : 'Ativar som';
  });

  $('#botao-sair').addEventListener('click', async () => {
    await api('/api/sessao', { method: 'DELETE' });
    location.href = '/login';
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
            location.href = '/login?destino=/cozinha';
          }
        }),
      aoMudarConexao: atualizarConexao,
    },
  );

  // Atualiza os cronômetros a cada 20 segundos.
  setInterval(renderizarPedidos, 20000);
}

iniciar();
