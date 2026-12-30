// Exibra Central - interface
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  var esc = Docs.esc;

  // ============================================================ ponte com o Windows (ou navegador, para testes)
  var seq = 0, pend = {};
  var temHost = !!(window.chrome && window.chrome.webview);
  if (temHost) {
    window.chrome.webview.addEventListener("message", function (e) {
      var r = e.data, p = pend[r.id]; if (!p) return; delete pend[r.id];
      if (r.erro) p.falha(new Error(r.erro)); else p.ok(r.dados);
    });
  }
  function host(acao, dados) {
    if (window.HostWeb) return window.HostWeb.chamar(acao, dados);   // versão web (Google Drive)
    if (temHost) {
      return new Promise(function (ok, falha) {
        var id = ++seq; pend[id] = { ok: ok, falha: falha };
        window.chrome.webview.postMessage({ id: id, acao: acao, dados: dados == null ? null : dados });
      });
    }
    var ls = window.localStorage;
    switch (acao) {
      case "carregarCofre": return Promise.resolve(ls.getItem("central-cofre"));
      case "salvarCofre": ls.setItem("central-cofre", dados); return Promise.resolve(true);
      case "salvarArquivo": {
        var a = document.createElement("a"); a.href = "data:application/octet-stream;base64," + dados.base64; a.download = dados.nome;
        document.body.appendChild(a); a.click(); a.remove(); window.__ultimoArquivo = dados; return Promise.resolve("(download) " + dados.nome);
      }
      case "infoPasta": return Promise.resolve("(navegador)");
      case "escolherPasta": return Promise.resolve(window.__pastaTeste || "C:/Google Drive/Exibra Rede");
      case "redeDispositivo": return Promise.resolve(dispositivoTeste());
      case "convitePendente": { var cv = window.__convite || null; window.__convite = null; return Promise.resolve(cv); }
      case "redeProcurar": return Promise.resolve(window.__pastaAchada !== undefined ? window.__pastaAchada : (ls.getItem("rede:" + (window.__pastaTeste || "") + ":rede.json") ? window.__pastaTeste : null));
      case "googleDriveInstalado": return Promise.resolve(window.__semDrive ? false : true);
      case "instalarGoogleDrive": window.__semDrive = false; return Promise.resolve(true);
      case "redeEstado": { var c = window.__redeCfg !== undefined ? (window.__redeCfg && Object.assign({}, window.__redeCfg)) : JSON.parse(ls.getItem("central-rede-cfg") || "null"); if (c) c.dispositivo = dispositivoTeste(); return Promise.resolve(c); }
      case "redeConfigurar": {
        var nc = dados ? { pasta: dados.pasta, cong: dados.cong, papel: dados.papel || "congregacao" } : null;
        if (window.__redeCfg !== undefined) window.__redeCfg = nc; else if (!nc) ls.removeItem("central-rede-cfg"); else ls.setItem("central-rede-cfg", JSON.stringify(nc));
        return host("redeEstado");
      }
      case "redeInfo": {
        var pasta = (dados && dados.pasta) || (JSON.parse(ls.getItem("central-rede-cfg") || "{}").pasta), pre = "rede:" + pasta + ":", subs = {};
        for (var i = 0; i < ls.length; i++) { var k = ls.key(i); if (k.indexOf(pre) === 0 && k.indexOf("/") > 0) { var s = k.slice(pre.length).split("/")[0]; subs[s] = (subs[s] || 0) + 1; } }
        return Promise.resolve({ pasta: pasta, info: JSON.parse(ls.getItem(pre + "rede.json") || "null"), pastas: Object.keys(subs).map(function (s) { return { id: s, arquivos: subs[s] }; }) });
      }
      case "redeGravarInfo": { var p0 = (dados.pasta) || JSON.parse(ls.getItem("central-rede-cfg") || "{}").pasta; ls.setItem("rede:" + p0 + ":rede.json", dados.texto); return Promise.resolve(true); }
      case "redeLer": case "redeListar": {
        var p1 = dados.pasta || JSON.parse(ls.getItem("central-rede-cfg") || "{}").pasta, pre1 = "rede:" + p1 + ":" + dados.cong + "/", r = [];
        for (var j = 0; j < ls.length; j++) { var k1 = ls.key(j); if (k1.indexOf(pre1) === 0) { var nome = k1.slice(pre1.length), o = JSON.parse(ls.getItem(k1)); if (dados.somente && dados.somente.indexOf(nome) < 0) continue; r.push(acao === "redeLer" ? { nome: nome, texto: o.texto, alterado: o.alterado } : { nome: nome, alterado: o.alterado }); } }
        return Promise.resolve(r);
      }
      case "redeGravar": {
        var p2 = dados.pasta || JSON.parse(ls.getItem("central-rede-cfg") || "{}").pasta, nome2 = dispositivoTeste() + ".exibra", em = new Date().toISOString();
        ls.setItem("rede:" + p2 + ":" + dados.cong + "/" + nome2, JSON.stringify({ texto: dados.texto, alterado: em })); return Promise.resolve({ nome: nome2, alterado: em });
      }
      case "usuarioWindows": return Promise.resolve("");
      default: return Promise.resolve(null);
    }
  }
  function dispositivoTeste() { if (window.__disp) return window.__disp; var d = localStorage.getItem("central-dispositivo"); if (!d) { d = "navegador-" + Math.random().toString(36).slice(2, 7); localStorage.setItem("central-dispositivo", d); } return d; }
  function salvarArquivo(nome, base64, abrir) {
    return host("salvarArquivo", { nome: nome, base64: base64, abrir: !!abrir }).then(function (c) { if (c) toast("Salvo em " + c); return c; })
      .catch(function (e) { alerta("Não consegui salvar: " + e.message); });
  }
  function textoB64(t) { return Cofre._b64(new TextEncoder().encode(t)); }

  // ============================================================ utilidades de tela
  var timerToast;
  function toast(t) { var el = $("toast"); el.textContent = t; el.hidden = false; clearTimeout(timerToast); timerToast = setTimeout(function () { el.hidden = true; }, 3200); }
  var modalAtual = null;
  function modal(titulo, corpo, botoes, largo) {
    $("modalTitulo").textContent = titulo;
    $("modalCorpo").innerHTML = corpo;
    var rod = $("modalRodape"); rod.innerHTML = "";
    $("modal").firstElementChild.classList.toggle("largo", !!largo);
    return new Promise(function (resolver) {
      modalAtual = resolver;
      (botoes || [{ texto: "Fechar", valor: null }]).forEach(function (b) {
        var el = document.createElement("button"); el.textContent = b.texto; el.className = b.classe || "secundario";
        el.onclick = function () {
          if (b.validar && !b.validar()) return;
          var v = typeof b.valor === "function" ? b.valor() : b.valor;
          fecharModal(v);
        };
        rod.appendChild(el);
      });
      $("modal").hidden = false;
      if (E && perm(telaAtual) === "ver") {
        $("modalCorpo").querySelectorAll("input, select, textarea, button").forEach(function (el) {
          if (el.type === "search" || /^(cFiltro|rTri|rAno|expQuem)$/.test(el.id) || el.classList.contains("chkExp")) return;
          if (el.tagName === "BUTTON") { if (!LIVRES.test(el.textContent)) el.hidden = true; } else el.disabled = true;
        });
        rod.querySelectorAll("button").forEach(function (el) { if (/primario|perigo/.test(el.className) && !LIVRES.test(el.textContent)) el.hidden = true; });
      }
      var f = $("modalCorpo").querySelector("input:not([type=checkbox]):not([type=file]),select,textarea"); if (f) setTimeout(function () { f.focus(); }, 30);
    });
  }
  function fecharModal(v) { $("modal").hidden = true; var r = modalAtual; modalAtual = null; if (r) r(v); }
  $("modalFechar").onclick = function () { fecharModal(null); };
  function alerta(t) { return modal("Atenção", "<p>" + esc(t) + "</p>", [{ texto: "OK", classe: "primario", valor: true }]); }
  function confirmar(t, sim) { return modal("Confirmar", "<p>" + esc(t) + "</p>", [{ texto: "Cancelar", valor: false }, { texto: sim || "Sim", classe: "perigo", valor: true }]); }
  function val(id) { var el = $(id); return el ? (el.type === "checkbox" ? el.checked : el.value.trim()) : ""; }
  function opcoes(lista, sel, vazio) {
    return (vazio != null ? '<option value="">' + esc(vazio) + "</option>" : "") +
      lista.map(function (o) { var v = typeof o === "object" ? o.v : o, t = typeof o === "object" ? o.t : o; return '<option value="' + esc(v) + '"' + (String(v) === String(sel) ? " selected" : "") + ">" + esc(t) + "</option>"; }).join("");
  }
  function lerImagem(arquivo, max, qualidade) {
    return new Promise(function (ok, falha) {
      var fr = new FileReader();
      fr.onload = function () {
        var img = new Image();
        img.onload = function () {
          var s = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement("canvas");
          c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
          var g = c.getContext("2d"); g.drawImage(img, 0, 0, c.width, c.height);
          ok(c.toDataURL(qualidade ? "image/jpeg" : "image/png", qualidade || undefined));
        };
        img.onerror = function () { falha(new Error("imagem inválida")); };
        img.src = fr.result;
      };
      fr.readAsDataURL(arquivo);
    });
  }
  function escolherArquivo(aceita) {
    return new Promise(function (ok) {
      var i = document.createElement("input"); i.type = "file"; i.accept = aceita; i.onchange = function () { ok(i.files[0] || null); }; i.click();
    });
  }
  function avatar(m, tam) {
    tam = tam || 34;
    if (m.foto) return '<img class="avatar" style="width:' + tam + "px;height:" + tam + 'px" src="' + m.foto + '" alt="">';
    var p = String(m.nome || "?").trim().split(/\s+/), ini = (p[0] || "?").charAt(0) + (p.length > 1 ? p[p.length - 1].charAt(0) : "");
    var cores = ["#0B4FD1", "#00758A", "#C2410C", "#5E0BC4", "#2E9E5B", "#E8505B"], h = 0;
    for (var i = 0; i < m.nome.length; i++) h = (h + m.nome.charCodeAt(i)) % cores.length;
    return '<span class="avatar ini" style="width:' + tam + "px;height:" + tam + "px;background:" + cores[h] + ";font-size:" + Math.round(tam * .38) + 'px">' + esc(ini.toUpperCase()) + "</span>";
  }

  // ============================================================ estado e gravação
  var E = null, timerSalvar = null, salvando = Promise.resolve();
  // rede: REDE = { pasta, cong, papel ("sede"|"congregacao"), dispositivo }; VOLTA = estado da SEDE enquanto ela está dentro de uma congregação
  var REDE = null, baseRede = null, conhecidos = {}, VOLTA = null, nomeCong = "";
  Docs.igreja = function () { return E ? E.igreja : null; };
  // foto/scan de uma assinatura em papel branco -> tinta escura com fundo transparente, recortada
  function lerAssinatura(arquivo) {
    return lerImagem(arquivo, 1400).then(function (url) {
      return new Promise(function (ok) {
        var img = new Image(); img.onload = function () {
          var c = document.createElement("canvas"); c.width = img.width; c.height = img.height;
          var g = c.getContext("2d"); g.drawImage(img, 0, 0);
          var d = g.getImageData(0, 0, c.width, c.height), p = d.data, soma = 0, n = p.length / 4;
          for (var i = 0; i < p.length; i += 4) soma += (p[i] + p[i + 1] + p[i + 2]) / 3;
          var fundo = soma / n, corte = fundo * 0.78, x0 = c.width, y0 = c.height, x1 = 0, y1 = 0;
          for (var j = 0; j < n; j++) {
            var k = j * 4, l = (p[k] + p[k + 1] + p[k + 2]) / 3, a = l >= corte ? 0 : Math.min(255, Math.round((corte - l) / corte * 255 * 2.2));
            p[k] = 18; p[k + 1] = 32; p[k + 2] = 92; p[k + 3] = a;
            if (a > 40) { var x = j % c.width, y = (j / c.width) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
          }
          g.putImageData(d, 0, 0);
          if (x1 <= x0) return ok(c.toDataURL("image/png"));
          var m = 6, r = document.createElement("canvas"); r.width = Math.min(c.width, x1 - x0 + 2 * m); r.height = Math.min(c.height, y1 - y0 + 2 * m);
          r.getContext("2d").drawImage(c, Math.max(0, x0 - m), Math.max(0, y0 - m), r.width, r.height, 0, 0, r.width, r.height);
          var s = Math.min(1, 600 / r.width), f = document.createElement("canvas"); f.width = Math.round(r.width * s); f.height = Math.round(r.height * s);
          f.getContext("2d").drawImage(r, 0, 0, f.width, f.height); ok(f.toDataURL("image/png"));
        }; img.src = url;
      });
    });
  }
  var instantaneo = null;
  function mudou() {
    if (E && perm(telaAtual) !== "editar") {
      // usuário só pode ver esta tela: desfaz a alteração, mas mantém o registro de uso (LGPD)
      var log = E.lgpd; E = JSON.parse(instantaneo); E.lgpd = log;
      toast("Você só pode ver esta área. Peça ao administrador para liberar alterações.");
      RENDER[telaAtual] && RENDER[telaAtual]();
      clearTimeout(timerSalvar); timerSalvar = setTimeout(salvarAgora, 600);
      return;
    }
    instantaneo = null;
    $("statusSalvo").textContent = "salvando…";
    clearTimeout(timerSalvar); timerSalvar = setTimeout(salvarAgora, 600);
  }
  function salvarAgora() {
    clearTimeout(timerSalvar);
    if (!E || !Cofre.aberto()) return salvando;
    var copia = E;
    var cofre = Cofre, rede = REDE;
    salvando = salvando.then(function () {
      if (rede) { Rede.carimbar(baseRede, copia); baseRede = JSON.stringify(copia); }
      return cofre.selar(copia);
    }).then(function (t) {
      if (!rede) return host("salvarCofre", t);
      return host("redeGravar", { pasta: rede.pasta, cong: rede.cong, texto: t }).then(function (r) { if (r && r.nome) conhecidos[r.nome] = r.alterado; });
    })
      .then(function () { $("statusSalvo").textContent = rede ? "✓ salvo na rede" : "✓ salvo"; instantaneo = JSON.stringify(E); })
      .catch(function (e) { $("statusSalvo").textContent = "⚠ erro ao salvar"; alerta("Não consegui salvar os dados: " + e.message); });
    return salvando;
  }
  window.exibraSalvarTudo = function () { return salvarAgora(); };

  // bloqueio automático por inatividade
  var ultimoUso = Date.now();
  ["mousemove", "keydown", "mousedown", "wheel"].forEach(function (ev) { document.addEventListener(ev, function () { ultimoUso = Date.now(); }, { passive: true }); });
  setInterval(function () {
    if (!E) return;
    var min = +(E.config.bloqueioMin || 0);
    if (min > 0 && Date.now() - ultimoUso > min * 60000) bloquear();
  }, 15000);
  document.addEventListener("keydown", function (e) {
    if (e.ctrlKey && (e.key === "l" || e.key === "L") && E) { e.preventDefault(); bloquear(); }
    if (e.key === "Escape" && !$("modal").hidden) fecharModal(null);
  });
  function bloquear() {
    (VOLTA ? voltarSede() : Promise.resolve()).then(salvarAgora).then(function () {
      Cofre.fechar(); E = null; $("app").hidden = true; $("conteudo").innerHTML = "";
      preencherUsuarios(); $("avisoConversao").hidden = true;
      mostrarCofre("cofreAbrir"); $("senhaAbrir").value = ""; $("senhaAbrir").focus();
    });
  }
  $("btnBloquear").onclick = bloquear;

  // ============================================================ entrada (cofre)
  function mostrarCofre(passo) {
    $("telaCofre").hidden = false;
    ["cofreCarregando", "cofreAbrir", "cofreRecuperar", "cofreCriar", "cofreChaveRec", "cofreRede", "cofreConvite"].forEach(function (p) { $(p).hidden = p !== passo; });
  }
  function preencherUsuarios() {
    var lista = Cofre.listaUsuarios(), sel = $("usuarioAbrir");
    sel.hidden = !lista.length;
    var ultimo = null; try { ultimo = localStorage.getItem("central-ultimo-usuario"); } catch (e) { }
    sel.innerHTML = lista.map(function (u) { return '<option value="' + esc(u.id) + '"' + (u.id === ultimo ? " selected" : "") + ">" + esc(u.nome) + (u.admin ? " (administrador)" : "") + "</option>"; }).join("");
    function dica() { var u = lista.find(function (x) { return x.id === sel.value; }); $("dicaSenha").hidden = !(u && u.dica); $("dicaSenha").textContent = u && u.dica ? "Dica: " + u.dica : ""; }
    sel.onchange = function () { dica(); $("senhaAbrir").focus(); }; dica();
  }
  async function iniciar() {
    var conv = await host("convitePendente").catch(function () { return null; });
    if (conv && Cofre.suportado) return aplicarConvite(conv);
    var est = await host("redeEstado").catch(function () { return null; });
    if (est && Cofre.suportado) { REDE = est; return iniciarRede(); }
    if (!Cofre.suportado) { mostrarCofre("cofreCarregando"); $("cofreCarregando").innerHTML = "<p class='erro'>Este computador não tem suporte a criptografia no navegador interno. Atualize o Microsoft Edge WebView2.</p>"; return; }
    var texto = await host("carregarCofre").catch(function () { return null; });
    if (texto) {
      try {
        var info = Cofre.carregarTexto(texto);
        preencherUsuarios();
        if (info.versao === 1) { $("dicaSenha").hidden = !info.dica; $("dicaSenha").textContent = "Dica: " + info.dica; }
        mostrarCofre("cofreAbrir"); $("senhaAbrir").focus();
      } catch (e) { mostrarCofre("cofreCarregando"); $("cofreCarregando").innerHTML = "<p class='erro'>" + esc(e.message) + "</p>"; }
    } else {
      mostrarCofre("cofreCriar");
      host("usuarioWindows").then(function (u) { if (u && !$("criarUsuario").value) $("criarUsuario").value = u; });
    }
  }
  // ---- rede: abre os arquivos de todos os computadores desta congregação
  function rodapeRede() { var r = document.querySelector(".cofre-rodape"); if (r) r.textContent = "Os dados ficam criptografados (AES-256) na pasta da rede no Google Drive. Este computador também guarda cópias de segurança diárias."; }
  async function iniciarRede() {
    mostrarCofre("cofreCarregando"); rodapeRede();
    try {
      var info = await host("redeInfo", { pasta: REDE.pasta });
      var c = info && info.info && (info.info.congregacoes || []).concat([{ id: "sede", nome: info.info.nome + " (SEDE)" }]).find(function (x) { return x.id === REDE.cong; });
      nomeCong = c ? c.nome : REDE.cong;
      $("redeLogin").hidden = false; $("redeLogin").innerHTML = "🌐 <b>" + esc(nomeCong) + "</b>" + (info && info.info ? " · rede " + esc(info.info.nome) : "");
      var arqs = await host("redeLer", { pasta: REDE.pasta, cong: REDE.cong });
      $("lnkSairRede").hidden = false;
      if (!arqs || !arqs.length) {   // congregação ainda sem dados: cria aqui e liga à SEDE
        mostrarCofre("cofreCriar"); $("criarNome").value = c ? c.nome : ""; $("lnkEntrarRede").hidden = true;
        host("usuarioWindows").then(function (u) { if (u && !$("criarUsuario").value) $("criarUsuario").value = u; });
        return;
      }
      arqs.forEach(function (a) { conhecidos[a.nome] = a.alterado; });
      Cofre.carregarVarios(arqs, REDE.dispositivo + ".exibra");
      preencherUsuarios(); mostrarCofre("cofreAbrir"); $("senhaAbrir").focus();
    } catch (e) {
      mostrarCofre("cofreCarregando");
      $("cofreCarregando").innerHTML = "<p class='erro'>" + esc(e.message) + "</p><p class='sutil'>Confira se o Google Drive está aberto e sincronizado e tente de novo.</p>" +
        "<button class='secundario' id='btnTentarRede'>Tentar de novo</button> <button class='link' id='btnSemRede'>Usar este computador sem a rede</button>";
      $("btnTentarRede").onclick = iniciarRede;
      $("btnSemRede").onclick = sairDaRede;
    }
  }
  async function sairDaRede() {
    if (!(await confirmar("Este computador deixa de usar a pasta da rede e volta a usar os dados guardados só nele. Os dados da rede continuam na pasta. Continuar?", "Sair da rede"))) return;
    await host("redeConfigurar", null); location.reload();
  }
  $("lnkSairRede").onclick = sairDaRede;
  // ---- convite da SEDE: configura tudo sozinho (acha a pasta, escolhe a congregação e o usuário)
  var conviteAtual = null, timerProcura = null;
  async function aplicarConvite(c) {
    if (!c || c.formato !== "exibra-convite" || !c.rede || !c.cong) { mostrarCofre("cofreCriar"); toast("Este arquivo não é um convite da Exibra Central."); return; }
    conviteAtual = c; clearTimeout(timerProcura); rodapeRede();
    mostrarCofre("cofreConvite");
    $("convTitulo").innerHTML = "📨 Convite para <b>" + esc(c.cong.nome) + "</b><br><span class='sutil'>Rede " + esc(c.rede.nome) + "</span>";
    procurarPastaConvite();
  }
  async function procurarPastaConvite() {
    var c = conviteAtual; if (!c) return;
    $("convPassos").innerHTML = "<p class='sutil'>Procurando a pasta da rede neste computador…</p>"; $("convAcoes").innerHTML = "";
    var pasta = await host("redeProcurar", { id: c.rede.id, nomePasta: c.pastaNome || "Exibra Rede" }).catch(function () { return null; });
    if (pasta) return ligarConvite(pasta);
    var temDrive = await host("googleDriveInstalado").catch(function () { return true; });
    var conta = c.conta ? "<b>" + esc(c.conta) + "</b>" : "a conta Google da rede (a SEDE passa o e-mail e a senha)";
    $("convPassos").innerHTML = temDrive
      ? "<ol class='passos'><li>Abra o <b>Google Drive</b> (ícone perto do relógio) e entre com " + conta + ".</li><li>Espere a pasta <b>" + esc(c.pastaNome || "Exibra Rede") + "</b> aparecer. <b>Eu continuo sozinho</b> assim que ela chegar.</li></ol>"
      : "<ol class='passos'><li>Este computador ainda não tem o <b>Google Drive</b>. Clique em instalar (leva uns minutos).</li><li>Depois entre nele com " + conta + ".</li></ol>";
    $("convAcoes").innerHTML = (temDrive ? "" : "<button class='primario largo' id='convInstalar'>⬇️ Instalar o Google Drive</button>") +
      "<button class='secundario largo' id='convDeNovo'>Procurar de novo</button><button class='link' id='convManual'>Escolher a pasta manualmente</button>";
    if ($("convInstalar")) $("convInstalar").onclick = async function () {
      this.disabled = true; this.textContent = "Baixando e instalando o Google Drive…";
      try { await host("instalarGoogleDrive"); toast("Google Drive instalado. Entre com a conta da rede."); } catch (e) { toast("Não consegui instalar: " + e.message); }
      procurarPastaConvite();
    };
    $("convDeNovo").onclick = procurarPastaConvite;
    $("convManual").onclick = async function () {
      var p = await host("escolherPasta", { titulo: "Escolha a pasta da rede" }); if (!p) return;
      var inf = await host("redeInfo", { pasta: p }).catch(function () { return null; });
      if (!inf || !inf.info || inf.info.id !== c.rede.id) return toast("Esta não é a pasta da rede do convite.");
      ligarConvite(p);
    };
    timerProcura = setTimeout(procurarPastaConvite, 6000);   // fica tentando enquanto o Drive sincroniza
  }
  async function ligarConvite(pasta) {
    var c = conviteAtual; clearTimeout(timerProcura); conviteAtual = null;
    REDE = await host("redeConfigurar", { pasta: pasta, cong: c.cong.id, papel: "congregacao" });
    try { if (c.usuario && c.usuario.id) { localStorage.setItem("central-ultimo-usuario", c.usuario.id); localStorage.setItem("central-trocar-senha", c.usuario.id); } } catch (e) { }
    toast("Pasta da rede encontrada. Entre com a senha que a SEDE passou.");
    iniciarRede();
  }
  async function abrirConviteArquivo() {
    var arq = await escolherArquivo(".exibra-convite,application/json"); if (!arq) return;
    try { aplicarConvite(JSON.parse(await arq.text())); } catch (e) { toast("Este arquivo não é um convite válido."); }
  }
  // primeiro acesso pelo convite: troca a senha inicial e leva para os departamentos
  async function primeiroAcesso(senhaAtual) {
    var u = Cofre.usuario(); if (!u) return;
    var flag = null; try { flag = localStorage.getItem("central-trocar-senha"); } catch (e) { }
    if (flag !== u.id) return;
    var r = await modal("Bem-vindo(a) à rede! Crie a sua senha", "<p>A senha que a SEDE passou é provisória. Crie a sua agora (mínimo 8 caracteres).</p>" +
      '<label>Nova senha<input type="password" id="paS1"></label><label>Repita<input type="password" id="paS2"></label><label>Dica (opcional)<input id="paDica"></label>',
      [{ texto: "Depois", valor: null }, { texto: "Salvar senha", classe: "primario", validar: function () { return $("paS1").value.length >= 8 && $("paS1").value === $("paS2").value || (toast("A senha precisa ter 8 caracteres e ser igual nos dois campos."), false); }, valor: function () { return { s: $("paS1").value, d: val("paDica") }; } }]);
    if (!r) return;
    try { await Cofre.trocarMinhaSenha(senhaAtual, r.s, r.d); D.registrarLgpd(E, "Senha provisória trocada", u.nome); await salvarAgora(); localStorage.removeItem("central-trocar-senha"); }
    catch (e) { return alerta(e.message); }
    if (u.admin) {
      ir("usuarios");
      await modal("Pronto!", "<p>Senha trocada. Agora crie o acesso de cada departamento da congregação (secretaria, tesouraria, louvor…) com os <b>modelos prontos</b>: clique em <b>＋ Novo usuário</b>.</p>", [{ texto: "Entendi", classe: "primario", valor: true }]);
    } else toast("Senha trocada.");
  }

  // estado pronto para a tela (migração + diretório para quem não vê a secretaria)
  function prepararEstado(dados) {
    var est = D.migrar(dados || D.novoEstado());
    var u = Cofre.usuario(); if (u) est.usuario = u.nome;
    if (Cofre.areasAbertas().indexOf("secretaria") < 0) {
      est.membros = (est.diretorio || []).map(function (d) {
        return Object.assign(D.novoMembro(), { id: d.id, nome: d.nome, nascimento: d.aniv ? "1900-" + d.aniv : "", cargo: d.cargo, ministerios: d.ministerios || [], funcoes: d.funcoes || [], disponibilidade: d.disponibilidade || { dias: [], indisponivel: [] } });
      });
    }
    est.comunicados = est.comunicados || [];
    return est;
  }
  // a cada 45 s (e ao voltar para a janela) vê se outro computador gravou algo e junta
  var sincronizando = false, renderPendente = false;
  async function sincronizar() {
    if (!REDE || !E || !Cofre.aberto() || sincronizando) return;
    sincronizando = true;
    try {
      var lista = await host("redeListar", { pasta: REDE.pasta, cong: REDE.cong }) || [], meu = REDE.dispositivo + ".exibra";
      var novos = lista.filter(function (a) { return a.nome !== meu && conhecidos[a.nome] !== a.alterado; }).map(function (a) { return a.nome; });
      if (!novos.length) return;
      var arqs = await host("redeLer", { pasta: REDE.pasta, cong: REDE.cong, somente: novos }) || [];
      if (!arqs.length) return;
      Rede.carimbar(baseRede, E);   // marca o que foi alterado aqui e ainda não foi gravado
      var estados = await Cofre.atualizarCom(arqs);
      arqs.forEach(function (a) { conhecidos[a.nome] = a.alterado; });
      var junto = Rede.juntar([E].concat(estados));
      if (JSON.stringify(junto) === JSON.stringify(E)) return;
      var naoSalvo = baseRede !== JSON.stringify(E);
      E = prepararEstado(junto); baseRede = JSON.stringify(E); instantaneo = JSON.stringify(E);
      if (naoSalvo) mudou();
      $("statusSalvo").textContent = "↻ atualizado " + new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
      redesenharQuandoPuder();
    } catch (e) { $("statusSalvo").textContent = "⚠ rede: " + e.message.slice(0, 60); }
    finally { sincronizando = false; }
  }
  function redesenharQuandoPuder() {
    var ativo = document.activeElement;
    if (!$("modal").hidden || (ativo && /INPUT|TEXTAREA|SELECT/.test(ativo.tagName) && $("conteudo").contains(ativo))) { renderPendente = true; return; }
    renderPendente = false; var y = $("conteudo").scrollTop; ir(telaAtual); $("conteudo").scrollTop = y;
  }
  setInterval(function () { sincronizar(); if (renderPendente) redesenharQuandoPuder(); }, 45000);
  window.addEventListener("focus", function () {
    sincronizar();
    // convite aberto com dois cliques enquanto a Central já estava aberta
    host("convitePendente").then(function (cv) {
      if (!cv) return;
      if (E) bloquear();
      setTimeout(function () { aplicarConvite(cv); }, E ? 900 : 0);
    }).catch(function () { });
  });

  // SEDE entrando numa congregação: troca o cofre e os dados; a gravação vai para a pasta dela
  async function entrarCongregacao(inst, estado, c) {
    if (VOLTA) await voltarSede(true);
    await salvarAgora();
    VOLTA = { E: E, cofre: window.Cofre, rede: REDE, base: baseRede, conhecidos: conhecidos, tela: telaAtual, nome: nomeCong };
    window.Cofre = inst; REDE = Object.assign({}, REDE, { cong: c.id, dentro: true }); conhecidos = Object.assign({}, c.conhecidos || {});
    nomeCong = c.nome;
    entrar(estado);
    $("bannerRede").hidden = false;
    $("bannerRede").innerHTML = "🌐 Você está em <b>" + esc(c.nome) + "</b> como SEDE. Tudo o que mudar aqui vai para a congregação. <button id='btnVoltarSede' class='primario pequeno'>⬅ Voltar para a SEDE</button>";
    $("btnVoltarSede").onclick = function () { voltarSede(); };
  }
  async function voltarSede(semTela) {
    if (!VOLTA) return;
    await salvarAgora();
    var v = VOLTA; VOLTA = null;
    window.Cofre = v.cofre; REDE = v.rede; baseRede = v.base; conhecidos = v.conhecidos; nomeCong = v.nome;
    $("bannerRede").hidden = true;
    if (semTela) { E = v.E; return; }
    E = v.E; instantaneo = JSON.stringify(E);
    $("nomeIgrejaMenu").textContent = E.igreja.nome || "";
    montarMenu(); ir("rede");
  }

  // arquivos da versão anterior (uma senha só) viram o formato com usuários
  async function converterSePreciso(dados) {
    if (!Cofre.precisaConverter()) return false;
    var est = D.migrar(dados || D.novoEstado());
    var rec = await Cofre.converter(est.usuario || "Administrador", est);
    E = est; await salvarAgora();
    $("avisoConversao").hidden = false;
    chaveRecPendente = rec; $("chaveRecTexto").textContent = rec; mostrarCofre("cofreChaveRec");
    return true;
  }
  $("cofreAbrir").onsubmit = async function (ev) {
    ev.preventDefault(); $("erroAbrir").textContent = "";
    var b = this.querySelector("button[type=submit]"); b.disabled = true; b.textContent = "Abrindo…";
    try {
      var dados = await Cofre.entrar(val("usuarioAbrir"), $("senhaAbrir").value);
      if (REDE) { var todos = await Cofre.lerTodos(); dados = Rede.juntar(todos.length ? todos : [dados]) || dados; }
      try { localStorage.setItem("central-ultimo-usuario", val("usuarioAbrir")); } catch (e) { }
      var senhaUsada = $("senhaAbrir").value;
      if (!(await converterSePreciso(dados))) { entrar(dados); setTimeout(function () { primeiroAcesso(senhaUsada); }, 300); }
    }
    catch (e) { $("erroAbrir").textContent = e.message; }
    b.disabled = false; b.textContent = "Entrar";
  };
  $("lnkEsqueci").onclick = function () { mostrarCofre("cofreRecuperar"); };
  $("lnkVoltarSenha").onclick = function () { mostrarCofre("cofreAbrir"); };
  $("cofreRecuperar").onsubmit = async function (ev) {
    ev.preventDefault(); $("erroRec").textContent = "";
    if (val("recNova").length < 8) { $("erroRec").textContent = "A nova senha precisa ter pelo menos 8 caracteres."; return; }
    try {
      var dados = await Cofre.abrirComRecuperacao(val("recChave"), $("recNova").value);
      if (await converterSePreciso(dados)) return;
      entrar(dados); D.registrarLgpd(E, "Senha do administrador trocada", "usando a chave de recuperação"); mudou();
      toast("Senha do administrador trocada. Use a nova senha da próxima vez.");
    } catch (e) { $("erroRec").textContent = e.message; }
  };
  var chaveRecPendente = null;
  $("cofreCriar").onsubmit = async function (ev) {
    ev.preventDefault(); $("erroCriar").textContent = "";
    var s1 = $("criarSenha").value, s2 = $("criarSenha2").value;
    if (!val("criarNome")) { $("erroCriar").textContent = "Digite o nome da igreja ou organização."; return; }
    if (s1.length < 8) { $("erroCriar").textContent = "A senha precisa ter pelo menos 8 caracteres."; return; }
    if (s1 !== s2) { $("erroCriar").textContent = "As senhas não são iguais."; return; }
    var est = D.novoEstado(val("criarNome"), val("criarUsuario"));
    D.registrarLgpd(est, "Central criada", "");
    var rec = await Cofre.criar(val("criarUsuario") || "Administrador", s1, val("criarDica"), est);
    if (REDE) {   // congregação nova na rede: a SEDE recebe acesso
      var inf = await host("redeInfo", { pasta: REDE.pasta }).catch(function () { return null; });
      if (inf && inf.info && inf.info.sedePub) await Cofre.adicionarSede(inf.info.sedePub, inf.info.nome || "SEDE");
      baseRede = null;
    }
    E = est; await salvarAgora();
    chaveRecPendente = rec; $("chaveRecTexto").textContent = rec; mostrarCofre("cofreChaveRec");
    if (est.igreja.email) $("emailRec").value = est.igreja.email;
  };
  var redeEscolhida = null;
  $("lnkEntrarRede").onclick = function () { mostrarCofre("cofreRede"); };
  $("lnkConvite").onclick = abrirConviteArquivo;
  $("lnkConvite2").onclick = abrirConviteArquivo;
  $("lnkConviteVoltar").onclick = function () { clearTimeout(timerProcura); conviteAtual = null; mostrarCofre("cofreCriar"); };
  $("lnkVoltarCriar").onclick = function () { mostrarCofre("cofreCriar"); };
  $("btnRedePasta").onclick = async function () {
    $("erroRede").textContent = "";
    var pasta = await host("escolherPasta", { titulo: "Escolha a pasta da rede (compartilhada pela SEDE)" }); if (!pasta) return;
    try {
      var inf = await host("redeInfo", { pasta: pasta });
      if (!inf || !inf.info || inf.info.formato !== "exibra-rede") { $("erroRede").textContent = "Esta pasta não tem uma rede da Exibra Central (falta o arquivo rede.json criado pela SEDE)."; return; }
      redeEscolhida = inf;
      $("redePastaTxt").textContent = "Rede: " + inf.info.nome + " · " + pasta;
      var cs = inf.info.congregacoes || [];
      $("redeCong").innerHTML = '<option value="">Qual é a sua congregação?</option>' + cs.map(function (c) { return '<option value="' + esc(c.id) + '">' + esc(c.nome) + "</option>"; }).join("") +
        '<option value="sede">' + esc(inf.info.nome) + ' (SEDE)</option>';
      $("redeCong").hidden = false; $("btnRedeLigar").disabled = true;
      if (!cs.length) $("erroRede").textContent = "A SEDE ainda não cadastrou nenhuma congregação nesta rede.";
    } catch (e) { $("erroRede").textContent = e.message; }
  };
  $("redeCong").onchange = function () { $("btnRedeLigar").disabled = !this.value; };
  $("btnRedeLigar").onclick = async function () {
    try { REDE = await host("redeConfigurar", { pasta: redeEscolhida.pasta, cong: val("redeCong"), papel: val("redeCong") === "sede" ? "sede" : "congregacao" }); iniciarRede(); }
    catch (e) { $("erroRede").textContent = e.message; }
  };

  $("chkAnotei").onchange = function () { $("btnContinuarRec").disabled = !this.checked; };
  // abre o programa de e-mail (Exibra Mail) com a chave pronta para enviar a si mesmo
  function emailChave(chave, para) {
    var nome = E ? E.igreja.nome : "";
    var corpo = "Chave de recuperação da Exibra Central" + (nome ? " – " + nome : "") + "\n\n" + chave + "\n\n" +
      "Guarde este e-mail. Se a senha da Exibra Central for esquecida, esta chave abre os dados e permite criar uma senha nova.\n" +
      "Não encaminhe para ninguém: junto com o arquivo de dados do computador, ela dá acesso aos cadastros.\n\nGerada em " + D.dataBR(D.hojeISO()) + ".";
    var url = "mailto:" + encodeURIComponent(para || "") + "?subject=" + encodeURIComponent("Exibra Central – chave de recuperação") + "&body=" + encodeURIComponent(corpo);
    window.__ultimoMailto = url;
    if (temHost) host("abrirLink", url); else window.location.href = url;
    if (E) { D.registrarLgpd(E, "Chave de recuperação enviada por e-mail", para || ""); }
    toast("Abri o programa de e-mail com a chave. Confira e clique em Enviar.");
  }
  $("btnEmailRec").onclick = function () {
    var para = val("emailRec");
    if (para && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(para)) { toast("Confira o e-mail digitado."); return; }
    emailChave(chaveRecPendente, para);
    $("chkAnotei").checked = true; $("btnContinuarRec").disabled = false;
  };
  $("btnCopiarRec").onclick = function () { navigator.clipboard && navigator.clipboard.writeText(chaveRecPendente); toast("Chave copiada. Cole num lugar seguro e apague depois."); };
  $("btnImprimirRec").onclick = function () {
    Docs.imprimir('<section class="pagina doc"><h1 class="doc-titulo">Exibra Central – chave de recuperação</h1><p class="doc-par">' + esc(E ? E.igreja.nome : "") +
      '</p><p class="chave-rec impressa">' + esc(chaveRecPendente) + '</p><p class="doc-par">Guarde esta folha em local seguro. Ela permite abrir os dados se a senha for esquecida. Gerada em ' + D.dataBR(D.hojeISO()) + ".</p></section>");
  };
  $("btnContinuarRec").onclick = function () { chaveRecPendente = null; $("chaveRecTexto").textContent = ""; entrar(E); };

  // ============================================================ áreas e permissões
  var AREA_CHAVES = {
    secretaria: ["membros", "visitantes", "ebd", "discipulado", "atas", "documentos"],
    financeiro: ["financeiro"],
    patrimonio: ["patrimonio"],
    rede: ["rede"]
  };
  // separa o estado por área para o cofre cifrar cada parte com a sua chave
  function separador(est, cofre) {
    cofre = cofre || Cofre;
    var partes = { geral: {}, secretaria: {}, financeiro: {}, patrimonio: {}, rede: {} }, dono = {};
    Object.keys(AREA_CHAVES).forEach(function (a) { AREA_CHAVES[a].forEach(function (k) { dono[k] = a; }); });
    Object.keys(est).forEach(function (k) { if (k !== "usuario" && k !== "_rede") partes[dono[k] || "geral"][k] = est[k]; });
    if (est._rede) { var cr = Rede.carimbosDaArea(est, dono); Object.keys(cr).forEach(function (a) { if (partes[a]) partes[a]._rede = cr[a]; }); }
    // diretório: só o que a escala e a programação do culto precisam (sem endereço, telefone ou ano de nascimento)
    if (cofre.areasAbertas().indexOf("secretaria") >= 0)
      partes.geral.diretorio = est.membros.filter(function (m) { return m.situacao === "ativo"; }).map(function (m) {
        return { id: m.id, nome: m.nome, aniv: m.nascimento ? m.nascimento.slice(5) : "", cargo: m.cargo, ministerios: m.ministerios, funcoes: m.funcoes || [], disponibilidade: m.disponibilidade };
      });
    return partes;
  }
  Cofre.separador = separador;
  function perm(modulo) {
    var u = Cofre.usuario(); if (!u) return "nenhum";
    if (modulo === "rede") return REDE && REDE.papel === "sede" && !VOLTA ? (u.admin ? "editar" : (u.perms.rede || "nenhum")) : "nenhum";
    if (u.admin) return "editar";
    if (modulo === "painel" || modulo === "config") return "editar";
    if (modulo === "usuarios") return "nenhum";
    return u.perms[modulo] || "nenhum";
  }
  function souAdmin() { var u = Cofre.usuario(); return !!(u && u.admin); }

  function entrar(dados) {
    E = prepararEstado(dados);
    if (REDE) baseRede = JSON.stringify(E);
    instantaneo = JSON.stringify(E);
    $("telaCofre").hidden = true; $("app").hidden = false; ultimoUso = Date.now();
    $("nomeIgrejaMenu").textContent = E.igreja.nome || "";
    montarMenu(); ir(location.hash.slice(1) || "painel");
    $("statusSalvo").textContent = "✓ salvo";
    var trocar = null; try { trocar = localStorage.getItem("central-trocar-senha"); } catch (e) { }
    if (!E.config.tourFeito && !VOLTA && !(Cofre.usuario() && trocar === Cofre.usuario().id)) setTimeout(iniciarTour, 500);
  }

  // ============================================================ menu e navegação
  var TELAS = [
    { id: "painel", nome: "Painel", ico: "painel" },
    { id: "membros", nome: "Membros", ico: "membros" },
    { id: "aniversariantes", nome: "Aniversariantes", ico: "aniversario" },
    { id: "documentos", nome: "Documentos", ico: "documentos" },
    { id: "escala", nome: "Escala", ico: "escala" },
    { id: "visitantes", nome: "Visitantes", ico: "visitantes" },
    { id: "ebd", nome: "Escola Bíblica", ico: "ebd" },
    { id: "discipulado", nome: "Discipulado", ico: "discipulado" },
    { id: "atas", nome: "Livro de atas", ico: "atas" },
    { id: "contatos", nome: "Contatos", ico: "contatos" },
    { id: "rede", nome: "Congregações", ico: "rede" },
    { id: "usuarios", nome: "Usuários e departamentos", ico: "usuarios" },
    { id: "config", nome: "Configurações", ico: "config" }
  ];
  var telaAtual = "painel";
  function montarMenu() {
    $("itensMenu").innerHTML = TELAS.filter(function (t) { return perm(t.id) !== "nenhum"; }).map(function (t) {
      return '<button class="item-menu" data-tela="' + t.id + '"><img src="img/mod-' + t.ico + '.png" alt="">' + esc(t.nome) + "</button>";
    }).join("");
    Array.prototype.forEach.call(document.querySelectorAll(".item-menu"), function (b) { b.onclick = function () { ir(b.dataset.tela); }; });
  }
  function ir(tela) {
    if (!E) return;
    if (!RENDER[tela] || perm(tela) === "nenhum") tela = "painel";
    instantaneo = JSON.stringify(E);
    telaAtual = tela; history.replaceState(null, "", "#" + tela);
    Array.prototype.forEach.call(document.querySelectorAll(".item-menu"), function (b) { b.classList.toggle("ativo", b.dataset.tela === tela); });
    $("conteudo").scrollTop = 0;
    RENDER[tela]();
    somenteLeitura($("conteudo"));
  }
  // modo "só ver": trava campos e esconde botões que alteram dados (filtros, impressão e navegação continuam)
  var LIVRES = /imprimir|imagem|relat|planilha|calend|índice|indice|lista|pdf|ver |gerar contatos|\.ics|exibra mail|◀|▶|marcar todos|nenhum|apresenta|copiar|boletim|roteiro|slides|salvar imagem|tela cheia|etiquetas|inventário/i;
  function somenteLeitura(raiz) {
    var leitura = perm(telaAtual) === "ver";
    document.body.classList.toggle("so-ver", leitura);
    if (!leitura) return;
    raiz.querySelectorAll("input, select, textarea").forEach(function (el) {
      var filtro = el.type === "search" || /^(fBusca|fSit|fMin|selMes|eMes|eAno|dTipo|dBusca|fnMes|fnAno|fnBusca|ptBusca|ebdClasse|ebdData|pgSel|cQuem|arFmt|arEst|crMin|crMsg|rTri|rAno|expQuem)$/.test(el.id) || el.classList.contains("chkP");
      if (!filtro) el.disabled = true;
    });
    raiz.querySelectorAll("button").forEach(function (b) {
      if (b.closest(".cal-dia") || b.closest(".item-menu") || b.dataset.ir || b.classList.contains("chip") || b.classList.contains("cartao-aniv") || b.classList.contains("kan-card") || b.dataset.ev || b.dataset.d) return;
      if (!LIVRES.test(b.textContent)) b.hidden = true;
    });
  }
  function cab(titulo, sub, acoes) {
    var t = TELAS.find(function (x) { return x.id === telaAtual; });
    return '<div class="cab-tela"><img class="cab-ico" src="img/mod-' + (t ? t.ico : "painel") + '.png" alt=""><div><h1>' + esc(titulo) + "</h1>" +
      (sub ? '<p class="sutil">' + sub + "</p>" : "") + '</div><span class="espaco"></span>' + (acoes || "") + "</div>";
  }
  function liga(seletor, ev, fn) { Array.prototype.forEach.call($("conteudo").querySelectorAll(seletor), function (el) { el.addEventListener(ev, function (e) { fn(el, e); }); }); }

  var RENDER = {};

  // ============================================================ PAINEL
  RENDER.painel = function () {
    var hoje = new Date(), mes = hoje.getMonth(), ativos = D.ativos(E);
    var aniv = D.aniversariantes(E, mes);
    var semana = aniv.filter(function (m) { var d = D.deISO(m.nascimento).getDate(); return d >= hoje.getDate() && d <= hoje.getDate() + 7; });
    var visit = E.visitantes.filter(function (v) { return v.status === "novo"; });
    var alertasEbd = D.alertasEbd(E);
    var chaveMes = hoje.getFullYear() + "-" + String(mes + 1).padStart(2, "0");
    var disc = E.discipulado.filter(function (d) { return D.ETAPAS.some(function (et) { return !d.etapas[et.id]; }); });
    function card(tela, ico, num, rot) {
      if (perm(tela) === "nenhum") return "";
      return '<button class="card-mod" data-ir="' + tela + '"><img src="img/mod-' + ico + '.png" alt=""><div class="card-num">' + num + '</div><div class="card-rot">' + esc(rot) + "</div></button>";
    }
    var h = cab("Olá" + (E.usuario ? ", " + esc(D.primeiroNome(E.usuario)) : "") + "!", esc(E.igreja.nome || "") + " · " + D.dataExtenso(hoje));
    h += '<div class="grade-cards">' +
      card("membros", "membros", ativos.length, "membros ativos") +
      card("aniversariantes", "aniversario", aniv.length, "aniversariantes em " + D.MESES[mes]) +
      card("visitantes", "visitantes", visit.length, "visitantes para contatar") +
      card("escala", "escala", E.escalas[chaveMes] ? "✓" : "—", E.escalas[chaveMes] ? "escala do mês pronta" : "escala do mês não gerada") +
      card("ebd", "ebd", E.ebd.classes.length, "classes na Escola Bíblica") +
      card("discipulado", "discipulado", disc.length, "pessoas em discipulado") + "</div>";
    var com = (E.comunicados || []).filter(function (c) { return Date.now() - new Date(c.data).getTime() < 45 * 864e5; }).slice(0, 4);
    if (com.length) h += '<div class="painel-caixa comunicados"><h2>📢 ' + (REDE && REDE.papel === "sede" && !VOLTA ? "Comunicados enviados às congregações" : "Da SEDE") + "</h2>" + com.map(function (c) {
      return '<div class="comunicado"><b>' + esc(c.titulo) + '</b><span class="sutil pequeno"> · ' + D.dataBR(String(c.data).slice(0, 10)) + (c.de ? " · " + esc(c.de) : "") + "</span><p>" + esc(c.texto).replace(/\n/g, "<br>") + "</p></div>";
    }).join("") + "</div>";
    h += '<div class="colunas2">';
    h += '<div class="painel-caixa"><h2>🎂 Aniversários nos próximos 7 dias</h2>' + (perm("aniversariantes") === "nenhum" && perm("culto") === "nenhum" ? '<p class="sutil">—</p>' : "") + (semana.length ? '<ul class="lista-simples">' + semana.map(function (m) {
      var d = D.deISO(m.nascimento); return "<li>" + avatar(m, 28) + "<span>" + esc(m.nome) + '</span><span class="espaco"></span><b>' + String(d.getDate()).padStart(2, "0") + "/" + String(mes + 1).padStart(2, "0") + "</b></li>";
    }).join("") + "</ul>" : '<p class="sutil">Nenhum aniversário nesta semana.</p>') + "</div>";
    var avisos = [];
    visit.slice(0, 5).forEach(function (v) { avisos.push("📞 Ligar para o visitante <b>" + esc(v.nome) + "</b>" + (v.telefone ? " (" + esc(v.telefone) + ")" : "")); });
    alertasEbd.slice(0, 5).forEach(function (a) { avisos.push("📚 <b>" + esc(a.nome) + "</b> faltou 3 domingos seguidos na classe " + esc(a.classe)); });
    if (perm("escala") !== "nenhum" && !E.escalas[chaveMes]) avisos.push("🗓️ A escala de " + D.MESES[mes] + " ainda não foi gerada.");
    if (souAdmin() && (!E.igreja.pastor || !E.igreja.cidade)) avisos.push("⚙️ Complete os dados da igreja em Configurações (eles aparecem nos documentos).");
    h += '<div class="painel-caixa"><h2>📌 Para fazer</h2>' + (avisos.length ? '<ul class="lista-avisos">' + avisos.map(function (a) { return "<li>" + a + "</li>"; }).join("") + "</ul>" : '<p class="sutil">Tudo em dia. 🙌</p>') + "</div>";
    h += "</div>";
    $("conteudo").innerHTML = h;
    liga("[data-ir]", "click", function (el) { ir(el.dataset.ir); });
  };

  // ============================================================ MEMBROS
  var filtroMembros = { busca: "", situacao: "ativo", ministerio: "" };
  RENDER.membros = function () {
    var f = filtroMembros;
    var acoes = '<button class="secundario" id="btnImportar">⬆ Importar planilha</button><button class="secundario" id="btnExportar">⬇ Exportar</button><button class="primario" id="btnNovo">＋ Novo membro</button>';
    var h = cab("Membros", E.membros.length + " cadastrados · " + D.ativos(E).length + " ativos", acoes);
    h += '<div class="filtros"><input id="fBusca" type="search" placeholder="Buscar por nome, telefone ou cargo" value="' + esc(f.busca) + '">' +
      '<select id="fSit">' + opcoes([{ v: "", t: "Todas as situações" }].concat(Object.keys(D.SITUACOES).map(function (k) { return { v: k, t: D.SITUACOES[k] }; })), f.situacao) + "</select>" +
      '<select id="fMin">' + opcoes([{ v: "", t: "Todos os ministérios" }].concat(E.ministerios.map(function (m) { return { v: m.id, t: m.nome }; })), f.ministerio) + "</select></div>";
    h += '<div id="listaMembros"></div>';
    $("conteudo").innerHTML = h;
    function desenhar() {
      var b = D.semAcento(f.busca);
      var lista = E.membros.filter(function (m) {
        if (f.situacao && m.situacao !== f.situacao) return false;
        if (f.ministerio && m.ministerios.indexOf(f.ministerio) < 0) return false;
        if (b && D.semAcento(m.nome + " " + m.telefone + " " + m.cargo + " " + m.email).indexOf(b) < 0) return false;
        return true;
      }).sort(function (a, c) { return a.nome.localeCompare(c.nome); });
      $("listaMembros").innerHTML = lista.length ? '<table class="tab tab-clique"><thead><tr><th></th><th>Nome</th><th>Idade</th><th>Telefone</th><th>Cargo</th><th>Ministérios</th><th>Situação</th></tr></thead><tbody>' +
        lista.map(function (m) {
          var mins = m.ministerios.map(function (id) { var x = E.ministerios.find(function (y) { return y.id === id; }); return x ? x.nome : ""; }).filter(Boolean).join(", ");
          var id = D.idade(m.nascimento);
          return '<tr data-id="' + m.id + '"><td>' + avatar(m) + "</td><td><b>" + esc(m.nome) + "</b></td><td>" + (id != null ? id : "") + "</td><td>" + esc(m.telefone) +
            "</td><td>" + esc(m.cargo) + "</td><td>" + esc(mins) + '</td><td><span class="selo sit-' + m.situacao + '">' + D.SITUACOES[m.situacao] + "</span></td></tr>";
        }).join("") + "</tbody></table>" :
        '<div class="vazio-3d"><img src="img/vazio-membros.png" alt=""><p>' + (E.membros.length ? "Ninguém encontrado com esses filtros." : "Nenhum membro cadastrado ainda.<br>Clique em <b>Novo membro</b> ou importe uma planilha do Excel.") + "</p></div>";
      Array.prototype.forEach.call($("listaMembros").querySelectorAll("tr[data-id]"), function (tr) { tr.onclick = function () { editarMembro(tr.dataset.id); }; });
    }
    $("fBusca").oninput = function () { f.busca = this.value; desenhar(); };
    $("fSit").onchange = function () { f.situacao = this.value; desenhar(); };
    $("fMin").onchange = function () { f.ministerio = this.value; desenhar(); };
    $("btnNovo").onclick = function () { editarMembro(null); };
    $("btnImportar").onclick = importarPlanilha;
    $("btnExportar").onclick = exportarMembros;
    desenhar();
  };

  async function editarMembro(id) {
    var orig = id ? D.membro(E, id) : null, m = JSON.parse(JSON.stringify(orig || D.novoMembro()));
    if (orig) D.registrarLgpd(E, "Ficha aberta", m.nome);
    var minsHtml = E.ministerios.map(function (mi) {
      return '<div class="min-bloco"><label class="marcar"><input type="checkbox" class="chkMin" value="' + mi.id + '"' + (m.ministerios.indexOf(mi.id) >= 0 ? " checked" : "") + "> <b>" + esc(mi.nome) + "</b></label>" +
        '<div class="funcoes">' + mi.funcoes.map(function (fu) {
          return '<label class="marcar pequeno"><input type="checkbox" class="chkFun" value="' + fu.id + '"' + ((m.funcoes || []).indexOf(fu.id) >= 0 ? " checked" : "") + "> " + esc(fu.nome) + "</label>";
        }).join("") + "</div></div>";
    }).join("") || '<p class="sutil">Cadastre ministérios na tela Escala.</p>';
    var corpo =
      '<div class="ficha"><div class="ficha-foto"><div id="fotoPrev">' + avatar(m, 120) + '</div><button class="secundario pequeno" id="btnFoto">Trocar foto</button>' +
      (m.foto ? '<button class="link" id="btnTiraFoto">remover</button>' : "") + "</div><div class='ficha-campos'>" +
      '<div class="g2"><label>Nome completo<input id="mNome" value="' + esc(m.nome) + '"></label>' +
      '<label>Situação<select id="mSit">' + opcoes(Object.keys(D.SITUACOES).map(function (k) { return { v: k, t: D.SITUACOES[k] }; }), m.situacao) + "</select></label></div>" +
      '<div class="g4"><label>Nascimento<input type="date" id="mNasc" value="' + esc(m.nascimento) + '"></label>' +
      '<label>Sexo<select id="mSexo">' + opcoes([{ v: "", t: "—" }, { v: "M", t: "Masculino" }, { v: "F", t: "Feminino" }], m.sexo) + "</select></label>" +
      '<label>Estado civil<select id="mCivil">' + opcoes(["", "Solteiro(a)", "Casado(a)", "Divorciado(a)", "Viúvo(a)", "União estável"], m.estadoCivil) + "</select></label>" +
      '<label>RG ou CPF (opcional)<input id="mDoc" value="' + esc(m.documento) + '"></label></div>' +
      '<div class="g3"><label>Telefone / WhatsApp<input id="mTel" value="' + esc(m.telefone) + '" placeholder="(61) 99999-9999"></label>' +
      '<label>E-mail<input id="mEmail" value="' + esc(m.email) + '"></label>' +
      '<label>Cargo<select id="mCargo">' + opcoes(D.CARGOS.indexOf(m.cargo) >= 0 || !m.cargo ? D.CARGOS : D.CARGOS.concat([m.cargo]), m.cargo) + "</select></label></div>" +
      '<h3>Endereço</h3><div class="g4"><label class="s2">Rua<input id="eRua" value="' + esc(m.endereco.rua) + '"></label><label>Número<input id="eNum" value="' + esc(m.endereco.numero) + '"></label>' +
      '<label>Complemento<input id="eComp" value="' + esc(m.endereco.complemento) + '"></label></div>' +
      '<div class="g4"><label>Bairro<input id="eBairro" value="' + esc(m.endereco.bairro) + '"></label><label>Cidade<input id="eCid" value="' + esc(m.endereco.cidade || E.igreja.cidade) + '"></label>' +
      '<label>UF<input id="eUf" maxlength="2" value="' + esc(m.endereco.uf || E.igreja.uf) + '"></label><label>CEP<input id="eCep" value="' + esc(m.endereco.cep) + '"></label></div>' +
      '<h3>Vida na igreja</h3><div class="g4"><label>Conversão<input type="date" id="mConv" value="' + esc(m.conversao) + '"></label>' +
      '<label>Batismo<input type="date" id="mBat" value="' + esc(m.batismo) + '"></label><label>Membro desde<input type="date" id="mDesde" value="' + esc(m.membroDesde) + '"></label>' +
      '<label>Como entrou<select id="mOrig">' + opcoes([{ v: "", t: "—" }].concat(Object.keys(D.ORIGENS).map(function (k) { return { v: k, t: D.ORIGENS[k] }; })), m.origem) + "</select></label></div>" +
      '<label>Igreja anterior<input id="mAnt" value="' + esc(m.igrejaAnterior) + '"></label>' +
      '<h3>Ministérios e funções <small class="sutil">(usados na escala automática)</small></h3><div class="mins">' + minsHtml + "</div>" +
      '<h3>Disponibilidade para a escala</h3><div class="dias">' + D.DIAS_CURTO.map(function (d, i) {
        return '<label class="marcar"><input type="checkbox" class="chkDia" value="' + i + '"' + (m.disponibilidade.dias.indexOf(i) >= 0 ? " checked" : "") + "> " + d + "</label>";
      }).join("") + '<span class="sutil pequeno">(nenhum marcado = qualquer dia)</span></div>' +
      '<label>Datas em que não pode servir (separe por vírgula, ex.: 14/03, 21/03/2027)<input id="mIndisp" value="' + esc((m.disponibilidade.indisponivel || []).map(D.dataBR).join(", ")) + '"></label>' +
      '<label>Observações<textarea id="mObs" rows="2">' + esc(m.obs) + "</textarea></label>" +
      '<label class="marcar lgpd"><input type="checkbox" id="mConsent"' + (m.consentimento ? " checked" : "") + "> A pessoa autorizou o uso destes dados pela igreja (LGPD)" +
      (m.consentimento ? ' <span class="sutil">em ' + D.dataBR(m.consentimento.slice(0, 10)) + "</span>" : "") + "</label>" +
      "</div></div>";
    var botoes = [{ texto: "Cancelar", valor: null }];
    if (orig) botoes.unshift({ texto: "Excluir", classe: "perigo esquerda", valor: "excluir" });
    function capturar() {
      return {
        nome: val("mNome"), situacao: val("mSit"), nascimento: val("mNasc"), sexo: val("mSexo"), estadoCivil: val("mCivil"), documento: val("mDoc"),
        telefone: val("mTel"), email: val("mEmail"), cargo: val("mCargo"),
        endereco: { rua: val("eRua"), numero: val("eNum"), complemento: val("eComp"), bairro: val("eBairro"), cidade: val("eCid"), uf: val("eUf").toUpperCase(), cep: val("eCep") },
        conversao: val("mConv"), batismo: val("mBat"), membroDesde: val("mDesde"), origem: val("mOrig"), igrejaAnterior: val("mAnt"), obs: val("mObs"),
        ministerios: Array.prototype.map.call(document.querySelectorAll(".chkMin:checked"), function (c) { return c.value; }),
        funcoes: Array.prototype.map.call(document.querySelectorAll(".chkFun:checked"), function (c) { return c.value; }),
        dias: Array.prototype.map.call(document.querySelectorAll(".chkDia:checked"), function (c) { return +c.value; }),
        indisp: val("mIndisp"), consent: val("mConsent")
      };
    }
    botoes.push({ texto: "Salvar", classe: "primario", valor: capturar, validar: function () { if (!val("mNome")) { toast("Digite o nome."); return false; } return true; } });
    var p = modal(orig ? "Ficha de membro" : "Novo membro", corpo, botoes, true);
    $("btnFoto").onclick = async function () {
      var a = await escolherArquivo("image/*"); if (!a) return;
      try { m.foto = await lerImagem(a, 360, 0.85); $("fotoPrev").innerHTML = avatar(m, 120); } catch (e) { toast(e.message); }
    };
    if ($("btnTiraFoto")) $("btnTiraFoto").onclick = function () { m.foto = ""; $("fotoPrev").innerHTML = avatar(m, 120); };
    var r = await p;
    if (r === "excluir") {
      if (await confirmar("Excluir " + m.nome + " de vez? Se a pessoa saiu da igreja, prefira mudar a situação para Inativo ou Transferido.", "Excluir")) {
        E.membros = E.membros.filter(function (x) { return x.id !== id; });
        D.registrarLgpd(E, "Membro excluído", m.nome); mudou(); RENDER.membros();
      }
      return;
    }
    if (!r || typeof r !== "object") return;
    var c = r;
    ["nome", "situacao", "nascimento", "sexo", "estadoCivil", "documento", "telefone", "email", "cargo", "conversao", "batismo", "membroDesde", "origem", "igrejaAnterior", "obs", "ministerios", "funcoes"].forEach(function (k) { m[k] = c[k]; });
    m.endereco = c.endereco;
    var ano = new Date().getFullYear();
    m.disponibilidade = { dias: c.dias, indisponivel: c.indisp.split(/[,;]+/).map(function (s) { s = s.trim(); if (/^\d{1,2}\/\d{1,2}$/.test(s)) s += "/" + ano; return D.lerData(s); }).filter(Boolean) };
    if (c.consent && !m.consentimento) m.consentimento = new Date().toISOString();
    if (!c.consent) m.consentimento = "";
    m.alteradoEm = new Date().toISOString();
    if (orig) Object.assign(orig, m); else E.membros.push(m);
    D.registrarLgpd(E, orig ? "Ficha alterada" : "Membro cadastrado", m.nome);
    mudou(); toast("Salvo."); RENDER[telaAtual]();
  }

  async function importarPlanilha() {
    var ok = await modal("Importar planilha", "<p>No Excel ou no Exibra Planilha, use <b>Arquivo › Salvar como › CSV</b> e escolha o arquivo aqui.</p>" +
      "<p>A primeira linha precisa ter os nomes das colunas. Reconheço: <i>Nome, Nascimento, Sexo, Estado civil, Telefone, E-mail, Endereço, Número, Bairro, Cidade, UF, CEP, Batismo, Membro desde, Cargo, Observação</i>.</p>" +
      '<p class="sutil">Nomes que já estão cadastrados são pulados.</p>', [{ texto: "Cancelar", valor: false }, { texto: "Escolher arquivo CSV", classe: "primario", valor: true }]);
    if (!ok) return;
    var a = await escolherArquivo(".csv,text/csv"); if (!a) return;
    var bytes = new Uint8Array(await a.arrayBuffer()), texto;
    try { texto = new TextDecoder("utf-8", { fatal: true }).decode(bytes); } catch (e) { texto = new TextDecoder("windows-1252").decode(bytes); }
    try {
      var r = D.importarCsv(E, texto);
      D.registrarLgpd(E, "Importação de planilha", r.novos + " pessoas de " + a.name); mudou();
      await alerta(r.novos + " pessoas importadas" + (r.ignorados ? " e " + r.ignorados + " linhas puladas (repetidas ou sem nome)" : "") + ".");
      RENDER.membros();
    } catch (e) { alerta(e.message); }
  }

  var CAMPOS_EXPORT = [
    { id: "nome", t: "Nome", f: function (m) { return m.nome; } },
    { id: "nascimento", t: "Nascimento", f: function (m) { return D.dataBR(m.nascimento); } },
    { id: "sexo", t: "Sexo", f: function (m) { return m.sexo; } },
    { id: "estadoCivil", t: "Estado civil", f: function (m) { return m.estadoCivil; } },
    { id: "telefone", t: "Telefone", f: function (m) { return m.telefone; } },
    { id: "email", t: "E-mail", f: function (m) { return m.email; } },
    { id: "endereco", t: "Endereço", f: function (m) { return D.enderecoTexto(m.endereco, true).replace(/\n/g, " – "); } },
    { id: "batismo", t: "Batismo", f: function (m) { return D.dataBR(m.batismo); } },
    { id: "membroDesde", t: "Membro desde", f: function (m) { return D.dataBR(m.membroDesde); } },
    { id: "cargo", t: "Cargo", f: function (m) { return m.cargo; } },
    { id: "situacao", t: "Situação", f: function (m) { return D.SITUACOES[m.situacao]; } },
    { id: "documento", t: "Documento", f: function (m) { return m.documento; } }
  ];
  async function exportarMembros() {
    var padrao = ["nome", "telefone", "cargo", "situacao"];
    var r = await modal("Exportar membros (planilha CSV)",
      '<p>Escolha só os campos necessários. <span class="sutil">Pela LGPD, compartilhe o mínimo de dados pessoais; a exportação fica registrada.</span></p><div class="g3">' +
      CAMPOS_EXPORT.map(function (c) { return '<label class="marcar"><input type="checkbox" class="chkExp" value="' + c.id + '"' + (padrao.indexOf(c.id) >= 0 ? " checked" : "") + "> " + c.t + "</label>"; }).join("") +
      '</div><label>Quem<select id="expQuem">' + opcoes([{ v: "ativo", t: "Só ativos" }, { v: "", t: "Todos" }], "ativo") + "</select></label>",
      [{ texto: "Cancelar", valor: null }, { texto: "Exportar", classe: "primario", valor: function () { return { campos: Array.prototype.map.call(document.querySelectorAll(".chkExp:checked"), function (c) { return c.value; }), quem: val("expQuem") }; } }]);
    if (!r || !r.campos.length) return;
    var cs = CAMPOS_EXPORT.filter(function (c) { return r.campos.indexOf(c.id) >= 0; });
    var lista = E.membros.filter(function (m) { return !r.quem || m.situacao === r.quem; }).sort(function (a, b) { return a.nome.localeCompare(b.nome); });
    var csv = D.csvGerar(cs.map(function (c) { return c.t; }), lista.map(function (m) { return cs.map(function (c) { return c.f(m); }); }));
    D.registrarLgpd(E, "Exportação CSV", lista.length + " pessoas; campos: " + cs.map(function (c) { return c.t; }).join(", ")); mudou();
    salvarArquivo("membros-" + D.hojeISO() + ".csv", textoB64(csv), true);
  }

  // ============================================================ ANIVERSARIANTES
  var mesAniv = new Date().getMonth();
  RENDER.aniversariantes = function () {
    var lista = D.aniversariantes(E, mesAniv);
    var acoes = '<select id="selMes">' + opcoes(D.MESES.map(function (n, i) { return { v: i, t: n.charAt(0).toUpperCase() + n.slice(1) }; }), mesAniv) + "</select>";
    var h = cab("Aniversariantes", lista.length + " em " + D.MESES[mesAniv], acoes);
    h += '<div class="barra-acoes"><button class="primario" id="btnPpt">🎞️ Apresentação (.pptx)</button><button class="secundario" id="btnImg">🖼️ Imagem para WhatsApp</button>' +
      '<button class="secundario" id="btnTexto">📋 Copiar texto para o boletim</button><button class="secundario" id="btnImprAniv">🖨️ Imprimir lista</button></div>';
    h += lista.length ? '<div class="grade-aniv">' + lista.map(function (m) {
      var d = D.deISO(m.nascimento), id = m.nascimento.indexOf("1900-") === 0 ? null : D.idade(m.nascimento, new Date(new Date().getFullYear(), mesAniv, d.getDate()));
      return '<div class="cartao-aniv">' + avatar(m, 64) + '<div><b>' + esc(m.nome) + '</b><div class="sutil">dia ' + String(d.getDate()).padStart(2, "0") + (id != null ? " · " + id + " anos" : "") + "</div>" +
        (m.telefone ? '<div class="sutil">' + esc(m.telefone) + "</div>" : "") + "</div></div>";
    }).join("") + "</div>" : '<div class="vazio-3d"><img src="img/mod-aniversario.png" alt=""><p>Nenhum aniversariante ativo em ' + D.MESES[mesAniv] + ".</p></div>";
    $("conteudo").innerHTML = h;
    $("selMes").onchange = function () { mesAniv = +this.value; RENDER.aniversariantes(); };
    $("btnPpt").onclick = async function () {
      if (!lista.length) return toast("Nenhum aniversariante neste mês.");
      this.disabled = true; this.textContent = "Gerando…";
      try { var b64 = await Docs.pptAniversariantes(E, mesAniv, lista); await salvarArquivo("aniversariantes-" + D.MESES[mesAniv] + ".pptx", b64, true); }
      catch (e) { alerta("Erro ao gerar: " + e.message); }
      RENDER.aniversariantes();
    };
    $("btnImg").onclick = async function () {
      if (!lista.length) return toast("Nenhum aniversariante neste mês.");
      var url = await Docs.imagemAniversariantes(E, mesAniv, lista);
      salvarArquivo("aniversariantes-" + D.MESES[mesAniv] + ".png", url.split(",")[1], true);
    };
    $("btnTexto").onclick = function () {
      var t = "🎂 Aniversariantes de " + D.MESES[mesAniv] + "\n" + lista.map(function (m) { return String(D.deISO(m.nascimento).getDate()).padStart(2, "0") + " – " + m.nome; }).join("\n") +
        "\n\nParabéns! Que o Senhor abençoe cada um de vocês.";
      navigator.clipboard.writeText(t).then(function () { toast("Texto copiado. Cole no boletim ou no WhatsApp."); });
    };
    $("btnImprAniv").onclick = function () {
      Docs.imprimir(Docs.tabelaSimples(E, "Aniversariantes de " + D.MESES[mesAniv], ["Dia", "Nome", "Telefone"],
        lista.map(function (m) { return [String(D.deISO(m.nascimento).getDate()).padStart(2, "0"), m.nome, m.telefone]; })));
    };
  };

  // ============================================================ DOCUMENTOS EM LOTE
  var docSel = { tipo: "certificado", ids: {}, busca: "", extra: { destino: "", motivo: "", validade: "30" } };
  RENDER.documentos = function () {
    var tipos = Object.keys(Docs.TIPOS).map(function (k) { return { v: k, t: Docs.TIPOS[k].nome }; });
    var h = cab("Documentos", "Escolha o tipo, marque as pessoas e imprima ou salve em PDF. Tudo sai com os dados da igreja.");
    h += '<div class="docs-layout"><div class="docs-esq">' +
      '<label>Documento<select id="dTipo">' + opcoes(tipos, docSel.tipo) + "</select></label>" +
      '<div id="dExtras"></div>' +
      '<div class="linha"><input id="dBusca" type="search" placeholder="Filtrar pessoas" value="' + esc(docSel.busca) + '"><button class="link" id="dTodos">marcar todos</button><button class="link" id="dNenhum">nenhum</button></div>' +
      '<div id="dPessoas" class="lista-marcar"></div>' +
      '<button class="primario largo" id="dImprimir">🖨️ Imprimir / Salvar PDF</button>' +
      '<p class="sutil pequeno">Na janela de impressão, escolha a impressora ou <b>Salvar como PDF</b>. Para carteirinhas e etiquetas, use escala 100%.</p>' +
      '</div><div class="docs-dir"><div class="sutil">Prévia</div><div id="dPrevia" class="previa"></div></div></div>';
    h += '<h2 class="sub-tit">Documentos emitidos</h2><div id="dRegistro"></div>';
    $("conteudo").innerHTML = h;

    function extras() {
      var t = docSel.tipo, ex = docSel.extra, x = "";
      if (t === "recomendacao" || t === "transferencia" || t === "frequencia")
        x += '<label>' + (t === "transferencia" ? "Igreja de destino" : t === "recomendacao" ? "Destino (opcional)" : "Finalidade (opcional, ex.: para o trabalho)") +
          '<input id="dDestino" value="' + esc(ex.destino) + '"></label>';
      if (["recomendacao", "transferencia", "declaracao", "frequencia"].indexOf(t) >= 0)
        x += '<label>Texto adicional (opcional)<textarea id="dMotivo" rows="2">' + esc(ex.motivo) + "</textarea></label>";
      if (t === "recomendacao") x += '<label>Validade (dias)<input id="dValidade" type="number" min="1" value="' + esc(ex.validade) + '"></label>';
      if (t === "carteirinha") x += '<label>Validade da carteirinha<input id="dValCart" value="' + esc(ex.valCart || ("12/" + (new Date().getFullYear() + 1))) + '"></label>';
      $("dExtras").innerHTML = x;
      ["dDestino", "dMotivo", "dValidade", "dValCart"].forEach(function (id) {
        if ($(id)) $(id).oninput = function () { var k = { dDestino: "destino", dMotivo: "motivo", dValidade: "validade", dValCart: "valCart" }[id]; ex[k] = this.value; previa(); };
      });
    }
    function pessoas() {
      var b = D.semAcento(docSel.busca);
      return E.membros.filter(function (m) { return m.situacao === "ativo" || docSel.tipo === "transferencia"; })
        .filter(function (m) { return !b || D.semAcento(m.nome).indexOf(b) >= 0; })
        .sort(function (a, c) { return a.nome.localeCompare(c.nome); });
    }
    function listaPessoas() {
      var l = pessoas();
      $("dPessoas").innerHTML = l.map(function (m) {
        var aviso = docSel.tipo === "certificado" && !m.batismo ? ' <span class="selo aviso">sem data de batismo</span>' :
          (docSel.tipo === "etiquetas" || docSel.tipo === "envelopes") && !m.endereco.rua ? ' <span class="selo aviso">sem endereço</span>' : "";
        return '<label class="marcar"><input type="checkbox" class="chkP" value="' + m.id + '"' + (docSel.ids[m.id] ? " checked" : "") + "> " + esc(m.nome) + aviso + "</label>";
      }).join("") || '<p class="sutil">Nenhuma pessoa ativa cadastrada.</p>';
      Array.prototype.forEach.call(document.querySelectorAll(".chkP"), function (c) { c.onchange = function () { if (c.checked) docSel.ids[c.value] = true; else delete docSel.ids[c.value]; previa(); }; });
    }
    function selecionados() { return pessoas().filter(function (m) { return docSel.ids[m.id]; }); }
    function html(lista, numerar) {
      var t = docSel.tipo, ex = docSel.extra;
      if (t === "carteirinha") return Docs.carteirinhas(lista, E, ex.valCart || ("12/" + (new Date().getFullYear() + 1)));
      if (t === "etiquetas") return Docs.etiquetas(lista);
      if (t === "envelopes") return Docs.envelopes(lista, E);
      if (t === "contato") return Docs.listaContatos(lista, E);
      return lista.map(function (m) {
        var num = numerar ? numerar(m) : "000/" + new Date().getFullYear();
        return Docs.paginaDocumento(t, m, E, num, ex);
      }).join("");
    }
    function previa() {
      var l = selecionados();
      var exemplo = l.length ? l.slice(0, docSel.tipo === "carteirinha" || docSel.tipo === "etiquetas" ? 30 : 1) : [Object.assign(D.novoMembro(), { nome: "Nome da Pessoa", sexo: "F", nascimento: "1990-05-12", batismo: "2010-08-15", membroDesde: "2010-08-15", endereco: { rua: "Rua Exemplo", numero: "100", bairro: "Centro", cidade: E.igreja.cidade || "Cidade", uf: E.igreja.uf || "UF", cep: "00000-000" } })];
      var tam = (Docs.TIPOS[docSel.tipo].tamanho || "A4").replace("A4 landscape", "a4l");
      $("dPrevia").className = "previa previa-" + (tam === "a4l" ? "paisagem" : tam === "A4" ? "retrato" : "envelope");
      $("dPrevia").innerHTML = html(exemplo);
      $("dImprimir").textContent = "🖨️ Imprimir / Salvar PDF" + (l.length ? " (" + l.length + ")" : "");
    }
    function registro() {
      var r = E.documentos.registros.slice(0, 30);
      $("dRegistro").innerHTML = r.length ? '<table class="tab"><thead><tr><th>Nº</th><th>Documento</th><th>Pessoa</th><th>Data</th><th>Por</th></tr></thead><tbody>' +
        r.map(function (x) { return "<tr><td>" + esc(x.numero || "") + "</td><td>" + esc(x.nomeTipo) + "</td><td>" + esc(x.pessoa) + "</td><td>" + D.dataBR(x.data.slice(0, 10)) + "</td><td>" + esc(x.por) + "</td></tr>"; }).join("") +
        "</tbody></table>" : '<p class="sutil">Nenhum documento emitido ainda.</p>';
    }
    $("dTipo").onchange = function () { docSel.tipo = this.value; extras(); listaPessoas(); previa(); };
    $("dBusca").oninput = function () { docSel.busca = this.value; listaPessoas(); };
    $("dTodos").onclick = function () { pessoas().forEach(function (m) { docSel.ids[m.id] = true; }); listaPessoas(); previa(); };
    $("dNenhum").onclick = function () { docSel.ids = {}; listaPessoas(); previa(); };
    $("dImprimir").onclick = function () {
      var l = selecionados(); if (!l.length) return toast("Marque pelo menos uma pessoa.");
      var tipo = Docs.TIPOS[docSel.tipo];
      var numerar = tipo.seq ? function (m) {
        var n = D.proximoNumero(E, tipo.seq); D.registrarDocumento(E, docSel.tipo, tipo.nome, m.nome, n.texto); return n.texto;
      } : null;
      var conteudo = html(l, numerar);
      if (!tipo.seq) D.registrarDocumento(E, docSel.tipo, tipo.nome, l.length + " pessoa(s)", "");
      D.registrarLgpd(E, "Documentos impressos", tipo.nome + " – " + l.length + " pessoa(s)"); mudou(); registro();
      Docs.imprimir(conteudo, { tamanho: tipo.tamanho || "A4" });
    };
    extras(); listaPessoas(); previa(); registro();
  };

  // ============================================================ ESCALA
  var escRef = (function () { var d = new Date(); return { ano: d.getFullYear(), mes: d.getMonth() }; })();
  RENDER.escala = function () {
    var chave = escRef.ano + "-" + String(escRef.mes + 1).padStart(2, "0"), esc_ = E.escalas[chave];
    var acoes = '<select id="eMes">' + opcoes(D.MESES.map(function (n, i) { return { v: i, t: n }; }), escRef.mes) + '</select><input id="eAno" type="number" class="curto" value="' + escRef.ano + '">';
    var h = cab("Escala", "Ministérios: " + E.ministerios.map(function (m) { return esc(m.nome); }).join(", "), acoes);
    h += '<div class="barra-acoes"><button class="primario" id="eGerar">✨ ' + (esc_ ? "Gerar de novo" : "Gerar automaticamente") + "</button>" +
      '<button class="secundario" id="eImpr"' + (esc_ ? "" : " disabled") + '>🖨️ Imprimir / PDF</button><button class="secundario" id="eImg"' + (esc_ ? "" : " disabled") + '>🖼️ Imagem para WhatsApp</button>' +
      '<span class="espaco"></span><button class="secundario" id="eConfig">⚙️ Ministérios e cultos</button></div>';
    if (!esc_) {
      var semMin = D.ativos(E).filter(function (m) { return m.ministerios.length; }).length;
      h += '<div class="vazio-3d"><img src="img/mod-escala.png" alt=""><p>A escala de ' + D.MESES[escRef.mes] + " ainda não foi gerada.<br>" +
        (semMin ? semMin + " pessoas estão ligadas a ministérios." : "Primeiro, na ficha de cada membro, marque os <b>ministérios e funções</b> que ele serve.") + "</p></div>";
    } else {
      var datas = D.datasDoMes(E, escRef.ano, escRef.mes);
      h += '<p class="sutil">Você pode trocar qualquer pessoa na lista. Vazio (—) = ninguém disponível.</p><div class="tab-rolagem"><table class="tab escala-edit"><thead><tr><th>Culto</th>' +
        E.ministerios.map(function (m) { return "<th>" + esc(m.nome) + "</th>"; }).join("") + "</tr></thead><tbody>";
      datas.forEach(function (dc) {
        var d = D.deISO(dc.data);
        h += "<tr><td><b>" + D.DIAS_CURTO[d.getDay()] + " " + String(d.getDate()).padStart(2, "0") + "/" + String(d.getMonth() + 1).padStart(2, "0") + "</b><br><small>" + esc(dc.culto.hora + " · " + dc.culto.nome) + "</small></td>";
        E.ministerios.forEach(function (min) {
          var cands = D.ativos(E).filter(function (m) { return m.ministerios.indexOf(min.id) >= 0; }).sort(function (a, b) { return a.nome.localeCompare(b.nome); });
          h += "<td>" + esc_.itens.map(function (it, idx) {
            if (it.data !== dc.data || it.cultoId !== dc.culto.id || it.ministerioId !== min.id) return "";
            var f = min.funcoes.find(function (x) { return x.id === it.funcaoId; });
            return '<label class="esc-item"><span>' + esc(f ? f.nome : "") + '</span><select data-idx="' + idx + '">' + opcoes(cands.map(function (m) { return { v: m.id, t: D.nomeCurto(m.nome) }; }), it.membroId, "—") + "</select></label>";
          }).join("") + "</td>";
        });
        h += "</tr>";
      });
      h += "</tbody></table></div>";
      var cont = {};
      esc_.itens.forEach(function (it) { if (it.membroId) cont[it.membroId] = (cont[it.membroId] || 0) + 1; });
      h += '<h2 class="sub-tit">Quantas vezes cada um serve no mês</h2><div class="chips">' + Object.keys(cont).map(function (id) { var m = D.membro(E, id); return m ? '<span class="chip">' + esc(D.nomeCurto(m.nome)) + " <b>" + cont[id] + "</b></span>" : ""; }).join("") + "</div>";
    }
    $("conteudo").innerHTML = h;
    $("eMes").onchange = function () { escRef.mes = +this.value; RENDER.escala(); };
    $("eAno").onchange = function () { escRef.ano = +this.value || escRef.ano; RENDER.escala(); };
    $("eGerar").onclick = async function () {
      if (esc_ && !(await confirmar("Gerar de novo substitui as trocas que você fez à mão neste mês. Continuar?", "Gerar de novo"))) return;
      E.escalas[chave] = D.gerarEscala(E, escRef.ano, escRef.mes); mudou(); RENDER.escala();
      var vazios = E.escalas[chave].itens.filter(function (i) { return !i.membroId; }).length;
      toast(vazios ? "Escala gerada. " + vazios + " vagas ficaram sem ninguém disponível." : "Escala gerada.");
    };
    liga("select[data-idx]", "change", function (el) { esc_.itens[+el.dataset.idx].membroId = el.value; mudou(); });
    if ($("eImpr")) $("eImpr").onclick = function () { Docs.imprimir(Docs.escalaHtml(E, escRef.ano, escRef.mes, esc_), { tamanho: "A4 landscape" }); };
    if ($("eImg")) $("eImg").onclick = function () { salvarArquivo("escala-" + D.MESES[escRef.mes] + "-" + escRef.ano + ".png", Docs.escalaImagem(E, escRef.ano, escRef.mes, esc_).split(",")[1], true); };
    $("eConfig").onclick = configurarMinisterios;
  };

  async function configurarMinisterios() {
    var mins = JSON.parse(JSON.stringify(E.ministerios)), cultos = JSON.parse(JSON.stringify(E.cultos));
    function desenhar() {
      $("cfgMins").innerHTML = mins.map(function (m, i) {
        return '<div class="cfg-min"><div class="linha"><input class="mNome" data-i="' + i + '" value="' + esc(m.nome) + '"><button class="icone" data-delmin="' + i + '" title="Remover ministério">🗑</button></div>' +
          m.funcoes.map(function (f, j) {
            return '<div class="linha recuo"><input class="fNome" data-i="' + i + '" data-j="' + j + '" value="' + esc(f.nome) + '" placeholder="Função"><input class="fQtd curto" type="number" min="1" max="9" data-i="' + i + '" data-j="' + j + '" value="' + f.qtd + '" title="Quantas pessoas por culto"><button class="icone" data-delf="' + i + "," + j + '">✕</button></div>';
          }).join("") + '<button class="link recuo" data-addf="' + i + '">＋ função</button></div>';
      }).join("");
      $("cfgCultos").innerHTML = cultos.map(function (c, i) {
        return '<div class="linha"><select class="cDia" data-i="' + i + '">' + opcoes(D.DIAS.map(function (d, k) { return { v: k, t: d }; }), c.dia) + '</select><input class="cHora curto" type="time" data-i="' + i + '" value="' + c.hora + '"><input class="cNome" data-i="' + i + '" value="' + esc(c.nome) + '"><button class="icone" data-delc="' + i + '">✕</button></div>';
      }).join("");
      var corpo = $("modalCorpo");
      corpo.querySelectorAll(".mNome").forEach(function (x) { x.oninput = function () { mins[+x.dataset.i].nome = x.value; }; });
      corpo.querySelectorAll(".fNome").forEach(function (x) { x.oninput = function () { mins[+x.dataset.i].funcoes[+x.dataset.j].nome = x.value; }; });
      corpo.querySelectorAll(".fQtd").forEach(function (x) { x.oninput = function () { mins[+x.dataset.i].funcoes[+x.dataset.j].qtd = Math.max(1, +x.value || 1); }; });
      corpo.querySelectorAll("[data-delmin]").forEach(function (x) { x.onclick = function () { mins.splice(+x.dataset.delmin, 1); desenhar(); }; });
      corpo.querySelectorAll("[data-delf]").forEach(function (x) { x.onclick = function () { var p = x.dataset.delf.split(","); mins[+p[0]].funcoes.splice(+p[1], 1); desenhar(); }; });
      corpo.querySelectorAll("[data-addf]").forEach(function (x) { x.onclick = function () { mins[+x.dataset.addf].funcoes.push({ id: D.novoId(), nome: "", qtd: 1 }); desenhar(); }; });
      corpo.querySelectorAll(".cDia").forEach(function (x) { x.onchange = function () { cultos[+x.dataset.i].dia = +x.value; }; });
      corpo.querySelectorAll(".cHora").forEach(function (x) { x.oninput = function () { cultos[+x.dataset.i].hora = x.value; }; });
      corpo.querySelectorAll(".cNome").forEach(function (x) { x.oninput = function () { cultos[+x.dataset.i].nome = x.value; }; });
      corpo.querySelectorAll("[data-delc]").forEach(function (x) { x.onclick = function () { cultos.splice(+x.dataset.delc, 1); desenhar(); }; });
    }
    var p = modal("Ministérios e cultos", '<div class="colunas2"><div><h3>Ministérios e funções</h3><div id="cfgMins"></div><button class="secundario" id="addMin">＋ Ministério</button></div>' +
      '<div><h3>Cultos da semana</h3><div id="cfgCultos"></div><button class="secundario" id="addCulto">＋ Culto</button></div></div>',
      [{ texto: "Cancelar", valor: false }, { texto: "Salvar", classe: "primario", valor: true }], true);
    $("addMin").onclick = function () { mins.push({ id: D.novoId(), nome: "Novo ministério", funcoes: [{ id: D.novoId(), nome: "Função", qtd: 1 }] }); desenhar(); };
    $("addCulto").onclick = function () { cultos.push({ id: D.novoId(), dia: 0, hora: "19:00", nome: "Culto" }); desenhar(); };
    desenhar();
    if (!(await p)) return;
    E.ministerios = mins.filter(function (m) { return m.nome.trim(); }).map(function (m) { m.funcoes = m.funcoes.filter(function (f) { return f.nome.trim(); }); return m; });
    E.cultos = cultos.filter(function (c) { return c.nome.trim(); });
    mudou(); RENDER[telaAtual]();
  }

  // ============================================================ VISITANTES
  var STATUS_V = { novo: "Para contatar", contatado: "Contatado", visitado: "Visitado", retornou: "Voltou à igreja", membro: "Virou membro" };
  RENDER.visitantes = function () {
    var h = cab("Visitantes", "Anote quem visitou e acompanhe o contato.", '<button class="primario" id="vNovo">＋ Visitante</button>');
    var lista = E.visitantes.slice().sort(function (a, b) { return b.data.localeCompare(a.data); });
    h += lista.length ? '<table class="tab"><thead><tr><th>Data</th><th>Nome</th><th>Telefone</th><th>Convidado por</th><th>Pedido / observação</th><th>Situação</th><th></th></tr></thead><tbody>' +
      lista.map(function (v) {
        return "<tr><td>" + D.dataBR(v.data) + "</td><td><b>" + esc(v.nome) + "</b></td><td>" + esc(v.telefone) + "</td><td>" + esc(v.convidadoPor) + "</td><td>" + esc(v.obs) +
          '</td><td><select data-v="' + v.id + '" class="vSt">' + opcoes(Object.keys(STATUS_V).map(function (k) { return { v: k, t: STATUS_V[k] }; }), v.status) + "</select></td>" +
          '<td class="acoes-linha"><button class="link" data-vm="' + v.id + '">tornar membro</button><button class="icone" data-vdel="' + v.id + '" title="Excluir">🗑</button></td></tr>';
      }).join("") + "</tbody></table>" : '<div class="vazio-3d"><img src="img/mod-visitantes.png" alt=""><p>Nenhum visitante anotado.</p></div>';
    $("conteudo").innerHTML = h;
    $("vNovo").onclick = async function () {
      var r = await modal("Novo visitante", '<div class="g2"><label>Nome<input id="vNome"></label><label>Telefone<input id="vTel"></label></div>' +
        '<div class="g2"><label>Data da visita<input type="date" id="vData" value="' + D.hojeISO() + '"></label><label>Convidado por<input id="vConv"></label></div>' +
        '<label>Como conheceu a igreja<input id="vComo"></label><label>Pedido de oração / observação<textarea id="vObs" rows="2"></textarea></label>' +
        '<label class="marcar"><input type="checkbox" id="vQuer"> Deseja receber visita</label><label class="marcar lgpd"><input type="checkbox" id="vCons" checked> Autorizou o contato (LGPD)</label>',
        [{ texto: "Cancelar", valor: null }, { texto: "Salvar", classe: "primario", validar: function () { return !!val("vNome") || (toast("Digite o nome."), false); },
          valor: function () { return { id: D.novoId(), nome: val("vNome"), telefone: val("vTel"), data: val("vData") || D.hojeISO(), convidadoPor: val("vConv"), como: val("vComo"), obs: (val("vQuer") ? "Quer visita. " : "") + val("vObs"), consentimento: val("vCons") ? new Date().toISOString() : "", status: "novo" }; } }]);
      if (!r) return; E.visitantes.push(r); D.registrarLgpd(E, "Visitante anotado", r.nome); mudou(); RENDER.visitantes();
    };
    liga(".vSt", "change", function (el) { var v = E.visitantes.find(function (x) { return x.id === el.dataset.v; }); v.status = el.value; mudou(); });
    liga("[data-vdel]", "click", async function (el) {
      var v = E.visitantes.find(function (x) { return x.id === el.dataset.vdel; });
      if (await confirmar("Excluir " + v.nome + "?", "Excluir")) { E.visitantes = E.visitantes.filter(function (x) { return x !== v; }); D.registrarLgpd(E, "Visitante excluído", v.nome); mudou(); RENDER.visitantes(); }
    });
    liga("[data-vm]", "click", function (el) {
      var v = E.visitantes.find(function (x) { return x.id === el.dataset.vm; });
      var m = D.novoMembro(); m.nome = v.nome; m.telefone = v.telefone; m.obs = v.obs; m.consentimento = v.consentimento || ""; m.cargo = "Membro"; m.membroDesde = D.hojeISO();
      E.membros.push(m); v.status = "membro";
      if (!E.discipulado.some(function (d) { return d.pessoaId === m.id; }))
        E.discipulado.push({ id: D.novoId(), pessoaId: m.id, nome: m.nome, etapas: { decisao: v.data }, obs: "" });
      D.registrarLgpd(E, "Visitante virou membro", m.nome); mudou(); toast(m.nome + " foi cadastrado(a) como membro e entrou no discipulado."); editarMembro(m.id);
    });
  };

  // ============================================================ ESCOLA BÍBLICA
  var ebdRef = { classe: "", data: "" };
  function ultimoDomingo() { var d = new Date(); d.setDate(d.getDate() - d.getDay()); return D.iso(d); }
  RENDER.ebd = function () {
    var cl = E.ebd.classes;
    if (!ebdRef.classe && cl.length) ebdRef.classe = cl[0].id;
    if (!ebdRef.data) ebdRef.data = ultimoDomingo();
    var h = cab("Escola Bíblica", cl.length + " classes", '<button class="secundario" id="ebdRel">📊 Relatório trimestral</button><button class="primario" id="ebdNova">＋ Classe</button>');
    var alertas = D.alertasEbd(E);
    if (alertas.length) h += '<div class="alerta">⚠️ Faltaram 3 domingos seguidos: ' + alertas.map(function (a) { return "<b>" + esc(a.nome) + "</b> (" + esc(a.classe) + ")"; }).join(", ") + "</div>";
    if (!cl.length) h += '<div class="vazio-3d"><img src="img/mod-ebd.png" alt=""><p>Crie as classes (ex.: Adultos, Jovens, Crianças) e coloque os alunos.</p></div>';
    else {
      var c = cl.find(function (x) { return x.id === ebdRef.classe; }) || cl[0]; ebdRef.classe = c.id;
      var ch = E.ebd.chamadas.find(function (x) { return x.classeId === c.id && x.data === ebdRef.data; });
      var prof = D.membro(E, c.professorId);
      h += '<div class="filtros"><select id="ebdClasse">' + opcoes(cl.map(function (x) { return { v: x.id, t: x.nome }; }), c.id) + '</select><input type="date" id="ebdData" value="' + ebdRef.data + '">' +
        '<span class="sutil">Professor(a): ' + esc(prof ? prof.nome : "—") + ' · ' + c.alunos.length + ' alunos</span><span class="espaco"></span><button class="link" id="ebdEditar">editar classe</button></div>';
      h += '<div class="chamada">' + c.alunos.map(function (aid) {
        var m = D.membro(E, aid); if (!m) return "";
        return '<label class="aluno' + (ch && ch.presentes.indexOf(aid) >= 0 ? " presente" : "") + '"><input type="checkbox" class="chkPres" value="' + aid + '"' + (ch && ch.presentes.indexOf(aid) >= 0 ? " checked" : "") + ">" + avatar(m, 30) + "<span>" + esc(m.nome) + "</span></label>";
      }).join("") + "</div>";
      h += '<div class="barra-acoes"><button class="primario" id="ebdSalvar">Salvar chamada</button><span class="sutil" id="ebdCont"></span></div>';
      var ult = E.ebd.chamadas.filter(function (x) { return x.classeId === c.id; }).sort(function (a, b) { return b.data.localeCompare(a.data); }).slice(0, 8);
      if (ult.length) h += '<h2 class="sub-tit">Últimas chamadas</h2><div class="chips">' + ult.map(function (x) { return '<button class="chip" data-dt="' + x.data + '">' + D.dataBR(x.data) + " <b>" + x.presentes.length + "/" + c.alunos.length + "</b></button>"; }).join("") + "</div>";
    }
    $("conteudo").innerHTML = h;
    $("ebdNova").onclick = function () { editarClasse(null); };
    $("ebdRel").onclick = relatorioEbd;
    if (!cl.length) return;
    function contar() { $("ebdCont").textContent = document.querySelectorAll(".chkPres:checked").length + " presentes"; }
    $("ebdClasse").onchange = function () { ebdRef.classe = this.value; RENDER.ebd(); };
    $("ebdData").onchange = function () { ebdRef.data = this.value; RENDER.ebd(); };
    $("ebdEditar").onclick = function () { editarClasse(ebdRef.classe); };
    liga(".chkPres", "change", function (el) { el.parentNode.classList.toggle("presente", el.checked); contar(); });
    liga("[data-dt]", "click", function (el) { ebdRef.data = el.dataset.dt; RENDER.ebd(); });
    $("ebdSalvar").onclick = function () {
      var pres = Array.prototype.map.call(document.querySelectorAll(".chkPres:checked"), function (c) { return c.value; });
      var ch = E.ebd.chamadas.find(function (x) { return x.classeId === ebdRef.classe && x.data === ebdRef.data; });
      if (ch) ch.presentes = pres; else E.ebd.chamadas.push({ id: D.novoId(), classeId: ebdRef.classe, data: ebdRef.data, presentes: pres });
      mudou(); toast("Chamada salva: " + pres.length + " presentes."); RENDER.ebd();
    };
    contar();
  };
  async function editarClasse(id) {
    var c = id ? E.ebd.classes.find(function (x) { return x.id === id; }) : { id: D.novoId(), nome: "", professorId: "", alunos: [] };
    var ativos = D.ativos(E).sort(function (a, b) { return a.nome.localeCompare(b.nome); });
    var r = await modal(id ? "Editar classe" : "Nova classe", '<div class="g2"><label>Nome da classe<input id="cNome" value="' + esc(c.nome) + '"></label>' +
      '<label>Professor(a)<select id="cProf">' + opcoes(ativos.map(function (m) { return { v: m.id, t: m.nome }; }), c.professorId, "—") + "</select></label></div>" +
      '<div class="linha"><b>Alunos</b><input id="cFiltro" type="search" placeholder="Filtrar"></div><div class="lista-marcar alta">' + ativos.map(function (m) {
        return '<label class="marcar" data-n="' + esc(D.semAcento(m.nome)) + '"><input type="checkbox" class="chkAl" value="' + m.id + '"' + (c.alunos.indexOf(m.id) >= 0 ? " checked" : "") + "> " + esc(m.nome) + (D.idade(m.nascimento) != null ? ' <span class="sutil">' + D.idade(m.nascimento) + " anos</span>" : "") + "</label>";
      }).join("") + "</div>",
      (id ? [{ texto: "Excluir classe", classe: "perigo esquerda", valor: "excluir" }] : []).concat([{ texto: "Cancelar", valor: null }, { texto: "Salvar", classe: "primario",
        validar: function () { return !!val("cNome") || (toast("Digite o nome da classe."), false); },
        valor: function () { return { nome: val("cNome"), prof: val("cProf"), alunos: Array.prototype.map.call(document.querySelectorAll(".chkAl:checked"), function (x) { return x.value; }) }; } }]), true);
    setTimeout(function () { if ($("cFiltro")) $("cFiltro").oninput = function () { var b = D.semAcento(this.value); document.querySelectorAll("[data-n]").forEach(function (l) { l.hidden = b && l.dataset.n.indexOf(b) < 0; }); }; }, 0);
    if (r === "excluir") {
      if (await confirmar("Excluir a classe " + c.nome + " e as chamadas dela?", "Excluir")) {
        E.ebd.classes = E.ebd.classes.filter(function (x) { return x.id !== id; }); E.ebd.chamadas = E.ebd.chamadas.filter(function (x) { return x.classeId !== id; });
        ebdRef.classe = ""; mudou(); RENDER.ebd();
      }
      return;
    }
    if (!r || typeof r !== "object") return;
    c.nome = r.nome; c.professorId = r.prof; c.alunos = r.alunos;
    if (!id) E.ebd.classes.push(c);
    ebdRef.classe = c.id; mudou(); RENDER.ebd();
  }
  async function relatorioEbd() {
    var ano = new Date().getFullYear(), tri = Math.floor(new Date().getMonth() / 3) + 1;
    var r = await modal("Relatório trimestral", '<div class="g2"><label>Trimestre<select id="rTri">' + opcoes([1, 2, 3, 4].map(function (t) { return { v: t, t: t + "º trimestre" }; }), tri) +
      '</select></label><label>Ano<input id="rAno" type="number" value="' + ano + '"></label></div>',
      [{ texto: "Cancelar", valor: null }, { texto: "Imprimir / PDF", classe: "primario", valor: function () { return { tri: +val("rTri"), ano: +val("rAno") }; } }]);
    if (!r) return;
    var de = r.ano + "-" + String((r.tri - 1) * 3 + 1).padStart(2, "0") + "-01", ate = r.ano + "-" + String(r.tri * 3).padStart(2, "0") + "-31";
    var html = E.ebd.classes.map(function (c) {
      var f = D.frequenciaEbd(E, c.id, de, ate), prof = D.membro(E, c.professorId);
      return Docs.tabelaSimples(E, "Escola Bíblica – " + c.nome, ["Aluno", "Presenças", "Frequência"],
        f.alunos.map(function (a) { return [a.nome, a.presencas + " de " + f.aulas, a.pct + "%"]; }),
        r.tri + "º trimestre de " + r.ano + " · " + f.aulas + " aulas · Professor(a): " + (prof ? prof.nome : "—"));
    }).join("");
    Docs.imprimir(html || "<section class='pagina doc'><p>Nenhuma classe.</p></section>");
  }

  // ============================================================ DISCIPULADO
  RENDER.discipulado = function () {
    var h = cab("Discipulado", "Acompanhe cada pessoa da decisão até a integração.", '<button class="primario" id="dsNovo">＋ Pessoa</button>');
    function etapaAtual(d) { var i = D.ETAPAS.findIndex(function (et) { return !d.etapas[et.id]; }); return i < 0 ? D.ETAPAS.length : i; }
    h += '<div class="kanban">' + D.ETAPAS.concat([{ id: "fim", nome: "Concluído" }]).map(function (et, i) {
      var cards = E.discipulado.filter(function (d) { return etapaAtual(d) === i; });
      return '<div class="kan-col"><div class="kan-tit">' + esc(i < D.ETAPAS.length ? "Aguardando: " + et.nome : et.nome) + " <b>" + cards.length + "</b></div>" +
        cards.map(function (d) {
          var m = d.pessoaId ? D.membro(E, d.pessoaId) : null, ult = D.ETAPAS.filter(function (x) { return d.etapas[x.id]; }).pop();
          var desde = ult ? Math.round((Date.now() - D.deISO(d.etapas[ult.id]).getTime()) / 86400000) : null;
          return '<button class="kan-card" data-d="' + d.id + '">' + avatar(m || { nome: d.nome }, 30) + "<div><b>" + esc(m ? m.nome : d.nome) + "</b>" +
            (ult ? '<div class="sutil pequeno">' + esc(ult.nome) + " em " + D.dataBR(d.etapas[ult.id]) + (desde > 45 && i < D.ETAPAS.length ? ' · <span class="aviso-txt">' + desde + " dias parado</span>" : "") + "</div>" : "") + "</div></button>";
        }).join("") + "</div>";
    }).join("") + "</div>";
    $("conteudo").innerHTML = h;
    $("dsNovo").onclick = function () { editarDisc(null); };
    liga("[data-d]", "click", function (el) { editarDisc(el.dataset.d); });
  };
  async function editarDisc(id) {
    var d = id ? E.discipulado.find(function (x) { return x.id === id; }) : { id: D.novoId(), pessoaId: "", nome: "", etapas: {}, obs: "" };
    var ativos = E.membros.slice().sort(function (a, b) { return a.nome.localeCompare(b.nome); });
    var r = await modal(id ? "Discipulado" : "Nova pessoa no discipulado",
      '<label>Pessoa cadastrada<select id="dsPessoa">' + opcoes(ativos.map(function (m) { return { v: m.id, t: m.nome }; }), d.pessoaId, "— não é membro ainda —") + "</select></label>" +
      '<label>ou nome<input id="dsNome" value="' + esc(d.nome) + '"></label><div class="g2">' +
      D.ETAPAS.map(function (et) { return "<label>" + esc(et.nome) + '<input type="date" class="dsEt" data-et="' + et.id + '" value="' + esc(d.etapas[et.id] || "") + '"></label>'; }).join("") +
      '</div><label>Observações<textarea id="dsObs" rows="2">' + esc(d.obs) + "</textarea></label>",
      (id ? [{ texto: "Remover", classe: "perigo esquerda", valor: "excluir" }] : []).concat([{ texto: "Cancelar", valor: null }, { texto: "Salvar", classe: "primario",
        validar: function () { return !!(val("dsPessoa") || val("dsNome")) || (toast("Escolha a pessoa ou digite o nome."), false); },
        valor: function () { var et = {}; document.querySelectorAll(".dsEt").forEach(function (x) { if (x.value) et[x.dataset.et] = x.value; }); return { p: val("dsPessoa"), n: val("dsNome"), et: et, obs: val("dsObs") }; } }]));
    if (r === "excluir") { E.discipulado = E.discipulado.filter(function (x) { return x.id !== id; }); mudou(); RENDER.discipulado(); return; }
    if (!r || typeof r !== "object") return;
    d.pessoaId = r.p; var m = D.membro(E, r.p); d.nome = m ? m.nome : r.n; d.etapas = r.et; d.obs = r.obs;
    if (m && r.et.batismo && !m.batismo) { m.batismo = r.et.batismo; toast("Data de batismo copiada para a ficha de " + D.primeiroNome(m.nome) + "."); }
    if (!id) E.discipulado.push(d);
    mudou(); RENDER.discipulado();
  }

  // ============================================================ LIVRO DE ATAS
  RENDER.atas = function () {
    var h = cab("Livro de atas", "Numeração automática por ano. A ata abre no Exibra Texto para você escrever.", '<button class="secundario" id="atIndice">🖨️ Índice do ano</button><button class="primario" id="atNova">＋ Nova ata</button>');
    var l = E.atas.slice().sort(function (a, b) { return b.data.localeCompare(a.data) || b.numero.localeCompare(a.numero); });
    h += l.length ? '<table class="tab"><thead><tr><th>Nº</th><th>Data</th><th>Reunião</th><th>Assunto</th><th></th></tr></thead><tbody>' + l.map(function (a) {
      return "<tr><td><b>" + esc(a.numero) + "</b></td><td>" + D.dataBR(a.data) + "</td><td>" + esc(a.tipo) + "</td><td>" + esc(a.titulo) + '</td><td><button class="link" data-at="' + a.id + '">gerar .docx de novo</button></td></tr>';
    }).join("") + "</tbody></table>" : '<div class="vazio-3d"><img src="img/mod-atas.png" alt=""><p>Nenhuma ata registrada.</p></div>';
    $("conteudo").innerHTML = h;
    $("atNova").onclick = async function () {
      var r = await modal("Nova ata", '<div class="g2"><label>Data<input type="date" id="aData" value="' + D.hojeISO() + '"></label><label>Tipo de reunião<select id="aTipo">' +
        opcoes(["Assembleia geral ordinária", "Assembleia geral extraordinária", "Reunião de obreiros", "Reunião da diretoria", "Reunião de ministério", "Reunião"], "Reunião de obreiros") +
        '</select></label></div><label>Assunto principal<input id="aTit"></label><label>Local<input id="aLocal" placeholder="na sede da igreja"></label>' +
        '<label>Pauta (uma por linha)<textarea id="aPauta" rows="4">1. Abertura e oração\n2. Leitura e aprovação da ata anterior\n3. Assuntos gerais\n4. Encerramento</textarea></label>',
        [{ texto: "Cancelar", valor: null }, { texto: "Criar e abrir no Exibra Texto", classe: "primario", valor: function () { return { data: val("aData") || D.hojeISO(), tipo: val("aTipo"), titulo: val("aTit"), local: val("aLocal"), pauta: $("aPauta").value }; } }]);
      if (!r) return;
      var n = D.proximoNumero(E, "ata"); r.id = D.novoId(); r.numero = n.texto;
      E.atas.push(r); D.registrarDocumento(E, "ata", "Ata – " + r.tipo, r.titulo || "", n.texto); mudou(); RENDER.atas();
      salvarArquivo("Ata " + n.texto.replace("/", "-") + " - " + r.tipo + ".docx", await Docs.ataDocx(E, r), true);
    };
    liga("[data-at]", "click", async function (el) { var a = E.atas.find(function (x) { return x.id === el.dataset.at; }); salvarArquivo("Ata " + a.numero.replace("/", "-") + " - " + a.tipo + ".docx", await Docs.ataDocx(E, a), true); });
    $("atIndice").onclick = function () {
      var ano = String(new Date().getFullYear()), at = E.atas.filter(function (a) { return a.data.slice(0, 4) === ano; }).sort(function (a, b) { return a.numero.localeCompare(b.numero); });
      Docs.imprimir(Docs.tabelaSimples(E, "Índice do livro de atas – " + ano, ["Nº", "Data", "Reunião", "Assunto"], at.map(function (a) { return [a.numero, D.dataBR(a.data), a.tipo, a.titulo]; })));
    };
  };

  // ============================================================ CONTATOS
  RENDER.contatos = function () {
    var h = cab("Contatos", "Leve os contatos para o celular ou para outra planilha.");
    h += '<div class="painel-caixa"><h2>📱 Contatos para o celular (vCard)</h2><p class="sutil">Gera um arquivo .vcf. No celular, abra o arquivo e toque em <b>Importar</b>: os contatos aparecem no WhatsApp.</p>' +
      '<div class="filtros"><select id="cQuem">' + opcoes([{ v: "", t: "Todos os membros ativos" }].concat(E.ministerios.map(function (m) { return { v: "min:" + m.id, t: "Ministério: " + m.nome }; }))
        .concat(D.CARGOS.map(function (c) { return { v: "cargo:" + c, t: "Cargo: " + c }; }))) + '</select><button class="primario" id="cVcf">Gerar contatos (.vcf)</button></div></div>';
    h += '<div class="painel-caixa"><h2>🖨️ Lista impressa</h2><p class="sutil">Nome, telefone, cargo e aniversário, por ordem alfabética.</p><button class="secundario" id="cLista">Imprimir lista de contatos</button></div>';
    $("conteudo").innerHTML = h;
    function lista() {
      var q = val("cQuem");
      return D.ativos(E).filter(function (m) {
        if (!q) return true;
        if (q.indexOf("min:") === 0) return m.ministerios.indexOf(q.slice(4)) >= 0;
        return m.cargo === q.slice(6);
      }).sort(function (a, b) { return a.nome.localeCompare(b.nome); });
    }
    $("cVcf").onclick = function () {
      var l = lista().filter(function (m) { return m.telefone || m.email; });
      if (!l.length) return toast("Ninguém com telefone ou e-mail nesse filtro.");
      D.registrarLgpd(E, "Exportação de contatos (vCard)", l.length + " pessoas"); mudou();
      salvarArquivo("contatos-" + D.hojeISO() + ".vcf", textoB64(D.vcard(l, E.igreja.nome)));
    };
    $("cLista").onclick = function () { var l = lista(); D.registrarLgpd(E, "Lista de contatos impressa", l.length + " pessoas"); mudou(); Docs.imprimir(Docs.listaContatos(l, E)); };
  };

  // ============================================================ CONFIGURAÇÕES
  RENDER.config = function () {
    var ig = E.igreja;
    var h = cab("Configurações", "Você entrou como <b>" + esc(Cofre.usuario().nome) + "</b>" + (souAdmin() ? " (administrador)" : ""));
    if (!souAdmin()) h += '<div class="alerta">Só o administrador altera os dados da igreja, as cópias de segurança e o registro LGPD. Aqui você pode trocar a sua senha.</div>';
    h += '<div class="painel-caixa' + (souAdmin() ? "" : " so-admin") + '"><h2>Dados da igreja / organização <span class="sutil pequeno">(aparecem nos documentos)</span></h2>' +
      '<div class="ficha"><div class="ficha-foto"><div id="logoPrev">' + (ig.logo ? '<img class="logo-prev" src="' + ig.logo + '">' : '<div class="logo-prev vazio">Logo</div>') + '</div><button class="secundario pequeno" id="btnLogo">Escolher logo</button>' +
      (ig.logo ? '<button class="link" id="btnTiraLogo">remover</button>' : "") + "</div><div class='ficha-campos'>" +
      '<div class="g2"><label>Nome<input data-ig="nome" value="' + esc(ig.nome) + '"></label><label>Sigla / nome curto (carteirinha)<input data-ig="sigla" value="' + esc(ig.sigla) + '"></label></div>' +
      '<div class="g3"><label>CNPJ<input data-ig="cnpj" value="' + esc(ig.cnpj) + '"></label><label>Telefone<input data-ig="telefone" value="' + esc(ig.telefone) + '"></label><label>E-mail<input data-ig="email" value="' + esc(ig.email) + '"></label></div>' +
      '<div class="g4"><label class="s2">Endereço<input data-ig="endereco" value="' + esc(ig.endereco) + '"></label><label>Bairro<input data-ig="bairro" value="' + esc(ig.bairro) + '"></label><label>CEP<input data-ig="cep" value="' + esc(ig.cep) + '"></label></div>' +
      '<div class="g4"><label class="s2">Cidade<input data-ig="cidade" value="' + esc(ig.cidade) + '"></label><label>UF<input data-ig="uf" maxlength="2" value="' + esc(ig.uf) + '"></label></div>' +
      '<div class="g4"><label>Pastor / responsável<input data-ig="pastor" value="' + esc(ig.pastor) + '"></label><label>Cargo<input data-ig="cargoPastor" value="' + esc(ig.cargoPastor) + '"></label>' +
      '<label>Secretário(a)<input data-ig="secretario" value="' + esc(ig.secretario) + '"></label><label>Cargo<input data-ig="cargoSecretario" value="' + esc(ig.cargoSecretario) + '"></label></div>' +
      '<h3 class="sub-titulo">✍️ Assinatura digitalizada <span class="sutil pequeno">(opcional — assine num papel branco, fotografe e escolha a foto)</span></h3>' +
      '<div class="ass-grade">' + ["Pastor", "Secretario"].map(function (q) {
        var img = ig["ass" + q];
        return '<div class="ass-caixa"><div class="ass-prev">' + (img ? '<img src="' + img + '">' : '<span class="sutil">sem assinatura</span>') + '</div><div>' + (q === "Pastor" ? "Pastor / responsável" : "Secretário(a)") +
          '</div><button class="secundario pequeno" data-ass="' + q + '">' + (img ? "Trocar" : "Escolher foto") + "</button>" + (img ? '<button class="link" data-tira-ass="' + q + '">remover</button>' : "") + "</div>";
      }).join("") + '</div><label class="marcar"><input type="checkbox" id="cfgUsarAss"' + (ig.usarAss ? " checked" : "") + '> Usar as assinaturas nos documentos impressos (cartas, certificados, declarações, recibos)</label>' +
      '<p class="sutil pequeno">Guardadas criptografadas, junto com os dados. Só entram nos documentos assinados pela mesma pessoa cadastrada acima.</p></div></div></div>';
    h += '<div class="colunas2"><div class="painel-caixa"><h2>🔒 Segurança</h2>' +

      '<label>Bloquear sozinho depois de<select id="cfgBloq">' + opcoes([{ v: 5, t: "5 minutos parado" }, { v: 10, t: "10 minutos parado" }, { v: 30, t: "30 minutos parado" }, { v: 0, t: "nunca" }], E.config.bloqueioMin) + "</select></label>" +
      '<div class="linha"><button class="secundario" id="cfgSenha">Trocar minha senha</button>' + (souAdmin() ? '<button class="secundario" id="cfgRec">Gerar nova chave de recuperação</button>' : "") + "</div></div>" +
      '<div class="painel-caixa' + (souAdmin() ? "" : " so-admin") + '"><h2>💾 Cópias de segurança</h2><p class="sutil">A Central guarda sozinha uma cópia por dia (últimos 30 dias), criptografada, na pasta de dados.</p>' +
      '<div class="linha"><button class="secundario" id="cfgCopia">Salvar uma cópia em pendrive/nuvem</button><button class="secundario" id="cfgPasta">Abrir pasta de dados</button></div>' +
      '<p class="sutil pequeno" id="cfgPastaTxt"></p><button class="link" id="cfgTour">Ver de novo o passeio de apresentação</button></div></div>';
    if (souAdmin() && !VOLTA) {
      h += '<div class="painel-caixa"><h2>🌐 Rede de congregações (SEDE e congregações)</h2>';
      if (!REDE) h += '<p class="sutil">Para a SEDE ver os dados de todas as congregações, e cada congregação ver só os seus. Os dados vão criptografados por uma pasta do Google Drive compartilhada pela SEDE.</p>' +
        '<div class="linha"><button class="primario" id="cfgCriarRede">🏛️ Esta é a SEDE: criar a rede</button><button class="secundario" id="cfgLigarRede">⛪ Esta é uma congregação: ligar à SEDE</button></div>';
      else h += '<p>' + (REDE.papel === "sede" ? "Esta Central é a <b>SEDE</b> da rede." : "Esta Central é a congregação <b>" + esc(nomeCong || REDE.cong) + "</b>, ligada à SEDE.") + '</p><p class="sutil pequeno">Pasta: ' + esc(REDE.pastaNome || REDE.pasta) + " · " + (window.HostWeb ? "este navegador" : "este computador") + ": " + esc(REDE.dispositivo) + "</p>" +
        '<div class="linha">' + (REDE.papel === "sede" ? '<button class="primario" id="cfgVerRede">Abrir Congregações</button>' : "") + '<button class="secundario" id="cfgSincronizar">↻ Buscar alterações agora</button><button class="link" id="cfgSairRede">sair da rede neste computador</button></div>';
      h += "</div>";
    }
    if (souAdmin()) h += '<div class="painel-caixa"><h2>📜 Registro de uso de dados pessoais (LGPD)</h2><p class="sutil">Quem abriu, alterou, exportou ou imprimiu dados de pessoas. Os últimos 2.000 registros ficam guardados.</p>' +
      '<div class="tab-rolagem baixa"><table class="tab"><thead><tr><th>Data</th><th>Por</th><th>Ação</th><th>Detalhe</th></tr></thead><tbody>' +
      E.lgpd.slice(0, 200).map(function (l) { return "<tr><td>" + new Date(l.data).toLocaleString("pt-BR") + "</td><td>" + esc(l.por) + "</td><td>" + esc(l.acao) + "</td><td>" + esc(l.detalhe) + "</td></tr>"; }).join("") +
      '</tbody></table></div><button class="secundario" id="cfgLgpdImpr">Imprimir registro</button></div>';
    else h += '<div class="painel-caixa"><button class="link" id="cfgTour">Ver de novo o passeio de apresentação</button></div>';
    $("conteudo").innerHTML = h;
    if (!souAdmin()) {
      document.querySelectorAll(".so-admin").forEach(function (c) { c.remove(); });
    }
    host("infoPasta").then(function (p) { if ($("cfgPastaTxt")) $("cfgPastaTxt").textContent = "Pasta: " + p; });
    if (!souAdmin()) { if ($("cfgSenha")) ligarSenha(); if ($("cfgTour")) $("cfgTour").onclick = iniciarTour; $("cfgBloq").onchange = function () { E.config.bloqueioMin = +this.value; mudou(); }; return; }
    liga("[data-ig]", "input", function (el) { ig[el.dataset.ig] = el.dataset.ig === "uf" ? el.value.toUpperCase() : el.value; $("nomeIgrejaMenu").textContent = ig.nome; mudou(); });
    $("btnLogo").onclick = async function () { var a = await escolherArquivo("image/*"); if (!a) return; ig.logo = await lerImagem(a, 400); mudou(); RENDER.config(); };
    liga("[data-ass]", "click", async function (el) {
      var a = await escolherArquivo("image/*"); if (!a) return;
      ig["ass" + el.dataset.ass] = await lerAssinatura(a); if (ig.usarAss == null || ig.usarAss === undefined) ig.usarAss = true;
      D.registrarLgpd(E, "Assinatura digitalizada", el.dataset.ass === "Pastor" ? ig.pastor : ig.secretario); mudou(); RENDER.config();
    });
    liga("[data-tira-ass]", "click", function (el) { delete ig["ass" + el.dataset.tiraAss]; mudou(); RENDER.config(); });
    $("cfgUsarAss").onchange = function () { ig.usarAss = this.checked; mudou(); };
    if ($("btnTiraLogo")) $("btnTiraLogo").onclick = function () { ig.logo = ""; mudou(); RENDER.config(); };
    $("cfgBloq").onchange = function () { E.config.bloqueioMin = +this.value; mudou(); };
    ligarSenha();
    if ($("cfgRec")) $("cfgRec").onclick = async function () {
      if (!(await confirmar("A chave de recuperação antiga deixa de funcionar. Gerar uma nova?", "Gerar"))) return;
      var rec = await Cofre.novaRecuperacao(); D.registrarLgpd(E, "Nova chave de recuperação", ""); await salvarAgora();
      chaveRecPendente = rec;
      var v = await modal("Nova chave de recuperação", '<p>Anote, imprima ou mande por e-mail para você. Ela não aparece de novo.</p><div class="chave-rec">' + esc(rec) + "</div>" +
        '<label>Seu e-mail<input id="emailRec2" type="email" value="' + esc(E.igreja.email || "") + '"></label>',
        [{ texto: "Imprimir", valor: "imp" }, { texto: "✉️ Enviar por e-mail", valor: function () { return { email: val("emailRec2") }; } }, { texto: "Anotei", classe: "primario", valor: true }]);
      if (v === "imp") $("btnImprimirRec").onclick();
      if (v && typeof v === "object") emailChave(rec, v.email);
      chaveRecPendente = null;
    };
    if ($("cfgCriarRede")) $("cfgCriarRede").onclick = criarRede;
    if ($("cfgLigarRede")) $("cfgLigarRede").onclick = ligarComoCongregacao;
    if ($("cfgVerRede")) $("cfgVerRede").onclick = function () { ir("rede"); };
    if ($("cfgSincronizar")) $("cfgSincronizar").onclick = async function () { await salvarAgora(); await sincronizar(); toast("Pronto: dados conferidos com a pasta da rede."); };
    if ($("cfgSairRede")) $("cfgSairRede").onclick = sairDaRede;
    $("cfgCopia").onclick = async function () { var t = await Cofre.selar(E); salvarArquivo("copia-central-" + D.hojeISO() + ".exibra", textoB64(t)); };
    $("cfgPasta").onclick = function () { host("abrirPasta"); };
    $("cfgTour").onclick = iniciarTour;
    $("cfgLgpdImpr").onclick = function () {
      Docs.imprimir(Docs.tabelaSimples(E, "Registro de uso de dados pessoais", ["Data", "Por", "Ação", "Detalhe"], E.lgpd.map(function (l) { return [new Date(l.data).toLocaleString("pt-BR"), l.por, l.acao, l.detalhe]; })));
    };
  };

  // ============================================================ REDE: criar (SEDE) e ligar (congregação)
  async function mostrarChaveNova(rec, titulo, texto) {
    chaveRecPendente = rec;
    var v = await modal(titulo || "Nova chave de recuperação", "<p>" + (texto || "Anote, imprima ou mande por e-mail para você. Ela não aparece de novo.") + '</p><div class="chave-rec">' + esc(rec) + "</div>" +
      '<label>E-mail<input id="emailRec3" type="email" value="' + esc(E.igreja.email || "") + '"></label>',
      [{ texto: "Imprimir", valor: "imp" }, { texto: "✉️ Enviar por e-mail", valor: function () { return { email: val("emailRec3") }; } }, { texto: "Anotei", classe: "primario", valor: true }]);
    if (v === "imp") $("btnImprimirRec").onclick();
    if (v && typeof v === "object") emailChave(rec, v.email);
    chaveRecPendente = null;
  }
  async function criarRede() {
    if (!(await confirmar("Criar a rede: escolha (ou crie) a pasta \"Exibra Rede\" dentro do Google Drive da conta da rede (a mesma conta Google em todos os computadores). Os dados desta Central passam a ser gravados lá, criptografados. Depois é só cadastrar as congregações e mandar o convite. Continuar?", "Escolher a pasta"))) return;
    var pasta = await host("escolherPasta", { titulo: "Pasta da rede dentro do Google Drive (de preferência vazia)" }); if (!pasta) return;
    try {
      var inf = await host("redeInfo", { pasta: pasta });
      if (inf && inf.info) return alerta("Esta pasta já tem uma rede (" + esc(inf.info.nome || "") + "). Escolha uma pasta vazia.");
      var novaArea = await Cofre.garantirAreas();
      var par = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveKey"]);
      var priv = await crypto.subtle.exportKey("jwk", par.privateKey), pub = await crypto.subtle.exportKey("jwk", par.publicKey);
      E.rede = { id: D.novoId(), nome: E.igreja.nome || "SEDE", priv: priv, pub: pub, criadaEm: new Date().toISOString() };
      await Cofre.adicionarSede(pub, E.rede.nome);
      var info = { formato: "exibra-rede", versao: 1, id: E.rede.id, nome: E.rede.nome, sedePub: pub, criadaEm: E.rede.criadaEm, congregacoes: [] };
      await host("redeGravarInfo", { pasta: pasta, texto: JSON.stringify(info, null, 1) });
      REDE = await host("redeConfigurar", { pasta: pasta, cong: "sede", papel: "sede" });
      nomeCong = E.rede.nome + " (SEDE)"; baseRede = null; conhecidos = {};
      D.registrarLgpd(E, "Rede de congregações criada", pasta);
      await salvarAgora();
      if (novaArea) { var rec = await Cofre.novaRecuperacao(); await salvarAgora(); await mostrarChaveNova(rec, "Nova chave de recuperação da SEDE", "A chave de recuperação mudou porque agora ela também guarda o acesso às congregações. <b>A chave antiga deixou de valer.</b> Anote esta."); }
      montarMenu(); ir("rede");
      toast("Rede criada. Agora cadastre as congregações.");
    } catch (e) { alerta("Não consegui criar a rede: " + esc(e.message)); }
  }
  async function ligarComoCongregacao() {
    var pasta = await host("escolherPasta", { titulo: "Escolha a pasta da rede (compartilhada pela SEDE)" }); if (!pasta) return;
    try {
      var inf = await host("redeInfo", { pasta: pasta });
      if (!inf || !inf.info || !inf.info.sedePub) return alerta("Esta pasta não tem uma rede da Exibra Central (falta o rede.json criado pela SEDE).");
      var cs = (inf.info.congregacoes || []), comDados = {};
      (inf.pastas || []).forEach(function (p) { if (p.arquivos) comDados[p.id] = 1; });
      var r = await modal("Ligar à SEDE: " + esc(inf.info.nome), '<p>Qual destas congregações é esta Central? Os dados que já estão aqui vão para a rede e a SEDE passa a vê-los.</p><select id="lgCong">' +
        cs.map(function (c) { return '<option value="' + esc(c.id) + '"' + (comDados[c.id] ? " disabled" : "") + ">" + esc(c.nome) + (comDados[c.id] ? " (já tem dados na rede)" : "") + "</option>"; }).join("") + "</select>" +
        (cs.some(function (c) { return comDados[c.id]; }) ? '<p class="sutil pequeno">Se a sua congregação já tem dados na rede, use "Esta igreja é uma congregação" na tela de entrada de um computador novo, com o usuário que a SEDE criou.</p>' : ""),
        [{ texto: "Cancelar", valor: null }, { texto: "Ligar", classe: "primario", valor: function () { return val("lgCong"); } }]);
      if (!r) return;
      if (!(await confirmar("A SEDE (" + inf.info.nome + ") vai poder ver e alterar todos os dados desta Central, inclusive o financeiro. Confirmar?", "Confirmar"))) return;
      await Cofre.adicionarSede(inf.info.sedePub, inf.info.nome);
      REDE = await host("redeConfigurar", { pasta: pasta, cong: r, papel: "congregacao" });
      nomeCong = (cs.find(function (c) { return c.id === r; }) || {}).nome || r; baseRede = null; conhecidos = {};
      D.registrarLgpd(E, "Central ligada à SEDE", inf.info.nome);
      await salvarAgora();
      toast("Pronto: esta Central agora grava na pasta da rede e a SEDE vê os dados."); RENDER.config();
    } catch (e) { alerta("Não consegui ligar à rede: " + esc(e.message)); }
  }

  // ============================================================ USUÁRIOS E DEPARTAMENTOS (só administrador)
  var NOMES_MOD = { membros: "Membros", aniversariantes: "Aniversariantes", documentos: "Documentos", escala: "Escala", culto: "Programação do culto",
    agenda: "Agenda e eventos", visitantes: "Visitantes", ebd: "Escola Bíblica", discipulado: "Discipulado", atas: "Livro de atas",
    financeiro: "Financeiro", patrimonio: "Patrimônio", contatos: "Contatos", artes: "Artes e telão", rede: "Congregações (SEDE: vê todas)" };
  var PERFIS = {
    secretaria: { nome: "Secretaria", p: { membros: "editar", aniversariantes: "editar", documentos: "editar", escala: "editar", culto: "editar", agenda: "editar", visitantes: "editar", ebd: "editar", discipulado: "editar", atas: "editar", contatos: "editar", artes: "editar" } },
    tesouraria: { nome: "Tesouraria", p: { financeiro: "editar", patrimonio: "ver", culto: "ver", agenda: "ver" } },
    patrimonio: { nome: "Patrimônio / zeladoria", p: { patrimonio: "editar", agenda: "editar", culto: "ver" } },
    ministerios: { nome: "Louvor e ministérios", p: { escala: "editar", culto: "editar", agenda: "editar", artes: "editar", aniversariantes: "ver" } },
    ebd: { nome: "Escola Bíblica", p: { ebd: "editar", culto: "ver", agenda: "ver" } },
    comunicacao: { nome: "Comunicação / mídia", p: { culto: "editar", agenda: "ver", artes: "editar", aniversariantes: "ver" } },
    leitura: { nome: "Só consulta (pastor, conselho)", p: (function () { var o = {}; Cofre.MODULOS.forEach(function (m) { o[m] = "ver"; }); return o; })() }
  };
  RENDER.usuarios = function () {
    var lista = Cofre.listaUsuarios();
    var h = cab("Usuários e departamentos", "Cada departamento entra com o próprio nome e senha e só vê o que você liberar.", '<button class="primario" id="usNovo">＋ Novo usuário</button>');
    h += '<div class="alerta">🔐 A separação é feita com criptografia: quem não tem acesso ao <b>Financeiro</b>, à <b>Secretaria</b> (membros, documentos, visitantes, EBD, discipulado, atas, contatos) ou ao <b>Patrimônio</b> não consegue ler esses dados nem abrindo o arquivo por fora. Escala, aniversariantes e programação do culto usam só nome, aniversário (dia/mês) e ministérios.</div>';
    h += '<table class="tab tab-clique"><thead><tr><th>Usuário</th><th>Tipo</th><th>Pode alterar</th><th>Só pode ver</th></tr></thead><tbody>' + lista.map(function (u) {
      var ed = [], ve = [];
      if (!u.admin) Object.keys(NOMES_MOD).forEach(function (m) { if (u.perms[m] === "editar") ed.push(NOMES_MOD[m]); else if (u.perms[m] === "ver") ve.push(NOMES_MOD[m]); });
      return '<tr data-us="' + esc(u.id) + '"><td><b>' + esc(u.nome) + "</b>" + (u.id === Cofre.usuario().id ? ' <span class="selo">você</span>' : "") + "</td><td>" + (u.admin ? '<span class="selo sit-ativo">Administrador (tudo)</span>' : "Departamento") +
        '</td><td class="pequeno">' + (u.admin ? "tudo" : esc(ed.join(", ") || "—")) + '</td><td class="pequeno">' + (u.admin ? "" : esc(ve.join(", ") || "—")) + "</td></tr>";
    }).join("") + "</tbody></table>";
    $("conteudo").innerHTML = h;
    $("usNovo").onclick = function () { editarUsuario(null); };
    liga("tr[data-us]", "click", function (el) { editarUsuario(el.dataset.us); });
  };
  async function editarUsuario(id) {
    var u = id ? Cofre.listaUsuarios().find(function (x) { return x.id === id; }) : { nome: "", admin: false, perms: {}, dica: "" };
    var perms = Object.assign({}, u.perms);
    var corpo = '<div class="g3"><label>Nome que aparece na entrada<input id="usNome" value="' + esc(u.nome) + '" placeholder="Ex.: Tesouraria, Secretaria, Maria"></label>' +
      "<label>" + (id ? "Nova senha (deixe vazio para manter)" : "Senha (mínimo 8)") + '<input id="usSenha" type="password" autocomplete="new-password"></label>' +
      '<label>Dica da senha (opcional)<input id="usDica" value="' + esc(u.dica || "") + '"></label></div>' +
      '<label class="marcar"><input type="checkbox" id="usAdmin"' + (u.admin ? " checked" : "") + "> Administrador (vê e altera tudo, cria usuários e define permissões)</label>" +
      '<div id="usPerms"><div class="linha"><b>Modelo pronto:</b><select id="usPerfil">' + opcoes([{ v: "", t: "— escolher —" }].concat(Object.keys(PERFIS).map(function (k) { return { v: k, t: PERFIS[k].nome }; })), "") + "</select></div>" +
      '<table class="tab perms"><thead><tr><th>Área</th><th>Sem acesso</th><th>Só ver</th><th>Ver e alterar</th></tr></thead><tbody>' +
      Object.keys(NOMES_MOD).map(function (m) {
        var v = perms[m] || "nenhum";
        return "<tr><td>" + esc(NOMES_MOD[m]) + "</td>" + ["nenhum", "ver", "editar"].map(function (op) { return '<td><input type="radio" name="p_' + m + '" value="' + op + '"' + (v === op ? " checked" : "") + "></td>"; }).join("") + "</tr>";
      }).join("") + '</tbody></table><p class="sutil pequeno">Painel e Configurações (trocar a própria senha) todos têm. "Só ver" permite consultar e imprimir relatórios, mas não alterar nem gerar documentos numerados.</p></div>';
    var p = modal(id ? "Usuário: " + u.nome : "Novo usuário", corpo,
      (id && id !== Cofre.usuario().id ? [{ texto: "Excluir", classe: "perigo esquerda", valor: "excluir" }] : []).concat([{ texto: "Cancelar", valor: null }, { texto: "Salvar", classe: "primario",
        validar: function () {
          if (!val("usNome")) { toast("Digite o nome."); return false; }
          var s = $("usSenha").value; if ((!id && s.length < 8) || (s && s.length < 8)) { toast("A senha precisa ter 8 caracteres ou mais."); return false; }
          return true;
        },
        valor: function () {
          var pr = {}; Object.keys(NOMES_MOD).forEach(function (m) { var r = document.querySelector('input[name="p_' + m + '"]:checked'); pr[m] = r ? r.value : "nenhum"; });
          return { nome: val("usNome"), senha: $("usSenha").value, dica: val("usDica"), admin: val("usAdmin"), perms: pr };
        } }]), true);
    function mostrarPerms() { $("usPerms").hidden = $("usAdmin").checked; }
    $("usAdmin").onchange = mostrarPerms; mostrarPerms();
    $("usPerfil").onchange = function () {
      var pf = PERFIS[this.value]; if (!pf) return;
      Object.keys(NOMES_MOD).forEach(function (m) { var v = pf.p[m] || "nenhum"; var r = document.querySelector('input[name="p_' + m + '"][value="' + v + '"]'); if (r) r.checked = true; });
      if (!val("usNome")) $("usNome").value = pf.nome;
    };
    var r = await p;
    try {
      if (r === "excluir") {
        if (!(await confirmar("Excluir o acesso de " + u.nome + "?", "Excluir"))) return;
        await Cofre.excluirUsuario(id); D.registrarLgpd(E, "Usuário excluído", u.nome);
      } else if (r && typeof r === "object") {
        if (r.admin) Cofre.MODULOS.forEach(function (m) { r.perms[m] = "editar"; });
        $("statusSalvo").textContent = "salvando…";
        await Cofre.salvarUsuario({ id: id, nome: r.nome, admin: r.admin, perms: r.perms, dica: r.dica }, r.senha);
        D.registrarLgpd(E, id ? "Permissões alteradas" : "Usuário criado", r.nome + (r.admin ? " (administrador)" : ""));
      } else return;
      await salvarAgora(); RENDER.usuarios(); toast("Salvo.");
    } catch (e) { alerta(e.message); }
  }

  function ligarSenha() {
    $("cfgSenha").onclick = async function () {
      var r = await modal("Trocar minha senha", '<label>Senha atual<input type="password" id="sAt"></label><label>Nova senha (mínimo 8)<input type="password" id="sN1"></label><label>Repita<input type="password" id="sN2"></label><label>Dica (opcional)<input id="sDica"></label>',
        [{ texto: "Cancelar", valor: null }, { texto: "Trocar", classe: "primario", validar: function () {
          if ($("sN1").value.length < 8) { toast("A nova senha precisa ter 8 caracteres ou mais."); return false; }
          if ($("sN1").value !== $("sN2").value) { toast("As senhas novas não são iguais."); return false; } return true;
        }, valor: function () { return { at: $("sAt").value, nova: $("sN1").value, dica: val("sDica") }; } }]);
      if (!r) return;
      try { await Cofre.trocarMinhaSenha(r.at, r.nova, r.dica); } catch (e) { return alerta(e.message); }
      D.registrarLgpd(E, "Senha trocada", Cofre.usuario().nome); await salvarAgora(); toast("Senha trocada.");
    };
  }

  // ============================================================ PASSEIO DE APRESENTAÇÃO
  var PASSOS = [
    { tela: "painel", texto: "<h3>Bem-vindo à Exibra Central! 👋</h3><p>Aqui fica a secretaria: membros, documentos, escala, Escola Bíblica e mais. O <b>Painel</b> mostra o que precisa de atenção.</p>" },
    { tela: "config", texto: "<h3>1. Dados da igreja</h3><p>Comece aqui: nome, endereço, pastor, secretário e o logo. Eles aparecem em todos os documentos.</p>" },
    { tela: "membros", texto: "<h3>2. Membros</h3><p>Cadastre um por um ou <b>importe uma planilha</b> do Excel. Na ficha, marque os ministérios de cada pessoa para a escala.</p>" },
    { tela: "documentos", texto: "<h3>3. Documentos em lote</h3><p>Certificados, cartas, declarações numeradas, carteirinhas e etiquetas. Marque as pessoas e imprima ou salve em PDF.</p>" },
    { tela: "escala", texto: "<h3>4. Escala automática</h3><p>A Central distribui as pessoas pelos cultos do mês sem repetir no mesmo dia. Depois é só ajustar e mandar a imagem no WhatsApp.</p>" },
    { tela: "financeiro", texto: "<h3>5. Financeiro e agenda</h3><p>Fechamento do culto com contagem de cédulas, recibos e relatório do mês. Na <b>Agenda</b>, a Central avisa quando dois eventos usam o mesmo espaço no mesmo horário.</p>" },
    { tela: "painel", texto: "<h3>Seus dados estão protegidos 🔒</h3><p>Tudo fica criptografado neste computador, com cópia diária. Para sair rápido, aperte <b>Ctrl+L</b> ou clique em <b>Bloquear</b>.</p>" }
  ];
  var passo = 0;
  function iniciarTour() { passo = 0; mostrarPasso(); }
  function mostrarPasso() {
    var p = PASSOS[passo]; ir(p.tela);
    $("tourTexto").innerHTML = p.texto; $("tourPasso").textContent = (passo + 1) + " de " + PASSOS.length;
    $("tourProx").textContent = passo === PASSOS.length - 1 ? "Começar" : "Próximo";
    $("tour").hidden = false;
    Array.prototype.forEach.call(document.querySelectorAll(".item-menu"), function (b) { b.classList.toggle("destaque-tour", b.dataset.tela === p.tela); });
  }
  function fimTour() {
    $("tour").hidden = true; E.config.tourFeito = true; mudou();
    Array.prototype.forEach.call(document.querySelectorAll(".item-menu"), function (b) { b.classList.remove("destaque-tour"); });
    ir("painel");
  }
  $("tourProx").onclick = function () { if (++passo >= PASSOS.length) fimTour(); else mostrarPasso(); };
  $("tourPular").onclick = fimTour;

  // API para os módulos extras (modulos2.js)
  window.CentralUI = {
    get E() { return E; }, separador: separador, mostrarChave: mostrarChaveNova,
    rede: { estado: function () { return REDE; }, entrarCongregacao: entrarCongregacao, voltarSede: voltarSede, sincronizar: sincronizar, nome: function () { return nomeCong; }, salvar: salvarAgora }, RENDER: RENDER, TELAS: TELAS, cab: cab, modal: modal, alerta: alerta, confirmar: confirmar, toast: toast,
    val: val, opcoes: opcoes, avatar: avatar, liga: liga, mudou: mudou, salvarArquivo: salvarArquivo, textoB64: textoB64,
    lerImagem: lerImagem, escolherArquivo: escolherArquivo, ir: ir, host: host, get telaAtual() { return telaAtual; }, perm: perm, souAdmin: souAdmin
  };
  if (window.HostWeb) window.HostWeb.quandoPronto(iniciar); else iniciar();
  window.__central = { get estado() { return E; }, ir: ir, host: host, sincronizar: sincronizar, salvar: salvarAgora };
})();
