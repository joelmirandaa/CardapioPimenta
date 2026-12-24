/* Alertas sonoros sem arquivos de áudio (Web Audio). O navegador só libera som após um clique do usuário. */

let contexto = null;

function somAtivo() {
  return contexto !== null && contexto.state === 'running';
}

/** Botão de som (ícone): liga na primeira vez, depois alterna entre silenciar e ativar. */
export function configurarBotaoSom(botao) {
  const atualizar = () => {
    const rotulo = somAtivo() ? 'Silenciar som' : 'Ativar som';

    botao.classList.toggle('ligado', somAtivo());
    botao.setAttribute('aria-label', rotulo);
    botao.title = rotulo;
  };

  botao.addEventListener('click', async () => {
    if (somAtivo()) {
      await contexto.suspend();
    } else {
      if (!contexto) {
        contexto = new AudioContext();
        // O navegador também pode pausar o som sozinho: o ícone mostra sempre a situação real.
        contexto.addEventListener('statechange', atualizar);
      }

      await contexto.resume();
      tocar([880]);
    }

    atualizar();
  });
}

/** Toca uma sequência curta de bipes. */
export function tocar(frequencias = [880, 1175], duracao = 0.16) {
  if (!somAtivo()) {
    return;
  }

  frequencias.forEach((frequencia, indice) => {
    const inicio = contexto.currentTime + indice * (duracao + 0.06);
    const oscilador = contexto.createOscillator();
    const volume = contexto.createGain();

    oscilador.type = 'sine';
    oscilador.frequency.value = frequencia;
    volume.gain.setValueAtTime(0.0001, inicio);
    volume.gain.exponentialRampToValueAtTime(0.4, inicio + 0.02);
    volume.gain.exponentialRampToValueAtTime(0.0001, inicio + duracao);
    oscilador.connect(volume).connect(contexto.destination);
    oscilador.start(inicio);
    oscilador.stop(inicio + duracao + 0.02);
  });
}
