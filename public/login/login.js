import { api } from '/js/comum.js';

const DESTINOS_PERMITIDOS = ['/cozinha', '/painel'];

const formulario = document.querySelector('#form-login');
const erro = document.querySelector('#erro-login');

/** Só redireciona para áreas internas conhecidas (evita redirecionamento aberto). */
function destino() {
  const pedido = new URLSearchParams(location.search).get('destino');

  return DESTINOS_PERMITIDOS.includes(pedido) ? pedido : '/cozinha';
}

formulario.addEventListener('submit', async (evento) => {
  evento.preventDefault();
  erro.textContent = '';

  const botao = formulario.querySelector('button');

  botao.disabled = true;

  try {
    await api('/api/sessao', {
      method: 'POST',
      corpo: { senha: document.querySelector('#senha').value },
    });

    // replace: a tela de senha não fica no histórico, então voltar nunca cai nela.
    location.replace(destino());
  } catch (falha) {
    erro.textContent = falha.message;
    botao.disabled = false;
  }
});
