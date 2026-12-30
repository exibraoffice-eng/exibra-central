// Exibra Central - modelo de dados e regras (sem interface)
(function () {
  "use strict";
  var D = {};

  D.novoId = function () { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); };
  D.hojeISO = function () { var d = new Date(); return D.iso(d); };
  D.iso = function (d) { return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
  D.deISO = function (s) { if (!s) return null; var p = String(s).split("-"); if (p.length < 3) return null; return new Date(+p[0], +p[1] - 1, +p[2]); };
  D.semAcento = function (s) { return String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(); };
  D.MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
  D.DIAS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
  D.DIAS_CURTO = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
  D.dataBR = function (s) { var d = D.deISO(s); return d ? String(d.getDate()).padStart(2, "0") + "/" + String(d.getMonth() + 1).padStart(2, "0") + "/" + d.getFullYear() : ""; };
  D.dataExtenso = function (s) { var d = typeof s === "string" ? D.deISO(s) : s; return d ? d.getDate() + " de " + D.MESES[d.getMonth()] + " de " + d.getFullYear() : ""; };
  D.idade = function (nasc, ref) {
    var n = D.deISO(nasc); if (!n) return null; var r = ref || new Date();
    var a = r.getFullYear() - n.getFullYear();
    if (r.getMonth() < n.getMonth() || (r.getMonth() === n.getMonth() && r.getDate() < n.getDate())) a--;
    return a;
  };
  D.primeiroNome = function (n) { return String(n || "").trim().split(/\s+/)[0] || ""; };
  D.nomeCurto = function (n) { var p = String(n || "").trim().split(/\s+/); return p.length > 1 ? p[0] + " " + p[p.length - 1] : p[0] || ""; };

  D.SITUACOES = { ativo: "Ativo", inativo: "Inativo", transferido: "Transferido", falecido: "Falecido" };
  D.CARGOS = ["Membro", "Cooperador(a)", "Diácono / Diaconisa", "Presbítero", "Evangelista", "Missionário(a)", "Pastor(a)", "Líder de ministério", "Professor(a) da EBD"];
  D.ORIGENS = { batismo: "Batismo nesta igreja", transferencia: "Carta de transferência", aclamacao: "Aclamação / reconciliação" };
  D.ETAPAS = [
    { id: "decisao", nome: "Decisão" }, { id: "curso", nome: "Curso de novos convertidos" },
    { id: "batismo", nome: "Batismo" }, { id: "integracao", nome: "Integração em ministério" }
  ];

  D.novoEstado = function (nomeIgreja, usuario) {
    return {
      versao: 1,
      igreja: { nome: nomeIgreja || "", sigla: "", cnpj: "", endereco: "", bairro: "", cidade: "", uf: "", cep: "", telefone: "", email: "",
        pastor: "", cargoPastor: "Pastor Presidente", secretario: "", cargoSecretario: "Secretário(a)", logo: "", corPrincipal: "#122655" },
      usuario: usuario || "",
      membros: [], visitantes: [],
      ministerios: [
        { id: D.novoId(), nome: "Louvor", funcoes: [{ id: D.novoId(), nome: "Ministro de louvor", qtd: 1 }, { id: D.novoId(), nome: "Vocal", qtd: 2 }, { id: D.novoId(), nome: "Instrumentista", qtd: 2 }] },
        { id: D.novoId(), nome: "Recepção", funcoes: [{ id: D.novoId(), nome: "Porta", qtd: 2 }] },
        { id: D.novoId(), nome: "Mídia", funcoes: [{ id: D.novoId(), nome: "Projeção", qtd: 1 }, { id: D.novoId(), nome: "Som", qtd: 1 }] }
      ],
      cultos: [
        { id: D.novoId(), dia: 0, hora: "09:00", nome: "Escola Bíblica" },
        { id: D.novoId(), dia: 0, hora: "18:00", nome: "Culto da família" },
        { id: D.novoId(), dia: 3, hora: "19:30", nome: "Culto de ensino" }
      ],
      escalas: {},
      ebd: { classes: [], chamadas: [] },
      discipulado: [],
      documentos: { seq: {}, registros: [] },
      atas: [],
      lgpd: [],
      financeiro: { lancamentos: [], fechamentos: [] },
      patrimonio: [],
      eventos: [],
      espacos: ["Templo", "Salão de festas", "Cozinha", "Sala da EBD", "Estacionamento"],
      programacoes: [],
      config: { bloqueioMin: 10, tourFeito: false }
    };
  };

  // completa campos que faltam (dados criados em versões antigas)
  D.migrar = function (e) {
    var n = D.novoEstado();
    for (var k in n) if (e[k] == null) e[k] = n[k];
    for (var k2 in n.igreja) if (e.igreja[k2] == null) e.igreja[k2] = n.igreja[k2];
    for (var k3 in n.config) if (e.config[k3] == null) e.config[k3] = n.config[k3];
    e.membros.forEach(function (m) {
      m.endereco = m.endereco || {}; m.ministerios = m.ministerios || [];
      m.disponibilidade = m.disponibilidade || { dias: [], indisponivel: [] };
      m.situacao = m.situacao || "ativo";
    });
    return e;
  };

  D.novoMembro = function () {
    return { id: D.novoId(), nome: "", sexo: "", nascimento: "", estadoCivil: "", documento: "", telefone: "", whatsapp: true, email: "",
      endereco: { rua: "", numero: "", complemento: "", bairro: "", cidade: "", uf: "", cep: "" },
      conversao: "", batismo: "", membroDesde: "", origem: "", igrejaAnterior: "", cargo: "Membro", ministerios: [],
      situacao: "ativo", foto: "", obs: "", consentimento: "", disponibilidade: { dias: [], indisponivel: [] },
      criadoEm: new Date().toISOString(), alteradoEm: "" };
  };

  D.ativos = function (e) { return e.membros.filter(function (m) { return m.situacao === "ativo"; }); };
  D.membro = function (e, id) { return e.membros.find(function (m) { return m.id === id; }) || null; };

  D.aniversariantes = function (e, mes) {
    return D.ativos(e).filter(function (m) { var d = D.deISO(m.nascimento); return d && d.getMonth() === mes; })
      .sort(function (a, b) { return D.deISO(a.nascimento).getDate() - D.deISO(b.nascimento).getDate(); });
  };

  D.enderecoTexto = function (end, comCep) {
    if (!end) return "";
    var l1 = [end.rua, end.numero].filter(Boolean).join(", ") + (end.complemento ? " – " + end.complemento : "");
    var l2 = [end.bairro, [end.cidade, end.uf].filter(Boolean).join("/")].filter(Boolean).join(" – ");
    return [l1, l2, comCep && end.cep ? "CEP " + end.cep : ""].filter(Boolean).join("\n");
  };

  // ---------------- numeração de documentos (sequência por tipo e ano)
  D.proximoNumero = function (e, tipo) {
    var ano = new Date().getFullYear(), ch = tipo + ":" + ano;
    e.documentos.seq[ch] = (e.documentos.seq[ch] || 0) + 1;
    return { num: e.documentos.seq[ch], ano: ano, texto: String(e.documentos.seq[ch]).padStart(3, "0") + "/" + ano };
  };
  D.registrarDocumento = function (e, tipo, nomeTipo, pessoa, numero) {
    e.documentos.registros.unshift({ id: D.novoId(), tipo: tipo, nomeTipo: nomeTipo, pessoa: pessoa, numero: numero,
      data: new Date().toISOString(), por: e.usuario || "" });
  };

  // ---------------- registro LGPD (quem acessou / exportou dados pessoais)
  D.registrarLgpd = function (e, acao, detalhe) {
    e.lgpd.unshift({ data: new Date().toISOString(), por: e.usuario || "", acao: acao, detalhe: detalhe || "" });
    if (e.lgpd.length > 2000) e.lgpd.length = 2000;
  };

  // ---------------- datas dos cultos de um mês
  D.datasDoMes = function (e, ano, mes) {
    var r = [], d = new Date(ano, mes, 1);
    while (d.getMonth() === mes) {
      e.cultos.forEach(function (c) { if (c.dia === d.getDay()) r.push({ data: D.iso(d), culto: c }); });
      d.setDate(d.getDate() + 1);
    }
    r.sort(function (a, b) { return (a.data + a.culto.hora).localeCompare(b.data + b.culto.hora); });
    return r;
  };

  // ---------------- escala automática
  // regras: só quem é do ministério; respeita dias disponíveis e datas indisponíveis;
  // ninguém em duas funções no mesmo dia; evita servir em cultos seguidos; distribui por quem serviu menos.
  D.gerarEscala = function (e, ano, mes) {
    var datas = D.datasDoMes(e, ano, mes), itens = [], contagem = {}, ultimoDia = {};
    var porDia = {};
    datas.forEach(function (dc, idx) {
      e.ministerios.forEach(function (min) {
        var candidatos = D.ativos(e).filter(function (m) { return m.ministerios.indexOf(min.id) >= 0; });
        min.funcoes.forEach(function (f) {
          for (var q = 0; q < (f.qtd || 1); q++) {
            var dia = D.deISO(dc.data).getDay();
            var ok = candidatos.filter(function (m) {
              var disp = m.disponibilidade || {};
              if (disp.dias && disp.dias.length && disp.dias.indexOf(dia) < 0) return false;
              if (disp.indisponivel && disp.indisponivel.indexOf(dc.data) >= 0) return false;
              if ((porDia[dc.data] || []).indexOf(m.id) >= 0) return false;
              if (m.funcoes && m.funcoes.length && m.funcoes.indexOf(f.id) < 0) return false;
              return true;
            });
            ok.sort(function (a, b) {
              var pa = (contagem[a.id] || 0) * 10 + (ultimoDia[a.id] === idx - 1 ? 25 : 0);
              var pb = (contagem[b.id] || 0) * 10 + (ultimoDia[b.id] === idx - 1 ? 25 : 0);
              return pa - pb || a.nome.localeCompare(b.nome);
            });
            var esc = ok[0] || null;
            itens.push({ data: dc.data, cultoId: dc.culto.id, ministerioId: min.id, funcaoId: f.id, membroId: esc ? esc.id : "" });
            if (esc) {
              contagem[esc.id] = (contagem[esc.id] || 0) + 1; ultimoDia[esc.id] = idx;
              (porDia[dc.data] = porDia[dc.data] || []).push(esc.id);
            }
          }
        });
      });
    });
    return { geradaEm: new Date().toISOString(), itens: itens };
  };

  // ---------------- EBD: alunos com 3 domingos seguidos de falta (nas últimas chamadas da classe)
  D.alertasEbd = function (e) {
    var r = [];
    e.ebd.classes.forEach(function (c) {
      var ch = e.ebd.chamadas.filter(function (x) { return x.classeId === c.id; }).sort(function (a, b) { return b.data.localeCompare(a.data); }).slice(0, 3);
      if (ch.length < 3) return;
      c.alunos.forEach(function (aid) {
        if (ch.every(function (x) { return x.presentes.indexOf(aid) < 0; })) {
          var m = D.membro(e, aid); r.push({ classe: c.nome, nome: m ? m.nome : "(aluno removido)", telefone: m ? m.telefone : "" });
        }
      });
    });
    return r;
  };

  D.frequenciaEbd = function (e, classeId, de, ate) {
    var ch = e.ebd.chamadas.filter(function (x) { return x.classeId === classeId && x.data >= de && x.data <= ate; });
    var c = e.ebd.classes.find(function (x) { return x.id === classeId; });
    if (!c) return { aulas: 0, alunos: [] };
    return {
      aulas: ch.length,
      alunos: c.alunos.map(function (aid) {
        var m = D.membro(e, aid), p = ch.filter(function (x) { return x.presentes.indexOf(aid) >= 0; }).length;
        return { nome: m ? m.nome : "(removido)", presencas: p, pct: ch.length ? Math.round(p * 100 / ch.length) : 0 };
      }).sort(function (a, b) { return a.nome.localeCompare(b.nome); })
    };
  };

  // ---------------- CSV (Excel em português usa ponto e vírgula)
  D.csvParse = function (texto) {
    texto = String(texto || "").replace(/^\uFEFF/, "");
    var sep = (texto.split("\n")[0].match(/;/g) || []).length >= (texto.split("\n")[0].match(/,/g) || []).length ? ";" : ",";
    var linhas = [], campo = "", linha = [], aspas = false;
    for (var i = 0; i < texto.length; i++) {
      var ch = texto[i];
      if (aspas) {
        if (ch === '"') { if (texto[i + 1] === '"') { campo += '"'; i++; } else aspas = false; }
        else campo += ch;
      } else if (ch === '"') aspas = true;
      else if (ch === sep) { linha.push(campo); campo = ""; }
      else if (ch === "\n" || ch === "\r") {
        if (ch === "\r" && texto[i + 1] === "\n") i++;
        linha.push(campo); campo = ""; if (linha.some(function (c) { return c.trim(); })) linhas.push(linha); linha = [];
      } else campo += ch;
    }
    linha.push(campo); if (linha.some(function (c) { return c.trim(); })) linhas.push(linha);
    return linhas;
  };
  D.csvGerar = function (cab, linhas) {
    function q(v) { v = v == null ? "" : String(v); return /[;"\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }
    return "\uFEFF" + [cab].concat(linhas).map(function (l) { return l.map(q).join(";"); }).join("\r\n");
  };

  // aceita 25/12/1990, 1990-12-25, 25-12-90
  D.lerData = function (s) {
    s = String(s || "").trim(); if (!s) return "";
    var m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/); if (m) return m[1] + "-" + m[2].padStart(2, "0") + "-" + m[3].padStart(2, "0");
    m = s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})$/);
    if (m) { var a = m[3].length === 2 ? (+m[3] > 30 ? "19" : "20") + m[3] : m[3]; return a + "-" + m[2].padStart(2, "0") + "-" + m[1].padStart(2, "0"); }
    return "";
  };

  // mapeia colunas da planilha pelo nome do cabeçalho
  D.CAMPOS_IMPORT = [
    { campo: "nome", nomes: ["nome", "nome completo", "membro"] },
    { campo: "nascimento", nomes: ["nascimento", "data de nascimento", "data nascimento", "aniversario", "aniversário", "dt nasc"] },
    { campo: "sexo", nomes: ["sexo", "genero", "gênero"] },
    { campo: "estadoCivil", nomes: ["estado civil", "estadocivil"] },
    { campo: "telefone", nomes: ["telefone", "celular", "whatsapp", "fone", "contato"] },
    { campo: "email", nomes: ["email", "e-mail"] },
    { campo: "end.rua", nomes: ["endereco", "endereço", "rua", "logradouro"] },
    { campo: "end.numero", nomes: ["numero", "número", "nº", "n"] },
    { campo: "end.bairro", nomes: ["bairro"] },
    { campo: "end.cidade", nomes: ["cidade", "municipio", "município"] },
    { campo: "end.uf", nomes: ["uf", "estado"] },
    { campo: "end.cep", nomes: ["cep"] },
    { campo: "batismo", nomes: ["batismo", "data de batismo", "data batismo"] },
    { campo: "membroDesde", nomes: ["membro desde", "admissao", "admissão", "data de admissao"] },
    { campo: "cargo", nomes: ["cargo", "funcao", "função"] },
    { campo: "obs", nomes: ["obs", "observacao", "observação", "observacoes"] }
  ];
  D.importarCsv = function (e, texto) {
    var l = D.csvParse(texto); if (l.length < 2) return { novos: 0, ignorados: 0, colunas: [] };
    var cab = l[0].map(function (c) { return D.semAcento(c).trim(); }), mapa = {};
    D.CAMPOS_IMPORT.forEach(function (ci) {
      var i = cab.findIndex(function (c) { return ci.nomes.map(D.semAcento).indexOf(c) >= 0; });
      if (i >= 0) mapa[ci.campo] = i;
    });
    if (mapa.nome == null) throw new Error("Não achei a coluna \"Nome\" na primeira linha da planilha.");
    var existentes = {}; e.membros.forEach(function (m) { existentes[D.semAcento(m.nome)] = true; });
    var novos = 0, ign = 0;
    l.slice(1).forEach(function (row) {
      var nome = (row[mapa.nome] || "").trim(); if (!nome || existentes[D.semAcento(nome)]) { ign++; return; }
      var m = D.novoMembro(); m.nome = nome;
      Object.keys(mapa).forEach(function (k) {
        var v = (row[mapa[k]] || "").trim(); if (!v || k === "nome") return;
        if (k.indexOf("end.") === 0) m.endereco[k.slice(4)] = v;
        else if (["nascimento", "batismo", "membroDesde"].indexOf(k) >= 0) m[k] = D.lerData(v);
        else m[k] = v;
      });
      e.membros.push(m); existentes[D.semAcento(nome)] = true; novos++;
    });
    return { novos: novos, ignorados: ign, colunas: Object.keys(mapa) };
  };

  // ---------------- vCard 3.0 (importa no celular / WhatsApp)
  D.vcard = function (lista, igreja) {
    return lista.map(function (m) {
      var tel = String(m.telefone || "").replace(/[^\d+]/g, "");
      if (tel && tel[0] !== "+" && tel.length >= 10) tel = "+55" + tel;
      var p = String(m.nome).trim().split(/\s+/), sob = p.length > 1 ? p.slice(1).join(" ") : "";
      return ["BEGIN:VCARD", "VERSION:3.0", "N:" + sob + ";" + p[0] + ";;;", "FN:" + m.nome,
        tel ? "TEL;TYPE=CELL:" + tel : "", m.email ? "EMAIL:" + m.email : "",
        igreja ? "ORG:" + igreja : "", m.nascimento ? "BDAY:" + m.nascimento : "", "END:VCARD"].filter(Boolean).join("\r\n");
    }).join("\r\n");
  };

  window.D = D;
})();
