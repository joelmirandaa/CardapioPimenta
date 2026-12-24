import { api, escapar, minutosDesde, ouvirEventos } from '/js/comum.js';
import { abrirDialogo, configurarBotaoVoltar, veioDaCozinha } from '/js/navegacao.js';
import { configurarBotaoSom, tocar } from '/js/som.js';

const SECOES_COZINHA = ['pedidos', 'mesas', 'cardapio', 'configuracoes'];
const STATUS_PRONTOS = ['pronto', 'indo_para_mesa'];
const STATUS_INICIADOS = ['em_espera', 'em_preparo'];

/** Pedidos que ficaram prontos com até este intervalo do mais recente aparecem juntos em destaque. */
const JANELA_SIMULTANEOS_MS = 15000;
const MAXIMO_ANTERIORES = 3;

/** Cor da mesa no rodapé: verde livre, vermelha ocupada (RF-023). */
const CORES_MESA = {
  livre: { classe: 'livre', texto: 'Livre' },
  ocupada: { classe: 'ocupada', texto: 'Ocupada' },
};

const estado = {
  pedidos: new Map(),
  chamados: new Map(),
  mesas: new Map(),
  mesaAberta: null,
};

const $ = (seletor) => document.querySelector(seletor);
const dialogoMesa = $('#dialogo-mesa');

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

// ---------- Mesas (rodapé) ----------

function corDaMesa(mesa) {
  return mesa.situacao === 'livre' ? CORES_MESA.livre : CORES_MESA.ocupada;
}

function chamadoDaMesa(numero) {
  return [...estado.chamados.values()].find((chamado) => chamado.mesa === numero && chamado.status === 'aberto');
}

function renderizarMesas() {
  const mesas = [...estado.mesas.values()].sort((a, b) => a.numero - b.numero);
  const contagem = { livre: 0, ocupada: 0 };

  $('#mesas').innerHTML = mesas.length
    ? mesas
      .map((mesa) => {
        const cor = corDaMesa(mesa);
        const chamou = Boolean(chamadoDaMesa(mesa.numero));

        contagem[cor.classe] += 1;

        return `
          <button class="mesa ${cor.classe}${chamou ? ' chamando' : ''}" type="button" data-mesa="${mesa.numero}"
            aria-label="Mesa ${mesa.numero}: ${cor.texto}${chamou ? ', chamou o garçom' : ''}">
            <span class="mesa-numero">${mesa.numero}</span>
            <span class="mesa-situacao">${chamou ? 'Chamou' : cor.texto}</span>
          </button>`;
      })
      .join('')
    : '<p class="painel-vazio">Nenhuma mesa cadastrada.</p>';

  $('#qtd-livre').textContent = contagem.livre;
  $('#qtd-ocupada').textContent = contagem.ocupada;
}

function renderizarDialogoMesa() {
  const mesa = estado.mesas.get(estado.mesaAberta);

  if (!mesa) {
    dialogoMesa.close();

    return;
  }

  const cor = corDaMesa(mesa);
  const chamado = chamadoDaMesa(mesa.numero);
  const livre = mesa.situacao === 'livre';

  $('#dialogo-titulo').textContent = `Mesa ${mesa.numero}`;
  $('#dialogo-situacao').className = `dialogo-situacao ${cor.classe}`;
  $('#dialogo-situacao').textContent = livre
    ? 'Livre'
    : `Ocupada${mesa.desde ? ` há ${minutosDesde(mesa.desde)} min` : ''}`;
  $('#dialogo-chamado').hidden = !chamado;

  if (chamado) {
    $('#dialogo-chamado-texto').textContent = `Chamou o garçom há ${minutosDesde(chamado.criadoEm)} min`;
  }

  dialogoMesa.querySelector('[data-acao="livre"]').setAttribute('aria-pressed', String(livre));
  dialogoMesa.querySelector('[data-acao="ocupada"]').setAttribute('aria-pressed', String(!livre));
}

function abrirMesa(numero) {
  estado.mesaAberta = numero;
  $('#dialogo-erro').textContent = '';
  renderizarDialogoMesa();
  abrirDialogo(dialogoMesa);
}

async function executarAcaoMesa(acao) {
  const numero = estado.mesaAberta;

  $('#dialogo-erro').textContent = '';

  try {
    if (acao === 'atendido') {
      const chamado = chamadoDaMesa(numero);

      if (chamado) {
        receberChamado(await api(`/api/chamados/${chamado.id}/atender`, { method: 'PATCH' }));
      }

      return;
    }

    receberMesa(await api(`/api/painel/mesas/${numero}`, { method: 'PATCH', corpo: { situacao: acao } }));
  } catch (erro) {
    $('#dialogo-erro').textContent = erro.message;
  }
}

function receberMesa(mesa) {
  estado.mesas.set(mesa.numero, mesa);
  renderizar();
}

function renderizar() {
  renderizarProntos();
  renderizarAvisos();
  renderizarMesas();

  if (dialogoMesa.open) {
    renderizarDialogoMesa();
  }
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
    estado.mesas = new Map(dados.mesas.map((mesa) => [mesa.numero, mesa]));
    renderizar();
  } catch (erro) {
    if (erro.status === 401 || erro.status === 403) {
      location.replace('/login?destino=/painel');
    }
  }
}

function atualizarRelogio() {
  $('#relogio').textContent = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

function iniciar() {
  // Na TV o painel é aberto direto e não tem para onde voltar: o botão só aparece para quem veio da cozinha.
  // O link da cozinha traz a seção de onde a pessoa saiu (?voltar=configuracoes), que vale mesmo em outra aba.
  const secao = new URLSearchParams(location.search).get('voltar');
  const secaoValida = SECOES_COZINHA.includes(secao) ? secao : null;

  if (secaoValida || veioDaCozinha()) {
    const destino = secaoValida && secaoValida !== 'pedidos' ? `/cozinha#${secaoValida}` : '/cozinha';

    $('#botao-voltar').classList.remove('oculto');
    // Veio da cozinha nesta mesma aba: volta no histórico (o voltar do navegador fica igual). Em outra aba, abre a seção.
    configurarBotaoVoltar($('#botao-voltar'), destino, () => veioDaCozinha() && history.length > 1);
  }

  $('#lista-avisos').addEventListener('click', async (evento) => {
    const id = evento.target.closest('[data-chamado]')?.dataset.chamado;

    if (id) {
      receberChamado(await api(`/api/chamados/${id}/atender`, { method: 'PATCH' }));
    }
  });

  $('#mesas').addEventListener('click', (evento) => {
    const botao = evento.target.closest('[data-mesa]');

    if (botao) {
      abrirMesa(Number(botao.dataset.mesa));
    }
  });

  dialogoMesa.addEventListener('click', (evento) => {
    const acao = evento.target.closest('[data-acao]')?.dataset.acao;

    if (acao) {
      executarAcaoMesa(acao);
    } else if (evento.target === dialogoMesa) {
      // Toque fora da caixa fecha.
      dialogoMesa.close();
    }
  });

  // O evento close chega depois: se outra mesa já foi aberta nesse meio-tempo, não pode apagar a escolha dela.
  dialogoMesa.addEventListener('close', () => {
    if (!dialogoMesa.open) {
      estado.mesaAberta = null;
    }
  });

  configurarBotaoSom($('#botao-som'));

  $('#botao-tela-cheia').addEventListener('click', () => {
    if (document.fullscreenElement) {
      document.exitFullscreen();
    } else {
      document.documentElement.requestFullscreen?.();
    }
  });

  // Também cobre sair da tela cheia pelo Esc.
  document.addEventListener('fullscreenchange', () => {
    const cheia = document.fullscreenElement !== null;
    const rotulo = cheia ? 'Sair da tela cheia' : 'Tela cheia';

    $('#botao-tela-cheia').classList.toggle('ligado', cheia);
    $('#botao-tela-cheia').setAttribute('aria-label', rotulo);
    $('#botao-tela-cheia').title = rotulo;
  });

  ouvirEventos(
    '/api/eventos/painel',
    { pedido: receberPedido, chamado: receberChamado, mesa: receberMesa, mesas: sincronizar },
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
