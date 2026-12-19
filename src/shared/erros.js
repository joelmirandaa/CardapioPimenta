'use strict';

/** Erro de negócio ou de entrada: vira resposta HTTP com mensagem amigável, sem detalhes internos. */
class ErroApp extends Error {
  constructor(status, codigo, mensagem) {
    super(mensagem);
    this.status = status;
    this.codigo = codigo;
  }
}

const erros = {
  entradaInvalida: (mensagem) => new ErroApp(400, 'ENTRADA_INVALIDA', mensagem),
  naoAutenticado: () => new ErroApp(401, 'NAO_AUTENTICADO', 'Faça login para continuar.'),
  semPermissao: () => new ErroApp(403, 'SEM_PERMISSAO', 'Acesso não permitido.'),
  naoEncontrado: (mensagem = 'Recurso não encontrado.') => new ErroApp(404, 'NAO_ENCONTRADO', mensagem),
  conflito: (mensagem) => new ErroApp(409, 'CONFLITO', mensagem),
  muitasTentativas: (mensagem) => new ErroApp(429, 'MUITAS_TENTATIVAS', mensagem),
};

module.exports = { ErroApp, erros };
