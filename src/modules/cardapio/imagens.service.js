'use strict';

const fs = require('node:fs');
const path = require('node:path');

const { erros } = require('../../shared/erros');

const TAMANHO_MAXIMO_BYTES = 3 * 1024 * 1024;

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

  // ---------- Foto de capa do cardápio (RF-025) ----------
  // Mesmo formato e limites das fotos dos itens; fica em dados/imagens/capa.<formato>.

  salvarCapa(conteudo) {
    if (conteudo.length === 0 || conteudo.length > TAMANHO_MAXIMO_BYTES) {
      throw erros.entradaInvalida('A imagem deve ter até 3 MB.');
    }

    const formato = detectarFormato(conteudo);

    if (!formato) {
      throw erros.entradaInvalida('Envie uma imagem JPG, PNG ou WEBP.');
    }

    fs.mkdirSync(this.pasta, { recursive: true });
    this.apagarArquivos('capa');
    fs.writeFileSync(path.join(this.pasta, `capa.${formato}`), conteudo);
    this.indice.capa = { formato, versao: Date.now() };
    this.store.salvar();

    return this.urlCapa();
  }

  removerCapa() {
    this.apagarArquivos('capa');
    delete this.indice.capa;
    this.store.salvar();
  }

  urlCapa() {
    return this.indice.capa ? `/imagens/capa?v=${this.indice.capa.versao}` : null;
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

  /** Lê o arquivo da imagem do item (ou da capa, com codigo "capa"), ou null se não houver. */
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

module.exports = { ImagensService, detectarFormato, TAMANHO_MAXIMO_BYTES };
