'use strict';

const INTERVALO_PING_MS = 25000;

/**
 * Canal de eventos em tempo real via Server-Sent Events (ADR-0002).
 * Cada conexão assina um canal: "cozinha", "painel" ou "mesa:<numero>".
 */
class CentralEventos {
  constructor() {
    this.conexoes = new Set();
    this.ping = setInterval(() => this.enviarPing(), INTERVALO_PING_MS);
    this.ping.unref();
  }

  conectar(req, res, canal) {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    res.write('retry: 3000\n\n');

    const conexao = { canal, res };

    this.conexoes.add(conexao);
    req.on('close', () => this.conexoes.delete(conexao));
  }

  /** Envia o evento para todas as conexões cujo canal satisfaz o filtro. */
  publicar(filtroCanal, evento, dados) {
    const mensagem = `event: ${evento}\ndata: ${JSON.stringify(dados)}\n\n`;

    for (const conexao of this.conexoes) {
      if (filtroCanal(conexao.canal)) {
        conexao.res.write(mensagem);
      }
    }
  }

  enviarPing() {
    for (const conexao of this.conexoes) {
      conexao.res.write(': ping\n\n');
    }
  }

  encerrar() {
    clearInterval(this.ping);

    for (const conexao of this.conexoes) {
      conexao.res.end();
    }

    this.conexoes.clear();
  }
}

module.exports = { CentralEventos };
