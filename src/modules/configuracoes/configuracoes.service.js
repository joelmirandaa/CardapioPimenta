'use strict';

const { erros } = require('../../shared/erros');

const REGRAS = {
  tempoPadraoMin: { minimo: 1, maximo: 180, rotulo: 'Tempo padrão' },
  toleranciaAtrasoMin: { minimo: 1, maximo: 120, rotulo: 'Tolerância de atraso' },
  limitePedidoGrande: { minimo: 2, maximo: 100, rotulo: 'Limite de pedido grande' },
};

/** Opções da comanda impressa (RF-024). Tudo desligado até a cozinha configurar. */
const COMANDA_PADRAO = {
  taxaServico: { ativa: false, percentual: 10 },
  taxaCartao: { ativa: false, percentual: 0 },
  descontoPix: { ativo: false, percentual: 0 },
  loja: { endereco: '', telefone: '', cnpj: '' },
  rodape: '',
};

const PERCENTUAL_MAXIMO = 50;

const TEXTOS_LOJA = {
  endereco: { maximo: 120, rotulo: 'Endereço' },
  telefone: { maximo: 30, rotulo: 'Telefone' },
  cnpj: { maximo: 20, rotulo: 'CNPJ' },
};

const RODAPE_MAXIMO = 200;

/** Cabeçalho do cardápio do cliente (RF-025): Wi-Fi e link de avaliação do Google. */
const PERFIL_PADRAO = {
  wifi: { nome: '', senha: '' },
  linkAvaliacao: '',
};

/** Limites do padrão Wi-Fi: nome da rede até 32 caracteres, senha WPA até 63. */
const LIMITES_PERFIL = {
  wifiNome: 32,
  wifiSenha: 63,
  linkAvaliacao: 300,
};

function perfilCompleto(gravado = {}) {
  return {
    wifi: { ...PERFIL_PADRAO.wifi, ...gravado.wifi },
    wifiPlaca: { ...PERFIL_PADRAO.wifi, ...gravado.wifiPlaca },
    linkAvaliacao: gravado.linkAvaliacao ?? PERFIL_PADRAO.linkAvaliacao,
  };
}

/** Nome e senha do Wi-Fi, cada um opcional; valida só o que veio. */
function validarWifi(entrada, atual) {
  if (typeof entrada !== 'object' || entrada === null) {
    throw erros.entradaInvalida('Dados do Wi-Fi inválidos.');
  }

  const wifi = { ...atual };

  if (entrada.nome !== undefined) {
    wifi.nome = validarTexto(entrada.nome, LIMITES_PERFIL.wifiNome, 'Nome da rede Wi-Fi');
  }

  if (entrada.senha !== undefined) {
    wifi.senha = validarTexto(entrada.senha, LIMITES_PERFIL.wifiSenha, 'Senha do Wi-Fi');
  }

  return wifi;
}

/** Link vazio apaga; senão precisa ser https (abre fora do cardápio, no Google). */
function validarLink(valor, rotulo) {
  const texto = validarTexto(valor, LIMITES_PERFIL.linkAvaliacao, rotulo);

  if (texto === '') {
    return '';
  }

  let url;

  try {
    url = new URL(texto);
  } catch {
    throw erros.entradaInvalida(`${rotulo} inválido. Cole o endereço completo, começando com https://`);
  }

  if (url.protocol !== 'https:') {
    throw erros.entradaInvalida(`${rotulo} deve começar com https://`);
  }

  return url.href;
}

/** Comanda gravada mesclada com o padrão: bancos antigos (sem "comanda") ou parciais continuam funcionando. */
function comandaCompleta(gravada = {}) {
  return {
    taxaServico: { ...COMANDA_PADRAO.taxaServico, ...gravada.taxaServico },
    taxaCartao: { ...COMANDA_PADRAO.taxaCartao, ...gravada.taxaCartao },
    descontoPix: { ...COMANDA_PADRAO.descontoPix, ...gravada.descontoPix },
    loja: { ...COMANDA_PADRAO.loja, ...gravada.loja },
    rodape: gravada.rodape ?? COMANDA_PADRAO.rodape,
  };
}

function validarPercentual(valor, rotulo) {
  const numero = Number(valor);

  // Até duas casas decimais (ex.: 2,49% de taxa da maquininha).
  if (!Number.isFinite(numero) || numero < 0 || numero > PERCENTUAL_MAXIMO || Math.round(numero * 100) !== numero * 100) {
    throw erros.entradaInvalida(`${rotulo} deve ser de 0 a ${PERCENTUAL_MAXIMO}%, com até duas casas decimais.`);
  }

  return numero;
}

function validarTexto(valor, maximo, rotulo) {
  if (typeof valor !== 'string') {
    throw erros.entradaInvalida(`${rotulo} inválido.`);
  }

  const texto = valor.trim();

  if (texto.length > maximo) {
    throw erros.entradaInvalida(`${rotulo} deve ter até ${maximo} caracteres.`);
  }

  return texto;
}

/** Liga/desliga + porcentagem. campoAtivo: "ativa" ou "ativo", conforme o nome da opção. */
function validarOpcaoPercentual(entrada, atual, campoAtivo, rotulo) {
  if (entrada === undefined) {
    return atual;
  }

  if (typeof entrada !== 'object' || entrada === null) {
    throw erros.entradaInvalida(`${rotulo} inválida.`);
  }

  const opcao = { ...atual };

  if (entrada[campoAtivo] !== undefined) {
    if (typeof entrada[campoAtivo] !== 'boolean') {
      throw erros.entradaInvalida(`${rotulo}: informe se está ligada.`);
    }

    opcao[campoAtivo] = entrada[campoAtivo];
  }

  if (entrada.percentual !== undefined) {
    opcao.percentual = validarPercentual(entrada.percentual, rotulo);
  }

  return opcao;
}

/** Configurações operacionais ajustáveis pela cozinha (RF-012). */
class ConfiguracoesService {
  constructor(store) {
    this.store = store;
  }

  obter() {
    return { ...this.store.estado.configuracoes, comanda: this.obterComanda(), perfil: this.obterPerfil() };
  }

  obterPerfil() {
    return perfilCompleto(this.store.estado.configuracoes.perfil);
  }

  /** Atualiza só o que veio: wifi { nome, senha } e linkAvaliacao. */
  atualizarPerfil(entrada) {
    if (typeof entrada !== 'object' || entrada === null) {
      throw erros.entradaInvalida('Dados do cardápio inválidos.');
    }

    const atual = this.obterPerfil();
    const novo = { ...atual };

    if (entrada.wifi !== undefined) {
      novo.wifi = validarWifi(entrada.wifi, atual.wifi);
    }

    if (entrada.linkAvaliacao !== undefined) {
      novo.linkAvaliacao = validarLink(entrada.linkAvaliacao, 'Link de avaliação do Google');
    }

    this.store.estado.configuracoes = { ...this.store.estado.configuracoes, perfil: novo };
    this.store.salvar();

    return novo;
  }

  /** Wi-Fi digitado na página de QR Codes das mesas (o mesmo das placas impressas). */
  atualizarWifiPlaca(entrada) {
    const perfil = this.obterPerfil();
    const wifiPlaca = validarWifi(entrada, perfil.wifiPlaca);

    this.store.estado.configuracoes = { ...this.store.estado.configuracoes, perfil: { ...perfil, wifiPlaca } };
    this.store.salvar();

    return wifiPlaca;
  }

  /** Wi-Fi que o cliente vê: o da página de QR Codes, se tiver nome; senão o de Configurações. */
  wifiDoCardapio() {
    const { wifi, wifiPlaca } = this.obterPerfil();

    return wifiPlaca.nome ? wifiPlaca : wifi;
  }

  obterComanda() {
    return comandaCompleta(this.store.estado.configuracoes.comanda);
  }

  /** Atualiza só o que veio; o resto da comanda fica como estava. */
  atualizarComanda(entrada) {
    if (typeof entrada !== 'object' || entrada === null) {
      throw erros.entradaInvalida('Dados da comanda inválidos.');
    }

    const atual = this.obterComanda();
    const nova = {
      taxaServico: validarOpcaoPercentual(entrada.taxaServico, atual.taxaServico, 'ativa', 'Taxa de serviço'),
      taxaCartao: validarOpcaoPercentual(entrada.taxaCartao, atual.taxaCartao, 'ativa', 'Taxa de cartão'),
      descontoPix: validarOpcaoPercentual(entrada.descontoPix, atual.descontoPix, 'ativo', 'Desconto no Pix'),
      loja: { ...atual.loja },
      rodape: entrada.rodape === undefined ? atual.rodape : validarTexto(entrada.rodape, RODAPE_MAXIMO, 'Mensagem do rodapé'),
    };

    if (entrada.loja !== undefined) {
      if (typeof entrada.loja !== 'object' || entrada.loja === null) {
        throw erros.entradaInvalida('Dados da loja inválidos.');
      }

      for (const [campo, regra] of Object.entries(TEXTOS_LOJA)) {
        if (entrada.loja[campo] !== undefined) {
          nova.loja[campo] = validarTexto(entrada.loja[campo], regra.maximo, regra.rotulo);
        }
      }
    }

    this.store.estado.configuracoes = { ...this.store.estado.configuracoes, comanda: nova };
    this.store.salvar();

    return nova;
  }

  /**
   * Só o que a tela do cliente precisa: tempos de espera e o cabeçalho do cardápio (telefone da loja, Wi-Fi e
   * avaliação). A senha do Wi-Fi é pública de propósito: o cardápio a mostra para o cliente se conectar.
   */
  obterPublicas() {
    const { tempoPadraoMin, toleranciaAtrasoMin, limitePedidoGrande } = this.store.estado.configuracoes;
    const perfil = this.obterPerfil();

    return {
      tempoPadraoMin,
      toleranciaAtrasoMin,
      limitePedidoGrande,
      perfil: { telefone: this.obterComanda().loja.telefone, wifi: this.wifiDoCardapio(), linkAvaliacao: perfil.linkAvaliacao },
    };
  }

  atualizar(entrada) {
    const atual = this.store.estado.configuracoes;
    const novo = { ...atual };

    for (const [campo, regra] of Object.entries(REGRAS)) {
      if (entrada[campo] === undefined) {
        continue;
      }

      const valor = Number(entrada[campo]);

      if (!Number.isInteger(valor) || valor < regra.minimo || valor > regra.maximo) {
        throw erros.entradaInvalida(`${regra.rotulo} deve ser de ${regra.minimo} a ${regra.maximo}.`);
      }

      novo[campo] = valor;
    }

    if (entrada.enderecoBase !== undefined) {
      novo.enderecoBase = this.validarEndereco(entrada.enderecoBase);
    }

    this.store.estado.configuracoes = novo;
    this.store.salvar();

    return { ...novo, comanda: this.obterComanda(), perfil: this.obterPerfil() };
  }

  validarEndereco(valor) {
    if (valor === '') {
      return '';
    }

    let url;

    try {
      url = new URL(String(valor));
    } catch {
      throw erros.entradaInvalida('Endereço inválido. Exemplo: http://192.168.0.10:3000');
    }

    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      throw erros.entradaInvalida('O endereço deve começar com http:// ou https://');
    }

    return url.origin;
  }
}

module.exports = { ConfiguracoesService };
