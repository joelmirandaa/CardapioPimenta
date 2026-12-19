'use strict';

const os = require('node:os');

/** Ordem de preferência: redes domésticas/Wi-Fi comuns primeiro, redes de contêiner (172.17+) por último. */
function prioridade(ip) {
  if (ip.startsWith('192.168.')) {
    return 0;
  }

  if (ip.startsWith('10.')) {
    return 1;
  }

  return 2;
}

/** Lista os IPv4 da máquina na rede local, do mais provável (Wi-Fi) ao menos provável. */
function listarIpsLocais() {
  const ips = [];

  for (const interfaces of Object.values(os.networkInterfaces())) {
    for (const item of interfaces ?? []) {
      if (item.family === 'IPv4' && !item.internal) {
        ips.push(item.address);
      }
    }
  }

  return ips.sort((a, b) => prioridade(a) - prioridade(b));
}

/** Normaliza o IP do cliente (remove o prefixo IPv6 de endereço IPv4 mapeado). */
function ipDoCliente(req) {
  return (req.socket.remoteAddress ?? '').replace(/^::ffff:/, '');
}

function ehLocalhost(ip) {
  return ip === '127.0.0.1' || ip === '::1';
}

module.exports = { listarIpsLocais, ipDoCliente, ehLocalhost };
