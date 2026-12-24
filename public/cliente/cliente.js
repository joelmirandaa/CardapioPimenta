import { api, escapar, mostrarToast, ouvirEventos, reais, situacaoTempo } from '/js/comum.js';
import { abrirDialogo } from '/js/navegacao.js';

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

function descricaoItem(item) {
  if (item.ingredientes.length > 0) {
    const lista = item.ingredientes.join(', ');

    return lista.charAt(0).toUpperCase() + lista.slice(1);
  }

  return item.descricao;
}

/** Card do produto (RF-025): foto, nome, descrição, tamanho e valor. Sem foto, mostra a logo de fundo. */
function htmlItem(item, grupo, podePedir) {
  const foto = item.imagem
    ? `<img src="${escapar(item.imagem)}" alt="" loading="lazy" width="240" height="180">`
    : '<img class="produto-sem-foto" src="/assets/logo-256.webp" alt="" loading="lazy" width="96" height="96">';
  const descricao = descricaoItem(item);

  return `
    <li>
      <button class="produto ${grupo.id === 'especiais' ? 'produto-especial' : ''}" type="button"
        data-codigo="${item.codigo}" ${podePedir ? '' : 'aria-disabled="true"'}>
        <span class="produto-foto">
          ${foto}
          <span class="produto-codigo">Nº ${item.codigo}</span>
        </span>
        <span class="produto-corpo">
          <span class="produto-nome">${escapar(item.nome)}</span>
          ${descricao ? `<span class="produto-descricao">${escapar(descricao)}</span>` : ''}
          ${item.tamanho ? `<span class="produto-tamanho">${escapar(item.tamanho)}</span>` : ''}
          <span class="produto-linha">
            <strong class="produto-preco">${reais(item.preco)}</strong>
            ${podePedir ? '<span class="produto-mais" aria-hidden="true">+</span>' : ''}
          </span>
        </span>
      </button>
    </li>`;
}

// ---------- Busca ----------

/** Minúsculas e sem acento: "camarão" encontra "Camarao" e vice-versa. */
function normalizar(texto) {
  return String(texto).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

/** Procura em todo o cardápio (menos adicionais): nome, ingredientes, descrição, número e categoria. */
function buscarItens(termo) {
  const palavras = normalizar(termo).split(/\s+/).filter(Boolean);

  return gruposVisiveis().flatMap((grupo) =>
    grupo.itens
      .filter((item) => {
        const texto = normalizar(`${item.codigo} ${item.nome} ${descricaoItem(item)} ${grupo.nome}`);

        return palavras.every((palavra) => texto.includes(palavra));
      })
      .map((item) => ({ item, grupo })),
  );
}

function renderizarBusca() {
  const termo = $('#busca').value.trim();
  const buscando = termo !== '';
  const resultados = $('#resultados-busca');

  if (!resultados) {
    return;
  }

  resultados.classList.toggle('oculto', !buscando);
  document.querySelectorAll('#cardapio [data-grupo]').forEach((secao) => {
    secao.classList.toggle('oculto', buscando || Number(secao.dataset.grupo) !== estado.grupoAtual);
  });
  document.querySelectorAll('#lista-categorias [data-indice-grupo]').forEach((chip) => {
    const ativo = !buscando && Number(chip.dataset.indiceGrupo) === estado.grupoAtual;

    chip.classList.toggle('ativa', ativo);
    chip.setAttribute('aria-current', ativo ? 'true' : 'false');
  });

  if (!buscando) {
    return;
  }

  const encontrados = buscarItens(termo);
  const podePedir = estado.mesa !== null;

  resultados.innerHTML = `
    <h2 class="grupo-titulo">Resultados <span class="etiqueta">${encontrados.length}</span></h2>
    ${encontrados.length
      ? `<ul class="itens">${encontrados.map(({ item, grupo }) => htmlItem(item, grupo, podePedir)).join('')}</ul>`
      : `<p class="grupo-nota">Nada encontrado para "${escapar(termo)}".</p>`}`;
}

function configurarBusca() {
  $('#busca').addEventListener('input', renderizarBusca);

  // Enter fecha o teclado do celular para mostrar os resultados.
  $('#busca').addEventListener('keydown', (evento) => {
    if (evento.key === 'Enter') {
      $('#busca').blur();
    }
  });
}

// ---------- Cabeçalho: contato, WhatsApp, Instagram e avaliação (RF-025) ----------

/** Só dígitos com DDI: números de 10 ou 11 dígitos são do Brasil (55). Mesmo critério do vCard no servidor. */
function telefoneWhatsapp(telefone) {
  const digitos = telefone.replace(/\D/g, '');

  return digitos.length === 10 || digitos.length === 11 ? `55${digitos}` : digitos;
}

/**
 * "Salvar contato". No iPhone o .vcf abre direto a tela "Novo contato" com nome e número. No Android o navegador só
 * baixaria o arquivo (e nenhum site consegue abrir a tela de criar contato lá): o botão abre o discador com o número,
 * de onde a pessoa toca em "Criar contato".
 */
function linkSalvarContato(telefone) {
  return /Android/i.test(navigator.userAgent) ? `tel:+${telefoneWhatsapp(telefone)}` : '/api/contato.vcf';
}

function renderizarPerfil(perfil) {
  if (!perfil) {
    return;
  }

  $('#perfil-foto').src = perfil.foto ?? '/assets/logo-256.webp';
  $('#capa').classList.toggle('oculto', !perfil.capa);

  if (perfil.capa) {
    $('#capa').src = perfil.capa;
  } else {
    $('#capa').removeAttribute('src');
  }

  $('#perfil-contato').classList.toggle('oculto', !perfil.telefone);
  $('#perfil-telefone').textContent = perfil.telefone;
  $('#botao-contato').href = perfil.telefone ? linkSalvarContato(perfil.telefone) : '/api/contato.vcf';
  $('#botao-whatsapp').href = perfil.telefone ? `https://wa.me/${telefoneWhatsapp(perfil.telefone)}` : '#';

  mostrarLink($('#card-instagram'), perfil.linkInstagram);
  mostrarLink($('#card-avaliacao'), perfil.linkAvaliacao);
}

/** Card de link: só aparece com o endereço configurado. */
function mostrarLink(card, url) {
  card.classList.toggle('oculto', !url);

  if (url) {
    card.href = url;
  } else {
    card.removeAttribute('href');
  }
}

/** Sucos e Outras bebidas vêm primeiro nos filtros; o resto segue a ordem do cardápio (Queijo, Carne moída...). */
const GRUPOS_PRIMEIRO = ['sucos', 'outras-bebidas'];

/** Ao abrir, o cardápio mostra os pastéis de queijo, mesmo com as bebidas antes nos filtros. */
const GRUPO_INICIAL = 'queijo';

/** Grupos exibidos como páginas: um por vez, trocando pelos filtros, pelos botões ou arrastando para o lado. */
function gruposVisiveis() {
  // Categoria nova ainda sem pratos não aparece para o cliente.
  const grupos = estado.cardapio.grupos.filter((grupo) => grupo.id !== 'adicionais' && grupo.itens.length > 0);

  return [
    ...GRUPOS_PRIMEIRO.map((id) => grupos.find((grupo) => grupo.id === id)).filter(Boolean),
    ...grupos.filter((grupo) => !GRUPOS_PRIMEIRO.includes(grupo.id)),
  ];
}

/** Categoria da entrada atual do histórico; ao abrir o cardápio, a inicial. */
function indiceDoHistorico() {
  const id = history.state?.grupo ?? GRUPO_INICIAL;

  return Math.max(0, gruposVisiveis().findIndex((grupo) => grupo.id === id));
}

/**
 * Setinhas animadas ao lado do título: mostram que dá para passar para o lado (arrastando ou tocando nelas).
 * Na última categoria apontam para trás.
 */
function htmlDicaDeslizar(grupos, indice) {
  const ultimo = indice === grupos.length - 1;
  const destino = ultimo ? indice - 1 : indice + 1;

  if (destino < 0) {
    return '';
  }

  return `
    <button class="dica-deslizar${ultimo ? ' dica-voltar' : ''}" type="button" data-indice-grupo="${destino}"
      aria-label="${ultimo ? 'Voltar para' : 'Passar para'} ${escapar(grupos[destino].nome)}">
      <span aria-hidden="true">›</span><span aria-hidden="true">›</span><span aria-hidden="true">›</span>
    </button>`;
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
          <div class="grupo-cabecalho">
            <h2 class="grupo-titulo" id="titulo-${grupo.id}">${escapar(grupo.nome)}</h2>
            ${htmlDicaDeslizar(grupos, indice)}
          </div>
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
    .join('') + '<section id="resultados-busca" class="grupo oculto" aria-live="polite"></section>';

  $('#cardapio').setAttribute('aria-busy', 'false');
  mostrarGrupo(estado.grupoAtual ?? indiceDoHistorico(), { rolar: false });
  renderizarBusca();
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

  const lista = $('#lista-categorias');

  lista.querySelectorAll('[data-indice-grupo]').forEach((chip) => {
    const ativo = Number(chip.dataset.indiceGrupo) === alvo;

    chip.classList.toggle('ativa', ativo);
    chip.setAttribute('aria-current', ativo ? 'true' : 'false');

    // Rola só a linha dos filtros (não a página) até o filtro escolhido ficar no meio.
    if (ativo) {
      lista.scrollTo({
        left: chip.offsetLeft - (lista.clientWidth - chip.offsetWidth) / 2,
        behavior: rolar ? 'smooth' : 'auto',
      });
    }
  });

  // Volta para o começo da categoria, logo abaixo da busca e dos filtros, que ficam presos no topo.
  if (rolar) {
    const topoCardapio = $('#cardapio').getBoundingClientRect().top + window.scrollY - $('.barra-filtros').offsetHeight;

    if (window.scrollY > topoCardapio) {
      window.scrollTo({ top: topoCardapio, behavior: 'smooth' });
    }
  }
}

function configurarNavegacaoGrupos() {
  // A categoria fica no histórico: voltar mostra a anterior.
  const irPara = (indice) => {
    const alvo = Math.min(gruposVisiveis().length - 1, Math.max(0, indice));
    const direcao = alvo - estado.grupoAtual;

    if (direcao !== 0) {
      history.pushState({ grupo: gruposVisiveis()[alvo].id }, '');
    }

    mostrarGrupo(alvo, { direcao });
  };

  window.addEventListener('popstate', () => {
    const alvo = indiceDoHistorico();

    // Fechar um diálogo também passa por aqui, sem mudar de categoria.
    if (alvo !== estado.grupoAtual) {
      $('#busca').value = '';
      mostrarGrupo(alvo, { direcao: alvo - estado.grupoAtual });
      renderizarBusca();
    }
  });

  // Escolher uma categoria sai da busca.
  document.addEventListener('click', (evento) => {
    const botao = evento.target.closest('[data-indice-grupo]');

    if (botao) {
      $('#busca').value = '';
      $('#resultados-busca')?.classList.add('oculto');
      irPara(Number(botao.dataset.indiceGrupo));
    }
  });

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

      if ($('#busca').value.trim() === '' && Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) {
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
  abrirDialogo($('#dialogo-item'));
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
    abrirDialogo($('#dialogo-carrinho'));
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

/** Enquanto a cozinha não confirma o tempo: ampulheta que vira, com a areia descendo. */
const ICONE_AMPULHETA = `
  <svg class="ampulheta" viewBox="0 0 24 24" aria-hidden="true">
    <path class="ampulheta-vidro" d="M6 3h12M6 21h12M7 3c0 5 5 6 5 9s-5 4-5 9M17 3c0 5-5 6-5 9s5 4 5 9"/>
    <path class="ampulheta-areia-cima" d="M9 7h6l-3 3.5z"/>
    <path class="ampulheta-areia-baixo" d="M8.5 19.5h7L12 16z"/>
  </svg>`;

function renderizarPedidos() {
  const pedidos = [...estado.pedidos.values()].sort((a, b) => Date.parse(b.criadoEm) - Date.parse(a.criadoEm));

  $('#meus-pedidos').classList.toggle('oculto', pedidos.length === 0);
  $('#lista-meus-pedidos').innerHTML = pedidos
    .map((pedido) => {
      const situacao = situacaoTempo(pedido, estado.configuracoes.toleranciaAtrasoMin);
      const nomeStatus = estado.cardapio.status[pedido.status];
      const resumo = pedido.itens.map((item) => `${item.quantidade}× ${item.nome}`).join(' · ');

      return `
        <article class="cartao-pedido ${situacao.aguardando ? 'tempo-aguardando' : `tempo-${situacao.cor}`}">
          <div class="cartao-pedido-tempo">
            ${situacao.aguardando
              ? `${ICONE_AMPULHETA}<span class="tempo-valor tempo-pequeno">${escapar(situacao.texto)}</span>`
              : `<span class="tempo-valor ${situacao.texto.length > 7 ? 'tempo-longo' : ''}">${escapar(situacao.texto)}</span>`}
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
  renderizarPerfil(cardapio.configuracoes.perfil);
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
  configurarBusca();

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
  document.title = `Mesa ${estado.mesa}`;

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
        renderizarPerfil(configuracoes.perfil);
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
