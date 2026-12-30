// Exibra Central 0.9 - financeiro, patrimônio, agenda/eventos, programação do culto, artes e contagem regressiva
(function () {
  "use strict";
  var U = window.CentralUI, esc = Docs.esc, $ = function (id) { return document.getElementById(id); };
  if (window.ExibraWSP && window.chrome && window.chrome.webview) ExibraWSP.viaHost = function (acao, dados) { return U.host(acao, dados); };
  var val = U.val, opcoes = U.opcoes;
  function E() { return U.E; }

  // ------------------------------------------------------------ dinheiro
  var fmt = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
  function reais(v) { return fmt.format(+v || 0); }
  function lerValor(s) {
    s = String(s == null ? "" : s).replace(/[R$\s]/g, "");
    if (s.indexOf(",") >= 0) s = s.replace(/\./g, "").replace(",", ".");
    else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");   // 18.500 = dezoito mil e quinhentos
    var n = parseFloat(s); return isNaN(n) ? 0 : Math.round(n * 100) / 100;
  }
  function valorTxt(v) { return (+v || 0).toFixed(2).replace(".", ","); }
  var CAT_ENTRADA = ["Dízimo", "Oferta", "Oferta missionária", "Campanha", "Cantina / bazar", "Doação", "Outras entradas"];
  var CAT_SAIDA = ["Aluguel", "Água / luz / internet", "Manutenção", "Material de limpeza", "Ação social", "Missões", "Ministérios", "Prebenda / ajuda de custo", "Impostos e taxas", "Outras saídas"];
  var FORMAS = ["Dinheiro", "Pix", "Cartão", "Transferência", "Cheque"];

  // ------------------------------------------------------------ menu: telas novas
  function addTela(t, depoisDe) {
    var i = U.TELAS.findIndex(function (x) { return x.id === depoisDe; });
    U.TELAS.splice(i + 1, 0, t);
  }
  addTela({ id: "culto", nome: "Programação do culto", ico: "culto" }, "escala");
  addTela({ id: "agenda", nome: "Agenda e eventos", ico: "agenda" }, "culto");
  addTela({ id: "financeiro", nome: "Financeiro", ico: "financeiro" }, "atas");
  addTela({ id: "patrimonio", nome: "Patrimônio", ico: "patrimonio" }, "financeiro");
  addTela({ id: "artes", nome: "Artes e telão", ico: "artes" }, "contatos");
  var R = U.RENDER;

  // painel: acrescenta próximos eventos e saldo do mês
  var painelOriginal = R.painel;
  R.painel = function () {
    painelOriginal();
    var e = E(), hoje = D.hojeISO();
    var prox = e.eventos.filter(function (ev) { return ev.data >= hoje; }).sort(function (a, b) { return (a.data + a.horaIni).localeCompare(b.data + b.horaIni); }).slice(0, 5);
    var mes = hoje.slice(0, 7), r = resumoMes(mes), veAgenda = U.perm("agenda") !== "nenhum", veCaixa = U.perm("financeiro") !== "nenhum";
    if (!veAgenda && !veCaixa) return;
    var h = '<div class="colunas2">' + (!veAgenda ? "" : '<div class="painel-caixa"><h2>📅 Próximos eventos</h2>' + (prox.length ? '<ul class="lista-simples">' + prox.map(function (ev) {
      return "<li><b>" + D.dataBR(ev.data) + "</b><span>" + esc(ev.horaIni || "") + " · " + esc(ev.titulo) + '</span><span class="espaco"></span><span class="sutil">' + esc(ev.espaco || "") + "</span></li>";
    }).join("") + "</ul>" : '<p class="sutil">Nada marcado.</p>') + "</div>") + (!veCaixa ? "</div>" :
      '<div class="painel-caixa"><h2>💰 Caixa de ' + D.MESES[+mes.slice(5) - 1] + '</h2><div class="fin-mini"><div><span class="sutil">Entradas</span><b class="pos">' + reais(r.ent) +
      '</b></div><div><span class="sutil">Saídas</span><b class="neg">' + reais(r.sai) + '</b></div><div><span class="sutil">Saldo do mês</span><b>' + reais(r.ent - r.sai) + "</b></div></div></div></div>");
    $("conteudo").insertAdjacentHTML("beforeend", h);
  };

  // ============================================================ FINANCEIRO
  function lanc() { return E().financeiro.lancamentos; }
  function resumoMes(mes) {
    var ent = 0, sai = 0, porCat = {};
    lanc().forEach(function (l) {
      if (l.data.slice(0, 7) !== mes) return;
      if (l.tipo === "entrada") ent += l.valor; else sai += l.valor;
      var k = l.tipo + "|" + l.categoria; porCat[k] = (porCat[k] || 0) + l.valor;
    });
    return { ent: Math.round(ent * 100) / 100, sai: Math.round(sai * 100) / 100, porCat: porCat };
  }
  function saldoAte(mesInclusive) {
    var s = 0; lanc().forEach(function (l) { if (l.data.slice(0, 7) <= mesInclusive) s += l.tipo === "entrada" ? l.valor : -l.valor; });
    return Math.round(s * 100) / 100;
  }
  var finMes = D.hojeISO().slice(0, 7), finFiltro = "";
  R.financeiro = function () {
    var e = E(), r = resumoMes(finMes), ano = +finMes.slice(0, 4), m = +finMes.slice(5) - 1;
    var acoes = '<select id="fnMes">' + opcoes(D.MESES.map(function (n, i) { return { v: i, t: n }; }), m) + '</select><input id="fnAno" type="number" class="curto" value="' + ano + '">';
    var h = U.cab("Financeiro", "Dízimos, ofertas e despesas. Os valores ficam protegidos pela senha da Central.", acoes);
    h += '<div class="grade-cards fin-cards">' +
      '<div class="card-mod"><div class="card-rot">Entradas do mês</div><div class="card-num pos">' + reais(r.ent) + "</div></div>" +
      '<div class="card-mod"><div class="card-rot">Saídas do mês</div><div class="card-num neg">' + reais(r.sai) + "</div></div>" +
      '<div class="card-mod"><div class="card-rot">Resultado do mês</div><div class="card-num">' + reais(r.ent - r.sai) + "</div></div>" +
      '<div class="card-mod"><div class="card-rot">Saldo em caixa (acumulado)</div><div class="card-num">' + reais(saldoAte(finMes)) + "</div></div></div>";
    h += '<div class="barra-acoes"><button class="primario" id="fnFech">🧮 Fechamento do culto</button><button class="secundario" id="fnEnt">＋ Entrada</button><button class="secundario" id="fnSai">－ Saída</button>' +
      '<span class="espaco"></span><button class="secundario" id="fnRel">📊 Relatório do mês</button><button class="secundario" id="fnCsv">⬇ Planilha</button></div>';
    h += '<div class="filtros"><input id="fnBusca" type="search" placeholder="Filtrar por descrição, categoria ou nome" value="' + esc(finFiltro) + '"></div><div id="fnLista"></div>';
    h += '<div class="colunas2"><div class="painel-caixa"><h2>Por categoria</h2><canvas id="fnGraf" width="560" height="260"></canvas></div><div class="painel-caixa"><h2>Fechamentos de culto</h2><div id="fnFechs"></div></div></div>';
    $("conteudo").innerHTML = h;
    function lista() {
      var b = D.semAcento(finFiltro);
      var l = lanc().filter(function (x) { return x.data.slice(0, 7) === finMes && (!b || D.semAcento(x.descricao + " " + x.categoria + " " + (x.pessoa || "")).indexOf(b) >= 0); })
        .sort(function (a, c) { return c.data.localeCompare(a.data); });
      $("fnLista").innerHTML = l.length ? '<table class="tab tab-clique"><thead><tr><th>Data</th><th>Categoria</th><th>Descrição</th><th>Forma</th><th class="num">Valor</th><th></th></tr></thead><tbody>' +
        l.map(function (x) {
          return '<tr data-l="' + x.id + '"><td>' + D.dataBR(x.data) + "</td><td>" + esc(x.categoria) + "</td><td>" + esc(x.descricao || "") + (x.pessoa ? ' <span class="sutil">· ' + esc(x.pessoa) + "</span>" : "") +
            "</td><td>" + esc(x.forma || "") + '</td><td class="num ' + (x.tipo === "entrada" ? "pos" : "neg") + '">' + (x.tipo === "entrada" ? "" : "− ") + reais(x.valor) + "</td><td>" +
            (x.tipo === "entrada" && x.pessoa ? '<button class="link" data-rec="' + x.id + '">recibo</button>' : "") + "</td></tr>";
        }).join("") + "</tbody></table>" : '<div class="vazio-3d"><img src="img/mod-financeiro.png" alt=""><p>Nenhum lançamento em ' + D.MESES[m] + ".</p></div>";
      Array.prototype.forEach.call($("fnLista").querySelectorAll("tr[data-l]"), function (tr) {
        tr.onclick = function (ev) { if (ev.target.dataset.rec) return; editarLanc(tr.dataset.l); };
      });
      Array.prototype.forEach.call($("fnLista").querySelectorAll("[data-rec]"), function (b) { b.onclick = function () { recibo(b.dataset.rec); }; });
    }
    function grafico() {
      var c = $("fnGraf"), g = c.getContext("2d"), itens = Object.keys(r.porCat).map(function (k) { var p = k.split("|"); return { tipo: p[0], cat: p[1], v: r.porCat[k] }; })
        .sort(function (a, b) { return b.v - a.v; }).slice(0, 8);
      g.clearRect(0, 0, c.width, c.height);
      if (!itens.length) { g.fillStyle = "#7a88aa"; g.font = "14px Segoe UI"; g.fillText("Sem lançamentos no mês.", 10, 30); return; }
      var max = Math.max.apply(null, itens.map(function (i) { return i.v; })), h = 26;
      itens.forEach(function (it, i) {
        var y = 10 + i * (h + 6), w = Math.max(2, (c.width - 300) * it.v / max);
        g.fillStyle = "#4a5a80"; g.font = "13px Segoe UI"; g.fillText(it.cat, 0, y + 17);
        g.fillStyle = it.tipo === "entrada" ? "#16a34a" : "#dc2626"; g.beginPath(); g.roundRect ? g.roundRect(160, y, w, h, 6) : g.rect(160, y, w, h); g.fill();
        g.fillStyle = "#050d25"; g.font = "600 13px Segoe UI"; g.fillText(reais(it.v), 166 + w, y + 17);
      });
    }
    function fechs() {
      var f = e.financeiro.fechamentos.filter(function (x) { return x.data.slice(0, 7) === finMes; }).sort(function (a, b) { return b.data.localeCompare(a.data); });
      $("fnFechs").innerHTML = f.length ? '<ul class="lista-simples">' + f.map(function (x) {
        return "<li><b>" + D.dataBR(x.data) + "</b><span>" + esc(x.culto) + '</span><span class="espaco"></span><b>' + reais(x.total) + '</b><button class="link" data-fch="' + x.id + '">imprimir</button></li>';
      }).join("") + "</ul>" : '<p class="sutil">Nenhum fechamento neste mês.</p>';
      Array.prototype.forEach.call($("fnFechs").querySelectorAll("[data-fch]"), function (b) { b.onclick = function () { imprimirFechamento(e.financeiro.fechamentos.find(function (x) { return x.id === b.dataset.fch; })); }; });
    }
    $("fnMes").onchange = function () { finMes = $("fnAno").value + "-" + String(+this.value + 1).padStart(2, "0"); R.financeiro(); };
    $("fnAno").onchange = function () { finMes = this.value + "-" + finMes.slice(5); R.financeiro(); };
    $("fnBusca").oninput = function () { finFiltro = this.value; lista(); };
    $("fnEnt").onclick = function () { editarLanc(null, "entrada"); };
    $("fnSai").onclick = function () { editarLanc(null, "saida"); };
    $("fnFech").onclick = fechamento;
    $("fnRel").onclick = function () { relatorioMes(finMes); };
    $("fnCsv").onclick = function () {
      var l = lanc().filter(function (x) { return x.data.slice(0, 7) === finMes; }).sort(function (a, b) { return a.data.localeCompare(b.data); });
      var csv = D.csvGerar(["Data", "Tipo", "Categoria", "Descrição", "Pessoa", "Forma", "Valor"], l.map(function (x) { return [D.dataBR(x.data), x.tipo === "entrada" ? "Entrada" : "Saída", x.categoria, x.descricao, x.pessoa || "", x.forma, (x.tipo === "entrada" ? "" : "-") + valorTxt(x.valor)]; }));
      D.registrarLgpd(e, "Financeiro exportado", finMes); U.mudou();
      U.salvarArquivo("financeiro-" + finMes + ".csv", U.textoB64(csv), true);
    };
    lista(); grafico(); fechs();
  };

  async function editarLanc(id, tipo) {
    var e = E(), l = id ? lanc().find(function (x) { return x.id === id; }) : { id: D.novoId(), tipo: tipo, data: D.hojeISO(), categoria: tipo === "entrada" ? "Oferta" : "Manutenção", descricao: "", valor: 0, forma: "Dinheiro", membroId: "", pessoa: "" };
    var cats = l.tipo === "entrada" ? CAT_ENTRADA : CAT_SAIDA;
    var ativos = D.ativos(e).sort(function (a, b) { return a.nome.localeCompare(b.nome); });
    var r = await U.modal((id ? "Editar " : "Nova ") + (l.tipo === "entrada" ? "entrada" : "saída"),
      '<div class="g3"><label>Data<input type="date" id="lData" value="' + l.data + '"></label><label>Categoria<select id="lCat">' + opcoes(cats.indexOf(l.categoria) >= 0 ? cats : cats.concat([l.categoria]), l.categoria) + '</select></label>' +
      '<label>Valor (R$)<input id="lValor" inputmode="decimal" value="' + (l.valor ? valorTxt(l.valor) : "") + '" placeholder="0,00"></label></div>' +
      '<div class="g2"><label>Forma<select id="lForma">' + opcoes(FORMAS, l.forma) + '</select></label>' +
      (l.tipo === "entrada" ? '<label>Quem entregou (para recibo / dízimo)<select id="lMembro">' + opcoes(ativos.map(function (m) { return { v: m.id, t: m.nome }; }), l.membroId, "— anônimo / culto —") + "</select></label>" :
        '<label>Fornecedor / favorecido<input id="lPessoa" value="' + esc(l.pessoa || "") + '"></label>') + "</div>" +
      '<label>Descrição<input id="lDesc" value="' + esc(l.descricao || "") + '"></label>',
      (id ? [{ texto: "Excluir", classe: "perigo esquerda", valor: "excluir" }] : []).concat([{ texto: "Cancelar", valor: null }, { texto: "Salvar", classe: "primario",
        validar: function () { if (lerValor(val("lValor")) <= 0) { U.toast("Digite o valor."); return false; } return true; },
        valor: function () { return { data: val("lData"), cat: val("lCat"), valor: lerValor(val("lValor")), forma: val("lForma"), membro: $("lMembro") ? val("lMembro") : "", pessoa: $("lPessoa") ? val("lPessoa") : "", desc: val("lDesc") }; } }]));
    if (r === "excluir") {
      if (await U.confirmar("Excluir este lançamento de " + reais(l.valor) + "?", "Excluir")) { e.financeiro.lancamentos = lanc().filter(function (x) { return x.id !== id; }); D.registrarLgpd(e, "Lançamento excluído", l.categoria + " " + reais(l.valor)); U.mudou(); R.financeiro(); }
      return;
    }
    if (!r || typeof r !== "object") return;
    l.data = r.data || D.hojeISO(); l.categoria = r.cat; l.valor = r.valor; l.forma = r.forma; l.descricao = r.desc;
    if (l.tipo === "entrada") { l.membroId = r.membro; var m = D.membro(e, r.membro); l.pessoa = m ? m.nome : ""; } else l.pessoa = r.pessoa;
    l.por = e.usuario;
    if (!id) lanc().push(l);
    finMes = l.data.slice(0, 7); U.mudou(); R.financeiro();
  }

  var CEDULAS = [200, 100, 50, 20, 10, 5, 2, 1, 0.5, 0.25, 0.1, 0.05];
  async function fechamento() {
    var e = E(), hoje = new Date();
    var cultoHoje = e.cultos.filter(function (c) { return c.dia === hoje.getDay(); })[0];
    var corpo = '<div class="g3"><label>Data<input type="date" id="fcData" value="' + D.hojeISO() + '"></label><label>Culto<input id="fcCulto" value="' + esc(cultoHoje ? cultoHoje.nome : "Culto") + '"></label>' +
      '<label>Tesoureiro(a) 2 (confere)<input id="fcT2"></label></div>' +
      '<div class="colunas2"><div><h3>Dinheiro (quantidade de cada)</h3><div class="cedulas">' + CEDULAS.map(function (c) {
        return '<label class="ced">' + (c >= 2 ? "R$ " + c : (c === 1 ? "R$ 1" : (c * 100) + " ¢")) + '<input type="number" min="0" class="qCed" data-v="' + c + '" value=""></label>';
      }).join("") + '</div></div><div><h3>Outras formas</h3><label>Pix (R$)<input id="fcPix" inputmode="decimal"></label><label>Cartão (R$)<input id="fcCartao" inputmode="decimal"></label>' +
      '<h3>Separar por categoria</h3><label>Dízimos (R$)<input id="fcDiz" inputmode="decimal"></label><label>Oferta missionária (R$)<input id="fcMis" inputmode="decimal"></label>' +
      '<p class="sutil pequeno">O que sobrar entra como "Oferta".</p><div class="total-fech">Total: <b id="fcTotal">R$ 0,00</b></div></div></div>';
    var p = U.modal("Fechamento do culto", corpo, [{ texto: "Cancelar", valor: null }, { texto: "Registrar e imprimir termo", classe: "primario", valor: function () { return coletar(); } }], true);
    function coletar() {
      var din = 0, cont = {};
      document.querySelectorAll(".qCed").forEach(function (i) { var q = +i.value || 0; if (q) { cont[i.dataset.v] = q; din += q * +i.dataset.v; } });
      din = Math.round(din * 100) / 100;
      var pix = lerValor(val("fcPix")), cart = lerValor(val("fcCartao"));
      return { data: val("fcData") || D.hojeISO(), culto: val("fcCulto"), t2: val("fcT2"), cont: cont, din: din, pix: pix, cart: cart, diz: lerValor(val("fcDiz")), mis: lerValor(val("fcMis")),
        total: Math.round((din + pix + cart) * 100) / 100 };
    }
    function atualizar() { $("fcTotal").textContent = reais(coletar().total); }
    document.querySelectorAll("#modalCorpo input").forEach(function (i) { i.addEventListener("input", atualizar); });
    var r = await p;
    if (!r) return;
    if (r.total <= 0) return U.alerta("O total ficou zero. Nada foi registrado.");
    if (r.diz + r.mis > r.total + 0.001) return U.alerta("Dízimos + oferta missionária passam do total contado. Confira os valores.");
    var fid = D.novoId(), oferta = Math.round((r.total - r.diz - r.mis) * 100) / 100;
    [["Dízimo", r.diz], ["Oferta missionária", r.mis], ["Oferta", oferta]].forEach(function (p_) {
      if (p_[1] > 0) lanc().push({ id: D.novoId(), tipo: "entrada", data: r.data, categoria: p_[0], descricao: r.culto, valor: p_[1], forma: "Culto (dinheiro + pix + cartão)", fechamento: fid, por: e.usuario });
    });
    var f = { id: fid, data: r.data, culto: r.culto, tesoureiro1: e.usuario, tesoureiro2: r.t2, contagem: r.cont, dinheiro: r.din, pix: r.pix, cartao: r.cart, dizimos: r.diz, missoes: r.mis, oferta: oferta, total: r.total };
    e.financeiro.fechamentos.push(f);
    D.registrarLgpd(e, "Fechamento de caixa", r.culto + " " + reais(r.total)); U.mudou();
    finMes = r.data.slice(0, 7); R.financeiro(); imprimirFechamento(f);
  }
  function imprimirFechamento(f) {
    var e = E();
    var linhasCed = Object.keys(f.contagem || {}).sort(function (a, b) { return b - a; }).map(function (c) { return [(+c >= 1 ? "R$ " + c : (+c * 100) + " centavos"), f.contagem[c], reais(f.contagem[c] * +c)]; });
    var h = '<section class="pagina doc">' + Docs.cabecalho(e.igreja, true) + '<h1 class="doc-titulo">Termo de fechamento de caixa</h1>' +
      '<p class="doc-par"><b>Culto:</b> ' + esc(f.culto) + " &nbsp; <b>Data:</b> " + D.dataBR(f.data) + "</p>" +
      '<table class="tab"><thead><tr><th>Cédula / moeda</th><th>Quantidade</th><th>Valor</th></tr></thead><tbody>' + linhasCed.map(function (l) { return "<tr><td>" + l.join("</td><td>") + "</td></tr>"; }).join("") +
      "<tr><td colspan='2'><b>Total em dinheiro</b></td><td><b>" + reais(f.dinheiro) + "</b></td></tr></tbody></table><br>" +
      '<table class="tab"><tbody><tr><td>Dinheiro</td><td>' + reais(f.dinheiro) + "</td></tr><tr><td>Pix</td><td>" + reais(f.pix) + "</td></tr><tr><td>Cartão</td><td>" + reais(f.cartao) +
      "</td></tr><tr><td><b>Total do culto</b></td><td><b>" + reais(f.total) + "</b></td></tr><tr><td>&nbsp;&nbsp;Dízimos</td><td>" + reais(f.dizimos) + "</td></tr><tr><td>&nbsp;&nbsp;Oferta missionária</td><td>" + reais(f.missoes) +
      "</td></tr><tr><td>&nbsp;&nbsp;Ofertas</td><td>" + reais(f.oferta) + "</td></tr></tbody></table>" +
      '<p class="doc-par doc-direita" style="margin-top:10mm">' + Docs.localData(e.igreja) + "</p>" +
      '<div class="doc-ass-linha2">' + Docs.assinatura(f.tesoureiro1, "Tesoureiro(a) – contou") + Docs.assinatura(f.tesoureiro2, "Tesoureiro(a) – conferiu") + "</div></section>";
    Docs.imprimir(h);
  }
  function recibo(id) {
    var e = E(), l = lanc().find(function (x) { return x.id === id; });
    if (!l.recibo) {
      var ano = new Date().getFullYear(); e.financeiro.seq = e.financeiro.seq || {};
      e.financeiro.seq[ano] = (e.financeiro.seq[ano] || 0) + 1;
      l.recibo = String(e.financeiro.seq[ano]).padStart(3, "0") + "/" + ano; U.mudou();
    }
    D.registrarLgpd(e, "Recibo impresso", l.pessoa + " " + reais(l.valor)); U.mudou();
    var corpo = '<div class="recibo">' + Docs.cabecalho(e.igreja, true) + '<div class="rec-topo"><h1>RECIBO</h1><div class="rec-num">Nº ' + esc(l.recibo) + '</div><div class="rec-valor">' + reais(l.valor) + "</div></div>" +
      '<p class="doc-par">Recebemos de <b>' + esc(l.pessoa) + "</b> a quantia de <b>" + reais(l.valor) + " (" + extenso(l.valor) + ")</b>, referente a <b>" + esc(l.categoria.toLowerCase()) + "</b>" +
      (l.descricao ? " (" + esc(l.descricao) + ")" : "") + ", entregue em " + D.dataBR(l.data) + " via " + esc((l.forma || "").toLowerCase()) + ".</p>" +
      '<p class="doc-par doc-direita">' + Docs.localData(e.igreja) + '</p><div class="doc-ass-linha2">' + Docs.assinatura(l.por || e.usuario, "Tesouraria") + "</div></div>";
    Docs.imprimir('<section class="pagina doc recibos">' + corpo + '<div class="rec-corte">✂ - - - - - - - - - - - - 2ª via (fica com a igreja) - - - - - - - - - - - -</div>' + corpo + "</section>");
  }
  // valor por extenso (reais e centavos)
  function extenso(v) {
    var u = ["", "um", "dois", "três", "quatro", "cinco", "seis", "sete", "oito", "nove", "dez", "onze", "doze", "treze", "quatorze", "quinze", "dezesseis", "dezessete", "dezoito", "dezenove"];
    var d = ["", "", "vinte", "trinta", "quarenta", "cinquenta", "sessenta", "setenta", "oitenta", "noventa"];
    var c = ["", "cento", "duzentos", "trezentos", "quatrocentos", "quinhentos", "seiscentos", "setecentos", "oitocentos", "novecentos"];
    function ate999(n) {
      if (n === 0) return ""; if (n === 100) return "cem";
      var p = [], ce = Math.floor(n / 100), r = n % 100;
      if (ce) p.push(c[ce]);
      if (r) p.push(r < 20 ? u[r] : d[Math.floor(r / 10)] + (r % 10 ? " e " + u[r % 10] : ""));
      return p.join(" e ");
    }
    function inteiro(n) {
      if (n === 0) return "zero";
      var mi = Math.floor(n / 1e6), mil = Math.floor((n % 1e6) / 1000), r = n % 1000, p = [];
      if (mi) p.push(mi === 1 ? "um milhão" : ate999(mi) + " milhões");
      if (mil) p.push(mil === 1 ? "mil" : ate999(mil) + " mil");
      if (r) p.push(ate999(r));
      // "mil e cinquenta", "mil e duzentos", mas "mil duzentos e cinquenta"
      if (p.length > 1 && r && (r < 100 || r % 100 === 0)) return p.slice(0, -1).join(" ") + " e " + p[p.length - 1];
      return p.join(" ");
    }
    var reaisInt = Math.floor(v + 1e-9), cent = Math.round((v - reaisInt) * 100), s = [];
    if (reaisInt) s.push(inteiro(reaisInt) + (reaisInt === 1 ? " real" : (reaisInt % 1e6 === 0 ? " de reais" : " reais")));
    if (cent) s.push(inteiro(cent) + (cent === 1 ? " centavo" : " centavos"));
    return s.join(" e ") || "zero reais";
  }
  function relatorioMes(mes) {
    var e = E(), r = resumoMes(mes), m = +mes.slice(5) - 1, ano = mes.slice(0, 4);
    var anterior = saldoAte((function () { var d = new Date(+ano, m - 1, 1); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0"); })());
    function bloco(tipo, titulo) {
      var cats = Object.keys(r.porCat).filter(function (k) { return k.indexOf(tipo + "|") === 0; }).sort();
      return "<h3>" + titulo + '</h3><table class="tab"><tbody>' + (cats.length ? cats.map(function (k) { return "<tr><td>" + esc(k.split("|")[1]) + '</td><td class="num">' + reais(r.porCat[k]) + "</td></tr>"; }).join("") : "<tr><td colspan='2'>—</td></tr>") +
        "<tr><td><b>Total</b></td><td class='num'><b>" + reais(tipo === "entrada" ? r.ent : r.sai) + "</b></td></tr></tbody></table>";
    }
    var h = '<section class="pagina doc">' + Docs.cabecalho(e.igreja, true) + '<h1 class="doc-titulo">Relatório financeiro – ' + D.MESES[m] + " de " + ano + "</h1>" +
      '<table class="tab"><tbody><tr><td>Saldo anterior</td><td class="num">' + reais(anterior) + "</td></tr><tr><td>(+) Entradas</td><td class='num'>" + reais(r.ent) +
      "</td></tr><tr><td>(−) Saídas</td><td class='num'>" + reais(r.sai) + "</td></tr><tr><td><b>Saldo final</b></td><td class='num'><b>" + reais(anterior + r.ent - r.sai) + "</b></td></tr></tbody></table>" +
      bloco("entrada", "Entradas por categoria") + bloco("saida", "Saídas por categoria") +
      '<p class="doc-par doc-direita" style="margin-top:8mm">' + Docs.localData(e.igreja) + '</p><div class="doc-ass-linha2">' +
      Docs.assinatura("", "Tesoureiro(a)") + Docs.assinatura("", "Conselho fiscal") + Docs.assinatura(e.igreja.pastor, e.igreja.cargoPastor) + "</div></section>";
    D.registrarLgpd(e, "Relatório financeiro impresso", mes); U.mudou();
    Docs.imprimir(h);
  }

  // ============================================================ PATRIMÔNIO
  var patBusca = "";
  R.patrimonio = function () {
    var e = E(), itens = e.patrimonio;
    var total = itens.reduce(function (s, i) { return s + (+i.valor || 0); }, 0);
    var h = U.cab("Patrimônio", itens.length + " itens · " + reais(total), '<button class="secundario" id="ptEtq">🏷️ Etiquetas com QR</button><button class="secundario" id="ptRel">🖨️ Inventário</button><button class="primario" id="ptNovo">＋ Item</button>');
    h += '<div class="filtros"><input id="ptBusca" type="search" placeholder="Buscar por código, nome ou local" value="' + esc(patBusca) + '"></div><div id="ptLista"></div>';
    $("conteudo").innerHTML = h;
    function lista() {
      var b = D.semAcento(patBusca);
      var l = itens.filter(function (i) { return !b || D.semAcento(i.codigo + " " + i.nome + " " + i.local + " " + i.categoria).indexOf(b) >= 0; }).sort(function (a, c) { return a.codigo.localeCompare(c.codigo); });
      $("ptLista").innerHTML = l.length ? '<table class="tab tab-clique"><thead><tr><th></th><th>Código</th><th>Item</th><th>Categoria</th><th>Local</th><th>Estado</th><th class="num">Valor</th></tr></thead><tbody>' +
        l.map(function (i) {
          return '<tr data-p="' + i.id + '"><td>' + (i.foto ? '<img class="mini-foto" src="' + i.foto + '">' : "") + "</td><td><b>" + esc(i.codigo) + "</b></td><td>" + esc(i.nome) + "</td><td>" + esc(i.categoria) + "</td><td>" + esc(i.local) +
            '</td><td><span class="selo est-' + D.semAcento(i.estado).replace(/\s/g, "") + '">' + esc(i.estado) + '</span></td><td class="num">' + (i.valor ? reais(i.valor) : "") + "</td></tr>";
        }).join("") + "</tbody></table>" : '<div class="vazio-3d"><img src="img/mod-patrimonio.png" alt=""><p>Cadastre os bens da igreja (instrumentos, som, cadeiras, móveis) e imprima etiquetas com QR code.</p></div>';
      Array.prototype.forEach.call($("ptLista").querySelectorAll("tr[data-p]"), function (tr) { tr.onclick = function () { editarItem(tr.dataset.p); }; });
    }
    $("ptBusca").oninput = function () { patBusca = this.value; lista(); };
    $("ptNovo").onclick = function () { editarItem(null); };
    $("ptRel").onclick = function () {
      Docs.imprimir(Docs.tabelaSimples(e, "Inventário de patrimônio", ["Código", "Item", "Categoria", "Local", "Estado", "Aquisição", "Valor"],
        itens.slice().sort(function (a, b) { return a.codigo.localeCompare(b.codigo); }).map(function (i) { return [i.codigo, i.nome, i.categoria, i.local, i.estado, D.dataBR(i.aquisicao), i.valor ? reais(i.valor) : ""]; }),
        itens.length + " itens · valor total " + reais(total) + " · " + D.dataBR(D.hojeISO())));
    };
    $("ptEtq").onclick = function () {
      if (!itens.length) return U.toast("Cadastre algum item primeiro.");
      var h2 = "";
      itens.slice().sort(function (a, b) { return a.codigo.localeCompare(b.codigo); }).forEach(function (i, k) {
        if (k % 30 === 0) { if (k) h2 += "</section>"; h2 += '<section class="pagina etiquetas">'; }
        h2 += '<div class="etiqueta etq-pat"><img src="' + Docs.qr("EXIBRA-PAT|" + (e.igreja.sigla || e.igreja.nome) + "|" + i.codigo + "|" + i.nome, 90) + '"><div><b>' + esc(i.codigo) + "</b><br>" + esc(i.nome) + '<br><small>' + esc(e.igreja.sigla || e.igreja.nome) + "</small></div></div>";
      });
      Docs.imprimir(h2 + "</section>");
    };
    lista();
  };
  var CAT_PAT = ["Instrumento musical", "Som e áudio", "Projeção e vídeo", "Iluminação", "Móveis", "Cadeiras e bancos", "Eletrodomésticos", "Informática", "Cozinha", "Veículo", "Outros"];
  var ESTADOS = ["Novo", "Bom", "Regular", "Precisa de conserto", "Fora de uso"];
  async function editarItem(id) {
    var e = E(), proximo = "PAT-" + String(e.patrimonio.reduce(function (mx, i) { var n = +String(i.codigo).replace(/\D/g, ""); return Math.max(mx, n || 0); }, 0) + 1).padStart(4, "0");
    var i = id ? e.patrimonio.find(function (x) { return x.id === id; }) : { id: D.novoId(), codigo: proximo, nome: "", categoria: "Outros", local: "Templo", aquisicao: "", valor: 0, estado: "Bom", foto: "", obs: "", nota: "" };
    var foto = i.foto;
    var p = U.modal(id ? "Item do patrimônio" : "Novo item", '<div class="ficha"><div class="ficha-foto"><div id="ptFoto">' + (foto ? '<img class="logo-prev" src="' + foto + '">' : '<div class="logo-prev vazio">Foto</div>') +
      '</div><button class="secundario pequeno" id="ptBtnFoto">Foto</button><img class="qr-prev" src="' + Docs.qr("EXIBRA-PAT|" + (e.igreja.sigla || e.igreja.nome) + "|" + i.codigo + "|" + i.nome, 110) + '"></div><div class="ficha-campos">' +
      '<div class="g3"><label>Código<input id="ptCod" value="' + esc(i.codigo) + '"></label><label class="s2">Item<input id="ptNome" value="' + esc(i.nome) + '" placeholder="Ex.: Teclado Yamaha PSR"></label></div>' +
      '<div class="g3"><label>Categoria<select id="ptCat">' + opcoes(CAT_PAT, i.categoria) + '</select></label><label>Local<select id="ptLocal">' + opcoes(e.espacos.indexOf(i.local) >= 0 ? e.espacos : e.espacos.concat([i.local]), i.local) + '</select></label>' +
      '<label>Estado<select id="ptEst">' + opcoes(ESTADOS, i.estado) + "</select></label></div>" +
      '<div class="g3"><label>Data de aquisição<input type="date" id="ptAq" value="' + esc(i.aquisicao) + '"></label><label>Valor (R$)<input id="ptVal" value="' + (i.valor ? valorTxt(i.valor) : "") + '"></label><label>Nota fiscal / doador<input id="ptNota" value="' + esc(i.nota || "") + '"></label></div>' +
      '<label>Observações (nº de série, garantia...)<textarea id="ptObs" rows="2">' + esc(i.obs) + "</textarea></label></div></div>",
      (id ? [{ texto: "Excluir", classe: "perigo esquerda", valor: "excluir" }] : []).concat([{ texto: "Cancelar", valor: null }, { texto: "Salvar", classe: "primario",
        validar: function () { return !!val("ptNome") || (U.toast("Digite o nome do item."), false); },
        valor: function () { return { cod: val("ptCod"), nome: val("ptNome"), cat: val("ptCat"), local: val("ptLocal"), est: val("ptEst"), aq: val("ptAq"), valor: lerValor(val("ptVal")), nota: val("ptNota"), obs: val("ptObs") }; } }]), true);
    $("ptBtnFoto").onclick = async function () { var a = await U.escolherArquivo("image/*"); if (!a) return; foto = await U.lerImagem(a, 480, 0.82); $("ptFoto").innerHTML = '<img class="logo-prev" src="' + foto + '">'; };
    var r = await p;
    if (r === "excluir") { if (await U.confirmar("Excluir " + i.nome + " do patrimônio?", "Excluir")) { e.patrimonio = e.patrimonio.filter(function (x) { return x.id !== id; }); U.mudou(); R.patrimonio(); } return; }
    if (!r || typeof r !== "object") return;
    i.codigo = r.cod || proximo; i.nome = r.nome; i.categoria = r.cat; i.local = r.local; i.estado = r.est; i.aquisicao = r.aq; i.valor = r.valor; i.nota = r.nota; i.obs = r.obs; i.foto = foto;
    if (!id) e.patrimonio.push(i);
    U.mudou(); R.patrimonio();
  }

  // ============================================================ AGENDA, RESERVAS E EVENTOS
  var agRef = (function () { var d = new Date(); return { ano: d.getFullYear(), mes: d.getMonth() }; })();
  var TIPOS_EV = ["Culto especial", "Evento", "Reunião", "Ensaio", "Casamento", "Aniversário / festa", "Curso", "Aluguel / cessão", "Outro"];
  function conflitos(ev) {
    return E().eventos.filter(function (o) {
      return o.id !== ev.id && o.espaco && o.espaco === ev.espaco && o.data === ev.data && (ev.horaIni || "00:00") < (o.horaFim || "23:59") && (o.horaIni || "00:00") < (ev.horaFim || "23:59");
    });
  }
  function eventosDoMes(ano, mes, comCultos) {
    var e = E(), pref = ano + "-" + String(mes + 1).padStart(2, "0"), l = e.eventos.filter(function (ev) { return ev.data.slice(0, 7) === pref; }).map(function (ev) { return Object.assign({ fixo: false }, ev); });
    if (comCultos) D.datasDoMes(e, ano, mes).forEach(function (dc) { l.push({ id: "", fixo: true, data: dc.data, horaIni: dc.culto.hora, titulo: dc.culto.nome, tipo: "Culto", espaco: "Templo" }); });
    return l.sort(function (a, b) { return (a.data + (a.horaIni || "")).localeCompare(b.data + (b.horaIni || "")); });
  }
  R.agenda = function () {
    var e = E(), ano = agRef.ano, mes = agRef.mes;
    var acoes = '<button class="icone" id="agAnt" title="Mês anterior">◀</button><b class="ag-mes">' + D.MESES[mes] + " " + ano + '</b><button class="icone" id="agProx" title="Próximo mês">▶</button>';
    var h = U.cab("Agenda e eventos", "Eventos, ensaios e reservas de espaço. Os cultos da semana aparecem em cinza.", acoes);
    h += '<div class="barra-acoes"><button class="primario" id="agNovo">＋ Evento / reserva</button><button class="secundario" id="agImpr">🖨️ Calendário do mês</button><button class="secundario" id="agImg">🖼️ Imagem para WhatsApp</button>' +
      '<button class="secundario" id="agIcs">📧 Levar para o Exibra Mail (.ics)</button><span class="espaco"></span><button class="secundario" id="agEsp">⚙️ Espaços</button></div>';
    var l = eventosDoMes(ano, mes, true), porDia = {};
    l.forEach(function (ev) { (porDia[ev.data] = porDia[ev.data] || []).push(ev); });
    var d1 = new Date(ano, mes, 1), ini = d1.getDay(), dias = new Date(ano, mes + 1, 0).getDate(), hoje = D.hojeISO();
    h += '<div class="calendario">' + D.DIAS_CURTO.map(function (d) { return '<div class="cal-cab">' + d + "</div>"; }).join("");
    for (var i = 0; i < ini; i++) h += '<div class="cal-dia vazio"></div>';
    for (var dia = 1; dia <= dias; dia++) {
      var iso = D.iso(new Date(ano, mes, dia));
      h += '<div class="cal-dia' + (iso === hoje ? " hoje" : "") + '" data-dia="' + iso + '"><span class="cal-n">' + dia + "</span>" + (porDia[iso] || []).map(function (ev) {
        var conf = !ev.fixo && conflitos(ev).length;
        return '<button class="cal-ev' + (ev.fixo ? " fixo" : "") + (conf ? " conflito" : "") + '"' + (ev.id ? ' data-ev="' + ev.id + '"' : "") + ' title="' + esc((ev.horaIni || "") + " " + ev.titulo + (ev.espaco ? " · " + ev.espaco : "")) + '">' +
          esc((ev.horaIni ? ev.horaIni + " " : "") + ev.titulo) + "</button>";
      }).join("") + "</div>";
    }
    h += "</div>";
    var comInsc = e.eventos.filter(function (ev) { return ev.inscricoes && ev.inscricoes.ativa && ev.data >= hoje; });
    if (comInsc.length) h += '<h2 class="sub-tit">Inscrições abertas</h2><div class="grade-aniv">' + comInsc.map(function (ev) {
      var ins = ev.inscricoes.inscritos || [], pagos = ins.filter(function (x) { return x.pago; });
      return '<button class="cartao-aniv" data-ev="' + ev.id + '"><div><b>' + esc(ev.titulo) + '</b><div class="sutil">' + D.dataBR(ev.data) + " · " + ins.length + (ev.inscricoes.vagas ? "/" + ev.inscricoes.vagas : "") + " inscritos · " + pagos.length + " pagos</div>" +
        (ev.inscricoes.valor ? '<div class="sutil">Arrecadado: ' + reais(pagos.reduce(function (s, x) { return s + (+x.valor || +ev.inscricoes.valor); }, 0)) + "</div>" : "") + "</div></button>";
    }).join("") + "</div>";
    $("conteudo").innerHTML = h;
    $("agAnt").onclick = function () { agRef.mes--; if (agRef.mes < 0) { agRef.mes = 11; agRef.ano--; } R.agenda(); };
    $("agProx").onclick = function () { agRef.mes++; if (agRef.mes > 11) { agRef.mes = 0; agRef.ano++; } R.agenda(); };
    $("agNovo").onclick = function () { editarEvento(null, hoje.slice(0, 7) === D.iso(d1).slice(0, 7) ? hoje : D.iso(d1)); };
    U.liga(".cal-dia[data-dia]", "dblclick", function (el) { editarEvento(null, el.dataset.dia); });
    U.liga("[data-ev]", "click", function (el, ev) { ev.stopPropagation(); editarEvento(el.dataset.ev); });
    $("agEsp").onclick = async function () {
      var r = await U.modal("Espaços da igreja", "<p>Um por linha. São usados nas reservas (avisa quando dois eventos usam o mesmo espaço no mesmo horário) e no patrimônio.</p><textarea id='espTxt' rows='8'>" + esc(e.espacos.join("\n")) + "</textarea>",
        [{ texto: "Cancelar", valor: null }, { texto: "Salvar", classe: "primario", valor: function () { return $("espTxt").value; } }]);
      if (r == null) return; e.espacos = r.split("\n").map(function (s) { return s.trim(); }).filter(Boolean); U.mudou();
    };
    $("agImpr").onclick = function () { Docs.imprimir(calendarioHtml(ano, mes), { tamanho: "A4 landscape" }); };
    $("agImg").onclick = function () { U.salvarArquivo("agenda-" + D.MESES[mes] + "-" + ano + ".png", agendaImagem(ano, mes).split(",")[1], true); };
    $("agIcs").onclick = function () {
      var lst = eventosDoMes(ano, mes, false); if (!lst.length) return U.toast("Nenhum evento neste mês.");
      U.salvarArquivo("agenda-" + D.MESES[mes] + "-" + ano + ".ics", U.textoB64(ics(lst)), true);
    };
  };
  function ics(lst) {
    function dt(d, h) { return d.replace(/-/g, "") + "T" + (h || "00:00").replace(":", "") + "00"; }
    function txt(s) { return String(s || "").replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n"); }
    var agora = new Date().toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
    return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Exibra//Central//PT-BR", "CALSCALE:GREGORIAN"].concat(lst.map(function (ev) {
      return ["BEGIN:VEVENT", "UID:" + ev.id + "@exibra-central", "DTSTAMP:" + agora, "DTSTART:" + dt(ev.data, ev.horaIni), "DTEND:" + dt(ev.data, ev.horaFim || ev.horaIni),
        "SUMMARY:" + txt(ev.titulo), ev.espaco ? "LOCATION:" + txt(ev.espaco) : "", ev.obs ? "DESCRIPTION:" + txt(ev.obs) : "", "END:VEVENT"].filter(Boolean).join("\r\n");
    })).concat(["END:VCALENDAR"]).join("\r\n");
  }
  function calendarioHtml(ano, mes) {
    var e = E(), l = eventosDoMes(ano, mes, true), porDia = {};
    l.forEach(function (ev) { (porDia[ev.data] = porDia[ev.data] || []).push(ev); });
    var ini = new Date(ano, mes, 1).getDay(), dias = new Date(ano, mes + 1, 0).getDate();
    var h = '<section class="pagina doc paisagem">' + Docs.cabecalho(e.igreja, true) + '<h1 class="doc-titulo">Agenda de ' + D.MESES[mes] + " de " + ano + '</h1><div class="cal-impr">' +
      D.DIAS_CURTO.map(function (d) { return '<div class="cal-cab">' + d + "</div>"; }).join("");
    for (var i = 0; i < ini; i++) h += '<div class="cal-dia vazio"></div>';
    for (var dia = 1; dia <= dias; dia++) {
      var iso = D.iso(new Date(ano, mes, dia));
      h += '<div class="cal-dia"><span class="cal-n">' + dia + "</span>" + (porDia[iso] || []).map(function (ev) { return '<div class="cal-ev' + (ev.fixo ? " fixo" : "") + '">' + esc((ev.horaIni ? ev.horaIni + " " : "") + ev.titulo) + "</div>"; }).join("") + "</div>";
    }
    return h + "</div></section>";
  }
  function agendaImagem(ano, mes) {
    var e = E(), l = eventosDoMes(ano, mes, false), W = 1080, H = Math.max(1350, 300 + l.length * 92 + 100);
    var c = document.createElement("canvas"); c.width = W; c.height = H; var g = c.getContext("2d");
    var gr = g.createLinearGradient(0, 0, W, H); gr.addColorStop(0, "#050d25"); gr.addColorStop(1, "#1c336b"); g.fillStyle = gr; g.fillRect(0, 0, W, H);
    g.fillStyle = "rgba(9,235,253,.18)"; g.beginPath(); g.arc(W - 60, 80, 240, 0, Math.PI * 2); g.fill();
    g.fillStyle = "#fff"; g.font = "800 70px Segoe UI, Arial"; g.fillText("Agenda", 70, 150);
    g.fillStyle = "#09ebfd"; g.font = "400 48px Segoe UI, Arial"; g.fillText(D.MESES[mes] + " de " + ano, 70, 215);
    l.forEach(function (ev, i) {
      var y = 290 + i * 92, d = D.deISO(ev.data);
      g.fillStyle = "rgba(255,255,255,.08)"; g.fillRect(60, y, W - 120, 78);
      g.fillStyle = "#09ebfd"; g.font = "800 40px Segoe UI, Arial"; g.fillText(String(d.getDate()).padStart(2, "0"), 84, y + 52);
      g.fillStyle = "#a8b6d8"; g.font = "400 20px Segoe UI, Arial"; g.fillText(D.DIAS_CURTO[d.getDay()].toUpperCase(), 150, y + 32);
      g.fillText(ev.horaIni || "", 150, y + 60);
      g.fillStyle = "#fff"; g.font = "600 32px Segoe UI, Arial"; var t = ev.titulo; while (g.measureText(t).width > 720 && t.length > 4) t = t.slice(0, -2) + "…"; g.fillText(t, 240, y + 50);
    });
    if (!l.length) { g.fillStyle = "#a8b6d8"; g.font = "400 32px Segoe UI"; g.fillText("Nenhum evento especial neste mês.", 70, 320); }
    g.fillStyle = "#a8b6d8"; g.font = "400 26px Segoe UI, Arial"; g.fillText(e.igreja.nome || "", 70, H - 50);
    return c.toDataURL("image/png");
  }
  async function editarEvento(id, dataPadrao) {
    var e = E(), ev = id ? e.eventos.find(function (x) { return x.id === id; }) : { id: D.novoId(), titulo: "", tipo: "Evento", data: dataPadrao || D.hojeISO(), horaIni: "19:00", horaFim: "21:00", espaco: "Templo", responsavel: "", obs: "", inscricoes: { ativa: false, valor: 0, vagas: 0, inscritos: [] } };
    ev.inscricoes = ev.inscricoes || { ativa: false, valor: 0, vagas: 0, inscritos: [] };
    var ins = JSON.parse(JSON.stringify(ev.inscricoes.inscritos || []));
    var corpo = '<div class="g3"><label class="s2">Título<input id="evTit" value="' + esc(ev.titulo) + '"></label><label>Tipo<select id="evTipo">' + opcoes(TIPOS_EV, ev.tipo) + "</select></label></div>" +
      '<div class="g4"><label>Data<input type="date" id="evData" value="' + ev.data + '"></label><label>Início<input type="time" id="evIni" value="' + esc(ev.horaIni) + '"></label><label>Fim<input type="time" id="evFim" value="' + esc(ev.horaFim) + '"></label>' +
      '<label>Espaço<select id="evEsp">' + opcoes(e.espacos, ev.espaco, "— nenhum —") + "</select></label></div>" +
      '<div id="evConf" class="alerta" hidden></div>' +
      '<div class="g2"><label>Responsável<input id="evResp" value="' + esc(ev.responsavel) + '"></label><label>Observações<input id="evObs" value="' + esc(ev.obs) + '"></label></div>' +
      '<h3><label class="marcar"><input type="checkbox" id="evInsc"' + (ev.inscricoes.ativa ? " checked" : "") + '> Este evento tem inscrições</label></h3><div id="evInscArea">' +
      '<div class="g3"><label>Valor da inscrição (R$)<input id="evValor" value="' + (ev.inscricoes.valor ? valorTxt(ev.inscricoes.valor) : "") + '" placeholder="0 = gratuito"></label><label>Vagas<input type="number" id="evVagas" value="' + (ev.inscricoes.vagas || "") + '" placeholder="sem limite"></label>' +
      '<label>Adicionar inscrito<div class="linha"><input id="evNovoNome" placeholder="Nome"><input id="evNovoTel" placeholder="Telefone" class="curto" style="width:150px!important"><button class="secundario" id="evAdd" type="button">＋</button></div></label></div>' +
      '<div id="evInscritos"></div><div class="linha"><button class="secundario" id="evCrachas" type="button">🪪 Imprimir crachás</button><button class="secundario" id="evListaImpr" type="button">🖨️ Lista de presença</button></div></div>';
    var p = U.modal(id ? "Evento" : "Novo evento / reserva", corpo,
      (id ? [{ texto: "Excluir", classe: "perigo esquerda", valor: "excluir" }] : []).concat([{ texto: "Cancelar", valor: null }, { texto: "Salvar", classe: "primario",
        validar: function () { return !!val("evTit") || (U.toast("Digite o título."), false); }, valor: coletar }]), true);
    function coletar() { return { titulo: val("evTit"), tipo: val("evTipo"), data: val("evData"), horaIni: val("evIni"), horaFim: val("evFim"), espaco: val("evEsp"), responsavel: val("evResp"), obs: val("evObs"), ativa: val("evInsc"), valor: lerValor(val("evValor")), vagas: +val("evVagas") || 0 }; }
    function verConf() {
      var c = coletar(), cf = conflitos(Object.assign({ id: ev.id }, c));
      $("evConf").hidden = !cf.length;
      $("evConf").innerHTML = cf.length ? "⚠️ O espaço <b>" + esc(c.espaco) + "</b> já está reservado neste horário: " + cf.map(function (o) { return esc(o.titulo) + " (" + esc(o.horaIni) + "–" + esc(o.horaFim) + ")"; }).join(", ") : "";
    }
    function desenharIns() {
      $("evInscArea").hidden = !val("evInsc");
      var valor = lerValor(val("evValor"));
      $("evInscritos").innerHTML = ins.length ? '<table class="tab"><thead><tr><th>#</th><th>Nome</th><th>Telefone</th>' + (valor ? "<th>Pago</th>" : "") + "<th></th></tr></thead><tbody>" + ins.map(function (x, k) {
        return "<tr><td>" + (k + 1) + "</td><td>" + esc(x.nome) + "</td><td>" + esc(x.telefone || "") + "</td>" + (valor ? '<td><input type="checkbox" class="insPago" data-k="' + k + '"' + (x.pago ? " checked" : "") + "></td>" : "") +
          '<td><button class="icone insDel" data-k="' + k + '" type="button">✕</button></td></tr>';
      }).join("") + "</tbody></table>" + (valor ? '<p class="sutil">' + ins.filter(function (x) { return x.pago; }).length + " pagos · " + reais(ins.filter(function (x) { return x.pago; }).length * valor) + "</p>" : "") : '<p class="sutil">Ninguém inscrito ainda.</p>';
      document.querySelectorAll(".insPago").forEach(function (c) { c.onchange = function () { ins[+c.dataset.k].pago = c.checked; desenharIns(); }; });
      document.querySelectorAll(".insDel").forEach(function (b) { b.onclick = function () { ins.splice(+b.dataset.k, 1); desenharIns(); }; });
    }
    ["evData", "evIni", "evFim", "evEsp"].forEach(function (k) { $(k).addEventListener("change", verConf); });
    $("evInsc").onchange = desenharIns; $("evValor").oninput = desenharIns;
    $("evAdd").onclick = function () {
      var n = val("evNovoNome"); if (!n) return;
      var vagas = +val("evVagas") || 0; if (vagas && ins.length >= vagas) return U.toast("As vagas acabaram.");
      ins.push({ nome: n, telefone: val("evNovoTel"), pago: false }); $("evNovoNome").value = ""; $("evNovoTel").value = ""; $("evNovoNome").focus(); desenharIns();
    };
    $("evNovoNome").addEventListener("keydown", function (k) { if (k.key === "Enter") { k.preventDefault(); $("evAdd").click(); } });
    $("evCrachas").onclick = function () { if (!ins.length) return U.toast("Ninguém inscrito."); Docs.imprimir(crachas(val("evTit") || ev.titulo, ins)); };
    $("evListaImpr").onclick = function () { Docs.imprimir(Docs.tabelaSimples(E(), "Lista de presença – " + (val("evTit") || ev.titulo), ["#", "Nome", "Telefone", "Assinatura"], ins.map(function (x, k) { return [k + 1, x.nome, x.telefone || "", ""]; }), D.dataBR(val("evData")))); };
    verConf(); desenharIns();
    var r = await p;
    if (r === "excluir") { if (await U.confirmar("Excluir " + ev.titulo + "?", "Excluir")) { e.eventos = e.eventos.filter(function (x) { return x.id !== id; }); U.mudou(); R.agenda(); } return; }
    if (!r || typeof r !== "object") return;
    Object.assign(ev, { titulo: r.titulo, tipo: r.tipo, data: r.data, horaIni: r.horaIni, horaFim: r.horaFim, espaco: r.espaco, responsavel: r.responsavel, obs: r.obs });
    ev.inscricoes = { ativa: r.ativa, valor: r.valor, vagas: r.vagas, inscritos: ins };
    if (!id) e.eventos.push(ev);
    var cf = conflitos(ev);
    U.mudou(); R.agenda();
    if (cf.length) U.toast("Atenção: o espaço " + ev.espaco + " já tinha reserva neste horário.");
  }
  function crachas(titulo, ins) {
    var e = E(), h = "";
    ins.forEach(function (x, k) {
      if (k % 8 === 0) { if (k) h += "</section>"; h += '<section class="pagina cartoes crachas">'; }
      h += '<div class="cracha"><div class="cr-topo">' + esc(titulo) + '</div><div class="cr-nome">' + esc(D.primeiroNome(x.nome)) + '</div><div class="cr-comp">' + esc(x.nome) + '</div><div class="cr-rodape">' + esc(e.igreja.sigla || e.igreja.nome) + "</div></div>";
    });
    return h + "</section>";
  }

  // ============================================================ PROGRAMAÇÃO DO CULTO, BOLETIM E AVISOS
  var progSel = "";
  R.culto = function () {
    var e = E(), l = e.programacoes.slice().sort(function (a, b) { return b.data.localeCompare(a.data); });
    if (!progSel && l.length) progSel = l[0].id;
    var h = U.cab("Programação do culto", "Ordem do culto, boletim, slides de avisos e roteiro do dirigente — tudo a partir de um só lugar.", '<button class="primario" id="pgNovo">＋ Nova programação</button>');
    if (!l.length) { h += '<div class="vazio-3d"><img src="img/mod-culto.png" alt=""><p>Crie a programação do próximo culto.</p></div>'; $("conteudo").innerHTML = h; $("pgNovo").onclick = novaProg; return; }
    var p = l.find(function (x) { return x.id === progSel; }) || l[0];
    h += '<div class="docs-layout"><div class="docs-esq"><label>Programação<select id="pgSel">' + opcoes(l.map(function (x) { return { v: x.id, t: D.dataBR(x.data) + " · " + x.titulo }; }), p.id) + "</select></label>" +
      '<div class="g2"><label>Data<input type="date" data-pg="data" value="' + p.data + '"></label><label>Horário<input type="time" data-pg="hora" value="' + esc(p.hora) + '"></label></div>' +
      '<label>Título<input data-pg="titulo" value="' + esc(p.titulo) + '"></label>' +
      '<div class="g2"><label>Dirigente<input data-pg="dirigente" value="' + esc(p.dirigente) + '"></label><label>Pregador(a)<input data-pg="pregador" value="' + esc(p.pregador) + '"></label></div>' +
      '<div class="g2"><label>Tema<input data-pg="tema" value="' + esc(p.tema) + '"></label><label>Texto bíblico<input data-pg="texto" value="' + esc(p.texto) + '" placeholder="Ex.: João 3:16"></label></div>' +
      '<label>Ordem do culto (uma linha por item: horário – item – responsável)<textarea data-pg="ordem" rows="8">' + esc(p.ordem) + "</textarea></label>" +
      '<label>Louvores (um por linha)<textarea data-pg="louvores" rows="4">' + esc(p.louvores) + "</textarea></label>" +
      '<label>Avisos (um por linha; vira um slide cada)<textarea data-pg="avisos" rows="5">' + esc(p.avisos) + "</textarea></label>" +
      '<label class="marcar"><input type="checkbox" data-pg="incluirAniv"' + (p.incluirAniv ? " checked" : "") + "> Incluir aniversariantes da semana</label>" +
      '<div class="linha" style="margin-top:12px"><button class="primario" id="pgBol">📰 Boletim</button><button class="secundario" id="pgSlides">🎞️ Slides de avisos</button><button class="secundario" id="pgRot">📋 Roteiro do dirigente</button><button class="secundario" id="pgWsp" title="Manda a ordem do culto, os louvores e os avisos para o Worship Studio Pro">📤 Worship Studio</button></div>' +
      '<div class="linha"><button class="link" id="pgDup">duplicar para o próximo culto</button><span class="espaco"></span><button class="link" id="pgDel">excluir</button></div>' +
      '</div><div class="docs-dir"><div class="sutil">Prévia do boletim</div><div id="pgPrevia" class="previa previa-retrato"></div></div></div>';
    $("conteudo").innerHTML = h;
    function previa() { $("pgPrevia").innerHTML = boletimHtml(p); }
    $("pgSel").onchange = function () { progSel = this.value; R.culto(); };
    U.liga("[data-pg]", "input", function (el) { p[el.dataset.pg] = el.type === "checkbox" ? el.checked : el.value; U.mudou(); previa(); });
    U.liga("[data-pg]", "change", function (el) { p[el.dataset.pg] = el.type === "checkbox" ? el.checked : el.value; U.mudou(); previa(); });
    $("pgNovo").onclick = novaProg;
    $("pgBol").onclick = function () { Docs.imprimir(boletimHtml(p)); };
    $("pgRot").onclick = function () { Docs.imprimir(roteiroHtml(p)); };
    $("pgSlides").onclick = async function () {
      var b64 = await slidesAvisos(p); U.salvarArquivo("avisos-" + p.data + ".pptx", b64, true);
    };
    $("pgWsp").onclick = async function (ev) {
      if (ev.shiftKey) return configurarWsp();
      var pac = pacoteCulto(p);
      U.toast("Enviando ao Worship Studio Pro…");
      try { await ExibraWSP.enviar(pac); U.toast("✓ Enviado: " + pac.partes.length + " itens para o Worship Studio Pro."); }
      catch (e) {
        var r = await U.modal("Worship Studio Pro", "<p>" + esc(ExibraWSP.mensagemErro(e)) + "</p>", [{ texto: "Mudar porta…", valor: "porta" }, { texto: "OK", classe: "primario", valor: true }]);
        if (r === "porta") configurarWsp();
      }
    };
    $("pgDup").onclick = function () {
      var d = D.deISO(p.data); d.setDate(d.getDate() + 7);
      var n = Object.assign({}, p, { id: D.novoId(), data: D.iso(d), avisos: p.avisos }); e.programacoes.push(n); progSel = n.id; U.mudou(); R.culto();
    };
    $("pgDel").onclick = async function () { if (await U.confirmar("Excluir esta programação?", "Excluir")) { e.programacoes = e.programacoes.filter(function (x) { return x.id !== p.id; }); progSel = ""; U.mudou(); R.culto(); } };
    previa();
  };
  // pacote para o Worship Studio Pro (formato em PONTE-WORSHIP-STUDIO.md)
  function pacoteCulto(p) {
    var partes = [];
    linhasOrdem(p).forEach(function (l) {
      var hora = /^\d{1,2}[:h]\d{2}$/.test(l[0].trim()) ? l[0].trim().replace("h", ":") : "";
      var resto = hora ? l.slice(1) : l;
      partes.push({ tipo: "item", hora: hora, texto: (resto[0] || "").trim(), responsavel: (resto[1] || "").trim() });
    });
    String(p.louvores || "").split("\n").map(function (x) { return x.trim(); }).filter(Boolean).forEach(function (x) { partes.push({ tipo: "musica", texto: x }); });
    if (p.texto) partes.push({ tipo: "leitura", texto: p.texto, referencia: p.texto });
    String(p.avisos || "").split("\n").map(function (x) { return x.trim(); }).filter(Boolean).forEach(function (x) { partes.push({ tipo: "aviso", texto: x }); });
    if (p.incluirAniv) { var an = anivSemana(p); if (an.length) partes.push({ tipo: "aviso", titulo: "Aniversariantes da semana", texto: an.map(function (a) { return a.m.nome + " (" + a.d.toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit" }) + ")"; }).join("\n") }); }
    return { origem: "Exibra Central", tipo: "culto", titulo: p.titulo, data: p.data, hora: p.hora, dirigente: p.dirigente, pregador: p.pregador, tema: p.tema, igreja: E().igreja.nome, partes: partes };
  }
  async function configurarWsp() {
    var v = await U.modal("Ponte com o Worship Studio Pro", '<p class="sutil">O Worship Studio Pro precisa estar aberto neste computador, com a ponte ligada.</p><label>Porta<input id="wspPorta" value="' + ExibraWSP.porta() + '"></label><p id="wspRes" class="sutil"></p>',
      [{ texto: "Testar", valor: function () { try { ExibraWSP.definirPorta(U.val("wspPorta")); } catch (e) { } return "testar"; } }, { texto: "Cancelar", valor: null }, { texto: "Salvar", classe: "primario", valor: function () { return U.val("wspPorta"); } }]);
    if (v === "testar") { try { var r = await ExibraWSP.status(); U.toast("✓ Conectado na porta " + ExibraWSP.porta() + (r && r.nome ? ": " + r.nome : "")); } catch (e) { U.alerta(ExibraWSP.mensagemErro(e)); } return; }
    if (v) { try { ExibraWSP.definirPorta(v); U.toast("Porta salva: " + v); } catch (e) { U.alerta(e.message); } }
  }
  function novaProg() {
    var e = E(), hoje = new Date(), prox = null;
    for (var k = 0; k < 8 && !prox; k++) { var d = new Date(hoje); d.setDate(d.getDate() + k); var c = e.cultos.find(function (x) { return x.dia === d.getDay(); }); if (c) prox = { d: D.iso(d), c: c }; }
    var p = { id: D.novoId(), data: prox ? prox.d : D.hojeISO(), hora: prox ? prox.c.hora : "19:00", titulo: prox ? prox.c.nome : "Culto", dirigente: "", pregador: e.igreja.pastor || "", tema: "", texto: "",
      ordem: "19:00 – Oração inicial – Dirigente\n19:10 – Louvor – Ministério de louvor\n19:40 – Leitura bíblica\n19:45 – Dízimos e ofertas\n19:55 – Avisos\n20:00 – Pregação\n20:50 – Apelo e oração final",
      louvores: "", avisos: "", incluirAniv: true };
    e.programacoes.push(p); progSel = p.id; U.mudou(); R.culto();
  }
  function linhasOrdem(p) { return String(p.ordem || "").split("\n").map(function (l) { return l.split(/\s+[–-]\s+/); }).filter(function (x) { return x[0].trim(); }); }
  function anivSemana(p) {
    var e = E(), d0 = D.deISO(p.data), r = [];
    for (var k = 0; k < 7; k++) {
      var d = new Date(d0); d.setDate(d.getDate() + k);
      D.ativos(e).forEach(function (m) { var n = D.deISO(m.nascimento); if (n && n.getDate() === d.getDate() && n.getMonth() === d.getMonth()) r.push({ m: m, d: d }); });
    }
    return r;
  }
  function escalaDoDia(p) {
    var e = E(), esc_ = e.escalas[p.data.slice(0, 7)]; if (!esc_) return [];
    return esc_.itens.filter(function (it) { return it.data === p.data && it.membroId; }).map(function (it) {
      var min = e.ministerios.find(function (x) { return x.id === it.ministerioId; }), f = min && min.funcoes.find(function (x) { return x.id === it.funcaoId; }), m = D.membro(e, it.membroId);
      return (f ? f.nome : "") + ": " + (m ? D.nomeCurto(m.nome) : "");
    });
  }
  function boletimHtml(p) {
    var e = E(), ig = e.igreja, av = String(p.avisos || "").split("\n").filter(function (s) { return s.trim(); }), lv = String(p.louvores || "").split("\n").filter(function (s) { return s.trim(); });
    var aniv = p.incluirAniv ? anivSemana(p) : [], escD = escalaDoDia(p);
    return '<section class="pagina doc boletim"><div class="bol-topo">' + (ig.logo ? '<img src="' + ig.logo + '">' : "") + '<div><div class="bol-igreja">' + esc(ig.nome) + '</div><div class="bol-data">' + esc(p.titulo) + " · " + D.dataExtenso(p.data) + (p.hora ? " · " + esc(p.hora) : "") + "</div></div></div>" +
      (p.tema || p.texto ? '<div class="bol-tema">' + (p.tema ? "<b>" + esc(p.tema) + "</b>" : "") + (p.texto ? "<span>" + esc(p.texto) + "</span>" : "") + "</div>" : "") +
      '<div class="bol-cols"><div><h3>Ordem do culto</h3><ol class="bol-ordem">' + linhasOrdem(p).map(function (x) { return "<li><b>" + esc(x[0]) + "</b> " + esc(x[1] || "") + (x[2] ? ' <span class="sutil">· ' + esc(x[2]) + "</span>" : "") + "</li>"; }).join("") + "</ol>" +
      (lv.length ? "<h3>Louvores</h3><ul>" + lv.map(function (l) { return "<li>" + esc(l) + "</li>"; }).join("") + "</ul>" : "") +
      (p.dirigente || p.pregador ? '<p class="bol-p">' + (p.dirigente ? "Dirigente: <b>" + esc(p.dirigente) + "</b><br>" : "") + (p.pregador ? "Palavra: <b>" + esc(p.pregador) + "</b>" : "") + "</p>" : "") +
      '</div><div><h3>Avisos</h3><ul class="bol-avisos">' + (av.length ? av.map(function (a) { return "<li>" + esc(a) + "</li>"; }).join("") : "<li class='sutil'>—</li>") + "</ul>" +
      (aniv.length ? '<h3>🎂 Aniversariantes da semana</h3><ul>' + aniv.map(function (x) { return "<li>" + String(x.d.getDate()).padStart(2, "0") + "/" + String(x.d.getMonth() + 1).padStart(2, "0") + " – " + esc(x.m.nome) + "</li>"; }).join("") + "</ul>" : "") +
      (escD.length ? "<h3>Escala de hoje</h3><ul class='bol-esc'>" + escD.map(function (s) { return "<li>" + esc(s) + "</li>"; }).join("") + "</ul>" : "") +
      "</div></div><div class='bol-rodape'>" + esc([ig.endereco, ig.cidade, ig.telefone].filter(Boolean).join(" · ")) + "</div></section>";
  }
  function roteiroHtml(p) {
    var e = E();
    return '<section class="pagina doc">' + Docs.cabecalho(e.igreja, true) + '<h1 class="doc-titulo">Roteiro do dirigente</h1><p class="doc-sub2">' + esc(p.titulo) + " · " + D.dataExtenso(p.data) + "</p>" +
      '<table class="tab roteiro"><thead><tr><th>Horário</th><th>Momento</th><th>Responsável</th><th>✓</th></tr></thead><tbody>' + linhasOrdem(p).map(function (x) { return "<tr><td><b>" + esc(x[0]) + "</b></td><td>" + esc(x[1] || "") + "</td><td>" + esc(x[2] || "") + "</td><td>☐</td></tr>"; }).join("") + "</tbody></table>" +
      '<h3>Avisos para ler</h3><ol class="doc-par">' + String(p.avisos || "").split("\n").filter(function (s) { return s.trim(); }).map(function (a) { return "<li>" + esc(a) + "</li>"; }).join("") + "</ol>" +
      (p.incluirAniv && anivSemana(p).length ? "<h3>Aniversariantes da semana</h3><p class='doc-par'>" + anivSemana(p).map(function (x) { return esc(x.m.nome); }).join(", ") + "</p>" : "") + "</section>";
  }
  async function slidesAvisos(p) {
    var e = E(), pp = new PptxGenJS(); pp.layout = "LAYOUT_WIDE";
    function fundo(s) {
      s.background = { color: "050D25" };
      s.addShape(pp.ShapeType.ellipse, { x: 9.5, y: -2.5, w: 6.5, h: 6.5, fill: { color: "7B04FC", transparency: 72 }, line: { color: "7B04FC", transparency: 100 } });
      s.addShape(pp.ShapeType.rect, { x: 0, y: 7.2, w: 13.33, h: 0.3, fill: { color: "0161FC" } });
      if (e.igreja.logo) s.addImage({ data: e.igreja.logo, x: 12.2, y: 6.2, w: 0.85, h: 0.85, sizing: { type: "contain", w: 0.85, h: 0.85 } });
    }
    var s = pp.addSlide(); fundo(s);
    s.addText("AVISOS", { x: 0.8, y: 2.4, w: 11, h: 1.2, fontFace: "Segoe UI", fontSize: 66, bold: true, color: "FFFFFF", charSpacing: 6 });
    s.addText(D.dataExtenso(p.data), { x: 0.8, y: 3.6, w: 11, h: 0.8, fontFace: "Segoe UI", fontSize: 28, color: "09EBFD" });
    String(p.avisos || "").split("\n").filter(function (x) { return x.trim(); }).forEach(function (a, i) {
      var sl = pp.addSlide(); fundo(sl);
      sl.addText(String(i + 1).padStart(2, "0"), { x: 0.8, y: 0.6, w: 2, h: 1, fontFace: "Segoe UI", fontSize: 40, bold: true, color: "09EBFD" });
      sl.addText(a, { x: 0.8, y: 1.8, w: 11.6, h: 4.4, fontFace: "Segoe UI", fontSize: 40, color: "FFFFFF", valign: "middle", fit: "shrink" });
    });
    if (p.incluirAniv) {
      var an = anivSemana(p);
      if (an.length) {
        var sa = pp.addSlide(); fundo(sa);
        sa.addText("🎂 Aniversariantes da semana", { x: 0.8, y: 0.6, w: 11.6, h: 1, fontFace: "Segoe UI", fontSize: 36, bold: true, color: "FFFFFF" });
        sa.addText(an.map(function (x) { return { text: String(x.d.getDate()).padStart(2, "0") + "/" + String(x.d.getMonth() + 1).padStart(2, "0") + "  " + D.nomeCurto(x.m.nome), options: { breakLine: true } }; }),
          { x: 0.8, y: 1.8, w: 11.6, h: 5, fontFace: "Segoe UI", fontSize: 30, color: "09EBFD", valign: "top", fit: "shrink" });
      }
    }
    return pp.write({ outputType: "base64" });
  }

  // ============================================================ ARTES PARA INSTAGRAM E CONTAGEM REGRESSIVA
  var arte = { formato: "feed", estilo: "noite", tipo: "Culto especial", titulo: "Culto de Celebração", sub: "Venha adorar conosco", data: "", hora: "19:30", local: "", foto: "" };
  var ESTILOS = {
    noite: { a: "#050d25", b: "#1c336b", c1: "#09ebfd", c2: "#7b04fc", txt: "#ffffff", sub: "#9fd8ff" },
    aurora: { a: "#2b0a5c", b: "#c2410c", c1: "#ffd36b", c2: "#ff5fa2", txt: "#ffffff", sub: "#ffe3c7" },
    oceano: { a: "#003a4a", b: "#00758a", c1: "#2bd9c4", c2: "#0161fc", txt: "#ffffff", sub: "#c8fbff" },
    claro: { a: "#f5f7ff", b: "#dfe7fb", c1: "#0b4fd1", c2: "#7b04fc", txt: "#050d25", sub: "#4a5a80" }
  };
  R.artes = function () {
    var e = E();
    if (!arte.data) arte.data = D.hojeISO();
    if (!arte.local) arte.local = e.igreja.nome || "";
    var h = U.cab("Artes e telão", "Artes prontas para o Instagram e o WhatsApp, e contagem regressiva para o telão.");
    h += '<div class="docs-layout"><div class="docs-esq">' +
      '<div class="g2"><label>Formato<select id="arFmt">' + opcoes([{ v: "feed", t: "Feed (1080×1350)" }, { v: "quadrado", t: "Quadrado (1080×1080)" }, { v: "story", t: "Story (1080×1920)" }], arte.formato) + "</select></label>" +
      '<label>Estilo<select id="arEst">' + opcoes([{ v: "noite", t: "Noite (azul e roxo)" }, { v: "aurora", t: "Aurora (laranja)" }, { v: "oceano", t: "Oceano (verde-água)" }, { v: "claro", t: "Claro" }], arte.estilo) + "</select></label></div>" +
      '<label>Chamada pequena<input data-ar="tipo" value="' + esc(arte.tipo) + '"></label><label>Título<input data-ar="titulo" value="' + esc(arte.titulo) + '"></label>' +
      '<label>Subtítulo<input data-ar="sub" value="' + esc(arte.sub) + '"></label><div class="g2"><label>Data<input type="date" data-ar="data" value="' + arte.data + '"></label><label>Horário<input type="time" data-ar="hora" value="' + esc(arte.hora) + '"></label></div>' +
      '<label>Local<input data-ar="local" value="' + esc(arte.local) + '"></label><div class="linha"><button class="secundario" id="arFoto">🖼️ Foto de fundo</button>' + (arte.foto ? '<button class="link" id="arTiraFoto">tirar foto</button>' : "") + "</div>" +
      '<button class="primario largo" id="arSalvar">⬇ Salvar imagem (.png)</button>' +
      '<h3>Contagem regressiva para o telão</h3><div class="g2"><label>Minutos<input type="number" id="crMin" value="5" min="1"></label><label>Mensagem<input id="crMsg" value="O culto começa em"></label></div>' +
      '<button class="secundario largo" id="crIr">⏱️ Abrir em tela cheia</button><p class="sutil pequeno">Arraste a janela para o telão/projetor antes de abrir. Esc fecha.</p>' +
      '</div><div class="docs-dir"><div class="sutil">Prévia</div><div class="previa arte-previa"><canvas id="arCanvas"></canvas></div></div></div>';
    $("conteudo").innerHTML = h;
    function desenhar() { desenharArte($("arCanvas")); }
    U.liga("[data-ar]", "input", function (el) { arte[el.dataset.ar] = el.value; desenhar(); });
    $("arFmt").onchange = function () { arte.formato = this.value; desenhar(); };
    $("arEst").onchange = function () { arte.estilo = this.value; desenhar(); };
    $("arFoto").onclick = async function () { var a = await U.escolherArquivo("image/*"); if (!a) return; arte.foto = await U.lerImagem(a, 1920, 0.9); R.artes(); };
    if ($("arTiraFoto")) $("arTiraFoto").onclick = function () { arte.foto = ""; R.artes(); };
    $("arSalvar").onclick = async function () { await desenharArte($("arCanvas")); U.salvarArquivo(D.semAcento(arte.titulo).replace(/[^a-z0-9]+/g, "-") + "-" + arte.formato + ".png", $("arCanvas").toDataURL("image/png").split(",")[1], true); };
    $("crIr").onclick = function () { contagem(+val("crMin") || 5, val("crMsg")); };
    desenhar();
  };
  function quebrar(g, texto, larg) {
    var palavras = String(texto || "").split(/\s+/), linhas = [], l = "";
    palavras.forEach(function (p) { var t = l ? l + " " + p : p; if (g.measureText(t).width > larg && l) { linhas.push(l); l = p; } else l = t; });
    if (l) linhas.push(l); return linhas;
  }
  function desenharArte(c) {
    var e = E(), W = 1080, H = arte.formato === "story" ? 1920 : arte.formato === "quadrado" ? 1080 : 1350, s = ESTILOS[arte.estilo];
    c.width = W; c.height = H; var g = c.getContext("2d");
    return new Promise(function (ok) {
      function resto(img) {
        var gr = g.createLinearGradient(0, 0, W, H); gr.addColorStop(0, s.a); gr.addColorStop(1, s.b); g.fillStyle = gr; g.fillRect(0, 0, W, H);
        if (img) {
          var esc_ = Math.max(W / img.width, H / img.height); g.globalAlpha = arte.estilo === "claro" ? .25 : .45;
          g.drawImage(img, (W - img.width * esc_) / 2, (H - img.height * esc_) / 2, img.width * esc_, img.height * esc_); g.globalAlpha = 1;
          var v = g.createLinearGradient(0, H * .35, 0, H); v.addColorStop(0, "rgba(0,0,0,0)"); v.addColorStop(1, arte.estilo === "claro" ? "rgba(255,255,255,.85)" : "rgba(5,13,37,.9)"); g.fillStyle = v; g.fillRect(0, 0, W, H);
        }
        // formas de luz
        g.globalAlpha = .35; g.fillStyle = s.c2; g.beginPath(); g.arc(W * .92, H * .08, W * .38, 0, Math.PI * 2); g.fill();
        g.globalAlpha = .22; g.fillStyle = s.c1; g.beginPath(); g.arc(W * .05, H * .95, W * .42, 0, Math.PI * 2); g.fill(); g.globalAlpha = 1;
        // símbolo Exibra / logo
        var y0 = arte.formato === "story" ? 260 : 120, x0 = 90;
        g.fillStyle = s.c1; g.font = "700 36px Segoe UI, Arial"; g.fillText(String(arte.tipo || "").toUpperCase(), x0, y0);
        g.fillRect(x0, y0 + 22, 90, 8);
        g.fillStyle = s.txt; g.font = "800 112px Segoe UI, Arial";
        var linhas = quebrar(g, arte.titulo, W - 180), y = y0 + 150;
        if (linhas.length > 3) { g.font = "800 88px Segoe UI, Arial"; linhas = quebrar(g, arte.titulo, W - 180); }
        linhas.slice(0, 4).forEach(function (l) { g.fillText(l, x0, y); y += parseInt(g.font.split(" ")[1], 10) * 1.05; });
        g.fillStyle = s.sub; g.font = "400 46px Segoe UI, Arial"; quebrar(g, arte.sub, W - 180).slice(0, 2).forEach(function (l) { g.fillText(l, x0, y + 20); y += 58; });
        // faixa de data
        var yb = H - (arte.formato === "story" ? 420 : 300), d = D.deISO(arte.data);
        g.fillStyle = arte.estilo === "claro" ? "rgba(5,13,37,.06)" : "rgba(255,255,255,.1)"; g.beginPath(); (g.roundRect ? g.roundRect(x0 - 20, yb, W - 140, 170, 28) : g.rect(x0 - 20, yb, W - 140, 170)); g.fill();
        if (d) {
          g.fillStyle = s.c1; g.font = "800 92px Segoe UI, Arial"; g.fillText(String(d.getDate()).padStart(2, "0"), x0 + 10, yb + 112);
          g.fillStyle = s.txt; g.font = "700 34px Segoe UI, Arial"; g.fillText(D.MESES[d.getMonth()].toUpperCase(), x0 + 140, yb + 72);
          g.fillStyle = s.sub; g.font = "400 30px Segoe UI, Arial"; g.fillText(D.DIAS[d.getDay()] + (arte.hora ? " · " + arte.hora : ""), x0 + 140, yb + 116);
        }
        g.fillStyle = s.sub; g.font = "400 28px Segoe UI, Arial"; var loc = quebrar(g, arte.local, 330)[0] || ""; g.textAlign = "right"; g.fillText(loc, W - 110, yb + 98); g.textAlign = "left";
        if (e.igreja.logo) {
          var lg = new Image(); lg.onload = function () { var t = 110, r = Math.min(t / lg.width, t / lg.height); g.drawImage(lg, W - 90 - lg.width * r, y0 - 70, lg.width * r, lg.height * r); ok(); }; lg.onerror = ok; lg.src = e.igreja.logo;
        } else ok();
      }
      if (arte.foto) { var im = new Image(); im.onload = function () { resto(im); }; im.onerror = function () { resto(null); }; im.src = arte.foto; } else resto(null);
    });
  }
  function contagem(min, msg) {
    var e = E(), fim = Date.now() + min * 60000, div = document.createElement("div");
    div.className = "contagem";
    div.innerHTML = '<div class="ct-luz a"></div><div class="ct-luz b"></div>' + (e.igreja.logo ? '<img class="ct-logo" src="' + e.igreja.logo + '">' : "") +
      '<div class="ct-msg">' + esc(msg || "") + '</div><div class="ct-tempo" id="ctTempo"></div><div class="ct-igreja">' + esc(e.igreja.nome || "") + "</div>";
    document.body.appendChild(div);
    function sair() { clearInterval(t); document.removeEventListener("keydown", tecla); if (document.fullscreenElement) document.exitFullscreen().catch(function () {}); div.remove(); }
    function tecla(k) { if (k.key === "Escape") sair(); }
    document.addEventListener("keydown", tecla); div.addEventListener("dblclick", sair);
    function tick() {
      var r = Math.max(0, Math.round((fim - Date.now()) / 1000));
      $("ctTempo").textContent = String(Math.floor(r / 60)).padStart(2, "0") + ":" + String(r % 60).padStart(2, "0");
      if (r === 0) div.classList.add("zerou");
    }
    var t = setInterval(tick, 250); tick();
    if (div.requestFullscreen) div.requestFullscreen().catch(function () {});
  }

  // passeio: acrescenta um passo
  window.__centralExtras = { resumoMes: resumoMes, extenso: extenso, conflitos: conflitos, ics: ics, desenharArte: desenharArte, arte: arte };
})();
