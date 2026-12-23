'use strict';

const fs = require('node:fs');
const path = require('node:path');

const { erros } = require('../../shared/erros');

const TAMANHO_MAXIMO_BYTES = 3 * 1024 * 1024;

/** Fotos da loja no topo do cardápio do cliente (RF-025). */
const FOTOS_LOJA = ['capa', 'perfil'];

/** Enquadramento da foto: ponto de foco em % (0 a 100, 50 = centro) e zoom de 1x a 3x. */
const AJUSTE_PADRAO = { x: 50, y: 50, zoom: 1 };
const ZOOM_MAXIMO = 3;

const TIPOS = {
  jpg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
};

/** Identifica o formato pelos primeiros bytes do arquivo; não confia no nome nem no Content-Type. */
function detectarFormato(conteudo) {
  if (conteudo.length > 3 && conteudo[0] === 0xff && conteudo[1] === 0xd8 && conteudo[2] === 0xff) {
    return 'jpg';
  }

  if (conteudo.length > 8 && conteudo.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return 'png';
  }

  if (
    conteudo.length > 12 &&
    conteudo.subarray(0, 4).toString('ascii') === 'RIFF' &&
    conteudo.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'webp';
  }

  return null;
}

/**
 * Fotos dos itens do cardápio (RF-022). Ficam em dados/imagens/<codigo>.<formato>;
 * o índice com formato e versão fica no banco, para a URL mudar a cada troca de foto.
 */
class ImagensService {
  constructor(store, pastaDados, cardapio) {
    this.store = store;
    this.cardapio = cardapio;
    this.pasta = path.join(pastaDados, 'imagens');

    this.store.estado.imagens ??= {};
  }

  get indice() {
    return this.store.estado.imagens;
  }

  validarItem(codigo) {
    const item = this.cardapio.buscarItem(codigo);

    if (!item || item.tipo === 'adicional') {
      throw erros.naoEncontrado('Item do cardápio não encontrado.');
    }

    return item;
  }

  salvar(codigo, conteudo) {
    this.validarItem(codigo);

    if (conteudo.length === 0 || conteudo.length > TAMANHO_MAXIMO_BYTES) {
      throw erros.entradaInvalida('A imagem deve ter até 3 MB.');
    }

    const formato = detectarFormato(conteudo);

    if (!formato) {
      throw erros.entradaInvalida('Envie uma imagem JPG, PNG ou WEBP.');
    }

    fs.mkdirSync(this.pasta, { recursive: true });
    this.apagarArquivos(codigo);
    fs.writeFileSync(path.join(this.pasta, `${codigo}.${formato}`), conteudo);

    this.indice[codigo] = { formato, versao: Date.now() };
    this.store.salvar();

    return this.urlDe(codigo);
  }

  remover(codigo) {
    this.validarItem(codigo);
    this.apagarArquivos(codigo);
    delete this.indice[codigo];
    this.store.salvar();
  }

  // ---------- Fotos da loja no topo do cardápio (RF-025): capa e perfil ----------
  // Mesmo formato e limites das fotos dos itens; ficam em dados/imagens/<tipo>.<formato>.

  validarFotoLoja(tipo) {
    if (!FOTOS_LOJA.includes(tipo)) {
      throw erros.naoEncontrado('Foto não encontrada.');
    }
  }

  salvarFotoLoja(tipo, conteudo) {
    this.validarFotoLoja(tipo);

    if (conteudo.length === 0 || conteudo.length > TAMANHO_MAXIMO_BYTES) {
      throw erros.entradaInvalida('A imagem deve ter até 3 MB.');
    }

    const formato = detectarFormato(conteudo);

    if (!formato) {
      throw erros.entradaInvalida('Envie uma imagem JPG, PNG ou WEBP.');
    }

    fs.mkdirSync(this.pasta, { recursive: true });
    this.apagarArquivos(tipo);
    fs.writeFileSync(path.join(this.pasta, `${tipo}.${formato}`), conteudo);
    this.indice[tipo] = { formato, versao: Date.now() };
    this.store.salvar();

    return this.urlFotoLoja(tipo);
  }

  removerFotoLoja(tipo) {
    this.validarFotoLoja(tipo);
    this.apagarArquivos(tipo);
    delete this.indice[tipo];
    this.store.salvar();
  }

  /** Posição e zoom da foto; foto nova começa centralizada e sem zoom. */
  ajusteFotoLoja(tipo) {
    return { ...AJUSTE_PADRAO, ...this.indice[tipo]?.ajuste };
  }

  ajustarFotoLoja(tipo, entrada) {
    this.validarFotoLoja(tipo);

    if (!this.indice[tipo]) {
      throw erros.naoEncontrado('Envie a foto antes de ajustar.');
    }

    if (typeof entrada !== 'object' || entrada === null) {
      throw erros.entradaInvalida('Ajuste da foto inválido.');
    }

    const ajuste = this.ajusteFotoLoja(tipo);

    for (const eixo of ['x', 'y']) {
      if (entrada[eixo] !== undefined) {
        const valor = Number(entrada[eixo]);

        if (!Number.isFinite(valor) || valor < 0 || valor > 100) {
          throw erros.entradaInvalida('A posição da foto deve ser de 0 a 100%.');
        }

        ajuste[eixo] = Math.round(valor * 10) / 10;
      }
    }

    if (entrada.zoom !== undefined) {
      const zoom = Number(entrada.zoom);

      if (!Number.isFinite(zoom) || zoom < 1 || zoom > ZOOM_MAXIMO) {
        throw erros.entradaInvalida(`O zoom deve ser de 1x a ${ZOOM_MAXIMO}x.`);
      }

      ajuste.zoom = Math.round(zoom * 100) / 100;
    }

    this.indice[tipo] = { ...this.indice[tipo], ajuste };
    this.store.salvar();

    return ajuste;
  }

  urlFotoLoja(tipo) {
    const registro = this.indice[tipo];

    return registro ? `/imagens/${tipo}?v=${registro.versao}` : null;
  }

  apagarArquivos(codigo) {
    for (const formato of Object.keys(TIPOS)) {
      fs.rmSync(path.join(this.pasta, `${codigo}.${formato}`), { force: true });
    }
  }

  urlDe(codigo) {
    const registro = this.indice[codigo];

    return registro ? `/imagens/${codigo}?v=${registro.versao}` : null;
  }

  /** Lê o arquivo da imagem do item (ou da foto da loja: "capa" ou "perfil"), ou null se não houver. */
  ler(codigo) {
    const registro = this.indice[codigo];

    if (!registro) {
      return null;
    }

    try {
      return {
        conteudo: fs.readFileSync(path.join(this.pasta, `${codigo}.${registro.formato}`)),
        tipo: TIPOS[registro.formato],
      };
    } catch {
      return null;
    }
  }
}

module.exports = { ImagensService, detectarFormato, FOTOS_LOJA, TAMANHO_MAXIMO_BYTES };
