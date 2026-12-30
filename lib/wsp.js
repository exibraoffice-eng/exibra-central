// Exibra Office -> Worship Studio Pro (Exibra) no mesmo computador.
// Envia um pacote JSON para http://127.0.0.1:<porta>/api/exibra/receber (porta padrão 47800).
// Especificação completa: PONTE-WORSHIP-STUDIO.md
(function (window) {
  "use strict";
  var CHAVE = "exibra-wsp-porta";
  var W = window.ExibraWSP = {
    viaHost: null, // a Central e o Notas mandam pelo programa (C#); os plugins usam fetch direto
    porta: function () { var p = parseInt((window.localStorage && localStorage.getItem(CHAVE)) || "", 10); return p >= 1024 && p <= 65535 ? p : 47800; },
    definirPorta: function (p) { p = parseInt(p, 10); if (!(p >= 1024 && p <= 65535)) throw new Error("Porta inválida (use um número entre 1024 e 65535)."); localStorage.setItem(CHAVE, String(p)); },
    status: function () { return W.viaHost ? W.viaHost("wspStatus", { porta: W.porta() }) : chamar("GET", "status"); },
    enviar: function (pacote) {
      pacote = Object.assign({ versao: 1 }, pacote);
      return W.viaHost ? W.viaHost("wspEnviar", { porta: W.porta(), corpo: pacote }) : chamar("POST", "receber", pacote);
    },
    mensagemErro: function (e) {
      var m = (e && e.message) || String(e);
      if (/Failed to fetch|NetworkError|não está aberto/i.test(m)) return "O Worship Studio Pro não está aberto neste computador (ou a ponte com o Exibra Office está desligada nas configurações dele). Porta: " + W.porta() + ".";
      return m;
    }
  };
  function chamar(metodo, rota, corpo) {
    var ctl = window.AbortController ? new AbortController() : null, t = ctl && setTimeout(function () { ctl.abort(); }, 6000);
    return fetch("http://127.0.0.1:" + W.porta() + "/api/exibra/" + rota, {
      method: metodo, headers: corpo ? { "Content-Type": "application/json" } : {}, body: corpo ? JSON.stringify(corpo) : undefined, signal: ctl && ctl.signal
    }).then(function (r) {
      clearTimeout(t);
      return r.text().then(function (tx) {
        if (!r.ok) throw new Error("O Worship Studio respondeu " + r.status + (tx && tx.length < 200 ? ": " + tx : ""));
        try { return JSON.parse(tx); } catch (e) { return true; }
      });
    }, function (e) { clearTimeout(t); throw new Error(e && e.name === "AbortError" ? "O Worship Studio Pro não respondeu." : "Failed to fetch"); });
  }
})(window);
