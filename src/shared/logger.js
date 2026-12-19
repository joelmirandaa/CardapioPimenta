'use strict';

const NIVEIS = { debug: 10, info: 20, warn: 30, error: 40 };

let nivelMinimo = NIVEIS.info;

function definirNivel(nome) {
  nivelMinimo = NIVEIS[nome] ?? NIVEIS.info;
}

/** Log estruturado em JSON, uma linha por evento. Nunca registre senha, token ou dado pessoal. */
function registrar(nivel, mensagem, dados = {}) {
  if (NIVEIS[nivel] < nivelMinimo) {
    return;
  }

  const linha = JSON.stringify({ em: new Date().toISOString(), nivel, mensagem, ...dados });

  if (nivel === 'error' || nivel === 'warn') {
    process.stderr.write(`${linha}\n`);
  } else {
    process.stdout.write(`${linha}\n`);
  }
}

const logger = {
  definirNivel,
  debug: (mensagem, dados) => registrar('debug', mensagem, dados),
  info: (mensagem, dados) => registrar('info', mensagem, dados),
  warn: (mensagem, dados) => registrar('warn', mensagem, dados),
  error: (mensagem, dados) => registrar('error', mensagem, dados),
};

module.exports = { logger };
