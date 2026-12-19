/*
 * Modo escuro/claro. Carregado no <head> (sem defer) para aplicar o tema antes de pintar a página.
 * Qualquer botão com [data-alternar-tema] troca o tema; a escolha fica salva no aparelho.
 */
(function () {
  const CHAVE = 'pimenta-tema';
  const raiz = document.documentElement;

  function aplicar(tema) {
    if (tema === 'claro') {
      raiz.setAttribute('data-tema', 'claro');
    } else {
      raiz.removeAttribute('data-tema');
    }

    document.querySelectorAll('[data-alternar-tema]').forEach(function (botao) {
      botao.textContent = tema === 'claro' ? 'Modo escuro' : 'Modo claro';
      botao.setAttribute('aria-pressed', String(tema === 'claro'));
    });
  }

  let salvo = 'escuro';

  try {
    salvo = localStorage.getItem(CHAVE) || 'escuro';
  } catch {
    salvo = 'escuro';
  }

  aplicar(salvo);

  document.addEventListener('DOMContentLoaded', function () {
    aplicar(salvo);
  });

  document.addEventListener('click', function (evento) {
    if (!evento.target.closest('[data-alternar-tema]')) {
      return;
    }

    salvo = salvo === 'claro' ? 'escuro' : 'claro';

    try {
      localStorage.setItem(CHAVE, salvo);
    } catch {
      // Sem localStorage o tema vale só nesta visita.
    }

    aplicar(salvo);
  });
})();
