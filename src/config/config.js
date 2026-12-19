'use strict';

const fs = require('node:fs');
const path = require('node:path');

/**
 * Pasta onde o app guarda dados e lê o .env.
 * Empacotado como executável (pkg), fica ao lado do executável; em desenvolvimento, na raiz do projeto.
 */
const PASTA_BASE = process.pkg ? path.dirname(process.execPath) : path.resolve(__dirname, '..', '..');

const arquivoEnv = path.join(PASTA_BASE, '.env');

if (fs.existsSync(arquivoEnv)) {
  process.loadEnvFile(arquivoEnv);
}

function lerInteiro(nome, padrao) {
  const valor = Number.parseInt(process.env[nome] ?? '', 10);

  return Number.isFinite(valor) ? valor : padrao;
}

function lerLista(nome) {
  return (process.env[nome] ?? '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

const config = {
  ambiente: process.env.APP_ENV ?? 'production',
  porta: lerInteiro('APP_PORT', 3000),
  host: process.env.APP_HOST ?? '0.0.0.0',
  urlPublica: (process.env.APP_URL ?? '').replace(/\/+$/, ''),
  pastaDados: path.resolve(PASTA_BASE, process.env.DATA_DIR ?? 'dados'),
  pastaPublica: path.resolve(__dirname, '..', '..', 'public'),
  senhaCozinha: process.env.SENHA_COZINHA ?? '',
  senhaPainel: process.env.SENHA_PAINEL ?? '',
  ipsAdmin: lerLista('ADMIN_IPS'),
  sessaoHoras: lerInteiro('SESSAO_HORAS', 12),
  mesasIniciais: lerInteiro('MESAS_INICIAIS', 13),
  logLevel: process.env.LOG_LEVEL ?? 'info',
};

module.exports = { config, PASTA_BASE };
