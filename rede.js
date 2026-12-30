// Exibra Central em rede - junta os dados de vários computadores registro por registro.
// Cada computador grava só o seu arquivo na pasta da congregação (nunca dois gravam o mesmo arquivo).
// Ao salvar, cada registro alterado recebe a hora da alteração (_m); registros apagados viram "lápides".
// Ao juntar, para cada registro fica a versão mais recente; uma lápide mais nova que o registro o apaga.
(function () {
  "use strict";
  // listas de registros (com id) que são juntadas item por item
  var COLECOES = ["membros", "visitantes", "ministerios", "cultos", "ebd.classes", "ebd.chamadas", "discipulado", "documentos.registros",
    "atas", "financeiro.lancamentos", "financeiro.fechamentos", "patrimonio", "eventos", "programacoes", "comunicados"];
  // valores "inteiros" (o mais recente ganha)
  var IGNORAR = { usuario: 1, diretorio: 1, _rede: 1, lgpd: 1 };
  var VIDA_LAPIDE = 400 * 864e5;

  function pegar(o, caminho) { var p = caminho.split("."); for (var i = 0; i < p.length; i++) { if (o == null) return undefined; o = o[p[i]]; } return o; }
  function por(o, caminho, v) { var p = caminho.split("."), i; for (i = 0; i < p.length - 1; i++) { if (o[p[i]] == null || typeof o[p[i]] !== "object") o[p[i]] = {}; o = o[p[i]]; } o[p[i]] = v; }
  function semCarimbo(x) { if (!x || typeof x !== "object") return JSON.stringify(x); var c = Object.assign({}, x); delete c._m; return JSON.stringify(c); }
  function ehColecao(c) { return COLECOES.indexOf(c) >= 0; }
  function maior(a, b) { return String(a || "") > String(b || "") ? a : b; }

  // todos os "valores inteiros": chaves de 1º nível e, dentro de objetos que têm coleções, as chaves de 2º nível
  function singulares(E) {
    var r = [];
    Object.keys(E).forEach(function (k) {
      if (IGNORAR[k] || ehColecao(k)) return;
      var v = E[k], temSub = COLECOES.some(function (c) { return c.indexOf(k + ".") === 0; });
      if (temSub && v && typeof v === "object" && !Array.isArray(v)) Object.keys(v).forEach(function (s) { if (!ehColecao(k + "." + s)) r.push(k + "." + s); });
      else r.push(k);
    });
    return r;
  }

  // marca o que mudou desde a última junção (base = JSON do estado juntado)
  function carimbar(baseJson, E, quando) {
    quando = quando || new Date().toISOString();
    var base = baseJson ? JSON.parse(baseJson) : {};
    var c = E._rede = E._rede || { m: {}, apagados: {} }; c.m = c.m || {}; c.apagados = c.apagados || {};
    var mudou = 0;
    COLECOES.forEach(function (col) {
      var lista = pegar(E, col); if (!Array.isArray(lista)) return;
      var antes = {}; (pegar(base, col) || []).forEach(function (x) { if (x && x.id != null) antes[x.id] = semCarimbo(x); });
      lista.forEach(function (x) {
        if (!x || x.id == null) return;
        if (antes[x.id] !== semCarimbo(x)) { x._m = quando; mudou++; }
        delete antes[x.id];
      });
      Object.keys(antes).forEach(function (id) { (c.apagados[col] = c.apagados[col] || {})[id] = quando; mudou++; });
    });
    singulares(E).concat(singulares(base)).forEach(function (k) {
      if (JSON.stringify(pegar(E, k)) !== JSON.stringify(pegar(base, k))) { c.m[k] = quando; mudou++; }
    });
    // registro de uso (LGPD): só acrescenta
    return mudou;
  }

  // junta vários estados (o primeiro é o deste computador)
  function juntar(estados) {
    estados = estados.filter(Boolean);
    if (estados.length <= 1) return estados[0] || null;
    var r = JSON.parse(JSON.stringify(estados[0]));
    var c = { m: {}, apagados: {} };
    estados.forEach(function (e) {
      var ce = e._rede || {};
      Object.keys(ce.m || {}).forEach(function (k) { c.m[k] = maior(c.m[k], ce.m[k]); });
      Object.keys(ce.apagados || {}).forEach(function (col) {
        var d = c.apagados[col] = c.apagados[col] || {};
        Object.keys(ce.apagados[col]).forEach(function (id) { d[id] = maior(d[id], ce.apagados[col][id]); });
      });
    });
    // coleções: a versão mais nova de cada registro; a ordem segue o primeiro estado e acrescenta os novos
    COLECOES.forEach(function (col) {
      var melhor = {}, ordem = [];
      estados.forEach(function (e) {
        (pegar(e, col) || []).forEach(function (x) {
          if (!x || x.id == null) return;
          if (!(x.id in melhor)) ordem.push(x.id);
          if (!(x.id in melhor) || String(x._m || "") > String(melhor[x.id]._m || "")) melhor[x.id] = x;
        });
      });
      var lap = c.apagados[col] || {};
      var lista = ordem.filter(function (id) { return !(lap[id] && String(lap[id]) >= String(melhor[id]._m || "")); }).map(function (id) { return JSON.parse(JSON.stringify(melhor[id])); });
      if (lista.length || pegar(r, col) !== undefined) por(r, col, lista);
    });
    // valores inteiros: do estado com o carimbo mais novo para aquela chave
    var chaves = {}; estados.forEach(function (e) { singulares(e).forEach(function (k) { chaves[k] = 1; }); });
    Object.keys(chaves).forEach(function (k) {
      var venc = null, t = "";
      estados.forEach(function (e) { var v = pegar(e, k); if (v === undefined) return; var te = String(((e._rede || {}).m || {})[k] || ""); if (venc === null || te > t) { venc = e; t = te; } });
      if (venc) por(r, k, JSON.parse(JSON.stringify(pegar(venc, k))));
    });
    // LGPD: une os registros (sem repetir), mais novos primeiro, até 2.000
    var vistos = {}, lg = [];
    estados.forEach(function (e) { (e.lgpd || []).forEach(function (l) { var k = l.data + "|" + l.por + "|" + l.acao + "|" + l.detalhe; if (!vistos[k]) { vistos[k] = 1; lg.push(l); } }); });
    lg.sort(function (a, b) { return String(b.data).localeCompare(String(a.data)); });
    r.lgpd = lg.slice(0, 2000);
    // lápides muito antigas saem
    var limite = new Date(Date.now() - VIDA_LAPIDE).toISOString();
    Object.keys(c.apagados).forEach(function (col) { Object.keys(c.apagados[col]).forEach(function (id) { if (c.apagados[col][id] < limite) delete c.apagados[col][id]; }); });
    r._rede = c;
    return r;
  }

  // separa os carimbos por área (cada parte do cofre leva os carimbos dos seus dados)
  function carimbosDaArea(E, dono) {
    var c = E._rede || { m: {}, apagados: {} }, r = {};
    Object.keys(c.m || {}).forEach(function (k) { var a = dono[k.split(".")[0]] || "geral"; ((r[a] = r[a] || { m: {}, apagados: {} }).m)[k] = c.m[k]; });
    Object.keys(c.apagados || {}).forEach(function (col) { var a = dono[col.split(".")[0]] || "geral"; ((r[a] = r[a] || { m: {}, apagados: {} }).apagados)[col] = c.apagados[col]; });
    return r;
  }

  window.Rede = { COLECOES: COLECOES, carimbar: carimbar, juntar: juntar, carimbosDaArea: carimbosDaArea, pegar: pegar };
})();
