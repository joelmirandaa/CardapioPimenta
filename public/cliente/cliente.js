import { api, escapar, mostrarToast, ouvirEventos, reais, situacaoTempo } from '/js/comum.js';

const estado = {
  cardapio: null,
  itensPorCodigo: new Map(),
  adicionais: [],
  configuracoes: { toleranciaAtrasoMin: 10, limitePedidoGrande: 5 },
  mesa: null,
  token: null,
  carrinho: [],
  pedidos: new Map(),
  chamadoAberto: false,
  edicao: null,
};

const $ = (seletor) => document.querySelector(seletor);

// ---------- Mesa (vem do QR Code: /mesa/7?t=TOKEN) ----------

function lerMesaDaUrl() {
  const correspondencia = /^\/mesa\/(\d+)$/.exec(location.pathname);
  const token = new URLSearchParams(location.search).get('t');

  if (correspondencia && token) {
    estado.mesa = Number(correspondencia[1]);
    estado.token = token;
  }
}

function urlMesa(sufixo = '') {
  return `/api/mesas/${estado.mesa}${sufixo}?t=${encodeURIComponent(estado.token)}`;
}

function chaveCarrinho() {
  return `pimenta-carrinho-mesa-${estado.mesa}`;
}

function salvarCarrinho() {
  localStorage.setItem(chaveCarrinho(), JSON.stringify(estado.carrinho));
}

function carregarCarrinho() {
  try {
    const salvo = JSON.parse(localStorage.getItem(chaveCarrinho()) ?? '[]');

    estado.carrinho = salvo.filter((linha) => estado.itensPorCodigo.has(linha.codigo));
  } catch {
    estado.carrinho = [];
  }
}

// ---------- Cardápio ----------

function rotuloPreco(item) {
  return item.tamanho && item.tipo === 'bebida' ? `${item.tamanho} · ${reais(item.preco)}` : reais(item.preco);
}

function descricaoItem(item) {
  if (item.ingredientes.length > 0) {
    const lista = item.ingredientes.join(', ');

    return lista.charAt(0).toUpperCase() + lista.slice(1);
  }

  return item.descricao;
}

function htmlItem(item, grupo, podePedir) {
  const foto = item.imagem
    ? `<img class="item-foto" src="${escapar(item.imagem)}" alt="" loading="lazy" width="64" height="64">`
    : `<span class="item-numero">${item.codigo}</span>`;

  return `
    <li>
      <button class="item ${grupo.id === 'especiais' ? 'item-especial' : ''}" type="button"
        data-codigo="${item.codigo}" ${podePedir ? '' : 'aria-disabled="true"'}>
        ${foto}
        <span class="item-textos">
          <span class="item-titulo">${item.imagem ? `${item.codigo} · ` : ''}${escapar(item.nome)}</span>
          <span class="item-ingredientes">${escapar(descricaoItem(item))}</span>
        </span>
        <span class="item-preco">${escapar(rotuloPreco(item))}</span>
        ${podePedir ? '<span class="item-mais" aria-hidden="true">+</span>' : ''}
      </button>
    </li>`;
}

/** Grupos exibidos como páginas: um por vez, trocando pelos filtros, pelas setas ou arrastando para o lado. */
function gruposVisiveis() {
  return estado.cardapio.grupos.filter((grupo) => grupo.id !== 'adicionais');
}

function renderizarCardapio() {
  const grupos = gruposVisiveis();
  const podePedir = estado.mesa !== null;

  $('#lista-categorias').innerHTML = grupos
    .map(
      (grupo, indice) => `
        <button class="categoria" type="button" data-indice-grupo="${indice}">${escapar(grupo.nome)}</button>`,
    )
    .join('');

  $('#cardapio').innerHTML = grupos
    .map((grupo, indice) => {
      const anterior = grupos[indice - 1];
      const proximo = grupos[indice + 1];

      return `
        <section class="grupo oculto" data-grupo="${indice}" aria-labelledby="titulo-${grupo.id}">
          <h2 class="grupo-titulo" id="titulo-${grupo.id}">
            ${escapar(grupo.nome)}
            ${grupo.secao === 'pasteis' ? '<span class="etiqueta">22 cm</span>' : ''}
          </h2>
          <ul class="itens">${grupo.itens.map((item) => htmlItem(item, grupo, podePedir)).join('')}</ul>
          <div class="navegacao-grupos">
            ${anterior
              ? `<button class="botao botao-contorno" type="button" data-indice-grupo="${indice - 1}">‹ ${escapar(anterior.nome)}</button>`
              : '<span></span>'}
            ${proximo
              ? `<button class="botao botao-dourado" type="button" data-indice-grupo="${indice + 1}">${escapar(proximo.nome)} ›</button>`
              : ''}
          </div>
        </section>`;
    })
    .join('');

  $('#cardapio').setAttribute('aria-busy', 'false');
  mostrarGrupo(estado.grupoAtual ?? 0, { rolar: false });
}

function mostrarGrupo(indice, { rolar = true, direcao = 0 } = {}) {
  const total = gruposVisiveis().length;
  const alvo = Math.min(total - 1, Math.max(0, indice));

  estado.grupoAtual = alvo;

  document.querySelectorAll('#cardapio [data-grupo]').forEach((secao) => {
    const ativa = Number(secao.dataset.grupo) === alvo;

    secao.classList.toggle('oculto', !ativa);
    secao.classList.remove('entrar-direita', 'entrar-esquerda');

    if (ativa && direcao !== 0) {
      secao.classList.add(direcao > 0 ? 'entrar-direita' : 'entrar-esquerda');
    }
  });

  const chips = document.querySelectorAll('#lista-categorias [data-indice-grupo]');

  chips.forEach((chip) => {
    const ativo = Number(chip.dataset.indiceGrupo) === alvo;

    chip.classList.toggle('ativa', ativo);
    chip.setAttribute('aria-current', ativo ? 'true' : 'false');

    if (ativo) {
      chip.scrollIntoView({ block: 'nearest', inline: 'center', behavior: rolar ? 'smooth' : 'auto' });
    }
  });

  $('#categoria-anterior').disabled = alvo === 0;
  $('#categoria-proxima').disabled = alvo === total - 1;

  if (rolar) {
    const topoCategorias = $('.categorias').getBoundingClientRect().top + window.scrollY;

    if (window.scrollY > topoCategorias) {
      window.scrollTo({ top: topoCategorias, behavior: 'smooth' });
    }
  }
}

function configurarNavegacaoGrupos() {
  const irPara = (indice) => mostrarGrupo(indice, { direcao: indice - estado.grupoAtual });

  document.addEventListener('click', (evento) => {
    const botao = evento.target.closest('[data-indice-grupo]');

    if (botao) {
      irPara(Number(botao.dataset.indiceGrupo));
    }
  });

  $('#categoria-anterior').addEventListener('click', () => irPara(estado.grupoAtual - 1));
  $('#categoria-proxima').addEventListener('click', () => irPara(estado.grupoAtual + 1));

  // Arrastar o dedo para o lado troca de categoria (só gesto claramente horizontal).
  let inicio = null;

  $('#cardapio').addEventListener(
    'touchstart',
    (evento) => {
      inicio = { x: evento.touches[0].clientX, y: evento.touches[0].clientY };
    },
    { passive: true },
  );

  $('#cardapio').addEventListener(
    'touchend',
    (evento) => {
      if (!inicio) {
        return;
      }

      const dx = evento.changedTouches[0].clientX - inicio.x;
      const dy = evento.changedTouches[0].clientY - inicio.y;

      inicio = null;

      if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) {
        irPara(estado.grupoAtual + (dx < 0 ? 1 : -1));
      }
    },
    { passive: true },
  );
}

// ---------- Diálogo do item ----------

function precoLinha(linha) {
  const item = estado.itensPorCodigo.get(linha.codigo);
  const extras = linha.adicionais.reduce((soma, codigo) => soma + estado.itensPorCodigo.get(codigo).preco, 0);

  return (item.preco + extras) * linha.quantidade;
}

function atualizarTotalItem() {
  $('#item-quantidade').textContent = estado.edicao.quantidade;
  $('#item-total').textContent = reais(precoLinha(estado.edicao));
}

function abrirItem(codigo) {
  const item = estado.itensPorCodigo.get(codigo);

  estado.edicao = { codigo, quantidade: 1, adicionais: [], observacao: '' };

  $('#item-codigo').textContent = `Nº ${item.codigo}${item.tamanho && item.tipo !== 'bebida' ? ` · ${item.tamanho}` : ''}`;
  $('#item-nome').textContent = item.tipo === 'bebida' && item.tamanho ? `${item.nome} ${item.tamanho}` : item.nome;
  $('#item-descricao').textContent = descricaoItem(item);
  $('#item-observacao').value = '';
  // Bebidas não têm sugestão de observação ("bem passado" não faz sentido num suco).
  $('#item-observacao').placeholder = item.tipo === 'bebida' ? '' : 'Ex.: sem azeitona, bem passado';
  $('#item-imagem').classList.toggle('oculto', !item.imagem);

  if (item.imagem) {
    $('#item-imagem').src = item.imagem;
  } else {
    $('#item-imagem').removeAttribute('src');
  }
  $('#item-adicionais').classList.toggle('oculto', !item.aceitaAdicionais);
  $('#lista-adicionais').innerHTML = estado.adicionais
    .map(
      (adicional) => `
        <label class="opcao-adicional">
          <input type="checkbox" value="${adicional.codigo}">
          <span>${escapar(adicional.nome)}</span>
          <span class="adicional-preco">+ ${reais(adicional.preco)}</span>
        </label>`,
    )
    .join('');

  atualizarTotalItem();
  $('#dialogo-item').showModal();
}

/** Vale com ou sem mesa: sem o QR Code, explica como pedir em vez de não fazer nada. */
function configurarCliqueNoCardapio() {
  $('#cardapio').addEventListener('click', (evento) => {
    const botao = evento.target.closest('[data-codigo]');

    if (!botao) {
      return;
    }

    if (estado.mesa === null) {
      mostrarToast('Para pedir, escaneie o QR Code que está na sua mesa.', 4000);

      return;
    }

    abrirItem(Number(botao.dataset.codigo));
  });
}

function configurarDialogoItem() {
  $('#dialogo-item').addEventListener('click', (evento) => {
    const botao = evento.target.closest('[data-quantidade]');

    if (botao) {
      estado.edicao.quantidade = Math.min(20, Math.max(1, estado.edicao.quantidade + Number(botao.dataset.quantidade)));
      atualizarTotalItem();
    }
  });

  $('#lista-adicionais').addEventListener('change', () => {
    estado.edicao.adicionais = [...$('#lista-adicionais').querySelectorAll('input:checked')].map((caixa) =>
      Number(caixa.value),
    );
    atualizarTotalItem();
  });

  $('#form-item').addEventListener('submit', (evento) => {
    if (evento.submitter?.value !== 'adicionar') {
      return;
    }

    estado.edicao.observacao = $('#item-observacao').value.trim();
    estado.carrinho.push({ ...estado.edicao, chave: crypto.randomUUID?.() ?? String(Date.now()) });
    salvarCarrinho();
    atualizarBarra();
    mostrarToast('Adicionado ao pedido', 1800);
  });
}

// ---------- Carrinho ----------

function totalCarrinho() {
  return estado.carrinho.reduce((soma, linha) => soma + precoLinha(linha), 0);
}

function quantidadePasteis() {
  const pasteisPorCombo = { 88: 2, 89: 3 };

  return estado.carrinho.reduce((soma, linha) => {
    const item = estado.itensPorCodigo.get(linha.codigo);

    if (item.tipo === 'pastel' || item.tipo === 'doce') {
      return soma + linha.quantidade;
    }

    return soma + (pasteisPorCombo[item.codigo] ?? 0) * linha.quantidade;
  }, 0);
}

function atualizarBarra() {
  const quantidade = estado.carrinho.reduce((soma, linha) => soma + linha.quantidade, 0);

  $('#contador-carrinho').textContent = quantidade;
  $('#total-carrinho').textContent = reais(totalCarrinho());
  $('#botao-carrinho').disabled = quantidade === 0;
}

function renderizarCarrinho() {
  $('#itens-carrinho').innerHTML = estado.carrinho
    .map((linha) => {
      const item = estado.itensPorCodigo.get(linha.codigo);
      const nome = item.tipo === 'bebida' && item.tamanho ? `${item.nome} ${item.tamanho}` : item.nome;
      const adicionais = linha.adicionais.map((codigo) => estado.itensPorCodigo.get(codigo).nome).join(', ');

      return `
        <li class="linha-carrinho" data-chave="${escapar(linha.chave)}">
          <div class="linha-carrinho-textos">
            <strong>${escapar(nome)}</strong>
            ${adicionais ? `<span>+ ${escapar(adicionais)}</span>` : ''}
            ${linha.observacao ? `<span class="linha-obs">“${escapar(linha.observacao)}”</span>` : ''}
            <span class="linha-preco">${reais(precoLinha(linha))}</span>
          </div>
          <div class="seletor-quantidade seletor-pequeno">
            <button class="botao botao-icone" type="button" data-acao="menos"
              aria-label="Diminuir ${escapar(nome)}">−</button>
            <output>${linha.quantidade}</output>
            <button class="botao botao-icone" type="button" data-acao="mais" aria-label="Aumentar ${escapar(nome)}">+</button>
          </div>
        </li>`;
    })
    .join('');

  $('#total-final').textContent = reais(totalCarrinho());
  $('#aviso-pedido-grande').classList.toggle('oculto', quantidadePasteis() < estado.configuracoes.limitePedidoGrande);
  $('#botao-enviar').disabled = estado.carrinho.length === 0;
}

function configurarCarrinho() {
  $('#nome-cliente').value = localStorage.getItem('pimenta-nome') ?? '';

  $('#botao-carrinho').addEventListener('click', () => {
    $('#erro-carrinho').textContent = '';
    renderizarCarrinho();
    $('#dialogo-carrinho').showModal();
  });

  $('#itens-carrinho').addEventListener('click', (evento) => {
    const botao = evento.target.closest('[data-acao]');

    if (!botao) {
      return;
    }

    const chave = botao.closest('[data-chave]').dataset.chave;
    const linha = estado.carrinho.find((item) => item.chave === chave);

    linha.quantidade += botao.dataset.acao === 'mais' ? 1 : -1;
    linha.quantidade = Math.min(20, linha.quantidade);
    estado.carrinho = estado.carrinho.filter((item) => item.quantidade > 0);

    salvarCarrinho();
    atualizarBarra();
    renderizarCarrinho();

    if (estado.carrinho.length === 0) {
      $('#dialogo-carrinho').close();
    }
  });

  $('#form-carrinho').addEventListener('submit', async (evento) => {
    if (evento.submitter?.value !== 'enviar') {
      return;
    }

    evento.preventDefault();

    const pagamento = $('#form-carrinho').querySelector('input[name="pagamento"]:checked')?.value;

    if (!pagamento) {
      $('#erro-carrinho').textContent = 'Escolha a forma de pagamento.';

      return;
    }

    const nome = $('#nome-cliente').value.trim();
    const botao = $('#botao-enviar');

    botao.disabled = true;
    botao.textContent = 'Enviando…';

    try {
      const pedido = await api(urlMesa('/pedidos'), {
        method: 'POST',
        corpo: {
          cliente: nome,
          pagamento,
          itens: estado.carrinho.map(({ codigo, quantidade, adicionais, observacao }) => ({
            codigo,
            quantidade,
            adicionais,
            observacao,
          })),
        },
      });

      localStorage.setItem('pimenta-nome', nome);
      estado.carrinho = [];
      salvarCarrinho();
      atualizarBarra();
      receberPedido(pedido);
      $('#dialogo-carrinho').close();
      mostrarToast(`Pedido #${pedido.numero} enviado para a cozinha!`);
      // Depois que o diálogo fecha o foco volta ao botão; rolar no próximo quadro mostra o acompanhamento.
      requestAnimationFrame(() => window.scrollTo({ top: 0, behavior: 'smooth' }));
    } catch (erro) {
      $('#erro-carrinho').textContent = erro.message;
    } finally {
      botao.disabled = false;
      botao.textContent = 'Enviar para a cozinha';
    }
  });
}

// ---------- Acompanhamento dos pedidos ----------

function receberPedido(pedido) {
  const anterior = estado.pedidos.get(pedido.id);

  estado.pedidos.set(pedido.id, pedido);

  if (anterior && anterior.status !== pedido.status && pedido.status === 'pronto') {
    mostrarToast(`Pedido #${pedido.numero} está pronto!`, 5000);
    navigator.vibrate?.(300);
  }

  renderizarPedidos();
}

function renderizarPedidos() {
  const pedidos = [...estado.pedidos.values()].sort((a, b) => Date.parse(b.criadoEm) - Date.parse(a.criadoEm));

  $('#meus-pedidos').classList.toggle('oculto', pedidos.length === 0);
  $('#lista-meus-pedidos').innerHTML = pedidos
    .map((pedido) => {
      const situacao = situacaoTempo(pedido, estado.configuracoes.toleranciaAtrasoMin);
      const nomeStatus = estado.cardapio.status[pedido.status];
      const resumo = pedido.itens.map((item) => `${item.quantidade}× ${item.nome}`).join(' · ');

      return `
        <article class="cartao-pedido tempo-${situacao.cor}">
          <div class="cartao-pedido-tempo">
            <span class="tempo-valor ${situacao.texto.length > 7 ? 'tempo-longo' : ''}">${escapar(situacao.texto)}</span>
          </div>
          <div class="cartao-pedido-info">
            <p class="cartao-pedido-titulo">
              <strong>Pedido #${pedido.numero}</strong>
              <span class="etiqueta">${escapar(nomeStatus)}</span>
            </p>
            <p class="cartao-pedido-detalhe">${escapar(situacao.detalhe)}</p>
            ${pedido.pedidoGrande && !['pronto', 'indo_para_mesa', 'entregue'].includes(pedido.status)
              ? '<p class="cartao-pedido-grande">Seu pedido é grande, pode levar um pouco mais de tempo.</p>'
              : ''}
            ${pedido.mensagem ? `<p class="cartao-pedido-mensagem">Recado da cozinha: ${escapar(pedido.mensagem)}</p>` : ''}
            <p class="cartao-pedido-resumo">${escapar(resumo)} — <strong>${reais(pedido.total)}</strong></p>
          </div>
        </article>`;
    })
    .join('');
}

async function carregarPedidos() {
  const pedidos = await api(urlMesa('/pedidos'));

  estado.pedidos = new Map(pedidos.map((pedido) => [pedido.id, pedido]));
  renderizarPedidos();
}

// ---------- Chamar garçom ----------

function atualizarBotaoGarcom() {
  $('#texto-garcom').textContent = estado.chamadoAberto ? 'Garçom chamado' : 'Chamar garçom';
  $('#botao-garcom').classList.toggle('chamado-ativo', estado.chamadoAberto);
}

function configurarGarcom() {
  $('#botao-garcom').addEventListener('click', async () => {
    if (estado.chamadoAberto) {
      mostrarToast('O garçom já foi chamado. Aguarde um instante.');

      return;
    }

    try {
      await api(urlMesa('/chamados'), { method: 'POST' });
      estado.chamadoAberto = true;
      atualizarBotaoGarcom();
      mostrarToast('Garçom chamado!');
    } catch (erro) {
      mostrarToast(erro.message);
    }
  });
}

// ---------- Inicialização ----------

async function sincronizarMesa() {
  const mesa = await api(urlMesa());

  estado.chamadoAberto = mesa.chamadoAberto;
  atualizarBotaoGarcom();
  await carregarPedidos();
}

function aplicarCardapio(cardapio) {
  estado.cardapio = cardapio;
  estado.configuracoes = cardapio.configuracoes;
  estado.itensPorCodigo = new Map(cardapio.grupos.flatMap((grupo) => grupo.itens).map((item) => [item.codigo, item]));
  estado.adicionais = cardapio.grupos.find((grupo) => grupo.id === 'adicionais').itens;
}

/** A cozinha editou o cardápio: atualiza preços e pratos sem recarregar a página. */
async function atualizarCardapio() {
  aplicarCardapio(await api('/api/cardapio'));

  // Tira do carrinho o que deixou de existir (ex.: prato removido) e de adicionais removidos.
  estado.carrinho = estado.carrinho
    .filter((linha) => estado.itensPorCodigo.has(linha.codigo))
    .map((linha) => ({
      ...linha,
      adicionais: linha.adicionais.filter((codigo) => estado.itensPorCodigo.has(codigo)),
    }));
  salvarCarrinho();
  renderizarCardapio();
  atualizarBarra();
}

async function iniciar() {
  lerMesaDaUrl();
  aplicarCardapio(await api('/api/cardapio'));
  renderizarCardapio();
  configurarNavegacaoGrupos();
  configurarCliqueNoCardapio();

  if (estado.mesa === null) {
    $('#aviso-sem-mesa').classList.remove('oculto');

    return;
  }

  try {
    await sincronizarMesa();
  } catch (erro) {
    $('#erro-mesa').textContent = erro.message;
    $('#erro-mesa').classList.remove('oculto');
    estado.mesa = null;
    renderizarCardapio();

    return;
  }

  $('#numero-mesa').textContent = estado.mesa;
  $('#selo-mesa').classList.remove('oculto');
  $('#barra-acoes').classList.remove('oculto');
  document.title = `Mesa ${estado.mesa} — Pastel do Pimenta`;

  carregarCarrinho();
  atualizarBarra();
  configurarDialogoItem();
  configurarCarrinho();
  configurarGarcom();

  ouvirEventos(
    `/api/eventos/mesa/${estado.mesa}?t=${encodeURIComponent(estado.token)}`,
    {
      pedido: receberPedido,
      cardapio: () => atualizarCardapio().catch(() => {}),
      chamado: (chamado) => {
        estado.chamadoAberto = chamado.status === 'aberto';
        atualizarBotaoGarcom();

        if (chamado.status === 'atendido') {
          mostrarToast('O garçom recebeu seu chamado.');
        }
      },
      configuracoes: (configuracoes) => {
        estado.configuracoes = configuracoes;
        renderizarPedidos();
      },
    },
    { aoConectar: () => sincronizarMesa().catch(() => {}) },
  );

  // Atualiza a contagem regressiva e as cores a cada 15 segundos.
  setInterval(renderizarPedidos, 15000);
}

iniciar().catch(() => {
  $('#cardapio').innerHTML = '<p class="aviso aviso-erro">Não foi possível carregar o cardápio. Verifique o Wi-Fi.</p>';
});
