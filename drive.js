// Exibra Central WEB - troca a parte do Windows (C#) pelo Google Drive.
// Os dados continuam nos MESMOS arquivos .exibra da pasta "Exibra Rede" (criptografados no navegador),
// então a versão web e o programa do PC trabalham juntos na mesma rede.
(function () {
  "use strict";
  var CFG = window.EXIBRA_WEB || {};
  var PASTA_MIME = "application/vnd.google-apps.folder";
  var ESCOPO = "https://www.googleapis.com/auth/drive";
  // (os testes usam um prefixo para simular dois navegadores na mesma máquina)
  var PREF = window.__webPrefixo || "";
  var ls = { getItem: function (k) { return localStorage.getItem(PREF + k); }, setItem: function (k, v) { localStorage.setItem(PREF + k, v); }, removeItem: function (k) { localStorage.removeItem(PREF + k); } };
  var token = null, expira = 0, tokenClient = null, conta = "", esperandoToken = [];
  var cacheSub = {}, cacheArq = {}, nomesPasta = {};

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function q(s) { return String(s).replace(/\\/g, "\\\\").replace(/'/g, "\\'"); }
  function $(id) { return document.getElementById(id); }

  // ================================================================== convite pelo LINK (#c=... curto, ou #convite=... completo)
  function lerConviteLink() {
    var m = /[#&](c|convite)=([^&]+)/.exec(location.hash); if (!m) return null;
    try {
      var j = JSON.parse(decodeURIComponent(escape(atob(m[2].replace(/-/g, "+").replace(/_/g, "/")))));
      if (m[1] === "convite") return j && j.formato === "exibra-convite" ? j : null;
      if (!j || !j.r || !j.c) return null;
      return { formato: "exibra-convite", versao: 1, rede: { id: j.r[0], nome: j.r[1] }, pastaNome: j.p || "Exibra Rede", conta: j.a || "",
        cong: { id: j.c[0], nome: j.c[1] }, usuario: j.u ? { id: j.u[0], nome: j.u[1] } : null };
    } catch (e) { return null; }
  }
  var conviteLink = lerConviteLink();

  // ================================================================== login Google (Google Identity Services)
  function iniciarCliente() {
    if (tokenClient || !window.google || !google.accounts || !google.accounts.oauth2) return !!tokenClient;
    tokenClient = google.accounts.oauth2.initTokenClient({
      client_id: CFG.clientId, scope: ESCOPO, callback: function (r) {
        if (r && r.access_token) {
          token = r.access_token; expira = Date.now() + ((+r.expires_in || 3600) - 120) * 1000;
          var fila = esperandoToken; esperandoToken = []; fila.forEach(function (f) { f.ok(); });
          $("webReconectar") && ($("webReconectar").hidden = true);
        } else {
          var fila2 = esperandoToken; esperandoToken = []; fila2.forEach(function (f) { f.falha(new Error("O Google não liberou o acesso ao Drive.")); });
        }
      },
      error_callback: function (e) {
        var fila = esperandoToken; esperandoToken = [];
        fila.forEach(function (f) { f.falha(new Error(e && e.type === "popup_closed" ? "A janela do Google foi fechada." : "Não consegui entrar no Google (" + (e && e.type || "erro") + ").")); });
      }
    });
    return true;
  }
  function pedirToken(prompt) {
    return new Promise(function (ok, falha) {
      if (!iniciarCliente()) return falha(new Error("O login do Google não carregou. Confira a internet."));
      esperandoToken.push({ ok: ok, falha: falha });
      var dica = (conviteLink && conviteLink.conta) || ls.getItem("central-web-conta") || undefined;
      tokenClient.requestAccessToken({ prompt: prompt, login_hint: dica });
    });
  }
  // a sessão do Google dura ~1 hora; quando vence, pede para clicar (o navegador só abre a janela do Google com um clique)
  function garantirToken() {
    if (window.__driveFalso) return Promise.resolve();
    if (token && Date.now() < expira) return Promise.resolve();
    return new Promise(function (ok, falha) {
      var b = $("webReconectar"); b.hidden = false;
      $("webReconectarBtn").onclick = function () { pedirToken("").then(function () { b.hidden = true; ok(); }, falha); };
    });
  }

  // ================================================================== Google Drive (REST v3)
  var API = {
    req: async function (metodo, url, corpo, tipo, tentou) {
      await garantirToken();
      var cab = { Authorization: "Bearer " + token }; if (tipo) cab["Content-Type"] = tipo;
      var r = await fetch(url, { method: metodo, headers: cab, body: corpo });
      if (r.status === 401 && !tentou) { token = null; return API.req(metodo, url, corpo, tipo, true); }
      if (!r.ok) { var t = ""; try { t = await r.text(); } catch (e) { } throw new Error("Google Drive respondeu " + r.status + (t ? ": " + t.slice(0, 160) : "")); }
      return r;
    },
    listar: async function (consulta) {
      var r = [], pag = "";
      do {
        var u = "https://www.googleapis.com/drive/v3/files?pageSize=1000&spaces=drive&supportsAllDrives=true&includeItemsFromAllDrives=true" +
          "&fields=nextPageToken,files(id,name,mimeType,modifiedTime,size,parents)&q=" + encodeURIComponent(consulta + " and trashed=false") + (pag ? "&pageToken=" + pag : "");
        var j = await (await API.req("GET", u)).json(); r = r.concat(j.files || []); pag = j.nextPageToken;
      } while (pag);
      return r;
    },
    ler: async function (id) { return (await API.req("GET", "https://www.googleapis.com/drive/v3/files/" + id + "?alt=media&supportsAllDrives=true")).text(); },
    info: async function (id) { return (await API.req("GET", "https://www.googleapis.com/drive/v3/files/" + id + "?fields=id,name,parents&supportsAllDrives=true")).json(); },
    criar: async function (nome, pai, texto, mime) {
      var b = "exibra" + Math.random().toString(36).slice(2);
      var corpo = "--" + b + "\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n" + JSON.stringify({ name: nome, parents: [pai] }) +
        "\r\n--" + b + "\r\nContent-Type: " + (mime || "application/octet-stream") + "\r\n\r\n" + texto + "\r\n--" + b + "--";
      return (await API.req("POST", "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&supportsAllDrives=true&fields=id,name,modifiedTime", corpo, "multipart/related; boundary=" + b)).json();
    },
    atualizar: async function (id, texto, mime) {
      return (await API.req("PATCH", "https://www.googleapis.com/upload/drive/v3/files/" + id + "?uploadType=media&supportsAllDrives=true&fields=id,name,modifiedTime", texto, mime || "application/octet-stream")).json();
    },
    criarPasta: async function (nome, pai) {
      return (await API.req("POST", "https://www.googleapis.com/drive/v3/files?supportsAllDrives=true&fields=id,name", JSON.stringify({ name: nome, mimeType: PASTA_MIME, parents: [pai || "root"] }), "application/json")).json();
    },
    sobre: async function () { return (await API.req("GET", "https://www.googleapis.com/drive/v3/about?fields=user(displayName,emailAddress)")).json(); }
  };
  function D() { return window.__driveFalso || API; }   // os testes trocam por um Drive de mentira

  // ================================================================== a "pasta da rede" no Drive
  function cfg() { try { return JSON.parse(ls.getItem("central-web-rede") || "null"); } catch (e) { return null; } }
  function dispositivo() {
    var d = ls.getItem("central-web-dispositivo");
    if (!d) { d = (/Mobi|Android|iPhone/i.test(navigator.userAgent) ? "celular-" : "web-") + Math.random().toString(36).slice(2, 7); ls.setItem("central-web-dispositivo", d); }
    return d;
  }
  async function subpasta(pasta, cong, criar) {
    var k = pasta + "/" + cong; if (cacheSub[k]) return cacheSub[k];
    var l = await D().listar("'" + q(pasta) + "' in parents and name='" + q(cong) + "' and mimeType='" + PASTA_MIME + "'");
    if (l.length) return (cacheSub[k] = l[0].id);
    if (!criar) return null;
    return (cacheSub[k] = (await D().criarPasta(cong, pasta)).id);
  }
  async function arquivosDa(pastaCong) {
    // (no Google Drive, "name contains" só acha o começo do nome: filtra o .exibra aqui)
    var l = await D().listar("'" + q(pastaCong) + "' in parents and mimeType!='" + PASTA_MIME + "'");
    l = l.filter(function (f) { return /\.exibra$/i.test(f.name); });
    var m = cacheArq[pastaCong] = cacheArq[pastaCong] || {};
    l.forEach(function (f) { m[f.name] = f.id; });
    return l;
  }
  async function nomeDaPasta(id) {
    if (nomesPasta[id]) return nomesPasta[id];
    try { return (nomesPasta[id] = (await D().info(id)).name); } catch (e) { return "Exibra Rede"; }
  }

  var ACOES = {
    // ---- configuração deste navegador
    redeEstado: function () { var c = cfg(); return c ? Object.assign({}, c, { dispositivo: dispositivo() }) : null; },
    redeDispositivo: function () { return dispositivo(); },
    redeConfigurar: async function (d) {
      if (!d) { ls.removeItem("central-web-rede"); return null; }
      ls.setItem("central-web-rede", JSON.stringify({ pasta: d.pasta, cong: d.cong, papel: d.papel || "congregacao", pastaNome: await nomeDaPasta(d.pasta) }));
      return ACOES.redeEstado();
    },
    // ---- rede.json e congregações
    redeInfo: async function (d) {
      var pasta = (d && d.pasta) || (cfg() || {}).pasta; if (!pasta) throw new Error("Nenhuma pasta da rede escolhida.");
      var filhos = await D().listar("'" + q(pasta) + "' in parents");
      var rj = filhos.find(function (f) { return f.name === "rede.json"; }), info = null;
      if (rj) { try { info = JSON.parse(await D().ler(rj.id)); } catch (e) { throw new Error("O arquivo rede.json da pasta está danificado."); } }
      var subs = filhos.filter(function (f) { return f.mimeType === PASTA_MIME && /^[a-z0-9-]{2,40}$/.test(f.name); });
      var pastas = subs.map(function (s) { cacheSub[pasta + "/" + s.name] = s.id; return { id: s.name, arquivos: 0, alterado: null, _id: s.id }; });
      if (subs.length) {
        var dentro = (await D().listar("(" + subs.map(function (s) { return "'" + q(s.id) + "' in parents"; }).join(" or ") + ") and mimeType!='" + PASTA_MIME + "'")).filter(function (f) { return /\.exibra$/i.test(f.name); });
        dentro.forEach(function (f) { var p = pastas.find(function (x) { return (f.parents || []).indexOf(x._id) >= 0; }); if (p) { p.arquivos++; if (!p.alterado || f.modifiedTime > p.alterado) p.alterado = f.modifiedTime; } });
      }
      pastas.forEach(function (p) { delete p._id; });
      return { pasta: pasta, pastaNome: await nomeDaPasta(pasta), info: info, pastas: pastas };
    },
    redeGravarInfo: async function (d) {
      var pasta = d.pasta || (cfg() || {}).pasta;
      var l = await D().listar("'" + q(pasta) + "' in parents and name='rede.json'");
      if (l.length) await D().atualizar(l[0].id, d.texto, "application/json"); else await D().criar("rede.json", pasta, d.texto, "application/json");
      return true;
    },
    redeLer: async function (d) {
      var pasta = d.pasta || (cfg() || {}).pasta, sub = await subpasta(pasta, d.cong, false); if (!sub) return [];
      var l = (await arquivosDa(sub)).filter(function (f) { return !d.somente || d.somente.indexOf(f.name) >= 0; });
      var r = [];
      for (var i = 0; i < l.length; i++) { try { r.push({ nome: l[i].name, texto: await D().ler(l[i].id), alterado: l[i].modifiedTime }); } catch (e) { } }
      return r;
    },
    redeListar: async function (d) {
      var pasta = d.pasta || (cfg() || {}).pasta, sub = await subpasta(pasta, d.cong, false); if (!sub) return [];
      return (await arquivosDa(sub)).map(function (f) { return { nome: f.name, alterado: f.modifiedTime, tamanho: +f.size || 0 }; });
    },
    redeGravar: async function (d) {
      if (!/^[a-z0-9-]{2,40}$/.test(d.cong)) throw new Error("identificador de congregação inválido");
      var pasta = d.pasta || (cfg() || {}).pasta, sub = await subpasta(pasta, d.cong, true), nome = dispositivo() + ".exibra";
      var id = (cacheArq[sub] || {})[nome];
      if (!id) { var l = await D().listar("'" + q(sub) + "' in parents and name='" + q(nome) + "'"); if (l.length) id = l[0].id; }
      var r = id ? await D().atualizar(id, d.texto, "application/json") : await D().criar(nome, sub, d.texto, "application/json");
      (cacheArq[sub] = cacheArq[sub] || {})[nome] = r.id;
      return { nome: nome, alterado: r.modifiedTime };
    },
    // acha a pasta da rede pelo id que está no convite
    redeProcurar: async function (d) {
      var l = await D().listar("name='rede.json'");
      for (var i = 0; i < l.length; i++) {
        try { var j = JSON.parse(await D().ler(l[i].id)); if (j.formato === "exibra-rede" && (!d || !d.id || j.id === d.id) && l[i].parents) return l[i].parents[0]; } catch (e) { }
      }
      return null;
    },
    // "escolher a pasta": mostra as redes que existem no Drive desta conta (ou cria uma nova)
    escolherPasta: function (d) { return escolherPastaDrive(d && d.titulo); },
    // ---- antes de ligar à rede: os dados ficam só neste navegador (criptografados)
    carregarCofre: function () { return ls.getItem("central-web-local"); },
    salvarCofre: function (t) { ls.setItem("central-web-local", t); return true; },
    // ---- arquivos gerados: baixar
    salvarArquivo: function (d) {
      var bin = atob(d.base64), b = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i);
      var a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([b])); a.download = d.nome; document.body.appendChild(a); a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
      window.__ultimoArquivo = { nome: d.nome, base64: d.base64 };
      return "Downloads (" + d.nome + ")";
    },
    abrirPasta: function () { var c = cfg(); window.open(c ? "https://drive.google.com/drive/folders/" + c.pasta : "https://drive.google.com", "_blank", "noopener"); return true; },
    abrirLink: function (url) { url = String(url || ""); if (/^mailto:/i.test(url)) location.href = url; else if (/^https?:/i.test(url)) window.open(url, "_blank", "noopener"); return true; },
    infoPasta: function () { return "Google Drive (" + (conta || "conta da rede") + ")"; },
    usuarioWindows: function () { return null; },
    convitePendente: function () {
      var c = conviteLink || lerConviteLink(); conviteLink = null;
      if (/[#&](c|convite)=/.test(location.hash)) history.replaceState(null, "", location.pathname);
      return c;
    },
    googleDriveInstalado: function () { return true; },
    instalarGoogleDrive: function () { return true; },
    wspStatus: function () { throw new Error("O envio ao Worship Studio Pro funciona só no programa do computador."); },
    wspEnviar: function () { throw new Error("O envio ao Worship Studio Pro funciona só no programa do computador."); }
  };

  async function escolherPastaDrive(titulo) {
    var rjs = await D().listar("name='rede.json'"), opcoes = [];
    for (var i = 0; i < rjs.length; i++) {
      var p = (rjs[i].parents || [])[0]; if (!p || opcoes.some(function (o) { return o.id === p; })) continue;
      var nome = await nomeDaPasta(p), redeNome = "";
      try { redeNome = JSON.parse(await D().ler(rjs[i].id)).nome || ""; } catch (e) { }
      opcoes.push({ id: p, nome: nome, rede: redeNome });
    }
    return new Promise(function (ok) {
      var f = document.createElement("div"); f.className = "web-escolha";
      f.innerHTML = '<div class="web-escolha-caixa"><h2>' + esc(titulo || "Pasta da rede") + "</h2>" +
        (opcoes.length ? "<p>Redes encontradas no Google Drive desta conta:</p>" : "<p>Não achei nenhuma rede neste Google Drive.</p>") +
        opcoes.map(function (o, k) { return '<button class="web-op" data-k="' + k + '">📁 <b>' + esc(o.nome) + "</b>" + (o.rede ? " · rede " + esc(o.rede) : "") + "</button>"; }).join("") +
        '<button class="web-op nova" data-nova="1">＋ Criar a pasta "Exibra Rede" no Meu Drive</button><button class="link" data-cancelar="1">Cancelar</button></div>';
      document.body.appendChild(f);
      f.onclick = async function (e) {
        var b = e.target.closest("button"); if (!b) return;
        if (b.dataset.cancelar) { f.remove(); return ok(null); }
        if (b.dataset.nova) { b.disabled = true; b.textContent = "Criando…"; try { var n = await D().criarPasta("Exibra Rede", "root"); nomesPasta[n.id] = "Exibra Rede"; f.remove(); return ok(n.id); } catch (er) { b.textContent = er.message; return; } }
        var o = opcoes[+b.dataset.k]; f.remove(); ok(o.id);
      };
    });
  }

  // ================================================================== tela de entrada (Google) e "pronto"
  var aoPronto = null;
  function telaLogin() {
    var t = document.createElement("div"); t.id = "webLogin"; t.className = "web-login";
    t.innerHTML = '<div class="web-login-caixa"><img src="img/cofre.png" alt="" class="web-login-ico">' +
      "<h1>Exibra <span>Central</span></h1><p>Versão na internet. Os dados ficam criptografados no Google Drive da rede e só são abertos aqui, com a sua senha.</p>" +
      '<button id="webEntrarGoogle" class="web-google"><svg viewBox="0 0 48 48" width="20" height="20"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3 0 5.8 1.1 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3 0 5.8 1.1 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg> Entrar com Google</button>' +
      '<p class="web-erro" id="webErro"></p><p class="web-pe" id="webPe">Use a <b>conta Google da rede</b> (a mesma do Google Drive dos computadores).</p></div>';
    document.body.appendChild(t);
    if (conviteLink) {
      var cv = document.createElement("div"); cv.className = "web-convite";
      cv.innerHTML = "📨 Convite para <b>" + esc(conviteLink.cong.nome) + "</b><span>Rede " + esc(conviteLink.rede.nome) + "</span>";
      t.querySelector("h1").insertAdjacentElement("afterend", cv);
      t.querySelector(".web-login-caixa > p").innerHTML = "<b>1.</b> Toque em <b>Entrar com Google</b>" + (conviteLink.conta ? " e escolha a conta <b>" + esc(conviteLink.conta) + "</b>" : " com a conta Google da rede") + ".<br><b>2.</b> Depois, entre com a senha que a SEDE passou.";
      $("webPe").textContent = "A senha do Google e a da Central a SEDE passa por telefone.";
    }
    var r = document.createElement("div"); r.id = "webReconectar"; r.className = "web-reconectar"; r.hidden = true;
    r.innerHTML = "A sessão do Google terminou. <button id='webReconectarBtn'>Continuar</button>";
    document.body.appendChild(r);
    $("webEntrarGoogle").onclick = async function () {
      $("webErro").textContent = ""; this.disabled = true;
      try {
        if (!CFG.clientId) throw new Error("Falta configurar o ID do cliente do Google (config.js).");
        await pedirToken(this.dataset.errou ? "select_account" : (ls.getItem("central-web-conta") ? "" : "consent"));
        var s = await API.sobre(); conta = s.user ? s.user.emailAddress : "";
        var certa = conviteLink && conviteLink.conta;
        if (certa && conta && conta.toLowerCase() !== certa.toLowerCase()) {
          var tk = token; token = null; expira = 0;
          try { google.accounts.oauth2.revoke(tk, function () { }); } catch (e0) { }
          throw new Error("Você entrou com " + conta + ", mas o convite é da conta " + certa + ". Toque de novo e escolha a conta " + certa + ".");
        }
        if (conta) ls.setItem("central-web-conta", conta);
        pronto();
      } catch (e) { $("webErro").textContent = e.message; this.disabled = false; this.dataset.errou = "1"; }
    };
  }
  function pronto() {
    var t = $("webLogin"); if (t) t.remove();
    document.body.classList.add("web-pronto");
    if (aoPronto) { var f = aoPronto; aoPronto = null; f(); }
  }

  window.HostWeb = {
    chamar: function (acao, dados) {
      var f = ACOES[acao];
      if (!f) return Promise.reject(new Error("Não disponível na versão web: " + acao));
      try { return Promise.resolve(f(dados)); } catch (e) { return Promise.reject(e); }
    },
    quandoPronto: function (f) { aoPronto = f; if (window.__driveFalso) pronto(); },
    conta: function () { return conta; },
    API: API
  };

  // ================================================================== celular: menu que abre e fecha
  document.addEventListener("DOMContentLoaded", function () {
    if (!window.__driveFalso) telaLogin();
    // primeira tela da web: o normal é entrar numa rede que já existe no Google Drive
    var form = $("cofreCriar"), lnk = $("lnkEntrarRede");
    if (form && lnk) {
      var bt = document.createElement("button"); bt.type = "button"; bt.className = "primario largo web-entrar-rede"; bt.textContent = "🌐 Entrar na rede da igreja (Google Drive)";
      bt.onclick = function () { lnk.click(); };
      var ou = document.createElement("p"); ou.className = "web-ou"; ou.textContent = "— ou, se a sua igreja ainda não usa a Exibra Central, crie aqui —";
      form.insertBefore(ou, form.firstChild); form.insertBefore(bt, ou);
      lnk.hidden = true;
    }
    var txt = document.querySelector("#cofreRede > p.sutil");
    if (txt) txt.innerHTML = "<b>Entrar na rede.</b> Escolha a rede que está no Google Drive desta conta e depois a sua congregação (ou a SEDE).";
    var menu = $("menu"), app = $("app"); if (!menu || !app) return;
    var b = document.createElement("button"); b.id = "btnMenuWeb"; b.className = "btn-menu-web"; b.setAttribute("aria-label", "Menu"); b.innerHTML = "☰";
    var fundo = document.createElement("div"); fundo.className = "menu-fundo";
    app.appendChild(b); app.appendChild(fundo);
    function alternar(abrir) { document.body.classList.toggle("menu-aberto", abrir); }
    b.onclick = function () { alternar(!document.body.classList.contains("menu-aberto")); };
    fundo.onclick = function () { alternar(false); };
    menu.addEventListener("click", function (e) { if (e.target.closest(".item-menu, button")) alternar(false); });
  });
  // ================================================================== "instalar" a Central (ícone na tela do celular/computador)
  var pedidoInstalar = null;
  window.addEventListener("beforeinstallprompt", function (e) { e.preventDefault(); pedidoInstalar = e; });
  function jaInstalado() { return (window.matchMedia && matchMedia("(display-mode: standalone)").matches) || navigator.standalone === true; }
  function sugerirInstalar() {
    if (window.__driveFalso || jaInstalado() || $("webInstalar")) return;
    try { if (ls.getItem("central-web-instalar") === "nao") return; } catch (e) { }
    var ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    if (!pedidoInstalar && !ios) return;   // navegador que não instala: não incomoda
    var b = document.createElement("div"); b.id = "webInstalar"; b.className = "web-instalar";
    b.innerHTML = "<span>📲 <b>Coloque a Central na tela do " + (ios ? "iPhone" : "celular") + "</b> para abrir com um toque.</span>" +
      (ios ? "<small>Toque em <b>Compartilhar</b> (□↑) e depois em <b>Adicionar à Tela de Início</b>.</small>" : '<button id="webInstalarSim">Instalar</button>') +
      '<button class="web-instalar-x" aria-label="Fechar">✕</button>';
    document.body.appendChild(b);
    b.querySelector(".web-instalar-x").onclick = function () { b.remove(); try { ls.setItem("central-web-instalar", "nao"); } catch (e) { } };
    if ($("webInstalarSim")) $("webInstalarSim").onclick = async function () { var p = pedidoInstalar; pedidoInstalar = null; b.remove(); if (p) { p.prompt(); try { await p.userChoice; } catch (e) { } } };
  }
  window.addEventListener("appinstalled", function () { var b = $("webInstalar"); if (b) b.remove(); });
  // aparece um pouco depois de entrar (e de novo no próximo acesso, até instalar ou fechar no ✕)
  document.addEventListener("DOMContentLoaded", function () { setTimeout(function wait() { if (document.body.classList.contains("web-pronto")) setTimeout(sugerirInstalar, 4000); else setTimeout(wait, 1500); }, 1500); });
  // app que pode ser "instalado" no celular/computador (funciona como programa)
  if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(function () { });
})();
