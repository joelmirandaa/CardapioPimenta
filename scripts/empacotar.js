'use strict';

/** Copia os atalhos e o LEIA-ME para dist/, ao lado dos executáveis gerados pelo pkg. */
const fs = require('node:fs');
const path = require('node:path');

const origem = path.join(__dirname, 'distribuicao');
const destino = path.join(__dirname, '..', 'dist');

fs.mkdirSync(destino, { recursive: true });
fs.cpSync(origem, destino, { recursive: true });
process.stdout.write(`Atalhos copiados para ${destino}\n`);
