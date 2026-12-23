import { api, minutosDesde, ouvirEventos } from '/js/comum.js';
import { ativarSom, somAtivo, tocar } from '/js/som.js';

/** Cor da mesa: verde livre, vermelha ocupada (RF-023). */
const CORES = {
  livre: { classe: 'livre', texto: 'Livre' },
  ocupada: { classe: 'ocupada', texto: 'Ocupada' },
};

const estado = {
  mesas: new Map(),
  chamados: new Map(),
  mesaAberta: null,
};

const $ = (seletor) => document.querySelector(seletor);
const dialogo = $('#dialogo-mesa');

function corDa(mesa) {
  return mesa.situacao === 'livre' ? CORES.livre : CORES.ocupada;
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
        const cor = corDa(mesa);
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
    : '<p class="mesas-vazio">Nenhuma mesa cadastrada. Crie mesas na cozinha, em Mesas e QR Codes.</p>';

  $('#qtd-livre').textContent = contagem.livre;
  $('#qtd-ocupada').textContent = contagem.ocupada;
}

function renderizarDialogo() {
  const mesa = estado.mesas.get(estado.mesaAberta);

  if (!mesa) {
    dialogo.close();

    return;
  }

  const cor = corDa(mesa);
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

  // O botão da situação atual fica marcado.
  dialogo.querySelector('[data-acao="livre"]').setAttribute('aria-pressed', String(livre));
  dialogo.querySelector('[data-acao="ocupada"]').setAttribute('aria-pressed', String(!livre));
}

function renderizar() {
  renderizarMesas();

  if (dialogo.open) {
    renderizarDialogo();
  }
}

function receberMesa(mesa) {
  estado.mesas.set(mesa.numero, mesa);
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
    const dados = await api('/api/atendimento');

    estado.mesas = new Map(dados.mesas.map((mesa) => [mesa.numero, mesa]));
    estado.chamados = new Map(dados.chamados.map((chamado) => [chamado.id, chamado]));
    renderizar();
  } catch (erro) {
    if (erro.status === 401 || erro.status === 403) {
      location.href = '/login?destino=/atendimento';
    }
  }
}

function abrirMesa(numero) {
  estado.mesaAberta = numero;
  $('#dialogo-erro').textContent = '';
  renderizarDialogo();
  dialogo.showModal();
}

async function executarAcao(acao) {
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

    receberMesa(await api(`/api/atendimento/mesas/${numero}`, { method: 'PATCH', corpo: { situacao: acao } }));
  } catch (erro) {
    $('#dialogo-erro').textContent = erro.message;
  }
}

function iniciar() {
  $('#mesas').addEventListener('click', (evento) => {
    const botao = evento.target.closest('[data-mesa]');

    if (botao) {
      abrirMesa(Number(botao.dataset.mesa));
    }
  });

  dialogo.addEventListener('click', (evento) => {
    const acao = evento.target.closest('[data-acao]')?.dataset.acao;

    if (acao) {
      executarAcao(acao);
    } else if (evento.target === dialogo) {
      // Toque fora da caixa fecha.
      dialogo.close();
    }
  });

  // O evento close chega depois: se outra mesa já foi aberta nesse meio-tempo, não pode apagar a escolha dela.
  dialogo.addEventListener('close', () => {
    if (!dialogo.open) {
      estado.mesaAberta = null;
    }
  });

  $('#botao-som').addEventListener('click', async () => {
    await ativarSom();
    tocar([880]);
    $('#botao-som').textContent = somAtivo() ? 'Som ativo' : 'Ativar som';
  });

  ouvirEventos(
    '/api/eventos/atendimento',
    { mesa: receberMesa, chamado: receberChamado, mesas: sincronizar },
    {
      aoConectar: sincronizar,
      aoMudarConexao: (conectado) => $('#indicador-conexao').classList.toggle('conectado', conectado),
    },
  );

  // Atualiza os minutos mostrados na janela da mesa.
  setInterval(() => dialogo.open && renderizarDialogo(), 30000);
}

iniciar();
