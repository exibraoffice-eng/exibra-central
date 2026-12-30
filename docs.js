// Exibra Central - documentos (impressão/PDF), apresentação de aniversariantes, imagens e .docx
(function () {
  "use strict";
  var X = {};
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function nl(s) { return esc(s).replace(/\n/g, "<br>"); }
  X.esc = esc;

  // ------------------------------------------------------------ impressão
  // monta as páginas na área #impressao e abre o diálogo do Windows (dá para escolher "Salvar como PDF")
  X.imprimir = function (html, opcoes) {
    opcoes = opcoes || {};
    var area = document.getElementById("impressao");
    var tam = opcoes.tamanho || "A4";
    var marg = opcoes.margem == null ? "0" : opcoes.margem;
    area.innerHTML = "<style>@page { size: " + tam + "; margin: " + marg + "; }</style>" + html;
    document.body.classList.add("imprimindo");
    // espera as imagens (logo, fotos, QR) carregarem antes de imprimir
    var imgs = Array.prototype.slice.call(area.querySelectorAll("img"));
    Promise.all(imgs.map(function (i) { return i.complete ? 0 : new Promise(function (ok) { i.onload = i.onerror = ok; }); }))
      .then(function () {
        setTimeout(function () {
          window.print();
          setTimeout(function () { document.body.classList.remove("imprimindo"); area.innerHTML = ""; }, 300);
        }, 60);
      });
  };
  X.previa = function (html) { return '<div class="previa-papel">' + html + "</div>"; };

  function cabecalho(ig, compacto) {
    var logo = ig.logo ? '<img class="doc-logo" src="' + ig.logo + '" alt="">' : "";
    var linha2 = [ig.endereco, ig.bairro, [ig.cidade, ig.uf].filter(Boolean).join("/")].filter(Boolean).join(" – ");
    var linha3 = [ig.cnpj ? "CNPJ " + ig.cnpj : "", ig.telefone, ig.email].filter(Boolean).join(" · ");
    return '<header class="doc-cab' + (compacto ? " compacto" : "") + '">' + logo + '<div><div class="doc-igreja">' + esc(ig.nome || "Nome da igreja") +
      "</div>" + (linha2 ? '<div class="doc-sub">' + esc(linha2) + "</div>" : "") + (linha3 ? '<div class="doc-sub">' + esc(linha3) + "</div>" : "") + "</div></header>";
  }
  // assinatura digitalizada (Configurações): só aparece para o pastor/secretário cadastrado e se estiver ligada
  X.igreja = function () { return null; };
  function imagemAss(nome) {
    var ig = X.igreja(); if (!ig || !ig.usarAss || !nome) return "";
    var n = String(nome).trim().toLowerCase();
    if (ig.assPastor && n === String(ig.pastor || "").trim().toLowerCase()) return ig.assPastor;
    if (ig.assSecretario && n === String(ig.secretario || "").trim().toLowerCase()) return ig.assSecretario;
    return "";
  }
  function assinatura(nome, cargo) {
    var img = imagemAss(nome);
    if (img) return '<div class="doc-ass"><img class="doc-ass-img" src="' + img + '" alt=""><div class="doc-ass-linha"></div><div><b>' + esc(nome) + "</b></div><div>" + esc(cargo || "") + "</div></div>";
    return '<div class="doc-ass"><div class="doc-ass-linha"></div><div><b>' + esc(nome || " ") + "</b></div><div>" + esc(cargo || "") + "</div></div>";
  }
  function localData(ig) { return esc((ig.cidade || "_____________") + (ig.uf ? "/" + ig.uf : "")) + ", " + D.dataExtenso(new Date()) + "."; }
  function artigo(m) { return m.sexo === "F" ? "a" : "o"; }
  function irmao(m) { return m.sexo === "F" ? "a irmã" : "o irmão"; }

  // ------------------------------------------------------------ tipos de documento em lote
  X.TIPOS = {
    certificado: { nome: "Certificado de batismo", seq: "certificado", tamanho: "A4 landscape" },
    recomendacao: { nome: "Carta de recomendação", seq: "carta" },
    transferencia: { nome: "Carta de transferência (mudança)", seq: "carta" },
    declaracao: { nome: "Declaração de membro", seq: "declaracao" },
    frequencia: { nome: "Declaração de frequência", seq: "declaracao" },
    carteirinha: { nome: "Carteirinha de membro", lote: true },
    etiquetas: { nome: "Etiquetas de endereço (Pimaco 6180)", lote: true },
    envelopes: { nome: "Envelopes (DL 22 x 11 cm)", tamanho: "220mm 110mm", lote: true },
    contato: { nome: "Lista de contatos (impressa)", lote: true }
  };

  // extra: { destino, motivo, validade } preenchidos na tela
  X.paginaDocumento = function (tipo, m, e, numero, extra) {
    var ig = e.igreja, ex = extra || {};
    var num = numero ? '<div class="doc-num">Nº ' + esc(numero) + "</div>" : "";
    var desde = m.membroDesde ? " desde " + D.dataBR(m.membroDesde) : "";
    switch (tipo) {
      case "certificado":
        return '<section class="pagina cert">' +
          '<div class="cert-moldura"><div class="cert-dentro">' + (ig.logo ? '<img class="cert-logo" src="' + ig.logo + '">' : "") +
          '<div class="cert-igreja">' + esc(ig.nome) + "</div>" +
          '<div class="cert-titulo">Certificado de Batismo</div>' +
          '<p class="cert-texto">Certificamos que <b class="cert-nome">' + esc(m.nome) + "</b>" +
          (m.nascimento ? "nascid" + artigo(m) + " em " + D.dataBR(m.nascimento) + ", " : "") +
          "foi batizad" + artigo(m) + " nas águas em nome do Pai, do Filho e do Espírito Santo" +
          (m.batismo ? ", no dia " + D.dataExtenso(m.batismo) : "") + ", conforme Mateus 28:19.</p>" +
          '<div class="cert-ass">' + assinatura(ig.pastor, ig.cargoPastor) + assinatura(ig.secretario, ig.cargoSecretario) + "</div>" +
          '<div class="cert-rodape">' + localData(ig) + (numero ? " · Registro nº " + esc(numero) : "") + "</div>" +
          "</div></div></section>";
      case "recomendacao":
        return '<section class="pagina doc">' + cabecalho(ig) + num + '<h1 class="doc-titulo">Carta de Recomendação</h1>' +
          '<p class="doc-par">Amados irmãos em Cristo,</p>' +
          '<p class="doc-par">Recomendamos à vossa comunhão ' + irmao(m) + " <b>" + esc(m.nome) + "</b>, membro desta igreja" + desde +
          (m.cargo && m.cargo !== "Membro" ? ", exercendo a função de " + esc(m.cargo) : "") +
          ", em plena comunhão conosco" + (ex.destino ? ", que visitará " + esc(ex.destino) : "") +
          ". Pedimos que " + (m.sexo === "F" ? "a" : "o") + " recebam no Senhor, como convém aos santos.</p>" +
          (ex.motivo ? '<p class="doc-par">' + nl(ex.motivo) + "</p>" : "") +
          '<p class="doc-par">Esta carta é válida por ' + esc(ex.validade || "30") + " dias a partir da data abaixo.</p>" +
          '<p class="doc-par doc-direita">' + localData(ig) + "</p>" +
          '<div class="doc-ass-linha2">' + assinatura(ig.pastor, ig.cargoPastor) + assinatura(ig.secretario, ig.cargoSecretario) + "</div></section>";
      case "transferencia":
        return '<section class="pagina doc">' + cabecalho(ig) + num + '<h1 class="doc-titulo">Carta de Transferência</h1>' +
          '<p class="doc-par">' + (ex.destino ? "À " + esc(ex.destino) + "," : "Amados irmãos em Cristo,") + "</p>" +
          '<p class="doc-par">Apresentamos ' + irmao(m) + " <b>" + esc(m.nome) + "</b>, membro desta igreja" + desde +
          (m.batismo ? ", batizad" + artigo(m) + " nas águas em " + D.dataBR(m.batismo) : "") +
          ", que solicitou transferência para essa igreja por motivo de mudança. " + (m.sexo === "F" ? "A irmã" : "O irmão") +
          " encontra-se em plena comunhão e sem impedimento algum, pelo que " + (m.sexo === "F" ? "a" : "o") + " recomendamos para ser recebid" + artigo(m) + " como membro.</p>" +
          (ex.motivo ? '<p class="doc-par">' + nl(ex.motivo) + "</p>" : "") +
          '<p class="doc-par">Solicitamos, por gentileza, a confirmação do recebimento.</p>' +
          '<p class="doc-par doc-direita">' + localData(ig) + "</p>" +
          '<div class="doc-ass-linha2">' + assinatura(ig.pastor, ig.cargoPastor) + assinatura(ig.secretario, ig.cargoSecretario) + "</div></section>";
      case "declaracao":
        return '<section class="pagina doc">' + cabecalho(ig) + num + '<h1 class="doc-titulo">Declaração</h1>' +
          '<p class="doc-par">Declaramos, para os devidos fins, que <b>' + esc(m.nome) + "</b>" + (m.documento ? ", documento " + esc(m.documento) + "," : "") +
          " é membro desta igreja" + desde + (m.cargo && m.cargo !== "Membro" ? ", exercendo a função de " + esc(m.cargo) : "") +
          ", estando em plena comunhão com esta comunidade.</p>" + (ex.motivo ? '<p class="doc-par">' + nl(ex.motivo) + "</p>" : "") +
          '<p class="doc-par">Por ser verdade, firmamos a presente declaração.</p><p class="doc-par doc-direita">' + localData(ig) + "</p>" +
          '<div class="doc-ass-linha2">' + assinatura(ig.pastor, ig.cargoPastor) + "</div></section>";
      case "frequencia":
        return '<section class="pagina doc">' + cabecalho(ig) + num + '<h1 class="doc-titulo">Declaração de Frequência</h1>' +
          '<p class="doc-par">Declaramos, para os devidos fins, que <b>' + esc(m.nome) + "</b>" + (m.documento ? ", documento " + esc(m.documento) + "," : "") +
          " frequenta regularmente as atividades desta igreja" + (ex.destino ? ", " + esc(ex.destino) : "") +
          (e.cultos.length ? ", que se reúne " + e.cultos.map(function (c) { return D.DIAS[c.dia].toLowerCase() + " às " + c.hora; }).join(", ") : "") + ".</p>" +
          (ex.motivo ? '<p class="doc-par">' + nl(ex.motivo) + "</p>" : "") +
          '<p class="doc-par">Por ser verdade, firmamos a presente declaração.</p><p class="doc-par doc-direita">' + localData(ig) + "</p>" +
          '<div class="doc-ass-linha2">' + assinatura(ig.pastor, ig.cargoPastor) + "</div></section>";
    }
    return "";
  };

  // ------------------------------------------------------------ QR code (só identificação, sem dados pessoais)
  X.qr = function (texto, tam) {
    try {
      var q = qrcode(0, "M"); q.addData(texto, "Byte"); q.make();
      return q.createDataURL(Math.max(2, Math.round((tam || 120) / (q.getModuleCount() + 8))), 4);
    } catch (e) { return ""; }
  };

  // carteirinha 85,6 x 54 mm (tamanho de cartão). 8 por folha A4, frente e verso em páginas separadas.
  X.carteirinhas = function (lista, e, validade) {
    var ig = e.igreja, frentes = "", versos = "";
    lista.forEach(function (m, i) {
      if (i % 8 === 0) {
        if (i) { frentes += "</section>"; versos += "</section>"; }
        frentes += '<section class="pagina cartoes">'; versos += '<section class="pagina cartoes verso">';
      }
      var foto = m.foto ? '<img class="cart-foto" src="' + m.foto + '">' : '<div class="cart-foto vazia">' + esc(D.primeiroNome(m.nome).charAt(0)) + "</div>";
      frentes += '<div class="cartao"><div class="cart-topo">' + (ig.logo ? '<img src="' + ig.logo + '">' : "") + "<span>" + esc(ig.sigla || ig.nome) + "</span></div>" +
        '<div class="cart-corpo">' + foto + '<div class="cart-dados"><div class="cart-nome">' + esc(m.nome) + "</div>" +
        '<div class="cart-campo">' + esc(m.cargo || "Membro") + "</div>" +
        (m.membroDesde ? '<div class="cart-campo">Membro desde ' + D.dataBR(m.membroDesde) + "</div>" : "") +
        '<div class="cart-campo">Validade: ' + esc(validade) + "</div></div></div>" +
        '<div class="cart-faixa">CARTEIRA DE MEMBRO</div></div>';
      var qr = X.qr("EXIBRA|" + (ig.sigla || ig.nome) + "|" + m.id + "|" + m.nome, 110);
      versos += '<div class="cartao cart-verso"><img class="cart-qr" src="' + qr + '"><div class="cart-verso-txt">' +
        "<b>" + esc(ig.nome) + "</b><br>" + esc(D.enderecoTexto({ rua: ig.endereco, bairro: ig.bairro, cidade: ig.cidade, uf: ig.uf })).replace(/\n/g, "<br>") +
        (ig.telefone ? "<br>" + esc(ig.telefone) : "") + '<div class="cart-ass">' + esc(ig.pastor || "") + "<br><small>" + esc(ig.cargoPastor || "") + "</small></div></div></div>";
    });
    if (lista.length) { frentes += "</section>"; versos += "</section>"; }
    return frentes + versos;
  };

  // Pimaco 6180: 3 colunas x 10 linhas, 66,7 x 25,4 mm
  X.etiquetas = function (lista) {
    var h = "";
    lista.forEach(function (m, i) {
      if (i % 30 === 0) { if (i) h += "</section>"; h += '<section class="pagina etiquetas">'; }
      h += '<div class="etiqueta"><b>' + esc(m.nome) + "</b><br>" + nl(D.enderecoTexto(m.endereco, true)) + "</div>";
    });
    return lista.length ? h + "</section>" : "";
  };

  X.envelopes = function (lista, e) {
    var ig = e.igreja;
    return lista.map(function (m) {
      return '<section class="pagina envelope"><div class="env-rem"><b>' + esc(ig.nome) + "</b><br>" +
        nl(D.enderecoTexto({ rua: ig.endereco, bairro: ig.bairro, cidade: ig.cidade, uf: ig.uf, cep: ig.cep }, true)) + "</div>" +
        '<div class="env-dest"><b>' + esc(m.nome) + "</b><br>" + nl(D.enderecoTexto(m.endereco, true)) + "</div></section>";
    }).join("");
  };

  X.listaContatos = function (lista, e, titulo) {
    return '<section class="pagina doc lista">' + cabecalho(e.igreja, true) + '<h1 class="doc-titulo">' + esc(titulo || "Lista de contatos") + "</h1>" +
      '<table class="tab"><thead><tr><th>Nome</th><th>Telefone</th><th>Cargo</th><th>Aniversário</th></tr></thead><tbody>' +
      lista.map(function (m) {
        var d = D.deISO(m.nascimento);
        return "<tr><td>" + esc(m.nome) + "</td><td>" + esc(m.telefone) + "</td><td>" + esc(m.cargo) + "</td><td>" +
          (d ? String(d.getDate()).padStart(2, "0") + "/" + String(d.getMonth() + 1).padStart(2, "0") : "") + "</td></tr>";
      }).join("") + "</tbody></table><p class='doc-rodape'>Uso interno · contém dados pessoais (LGPD) · gerado em " + D.dataBR(D.hojeISO()) + "</p></section>";
  };

  X.tabelaSimples = function (e, titulo, cab, linhas, sub) {
    return '<section class="pagina doc lista">' + cabecalho(e.igreja, true) + '<h1 class="doc-titulo">' + esc(titulo) + "</h1>" +
      (sub ? '<p class="doc-sub2">' + esc(sub) + "</p>" : "") +
      '<table class="tab"><thead><tr>' + cab.map(function (c) { return "<th>" + esc(c) + "</th>"; }).join("") + "</tr></thead><tbody>" +
      linhas.map(function (l) { return "<tr>" + l.map(function (c) { return "<td>" + esc(c) + "</td>"; }).join("") + "</tr>"; }).join("") +
      "</tbody></table></section>";
  };

  // ------------------------------------------------------------ escala: página impressa e imagem para WhatsApp
  X.linhasEscala = function (e, esc_) {
    var grupos = {};
    (esc_.itens || []).forEach(function (it) {
      var k = it.data + "|" + it.cultoId; (grupos[k] = grupos[k] || []).push(it);
    });
    return Object.keys(grupos).sort().map(function (k) {
      var p = k.split("|"), culto = e.cultos.find(function (c) { return c.id === p[1]; }) || { nome: "", hora: "" };
      var porMin = {};
      grupos[k].forEach(function (it) {
        var min = e.ministerios.find(function (x) { return x.id === it.ministerioId; });
        var f = min && min.funcoes.find(function (x) { return x.id === it.funcaoId; });
        var m = D.membro(e, it.membroId);
        var ch = min ? min.nome : "?";
        (porMin[ch] = porMin[ch] || []).push((f ? f.nome + ": " : "") + (m ? D.nomeCurto(m.nome) : "—"));
      });
      var d = D.deISO(p[0]);
      return { data: p[0], hora: culto.hora, titulo: D.DIAS_CURTO[d.getDay()] + " " + String(d.getDate()).padStart(2, "0") + "/" + String(d.getMonth() + 1).padStart(2, "0") + " · " + culto.hora,
        culto: culto.nome, porMin: porMin };
    }).sort(function (a, b) { return (a.data + a.hora).localeCompare(b.data + b.hora); });
  };

  X.escalaHtml = function (e, ano, mes, esc_) {
    var linhas = X.linhasEscala(e, esc_), mins = e.ministerios.map(function (m) { return m.nome; });
    return '<section class="pagina doc lista paisagem">' + cabecalho(e.igreja, true) +
      '<h1 class="doc-titulo">Escala de ' + D.MESES[mes] + " de " + ano + "</h1>" +
      '<table class="tab escala"><thead><tr><th>Culto</th>' + mins.map(function (n) { return "<th>" + esc(n) + "</th>"; }).join("") + "</tr></thead><tbody>" +
      linhas.map(function (l) {
        return "<tr><td><b>" + esc(l.titulo) + "</b><br><small>" + esc(l.culto) + "</small></td>" +
          mins.map(function (n) { return "<td>" + (l.porMin[n] || []).map(esc).join("<br>") + "</td>"; }).join("") + "</tr>";
      }).join("") + "</tbody></table></section>";
  };

  // desenha a escala numa imagem 1080 px de largura (para mandar no WhatsApp)
  X.escalaImagem = function (e, ano, mes, esc_) {
    var linhas = X.linhasEscala(e, esc_), mins = e.ministerios.map(function (m) { return m.nome; });
    var W = 1080, pad = 40, colW0 = 230, colW = Math.max(160, (W - pad * 2 - colW0) / Math.max(1, mins.length));
    var alturas = linhas.map(function (l) {
      var maxL = Math.max.apply(null, mins.map(function (n) { return (l.porMin[n] || []).length; }).concat([2]));
      return 26 * maxL + 26;
    });
    var H = 220 + alturas.reduce(function (a, b) { return a + b; }, 0) + 80;
    var c = document.createElement("canvas"); c.width = W; c.height = H; var g = c.getContext("2d");
    var grad = g.createLinearGradient(0, 0, W, 200); grad.addColorStop(0, "#050d25"); grad.addColorStop(1, "#1c336b");
    g.fillStyle = "#f3f6fc"; g.fillRect(0, 0, W, H); g.fillStyle = grad; g.fillRect(0, 0, W, 170);
    g.fillStyle = "#fff"; g.font = "700 46px Segoe UI, Arial"; g.fillText("Escala de " + D.MESES[mes], pad, 80);
    g.font = "400 26px Segoe UI, Arial"; g.fillStyle = "#9fd8ff"; g.fillText((e.igreja.nome || "") + " · " + ano, pad, 124);
    var y = 200;
    g.font = "700 20px Segoe UI, Arial"; g.fillStyle = "#4a5a80";
    mins.forEach(function (n, i) { g.fillText(n.toUpperCase(), pad + colW0 + i * colW, y); });
    y += 16;
    linhas.forEach(function (l, i) {
      var h = alturas[i];
      g.fillStyle = i % 2 ? "#ffffff" : "#e9eefa"; g.fillRect(pad - 12, y, W - pad * 2 + 24, h);
      g.fillStyle = "#050d25"; g.font = "700 22px Segoe UI, Arial"; g.fillText(l.titulo, pad, y + 32);
      g.fillStyle = "#4a5a80"; g.font = "400 18px Segoe UI, Arial"; g.fillText(l.culto, pad, y + 58);
      g.fillStyle = "#050d25"; g.font = "400 20px Segoe UI, Arial";
      mins.forEach(function (n, j) {
        (l.porMin[n] || []).forEach(function (t, k) {
          var txt = t; while (g.measureText(txt).width > colW - 14 && txt.length > 4) txt = txt.slice(0, -2) + "…";
          g.fillText(txt, pad + colW0 + j * colW, y + 32 + k * 26);
        });
      });
      y += h;
    });
    g.fillStyle = "#7a88aa"; g.font = "400 18px Segoe UI, Arial"; g.fillText("Gerado pela Exibra Central", pad, H - 30);
    return c.toDataURL("image/png");
  };

  // ------------------------------------------------------------ aniversariantes: apresentação (.pptx) e imagem
  function fotoRedonda(src, tam) {
    return new Promise(function (ok) {
      var img = new Image();
      img.onload = function () {
        var c = document.createElement("canvas"); c.width = c.height = tam; var g = c.getContext("2d");
        g.beginPath(); g.arc(tam / 2, tam / 2, tam / 2, 0, Math.PI * 2); g.clip();
        var s = Math.min(img.width, img.height);
        g.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, tam, tam);
        ok(c.toDataURL("image/png"));
      };
      img.onerror = function () { ok(null); };
      img.src = src;
    });
  }
  function iniciais(nome, tam, cor) {
    var c = document.createElement("canvas"); c.width = c.height = tam; var g = c.getContext("2d");
    g.fillStyle = cor; g.beginPath(); g.arc(tam / 2, tam / 2, tam / 2, 0, Math.PI * 2); g.fill();
    var p = String(nome).trim().split(/\s+/);
    g.fillStyle = "#fff"; g.font = "700 " + Math.round(tam * 0.38) + "px Segoe UI, Arial"; g.textAlign = "center"; g.textBaseline = "middle";
    g.fillText((p[0] || "").charAt(0) + (p.length > 1 ? p[p.length - 1].charAt(0) : ""), tam / 2, tam / 2 + 2);
    return c.toDataURL("image/png");
  }
  var CORES_ANIV = ["#0B4FD1", "#00758A", "#C2410C", "#5E0BC4", "#2E9E5B", "#E8505B"];

  X.pptAniversariantes = async function (e, mes, lista) {
    var p = new PptxGenJS(); p.layout = "LAYOUT_WIDE"; p.title = "Aniversariantes de " + D.MESES[mes];
    var fundo = "050D25";
    // capa
    var s = p.addSlide(); s.background = { color: fundo };
    s.addShape(p.ShapeType.rect, { x: 0, y: 0, w: 13.33, h: 7.5, fill: { type: "solid", color: "0B1B40" } });
    s.addShape(p.ShapeType.ellipse, { x: 8.6, y: -2.2, w: 7, h: 7, fill: { color: "7B04FC", transparency: 70 }, line: { color: "7B04FC", transparency: 100 } });
    s.addShape(p.ShapeType.ellipse, { x: -2.5, y: 4.4, w: 6, h: 6, fill: { color: "09EBFD", transparency: 80 }, line: { color: "09EBFD", transparency: 100 } });
    s.addText("ANIVERSARIANTES", { x: 0.8, y: 2.3, w: 11.7, h: 1.0, fontFace: "Segoe UI", fontSize: 54, bold: true, color: "FFFFFF", charSpacing: 4 });
    s.addText("de " + D.MESES[mes], { x: 0.8, y: 3.3, w: 11.7, h: 0.9, fontFace: "Segoe UI", fontSize: 40, color: "09EBFD" });
    s.addText(e.igreja.nome || "", { x: 0.8, y: 6.4, w: 11.7, h: 0.5, fontFace: "Segoe UI", fontSize: 16, color: "A8B6D8" });
    if (e.igreja.logo) s.addImage({ data: e.igreja.logo, x: 11.3, y: 5.9, w: 1.4, h: 1.4, sizing: { type: "contain", w: 1.4, h: 1.4 } });
    // até 6 por slide
    for (var i = 0; i < lista.length; i += 6) {
      var grupo = lista.slice(i, i + 6), sl = p.addSlide(); sl.background = { color: fundo };
      sl.addText("Aniversariantes de " + D.MESES[mes], { x: 0.6, y: 0.35, w: 12, h: 0.7, fontFace: "Segoe UI", fontSize: 28, bold: true, color: "FFFFFF" });
      var colunas = grupo.length <= 3 ? grupo.length : 3, linhasN = grupo.length <= 3 ? 1 : 2;
      for (var j = 0; j < grupo.length; j++) {
        var m = grupo[j], col = j % 3, lin = Math.floor(j / 3);
        var cw = 12.1 / colunas, x = 0.6 + col * cw, y = linhasN === 1 ? 1.9 : 1.35 + lin * 3.0;
        var cor = CORES_ANIV[(i + j) % CORES_ANIV.length];
        var img = m.foto ? await fotoRedonda(m.foto, 400) : null;
        sl.addShape(p.ShapeType.roundRect, { x: x + 0.1, y: y, w: cw - 0.2, h: 2.75, rectRadius: 0.15, fill: { color: "122655" }, line: { color: cor, width: 2 } });
        sl.addImage({ data: img || iniciais(m.nome, 400, cor), x: x + cw / 2 - 0.75, y: y + 0.2, w: 1.5, h: 1.5 });
        sl.addText(D.nomeCurto(m.nome), { x: x + 0.15, y: y + 1.75, w: cw - 0.3, h: 0.5, align: "center", fontFace: "Segoe UI", fontSize: 18, bold: true, color: "FFFFFF", fit: "shrink" });
        var d = D.deISO(m.nascimento);
        sl.addText(String(d.getDate()).padStart(2, "0") + " de " + D.MESES[mes], { x: x + 0.15, y: y + 2.2, w: cw - 0.3, h: 0.4, align: "center", fontFace: "Segoe UI", fontSize: 14, color: "09EBFD" });
      }
    }
    return p.write({ outputType: "base64" });
  };

  X.imagemAniversariantes = async function (e, mes, lista) {
    var W = 1080, por = 2, linhasN = Math.ceil(lista.length / por), H = Math.max(1350, 330 + linhasN * 150 + 90);
    var c = document.createElement("canvas"); c.width = W; c.height = H; var g = c.getContext("2d");
    var grad = g.createLinearGradient(0, 0, W, H); grad.addColorStop(0, "#050d25"); grad.addColorStop(1, "#1c336b");
    g.fillStyle = grad; g.fillRect(0, 0, W, H);
    g.fillStyle = "rgba(123,4,252,.35)"; g.beginPath(); g.arc(W - 80, 60, 260, 0, Math.PI * 2); g.fill();
    g.fillStyle = "#fff"; g.font = "800 72px Segoe UI, Arial"; g.fillText("Aniversariantes", 70, 150);
    g.fillStyle = "#09ebfd"; g.font = "400 52px Segoe UI, Arial"; g.fillText("de " + D.MESES[mes], 70, 220);
    for (var i = 0; i < lista.length; i++) {
      var m = lista[i], col = i % por, lin = Math.floor(i / por), x = 70 + col * 480, y = 300 + lin * 150;
      var src = m.foto ? await fotoRedonda(m.foto, 220) : iniciais(m.nome, 220, CORES_ANIV[i % CORES_ANIV.length]);
      await new Promise(function (ok) { var im = new Image(); im.onload = function () { g.drawImage(im, x, y, 110, 110); ok(); }; im.onerror = ok; im.src = src; });
      var d = D.deISO(m.nascimento);
      g.fillStyle = "#fff"; g.font = "700 32px Segoe UI, Arial";
      var nome = D.nomeCurto(m.nome); while (g.measureText(nome).width > 330 && nome.length > 4) nome = nome.slice(0, -2) + "…";
      g.fillText(nome, x + 130, y + 50);
      g.fillStyle = "#9fd8ff"; g.font = "400 26px Segoe UI, Arial"; g.fillText("dia " + String(d.getDate()).padStart(2, "0"), x + 130, y + 90);
    }
    g.fillStyle = "#a8b6d8"; g.font = "400 26px Segoe UI, Arial"; g.fillText(e.igreja.nome || "", 70, H - 50);
    return c.toDataURL("image/png");
  };

  // ------------------------------------------------------------ ata em .docx (abre no Exibra Texto para escrever)
  function wp(texto, op) {
    op = op || {};
    var rpr = (op.b ? "<w:b/>" : "") + (op.tam ? '<w:sz w:val="' + op.tam + '"/>' : "") + (op.cor ? '<w:color w:val="' + op.cor + '"/>' : "");
    var ppr = (op.centro ? '<w:jc w:val="center"/>' : op.just ? '<w:jc w:val="both"/>' : "") + '<w:spacing w:after="' + (op.depois == null ? 160 : op.depois) + '" w:line="320" w:lineRule="auto"/>';
    return "<w:p><w:pPr>" + ppr + "</w:pPr><w:r><w:rPr>" + rpr + '</w:rPr><w:t xml:space="preserve">' + esc(texto) + "</w:t></w:r></w:p>";
  }
  X.ataDocx = async function (e, ata) {
    var ig = e.igreja, corpo = "";
    corpo += wp(ig.nome || "", { b: true, centro: true, tam: 28, cor: "122655", depois: 40 });
    if (ig.cidade) corpo += wp([ig.endereco, ig.cidade + (ig.uf ? "/" + ig.uf : "")].filter(Boolean).join(" – "), { centro: true, tam: 18, cor: "4A5A80" });
    corpo += wp("ATA Nº " + ata.numero + " – " + (ata.tipo || "Reunião").toUpperCase(), { b: true, centro: true, tam: 28, depois: 240 });
    corpo += wp("Aos " + D.dataExtenso(ata.data) + ", às ____ horas, reuniu-se " + (ata.local ? "em " + ata.local : "na sede da igreja") +
      " a " + (ata.tipo || "reunião") + ", sob a presidência de " + (ig.pastor || "__________") + ", " + (ig.cargoPastor || "") +
      ", secretariada por " + (ig.secretario || "__________") + ". Estiveram presentes: ____________________________.", { just: true });
    corpo += wp("Pauta:", { b: true, depois: 60 });
    (ata.pauta || "1. Abertura e oração\n2. Leitura e aprovação da ata anterior\n3. Assuntos gerais\n4. Encerramento").split("\n").forEach(function (l) { corpo += wp(l, { depois: 40 }); });
    corpo += wp("", {});
    corpo += wp("Deliberações:", { b: true, depois: 60 });
    corpo += wp("(escreva aqui o que foi decidido)", { cor: "7A88AA", just: true });
    corpo += wp("Nada mais havendo a tratar, a reunião foi encerrada com oração, e eu, " + (ig.secretario || "__________") +
      ", lavrei a presente ata que, lida e aprovada, vai assinada por mim e pelo presidente.", { just: true, depois: 600 });
    corpo += wp("_______________________________            _______________________________", { centro: true, depois: 0 });
    corpo += wp((ig.pastor || "Presidente") + "                                        " + (ig.secretario || "Secretário(a)"), { centro: true, tam: 20 });
    var doc = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' +
      corpo + '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1418" w:right="1134" w:bottom="1134" w:left="1418" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>';
    var estilos = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/><w:sz w:val="24"/><w:lang w:val="pt-BR"/></w:rPr></w:rPrDefault></w:docDefaults></w:styles>';
    var z = new JSZip();
    z.file("[Content_Types].xml", '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>');
    z.file("_rels/.rels", '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
    z.file("word/_rels/document.xml.rels", '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>');
    z.file("word/document.xml", doc);
    z.file("word/styles.xml", estilos);
    return z.generateAsync({ type: "base64" });
  };

  X.cabecalho = cabecalho; X.assinatura = assinatura; X.localData = localData;
  window.Docs = X;
})();
