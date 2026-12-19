#!/usr/bin/env node
'use strict';

const { config } = require('./config/config');
const { criarApp } = require('./app');
const { logger } = require('./shared/logger');
const { listarIpsLocais } = require('./shared/rede');

logger.definirNivel(config.logLevel);

function mostrarSenhas(titulo, senhas) {
  const linhas = Object.entries(senhas).map(([papel, senha]) => `   ${papel.padEnd(8)} ${senha}`);

  if (linhas.length === 0) {
    return;
  }

  process.stdout.write(
    [
      '',
      `${titulo}`,
      ...linhas,
      '   Anote agora: elas não serão mostradas de novo. Troque em Cozinha → Configurações.',
      '',
    ].join('\n'),
  );
}

function iniciar() {
  const app = criarApp(config);

  if (process.argv.includes('redefinir-senhas')) {
    mostrarSenhas('Novas senhas de acesso:', app.auth.redefinirSenhas());
    app.encerrar();

    return;
  }

  app.servidor.listen(config.porta, config.host, () => {
    const enderecos = listarIpsLocais().map((ip) => `http://${ip}:${config.porta}`);

    process.stdout.write(
      [
        '',
        'Pastel do Pimenta — sistema de pedidos no ar',
        '',
        `   Nesta máquina:     http://localhost:${config.porta}`,
        ...enderecos.map((endereco) => `   Na rede Wi-Fi:     ${endereco}`),
        '',
        `   Cozinha (tela 2):  ${app.enderecoBase()}/cozinha`,
        `   Painel  (tela 3):  ${app.enderecoBase()}/painel`,
        `   Cliente (tela 1):  pelo QR Code de cada mesa (Cozinha → Mesas e QR Codes)`,
        `   Dados salvos em:   ${config.pastaDados}`,
        '',
      ].join('\n'),
    );

    mostrarSenhas('Senhas criadas na primeira execução:', app.senhasGeradas);
  });

  app.servidor.on('error', (erro) => {
    if (erro.code === 'EADDRINUSE') {
      logger.error(`a porta ${config.porta} já está em uso; feche o outro programa ou defina APP_PORT no .env`);
    } else {
      logger.error('falha ao iniciar o servidor', { erro: erro.message });
    }

    process.exit(1);
  });

  function desligar() {
    app.encerrar();
    app.servidor.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 2000).unref();
  }

  process.on('SIGINT', desligar);
  process.on('SIGTERM', desligar);
}

iniciar();
