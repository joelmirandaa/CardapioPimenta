/**
 * Janela de ajuste das fotos da loja (capa e perfil do cardápio, RF-025): a cozinha arrasta a foto para posicionar,
 * dá zoom (botões, roda do mouse ou dois dedos) e envia. O recorte é feito aqui, num canvas, no tamanho do topo do
 * cardápio; o servidor recebe a imagem já recortada e valida o formato como qualquer foto.
 */

import { abrirDialogo } from '/js/navegacao.js';

/** Tamanho da imagem enviada: proporção da capa (16:7) e do perfil (quadrado, que o cardápio mostra redondo). */
const SAIDAS = {
  capa: { largura: 1600, altura: 700, tipo: 'image/jpeg', qualidade: 0.88 },
  perfil: { largura: 640, altura: 640, tipo: 'image/png' },
};

const ZOOM_MAXIMO = 4;
const PASSO_ZOOM = 1.2;

const dialogo = document.querySelector('#dialogo-foto');
const moldura = document.querySelector('#editor-moldura');
const imagem = document.querySelector('#editor-imagem');

/**
 * Escala e deslocamento da foto dentro da moldura, em pixels da tela. O tamanho da moldura fica guardado porque,
 * depois que a janela fecha, ela some e mede zero (o recorte acontece depois de fechar).
 */
const estado = { escalaMinima: 1, escala: 1, x: 0, y: 0, largura: 1, altura: 1, terminar: null };

function medirMoldura() {
  const { width, height } = moldura.getBoundingClientRect();

  if (width > 0 && height > 0) {
    estado.largura = width;
    estado.altura = height;
  }

  return { width: estado.largura, height: estado.altura };
}
const dedos = new Map();
let gesto = null;

/** A foto sempre cobre a moldura inteira: sem zoom abaixo do mínimo e sem sobrar borda vazia. */
function limitar() {
  const { width, height } = medirMoldura();

  estado.escala = Math.min(estado.escalaMinima * ZOOM_MAXIMO, Math.max(estado.escalaMinima, estado.escala));
  estado.x = Math.min(0, Math.max(width - imagem.naturalWidth * estado.escala, estado.x));
  estado.y = Math.min(0, Math.max(height - imagem.naturalHeight * estado.escala, estado.y));
}

function desenhar() {
  limitar();
  imagem.style.transform = `translate(${estado.x}px, ${estado.y}px) scale(${estado.escala})`;
}

/** Zoom mantendo parado o ponto (px, py) da moldura: o centro, a posição do mouse ou o meio dos dois dedos. */
function zoomEm(novaEscala, px, py) {
  const fator = novaEscala / estado.escala;

  estado.x = px - (px - estado.x) * fator;
  estado.y = py - (py - estado.y) * fator;
  estado.escala = novaEscala;
  desenhar();
}

function zoomNoCentro(fator) {
  const { width, height } = medirMoldura();

  zoomEm(estado.escala * fator, width / 2, height / 2);
}

/** Foto inteira cobrindo a moldura, centralizada. */
function centralizar() {
  const { width, height } = medirMoldura();

  estado.escalaMinima = Math.max(width / imagem.naturalWidth, height / imagem.naturalHeight);
  estado.escala = estado.escalaMinima;
  estado.x = (width - imagem.naturalWidth * estado.escala) / 2;
  estado.y = (height - imagem.naturalHeight * estado.escala) / 2;
  desenhar();
}

function pontoNaMoldura(evento) {
  const caixa = moldura.getBoundingClientRect();

  return { x: evento.clientX - caixa.left, y: evento.clientY - caixa.top };
}

function iniciarGesto() {
  const pontos = [...dedos.values()];

  if (pontos.length === 1) {
    gesto = { tipo: 'mover', inicio: pontos[0], x: estado.x, y: estado.y };
  } else if (pontos.length === 2) {
    gesto = {
      tipo: 'pinca',
      distancia: Math.hypot(pontos[0].x - pontos[1].x, pontos[0].y - pontos[1].y),
      escala: estado.escala,
    };
  } else {
    gesto = null;
  }
}

moldura.addEventListener('pointerdown', (evento) => {
  moldura.setPointerCapture(evento.pointerId);
  dedos.set(evento.pointerId, pontoNaMoldura(evento));
  iniciarGesto();
});

moldura.addEventListener('pointermove', (evento) => {
  if (!dedos.has(evento.pointerId) || !gesto) {
    return;
  }

  dedos.set(evento.pointerId, pontoNaMoldura(evento));

  const pontos = [...dedos.values()];

  if (gesto.tipo === 'mover') {
    estado.x = gesto.x + pontos[0].x - gesto.inicio.x;
    estado.y = gesto.y + pontos[0].y - gesto.inicio.y;
    desenhar();
  } else if (gesto.tipo === 'pinca' && pontos.length === 2) {
    const distancia = Math.hypot(pontos[0].x - pontos[1].x, pontos[0].y - pontos[1].y);

    zoomEm(gesto.escala * (distancia / gesto.distancia), (pontos[0].x + pontos[1].x) / 2, (pontos[0].y + pontos[1].y) / 2);
  }
});

function soltarDedo(evento) {
  dedos.delete(evento.pointerId);
  iniciarGesto();
}

moldura.addEventListener('pointerup', soltarDedo);
moldura.addEventListener('pointercancel', soltarDedo);

moldura.addEventListener(
  'wheel',
  (evento) => {
    evento.preventDefault();

    const ponto = pontoNaMoldura(evento);

    zoomEm(estado.escala * (evento.deltaY < 0 ? 1.1 : 1 / 1.1), ponto.x, ponto.y);
  },
  { passive: false },
);

dialogo.addEventListener('click', (evento) => {
  const botao = evento.target.closest('[data-zoom]');

  if (!botao) {
    return;
  }

  const acao = botao.dataset.zoom;

  if (acao === 'centralizar') {
    centralizar();
  } else {
    zoomNoCentro(acao === 'mais' ? PASSO_ZOOM : 1 / PASSO_ZOOM);
  }
});

/** Recorta o que aparece na moldura, no tamanho final da foto. */
function recortar(formato) {
  const saida = SAIDAS[formato];
  const { largura: width, altura: height } = estado;
  const canvas = document.createElement('canvas');
  const contexto = canvas.getContext('2d');

  canvas.width = saida.largura;
  canvas.height = saida.altura;

  // JPEG não tem transparência: fundo branco no lugar de partes transparentes de um PNG.
  if (saida.tipo === 'image/jpeg') {
    contexto.fillStyle = '#ffffff';
    contexto.fillRect(0, 0, canvas.width, canvas.height);
  }

  contexto.imageSmoothingQuality = 'high';
  contexto.drawImage(
    imagem,
    -estado.x / estado.escala,
    -estado.y / estado.escala,
    width / estado.escala,
    height / estado.escala,
    0,
    0,
    canvas.width,
    canvas.height,
  );

  return new Promise((resolver, rejeitar) => {
    canvas.toBlob(
      (blob) => (blob ? resolver(blob) : rejeitar(new Error('Não foi possível preparar a foto.'))),
      saida.tipo,
      saida.qualidade,
    );
  });
}

dialogo.addEventListener('close', () => {
  dedos.clear();
  gesto = null;
  estado.terminar?.(dialogo.returnValue === 'enviar');
  estado.terminar = null;
});

/** Lê o arquivo escolhido como data: URL (a página só aceita imagens do próprio site ou data:). */
export function lerArquivo(arquivo) {
  return new Promise((resolver, rejeitar) => {
    const leitor = new FileReader();

    leitor.addEventListener('load', () => resolver(leitor.result));
    leitor.addEventListener('error', () => rejeitar(new Error('Não foi possível abrir a foto.')));
    leitor.readAsDataURL(arquivo);
  });
}

/**
 * Abre a janela com a foto e devolve a imagem recortada (Blob), ou null se a cozinha cancelar.
 * formato: "capa" ou "perfil".
 */
export async function editarFoto(url, formato) {
  // Outra foto já aberta (dois toques seguidos): a anterior conta como cancelada.
  if (dialogo.open) {
    dialogo.close('cancelar');
  }

  imagem.src = url;

  try {
    await imagem.decode();
  } catch {
    throw new Error('Esse arquivo não é uma foto válida. Envie JPG, PNG ou WEBP.');
  }

  moldura.className = `editor-moldura editor-${formato}`;
  imagem.style.width = `${imagem.naturalWidth}px`;
  imagem.style.height = `${imagem.naturalHeight}px`;
  dialogo.returnValue = '';
  abrirDialogo(dialogo);
  centralizar();

  const enviar = await new Promise((resolver) => {
    estado.terminar = resolver;
  });

  return enviar ? recortar(formato) : null;
}
