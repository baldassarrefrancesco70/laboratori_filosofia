/*
 * Portali «Lezioni interattive» e «Quiz»: parti comuni.
 *  - PIN del docente verificato con l'impronta SHA-256 di 'vico-lezioni:' + PIN (il PIN non è mai scritto in chiaro);
 *    lo sblocco vale per la scheda del browser (sessionStorage) ed è condiviso dai due portali.
 *  - anno scolastico e codice di sessione CLASSE + anno (es. 4D2627);
 *  - classi.json: classi come stringhe ("4A"); «etichette»: { "5D": "5ª" } cambia solo la scritta sul pulsante;
 *  - schermata di scelta: prima anno e disciplina, poi le schede compatte.
 * Nessun dato degli studenti passa di qui.
 */
(function () {
  'use strict';
  var CHIAVE_PIN = 'portale-lezioni:pin';
  var ANNI = ['prima', 'seconda', 'terza', 'quarta', 'quinta'];
  var ANNO_BREVE = { prima: '1ª', seconda: '2ª', terza: '3ª', quarta: '4ª', quinta: '5ª' };

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function leggiSS(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } }
  function scriviSS(k, v) { try { sessionStorage.setItem(k, v); } catch (e) { /* niente */ } }

  // anno scolastico: da settembre ad agosto → «2627» per il 2026/27
  function annoScolastico(d) {
    d = d || new Date();
    var a = d.getMonth() >= 8 ? d.getFullYear() : d.getFullYear() - 1;
    return String(a % 100).padStart(2, '0') + String((a + 1) % 100).padStart(2, '0');
  }
  var AS = annoScolastico();
  var AS_LEGGIBILE = '20' + AS.slice(0, 2) + '/' + AS.slice(2);
  function codiceSessione(codiceClasse) { return (codiceClasse + AS).toUpperCase().replace(/[^A-Z0-9]/g, ''); }

  // classi.json → { quarta: [{etichetta:'4A', codice:'4A'}], quinta: [{etichetta:'5ª', codice:'5D'}] }
  // Le classi restano stringhe ("5D"); «etichette»: { "5D": "5ª" } cambia solo la scritta sul pulsante.
  function classiNorm(json) {
    var out = {}, et = (json && json.etichette && typeof json.etichette === 'object') ? json.etichette : {};
    Object.keys(json || {}).forEach(function (k) {
      if (k.charAt(0) === '_' || k === 'etichette' || !Array.isArray(json[k])) return;
      out[k] = json[k].filter(function (c) { return typeof c === 'string' && c; })
        .map(function (c) { return { etichetta: String(et[c] || c), codice: c }; });
    });
    return out;
  }

  function impronta(testo) {
    return crypto.subtle.digest('SHA-256', new TextEncoder().encode(testo)).then(function (buf) {
      return Array.prototype.map.call(new Uint8Array(buf), function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
    });
  }

  // Mostra il PIN se la scheda non è già sbloccata; poi chiama poi().
  function pin(o) {
    if (leggiSS(CHIAVE_PIN) === '1') { o.poi(); return; }
    o.main.innerHTML = '<form class="pin"><p>PIN del docente</p><input type="password" inputmode="numeric" autocomplete="off" maxlength="12" aria-label="PIN">' +
      '<div class="err"></div><button class="p pieno" type="submit">Entra</button></form>';
    var f = o.main.querySelector('form'), i = f.querySelector('input');
    i.focus();
    f.onsubmit = function (e) {
      e.preventDefault();
      impronta('vico-lezioni:' + i.value).then(function (h) {
        if (h === o.hash) { scriviSS(CHIAVE_PIN, '1'); o.poi(); }
        else { f.querySelector('.err').textContent = 'PIN errato'; i.value = ''; i.focus(); }
      });
    };
  }

  function nomeMateria(m) { return m ? m.charAt(0).toUpperCase() + m.slice(1) : 'Altro'; }

  /*
   * Schermata di scelta.
   * o.contenitore  elemento in cui disegnare (la pagina può aggiungere altro sotto)
   * o.voci         [{ titolo, descrizione, materia, classe: 'quarta'|'quinta'… , … }]
   * o.classi       risultato di classiNorm
   * o.nome         ['lezione', 'lezioni'] o ['quiz', 'quiz']
   * o.chiave       chiave per ricordare la scelta nella scheda
   * o.pulsanti(voce, elencoClassi) → [{ testo, href, title }]
   * o.gruppi       (facoltativo) [{ titolo, nome, filtro(voce) }]: divide l'elenco in sezioni;
   *                il titolo del primo gruppo può mancare (resta «Disciplina · anno»).
   * o.apribili     (facoltativo) i gruppi con titolo sono chiusi e si aprono con un clic.
   */
  function scelta(o) {
    var voci = o.voci || [];
    var stato = {};
    try { stato = JSON.parse(leggiSS(o.chiave) || '{}') || {}; } catch (e) { stato = {}; }
    var anni = ANNI.filter(function (a) { return voci.some(function (v) { return v.classe === a; }); });
    if (voci.some(function (v) { return ANNI.indexOf(v.classe) < 0; })) anni.push('');
    var materie = Object.keys(voci.reduce(function (m, v) { m[v.materia || ''] = 1; return m; }, {})).sort();
    if (anni.indexOf(stato.anno) < 0) stato.anno = null;
    if (materie.indexOf(stato.materia) < 0) stato.materia = null;
    if (anni.length === 1) stato.anno = anni[0];
    if (materie.length === 1) stato.materia = materie[0];

    var box = el('div', 'po-scelta'), elenco = el('div', 'po-elenco');
    o.contenitore.appendChild(box); o.contenitore.appendChild(elenco);
    function conta(anno, materia) {
      return voci.filter(function (v) { return (anno == null || (v.classe || '') === anno) && (materia == null || (v.materia || '') === materia); }).length;
    }
    function gruppo(etichetta, valori, campo, testo, altro) {
      var g = el('div', 'po-gruppo', '<span class="po-et">' + esc(etichetta) + '</span>');
      var b = el('div', 'po-bottoni');
      valori.forEach(function (v) {
        var n = campo === 'anno' ? conta(v, altro) : conta(altro, v);
        var bt = el('button', '', esc(testo(v)) + '<small>(' + n + ')</small>');
        bt.type = 'button';
        bt.setAttribute('aria-pressed', stato[campo] === v ? 'true' : 'false');
        bt.disabled = n === 0;
        bt.onclick = function () { stato[campo] = v; scriviSS(o.chiave, JSON.stringify(stato)); disegna(); };
        b.appendChild(bt);
      });
      g.appendChild(b);
      return g;
    }
    function disegna() {
      box.innerHTML = '';
      box.appendChild(gruppo('Anno', anni, 'anno', function (a) { return a ? (ANNO_BREVE[a] || a) : '—'; }, stato.materia));
      box.appendChild(gruppo('Disciplina', materie, 'materia', nomeMateria, stato.anno));
      elenco.innerHTML = '';
      if (stato.anno == null || stato.materia == null) {
        elenco.appendChild(el('div', 'po-invito', 'Scegli l’anno e la disciplina.'));
        return;
      }
      var scelte = voci.filter(function (v) { return (v.classe || '') === stato.anno && (v.materia || '') === stato.materia; });
      var dove = nomeMateria(stato.materia) + ' · ' + (stato.anno ? (ANNO_BREVE[stato.anno] || stato.anno) : '—');
      function titolo(testo, nota) {
        elenco.appendChild(el('div', 'po-titolo', '<h2>' + esc(testo) + '</h2><span>' + esc(nota) + '</span>'));
      }
      function quante(n, nome) { return n + ' ' + (n === 1 ? nome[0] : nome[1]); }
      if (!scelte.length) {
        titolo(dove, quante(0, o.nome));
        elenco.appendChild(el('div', 'po-invito', 'Nessuna ' + esc(o.nome[0]) + ' per questa scelta.'));
        return;
      }
      (o.gruppi || [{}]).forEach(function (g) {
        var lista = g.filtro ? scelte.filter(g.filtro) : scelte;
        if (!lista.length) return;
        var dentro = elenco;
        if (g.titolo && o.apribili) dentro = tema(g.titolo, quante(lista.length, g.nome || o.nome));
        else if (g.titolo) titolo(g.titolo, dove + ' · ' + quante(lista.length, g.nome || o.nome));
        else titolo(dove, quante(lista.length, g.nome || o.nome));
        lista.forEach(function (v) { dentro.appendChild(scheda(v)); });
      });
    }
    // titolo apribile: resta aperto o chiuso finché la scheda del browser è aperta
    function tema(testo, nota) {
      var d = el('details', 'po-tema', '<summary class="po-titolo"><h2>' + esc(testo) + '</h2><span>' + esc(nota) + '</span></summary>');
      var chiave = stato.anno + '|' + stato.materia + '|' + testo;
      stato.aperti = stato.aperti || {};
      d.open = !!stato.aperti[chiave];
      d.addEventListener('toggle', function () {
        if (d.open) stato.aperti[chiave] = 1; else delete stato.aperti[chiave];
        scriviSS(o.chiave, JSON.stringify(stato));
      });
      elenco.appendChild(d);
      return d;
    }
    function scheda(v) {
      var r = el('div', 'po-voce');
      r.appendChild(el('div', '', '<div class="t">' + esc(v.titolo) + '</div><div class="d" title="' + esc(v.descrizione) + '">' + esc(v.descrizione) + '</div>'));
      var cl = el('div', 'classi');
      // portale:sezioni (facoltativo) limita i pulsanti ad alcune classi dell'anno, per esempio «4A»
      var elencoClassi = o.classi[v.classe] || [];
      if (Array.isArray(v.sezioni) && v.sezioni.length) elencoClassi = elencoClassi.filter(function (k) { return v.sezioni.indexOf(k.codice) >= 0; });
      var bottoni = o.pulsanti(v, elencoClassi);
      if (!bottoni.length) cl.innerHTML = '<span class="vuoto">Nessuna classe per «' + esc((v.sezioni && v.sezioni.length) ? v.sezioni.join(', ') : (v.classe || '?')) + '» in classi.json</span>';
      bottoni.forEach(function (p) {
        var a = el('a', '', esc(p.testo));
        a.href = p.href; a.target = '_blank'; a.rel = 'noopener';
        if (p.title) a.title = p.title;
        cl.appendChild(a);
      });
      r.appendChild(cl);
      return r;
    }
    disegna();
  }

  window.Portale = {
    esc: esc, el: el, leggiSS: leggiSS, scriviSS: scriviSS,
    annoScolastico: annoScolastico, AS: AS, AS_LEGGIBILE: AS_LEGGIBILE,
    codiceSessione: codiceSessione, classiNorm: classiNorm, impronta: impronta,
    pin: pin, scelta: scelta
  };
})();
