import { api } from '/js/comum.js';

const DESTINOS_PERMITIDOS = ['/cozinha', '/painel', '/atendimento'];

/** Telas que o papel "painel" também abre (a cozinha abre todas). */
const DESTINOS_DO_PAINEL = ['/painel', '/atendimento'];

const formulario = document.querySelector('#form-login');
const erro = document.querySelector('#erro-login');

/** Só redireciona para áreas internas conhecidas (evita redirecionamento aberto). */
function destinoPara(papel) {
  const pedido = new URLSearchParams(location.search).get('destino');

  if (DESTINOS_PERMITIDOS.includes(pedido) && (papel === 'cozinha' || DESTINOS_DO_PAINEL.includes(pedido))) {
    return pedido;
  }

  return papel === 'cozinha' ? '/cozinha' : '/painel';
}

formulario.addEventListener('submit', async (evento) => {
  evento.preventDefault();
  erro.textContent = '';

  const botao = formulario.querySelector('button');

  botao.disabled = true;

  try {
    const { papel } = await api('/api/sessao', {
      method: 'POST',
      corpo: { senha: document.querySelector('#senha').value },
    });

    location.href = destinoPara(papel);
  } catch (falha) {
    erro.textContent = falha.message;
    botao.disabled = false;
  }
});
