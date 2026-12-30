// Exibra Central WEB: guarda os arquivos do site para abrir rápido (os DADOS nunca ficam aqui: vêm do Google Drive)
var VERSAO = "exibra-central-1.2.1-20261230091229";
self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(VERSAO).then(function (c) { return c.addAll(["./", "./app.css", "./app.js", "./cofre.js", "./config.js", "./dados.js", "./docs.js", "./drive.js", "./img/app-192.png", "./img/app-512.png", "./img/app-maskable-512.png", "./img/cofre.png", "./img/mod-agenda.png", "./img/mod-aniversario.png", "./img/mod-artes.png", "./img/mod-atas.png", "./img/mod-config.png", "./img/mod-contatos.png", "./img/mod-culto.png", "./img/mod-discipulado.png", "./img/mod-documentos.png", "./img/mod-ebd.png", "./img/mod-escala.png", "./img/mod-financeiro.png", "./img/mod-membros.png", "./img/mod-painel.png", "./img/mod-patrimonio.png", "./img/mod-rede.png", "./img/mod-usuarios.png", "./img/mod-visitantes.png", "./img/vazio-membros.png", "./index.html", "./lib/LICENCAS.txt", "./lib/jszip.min.js", "./lib/pptxgen.bundle.js", "./lib/qrcode.js", "./lib/wsp.js", "./manifest.webmanifest", "./modulos2.js", "./rede-tela.js", "./rede.js", "./web.css"]); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (ks) { return Promise.all(ks.filter(function (k) { return k !== VERSAO; }).map(function (k) { return caches.delete(k); })); }).then(function () { return self.clients.claim(); }));
});
self.addEventListener("fetch", function (e) {
  var u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return;   // Google e Drive: sempre pela internet
  if (e.request.mode === "navigate") {   // a página: sempre a versão nova quando há internet
    e.respondWith(fetch(e.request).catch(function () { return caches.match("./", { ignoreSearch: true }); }));
    return;
  }
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(function (r) {
    var rede = fetch(e.request).then(function (resp) { if (resp.ok) { var cp = resp.clone(); caches.open(VERSAO).then(function (c) { c.put(e.request, cp); }); } return resp; });
    return r || rede;
  }));
});
