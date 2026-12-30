// Exibra Central - tela "Congregações" (só na SEDE): resumo de todas, entrar numa congregação,
// nova congregação, relatórios de todas, comunicados, eventos gerais e transferência de membros.
(function () {
  "use strict";
  var U = window.CentralUI, R = U.RENDER, esc = Docs.esc, $ = function (id) { return document.getElementById(id); };
  var host = U.host, E = function () { return U.E; };
  var cache = {}, info = null, carregando = false;

  function reais(v) { return (v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" }); }
  function chaveMes(d) { d = d || new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0"); }
  function slug(s) { return String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 30); }
  function rede() { return U.rede.estado(); }

  async function lerInfo() { var r = await host("redeInfo", { pasta: rede().pasta }); info = r; return r; }
  async function gravarInfo() { await host("redeGravarInfo", { pasta: rede().pasta, texto: JSON.stringify(info.info, null, 1) }); }

  // abre os dados de uma congregação com a chave da SEDE
  async function carregar(c) {
    var arqs = await host("redeLer", { pasta: rede().pasta, cong: c.id }) || [];
    if (!arqs.length) return { c: c, vazio: true };
    var inst = window.NovoCofre(); inst.separador = U.separador;
    inst.carregarVarios(arqs, rede().dispositivo + ".exibra");
    await inst.entrarComChave("sede", E().rede.priv);
    var est = D.migrar(Rede.juntar(await inst.lerTodos()) || D.novoEstado(c.nome));
    est.comunicados = est.comunicados || [];
    var conh = {}, alt = "";
    arqs.forEach(function (a) { conh[a.nome] = a.alterado; if (a.alterado > alt) alt = a.alterado; });
    return { c: c, inst: inst, est: est, base: JSON.stringify(est), conhecidos: conh, alterado: alt };
  }
  async function gravar(x) {
    Rede.carimbar(x.base, x.est); x.base = JSON.stringify(x.est);
    var t = await x.inst.selar(x.est);
    var r = await host("redeGravar", { pasta: rede().pasta, cong: x.c.id, texto: t });
    if (r && r.nome) x.conhecidos[r.nome] = r.alterado;
  }
  async function carregarTodas(forcar) {
    if (carregando) return; carregando = true;
    try {
      await lerInfo();
      var cs = (info.info && info.info.congregacoes) || [];
      for (var i = 0; i < cs.length; i++) {
        if (cache[cs[i].id] && !forcar) continue;
        try { cache[cs[i].id] = await carregar(cs[i]); } catch (e) { cache[cs[i].id] = { c: cs[i], erro: e.message }; }
      }
    } finally { carregando = false; }
  }
  // a SEDE também aparece nas listas (com os dados que estão abertos agora)
  function todas() {
    var cs = (info && info.info && info.info.congregacoes) || [];
    return [{ c: { id: "sede", nome: (E().igreja.nome || "SEDE") + " (SEDE)" }, est: E(), sede: true }].concat(cs.map(function (c) { return cache[c.id] || { c: c, carregando: true }; }));
  }

  function resumo(est) {
    var m = chaveMes(), ativos = D.ativos(est), aniv = D.aniversariantes(est, new Date().getMonth());
    var ent = 0, sai = 0;
    ((est.financeiro || {}).lancamentos || []).forEach(function (l) { if (String(l.data).slice(0, 7) === m) { if (l.tipo === "entrada") ent += +l.valor || 0; else sai += +l.valor || 0; } });
    return { ativos: ativos.length, novos: est.membros.filter(function (x) { return String(x.criadoEm || "").slice(0, 7) === m; }).length,
      visitantes: (est.visitantes || []).filter(function (v) { return String(v.data || v.criadoEm || "").slice(0, 7) === m; }).length,
      aniv: aniv.length, ent: ent, sai: sai };
  }

  R.rede = async function () {
    var h = U.cab("Congregações", "Rede " + esc((info && info.info && info.info.nome) || "") + " · a SEDE vê e pode alterar os dados de todas",
      '<button class="secundario" id="rdAtualizar">↻ Atualizar</button><button class="primario" id="rdNova">＋ Nova congregação</button>');
    if (!E().rede || !E().rede.priv) { $("conteudo").innerHTML = h + '<div class="alerta">A chave da rede não está aberta para este usuário.</div>'; return; }
    if (!info) { $("conteudo").innerHTML = h + '<p class="sutil">Abrindo as congregações…</p>'; await carregarTodas(); if (U.telaAtual === "rede") R.rede(); return; }
    var lista = todas(), tot = { ativos: 0, novos: 0, visitantes: 0, aniv: 0, ent: 0, sai: 0 };
    h += '<div class="tab-rolagem"><table class="tab tab-rede"><thead><tr><th>Congregação</th><th>Membros</th><th>Novos (mês)</th><th>Visitantes (mês)</th><th>Aniversários</th><th>Entradas (mês)</th><th>Saídas (mês)</th><th>Atualizado</th><th></th></tr></thead><tbody>';
    lista.forEach(function (x) {
      if (x.carregando) { h += "<tr><td><b>" + esc(x.c.nome) + '</b></td><td colspan="8" class="sutil">abrindo…</td></tr>'; return; }
      if (x.erro) { h += "<tr><td><b>" + esc(x.c.nome) + '</b></td><td colspan="8" class="erro">' + esc(x.erro) + "</td></tr>"; return; }
      if (x.vazio) { h += "<tr><td><b>" + esc(x.c.nome) + '</b></td><td colspan="7" class="sutil">ainda sem dados — a congregação liga a Central dela à rede (ou clique em Criar)</td><td class="acoes-linha"><button class="link" data-convite="' + esc(x.c.id) + '">convite</button><button class="link" data-criar="' + esc(x.c.id) + '">criar dados</button></td></tr>'; return; }
      var r = resumo(x.est); Object.keys(tot).forEach(function (k) { tot[k] += r[k]; });
      h += "<tr><td><b>" + esc(x.c.nome) + "</b></td><td>" + r.ativos + "</td><td>" + r.novos + "</td><td>" + r.visitantes + "</td><td>" + r.aniv + "</td><td>" + reais(r.ent) + "</td><td>" + reais(r.sai) + "</td><td class='sutil pequeno'>" +
        (x.sede ? "agora" : x.alterado ? new Date(x.alterado).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "—") + "</td><td class='acoes-linha'>" +
        (x.sede ? "" : '<button class="primario pequeno" data-entrar="' + esc(x.c.id) + '">Entrar</button><button class="link" data-mais="' + esc(x.c.id) + '">⋯</button>') + "</td></tr>";
    });
    h += '</tbody><tfoot><tr><td><b>Total</b></td><td><b>' + tot.ativos + "</b></td><td><b>" + tot.novos + "</b></td><td><b>" + tot.visitantes + "</b></td><td><b>" + tot.aniv + "</b></td><td><b>" + reais(tot.ent) + "</b></td><td><b>" + reais(tot.sai) + "</b></td><td></td><td></td></tr></tfoot></table></div>";
    h += '<div class="grade-acoes">' +
      '<button class="acao-rede" id="rdMembros">📋<b>Todos os membros</b><span>lista e planilha com a congregação de cada um</span></button>' +
      '<button class="acao-rede" id="rdAniv">🎂<b>Aniversariantes do mês</b><span>de todas as congregações</span></button>' +
      '<button class="acao-rede" id="rdFin">💰<b>Financeiro do mês</b><span>entradas e saídas por congregação</span></button>' +
      '<button class="acao-rede" id="rdCom">📢<b>Comunicado para todas</b><span>aparece no painel de cada congregação</span></button>' +
      '<button class="acao-rede" id="rdEv">📅<b>Evento para todas</b><span>entra na agenda de cada congregação</span></button>' +
      '<button class="acao-rede" id="rdTransf">🔁<b>Transferir membro</b><span>de uma congregação para outra</span></button></div>';
    h += '<p class="sutil pequeno">Pasta da rede: ' + esc(rede().pastaNome || rede().pasta) + " · conta Google da rede: <b>" + esc(info.info.contaGoogle || "não informada") + '</b> <button class="link" id="rdConta">alterar</button></p>';
    if (!info.info.contaGoogle) h = h.replace('<div class="tab-rolagem">', '<div class="alerta">Informe o e-mail da <b>conta Google da rede</b> (a mesma em todos os computadores) para ele ir nos convites. <button class="link" id="rdConta2">informar agora</button></div><div class="tab-rolagem">');
    $("conteudo").innerHTML = h;
    $("rdAtualizar").onclick = async function () { cache = {}; info = null; R.rede(); };
    $("rdNova").onclick = novaCongregacao;
    $("rdConta").onclick = definirConta; if ($("rdConta2")) $("rdConta2").onclick = definirConta;
    U.liga("[data-convite]", "click", function (el) { var c = info.info.congregacoes.find(function (x) { return x.id === el.dataset.convite; }); gerarConvite(c, null); });
    U.liga("[data-entrar]", "click", async function (el) {
      var x = cache[el.dataset.entrar]; if (!x || !x.inst) return;
      var est = JSON.parse(x.base); delete cache[x.c.id];   // ao voltar, recarrega
      await U.rede.entrarCongregacao(x.inst, est, { id: x.c.id, nome: x.c.nome, conhecidos: x.conhecidos });
    });
    U.liga("[data-mais]", "click", function (el) { maisOpcoes(cache[el.dataset.mais]); });
    U.liga("[data-criar]", "click", function (el) { var c = info.info.congregacoes.find(function (x) { return x.id === el.dataset.criar; }); criarDados(c); });
    $("rdMembros").onclick = todosMembros; $("rdAniv").onclick = anivTodas; $("rdFin").onclick = financeiroTodas;
    $("rdCom").onclick = comunicado; $("rdEv").onclick = eventoGeral; $("rdTransf").onclick = transferir;
    if (lista.some(function (x) { return x.carregando; })) carregarTodas().then(function () { if (U.telaAtual === "rede") R.rede(); });
  };

  // ------------------------------------------------------------ convite: LINK + QR code (celular/navegador) e arquivo (programa do PC)
  function siteAtual() { return window.HostWeb ? (location.origin + location.pathname).replace(/index\.html$/i, "") : ""; }
  function b64url(txt) { return btoa(unescape(encodeURIComponent(txt))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); }
  // endereço do site da Central na internet: fica no rede.json para todos os computadores da SEDE gerarem o mesmo link
  async function garantirSite() {
    var s = siteAtual();
    if (s && info.info.siteWeb !== s) { try { await lerInfo(); info.info.siteWeb = s; await gravarInfo(); } catch (e) { } }
    return info.info.siteWeb || s || "";
  }
  async function gerarConvite(c, usuario) {
    var pastaNome = rede().pastaNome || String(rede().pasta).split(/[\\/]/).filter(Boolean).pop() || "Exibra Rede";
    var conv = { formato: "exibra-convite", versao: 1, rede: { id: info.info.id, nome: info.info.nome }, pastaNome: pastaNome, conta: info.info.contaGoogle || "",
      cong: { id: c.id, nome: c.nome }, usuario: usuario ? { id: usuario.id, nome: usuario.nome } : null, criadoEm: new Date().toISOString() };
    var nomeArq = "Convite " + c.nome.replace(/[\\/:*?"<>|]/g, "-") + ".exibra-convite";
    var site = await garantirSite();
    if (!site) {   // programa do PC sem o endereço do site: pede uma vez (ou segue só com o arquivo)
      var s0 = await U.modal("Endereço da Central na internet", "<p>Com o endereço do site, o convite vira um <b>link</b> e um <b>QR code</b>: a congregação só toca no link pelo celular, sem instalar nada.</p>" +
        '<label>Endereço do site<input id="cvSite" placeholder="https://usuario.github.io/exibra-central/"></label>',
        [{ texto: "Só o arquivo", valor: "" }, { texto: "Salvar", classe: "primario", validar: function () { return /^https:\/\/[^\s]+$/i.test(U.val("cvSite")) || (U.toast("Cole o endereço começando com https://"), false); }, valor: function () { return U.val("cvSite"); } }]);
      if (s0) { site = s0.replace(/#.*$/, "").replace(/index\.html$/i, ""); if (!/\/$/.test(site)) site += "/"; await lerInfo(); info.info.siteWeb = site; await gravarInfo(); }
    }
    // link curto: só o que a página precisa para achar a rede (nada de senha)
    var link = site ? site + "#c=" + b64url(JSON.stringify({ r: [conv.rede.id, conv.rede.nome], p: pastaNome, a: conv.conta, c: [c.id, c.nome], u: usuario ? [usuario.id, usuario.nome] : 0 })) : "";
    var quem = usuario ? usuario.nome : "";
    var msg = link ?
      "📨 Convite da Exibra Central – " + c.nome + "\n\n" +
      "1) Toque neste link:\n" + link + "\n\n" +
      "2) Toque em \"Entrar com Google\" e escolha a conta " + (conv.conta || "da rede") + " (a senha eu passo por telefone).\n" +
      (usuario ? "3) Entre como " + quem + " com a senha provisória (passo por telefone) e crie a sua senha.\n" : "3) Crie o administrador e a senha da congregação.\n") +
      "4) No celular, toque em \"Instalar\" (ou Compartilhar > Adicionar à Tela de Início no iPhone) para ficar com o ícone da Central.\n\n" +
      "Pronto: a congregação fica ligada à SEDE."
      :
      "Convite da Exibra Central – " + c.nome + "\n\n" +
      "1) Instale o Exibra Office com os \"Recursos para igrejas\" (marque também \"Google Drive\").\n" +
      "2) Dê dois cliques no arquivo \"" + nomeArq + "\" que vai junto.\n" +
      "3) Quando o Google Drive pedir, entre com a conta " + (conv.conta || "da rede") + " (a senha eu passo por telefone).\n" +
      (usuario ? "4) Na Central, entre como " + quem + " com a senha provisória (passo por telefone). Ela pede para criar a sua senha.\n" : "4) Na Central, crie o administrador e a senha da congregação.\n") +
      "\nPronto: a congregação fica ligada à SEDE.";
    if (!link) await U.salvarArquivo(nomeArq, U.textoB64(JSON.stringify(conv, null, 1)), false);
    var qr = link ? Docs.qr(link, 260) : "";
    var corpo = link ?
      '<div class="convite-link"><img class="convite-qr" alt="QR code do convite" src="' + qr + '"><div>' +
      "<p><b>Mande pelo WhatsApp.</b> A pessoa só toca no link (ou aponta a câmera do celular para o QR code): a Central abre já na congregação <b>" + esc(c.nome) + "</b>" + (usuario ? ", com o usuário <b>" + esc(quem) + "</b>" : "") + ".</p>" +
      (conv.conta ? "" : '<p class="alerta pequeno">Falta informar a conta Google da rede (botão "alterar" na tela Congregações) para ela aparecer no convite.</p>') +
      "</div></div>" +
      '<textarea id="cvMsg" rows="8" readonly>' + esc(msg) + "</textarea>" +
      "<p class='sutil pequeno'>Por segurança, as senhas (do Google e da Central) vão por telefone ou pessoalmente, nunca na mesma mensagem. O link não tem senha nenhuma.</p>"
      :
      "<p>O arquivo <b>" + esc(nomeArq) + "</b> foi salvo. Mande por WhatsApp ou e-mail junto com esta mensagem:</p>" +
      '<textarea id="cvMsg" rows="9" readonly>' + esc(msg) + "</textarea><p class='sutil pequeno'>Por segurança, as senhas (do Google e da Central) vão por telefone ou pessoalmente, nunca no mesmo envio.</p>";
    var botoes = link ?
      [{ texto: "Arquivo p/ computador", valor: "arq" }, { texto: "Baixar QR code", valor: "qr" }, { texto: "Copiar", valor: "copiar" }, { texto: "Enviar pelo WhatsApp", classe: "primario", valor: "wpp" }, { texto: "Fechar", valor: true }]
      : [{ texto: "Copiar mensagem", valor: "copiar" }, { texto: "Pronto", classe: "primario", valor: true }];
    window.__ultimoConvite = conv; window.__ultimoConviteLink = link; window.__ultimoConviteMsg = msg;
    for (;;) {
      var r = await U.modal("Convite de " + esc(c.nome), corpo, botoes);
      if (r === "copiar") { try { await navigator.clipboard.writeText(msg); U.toast("Mensagem copiada. Cole no WhatsApp."); } catch (e) { U.toast("Não consegui copiar. Selecione o texto e copie."); } }
      else if (r === "wpp") host("abrirLink", "https://wa.me/?text=" + encodeURIComponent(msg)).catch(function () { });
      else if (r === "qr") await U.salvarArquivo("QR convite " + c.nome.replace(/[\\/:*?"<>|]/g, "-") + ".gif", qr.split(",")[1], false);
      else if (r === "arq") await U.salvarArquivo(nomeArq, U.textoB64(JSON.stringify(conv, null, 1)), false);
      if (!link || r === true || r == null || r === "wpp") break;
    }
    return conv;
  }
  async function definirConta() {
    var r = await U.modal("Conta Google da rede", '<p>E-mail da conta Google que todos usam no Google Drive (ex.: rede.ad115@gmail.com). Ele vai escrito no convite para a congregação saber qual conta usar. A senha não é guardada.</p><label>E-mail<input id="cgEmail" type="email" value="' + esc(info.info.contaGoogle || "") + '"></label>' +
      '<label>Endereço da Central na internet (opcional)<input id="cgSite" placeholder="https://usuario.github.io/exibra-central/" value="' + esc(info.info.siteWeb || siteAtual()) + '"></label>',
      [{ texto: "Cancelar", valor: null }, { texto: "Salvar", classe: "primario", valor: function () { return { e: U.val("cgEmail"), s: U.val("cgSite") }; } }]);
    if (r == null) return;
    await lerInfo(); info.info.contaGoogle = r.e;
    if (/^https:\/\//i.test(r.s)) { var st = r.s.replace(/#.*$/, "").replace(/index\.html$/i, ""); info.info.siteWeb = /\/$/.test(st) ? st : st + "/"; }
    await gravarInfo(); U.toast("Conta da rede salva."); R.rede();
  }

  // ------------------------------------------------------------ nova congregação
  async function novaCongregacao() {
    var r = await U.modal("Nova congregação",
      '<div class="g2"><label>Nome<input id="ncNome" placeholder="AD402 – Vila Nova"></label><label>Código (pasta)<input id="ncId" placeholder="ad402"></label></div>' +
      '<label class="marcar"><input type="checkbox" id="ncCriar" checked> Já criar os dados da congregação (a SEDE define o administrador e a senha inicial)</label>' +
      '<div id="ncAdm"><div class="g3"><label>Administrador (nome)<input id="ncAdmNome" placeholder="Ex.: Dc. Marcos (secretaria)"></label><label>Senha inicial<input id="ncSenha" type="password"></label><label>Repita<input id="ncSenha2" type="password"></label></div>' +
      '<p class="sutil pequeno">Passe o nome e a senha inicial ao responsável da congregação e peça para trocar a senha no primeiro acesso.</p></div>',
      [{ texto: "Cancelar", valor: null }, { texto: "Criar", classe: "primario", validar: function () {
        var id = slug(U.val("ncId") || U.val("ncNome"));
        if (!U.val("ncNome") || id.length < 2) { U.toast("Preencha o nome e o código."); return false; }
        if (id === "sede" || (info.info.congregacoes || []).some(function (c) { return c.id === id; })) { U.toast("Já existe uma congregação com o código " + id + "."); return false; }
        if ($("ncCriar").checked) {
          if (!U.val("ncAdmNome")) { U.toast("Digite o nome do administrador."); return false; }
          if ($("ncSenha").value.length < 8) { U.toast("A senha precisa ter pelo menos 8 caracteres."); return false; }
          if ($("ncSenha").value !== $("ncSenha2").value) { U.toast("As senhas não são iguais."); return false; }
        }
        return true;
      }, valor: function () { return { nome: U.val("ncNome"), id: slug(U.val("ncId") || U.val("ncNome")), criar: $("ncCriar").checked, adm: U.val("ncAdmNome"), senha: $("ncSenha").value }; } }], true);
    if (!r) return;
    var c = { id: r.id, nome: r.nome, criadaEm: new Date().toISOString() };
    try {
      await lerInfo(); info.info.congregacoes = info.info.congregacoes || []; info.info.congregacoes.push(c); await gravarInfo();
      D.registrarLgpd(E(), "Congregação cadastrada na rede", c.nome); U.mudou();
      if (r.criar) await criarDados(c, r.adm, r.senha); else { R.rede(); await gerarConvite(c, null); }
    } catch (e) { U.alerta("Não consegui criar: " + esc(e.message)); }
  }
  async function criarDados(c, adm, senha) {
    if (!adm) {
      var r = await U.modal("Criar os dados de " + esc(c.nome), '<div class="g3"><label>Administrador (nome)<input id="cdNome"></label><label>Senha inicial<input id="cdSenha" type="password"></label><label>Repita<input id="cdSenha2" type="password"></label></div>',
        [{ texto: "Cancelar", valor: null }, { texto: "Criar", classe: "primario", validar: function () { return U.val("cdNome") && $("cdSenha").value.length >= 8 && $("cdSenha").value === $("cdSenha2").value || (U.toast("Confira o nome e a senha (mínimo 8, iguais)."), false); }, valor: function () { return { adm: U.val("cdNome"), senha: $("cdSenha").value }; } }]);
      if (!r) return; adm = r.adm; senha = r.senha;
    }
    var ig = E().igreja, est = D.novoEstado(c.nome, adm);
    // a congregação já nasce com os dados que vêm da SEDE (pastor presidente, CNPJ, logo, cidade)
    ["cnpj", "cidade", "uf", "pastor", "cargoPastor", "logo", "corPrincipal", "email"].forEach(function (k) { if (ig[k]) est.igreja[k] = ig[k]; });
    est.igreja.nome = c.nome; est.igreja.sigla = c.id.toUpperCase();
    D.registrarLgpd(est, "Congregação criada pela SEDE", E().igreja.nome);
    var inst = window.NovoCofre(); inst.separador = U.separador;
    var rec = await inst.criar(adm, senha, "", est);
    await inst.adicionarSede(E().rede.pub, E().rede.nome);
    var x = { c: c, inst: inst, est: est, base: null, conhecidos: {} };
    await gravar(x); x.alterado = new Date().toISOString(); cache[c.id] = x;
    await U.mostrarChave(rec, "Chave de recuperação de " + c.nome, "Entregue esta chave ao pastor da congregação (ou guarde na SEDE). Com ela dá para trocar a senha do administrador da congregação. A SEDE sempre consegue entrar, mesmo sem ela.");
    R.rede();
    await gerarConvite(c, inst.listaUsuarios().find(function (u) { return u.admin; }));
  }

  async function maisOpcoes(x) {
    if (!x || !x.inst) return;
    var admins = x.inst.listaUsuarios();
    var r = await U.modal(esc(x.c.nome), '<p class="sutil">Usuários: ' + admins.map(function (u) { return esc(u.nome) + (u.admin ? " (administrador)" : ""); }).join(", ") + "</p>" +
      '<label>Trocar a senha de<select id="moU">' + admins.map(function (u) { return '<option value="' + esc(u.id) + '">' + esc(u.nome) + "</option>"; }).join("") + "</select></label>" +
      '<div class="g2"><label>Nova senha<input type="password" id="moS"></label><label>Repita<input type="password" id="moS2"></label></div>',
      [{ texto: "Convite", valor: "conv" }, { texto: "Nova chave de recuperação", valor: "rec" }, { texto: "Fechar", valor: null }, { texto: "Trocar senha", classe: "primario", validar: function () { return $("moS").value.length >= 8 && $("moS").value === $("moS2").value || (U.toast("A senha precisa ter 8 caracteres e ser igual nos dois campos."), false); }, valor: function () { return { u: U.val("moU"), s: $("moS").value }; } }]);
    try {
      if (r === "conv") { var u0 = admins.find(function (u) { return u.admin; }); await gerarConvite(x.c, u0); return; }
      if (r === "rec") { var rec = await x.inst.novaRecuperacao(); await gravar(x); await U.mostrarChave(rec, "Chave de recuperação de " + x.c.nome); return; }
      if (r && r.u) {
        var u = admins.find(function (q) { return q.id === r.u; });
        await x.inst.salvarUsuario({ id: u.id, nome: u.nome, admin: u.admin, perms: u.perms, dica: "" }, r.s);
        D.registrarLgpd(x.est, "Senha trocada pela SEDE", u.nome); await gravar(x);
        U.toast("Senha de " + u.nome + " trocada. Avise a congregação.");
      }
    } catch (e) { U.alerta(esc(e.message)); }
  }

  // ------------------------------------------------------------ relatórios de todas
  function prontas() { return todas().filter(function (x) { return x.est; }); }
  function baixarCsv(nome, cab, linhas) {
    var csv = "\ufeff" + [cab].concat(linhas).map(function (l) { return l.map(function (v) { v = String(v == null ? "" : v); return /[;"\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(";"); }).join("\r\n");
    U.salvarArquivo(nome, U.textoB64(csv), true);
  }
  async function todosMembros() {
    var linhas = [];
    prontas().forEach(function (x) { D.ativos(x.est).forEach(function (m) { linhas.push([x.c.nome, m.nome, m.telefone, m.cargo, D.dataBR(m.nascimento), m.batismo ? D.dataBR(m.batismo) : ""]); }); });
    linhas.sort(function (a, b) { return a[0].localeCompare(b[0]) || a[1].localeCompare(b[1]); });
    D.registrarLgpd(E(), "Lista de membros de todas as congregações", linhas.length + " pessoas"); U.mudou();
    var v = await U.modal("Todos os membros", "<p>" + linhas.length + " membros ativos em " + prontas().length + " igrejas.</p>", [{ texto: "Planilha (CSV)", valor: "csv" }, { texto: "Imprimir", classe: "primario", valor: "imp" }]);
    var cab = ["Congregação", "Nome", "Telefone", "Cargo", "Nascimento", "Batismo"];
    if (v === "csv") baixarCsv("membros-todas-congregacoes.csv", cab, linhas);
    if (v === "imp") Docs.imprimir(Docs.tabelaSimples(E(), "Membros de todas as congregações", cab, linhas, D.dataBR(D.hojeISO())));
  }
  function anivTodas() {
    var mes = new Date().getMonth(), linhas = [];
    prontas().forEach(function (x) { D.aniversariantes(x.est, mes).forEach(function (m) { var d = D.deISO(m.nascimento); linhas.push([String(d.getDate()).padStart(2, "0"), m.nome, x.c.nome, m.telefone]); }); });
    linhas.sort(function (a, b) { return a[0].localeCompare(b[0]) || a[1].localeCompare(b[1]); });
    Docs.imprimir(Docs.tabelaSimples(E(), "Aniversariantes de " + D.MESES[mes] + " – todas as congregações", ["Dia", "Nome", "Congregação", "Telefone"], linhas, linhas.length + " pessoas"));
  }
  function financeiroTodas() {
    var m = chaveMes(), linhas = [], te = 0, ts = 0;
    prontas().forEach(function (x) {
      var r = resumo(x.est), diz = 0, mis = 0;
      ((x.est.financeiro || {}).lancamentos || []).forEach(function (l) { if (String(l.data).slice(0, 7) === m && l.tipo === "entrada") { if (/d[ií]zimo/i.test(l.categoria)) diz += +l.valor || 0; if (/miss/i.test(l.categoria)) mis += +l.valor || 0; } });
      te += r.ent; ts += r.sai;
      linhas.push([x.c.nome, reais(diz), reais(mis), reais(r.ent), reais(r.sai), reais(r.ent - r.sai)]);
    });
    linhas.push(["TOTAL", "", "", reais(te), reais(ts), reais(te - ts)]);
    Docs.imprimir(Docs.tabelaSimples(E(), "Financeiro de " + D.MESES[new Date().getMonth()] + " – todas as congregações", ["Congregação", "Dízimos", "Missões", "Entradas", "Saídas", "Saldo do mês"], linhas, D.dataBR(D.hojeISO())));
  }

  // ------------------------------------------------------------ SEDE envia para todas
  function escolherDestinos(id) {
    return '<div class="lista-marcar" id="' + id + '">' + prontas().filter(function (x) { return !x.sede; }).map(function (x) { return '<label class="marcar"><input type="checkbox" value="' + esc(x.c.id) + '" checked> ' + esc(x.c.nome) + "</label>"; }).join("") + "</div>";
  }
  function destinos(id) { return Array.prototype.map.call(document.querySelectorAll("#" + id + " input:checked"), function (i) { return i.value; }); }
  async function enviarPara(ids, fn, desc) {
    var ok = 0, erros = [];
    for (var i = 0; i < ids.length; i++) { var x = cache[ids[i]]; if (!x || !x.inst) continue; try { fn(x.est, x); D.registrarLgpd(x.est, desc, "pela SEDE"); await gravar(x); ok++; } catch (e) { erros.push(x.c.nome + ": " + e.message); } }
    if (erros.length) U.alerta("Algumas congregações não receberam:<br>" + erros.map(esc).join("<br>"));
    return ok;
  }
  async function comunicado() {
    var r = await U.modal("Comunicado para as congregações", '<label>Título<input id="cmT" placeholder="Ex.: Santa Ceia geral dia 3"></label><label>Mensagem<textarea id="cmX" rows="5"></textarea></label><p class="sutil">Enviar para:</p>' + escolherDestinos("cmD"),
      [{ texto: "Cancelar", valor: null }, { texto: "Enviar", classe: "primario", validar: function () { return !!U.val("cmT") || (U.toast("Digite o título."), false); }, valor: function () { return { t: U.val("cmT"), x: U.val("cmX"), d: destinos("cmD") }; } }], true);
    if (!r) return;
    var c = { id: D.novoId(), titulo: r.t, texto: r.x, data: new Date().toISOString(), de: E().igreja.nome };
    var n = await enviarPara(r.d, function (est) { est.comunicados = est.comunicados || []; est.comunicados.unshift(Object.assign({}, c)); }, "Comunicado da SEDE: " + r.t);
    E().comunicados = E().comunicados || []; E().comunicados.unshift(c); U.mudou();
    U.toast("Comunicado enviado para " + n + " congregação(ões).");
  }
  async function eventoGeral() {
    var r = await U.modal("Evento para as congregações", '<label>Título<input id="egT" placeholder="Ex.: Convenção de jovens"></label><div class="g4"><label>Data<input type="date" id="egD" value="' + D.hojeISO() + '"></label><label>Início<input type="time" id="egI" value="19:00"></label><label>Fim<input type="time" id="egF" value="21:00"></label><label>Local<input id="egL" value="SEDE"></label></div><label>Observação<input id="egO"></label><p class="sutil">Colocar na agenda de:</p>' + escolherDestinos("egDest"),
      [{ texto: "Cancelar", valor: null }, { texto: "Enviar", classe: "primario", validar: function () { return !!U.val("egT") || (U.toast("Digite o título."), false); }, valor: function () { return { t: U.val("egT"), d: U.val("egD"), i: U.val("egI"), f: U.val("egF"), l: U.val("egL"), o: U.val("egO"), dest: destinos("egDest") }; } }], true);
    if (!r) return;
    var ev = { id: D.novoId(), titulo: r.t, tipo: "Evento", data: r.d, horaIni: r.i, horaFim: r.f, espaco: r.l, responsavel: E().igreja.nome, obs: (r.o ? r.o + " · " : "") + "Evento da SEDE", daSede: true, inscricoes: { ativa: false, valor: 0, vagas: 0, inscritos: [] } };
    var n = await enviarPara(r.dest, function (est) { est.eventos = est.eventos || []; est.eventos.push(JSON.parse(JSON.stringify(ev))); }, "Evento da SEDE: " + r.t);
    E().eventos.push(ev); U.mudou();
    U.toast("Evento colocado na agenda da SEDE e de " + n + " congregação(ões).");
  }

  // ------------------------------------------------------------ transferência de membro
  async function transferir() {
    var ps = prontas();
    var opc = ps.map(function (x) { return '<option value="' + esc(x.c.id) + '">' + esc(x.c.nome) + "</option>"; }).join("");
    var corpo = '<div class="g2"><label>De<select id="trDe">' + opc + '</select></label><label>Para<select id="trPara">' + opc + "</select></label></div>" +
      '<label>Membro<input id="trBusca" type="search" placeholder="Digite para filtrar"></label><select id="trM" size="8" class="lista-sel"></select>' +
      '<label class="marcar"><input type="checkbox" id="trCarta" checked> Imprimir a carta de transferência</label>';
    var promessa = U.modal("Transferir membro", corpo, [{ texto: "Cancelar", valor: null }, { texto: "Transferir", classe: "primario", validar: function () {
      if (!U.val("trM")) { U.toast("Escolha o membro."); return false; } if (U.val("trDe") === U.val("trPara")) { U.toast("Escolha congregações diferentes."); return false; } return true;
    }, valor: function () { return { de: U.val("trDe"), para: U.val("trPara"), m: U.val("trM"), carta: $("trCarta").checked }; } }], true);
    function preencher() {
      var x = ps.find(function (q) { return q.c.id === U.val("trDe"); }), b = D.semAcento(U.val("trBusca"));
      $("trM").innerHTML = D.ativos(x.est).filter(function (m) { return !b || D.semAcento(m.nome).indexOf(b) >= 0; }).sort(function (a, c) { return a.nome.localeCompare(c.nome); })
        .map(function (m) { return '<option value="' + esc(m.id) + '">' + esc(m.nome) + "</option>"; }).join("");
    }
    $("trDe").onchange = preencher; $("trBusca").oninput = preencher; if (ps[1]) $("trPara").value = ps[1].c.id; preencher();
    var r = await promessa; if (!r) return;
    var de = ps.find(function (q) { return q.c.id === r.de; }), para = ps.find(function (q) { return q.c.id === r.para; });
    var m = de.est.membros.find(function (q) { return q.id === r.m; }); if (!m) return;
    if (!(await U.confirmar("Transferir " + m.nome + " de " + de.c.nome + " para " + para.c.nome + "?", "Transferir"))) return;
    try {
      var novo = JSON.parse(JSON.stringify(m)); delete novo._m;
      novo.origem = "Transferência"; novo.igrejaAnterior = de.c.nome; novo.situacao = "ativo";
      novo.obs = (novo.obs ? novo.obs + "\n" : "") + "Transferido(a) de " + de.c.nome + " em " + D.dataBR(D.hojeISO()) + " (pela SEDE).";
      if (r.carta) {
        var n = D.proximoNumero(de.est, "carta"); D.registrarDocumento(de.est, "transferencia", "Carta de transferência (mudança)", m.nome, n.texto);
        Docs.imprimir(Docs.paginaDocumento("transferencia", m, de.est, n.texto, { destino: para.c.nome }));
      }
      de.est.membros = de.est.membros.filter(function (q) { return q.id !== m.id; });
      para.est.membros.push(novo);
      D.registrarLgpd(de.est, "Membro transferido (saída)", m.nome + " → " + para.c.nome);
      D.registrarLgpd(para.est, "Membro transferido (entrada)", m.nome + " ← " + de.c.nome);
      for (var k = 0, l = [de, para]; k < 2; k++) { if (l[k].sede) U.mudou(); else await gravar(l[k]); }
      U.toast(m.nome + " agora é membro de " + para.c.nome + ".");
      R.rede();
    } catch (e) { U.alerta("Não consegui transferir: " + esc(e.message)); }
  }

  window.__redeTela = { cache: function () { return cache; }, carregarTodas: carregarTodas, limpar: function () { cache = {}; info = null; } };
})();
