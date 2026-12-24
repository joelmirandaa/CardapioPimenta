'use strict';

const http = require('node:http');

const QRCode = require('qrcode');

const { Autenticacao } = require('./shared/auth');
const { CentralEventos } = require('./shared/sse');
const { Store } = require('./shared/store');
const { erros } = require('./shared/erros');
const { logger } = require('./shared/logger');
const { listarIpsLocais, ipDoCliente } = require('./shared/rede');
const {
  Roteador,
  aplicarCabecalhosSeguranca,
  enviarErro,
  enviarJson,
  lerJson,
  lerCorpoBinario,
  redirecionar,
  servirArquivo,
} = require('./shared/http');
const { CardapioService } = require('./modules/cardapio/cardapio.service');
const { ImagensService, TAMANHO_MAXIMO_BYTES } = require('./modules/cardapio/imagens.service');
const { ChamadosService } = require('./modules/chamados/chamados.service');
const { calcularComanda } = require('./modules/pedidos/comanda');
const { ConfiguracoesService } = require('./modules/configuracoes/configuracoes.service');
const { MesasService, visaoAtendimento } = require('./modules/mesas/mesas.service');
const { RelatoriosService, planilhaCsv } = require('./modules/relatorios/relatorios.service');
const {
  PedidosService,
  FORMAS_PAGAMENTO,
  STATUS,
  visaoMesa,
  visaoPainel,
} = require('./modules/pedidos/pedidos.service');

/** Status exibidos no painel (tela 3). */
// O painel mostra pedidos novos e em andamento (coluna Avisos) e prontos (coluna Prontos).
const STATUS_PAINEL = new Set(['recebido', 'em_espera', 'em_preparo', 'pronto', 'indo_para_mesa']);

/** Páginas protegidas: exigem login e IP autorizado. */
const AREAS_RESTRITAS = [
  { prefixo: '/cozinha', papeis: ['cozinha'] },
  { prefixo: '/painel', papeis: ['cozinha'] },
];

/** Texto do QR Code de Wi-Fi ("WIFI:T:WPA;S:rede;P:senha;;"), com \ ; , : " escapados. Sem senha = rede aberta. */
function textoQrWifi(rede, senha) {
  const escaparWifi = (texto) => texto.replace(/([\\;,:"])/g, '\\$1');

  return senha
    ? `WIFI:T:WPA;S:${escaparWifi(rede)};P:${escaparWifi(senha)};;`
    : `WIFI:T:nopass;S:${escaparWifi(rede)};;`;
}

/** Telefone com DDI, só dígitos: "(91) 98187-4332" vira "5591981874332". Números com 10 ou 11 dígitos são do Brasil. */
function telefoneInternacional(telefone) {
  const digitos = String(telefone).replace(/\D/g, '');

  return digitos.length === 10 || digitos.length === 11 ? `55${digitos}` : digitos;
}

/** vCard 3.0 da loja, para o botão "Salvar contato" do cardápio (RF-025). */
function cartaoContato({ nome, telefone, endereco }) {
  const escaparVcard = (texto) => texto.replace(/([\\;,])/g, '\\$1').replace(/\r?\n/g, ' ');
  const linhas = [
    'BEGIN:VCARD',
    'VERSION:3.0',
    `N:;${escaparVcard(nome)};;;`,
    `FN:${escaparVcard(nome)}`,
    `ORG:${escaparVcard(nome)}`,
    `TEL;TYPE=CELL:+${telefoneInternacional(telefone)}`,
  ];

  if (endereco) {
    linhas.push(`ADR;TYPE=WORK:;;${escaparVcard(endereco)};;;;`);
  }

  linhas.push('END:VCARD');

  return `${linhas.join('\r\n')}\r\n`;
}

function numeroMesa(params) {
  const numero = Number(params.numero);

  if (!Number.isInteger(numero) || numero < 1) {
    throw erros.naoEncontrado('Mesa não encontrada.');
  }

  return numero;
}

/**
 * Monta a aplicação (serviços + rotas + servidor HTTP). Não abre a porta: quem chama decide (main.js e testes).
 */
function criarApp(config) {
  const store = new Store(config.pastaDados);

  store.carregar();

  const eventos = new CentralEventos();
  const auth = new Autenticacao({ store, sessaoHoras: config.sessaoHoras, ipsAdmin: config.ipsAdmin });
  const mesas = new MesasService(store);
  const cardapio = new CardapioService(store);
  const pedidos = new PedidosService(store, cardapio);
  const chamados = new ChamadosService(store);
  const configuracoes = new ConfiguracoesService(store);
  const imagens = new ImagensService(store, config.pastaDados, cardapio);
  const relatorios = new RelatoriosService(store);

  mesas.garantirMesasIniciais(config.mesasIniciais);

  const senhasGeradas = auth.prepararSenhas({ senhaCozinha: config.senhaCozinha });

  function enderecoBase() {
    return configuracoes.obter().enderecoBase || config.urlPublica || `http://${listarIpsLocais()[0] ?? 'localhost'}:${config.porta}`;
  }

  function urlDaMesa(mesa) {
    return `${enderecoBase()}/mesa/${mesa.numero}?t=${mesa.token}`;
  }

  function publicarPedido(pedido) {
    eventos.publicar((canal) => canal === 'cozinha', 'pedido', pedido);
    eventos.publicar((canal) => canal === `mesa:${pedido.mesa}`, 'pedido', visaoMesa(pedido));
    eventos.publicar((canal) => canal === 'painel', 'pedido', visaoPainel(pedido));
  }

  function publicarChamado(chamado) {
    eventos.publicar(
      (canal) =>
        canal === 'cozinha' || canal === 'painel' || canal === `mesa:${chamado.mesa}`,
      'chamado',
      chamado,
    );
  }

  function publicarMesa(mesa) {
    eventos.publicar((canal) => canal === 'painel', 'mesa', visaoAtendimento(mesa));
  }

  /** Mesa criada ou removida: o painel recarrega a lista de mesas. */
  function avisarMesasAlteradas() {
    eventos.publicar((canal) => canal === 'painel', 'mesas', { atualizado: true });
  }

  const rotas = new Roteador();

  // ---------- Público ----------

  rotas.get('/api/saude', ({ res }) => enviarJson(res, 200, { status: 'ok' }));

  /** Configurações que o cliente vê, com a foto de capa do cardápio. */
  function configuracoesPublicas() {
    const publicas = configuracoes.obterPublicas();

    return {
      ...publicas,
      perfil: { ...publicas.perfil, capa: imagens.urlFotoLoja('capa'), foto: imagens.urlFotoLoja('perfil') },
    };
  }

  function avisarConfiguracoesPublicas() {
    eventos.publicar(() => true, 'configuracoes', configuracoesPublicas());
  }

  rotas.get('/api/cardapio', ({ res }) => {
    enviarJson(res, 200, {
      ...cardapio.obter((codigo) => imagens.urlDe(codigo)),
      formasPagamento: FORMAS_PAGAMENTO,
      status: STATUS,
      configuracoes: configuracoesPublicas(),
    });
  });

  // Cartão de contato da loja (RF-025): o celular abre "adicionar contato".
  rotas.get('/api/contato.vcf', ({ res }) => {
    const { telefone, endereco } = configuracoes.obterComanda().loja;

    if (!telefone) {
      throw erros.naoEncontrado('Telefone da loja não configurado.');
    }

    res.writeHead(200, {
      'Content-Type': 'text/vcard; charset=utf-8',
      // inline: o celular abre direto a tela de adicionar contato, em vez de só baixar o arquivo.
      'Content-Disposition': 'inline; filename="pastel-do-pimenta.vcf"',
    });
    res.end(cartaoContato({ nome: 'Pastel do Pimenta', telefone, endereco }));
  });

  // ---------- Mesa (cliente, autenticado pelo token do QR Code) ----------

  function mesaDaRequisicao({ params, query }) {
    return mesas.validarAcesso(numeroMesa(params), query.get('t'));
  }

  rotas.get('/api/mesas/:numero', (ctx) => {
    const mesa = mesaDaRequisicao(ctx);
    const chamado = chamados.abertoDaMesa(mesa.numero);

    enviarJson(ctx.res, 200, { numero: mesa.numero, chamadoAberto: Boolean(chamado) });
  });

  rotas.get('/api/mesas/:numero/pedidos', (ctx) => {
    const mesa = mesaDaRequisicao(ctx);

    enviarJson(ctx.res, 200, pedidos.listarDaMesa(mesa.numero).map(visaoMesa));
  });

  rotas.post('/api/mesas/:numero/pedidos', async (ctx) => {
    const mesa = mesaDaRequisicao(ctx);
    const corpo = await lerJson(ctx.req);
    const pedido = pedidos.criar({ ...corpo, mesa: mesa.numero });

    logger.info('pedido criado', { numero: pedido.numero, mesa: pedido.mesa, itens: pedido.itens.length });
    publicarPedido(pedido);

    if (mesas.ocuparSeLivre(mesa.numero)) {
      publicarMesa(mesa);
    }

    enviarJson(ctx.res, 201, visaoMesa(pedido));
  });

  rotas.post('/api/mesas/:numero/chamados', (ctx) => {
    const mesa = mesaDaRequisicao(ctx);
    const { chamado, novo } = chamados.abrir(mesa.numero);

    if (novo) {
      logger.info('garçom chamado', { mesa: mesa.numero });
      publicarChamado(chamado);
    }

    enviarJson(ctx.res, novo ? 201 : 200, chamado);
  });

  rotas.get('/api/eventos/mesa/:numero', (ctx) => {
    const mesa = mesaDaRequisicao(ctx);

    eventos.conectar(ctx.req, ctx.res, `mesa:${mesa.numero}`);
  });

  // ---------- Sessão ----------

  rotas.get('/api/sessao', ({ req, res, ip }) => {
    const sessao = auth.ipPermitido(ip) ? auth.sessaoDe(req) : null;

    if (!sessao) {
      throw erros.naoAutenticado();
    }

    enviarJson(res, 200, { papel: sessao.papel });
  });

  rotas.post('/api/sessao', async ({ req, res, ip }) => {
    const { senha } = await lerJson(req);
    const { token, papel } = auth.entrar(ip, senha);

    logger.info('login', { papel, ip });
    enviarJson(res, 200, { papel }, { 'Set-Cookie': auth.cabecalhoCookie(token) });
  });

  rotas.delete('/api/sessao', ({ req, res }) => {
    auth.sair(req);
    enviarJson(res, 200, { ok: true }, { 'Set-Cookie': auth.cabecalhoCookieSaida() });
  });

  // ---------- Painel (tela 3) ----------

  rotas.get('/api/painel', ({ req, res, ip }) => {
    auth.exigir(req, ip, ['cozinha']);

    const lista = pedidos
      .listarDoDia()
      .filter((pedido) => STATUS_PAINEL.has(pedido.status))
      .map(visaoPainel);

    enviarJson(res, 200, {
      pedidos: lista,
      chamados: chamados.listarAbertos(),
      mesas: mesas.listar().map(visaoAtendimento),
    });
  });

  rotas.get('/api/eventos/painel', ({ req, res, ip }) => {
    auth.exigir(req, ip, ['cozinha']);
    eventos.conectar(req, res, 'painel');
  });

  rotas.patch('/api/chamados/:id/atender', ({ req, res, ip, params }) => {
    auth.exigir(req, ip, ['cozinha']);

    const chamado = chamados.atender(params.id);

    publicarChamado(chamado);
    enviarJson(res, 200, chamado);
  });

  // Mesas livres e ocupadas, no rodapé do painel (RF-023).
  rotas.patch('/api/painel/mesas/:numero', async (ctx) => {
    auth.exigir(ctx.req, ctx.ip, ['cozinha']);

    const { situacao } = await lerJson(ctx.req);
    const mesa = mesas.atualizarAtendimento(numeroMesa(ctx.params), situacao);

    logger.info('mesa atualizada', { mesa: mesa.numero, ...mesa.atendimento });
    publicarMesa(mesa);
    enviarJson(ctx.res, 200, visaoAtendimento(mesa));
  });

  // ---------- Cozinha / administração (tela 2) ----------

  function exigirCozinha({ req, ip }) {
    auth.exigir(req, ip, ['cozinha']);
  }

  rotas.get('/api/cozinha/pedidos', (ctx) => {
    exigirCozinha(ctx);
    enviarJson(ctx.res, 200, { pedidos: pedidos.listarDoDia(), chamados: chamados.listarAbertos() });
  });

  rotas.get('/api/eventos/cozinha', (ctx) => {
    exigirCozinha(ctx);
    eventos.conectar(ctx.req, ctx.res, 'cozinha');
  });

  rotas.patch('/api/cozinha/pedidos/:id/status', async (ctx) => {
    exigirCozinha(ctx);

    const { status } = await lerJson(ctx.req);
    const pedido = pedidos.alterarStatus(ctx.params.id, status);

    publicarPedido(pedido);
    enviarJson(ctx.res, 200, pedido);
  });

  rotas.patch('/api/cozinha/pedidos/:id/estimativa', async (ctx) => {
    exigirCozinha(ctx);

    const { minutos } = await lerJson(ctx.req);
    const pedido = pedidos.definirEstimativa(ctx.params.id, minutos);

    publicarPedido(pedido);
    enviarJson(ctx.res, 200, pedido);
  });

  rotas.patch('/api/cozinha/pedidos/:id/tempo-extra', async (ctx) => {
    exigirCozinha(ctx);

    const { minutos } = await lerJson(ctx.req);
    const pedido = pedidos.adicionarTempo(ctx.params.id, minutos);

    publicarPedido(pedido);
    enviarJson(ctx.res, 200, pedido);
  });

  rotas.patch('/api/cozinha/pedidos/:id/mensagem', async (ctx) => {
    exigirCozinha(ctx);

    const { mensagem } = await lerJson(ctx.req);
    const pedido = pedidos.definirMensagem(ctx.params.id, mensagem);

    publicarPedido(pedido);
    enviarJson(ctx.res, 200, pedido);
  });

  // ---------- Relatório de caixa por dia (RF-028) ----------

  rotas.post('/api/cozinha/relatorios', (ctx) => {
    exigirCozinha(ctx);

    const relatorio = relatorios.gerar();

    logger.info('relatório do dia gerado', { data: relatorio.data, pedidos: relatorio.quantidadePedidos });
    enviarJson(ctx.res, 201, relatorio);
  });

  rotas.get('/api/cozinha/relatorios', (ctx) => {
    exigirCozinha(ctx);
    enviarJson(ctx.res, 200, relatorios.listar());
  });

  rotas.get('/api/cozinha/relatorios/:data', (ctx) => {
    exigirCozinha(ctx);
    enviarJson(ctx.res, 200, relatorios.buscar(ctx.params.data));
  });

  rotas.get('/api/cozinha/relatorios/:data/planilha', (ctx) => {
    exigirCozinha(ctx);

    const relatorio = relatorios.buscar(ctx.params.data);

    ctx.res.writeHead(200, {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="relatorio-${relatorio.data}.csv"`,
      'Cache-Control': 'no-store',
    });
    ctx.res.end(planilhaCsv(relatorio));
  });

  // Comanda para imprimir: valores calculados no servidor com as taxas configuradas (RF-024).
  rotas.get('/api/cozinha/pedidos/:id/comanda', (ctx) => {
    exigirCozinha(ctx);

    const pedido = pedidos.buscar(ctx.params.id);
    const comanda = configuracoes.obterComanda();

    enviarJson(ctx.res, 200, { ...calcularComanda(pedido, comanda), loja: comanda.loja, rodape: comanda.rodape });
  });

  rotas.get('/api/cozinha/mesas', (ctx) => {
    exigirCozinha(ctx);
    enviarJson(
      ctx.res,
      200,
      mesas.listar().map((mesa) => ({ numero: mesa.numero, url: urlDaMesa(mesa), criadaEm: mesa.criadaEm })),
    );
  });

  rotas.post('/api/cozinha/mesas', async (ctx) => {
    exigirCozinha(ctx);

    const { numero } = await lerJson(ctx.req);
    const mesa = mesas.criar(numero === undefined || numero === null || numero === '' ? undefined : Number(numero));

    avisarMesasAlteradas();
    enviarJson(ctx.res, 201, { numero: mesa.numero, url: urlDaMesa(mesa) });
  });

  rotas.delete('/api/cozinha/mesas/:numero', (ctx) => {
    exigirCozinha(ctx);
    mesas.remover(numeroMesa(ctx.params));
    avisarMesasAlteradas();
    enviarJson(ctx.res, 200, { ok: true });
  });

  rotas.post('/api/cozinha/mesas/:numero/novo-qrcode', (ctx) => {
    exigirCozinha(ctx);

    const mesa = mesas.regenerarToken(numeroMesa(ctx.params));

    enviarJson(ctx.res, 200, { numero: mesa.numero, url: urlDaMesa(mesa) });
  });

  rotas.get('/api/cozinha/mesas/:numero/qrcode.svg', async (ctx) => {
    exigirCozinha(ctx);

    const mesa = mesas.buscar(numeroMesa(ctx.params));

    if (!mesa) {
      throw erros.naoEncontrado('Mesa não encontrada.');
    }

    const svg = await QRCode.toString(urlDaMesa(mesa), {
      type: 'svg',
      errorCorrectionLevel: 'M',
      margin: 1,
      color: { dark: '#120807', light: '#ffffff' },
    });

    ctx.res.writeHead(200, { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'no-store' });
    ctx.res.end(svg);
  });

  // QR Code do Wi-Fi para a placa da mesa: o celular lê e conecta sozinho (formato WIFI: reconhecido por Android e iOS).
  // POST para a senha do Wi-Fi não ir na URL.
  rotas.post('/api/cozinha/wifi/qrcode', async (ctx) => {
    exigirCozinha(ctx);

    const { nome, senha } = await lerJson(ctx.req);
    const rede = typeof nome === 'string' ? nome.trim() : '';
    const chave = typeof senha === 'string' ? senha.trim() : '';

    if (!rede || rede.length > 64 || chave.length > 64) {
      throw erros.entradaInvalida('Informe o nome do Wi-Fi (até 64 caracteres) e a senha (até 64).');
    }

    const svg = await QRCode.toString(textoQrWifi(rede, chave), {
      type: 'svg',
      errorCorrectionLevel: 'M',
      margin: 1,
      color: { dark: '#120807', light: '#ffffff' },
    });

    enviarJson(ctx.res, 200, { svg });
  });

  // ---------- Editar cardápio (RF-018) ----------

  function avisarCardapioAtualizado() {
    eventos.publicar(() => true, 'cardapio', { atualizado: true });
  }

  rotas.post('/api/cozinha/categorias', async (ctx) => {
    exigirCozinha(ctx);

    const categoria = cardapio.criarCategoria(await lerJson(ctx.req));

    logger.info('categoria criada', { id: categoria.id, nome: categoria.nome });
    avisarCardapioAtualizado();
    enviarJson(ctx.res, 201, categoria);
  });

  rotas.delete('/api/cozinha/categorias/:id', (ctx) => {
    exigirCozinha(ctx);
    cardapio.removerCategoria(ctx.params.id);
    logger.info('categoria removida', { id: ctx.params.id });
    avisarCardapioAtualizado();
    enviarJson(ctx.res, 200, { removida: ctx.params.id });
  });

  rotas.post('/api/cozinha/cardapio', async (ctx) => {
    exigirCozinha(ctx);

    const item = cardapio.criar(await lerJson(ctx.req));

    logger.info('prato criado', { codigo: item.codigo, nome: item.nome });
    avisarCardapioAtualizado();
    enviarJson(ctx.res, 201, item);
  });

  rotas.patch('/api/cozinha/cardapio/:codigo', async (ctx) => {
    exigirCozinha(ctx);

    const item = cardapio.editar(Number(ctx.params.codigo), await lerJson(ctx.req));

    logger.info('prato editado', { codigo: item.codigo });
    avisarCardapioAtualizado();
    enviarJson(ctx.res, 200, item);
  });

  rotas.delete('/api/cozinha/cardapio/:codigo', (ctx) => {
    exigirCozinha(ctx);

    const codigo = Number(ctx.params.codigo);

    cardapio.remover(codigo);
    imagens.apagarArquivos(codigo);
    delete imagens.indice[codigo];
    store.salvar();
    logger.info('prato removido', { codigo });
    avisarCardapioAtualizado();
    enviarJson(ctx.res, 200, { removido: codigo });
  });

  rotas.put('/api/cozinha/cardapio/:codigo/imagem', async (ctx) => {
    exigirCozinha(ctx);

    const conteudo = await lerCorpoBinario(ctx.req, TAMANHO_MAXIMO_BYTES);
    const url = imagens.salvar(Number(ctx.params.codigo), conteudo);

    eventos.publicar(() => true, 'cardapio', { atualizado: true });
    enviarJson(ctx.res, 200, { imagem: url });
  });

  rotas.delete('/api/cozinha/cardapio/:codigo/imagem', (ctx) => {
    exigirCozinha(ctx);
    imagens.remover(Number(ctx.params.codigo));
    eventos.publicar(() => true, 'cardapio', { atualizado: true });
    enviarJson(ctx.res, 200, { imagem: null });
  });

  rotas.get('/api/cozinha/configuracoes', (ctx) => {
    exigirCozinha(ctx);
    enviarJson(ctx.res, 200, {
      ...configuracoes.obter(),
      enderecoEmUso: enderecoBase(),
      ipsDisponiveis: listarIpsLocais().map((ip) => `http://${ip}:${config.porta}`),
    });
  });

  rotas.put('/api/cozinha/configuracoes', async (ctx) => {
    exigirCozinha(ctx);

    const novas = configuracoes.atualizar(await lerJson(ctx.req));

    avisarConfiguracoesPublicas();
    enviarJson(ctx.res, 200, { ...novas, enderecoEmUso: enderecoBase() });
  });

  rotas.put('/api/cozinha/configuracoes/comanda', async (ctx) => {
    exigirCozinha(ctx);

    const comanda = configuracoes.atualizarComanda(await lerJson(ctx.req));

    // O telefone da loja também aparece no cabeçalho do cardápio.
    avisarConfiguracoesPublicas();
    enviarJson(ctx.res, 200, comanda);
  });

  rotas.put('/api/cozinha/configuracoes/perfil', async (ctx) => {
    exigirCozinha(ctx);

    const perfil = configuracoes.atualizarPerfil(await lerJson(ctx.req));

    avisarConfiguracoesPublicas();
    enviarJson(ctx.res, 200, perfil);
  });

  // Wi-Fi digitado na página de QR Codes, para as placas impressas das mesas.
  rotas.put('/api/cozinha/wifi/placa', async (ctx) => {
    exigirCozinha(ctx);
    enviarJson(ctx.res, 200, configuracoes.atualizarWifiPlaca(await lerJson(ctx.req)));
  });


  // Fotos da loja no topo do cardápio: tipo "capa" ou "perfil".
  rotas.put('/api/cozinha/fotos/:tipo', async (ctx) => {
    exigirCozinha(ctx);
    imagens.validarFotoLoja(ctx.params.tipo);

    const url = imagens.salvarFotoLoja(ctx.params.tipo, await lerCorpoBinario(ctx.req, TAMANHO_MAXIMO_BYTES));

    logger.info('foto da loja trocada', { tipo: ctx.params.tipo });
    avisarConfiguracoesPublicas();
    enviarJson(ctx.res, 200, { url });
  });

  rotas.delete('/api/cozinha/fotos/:tipo', (ctx) => {
    exigirCozinha(ctx);
    imagens.removerFotoLoja(ctx.params.tipo);
    avisarConfiguracoesPublicas();
    enviarJson(ctx.res, 200, { url: null });
  });

  rotas.put('/api/cozinha/senhas', async (ctx) => {
    exigirCozinha(ctx);

    const { senha } = await lerJson(ctx.req);

    auth.alterarSenha(senha);
    logger.info('senha alterada');
    enviarJson(ctx.res, 200, { ok: true });
  });

  // ---------- Páginas ----------

  function servirPagina(req, res, caminho, ip) {
    // A tela de atendimento virou parte do painel: endereço antigo continua funcionando.
    if (caminho === '/atendimento') {
      redirecionar(res, '/painel');

      return;
    }

    const area = AREAS_RESTRITAS.find(
      (item) => caminho === item.prefixo || caminho.startsWith(`${item.prefixo}/`),
    );

    if (area) {
      if (!auth.ipPermitido(ip)) {
        res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Acesso restrito.');

        return;
      }

      const sessao = auth.sessaoDe(req);
      const autorizado = sessao && area.papeis.includes(sessao.papel);

      if (!autorizado) {
        redirecionar(res, `/login?destino=${encodeURIComponent(area.prefixo)}`);

        return;
      }
    }

    const paginas = {
      '/': 'cliente/index.html',
      '/login': 'login/index.html',
      '/cozinha': 'cozinha/index.html',
      '/cozinha/qrcodes': 'cozinha/qrcodes.html',
      '/painel': 'painel/index.html',
    };

    const imagem = /^\/imagens\/(\d+|capa|perfil)$/.exec(caminho);

    if (imagem) {
      const encontrada = imagens.ler(/^\d+$/.test(imagem[1]) ? Number(imagem[1]) : imagem[1]);

      if (!encontrada) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Imagem não encontrada.');

        return;
      }

      // A URL muda a cada troca de foto (?v=), então pode ficar em cache por bastante tempo.
      res.writeHead(200, { 'Content-Type': encontrada.tipo, 'Cache-Control': 'public, max-age=604800' });
      res.end(encontrada.conteudo);

      return;
    }

    const arquivo = /^\/mesa\/\d+$/.test(caminho) ? 'cliente/index.html' : (paginas[caminho] ?? caminho.slice(1));

    if (!servirArquivo(res, config.pastaPublica, arquivo)) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Página não encontrada.');
    }
  }

  // ---------- Servidor ----------

  const servidor = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://local');
    const ip = ipDoCliente(req);
    const contexto = { req, res, ip, query: url.searchParams, params: {} };

    aplicarCabecalhosSeguranca(res);

    try {
      if (!url.pathname.startsWith('/api/')) {
        if (req.method !== 'GET' && req.method !== 'HEAD') {
          throw erros.naoEncontrado();
        }

        servirPagina(req, res, url.pathname, ip);

        return;
      }

      const rota = rotas.encontrar(req.method, url.pathname);

      if (!rota) {
        throw erros.naoEncontrado();
      }

      if (rota.metodoNaoPermitido) {
        enviarJson(res, 405, { codigo: 'METODO_NAO_PERMITIDO', mensagem: 'Método não permitido.' });

        return;
      }

      contexto.params = rota.params;
      await rota.handler(contexto);
    } catch (erro) {
      if (!res.headersSent) {
        enviarErro(res, erro, { metodo: req.method, caminho: url.pathname });
      } else {
        res.end();
      }
    }
  });

  function encerrar() {
    eventos.encerrar();
    store.gravarAgora();
  }

  return { servidor, store, auth, senhasGeradas, enderecoBase, encerrar };
}

module.exports = { criarApp };
