'use strict';

/**
 * Cardápio oficial do Pastel do Pimenta, transcrito das fotos do cardápio físico
 * (docs/assets/mockups/cardapio-0*.jpg). Preços em centavos para evitar erro de ponto flutuante.
 *
 * Tipos de item:
 * - pastel: aceita adicionais (RN-004)
 * - doce: pastel doce, não aceita adicionais
 * - bebida
 * - combo
 * - adicional: só pode ser pedido junto de um pastel salgado
 */

const TAMANHO_PASTEL = '22 cm';

const GRUPOS = [
  { id: 'queijo', nome: 'Queijo', secao: 'pasteis' },
  { id: 'carne-moida', nome: 'Carne moída', secao: 'pasteis' },
  { id: 'cupim', nome: 'Cupim', secao: 'pasteis' },
  { id: 'carne-de-panela', nome: 'Carne de panela', secao: 'pasteis' },
  { id: 'frango', nome: 'Frango', secao: 'pasteis' },
  { id: 'calabresa', nome: 'Calabresa', secao: 'pasteis' },
  { id: 'picanha', nome: 'Picanha', secao: 'pasteis' },
  { id: 'file-mignon', nome: 'Filé mignon', secao: 'pasteis' },
  { id: 'charque', nome: 'Charque', secao: 'pasteis' },
  { id: 'camarao-rosa', nome: 'Camarão rosa', secao: 'pasteis' },
  { id: 'caranguejo', nome: 'Caranguejo', secao: 'pasteis' },
  { id: 'especiais', nome: 'Especiais do Pimenta', secao: 'pasteis' },
  { id: 'doces', nome: 'Pastéis doces', secao: 'pasteis' },
  { id: 'combos', nome: 'Combos', secao: 'combos' },
  { id: 'sucos', nome: 'Sucos', secao: 'bebidas' },
  { id: 'outras-bebidas', nome: 'Outras bebidas', secao: 'bebidas' },
  { id: 'adicionais', nome: 'Adicionais', secao: 'adicionais' },
];

function pastel(codigo, grupo, nome, preco, ingredientes, descricao = '') {
  return { codigo, grupo, tipo: 'pastel', nome, preco, tamanho: TAMANHO_PASTEL, ingredientes, descricao };
}

function doce(codigo, nome, preco, ingredientes) {
  return { codigo, grupo: 'doces', tipo: 'doce', nome, preco, tamanho: TAMANHO_PASTEL, ingredientes, descricao: '' };
}

function suco(codigo, nome, preco) {
  return { codigo, grupo: 'sucos', tipo: 'bebida', nome, preco, tamanho: '', ingredientes: [], descricao: 'Suco' };
}

function bebida(codigo, nome, preco, tamanho = '') {
  return { codigo, grupo: 'outras-bebidas', tipo: 'bebida', nome, preco, tamanho, ingredientes: [], descricao: '' };
}

function adicional(codigo, nome, preco) {
  return { codigo, grupo: 'adicionais', tipo: 'adicional', nome, preco, tamanho: '', ingredientes: [], descricao: '' };
}

const ITENS = [
  // Queijo
  pastel(1, 'queijo', 'Queijo', 1600, ['queijo']),
  pastel(2, 'queijo', 'Queijo com palmito', 2200, ['queijo', 'palmito']),

  // Carne moída
  pastel(3, 'carne-moida', 'Carne', 1600, ['carne moída']),
  pastel(4, 'carne-moida', 'Carne com queijo', 1800, ['carne moída', 'queijo']),
  pastel(5, 'carne-moida', 'Carne, queijo e calabresa', 2000, ['carne moída', 'queijo', 'calabresa']),

  // Cupim
  pastel(6, 'cupim', 'Cupim com cream cheese', 2500, ['cupim', 'cream cheese']),
  pastel(7, 'cupim', 'Cupim com queijo cuia', 2700, ['cupim', 'queijo cuia']),

  // Carne de panela
  pastel(8, 'carne-de-panela', 'Carne assada de panela com queijo', 2400, ['carne assada de panela', 'queijo']),
  pastel(9, 'carne-de-panela', 'Carne assada de panela com cream cheese', 2600, [
    'carne assada de panela',
    'cream cheese',
  ]),

  // Frango
  pastel(10, 'frango', 'Frango desfiado', 1600, ['frango desfiado']),
  pastel(11, 'frango', 'Frango com Catupiry', 1900, ['frango', 'Catupiry']),
  pastel(12, 'frango', 'Frango, bacon e queijo', 2200, ['frango', 'bacon', 'queijo']),
  pastel(13, 'frango', 'Frango, queijo, presunto e palmito', 2500, ['frango', 'queijo', 'presunto', 'palmito']),
  pastel(14, 'frango', 'Frango, calabresa e queijo', 2400, ['frango', 'calabresa', 'queijo']),
  pastel(15, 'frango', 'Frango, palmito e ovo', 2500, ['frango', 'palmito', 'ovo']),
  pastel(16, 'frango', 'Frango, palmito, azeitona e queijo', 2700, ['frango', 'palmito', 'azeitona', 'queijo']),

  // Calabresa
  pastel(17, 'calabresa', 'Calabresa com queijo', 1700, ['calabresa', 'queijo']),
  pastel(18, 'calabresa', 'Calabresa, queijo e bacon', 2000, ['calabresa', 'queijo', 'bacon']),
  pastel(19, 'calabresa', 'Calabresa com cream cheese', 2200, ['calabresa', 'cream cheese']),
  pastel(20, 'calabresa', 'Calabresa, palmito, queijo e presunto', 2200, [
    'calabresa',
    'palmito',
    'queijo',
    'presunto',
  ]),
  pastel(21, 'calabresa', 'Calabresa, ovo, azeitona e queijo', 2200, ['calabresa', 'ovo', 'azeitona', 'queijo']),

  // Picanha
  pastel(22, 'picanha', 'Picanha acebolada com cheddar', 3000, ['picanha acebolada', 'cheddar']),
  pastel(23, 'picanha', 'Picanha acebolada com queijo', 3000, ['picanha acebolada', 'queijo']),
  pastel(24, 'picanha', 'Picanha com cream cheese', 3200, ['picanha', 'cream cheese']),

  // Filé mignon
  pastel(25, 'file-mignon', 'Filé mignon com cream cheese', 3200, ['filé mignon', 'cream cheese']),
  pastel(26, 'file-mignon', 'Filé mignon com queijo', 3000, ['filé mignon', 'queijo']),
  pastel(27, 'file-mignon', 'Filé mignon, queijo e palmito', 3200, ['filé mignon', 'queijo', 'palmito']),
  pastel(28, 'file-mignon', 'Filé mignon, bacon e queijo', 3200, ['filé mignon', 'bacon', 'queijo']),
  pastel(29, 'file-mignon', 'Filé mignon, ovo, queijo e azeitona', 3200, ['filé mignon', 'ovo', 'queijo', 'azeitona']),

  // Charque
  pastel(30, 'charque', 'Charque desfiado com queijo', 2500, ['charque desfiado', 'queijo']),
  pastel(31, 'charque', 'Charque com cream cheese', 2800, ['charque', 'cream cheese']),
  pastel(32, 'charque', 'Charque, bacon e queijo', 2800, ['charque', 'bacon', 'queijo']),
  pastel(33, 'charque', 'Charque, calabresa e queijo', 2800, ['charque', 'calabresa', 'queijo']),
  pastel(34, 'charque', 'Charque, palmito, queijo e azeitona', 3200, ['charque', 'palmito', 'queijo', 'azeitona']),

  // Camarão rosa
  pastel(35, 'camarao-rosa', 'Camarão rosa com jambu e queijo', 3200, ['camarão rosa', 'jambu', 'queijo']),
  pastel(36, 'camarao-rosa', 'Camarão rosa com queijo', 3200, ['camarão rosa', 'queijo']),
  pastel(37, 'camarao-rosa', 'Camarão rosa com cream cheese', 3500, ['camarão rosa', 'cream cheese']),
  pastel(38, 'camarao-rosa', 'Camarão rosa, bacon, calabresa e queijo', 3700, [
    'camarão rosa',
    'bacon',
    'calabresa',
    'queijo',
  ]),
  pastel(39, 'camarao-rosa', 'Camarão rosa, queijo, presunto e palmito', 3700, [
    'camarão rosa',
    'queijo',
    'presunto',
    'palmito',
  ]),

  // Caranguejo
  pastel(40, 'caranguejo', 'Caranguejo refogado', 2800, ['caranguejo refogado']),
  pastel(41, 'caranguejo', 'Caranguejo com jambu', 2700, ['caranguejo', 'jambu']),
  pastel(42, 'caranguejo', 'Caranguejo com palmito', 3000, ['caranguejo', 'palmito']),
  pastel(43, 'caranguejo', 'Caranguejo, palmito e azeitona', 3300, ['caranguejo', 'palmito', 'azeitona']),

  // Pastéis doces
  doce(44, 'Goiabada com queijo', 2000, ['goiabada', 'queijo']),
  doce(45, 'Nutella com morango', 2200, ['Nutella', 'morango']),

  // Sucos
  suco(46, 'Abacaxi', 1000),
  suco(47, 'Acerola', 1000),
  suco(48, 'Cupuaçu', 1000),
  suco(49, 'Goiaba', 1000),
  suco(50, 'Graviola', 1000),
  suco(51, 'Manga', 1000),
  suco(52, 'Taperebá', 1000),
  suco(53, 'Abacaxi com hortelã', 1000),
  suco(54, 'Bacuri', 1000),
  suco(55, 'Laranja', 1000),
  suco(56, 'Maracujá', 1000),
  suco(57, 'Tamarindo', 1000),
  suco(58, 'Morango', 1200),
  suco(59, 'Uva', 1200),
  suco(60, 'Amora', 1200),

  // Outras bebidas
  bebida(61, 'Água', 300, '330 ml'),
  bebida(62, 'Coca-Cola KS', 600),
  bebida(63, 'Refrigerante lata', 700, 'lata'),
  bebida(64, 'Caldo de cana', 1000),
  bebida(65, 'Coca-Cola', 1200, '1 L'),
  bebida(66, 'Coca-Cola', 800, '600 ml'),
  bebida(67, 'Guaraná', 1000, '1 L'),

  // Adicionais
  adicional(68, 'Cream cheese', 700),
  adicional(69, 'Carne', 500),
  adicional(70, 'Frango', 500),
  adicional(71, 'Queijo', 500),
  adicional(72, 'Cheddar', 500),
  adicional(73, 'Presunto', 500),
  adicional(74, 'Calabresa', 500),
  adicional(75, 'Palmito', 700),
  adicional(76, 'Bacon', 500),
  adicional(77, 'Catupiry', 500),
  adicional(78, 'Salsicha', 500),

  // Especiais do Pimenta
  pastel(79, 'especiais', 'Pizza', 2000, ['queijo', 'presunto', 'calabresa', 'orégano']),
  pastel(80, 'especiais', 'Especial de Carne', 2600, ['carne moída', 'queijo', 'palmito', 'azeitona', 'ovo']),
  pastel(81, 'especiais', 'X-Tudo', 2800, [
    'carne moída',
    'frango',
    'calabresa',
    'salsicha',
    'bacon',
    'queijo',
    'presunto',
  ]),
  pastel(82, 'especiais', 'Paraense', 3500, ['camarão rosa', 'caranguejo', 'jambu']),
  pastel(83, 'especiais', 'Filé mignon e três queijos', 3700, [
    'filé mignon',
    'queijo mussarela',
    'queijo cheddar',
    'cream cheese',
  ]),
  pastel(84, 'especiais', 'Peito de peru, bacon e queijo cuia', 3500, ['peito de peru', 'bacon', 'queijo cuia']),
  pastel(85, 'especiais', 'Filé mignon, camarão rosa e cream cheese', 3800, [
    'filé mignon',
    'camarão rosa',
    'cream cheese',
  ]),
  pastel(86, 'especiais', 'Picanha, camarão rosa e queijo cuia', 3800, ['picanha', 'camarão rosa', 'queijo cuia']),
  pastel(87, 'especiais', 'Pastel de Sushi', 3700, ['salmão', 'camarão rosa', 'kani', 'cream cheese']),

  // Combos
  {
    codigo: 88,
    grupo: 'combos',
    tipo: 'combo',
    nome: 'Combo 1',
    preco: 5500,
    tamanho: '',
    ingredientes: [],
    descricao: '2 X-Tudos + Coca-Cola 1 L',
  },
  {
    codigo: 89,
    grupo: 'combos',
    tipo: 'combo',
    nome: 'Combo 2',
    preco: 8600,
    tamanho: '',
    ingredientes: [],
    descricao: '3 X-Tudos + Coca-Cola 1 L',
  },
];

const LOJA = {
  nome: 'Pastel do Pimenta',
  slogan: 'Muito recheio, muito sabor',
  destaque: 'Mais de 50 sabores',
  tamanhoPastel: TAMANHO_PASTEL,
  instagram: '@PasteldoPimenta',
  instagramUrl: 'https://www.instagram.com/pasteldopimenta/',
  endereco: 'Rua 23 de Novembro, anexo ao estádio — Cametá, Pará',
  telefone: '(91) 98187-4332',
  telefoneLink: '+5591981874332',
  delivery: true,
};

module.exports = { GRUPOS, ITENS, LOJA, TAMANHO_PASTEL };
