/* Alertas sonoros sem arquivos de áudio (Web Audio). O navegador só libera som após um clique do usuário. */

let contexto = null;

export function somAtivo() {
  return contexto !== null && contexto.state === 'running';
}

export async function ativarSom() {
  contexto ??= new AudioContext();
  await contexto.resume();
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
