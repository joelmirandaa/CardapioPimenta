/* Utilitários compartilhados pelas três telas. */

const formatadorReais = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

/** Converte centavos em texto: 1600 vira "R$ 16,00". */
export function reais(centavos) {
  return formatadorReais.format(centavos / 100);
}

/** Escapa texto antes de inserir em HTML. */
export function escapar(texto) {
  return String(texto ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

/** fetch com JSON e mensagem de erro amigável vinda do servidor. */
export async function api(caminho, opcoes = {}) {
  const resposta = await fetch(caminho, {
    method: opcoes.method ?? 'GET',
    headers: opcoes.corpo === undefined ? {} : { 'Content-Type': 'application/json' },
    body: opcoes.corpo === undefined ? undefined : JSON.stringify(opcoes.corpo),
    credentials: 'same-origin',
  });

  const dados = await resposta.json().catch(() => ({}));

  if (!resposta.ok) {
    const erro = new Error(dados.mensagem ?? 'Não foi possível completar a ação.');

    erro.status = resposta.status;
    throw erro;
  }

  return dados;
}

/**
 * Conecta ao canal de eventos (SSE). O navegador reconecta sozinho; a cada (re)conexão chama aoConectar
 * para recarregar o estado e não perder nada que aconteceu enquanto estava desconectado.
 */
export function ouvirEventos(url, manipuladores, { aoConectar, aoMudarConexao } = {}) {
  const fonte = new EventSource(url);

  fonte.addEventListener('open', () => {
    aoMudarConexao?.(true);
    aoConectar?.();
  });

  fonte.addEventListener('error', () => aoMudarConexao?.(false));

  for (const [evento, manipulador] of Object.entries(manipuladores)) {
    fonte.addEventListener(evento, (mensagem) => manipulador(JSON.parse(mensagem.data)));
  }

  return fonte;
}

/**
 * Enquadra a foto da loja (capa ou perfil) dentro da moldura: ponto de foco em % e zoom (RF-025).
 * A moldura precisa de overflow: hidden e a imagem de object-fit: cover.
 */
export function aplicarAjusteFoto(imagem, ajuste = { x: 50, y: 50, zoom: 1 }) {
  const posicao = `${ajuste.x}% ${ajuste.y}%`;

  imagem.style.objectPosition = posicao;
  imagem.style.transformOrigin = posicao;
  imagem.style.transform = ajuste.zoom > 1 ? `scale(${ajuste.zoom})` : '';
}

export function mostrarToast(texto, duracaoMs = 3200) {
  const toast = document.createElement('div');

  toast.className = 'toast';
  toast.setAttribute('role', 'status');
  toast.textContent = texto;
  document.body.append(toast);
  setTimeout(() => toast.remove(), duracaoMs);
}

export function minutosDesde(dataIso, agora = Date.now()) {
  return Math.max(0, Math.floor((agora - Date.parse(dataIso)) / 60000));
}

export function horaCurta(dataIso) {
  return new Date(dataIso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

/**
 * Situação do tempo de espera (RN-007):
 * verde = dentro do prazo; amarelo = atrasado até a tolerância; vermelho = atrasado além da tolerância.
 */
export function situacaoTempo(pedido, toleranciaMin, agora = Date.now()) {
  if (pedido.status === 'pronto') {
    return { cor: 'pronto', texto: 'Pronto!', detalhe: 'Seu pedido está pronto.' };
  }

  if (pedido.status === 'indo_para_mesa') {
    return { cor: 'pronto', texto: 'A caminho', detalhe: 'Seu pedido está indo para a mesa.' };
  }

  if (pedido.status === 'entregue') {
    return { cor: 'verde', texto: 'Entregue', detalhe: 'Bom apetite!' };
  }

  if (pedido.status === 'cancelado') {
    return { cor: 'neutro', texto: 'Cancelado', detalhe: 'Fale com o garçom se tiver dúvidas.' };
  }

  if (!pedido.prazoEm) {
    return { cor: 'neutro', texto: 'Aguarde', detalhe: 'A cozinha está confirmando o tempo de preparo.' };
  }

  const restanteMin = Math.ceil((Date.parse(pedido.prazoEm) - agora) / 60000);

  if (restanteMin > 0) {
    return {
      cor: 'verde',
      texto: `${restanteMin} min`,
      detalhe: `Seu pedido sai em cerca de ${restanteMin} ${restanteMin === 1 ? 'minuto' : 'minutos'}.`,
    };
  }

  const atrasoMin = -restanteMin;

  if (atrasoMin <= toleranciaMin) {
    return {
      cor: 'amarelo',
      texto: atrasoMin === 0 ? 'Saindo' : `+${atrasoMin} min`,
      detalhe: 'Só mais um pouquinho: estamos finalizando seu pedido.',
    };
  }

  return {
    cor: 'vermelho',
    texto: `+${atrasoMin} min`,
    detalhe: 'Seu pedido atrasou. Pedimos desculpas, já estamos priorizando!',
  };
}
