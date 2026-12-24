/* Botão "voltar" do navegador e do celular: sempre leva à tela anterior (RF-026). */

/** Verdadeiro entre fechar um diálogo pela tela e o navegador concluir a volta no histórico. */
let descartandoEntrada = false;

function registrarDialogo(dialogo) {
  history.pushState({ ...history.state, dialogo: dialogo.id }, '');
}

function descartarEntrada() {
  descartandoEntrada = true;
  history.back();
}

const dialogosConfigurados = new WeakSet();

/** Abre o diálogo como uma "tela": voltar fecha o diálogo em vez de sair da página. */
export function abrirDialogo(dialogo) {
  if (!dialogosConfigurados.has(dialogo)) {
    dialogosConfigurados.add(dialogo);

    // Fechado pelos botões da tela: a entrada dele sai do histórico, para o próximo voltar não ser em vão.
    dialogo.addEventListener('close', () => {
      if (!dialogo.open && !descartandoEntrada && history.state?.dialogo === dialogo.id) {
        descartarEntrada();
      }
    });
  }

  dialogo.showModal();

  if (!descartandoEntrada && history.state?.dialogo !== dialogo.id) {
    registrarDialogo(dialogo);
  }
}

const CHAVE_COZINHA = 'pimenta-veio-da-cozinha';

/** Marca, só nesta aba do navegador, que a pessoa passou pela cozinha (ou saiu dela). */
export function marcarCozinha(dentro) {
  if (dentro) {
    sessionStorage.setItem(CHAVE_COZINHA, '1');
  } else {
    sessionStorage.removeItem(CHAVE_COZINHA);
  }
}

export function veioDaCozinha() {
  return sessionStorage.getItem(CHAVE_COZINHA) !== null;
}

/**
 * Botão "Voltar" da tela: volta no histórico quando dá (podeVoltar); senão, por exemplo aberta em outra aba ou
 * direto pelo endereço, vai para o destino informado.
 */
export function configurarBotaoVoltar(botao, destino, podeVoltar = () => history.length > 1) {
  botao.addEventListener('click', () => {
    if (podeVoltar()) {
      history.back();
    } else {
      location.replace(destino);
    }
  });
}

window.addEventListener('popstate', () => {
  const aberto = document.querySelector('dialog[open]');

  if (descartandoEntrada) {
    descartandoEntrada = false;

    // Outro diálogo foi aberto antes de a volta terminar: ele ganha a própria entrada.
    if (aberto) {
      registrarDialogo(aberto);
    }

    return;
  }

  const esperado = history.state?.dialogo;

  if (aberto && aberto.id !== esperado) {
    aberto.close();
  } else if (!aberto && esperado) {
    // "Avançar" para um diálogo já fechado: não há o que mostrar.
    descartarEntrada();
  }
});

// Depois de recarregar a página, o diálogo que estava aberto não existe mais.
if (history.state?.dialogo) {
  history.replaceState({ ...history.state, dialogo: undefined }, '');
}

// Página restaurada da memória ao voltar: recarrega para mostrar pedidos atuais e conferir a sessão.
window.addEventListener('pageshow', (evento) => {
  if (evento.persisted) {
    location.reload();
  }
});
