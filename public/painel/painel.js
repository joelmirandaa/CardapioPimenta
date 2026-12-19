import { api, escapar, minutosDesde, ouvirEventos } from '/js/comum.js';
import { ativarSom, somAtivo, tocar } from '/js/som.js';

const STATUS_PRONTOS = ['pronto', 'indo_para_mesa'];
const STATUS_INICIADOS = ['em_espera', 'em_preparo'];

/** Pedidos que ficaram prontos com até este intervalo do mais recente aparecem juntos em destaque. */
const JANELA_SIMULTANEOS_MS = 15000;
const MAXIMO_ANTERIORES = 3;

const estado = {
  pedidos: new Map(),
  chamados: new Map(),
};

const $ = (seletor) => document.querySelector(seletor);

function htmlPronto(pedido, classe) {
  return `
    <article class="pronto ${classe} ${pedido.status === 'indo_para_mesa' ? 'indo' : ''}">
      <span class="pronto-numero">Pedido ${pedido.numero}</span>
      <span class="pronto-mesa">Mesa ${pedido.mesa}</span>
      ${pedido.cliente ? `<span class="pronto-nome">${escapar(pedido.cliente)}</span>` : ''}
      <span class="pronto-status">${pedido.status === 'indo_para_mesa' ? 'Indo para a mesa' : 'Pronto'}</span>
    </article>`;
}

/**
 * Ordem de chegada: o último pedido pronto (e os que ficaram prontos junto com ele) fica no meio, piscando;
 * os anteriores descem, menores, no máximo 3.
 */
function renderizarProntos() {
  const prontos = [...estado.pedidos.values()]
    .filter((pedido) => STATUS_PRONTOS.includes(pedido.status))
    .sort((a, b) => Date.parse(b.prontoEm) - Date.parse(a.prontoEm));

  if (prontos.length === 0) {
    $('#prontos-agora').innerHTML = '<p class="painel-vazio">Nenhum pedido pronto no momento.</p>';
    $('#prontos-anteriores').innerHTML = '';

    return;
  }

  const maisRecente = Date.parse(prontos[0].prontoEm);
  const agora = prontos.filter((pedido) => maisRecente - Date.parse(pedido.prontoEm) <= JANELA_SIMULTANEOS_MS);
  const anteriores = prontos.slice(agora.length, agora.length + MAXIMO_ANTERIORES);

  // Mais antigo primeiro entre os simultâneos, respeitando a ordem de chegada.
  $('#prontos-agora').innerHTML = agora
    .toReversed()
    .map((pedido) => htmlPronto(pedido, 'destaque'))
    .join('');
  $('#prontos-agora').dataset.quantidade = String(Math.min(agora.length, 3));
  $('#prontos-anteriores').innerHTML = anteriores.map((pedido) => htmlPronto(pedido, 'anterior')).join('');
}

/**
 * Coluna Avisos. No topo, piscando, o que precisa de atenção: chamados de garçom (saem só com "Atendido")
 * e pedidos que acabaram de chegar. Quando a cozinha inicia o tempo, o pedido desce como "Iniciado" e
 * sai daqui quando fica pronto (vai para a coluna Prontos).
 */
function renderizarAvisos() {
  const porChegada = (a, b) => Date.parse(a.criadoEm) - Date.parse(b.criadoEm);
  const chamados = [...estado.chamados.values()].filter((chamado) => chamado.status === 'aberto');
  const pedidos = [...estado.pedidos.values()];
  const novos = pedidos.filter((pedido) => pedido.status === 'recebido');
  const iniciados = pedidos.filter((pedido) => STATUS_INICIADOS.includes(pedido.status)).sort(porChegada);

  const prioridade = [
    ...chamados.map((chamado) => ({ tipo: 'chamado', criadoEm: chamado.criadoEm, dados: chamado })),
    ...novos.map((pedido) => ({ tipo: 'pedido', criadoEm: pedido.criadoEm, dados: pedido })),
  ].sort(porChegada);

  const htmlPrioridade = prioridade.map(({ tipo, dados }) =>
    tipo === 'chamado'
      ? `
        <article class="aviso-painel chamado">
          <span class="aviso-texto">Mesa <strong>${dados.mesa}</strong> solicita garçom</span>
          <span class="aviso-tempo">Há ${minutosDesde(dados.criadoEm)} min</span>
          <button class="botao botao-pequeno" type="button" data-chamado="${dados.id}">Atendido</button>
        </article>`
      : `
        <article class="aviso-painel pedido-novo">
          <span class="aviso-texto">Mesa <strong>${dados.mesa}</strong> fez um pedido</span>
          <span class="aviso-tempo">Pedido ${dados.numero} · há ${minutosDesde(dados.criadoEm)} min</span>
        </article>`,
  );

  const htmlIniciados = iniciados.map(
    (pedido) => `
      <article class="aviso-painel iniciado">
        <span class="aviso-texto">Pedido ${pedido.numero} · Mesa ${pedido.mesa}</span>
        <span class="aviso-etiqueta">Iniciado</span>
      </article>`,
  );

  $('#lista-avisos').innerHTML = prioridade.length + iniciados.length
    ? `${htmlPrioridade.join('')}${htmlIniciados.join('')}`
    : '<p class="painel-vazio">Nenhum aviso.</p>';
}

function renderizar() {
  renderizarProntos();
  renderizarAvisos();
}

function receberPedido(pedido) {
  const anterior = estado.pedidos.get(pedido.id);

  estado.pedidos.set(pedido.id, pedido);

  if (pedido.status === 'pronto' && anterior?.status !== 'pronto') {
    tocar([988, 1319, 1568]);
  } else if (!anterior && pedido.status === 'recebido') {
    tocar([784, 988]);
  }

  renderizar();
}

function receberChamado(chamado) {
  const novo = !estado.chamados.has(chamado.id);

  estado.chamados.set(chamado.id, chamado);

  if (novo && chamado.status === 'aberto') {
    tocar([660, 660, 990]);
  }

  renderizar();
}

async function sincronizar() {
  try {
    const dados = await api('/api/painel');

    estado.pedidos = new Map(dados.pedidos.map((pedido) => [pedido.id, pedido]));
    estado.chamados = new Map(dados.chamados.map((chamado) => [chamado.id, chamado]));
    renderizar();
  } catch (erro) {
    if (erro.status === 401 || erro.status === 403) {
      location.href = '/login?destino=/painel';
    }
  }
}

function atualizarRelogio() {
  $('#relogio').textContent = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

function iniciar() {
  $('#lista-avisos').addEventListener('click', async (evento) => {
    const id = evento.target.closest('[data-chamado]')?.dataset.chamado;

    if (id) {
      receberChamado(await api(`/api/chamados/${id}/atender`, { method: 'PATCH' }));
    }
  });

  $('#botao-som').addEventListener('click', async () => {
    await ativarSom();
    tocar([880]);
    $('#botao-som').textContent = somAtivo() ? 'Som ativo' : 'Ativar som';
  });

  $('#botao-tela-cheia').addEventListener('click', () => {
    if (document.fullscreenElement) {
      document.exitFullscreen();
    } else {
      document.documentElement.requestFullscreen?.();
    }
  });

  ouvirEventos(
    '/api/eventos/painel',
    { pedido: receberPedido, chamado: receberChamado },
    {
      aoConectar: sincronizar,
      aoMudarConexao: (conectado) => $('#indicador-conexao').classList.toggle('conectado', conectado),
    },
  );

  atualizarRelogio();
  setInterval(atualizarRelogio, 10000);
  setInterval(renderizarAvisos, 30000);
}

iniciar();
