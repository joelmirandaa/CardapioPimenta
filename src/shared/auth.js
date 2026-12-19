'use strict';

const crypto = require('node:crypto');

const { erros } = require('./erros');
const { ehLocalhost } = require('./rede');

const NOME_COOKIE = 'pimenta_sessao';
const MAX_TENTATIVAS_LOGIN = 5;
const JANELA_TENTATIVAS_MS = 5 * 60 * 1000;
const TAMANHO_MINIMO_SENHA = 6;

/** Papéis: "cozinha" administra tudo; "painel" só exibe a tela de pedidos prontos e chamados. */
const PAPEIS = ['cozinha', 'painel'];

function gerarHashSenha(senha) {
  const sal = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(senha, sal, 64).toString('hex');

  return { sal, hash };
}

function conferirSenha(senha, registro) {
  if (!registro?.sal || !registro?.hash || typeof senha !== 'string') {
    return false;
  }

  const esperado = Buffer.from(registro.hash, 'hex');
  const calculado = crypto.scryptSync(senha, registro.sal, 64);

  return esperado.length === calculado.length && crypto.timingSafeEqual(esperado, calculado);
}

function gerarSenhaAleatoria() {
  // Sem caracteres ambíguos (0/O, 1/l) para facilitar a digitação no tablet da cozinha.
  const alfabeto = 'abcdefghjkmnpqrstuvwxyz23456789';
  const bytes = crypto.randomBytes(8);

  return Array.from(bytes, (byte) => alfabeto[byte % alfabeto.length]).join('');
}

function lerCookies(req) {
  const cookies = {};

  for (const parte of (req.headers.cookie ?? '').split(';')) {
    const [chave, ...resto] = parte.trim().split('=');

    if (chave) {
      cookies[chave] = decodeURIComponent(resto.join('='));
    }
  }

  return cookies;
}

/**
 * Sessões em memória (reiniciar o app exige novo login), limite de tentativas de login por IP
 * e restrição opcional de IPs para as áreas administrativas (RNF-004, RNF-005).
 */
class Autenticacao {
  constructor({ store, sessaoHoras, ipsAdmin }) {
    this.store = store;
    this.duracaoSessaoMs = sessaoHoras * 60 * 60 * 1000;
    this.ipsAdmin = ipsAdmin;
    this.sessoes = new Map();
    this.tentativas = new Map();
  }

  /** Garante que cada papel tem senha. Retorna as senhas geradas agora (para mostrar uma única vez no console). */
  prepararSenhas({ senhaCozinha, senhaPainel }) {
    const geradas = {};
    const senhas = this.store.estado.senhas;
    const definidasNoAmbiente = { cozinha: senhaCozinha, painel: senhaPainel };

    for (const papel of PAPEIS) {
      if (definidasNoAmbiente[papel]) {
        senhas[papel] = gerarHashSenha(definidasNoAmbiente[papel]);
      } else if (!senhas[papel]) {
        geradas[papel] = gerarSenhaAleatoria();
        senhas[papel] = gerarHashSenha(geradas[papel]);
      }
    }

    this.store.salvar();

    return geradas;
  }

  redefinirSenhas() {
    const geradas = {};

    for (const papel of PAPEIS) {
      geradas[papel] = gerarSenhaAleatoria();
      this.store.estado.senhas[papel] = gerarHashSenha(geradas[papel]);
    }

    this.store.gravarAgora();

    return geradas;
  }

  alterarSenha(papel, novaSenha) {
    if (!PAPEIS.includes(papel)) {
      throw erros.entradaInvalida('Papel inválido.');
    }

    if (typeof novaSenha !== 'string' || novaSenha.length < TAMANHO_MINIMO_SENHA || novaSenha.length > 64) {
      throw erros.entradaInvalida(`A senha deve ter entre ${TAMANHO_MINIMO_SENHA} e 64 caracteres.`);
    }

    this.store.estado.senhas[papel] = gerarHashSenha(novaSenha);
    this.store.salvar();

    // Derruba as sessões do papel alterado, exceto a cozinha que fez a troca continuar logada em outro papel.
    for (const [token, sessao] of this.sessoes) {
      if (sessao.papel === papel) {
        this.sessoes.delete(token);
      }
    }
  }

  ipPermitido(ip) {
    return this.ipsAdmin.length === 0 || ehLocalhost(ip) || this.ipsAdmin.includes(ip);
  }

  registrarTentativa(ip) {
    const agora = Date.now();
    const registro = this.tentativas.get(ip);

    if (!registro || agora - registro.inicio > JANELA_TENTATIVAS_MS) {
      this.tentativas.set(ip, { inicio: agora, quantidade: 1 });

      return;
    }

    registro.quantidade += 1;
  }

  bloqueado(ip) {
    const registro = this.tentativas.get(ip);

    return Boolean(
      registro && Date.now() - registro.inicio <= JANELA_TENTATIVAS_MS && registro.quantidade >= MAX_TENTATIVAS_LOGIN,
    );
  }

  /** Confere a senha contra os papéis e abre a sessão do papel encontrado. */
  entrar(ip, senha) {
    if (!this.ipPermitido(ip)) {
      throw erros.semPermissao();
    }

    if (this.bloqueado(ip)) {
      throw erros.muitasTentativas('Muitas tentativas. Aguarde 5 minutos e tente novamente.');
    }

    const papel = PAPEIS.find((item) => conferirSenha(senha, this.store.estado.senhas[item]));

    if (!papel) {
      this.registrarTentativa(ip);
      throw erros.entradaInvalida('Senha incorreta.');
    }

    this.tentativas.delete(ip);

    const token = crypto.randomBytes(32).toString('hex');

    this.sessoes.set(token, { papel, expiraEm: Date.now() + this.duracaoSessaoMs });

    return { token, papel };
  }

  sair(req) {
    this.sessoes.delete(lerCookies(req)[NOME_COOKIE]);
  }

  /** Retorna a sessão válida da requisição, ou null. */
  sessaoDe(req) {
    const token = lerCookies(req)[NOME_COOKIE];
    const sessao = token ? this.sessoes.get(token) : null;

    if (!sessao) {
      return null;
    }

    if (sessao.expiraEm < Date.now()) {
      this.sessoes.delete(token);

      return null;
    }

    return sessao;
  }

  /** Exige sessão de um dos papéis informados e IP autorizado. A cozinha pode tudo o que o painel pode. */
  exigir(req, ip, papeisAceitos) {
    if (!this.ipPermitido(ip)) {
      throw erros.semPermissao();
    }

    const sessao = this.sessaoDe(req);

    if (!sessao) {
      throw erros.naoAutenticado();
    }

    if (sessao.papel !== 'cozinha' && !papeisAceitos.includes(sessao.papel)) {
      throw erros.semPermissao();
    }

    return sessao;
  }

  cabecalhoCookie(token) {
    const maxAge = Math.floor(this.duracaoSessaoMs / 1000);

    return `${NOME_COOKIE}=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${maxAge}`;
  }

  cabecalhoCookieSaida() {
    return `${NOME_COOKIE}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0`;
  }
}

module.exports = { Autenticacao, PAPEIS, gerarHashSenha, conferirSenha };
