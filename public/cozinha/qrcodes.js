import { api, escapar } from '/js/comum.js';

const CHAVE_WIFI = 'pimenta-wifi-placa';
const mesas = await api('/api/cozinha/mesas');

function lerWifi() {
  try {
    return JSON.parse(localStorage.getItem(CHAVE_WIFI)) ?? { nome: '', senha: '' };
  } catch {
    return { nome: '', senha: '' };
  }
}

/** Valor preenchido, ou uma linha em branco para escrever à mão depois de impresso. */
function campo(valor) {
  return valor ? `<strong>${escapar(valor)}</strong>` : '<span class="linha-em-branco"></span>';
}

function renderizar() {
  const wifi = lerWifi();

  document.querySelector('#folhas').innerHTML = mesas
    .map(
      (mesa) => `
        <section class="placa">
          <img class="placa-logo" src="/assets/logo-256.webp" alt="" width="90" height="90">
          <p class="placa-mesa">Mesa <strong>${mesa.numero}</strong></p>
          <img class="placa-qr" src="/api/cozinha/mesas/${mesa.numero}/qrcode.svg" alt="QR Code da mesa ${mesa.numero}"
            width="220" height="220">
          <p class="placa-texto">Escaneie o QR Code e tenha mais agilidade no atendimento</p>
          <p class="placa-subtexto">Faça seu pedido por aqui</p>
          <div class="placa-wifi">
            <p>Conecte-se ao Wi-Fi para fazer o pedido</p>
            <p>Rede: ${campo(wifi.nome)}</p>
            <p>Senha: ${campo(wifi.senha)}</p>
          </div>
        </section>`,
    )
    .join('');
}

const wifi = lerWifi();

document.querySelector('#wifi-nome').value = wifi.nome;
document.querySelector('#wifi-senha').value = wifi.senha;

document.querySelector('#form-wifi').addEventListener('input', () => {
  localStorage.setItem(
    CHAVE_WIFI,
    JSON.stringify({
      nome: document.querySelector('#wifi-nome').value.trim(),
      senha: document.querySelector('#wifi-senha').value.trim(),
    }),
  );
  renderizar();
});

document.querySelector('#botao-imprimir').addEventListener('click', () => window.print());

renderizar();
