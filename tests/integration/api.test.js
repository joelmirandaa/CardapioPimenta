'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { after, before, describe, it } = require('node:test');

const { criarApp } = require('../../src/app');
const { gerarHashSenha } = require('../../src/shared/auth');

const SENHA_COZINHA = 'cozinha-teste';

function configTeste(extra = {}) {
  return {
    porta: 0,
    host: '127.0.0.1',
    urlPublica: '',
    pastaDados: fs.mkdtempSync(path.join(os.tmpdir(), 'pimenta-api-')),
    pastaPublica: path.resolve(__dirname, '..', '..', 'public'),
    senhaCozinha: SENHA_COZINHA,
    ipsAdmin: [],
    sessaoHoras: 1,
    mesasIniciais: 13,
    ...extra,
  };
}

async function subir(config) {
  const app = criarApp(config);

  await new Promise((resolve) => app.servidor.listen(0, '127.0.0.1', resolve));

  const base = `http://127.0.0.1:${app.servidor.address().port}`;

  return { app, base };
}

async function requisitar(base, caminho, { method = 'GET', corpo, cookie } = {}) {
  const resposta = await fetch(`${base}${caminho}`, {
    method,
    redirect: 'manual',
    headers: {
      ...(corpo === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...(cookie ? { Cookie: cookie } : {}),
    },
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
  });
  const texto = await resposta.text();
  let dados = null;

  try {
    dados = JSON.parse(texto);
  } catch {
    dados = texto;
  }

  return { status: resposta.status, dados, cabecalhos: resposta.headers };
}

let tokenDaMesa;

async function entrar(base, senha) {
  const resposta = await requisitar(base, '/api/sessao', { method: 'POST', corpo: { senha } });

  return resposta.cabecalhos.get('set-cookie')?.split(';')[0];
}

describe('API', () => {
  let app;
  let base;
  let cookieCozinha;
  let mesa1;

  before(async () => {
    ({ app, base } = await subir(configTeste()));
    cookieCozinha = await entrar(base, SENHA_COZINHA);

    const mesas = await requisitar(base, '/api/cozinha/mesas', { cookie: cookieCozinha });

    mesa1 = new URL(mesas.dados[0].url);
    tokenDaMesa = async (numero) =>
      new URL(mesas.dados.find((mesa) => mesa.numero === numero).url).searchParams.get('t');
  });

  after(() => {
    app.encerrar();
    app.servidor.close();
  });

  it('cria as 13 mesas iniciais com QR Code', async () => {
    const mesas = await requisitar(base, '/api/cozinha/mesas', { cookie: cookieCozinha });
    const qr = await requisitar(base, '/api/cozinha/mesas/13/qrcode.svg', { cookie: cookieCozinha });

    assert.equal(mesas.dados.length, 13);
    assert.match(mesas.dados[12].url, /\/mesa\/13\?t=/);
    assert.equal(qr.status, 200);
    assert.match(qr.dados, /<svg/);
  });

  it('gera o QR Code do Wi-Fi da placa só para a cozinha e exige o nome da rede', async () => {
    const corpo = { nome: 'Pimenta Clientes', senha: 'pastel;123' };
    const qr = await requisitar(base, '/api/cozinha/wifi/qrcode', { method: 'POST', corpo, cookie: cookieCozinha });
    const semNome = await requisitar(base, '/api/cozinha/wifi/qrcode', {
      method: 'POST',
      corpo: { nome: '', senha: 'x' },
      cookie: cookieCozinha,
    });
    const semLogin = await requisitar(base, '/api/cozinha/wifi/qrcode', { method: 'POST', corpo });

    assert.equal(qr.status, 200);
    assert.match(qr.dados.svg, /<svg/);
    assert.equal(semNome.status, 400);
    assert.equal(semLogin.status, 401);
  });

  it('RNF-004: bloqueia telas e API administrativas sem login', async () => {
    assert.equal((await requisitar(base, '/api/cozinha/pedidos')).status, 401);
    assert.equal((await requisitar(base, '/api/painel')).status, 401);
    assert.equal((await requisitar(base, '/api/eventos/cozinha')).status, 401);

    const pagina = await requisitar(base, '/cozinha');

    assert.equal(pagina.status, 302);
    assert.equal(pagina.cabecalhos.get('location'), '/login?destino=%2Fcozinha');
  });

  it('RNF-004: uma senha só abre a cozinha e o painel', async () => {
    assert.equal((await requisitar(base, '/api/painel', { cookie: cookieCozinha })).status, 200);
    assert.equal((await requisitar(base, '/api/cozinha/pedidos', { cookie: cookieCozinha })).status, 200);
    assert.equal((await requisitar(base, '/cozinha', { cookie: cookieCozinha })).status, 200);
    assert.equal((await requisitar(base, '/painel', { cookie: cookieCozinha })).status, 200);
  });

  it('RNF-004: trocar a senha derruba todas as sessões e a antiga senha do painel não vale mais', async () => {
    const pastaDados = fs.mkdtempSync(path.join(os.tmpdir(), 'pimenta-senha-'));

    // Banco de antes da senha única, ainda com a senha separada do painel.
    fs.writeFileSync(
      path.join(pastaDados, 'banco.json'),
      JSON.stringify({ senhas: { painel: gerarHashSenha('painel-antiga') } }),
    );

    const outro = await subir(configTeste({ pastaDados }));

    try {
      const sessao = await entrar(outro.base, SENHA_COZINHA);
      const trocar = await requisitar(outro.base, '/api/cozinha/senhas', {
        method: 'PUT',
        corpo: { senha: 'senha-nova-1' },
        cookie: sessao,
      });

      assert.equal(trocar.status, 200);
      assert.equal((await requisitar(outro.base, '/api/painel', { cookie: sessao })).status, 401);
      assert.equal((await entrar(outro.base, SENHA_COZINHA)), undefined);
      assert.equal((await entrar(outro.base, 'painel-antiga')), undefined);
      assert.ok(await entrar(outro.base, 'senha-nova-1'));
    } finally {
      outro.app.encerrar();
      outro.app.servidor.close();
    }
  });

  it('recusa senha errada e envia cookie HttpOnly no login certo', async () => {
    const errada = await requisitar(base, '/api/sessao', { method: 'POST', corpo: { senha: 'xxx' } });
    const certa = await requisitar(base, '/api/sessao', { method: 'POST', corpo: { senha: SENHA_COZINHA } });

    assert.equal(errada.status, 400);
    assert.match(certa.cabecalhos.get('set-cookie'), /HttpOnly; SameSite=Strict/);
  });

  it('RN-001: recusa pedido com token de mesa inválido', async () => {
    const resposta = await requisitar(base, '/api/mesas/1/pedidos?t=token-falso', {
      method: 'POST',
      corpo: { pagamento: 'pix', itens: [{ codigo: 1, quantidade: 1 }] },
    });

    assert.equal(resposta.status, 404);
  });

  it('fluxo completo: pedido → cozinha define tempo → pronto → painel → entregue', async () => {
    const caminhoMesa = `/api/mesas/1/pedidos?t=${mesa1.searchParams.get('t')}`;
    const criado = await requisitar(base, caminhoMesa, {
      method: 'POST',
      corpo: { cliente: 'Ana', pagamento: 'cartao', itens: [{ codigo: 81, quantidade: 1, adicionais: [68] }] },
    });

    assert.equal(criado.status, 201);
    assert.equal(criado.dados.mesa, 1);
    assert.equal(criado.dados.total, 3500);
    assert.equal(criado.dados.status, 'recebido');

    const id = criado.dados.id;
    const cozinha = await requisitar(base, '/api/cozinha/pedidos', { cookie: cookieCozinha });

    assert.ok(cozinha.dados.pedidos.some((pedido) => pedido.id === id));

    const estimado = await requisitar(base, `/api/cozinha/pedidos/${id}/estimativa`, {
      method: 'PATCH',
      cookie: cookieCozinha,
      corpo: { minutos: 20 },
    });

    assert.equal(estimado.dados.status, 'em_espera');

    await requisitar(base, `/api/cozinha/pedidos/${id}/status`, {
      method: 'PATCH',
      cookie: cookieCozinha,
      corpo: { status: 'pronto' },
    });

    const painel = await requisitar(base, '/api/painel', { cookie: cookieCozinha });
    const noPainel = painel.dados.pedidos.find((pedido) => pedido.id === id);

    assert.deepEqual(
      { numero: noPainel.numero, mesa: noPainel.mesa, cliente: noPainel.cliente, status: noPainel.status },
      { numero: criado.dados.numero, mesa: 1, cliente: 'Ana', status: 'pronto' },
    );
    assert.equal(noPainel.itens, undefined, 'o painel não expõe itens nem valores');

    const daMesa = await requisitar(base, caminhoMesa);

    assert.equal(daMesa.dados[0].status, 'pronto');
  });

  it('RF-010 / RF-006: painel mostra o pedido novo assim que chega, e a cozinha pode somar tempo', async () => {
    const caminhoMesa = `/api/mesas/1/pedidos?t=${mesa1.searchParams.get('t')}`;
    const criado = await requisitar(base, caminhoMesa, {
      method: 'POST',
      corpo: { pagamento: 'pix', itens: [{ codigo: 3, quantidade: 1 }] },
    });
    const id = criado.dados.id;
    const noPainel = async () =>
      (await requisitar(base, '/api/painel', { cookie: cookieCozinha })).dados.pedidos.find((pedido) => pedido.id === id);

    assert.equal((await noPainel()).status, 'recebido');

    const estimado = await requisitar(base, `/api/cozinha/pedidos/${id}/estimativa`, {
      method: 'PATCH',
      cookie: cookieCozinha,
      corpo: { minutos: 10 },
    });
    const somado = await requisitar(base, `/api/cozinha/pedidos/${id}/tempo-extra`, {
      method: 'PATCH',
      cookie: cookieCozinha,
      corpo: { minutos: 5 },
    });
    const diferencaMin = (Date.parse(somado.dados.prazoEm) - Date.parse(estimado.dados.prazoEm)) / 60000;

    assert.equal((await noPainel()).status, 'em_espera');
    assert.ok(Math.abs(diferencaMin - 5) < 0.1, `prazo deveria andar 5 min, andou ${diferencaMin}`);

    const invalido = await requisitar(base, `/api/cozinha/pedidos/${id}/tempo-extra`, {
      method: 'PATCH',
      cookie: cookieCozinha,
      corpo: { minutos: 0 },
    });

    assert.equal(invalido.status, 400);
  });

  it('RF-018: cozinha cria e edita pratos, e o pedido usa o preço novo', async () => {
    const criar = (cookie, corpo) => requisitar(base, '/api/cozinha/cardapio', { method: 'POST', cookie, corpo });

    assert.equal((await criar(undefined, { grupo: 'frango', nome: 'Teste', preco: 1000 })).status, 401);
    assert.equal((await criar(cookieCozinha, { grupo: 'nao-existe', nome: 'Teste', preco: 1000 })).status, 400);
    assert.equal((await criar(cookieCozinha, { grupo: 'frango', nome: 'Teste', preco: -5 })).status, 400);

    const novo = await criar(cookieCozinha, {
      grupo: 'frango',
      nome: 'Frango com bacon',
      preco: 2100,
      ingredientes: 'frango, bacon',
    });

    assert.equal(novo.status, 201);
    assert.equal(novo.dados.tipo, 'pastel');
    assert.deepEqual(novo.dados.ingredientes, ['frango', 'bacon']);
    assert.ok(novo.dados.codigo > 89);

    await requisitar(base, '/api/cozinha/cardapio/1', { method: 'PATCH', cookie: cookieCozinha, corpo: { preco: 1700 } });

    const cardapio = await requisitar(base, '/api/cardapio');
    const itens = cardapio.dados.grupos.flatMap((grupo) => grupo.itens);

    assert.equal(itens.find((item) => item.codigo === 1).preco, 1700);
    assert.equal(itens.find((item) => item.codigo === novo.dados.codigo).grupo, 'frango');

    const pedido = await requisitar(base, `/api/mesas/2/pedidos?t=${await tokenDaMesa(2)}`, {
      method: 'POST',
      corpo: {
        pagamento: 'pix',
        itens: [
          { codigo: 1, quantidade: 1 },
          { codigo: novo.dados.codigo, quantidade: 1, adicionais: [68] },
        ],
      },
    });

    assert.equal(pedido.status, 201);
    assert.equal(pedido.dados.total, 1700 + 2100 + 700);

    const removerOriginal = await requisitar(base, '/api/cozinha/cardapio/1', { method: 'DELETE', cookie: cookieCozinha });
    const removerNovo = await requisitar(base, `/api/cozinha/cardapio/${novo.dados.codigo}`, {
      method: 'DELETE',
      cookie: cookieCozinha,
    });

    assert.equal(removerOriginal.status, 409);
    assert.equal(removerNovo.status, 200);
  });

  it('RF-028: relatório do dia só para a cozinha, salvo por dia e baixado como planilha', async () => {
    assert.equal((await requisitar(base, '/api/cozinha/relatorios', { method: 'POST' })).status, 401);

    const gerado = await requisitar(base, '/api/cozinha/relatorios', { method: 'POST', cookie: cookieCozinha });

    assert.equal(gerado.status, 201);
    assert.ok(gerado.dados.porPagamento.pix && gerado.dados.porPagamento.cartao && gerado.dados.porPagamento.especie);

    const lista = await requisitar(base, '/api/cozinha/relatorios', { cookie: cookieCozinha });

    assert.deepEqual(lista.dados.map((relatorio) => relatorio.data), [gerado.dados.data]);

    const planilha = await requisitar(base, `/api/cozinha/relatorios/${gerado.dados.data}/planilha`, {
      cookie: cookieCozinha,
    });

    assert.equal(planilha.status, 200);
    assert.match(planilha.cabecalhos.get('content-type'), /text\/csv/);
    assert.match(planilha.cabecalhos.get('content-disposition'), /attachment; filename="relatorio-\d{4}-\d{2}-\d{2}\.csv"/);
    assert.match(planilha.dados, /Total;\d+;/);
    assert.equal((await requisitar(base, '/api/cozinha/relatorios/2000-01-01', { cookie: cookieCozinha })).status, 404);
  });

  it('RF-027: cozinha cria categoria, adiciona prato nela e só remove categoria vazia', async () => {
    const criar = (cookie, corpo) => requisitar(base, '/api/cozinha/categorias', { method: 'POST', cookie, corpo });
    const remover = (id) => requisitar(base, `/api/cozinha/categorias/${id}`, { method: 'DELETE', cookie: cookieCozinha });

    assert.equal((await criar(undefined, { nome: 'Porções', tipo: 'outro' })).status, 401);
    assert.equal((await criar(cookieCozinha, { nome: 'P', tipo: 'outro' })).status, 400);
    assert.equal((await criar(cookieCozinha, { nome: 'Porções', tipo: 'nao-existe' })).status, 400);
    assert.equal((await criar(cookieCozinha, { nome: 'frango', tipo: 'pastel' })).status, 409);

    const categoria = await criar(cookieCozinha, { nome: 'Porções & Petiscos', tipo: 'outro' });

    assert.equal(categoria.status, 201);
    assert.equal(categoria.dados.id, 'porcoes-petiscos');
    assert.equal((await criar(cookieCozinha, { nome: 'porcoes petiscos', tipo: 'outro' })).status, 409);

    const prato = await requisitar(base, '/api/cozinha/cardapio', {
      method: 'POST',
      cookie: cookieCozinha,
      corpo: { grupo: 'porcoes-petiscos', nome: 'Batata frita', preco: 2500 },
    });

    assert.equal(prato.status, 201);
    assert.equal(prato.dados.tipo, 'outro');

    const grupos = (await requisitar(base, '/api/cardapio')).dados.grupos;
    const posicao = grupos.findIndex((grupo) => grupo.id === 'porcoes-petiscos');

    assert.equal(grupos[posicao].itens[0].codigo, prato.dados.codigo);
    assert.equal(grupos[posicao + 1].id, 'adicionais');

    assert.equal((await remover('frango')).status, 409);
    assert.equal((await remover('porcoes-petiscos')).status, 409);

    await requisitar(base, `/api/cozinha/cardapio/${prato.dados.codigo}`, { method: 'DELETE', cookie: cookieCozinha });

    assert.equal((await remover('porcoes-petiscos')).status, 200);
  });

  it('RF-007 / RN-008: chamado de garçom é único por mesa e pode ser atendido pelo painel', async () => {
    const caminho = `/api/mesas/1/chamados?t=${mesa1.searchParams.get('t')}`;
    const primeiro = await requisitar(base, caminho, { method: 'POST' });
    const segundo = await requisitar(base, caminho, { method: 'POST' });

    assert.equal(primeiro.status, 201);
    assert.equal(segundo.status, 200);
    assert.equal(segundo.dados.id, primeiro.dados.id);

    const atendido = await requisitar(base, `/api/chamados/${primeiro.dados.id}/atender`, {
      method: 'PATCH',
      cookie: cookieCozinha,
    });

    assert.equal(atendido.dados.status, 'atendido');
  });

  it('novo QR Code invalida o anterior', async () => {
    const mesa = await requisitar(base, '/api/cozinha/mesas', { method: 'POST', cookie: cookieCozinha, corpo: {} });
    const tokenAntigo = new URL(mesa.dados.url).searchParams.get('t');

    assert.equal(mesa.dados.numero, 14);
    await requisitar(base, '/api/cozinha/mesas/14/novo-qrcode', { method: 'POST', cookie: cookieCozinha });
    assert.equal((await requisitar(base, `/api/mesas/14?t=${tokenAntigo}`)).status, 404);
  });

  it('RF-022: cozinha envia foto do item, cardápio mostra e painel não pode enviar', async () => {
    // PNG mínimo válido (1x1).
    const png = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==',
      'base64',
    );
    const enviar = (cookie, corpo) =>
      fetch(`${base}/api/cozinha/cardapio/1/imagem`, { method: 'PUT', headers: { Cookie: cookie }, body: corpo });

    assert.equal((await enviar('', png)).status, 401);
    assert.equal((await enviar(cookieCozinha, Buffer.from('não é imagem'))).status, 400);

    const enviada = await enviar(cookieCozinha, png);
    const { imagem } = await enviada.json();

    assert.equal(enviada.status, 200);
    assert.match(imagem, /^\/imagens\/1\?v=\d+$/);

    const cardapio = await requisitar(base, '/api/cardapio');
    const item = cardapio.dados.grupos.flatMap((grupo) => grupo.itens).find((outro) => outro.codigo === 1);
    const arquivo = await fetch(`${base}${imagem}`);

    assert.equal(item.imagem, imagem);
    assert.equal(arquivo.headers.get('content-type'), 'image/png');

    await requisitar(base, '/api/cozinha/cardapio/1/imagem', { method: 'DELETE', cookie: cookieCozinha });
    assert.equal((await fetch(`${base}/imagens/1`)).status, 404);
  });

  it('RF-023: painel mostra as mesas, pedido ocupa a mesa e garçom libera', async () => {
    const situacaoDa12 = async () =>
      (await requisitar(base, '/api/painel', { cookie: cookieCozinha })).dados.mesas.find((m) => m.numero === 12);
    const alterar = (corpo, cookie = cookieCozinha) =>
      requisitar(base, '/api/painel/mesas/12', { method: 'PATCH', corpo, cookie });

    assert.equal(
      (await requisitar(base, '/api/painel/mesas/12', { method: 'PATCH', corpo: { situacao: 'ocupada' } })).status,
      401,
    );

    // A antiga tela /atendimento virou parte do painel.
    const antiga = await requisitar(base, '/atendimento');

    assert.equal(antiga.status, 302);
    assert.equal(antiga.cabecalhos.get('location'), '/painel');
    assert.deepEqual(await situacaoDa12(), { numero: 12, situacao: 'livre', desde: null });

    // RN-013: pedido numa mesa livre deixa a mesa ocupada (vermelha).
    await requisitar(base, `/api/mesas/12/pedidos?t=${await tokenDaMesa(12)}`, {
      method: 'POST',
      corpo: { pagamento: 'pix', itens: [{ codigo: 1, quantidade: 1 }] },
    });
    assert.equal((await situacaoDa12()).situacao, 'ocupada');
    assert.equal((await alterar({ situacao: 'sumida' })).status, 400);
    assert.equal((await alterar({})).status, 400);

    const liberada = await alterar({ situacao: 'livre' }, cookieCozinha);

    assert.equal(liberada.status, 200);
    assert.deepEqual(Object.keys(liberada.dados).sort(), ['desde', 'numero', 'situacao']);
    assert.equal(liberada.dados.situacao, 'livre');
    assert.equal((await requisitar(base, '/api/painel/mesas/999', {
      method: 'PATCH', corpo: { situacao: 'ocupada' }, cookie: cookieCozinha,
    })).status, 404);
  });

  it('RF-023: chamado de garçom aparece nas mesas do painel e sai ao marcar Atendido', async () => {
    const chamado = await requisitar(base, `/api/mesas/11/chamados?t=${await tokenDaMesa(11)}`, { method: 'POST' });
    const abertos = async () => (await requisitar(base, '/api/painel', { cookie: cookieCozinha })).dados.chamados;

    assert.ok((await abertos()).some((item) => item.mesa === 11));

    await requisitar(base, `/api/chamados/${chamado.dados.id}/atender`, { method: 'PATCH', cookie: cookieCozinha });
    assert.equal((await abertos()).some((item) => item.mesa === 11), false);
  });

  it('RF-024: cozinha configura a comanda e a impressão traz as taxas sem mudar o total do cliente', async () => {
    const salvar = (corpo, cookie = cookieCozinha) =>
      requisitar(base, '/api/cozinha/configuracoes/comanda', { method: 'PUT', corpo, cookie });

    assert.equal((await salvar({ rodape: 'x' }, null)).status, 401);
    assert.equal((await salvar({ taxaServico: { ativa: true, percentual: 80 } })).status, 400);
    assert.equal((await salvar({ loja: { cnpj: 'x'.repeat(21) } })).status, 400);

    const salva = await salvar({
      taxaServico: { ativa: true, percentual: 10 },
      taxaCartao: { ativa: true, percentual: 4.99 },
      loja: { endereco: 'Rua 23 de Novembro', telefone: '(91) 98187-4332' },
      rodape: 'Obrigado, volte sempre!',
    });

    assert.equal(salva.status, 200);
    assert.equal(salva.dados.descontoPix.ativo, false);
    assert.equal(
      (await requisitar(base, '/api/cozinha/configuracoes', { cookie: cookieCozinha })).dados.comanda.rodape,
      'Obrigado, volte sempre!',
    );

    const criado = await requisitar(base, `/api/mesas/10/pedidos?t=${await tokenDaMesa(10)}`, {
      method: 'POST',
      corpo: { pagamento: 'cartao', itens: [{ codigo: 1, quantidade: 2 }] },
    });
    const lista = await requisitar(base, '/api/cozinha/pedidos', { cookie: cookieCozinha });
    const pedido = lista.dados.pedidos.find((item) => item.mesa === 10);
    const impressa = await requisitar(base, `/api/cozinha/pedidos/${pedido.id}/comanda`, { cookie: cookieCozinha });

    // O cliente continua vendo só o valor dos itens (RN-003).
    assert.equal(criado.dados.total, pedido.total);
    assert.equal(impressa.dados.subtotal, pedido.total);
    assert.equal(impressa.dados.linhas.length, 2);
    assert.ok(impressa.dados.total > pedido.total);
    assert.equal(impressa.dados.loja.endereco, 'Rua 23 de Novembro');
    assert.equal(impressa.dados.rodape, 'Obrigado, volte sempre!');
    assert.equal(
      (await requisitar(base, '/api/cozinha/pedidos/nao-existe/comanda', { cookie: cookieCozinha })).status,
      404,
    );
  });

  it('RF-025: cozinha configura Instagram e avaliação, e o cardápio mostra com o telefone da comanda', async () => {
    const salvar = (corpo, cookie = cookieCozinha) =>
      requisitar(base, '/api/cozinha/configuracoes/perfil', { method: 'PUT', corpo, cookie });

    assert.equal((await salvar({ linkAvaliacao: '' }, null)).status, 401);
    assert.equal((await salvar({ linkAvaliacao: 'http://g.page/r/abc/review' })).status, 400);
    assert.equal((await salvar({ linkAvaliacao: 'não é link' })).status, 400);
    assert.equal((await salvar({ linkInstagram: 'https://exemplo.com/pimenta' })).status, 400);
    assert.equal((await salvar({ linkInstagram: 'http://www.instagram.com/pasteldopimenta/' })).status, 400);

    const salvo = await salvar({
      linkInstagram: 'https://www.instagram.com/pasteldopimenta/',
      linkAvaliacao: 'https://g.page/r/abc/review',
    });

    assert.equal(salvo.status, 200);
    await requisitar(base, '/api/cozinha/configuracoes/comanda', {
      method: 'PUT',
      corpo: { loja: { telefone: '(91) 98187-4332' } },
      cookie: cookieCozinha,
    });

    const { perfil } = (await requisitar(base, '/api/cardapio')).dados.configuracoes;

    assert.deepEqual(perfil, {
      telefone: '(91) 98187-4332',
      linkInstagram: 'https://www.instagram.com/pasteldopimenta/',
      linkAvaliacao: 'https://g.page/r/abc/review',
      capa: null,
      foto: null,
    });

    // Wi-Fi das placas (página de QR Codes): fica com a cozinha e não vai para o cardápio.
    const placa = (corpo) => requisitar(base, '/api/cozinha/wifi/placa', { method: 'PUT', corpo, cookie: cookieCozinha });

    assert.equal((await placa({ nome: 'x'.repeat(33) })).status, 400);
    assert.equal((await placa({ nome: 'Pimenta Mesas', senha: 'AbC123' })).status, 200);
    assert.deepEqual(
      (await requisitar(base, '/api/cozinha/configuracoes', { cookie: cookieCozinha })).dados.perfil.wifiPlaca,
      { nome: 'Pimenta Mesas', senha: 'AbC123' },
    );
    assert.equal(JSON.stringify((await requisitar(base, '/api/cardapio')).dados).includes('AbC123'), false);

    const contato = await requisitar(base, '/api/contato.vcf');

    assert.equal(contato.status, 200);
    assert.match(contato.cabecalhos.get('content-type'), /^text\/vcard/);
    assert.match(contato.cabecalhos.get('content-disposition'), /^inline/);
    assert.match(contato.dados, /FN:Pastel do Pimenta/);
    assert.match(contato.dados, /TEL;TYPE=CELL:\+5591981874332/);
  });

  it('RF-025: cozinha troca e tira a foto de capa e a foto de perfil do cardápio', async () => {
    const png = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==',
      'base64',
    );
    const enviar = (tipo, cookie, corpo) =>
      fetch(`${base}/api/cozinha/fotos/${tipo}`, { method: 'PUT', headers: { Cookie: cookie }, body: corpo });
    const perfilAtual = async () => (await requisitar(base, '/api/cardapio')).dados.configuracoes.perfil;

    assert.equal((await enviar('capa', '', png)).status, 401);
    assert.equal((await enviar('capa', cookieCozinha, Buffer.from('não é imagem'))).status, 400);
    assert.equal((await enviar('outra', cookieCozinha, png)).status, 404);

    for (const [tipo, campo] of [['capa', 'capa'], ['perfil', 'foto']]) {
      const enviada = await enviar(tipo, cookieCozinha, png);
      const { url } = await enviada.json();

      assert.equal(enviada.status, 200);
      assert.match(url, new RegExp(`^/imagens/${tipo}\\?v=\\d+$`));
      assert.equal((await perfilAtual())[campo], url);

      const arquivo = await fetch(`${base}${url}`);

      assert.equal(arquivo.status, 200);
      assert.equal(arquivo.headers.get('content-type'), 'image/png');

      await requisitar(base, `/api/cozinha/fotos/${tipo}`, { method: 'DELETE', cookie: cookieCozinha });
      assert.equal((await perfilAtual())[campo], null);
      assert.equal((await fetch(`${base}/imagens/${tipo}`)).status, 404);
    }
  });

  it('serve as páginas públicas com cabeçalhos de segurança e impede sair da pasta pública', async () => {
    const pagina = await requisitar(base, '/mesa/1');
    const fuga = await requisitar(base, '/..%2f..%2fpackage.json');

    assert.equal(pagina.status, 200);
    assert.match(pagina.cabecalhos.get('content-security-policy'), /default-src 'self'/);
    assert.equal(fuga.status, 404);
  });
});

describe('API com ADMIN_IPS', () => {
  it('RNF-005: recusa as áreas administrativas para IP fora da lista', async () => {
    const { app, base } = await subir(configTeste({ ipsAdmin: ['10.0.0.99'] }));

    // O teste conecta por 127.0.0.1, que é sempre permitido; simulamos um IP externo pela checagem direta.
    assert.equal(app.auth.ipPermitido('192.168.0.50'), false);
    assert.equal(app.auth.ipPermitido('10.0.0.99'), true);
    assert.equal(app.auth.ipPermitido('127.0.0.1'), true);
    assert.equal((await requisitar(base, '/api/cozinha/pedidos')).status, 401);

    app.encerrar();
    app.servidor.close();
  });
});
