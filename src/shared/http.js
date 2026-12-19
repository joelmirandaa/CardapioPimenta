'use strict';

const fs = require('node:fs');
const path = require('node:path');

const { ErroApp, erros } = require('./erros');
const { logger } = require('./logger');

const LIMITE_CORPO_BYTES = 32 * 1024;

const TIPOS_CONTEUDO = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.jpg': 'image/jpeg',
  '.webmanifest': 'application/manifest+json',
};

const CABECALHOS_SEGURANCA = {
  'Content-Security-Policy': [
    "default-src 'self'",
    "img-src 'self' data:",
    "style-src 'self'",
    "script-src 'self'",
    "connect-src 'self'",
    "frame-ancestors 'none'",
    "base-uri 'none'",
    "form-action 'self'",
  ].join('; '),
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
};

function aplicarCabecalhosSeguranca(res) {
  for (const [nome, valor] of Object.entries(CABECALHOS_SEGURANCA)) {
    res.setHeader(nome, valor);
  }
}

function enviarJson(res, status, dados, cabecalhos = {}) {
  const corpo = JSON.stringify(dados);

  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...cabecalhos,
  });
  res.end(corpo);
}

function enviarErro(res, erro, contexto = {}) {
  if (erro instanceof ErroApp) {
    enviarJson(res, erro.status, { codigo: erro.codigo, mensagem: erro.message });

    return;
  }

  logger.error('erro inesperado', { ...contexto, erro: erro.message, pilha: erro.stack });
  enviarJson(res, 500, { codigo: 'ERRO_INTERNO', mensagem: 'Algo deu errado. Tente novamente.' });
}

/** Lê o corpo JSON com limite de tamanho. */
function lerJson(req) {
  return new Promise((resolve, reject) => {
    const partes = [];
    let tamanho = 0;

    req.on('data', (parte) => {
      tamanho += parte.length;

      if (tamanho > LIMITE_CORPO_BYTES) {
        reject(erros.entradaInvalida('Requisição grande demais.'));
        req.destroy();

        return;
      }

      partes.push(parte);
    });

    req.on('end', () => {
      if (partes.length === 0) {
        resolve({});

        return;
      }

      try {
        resolve(JSON.parse(Buffer.concat(partes).toString('utf8')));
      } catch {
        reject(erros.entradaInvalida('JSON inválido.'));
      }
    });

    req.on('error', reject);
  });
}

/** Lê o corpo bruto (ex.: upload de imagem) com limite de tamanho. */
function lerCorpoBinario(req, limiteBytes) {
  return new Promise((resolve, reject) => {
    const partes = [];
    let tamanho = 0;

    req.on('data', (parte) => {
      tamanho += parte.length;

      if (tamanho > limiteBytes) {
        reject(erros.entradaInvalida(`Arquivo grande demais (máximo ${Math.round(limiteBytes / 1024 / 1024)} MB).`));
        req.destroy();

        return;
      }

      partes.push(parte);
    });

    req.on('end', () => resolve(Buffer.concat(partes)));
    req.on('error', reject);
  });
}

/** Serve um arquivo de dentro da pasta pública, sem permitir sair dela. Retorna false se não existir. */
function servirArquivo(res, pastaPublica, caminhoRelativo) {
  const caminho = path.normalize(path.join(pastaPublica, caminhoRelativo));

  if (!caminho.startsWith(pastaPublica + path.sep)) {
    return false;
  }

  let conteudo;

  try {
    conteudo = fs.readFileSync(caminho);
  } catch {
    return false;
  }

  const extensao = path.extname(caminho);
  // Imagens e fontes mudam raramente; HTML, CSS e JS sempre revalidam para uma atualização do app valer na hora.
  const ehImagem = ['.png', '.webp', '.svg', '.ico', '.woff2', '.jpg'].includes(extensao);

  res.writeHead(200, {
    'Content-Type': TIPOS_CONTEUDO[extensao] ?? 'application/octet-stream',
    'Cache-Control': ehImagem ? 'public, max-age=86400' : 'no-cache',
  });
  res.end(conteudo);

  return true;
}

function redirecionar(res, destino) {
  res.writeHead(302, { Location: destino, 'Cache-Control': 'no-store' });
  res.end();
}

/**
 * Roteador mínimo: rotas com parâmetros no formato "/api/mesas/:numero".
 * O handler recebe ({ req, res, params, query, ip }).
 */
class Roteador {
  constructor() {
    this.rotas = [];
  }

  adicionar(metodo, padrao, handler) {
    const nomes = [];
    const regex = new RegExp(
      `^${padrao.replace(/:(\w+)/g, (_, nome) => {
        nomes.push(nome);

        return '([^/]+)';
      })}$`,
    );

    this.rotas.push({ metodo, regex, nomes, handler });
  }

  get(padrao, handler) {
    this.adicionar('GET', padrao, handler);
  }

  post(padrao, handler) {
    this.adicionar('POST', padrao, handler);
  }

  put(padrao, handler) {
    this.adicionar('PUT', padrao, handler);
  }

  patch(padrao, handler) {
    this.adicionar('PATCH', padrao, handler);
  }

  delete(padrao, handler) {
    this.adicionar('DELETE', padrao, handler);
  }

  /** Retorna { handler, params } ou null; "metodoNaoPermitido" quando o caminho existe com outro método. */
  encontrar(metodo, caminho) {
    let caminhoExiste = false;

    for (const rota of this.rotas) {
      const resultado = rota.regex.exec(caminho);

      if (!resultado) {
        continue;
      }

      caminhoExiste = true;

      if (rota.metodo === metodo) {
        const params = Object.fromEntries(rota.nomes.map((nome, i) => [nome, decodeURIComponent(resultado[i + 1])]));

        return { handler: rota.handler, params };
      }
    }

    return caminhoExiste ? { metodoNaoPermitido: true } : null;
  }
}

module.exports = {
  Roteador,
  aplicarCabecalhosSeguranca,
  enviarJson,
  enviarErro,
  lerJson,
  lerCorpoBinario,
  servirArquivo,
  redirecionar,
};
