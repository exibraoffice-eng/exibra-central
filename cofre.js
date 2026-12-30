// Exibra Central - cofre criptografado com usuários e departamentos (formato 2)
//
// Os dados ficam divididos em ÁREAS, cada uma com sua própria chave AES-256:
//   geral       -> dados da igreja, escala, agenda, programação do culto, artes, registro LGPD (todos os usuários)
//   secretaria  -> membros, visitantes, documentos, Escola Bíblica, discipulado, atas
//   financeiro  -> lançamentos e fechamentos de caixa
//   patrimonio  -> bens da igreja
// Cada usuário tem um par de chaves (ECDH P-256). A chave privada dele fica cifrada pela senha dele;
// as chaves das áreas que ele pode ver ficam cifradas para a chave pública dele. Assim, quem não tem
// acesso ao financeiro não consegue decifrar o financeiro, nem mexendo no arquivo.
// As permissões de cada usuário são assinadas (ECDSA) pela chave do administrador: se alguém alterar o
// arquivo para se dar mais permissões, a assinatura não confere e a entrada é recusada.
(function () {
  "use strict";
  window.NovoCofre = function () {
  var ITER = 310000, ITER_REC = 210000;
  var sub = window.crypto && window.crypto.subtle;
  var te = new TextEncoder(), td = new TextDecoder();
  var AREAS = ["geral", "secretaria", "financeiro", "patrimonio", "rede"];

  function b64(buf) { var b = new Uint8Array(buf), s = "", n = 0x8000; for (var i = 0; i < b.length; i += n) s += String.fromCharCode.apply(null, b.subarray(i, i + n)); return btoa(s); }
  function deB64(s) { var bin = atob(s), b = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i); return b; }
  function aleatorio(n) { return window.crypto.getRandomValues(new Uint8Array(n)); }
  async function derivar(segredo, sal, iter) {
    var base = await sub.importKey("raw", te.encode(segredo), "PBKDF2", false, ["deriveKey"]);
    return sub.deriveKey({ name: "PBKDF2", salt: sal, iterations: iter, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  }
  async function cifrar(chave, bytes) { var iv = aleatorio(12); return { iv: b64(iv), ct: b64(await sub.encrypt({ name: "AES-GCM", iv: iv }, chave, bytes)) }; }
  async function decifrar(chave, p) { return new Uint8Array(await sub.decrypt({ name: "AES-GCM", iv: deB64(p.iv) }, chave, deB64(p.ct))); }
  function aes(bruta) { return sub.importKey("raw", bruta, "AES-GCM", false, ["encrypt", "decrypt"]); }

  // ---- ECDH: cifrar um segredo para a chave pública de um usuário
  var ECDH = { name: "ECDH", namedCurve: "P-256" }, ECDSA = { name: "ECDSA", namedCurve: "P-256" };
  async function paraPublica(pubJwk, bytes) {
    var pub = await sub.importKey("jwk", pubJwk, ECDH, false, []);
    var ef = await sub.generateKey(ECDH, true, ["deriveKey"]);
    var k = await sub.deriveKey({ name: "ECDH", public: pub }, ef.privateKey, { name: "AES-GCM", length: 256 }, false, ["encrypt"]);
    var c = await cifrar(k, bytes); c.epk = await sub.exportKey("jwk", ef.publicKey); return c;
  }
  async function comPrivada(priv, pacote) {
    var epk = await sub.importKey("jwk", pacote.epk, ECDH, false, []);
    var k = await sub.deriveKey({ name: "ECDH", public: epk }, priv, { name: "AES-GCM", length: 256 }, false, ["decrypt"]);
    return decifrar(k, pacote);
  }

  // ---- chave de recuperação legível
  var ALFA = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  function novaChaveRecuperacao() { var b = aleatorio(30), s = ""; for (var i = 0; i < 30; i++) { s += ALFA[b[i] % 32]; if (i % 5 === 4 && i < 29) s += "-"; } return s; }
  function normRec(s) { return String(s || "").toUpperCase().replace(/[^A-Z0-9]/g, ""); }

  // ---- permissões
  var MODULOS = ["membros", "aniversariantes", "documentos", "escala", "culto", "agenda", "visitantes", "ebd", "discipulado", "atas", "financeiro", "patrimonio", "contatos", "artes", "rede"];
  // aniversariantes, escala e programação do culto usam só o diretório (nome, dia/mês do aniversário e ministérios), que fica na área geral
  var AREA_DO_MODULO = { membros: "secretaria", documentos: "secretaria", visitantes: "secretaria", ebd: "secretaria",
    discipulado: "secretaria", atas: "secretaria", contatos: "secretaria", financeiro: "financeiro", patrimonio: "patrimonio", rede: "rede" };
  function areasDe(usuario) {
    if (usuario.admin) return AREAS.slice();
    var r = ["geral"];
    MODULOS.forEach(function (m) { var a = AREA_DO_MODULO[m]; if (a && usuario.perms[m] && usuario.perms[m] !== "nenhum" && r.indexOf(a) < 0) r.push(a); });
    return r;
  }
  function textoAssinado(u) { return JSON.stringify({ id: u.id, nome: u.nome, admin: !!u.admin, perms: u.perms, pub: u.pub }); }

  // ---- estado em memória (some ao bloquear)
  var arquivo = null, sessao = null, outrosArquivos = []; // sessao: { usuario, chaves:{area: Uint8Array}, aesK:{area: CryptoKey}, assinatura: CryptoKey|null }

  async function abrirSessao(u, priv) {
    var chaves = {}, aesK = {}, permitidas = areasDe(u);
    for (var a in u.chaves) {
      if (permitidas.indexOf(a) < 0) continue;   // só abre as áreas que as permissões assinadas permitem
      try { chaves[a] = await comPrivada(priv, u.chaves[a]); }
      catch (e) { throw new Error("As chaves deste usuário não conferem (arquivo alterado). Peça ao administrador para salvar o usuário de novo."); }
      aesK[a] = await aes(chaves[a]);
    }
    var assinatura = null;
    if (u.admin && u.chaveAssinatura) {
      var jwk = JSON.parse(td.decode(await comPrivada(priv, u.chaveAssinatura)));
      assinatura = await sub.importKey("jwk", jwk, ECDSA, false, ["sign"]);
    }
    sessao = { usuario: u, chaves: chaves, aesK: aesK, assinatura: assinatura, privUsuario: priv };
    if (outrosArquivos.length) {
      arquivo = juntarMetadados(arquivo, outrosArquivos);
      var atual = arquivo.usuarios.find(function (x) { return x.id === u.id; }); if (atual) sessao.usuario = atual;   // o mesmo objeto que vai para o arquivo
    }
  }
  async function conferirAssinatura(u) {
    var pub = await sub.importKey("jwk", arquivo.pubAssinatura, ECDSA, false, ["verify"]);
    return sub.verify({ name: "ECDSA", hash: "SHA-256" }, pub, deB64(u.assin), te.encode(textoAssinado(u)));
  }
  async function assinar(u) {
    if (!sessao || !sessao.assinatura) throw new Error("Só o administrador pode alterar usuários.");
    u.assin = b64(await sub.sign({ name: "ECDSA", hash: "SHA-256" }, sessao.assinatura, te.encode(textoAssinado(u))));
  }
  // cria (ou recria) o par de chaves do usuário com a senha e entrega as chaves das áreas permitidas
  async function montarUsuario(u, senha, chavesTodas, jwkAssinatura) {
    var par = await sub.generateKey(ECDH, true, ["deriveKey"]);
    u.pub = await sub.exportKey("jwk", par.publicKey);
    var sal = aleatorio(16);
    u.kdf = { sal: b64(sal), iter: ITER };
    u.privCifrada = await cifrar(await derivar(senha, sal, ITER), te.encode(JSON.stringify(await sub.exportKey("jwk", par.privateKey))));
    await entregarChaves(u, chavesTodas, jwkAssinatura);
    u.alteradoEm = agora();
    return par.privateKey;
  }
  async function entregarChaves(u, chavesTodas, jwkAssinatura) {
    u.chaves = {};
    var areas = areasDe(u);
    for (var i = 0; i < areas.length; i++) if (chavesTodas[areas[i]]) u.chaves[areas[i]] = await paraPublica(u.pub, chavesTodas[areas[i]]);
    if (u.admin && jwkAssinatura) u.chaveAssinatura = await paraPublica(u.pub, te.encode(JSON.stringify(jwkAssinatura)));
    else delete u.chaveAssinatura;
    u.alteradoEm = agora();
  }
  function agora() { return new Date().toISOString(); }
  function maisNovo(a, b) { return String(a || "") > String(b || ""); }
  // junta os carimbos de alteração (_rede) de duas partes: fica o mais recente de cada item
  function juntarCarimbos(alvo, de) {
    if (!de) return alvo;
    alvo = alvo || { m: {}, apagados: {} }; alvo.m = alvo.m || {}; alvo.apagados = alvo.apagados || {};
    Object.keys(de.m || {}).forEach(function (k) { if (maisNovo(de.m[k], alvo.m[k])) alvo.m[k] = de.m[k]; });
    Object.keys(de.apagados || {}).forEach(function (c) {
      var d = alvo.apagados[c] = alvo.apagados[c] || {};
      Object.keys(de.apagados[c]).forEach(function (id) { if (maisNovo(de.apagados[c][id], d[id])) d[id] = de.apagados[c][id]; });
    });
    return alvo;
  }
  async function decifrarParticoes(arq) {
    var r = {};
    for (var a in sessao.aesK) {
      var p = arq.particoes && arq.particoes[a]; if (!p) continue;
      var parte = JSON.parse(td.decode(await decifrar(sessao.aesK[a], p)));
      var carimbos = parte._rede; delete parte._rede;
      Object.assign(r, parte);
      if (carimbos) r._rede = juntarCarimbos(r._rede, carimbos);
    }
    return r;
  }
  // junta os dados de controle (usuários, recuperação, partes que não consigo abrir) de vários arquivos do mesmo cofre
  function juntarMetadados(base, outros) {
    var r = JSON.parse(JSON.stringify(base));
    r.usuariosApagados = r.usuariosApagados || {}; r.particoesEm = r.particoesEm || {};
    outros.forEach(function (o) {
      if (o === base) return;
      Object.keys(o.usuariosApagados || {}).forEach(function (id) { if (maisNovo(o.usuariosApagados[id], r.usuariosApagados[id])) r.usuariosApagados[id] = o.usuariosApagados[id]; });
      (o.usuarios || []).forEach(function (u) {
        var i = r.usuarios.findIndex(function (x) { return x.id === u.id; });
        if (i < 0) r.usuarios.push(JSON.parse(JSON.stringify(u)));
        else if (maisNovo(u.alteradoEm, r.usuarios[i].alteradoEm)) r.usuarios[i] = JSON.parse(JSON.stringify(u));
      });
      if (o.recuperacao && maisNovo(o.recuperacaoEm, r.recuperacaoEm)) { r.recuperacao = o.recuperacao; r.recuperacaoEm = o.recuperacaoEm; }
      Object.keys(o.particoes || {}).forEach(function (a) {
        var em = (o.particoesEm || {})[a] || o.salvoEm;
        if (!r.particoes[a] || maisNovo(em, r.particoesEm[a] || r.salvoEm)) { r.particoes[a] = o.particoes[a]; r.particoesEm[a] = em; }
      });
    });
    r.usuarios = r.usuarios.filter(function (u) { var ap = r.usuariosApagados[u.id]; return !ap || maisNovo(u.alteradoEm, ap); });
    return r;
  }
  async function pacoteRecuperacao(rec, chavesTodas, jwkAssinatura) {
    var sal = aleatorio(16), conteudo = { chaves: {}, assinatura: jwkAssinatura };
    for (var a in chavesTodas) conteudo.chaves[a] = b64(chavesTodas[a]);
    return { kdf: { sal: b64(sal), iter: ITER_REC }, pacote: await cifrar(await derivar(normRec(rec), sal, ITER_REC), te.encode(JSON.stringify(conteudo))) };
  }
  function exigeAdmin() { if (!sessao || !sessao.usuario.admin) throw new Error("Só o administrador pode fazer isso."); }
  async function lerJwkAssinatura() {
    // o administrador guarda a chave de assinatura; para reexportá-la pedimos a ele mesmo (cifrada para ele)
    return JSON.parse(td.decode(await comPrivada(sessao.privUsuario, sessao.usuario.chaveAssinatura)));
  }

  var Cofre = {
    suportado: !!sub, AREAS: AREAS, MODULOS: MODULOS, AREA_DO_MODULO: AREA_DO_MODULO,
    aberto: function () { return !!sessao; },
    usuario: function () { return sessao ? sessao.usuario : null; },
    areasAbertas: function () { return sessao ? Object.keys(sessao.aesK) : []; },
    temArquivo: function () { return !!arquivo; },
    versaoArquivo: function () { return arquivo ? arquivo.versao : 0; },
    listaUsuarios: function () { return arquivo && arquivo.usuarios ? arquivo.usuarios.filter(function (u) { return !u.sede; }).map(function (u) { return { id: u.id, nome: u.nome, admin: !!u.admin, dica: u.dica || "", perms: u.perms }; }) : []; },

    carregarTexto: function (texto) {
      var a = JSON.parse(texto);
      if (!a || a.formato !== "exibra-central") throw new Error("Este arquivo não é da Exibra Central.");
      arquivo = a; outrosArquivos = []; return { versao: a.versao, dica: a.dica || "" };
    },

    // ---------- rede: um arquivo por computador na pasta da congregação; todos são do mesmo cofre
    // lista: [{nome, texto}]; meuNome: arquivo deste computador
    carregarVarios: function (lista, meuNome) {
      var arqs = [];
      lista.forEach(function (x) { try { var a = JSON.parse(x.texto); if (a && a.formato === "exibra-central" && a.versao === 2) { a.__nome = x.nome; arqs.push(a); } } catch (e) { } });
      if (!arqs.length) throw new Error("Não achei os dados desta congregação na pasta da rede.");
      arqs.sort(function (a, b) { return String(b.salvoEm || "").localeCompare(String(a.salvoEm || "")); });
      var base = arqs.find(function (a) { return a.__nome === meuNome; }) || arqs[0];
      var chave = JSON.stringify(base.pubAssinatura);
      outrosArquivos = arqs.filter(function (a) { return JSON.stringify(a.pubAssinatura) === chave; });  // outro cofre com o mesmo nome de pasta: ignora
      arquivo = juntarMetadados(base, outrosArquivos);
      delete arquivo.__nome;
      return { versao: 2, arquivos: outrosArquivos.length, ignorados: arqs.length - outrosArquivos.length };
    },
    // depois de entrar: os dados de cada arquivo (para a interface juntar registro por registro)
    lerTodos: async function () {
      var r = [];
      for (var i = 0; i < outrosArquivos.length; i++) { try { r.push(await decifrarParticoes(outrosArquivos[i])); } catch (e) { } }
      return r;
    },
    // novos arquivos chegaram pela nuvem: junta usuários e devolve os dados deles
    atualizarCom: async function (lista) {
      var chave = JSON.stringify(arquivo.pubAssinatura), novos = [];
      lista.forEach(function (x) { try { var a = JSON.parse(x.texto); if (a && a.formato === "exibra-central" && JSON.stringify(a.pubAssinatura) === chave) { a.__nome = x.nome; novos.push(a); } } catch (e) { } });
      novos.forEach(function (n) { var i = outrosArquivos.findIndex(function (o) { return o.__nome === n.__nome; }); if (i >= 0) outrosArquivos[i] = n; else outrosArquivos.push(n); });
      var eu = sessao.usuario.id;
      arquivo = juntarMetadados(arquivo, novos); delete arquivo.__nome;
      var u = arquivo.usuarios.find(function (x) { return x.id === eu; }); if (u) sessao.usuario = u;
      var r = [];
      for (var i = 0; i < novos.length; i++) { try { r.push(await decifrarParticoes(novos[i])); } catch (e) { } }
      return r;
    },
    // SEDE: entra com a chave da rede (sem senha)
    entrarComChave: async function (idUsuario, privJwk) {
      var u = arquivo.usuarios.find(function (x) { return x.id === idUsuario; });
      if (!u) throw new Error("Esta congregação não está ligada à SEDE.");
      if (!(await conferirAssinatura(u))) throw new Error("O acesso da SEDE nesta congregação foi alterado fora da Central.");
      var priv = await sub.importKey("jwk", privJwk, ECDH, false, ["deriveKey"]);
      await abrirSessao(u, priv);
      sessao.privJwk = privJwk;
      return Cofre.lerDados();
    },
    // liga este cofre à SEDE: a SEDE passa a ter todas as chaves (como um administrador sem senha)
    adicionarSede: async function (pubJwk, nomeSede) {
      exigeAdmin();
      var jwkAss = await lerJwkAssinatura();
      var u = arquivo.usuarios.find(function (x) { return x.id === "sede"; });
      if (!u) { u = { id: "sede" }; arquivo.usuarios.push(u); }
      u.nome = nomeSede || "SEDE"; u.admin = true; u.sede = true; u.perms = {}; u.pub = pubJwk;
      MODULOS.forEach(function (m) { u.perms[m] = "editar"; });
      await entregarChaves(u, sessao.chaves, jwkAss);
      await assinar(u);
    },
    temSede: function () { return !!(arquivo && arquivo.usuarios && arquivo.usuarios.some(function (u) { return u.sede; })); },
    // cria as chaves das áreas que ainda não existem (ex.: "rede" em cofres antigos). Se criar, a chave de recuperação precisa ser refeita.
    garantirAreas: async function () {
      exigeAdmin();
      var faltam = AREAS.filter(function (a) { return !sessao.chaves[a]; });
      if (!faltam.length) return false;
      faltam.forEach(function (a) { sessao.chaves[a] = aleatorio(32); });
      for (var i = 0; i < faltam.length; i++) sessao.aesK[faltam[i]] = await aes(sessao.chaves[faltam[i]]);
      var jwkAss = await lerJwkAssinatura();
      for (var j = 0; j < arquivo.usuarios.length; j++) if (arquivo.usuarios[j].pub) await entregarChaves(arquivo.usuarios[j], sessao.chaves, jwkAss);
      return true;
    },

    // ---------- cria um cofre novo com o administrador; devolve a chave de recuperação
    criar: async function (nomeAdmin, senha, dica, dadosIniciais) {
      var chavesTodas = {}; AREAS.forEach(function (a) { chavesTodas[a] = aleatorio(32); });
      var parAss = await sub.generateKey(ECDSA, true, ["sign", "verify"]);
      var jwkAss = await sub.exportKey("jwk", parAss.privateKey);
      arquivo = { formato: "exibra-central", versao: 2, pubAssinatura: await sub.exportKey("jwk", parAss.publicKey), particoes: {}, usuarios: [] };
      var adm = { id: "adm" + Date.now().toString(36), nome: nomeAdmin || "Administrador", admin: true, perms: {}, dica: dica || "" };
      MODULOS.forEach(function (m) { adm.perms[m] = "editar"; });
      var priv = await montarUsuario(adm, senha, chavesTodas, jwkAss);
      arquivo.usuarios.push(adm);
      await abrirSessao(adm, priv);
      sessao.assinatura = await sub.importKey("jwk", jwkAss, ECDSA, false, ["sign"]);
      await assinar(adm);
      var rec = novaChaveRecuperacao();
      arquivo.recuperacao = await pacoteRecuperacao(rec, chavesTodas, jwkAss);
      arquivo.recuperacaoEm = agora();
      await Cofre.selar(dadosIniciais);
      return rec;
    },

    entrar: async function (idUsuario, senha) {
      if (arquivo.versao === 1) return Cofre._entrarV1(senha);
      var u = arquivo.usuarios.find(function (x) { return x.id === idUsuario; });
      if (!u) throw new Error("Escolha o usuário.");
      var privJwk;
      try { privJwk = JSON.parse(td.decode(await decifrar(await derivar(senha, deB64(u.kdf.sal), u.kdf.iter), u.privCifrada))); }
      catch (e) { throw new Error("Senha incorreta."); }
      if (!(await conferirAssinatura(u))) throw new Error("As permissões deste usuário foram alteradas fora da Central. Peça ao administrador para salvá-las de novo.");
      var priv = await sub.importKey("jwk", privJwk, ECDH, false, ["deriveKey"]);
      await abrirSessao(u, priv);
      return Cofre.lerDados();
    },

    // recuperação: abre como administrador e exige trocar a senha dele
    abrirComRecuperacao: async function (rec, novaSenha) {
      var r = arquivo.recuperacao;
      if (arquivo.versao === 1) {   // arquivo antigo: recupera e depois converte
        var a1 = arquivo, b1;
        try { b1 = await decifrar(await derivar(normRec(rec), deB64(a1.kdf.salRec), a1.kdf.iterRec), a1.chaveRec); } catch (e) { throw new Error("Chave de recuperação incorreta."); }
        Cofre._v1 = { senha: novaSenha, dica: "" };
        return a1.dados ? JSON.parse(td.decode(await decifrar(await aes(b1), a1.dados))) : null;
      }
      var conteudo;
      try { conteudo = JSON.parse(td.decode(await decifrar(await derivar(normRec(rec), deB64(r.kdf.sal), r.kdf.iter), r.pacote))); }
      catch (e) { throw new Error("Chave de recuperação incorreta."); }
      var chavesTodas = {}; for (var a in conteudo.chaves) chavesTodas[a] = deB64(conteudo.chaves[a]);
      outrosArquivos = outrosArquivos || [];
      var adm = arquivo.usuarios.find(function (x) { return x.admin; });
      var priv = await montarUsuario(adm, novaSenha, chavesTodas, conteudo.assinatura);
      await abrirSessao(adm, priv);
      sessao.assinatura = await sub.importKey("jwk", conteudo.assinatura, ECDSA, false, ["sign"]);
      await assinar(adm);
      return Cofre.lerDados();
    },

    // junta as áreas que este usuário consegue abrir num objeto só
    lerDados: async function () { return decifrarParticoes(arquivo); },

    // separa os dados por área (função da interface) e cifra só as áreas abertas; as outras ficam como estavam
    separador: null,
    selar: async function (dados) {
      if (!sessao) throw new Error("cofre fechado");
      var partes = Cofre.separador ? Cofre.separador(dados, Cofre) : { geral: dados };
      arquivo.particoesEm = arquivo.particoesEm || {};
      var quando = agora();
      for (var a in sessao.aesK) if (partes[a]) { arquivo.particoes[a] = await cifrar(sessao.aesK[a], te.encode(JSON.stringify(partes[a]))); arquivo.particoesEm[a] = quando; }
      arquivo.salvoEm = quando;
      return JSON.stringify(arquivo);
    },

    trocarMinhaSenha: async function (atual, nova, dica) {
      var u = sessao.usuario;
      try { await decifrar(await derivar(atual, deB64(u.kdf.sal), u.kdf.iter), u.privCifrada); } catch (e) { throw new Error("A senha atual está errada."); }
      var sal = aleatorio(16);
      u.kdf = { sal: b64(sal), iter: ITER };
      u.privCifrada = await cifrar(await derivar(nova, sal, ITER), te.encode(JSON.stringify(await sub.exportKey("jwk", await Cofre._privExportavel()))));
      if (dica != null) u.dica = dica;
      u.alteradoEm = agora();
    },
    _privExportavel: async function () {
      // a chave privada da sessão não é exportável; reabre a partir do arquivo com a chave atual em memória não é possível,
      // então guardamos uma cópia exportável ao entrar
      if (!sessao.privJwk) throw new Error("Saia e entre de novo para trocar a senha.");
      return sub.importKey("jwk", sessao.privJwk, ECDH, true, ["deriveKey"]);
    },

    // ---------- administração de usuários (só administrador)
    salvarUsuario: async function (dadosU, senhaNova) {
      exigeAdmin();
      var jwkAss = await lerJwkAssinatura(), chavesTodas = sessao.chaves;
      var u = dadosU.id ? arquivo.usuarios.find(function (x) { return x.id === dadosU.id; }) : null;
      if (!u) { u = { id: "u" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6) }; arquivo.usuarios.push(u); if (!senhaNova) throw new Error("Defina uma senha para o usuário novo."); }
      if (u.admin && !dadosU.admin && arquivo.usuarios.filter(function (x) { return x.admin; }).length === 1) throw new Error("Precisa existir pelo menos um administrador.");
      u.nome = dadosU.nome; u.admin = !!dadosU.admin; u.perms = dadosU.perms; if (dadosU.dica != null) u.dica = dadosU.dica;
      if (senhaNova) await montarUsuario(u, senhaNova, chavesTodas, jwkAss);
      else await entregarChaves(u, chavesTodas, jwkAss);
      await assinar(u);
      return u.id;
    },
    excluirUsuario: async function (id) {
      exigeAdmin();
      var u = arquivo.usuarios.find(function (x) { return x.id === id; });
      if (!u) return;
      if (u.id === sessao.usuario.id) throw new Error("Você não pode excluir a si mesmo.");
      if (u.admin && arquivo.usuarios.filter(function (x) { return x.admin; }).length === 1) throw new Error("Precisa existir pelo menos um administrador.");
      arquivo.usuarios = arquivo.usuarios.filter(function (x) { return x.id !== id; });
      arquivo.usuariosApagados = arquivo.usuariosApagados || {}; arquivo.usuariosApagados[id] = agora();
    },
    novaRecuperacao: async function () {
      exigeAdmin();
      var rec = novaChaveRecuperacao();
      arquivo.recuperacao = await pacoteRecuperacao(rec, sessao.chaves, await lerJwkAssinatura());
      arquivo.recuperacaoEm = agora();
      return rec;
    },

    fechar: function () {
      if (sessao) for (var a in sessao.chaves) sessao.chaves[a].fill(0);
      sessao = null;
    },
    chavePublica: function () { return sessao ? sessao.usuario.pub : null; },
    _sessao: function () { return sessao; },

    // ---------- arquivos da versão 0.8/0.9.0 (uma senha só): abre e converte
    _v1: null,
    _entrarV1: async function (senha) {
      var a = arquivo, k = await derivar(senha, deB64(a.kdf.salSenha), a.kdf.iterSenha), bruta;
      try { bruta = await decifrar(k, a.chaveSenha); } catch (e) { throw new Error("Senha incorreta."); }
      var dados = a.dados ? JSON.parse(td.decode(await decifrar(await aes(bruta), a.dados))) : null;
      Cofre._v1 = { senha: senha, dica: a.dica || "" };
      return dados;
    },
    precisaConverter: function () { return !!(arquivo && arquivo.versao === 1); },
    converter: async function (nomeAdmin, dados) {
      var v = Cofre._v1; if (!v) throw new Error("abra o arquivo antigo primeiro");
      var rec = await Cofre.criar(nomeAdmin, v.senha, v.dica, dados);
      Cofre._v1 = null;
      return rec;
    },

    _b64: b64, _deB64: deB64
  };

  // guarda a chave privada em formato exportável durante a sessão (para trocar a própria senha)
  var entrarOriginal = Cofre.entrar;
  Cofre.entrar = async function (id, senha) {
    var r = await entrarOriginal(id, senha);
    if (sessao && arquivo.versao === 2) {
      var u = sessao.usuario;
      sessao.privJwk = JSON.parse(td.decode(await decifrar(await derivar(senha, deB64(u.kdf.sal), u.kdf.iter), u.privCifrada)));
    }
    return r;
  };
  var criarOriginal = Cofre.criar;
  Cofre.criar = async function (nome, senha, dica, dados) {
    var rec = await criarOriginal(nome, senha, dica, dados);
    var u = sessao.usuario;
    sessao.privJwk = JSON.parse(td.decode(await decifrar(await derivar(senha, deB64(u.kdf.sal), u.kdf.iter), u.privCifrada)));
    return rec;
  };
  var recOriginal = Cofre.abrirComRecuperacao;
  Cofre.abrirComRecuperacao = async function (rec, nova) {
    var r = await recOriginal(rec, nova);
    if (!sessao) return r;
    var u = sessao.usuario;
    sessao.privJwk = JSON.parse(td.decode(await decifrar(await derivar(nova, deB64(u.kdf.sal), u.kdf.iter), u.privCifrada)));
    return r;
  };

  return Cofre;
  };
  window.Cofre = window.NovoCofre();
})();
