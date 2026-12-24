import { api, escapar } from '/js/comum.js';
import { configurarBotaoVoltar } from '/js/navegacao.js';

// Antes de carregar os dados: o botão funciona mesmo se o servidor não responder.
configurarBotaoVoltar(document.querySelector('#botao-voltar'), '/cozinha#mesas');

const CHAVE_WIFI = 'pimenta-wifi-placa';
const mesas = await api('/api/cozinha/mesas');

/** Ícone de aproximação (NFC), desenhado em linha para imprimir nítido. */
const ICONE_NFC = `
  <svg class="placa-nfc-icone" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M8.5 7.5a6 6 0 0 1 0 9M12 5a9.5 9.5 0 0 1 0 14M15.5 2.5a13 13 0 0 1 0 19M5 10a2.5 2.5 0 0 1 0 4" />
  </svg>`;

let qrWifi = '';
let temporizador;

/** O Wi-Fi das placas fica no servidor: o mesmo em qualquer computador da cozinha. */
let wifiAtual = { nome: '', senha: '' };

function lerWifi() {
  return wifiAtual;
}

/** Versões antigas guardavam o Wi-Fi só neste navegador: aproveita se o servidor ainda não tiver. */
function wifiAntigoDoNavegador() {
  try {
    return JSON.parse(localStorage.getItem(CHAVE_WIFI)) ?? null;
  } catch {
    return null;
  }
}

async function carregarWifi() {
  const { perfil } = await api('/api/cozinha/configuracoes');
  const antigo = wifiAntigoDoNavegador();

  wifiAtual = perfil.wifiPlaca;

  if (!wifiAtual.nome && antigo?.nome) {
    wifiAtual = await api('/api/cozinha/wifi/placa', { method: 'PUT', corpo: antigo });
  }

  localStorage.removeItem(CHAVE_WIFI);
}

/** Valor preenchido, ou uma linha em branco para escrever à mão depois de impresso. */
function campo(valor) {
  return valor ? `<strong>${escapar(valor)}</strong>` : '<span class="linha-em-branco"></span>';
}

/** Gera o QR Code do Wi-Fi no servidor (um só, repetido em todas as placas). Sem nome da rede, não há QR. */
async function atualizarQrWifi() {
  const wifi = lerWifi();

  if (!wifi.nome) {
    qrWifi = '';
    return;
  }

  try {
    const { svg } = await api('/api/cozinha/wifi/qrcode', { method: 'POST', corpo: wifi });

    qrWifi = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  } catch {
    qrWifi = '';
  }
}

function renderizar() {
  const wifi = lerWifi();
  const imagemWifi = qrWifi
    ? `<img class="placa-wifi-qr" src="${qrWifi}" alt="QR Code do Wi-Fi" width="76" height="76">`
    : '';

  document.querySelector('#folhas').innerHTML = mesas
    .map(
      (mesa) => `
        <section class="placa">
          <img class="placa-logo" src="/assets/logo-256.webp" alt="" width="90" height="90">
          <p class="placa-mesa">Mesa <strong>${mesa.numero}</strong></p>
          <img class="placa-qr" src="/api/cozinha/mesas/${mesa.numero}/qrcode.svg" alt="QR Code da mesa ${mesa.numero}"
            width="160" height="160">
          <div class="placa-nfc" aria-hidden="true"></div>
          <p class="placa-nfc-texto">${ICONE_NFC} Aproxime o celular</p>
          <div class="placa-chamada">
            <p class="placa-texto">Escaneie o QR Code ou aproxime o celular e tenha mais agilidade no atendimento</p>
            <p class="placa-subtexto">Faça seu pedido por aqui</p>
          </div>
          <div class="placa-wifi${qrWifi ? '' : ' placa-wifi-sem-qr'}">
            <p class="placa-wifi-titulo">Conecte-se ao Wi-Fi para fazer o pedido</p>
            ${imagemWifi}
            <div class="placa-wifi-dados">
              <p>Rede: ${campo(wifi.nome)}</p>
              <p>Senha: ${campo(wifi.senha)}</p>
            </div>
          </div>
        </section>`,
    )
    .join('');
}

await carregarWifi();

document.querySelector('#wifi-nome').value = wifiAtual.nome;
document.querySelector('#wifi-senha').value = wifiAtual.senha;

document.querySelector('#form-wifi').addEventListener('input', () => {
  wifiAtual = {
    nome: document.querySelector('#wifi-nome').value.trim(),
    senha: document.querySelector('#wifi-senha').value.trim(),
  };
  renderizar();

  // Espera parar de digitar antes de salvar e de pedir o QR Code novo.
  clearTimeout(temporizador);
  temporizador = setTimeout(async () => {
    await api('/api/cozinha/wifi/placa', { method: 'PUT', corpo: wifiAtual }).catch(() => {});
    await atualizarQrWifi();
    renderizar();
  }, 400);
});

document.querySelector('#botao-imprimir').addEventListener('click', () => window.print());

await atualizarQrWifi();
renderizar();
