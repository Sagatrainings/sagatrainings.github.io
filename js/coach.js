/* Saga Trainings — application coach */
(function () {
  'use strict';
  var S = window.Saga, E = S.esc;
  var root = document.getElementById('app');
  var st = { token: null, clients: [], view: 'liste', tab: 'clients', ct: null, pid: null, cid: null, wk: null, day: null, ex: null, adj: null };
  try { st.token = localStorage.getItem('saga_coach'); } catch (e) {}

  var I = {
    chev: '<path d="M9 6l6 6-6 6"/>', back: '<path d="M15 6l-6 6 6 6"/>', down: '<path d="M6 9l6 6 6-6"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>',
    thumb: '<path d="M7 10v11H4V10z"/><path d="M7 10l4-7a2 2 0 0 1 3 2l-1 5h6a2 2 0 0 1 2 2.3l-1.4 7A2 2 0 0 1 17.6 21H7"/>',
    reload: '<path d="M20 12a8 8 0 1 1-3-6.2"/><path d="M20 4v4h-4"/>'
  };
  function ic(n, s, c, w) { return '<svg width="' + (s || 20) + '" height="' + (s || 20) + '" viewBox="0 0 24 24" fill="none" stroke="' + (c || 'currentColor') + '" stroke-width="' + (w || 2) + '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + I[n] + '</svg>'; }
  function toast(msg) { var t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; document.body.appendChild(t); setTimeout(function () { t.remove(); }, 2400); }
  function loader(txt) { root.innerHTML = '<div class="loader"><div class="spin"></div>' + (txt || '') + '</div>'; }

  /* ---------- Connexion ---------- */
  function start() {
    if (st.token) return load();
    loader();
    S.api('coach.status').then(function (s) { vLogin(!s.motDePasseDefini); }).catch(function () { vErreur(); });
  }
  function vErreur() { root.innerHTML = '<div class="loader"><div class="h2">Connexion impossible</div><button class="btn" style="max-width:240px" data-act="retry">RÉESSAYER</button></div>'; }
  function vLogin(creation) {
    root.innerHTML = '<main class="screen" style="justify-content:center;min-height:100vh;padding-bottom:40px"><img src="/img/logo.png" alt="Saga Trainings" style="width:220px;align-self:center;margin-bottom:10px">' +
      '<span class="h1" style="text-align:center">Espace coach</span>' +
      (creation ? '<span class="soft" style="text-align:center;font-size:13px">Première connexion : choisis ton mot de passe (8 caractères minimum). Il reste sur ton compte Google, personne d\'autre ne le voit.</span>' : '') +
      '<input class="field" id="pw" type="password" autocomplete="' + (creation ? 'new-password' : 'current-password') + '" placeholder="Mot de passe" style="text-align:left;padding:0 14px;height:50px">' +
      (creation ? '<input class="field" id="pw2" type="password" autocomplete="new-password" placeholder="Confirme le mot de passe" style="text-align:left;padding:0 14px;height:50px">' : '') +
      '<button class="btn" data-act="' + (creation ? 'create' : 'login') + '">' + (creation ? 'CRÉER MON MOT DE PASSE' : 'ENTRER') + '</button></main>';
    var pw = document.getElementById('pw'); if (pw) pw.focus();
  }

  function lireCache() { try { return JSON.parse(localStorage.getItem('saga_coach_cache') || 'null'); } catch (e) { return null; } }
  function appliquer(list) { st.clients = list.map(function (d) { var m = S.model(d); m.p = S.progression(m); return m; }); }
  /* Contacts (prospects, leads) : chargés à part, pour ne pas dépendre de la version du script. */
  function loadContacts() {
    if (!st.ct) { try { st.ct = JSON.parse(localStorage.getItem('saga_coach_ct') || 'null'); } catch (e) {} }
    return S.api('coach.contacts', { token: st.token }).then(function (d) {
      try { localStorage.setItem('saga_coach_ct', JSON.stringify(d)); } catch (e) {}
      if ((st.pending || 0) > 0) return;
      var a = document.activeElement;
      if (st.ct && a && /INPUT|TEXTAREA/.test(a.tagName)) return;
      st.ct = d; st.ctErr = null; render();
      var nv = (d.agenda && d.agenda.nouveaux) || [];
      if (nv.length) toast(nv.length === 1 ? nv[0] + ' : ajout depuis ton agenda' : nv.length + ' prospects ajoutés depuis ton agenda');
    }).catch(function (e) { st.ctErr = String(e.message || e); if (!st.ct) render(); });
  }
  function load(silent) {
    loadContacts();
    var premier = !st.clients.length;
    if (!silent) {
      var c = lireCache();
      if (c) { appliquer(c); render(); premier = false; } else loader('Chargement de tes clients…');
    }
    var seq = st.wseq || 0;
    return S.api('coach.load', { token: st.token }).then(function (list) {
      try { localStorage.setItem('saga_coach_cache', JSON.stringify(list)); } catch (e) {}
      if ((st.pending || 0) > 0 || (st.wseq || 0) !== seq) { setTimeout(function () { load(true); }, 1500); return; }
      var a = document.activeElement;
      if (!premier && (st.adj || (a && /INPUT|TEXTAREA/.test(a.tagName)))) { setTimeout(function () { load(true); }, 3000); return; }
      appliquer(list);
      render();
    }).catch(function (e) {
      if (String(e.message).indexOf('session') >= 0) { st.token = null; st.clients = []; try { localStorage.removeItem('saga_coach'); localStorage.removeItem('saga_coach_cache'); } catch (x) {} start(); }
      else vErreur();
    });
  }

  /* ---------- Calculs coach ---------- */
  /* Les notes des clients s'affichent dans le programme, sans alerte ni pastille rouge (choix de Geoffrey, 29/12/2026). */
  function nonLus() { return []; }
  function suivi(m) {
    var t = S.today(), cur = S.semaineCourante(m, t);
    if (S.daysBetween(m.debut, t) < 0) return { retard: 0, adh: null, sem: null, prev: null };
    return { retard: S.enRetard(m, t).length, adh: S.adherenceTotale(m, t), sem: S.adherenceDue(m, cur, t), prev: S.adherenceDue(m, cur - 1, t) };
  }
  var couleurAdh = S.couleurAdh;
  /* ---------- Mini-grille de la semaine (même lecture que l'onglet Suivi du client) ----------
     detail = une ligne par repas et par habitude (fiche client) ; sinon 3 lignes : séances, repas, habitudes (liste). */
  var HABC = ['#3F8FE0', '#6FB0F2', '#A6D2FA'], C_RE = '#3DBE7A';
  function miniGrille(m, n, t, detail) {
    var lun = S.lundi(m, n), isoT = S.iso(t), jours = [], j;
    for (j = 0; j < 7; j++) { var d = S.addDays(lun, j); jours.push({ d: d, iso: S.iso(d), passe: d < t, futur: d > t }); }
    var du = S.duSemaine(m, n, t), ss = S.seancesSemaine(m, n), libres = 0, parJour = {};
    ss.forEach(function (s) {
      var d = S.datePrevue(m, s), iso = d ? S.iso(d) : '';
      if (!jours.some(function (x) { return x.iso === iso; })) { iso = S.faite(m, s) ? String((m.retSe[s.id] || {}).date || '').slice(0, 10) : ''; }
      if (!jours.some(function (x) { return x.iso === iso; })) { if (!S.faite(m, s)) libres++; return; }
      (parJour[iso] = parJour[iso] || []).push(s);
    });
    function ligne(label, f, cell) {
      return '<span class="mglab">' + E(label) + '</span>' + jours.map(cell).join('') + '<span class="mgtot">' + (f.dus ? f.faits + '/' + f.dus : '–') + '</span>';
    }
    /* Part remplie d'une case : k faits sur q. Le jour même, ce qui n'est pas coché n'est pas encore raté. */
    function part(x, k, q, col) {
      if (x.futur) return '<span class="mgc fut"></span>';
      return '<span class="mgc' + (x.passe && !k ? ' ko' : '') + '"' + (k ? ' style="border-color:' + col + ';background:linear-gradient(to top,' + col + ' ' + Math.round(k / q * 100) + '%,' + (x.passe ? 'var(--slate)' : 'transparent') + ' 0)"' : '') + '></span>';
    }
    var h = '<span></span>' + jours.map(function (x) { return '<span class="mgj' + (x.iso === isoT ? ' auj' : '') + '">' + S.jourCourt(x.d).charAt(0) + (detail ? ' ' + x.d.getDate() : '') + '</span>'; }).join('') + '<span></span>';
    h += ligne('Séances', du.seances, function (x) {
      var l = parJour[x.iso] || [];
      if (!l.length) return '<span class="mgvide"></span>';
      return '<span class="mgse">' + l.map(function (s) { return '<i class="' + (S.faite(m, s) ? 'ok' : x.passe ? 'ko' : 'fut') + '"></i>'; }).join('') + '</span>';
    });
    if (!m.sansRepas) {
      var courts = S.repasCourts(m);
      if (detail) m.repasNoms.forEach(function (nom, i) {
        var f = { faits: 0, dus: 0 }; jours.forEach(function (x) { var ok = m.repas[x.iso + '#' + (i + 1)] === 'ok'; if (!x.futur && (x.passe || ok)) { f.dus++; if (ok) f.faits++; } });
        h += ligne(courts[i], f, function (x) { return part(x, m.repas[x.iso + '#' + (i + 1)] === 'ok' ? 1 : 0, 1, C_RE); });
      });
      else h += ligne('Repas', du.repas, function (x) { var k = 0; for (var r = 1; r <= m.nRepas; r++) if (m.repas[x.iso + '#' + r] === 'ok') k++; return part(x, k, m.nRepas, C_RE); });
    }
    if (m.habActives.length) {
      if (detail) m.habActives.forEach(function (b, i) { h += ligne(b.label, du.habitudes[i], function (x) { return part(x, m.hab[x.iso + '#' + b.n] ? 1 : 0, 1, HABC[i] || HABC[0]); }); });
      else h += ligne('Habitudes', du.habitudes.reduce(function (a, b) { return { faits: a.faits + b.faits, dus: a.dus + b.dus }; }, { faits: 0, dus: 0 }), function (x) {
        return part(x, m.habActives.filter(function (b) { return m.hab[x.iso + '#' + b.n]; }).length, m.habActives.length, HABC[0]);
      });
    }
    return '<div class="mg' + (detail ? ' det' : '') + '">' + h + '</div>' + (libres ? '<span class="muted" style="font-size:11px">' + libres + ' séance' + (libres > 1 ? 's' : '') + (t >= S.addDays(lun, 7) ? ' jamais placée' : ' pas encore placée') + (libres > 1 ? 's' : '') + '</span>' : '');
  }
  function client() { return st.clients.filter(function (c) { return c.c.id === st.cid; })[0]; }
  function exById(m, id) { return m.raw.exercices.filter(function (e) { return e.id === id; })[0]; }
  function seanceById(m, id) { return m.seances.filter(function (s) { return s.id === id; })[0]; }
  function msgSemaine(m, x) {
    if (x.type_cible === 'exercice') { var e = exById(m, x.cible_id); var s = e && seanceById(m, e.seance_id); return s ? +s.semaine : null; }
    if (x.type_cible === 'repas') return S.semaineDe(m, S.parse(String(x.cible_id).split('#')[0]));
    return null;
  }


  /* ---------- Sagas et bilans ---------- */
  var MOISC = ['janv', 'févr', 'mars', 'avr', 'mai', 'juin', 'juil', 'août', 'sept', 'oct', 'nov', 'déc'];
  function sagaInfo(m, t) {
    var avant = S.daysBetween(m.debut, t) < 0, w = S.semaineDe(m, t);
    var n = avant ? 1 : Math.ceil(w / 16);
    var start = S.addDays(m.debut, (n - 1) * 112), end = S.addDays(start, 111);
    return { n: n, avant: avant, sem: avant ? 0 : ((w - 1) % 16) + 1, start: start, end: end, bilans: [
      { k: 'Bilan de départ', note: n > 1 ? 'Le bilan final de la saga ' + (n - 1) : 'Lundi de la semaine 1', when: n > 1 ? S.addDays(start, -7) : start },
      { k: 'Bilan mi-parcours', note: 'Lundi de la semaine 9', when: S.addDays(start, 56) },
      { k: 'Bilan final', note: 'Lundi de la semaine 16', when: S.addDays(start, 105) }
    ] };
  }
  function dans(n) { if (n === 0) return 'Aujourd\'hui'; if (n === 1) return 'Demain'; if (n < 14) return 'Dans ' + n + ' jours'; return 'Dans ' + Math.round(n / 7) + ' semaines'; }
  function losange(left, passe, prochain) {
    return '<span style="position:absolute;top:19px;width:12px;height:12px;margin-left:-6px;transform:rotate(45deg);box-sizing:border-box;border-radius:2px;left:' + left + '%;' +
      (passe ? 'background:#fff' : prochain ? 'background:var(--red)' : 'background:var(--card);border:2px solid var(--red)') + '"></span>';
  }
  function moisLabels(a, b, pos) {
    var out = '', x = new Date(a.getFullYear(), a.getMonth() + 1, 1);
    while (x < b) { out += '<span style="position:absolute;top:0;font-size:10px;color:var(--grey);text-transform:uppercase;letter-spacing:.5px;left:' + pos(x) + '%">' + MOISC[x.getMonth()] + '</span>'; x = new Date(x.getFullYear(), x.getMonth() + 1, 1); }
    return out;
  }
  /* Bilan à préparer : cette semaine ou la semaine prochaine (30/12/2026). Avant, rien en rouge. */
  function bilanProche(d, t) { return S.daysBetween(S.addDays(t, -((t.getDay() + 6) % 7)), d) < 14; }
  function blocSaga(m, t) {
    var g = sagaInfo(m, t), span = S.daysBetween(g.start, g.end);
    function pos(x) { return Math.max(0, Math.min(100, S.daysBetween(g.start, x) / span * 100)); }
    var next = -1; g.bilans.forEach(function (b, i) { if (next < 0 && b.when >= t) next = i; });
    var mid = S.addDays(g.start, (g.sem - 1) * 7 + 3);
    var tick = g.avant ? '' : '<span style="position:absolute;top:0;font-size:10px;font-weight:700;margin-left:-9px;left:' + pos(mid) + '%">S' + g.sem + '</span>' +
      '<span style="position:absolute;top:13px;height:24px;width:2px;margin-left:-1px;background:#fff;border-radius:1px;left:' + pos(mid) + '%"></span>';
    var reste = g.avant ? 16 : 16 - g.sem;
    var rows = g.bilans.map(function (b, i) {
      var n = S.daysBetween(t, b.when), passe = n < 0, prochain = i === next && bilanProche(b.when, t), rec0 = m.bilans[S.iso(b.when)], rec = rec0 && (rec0.tests || rec0.reponses) ? rec0 : null, bsf = !rec && i === 0 && g.n === 1 && santeDe(m), nomB = i === 0 && g.n === 1 ? 'Bilan santé (départ)' : b.k, afaire = !rec && n <= 2;
      return '<div class="col" style="background:var(--bg);border-radius:12px;padding:10px 12px;gap:10px;border:2px solid ' + (afaire || (prochain && !rec) ? 'var(--red)' : 'transparent') + '"><div class="row" style="gap:12px">' +
        '<span style="width:12px;height:12px;flex-shrink:0;transform:rotate(45deg);box-sizing:border-box;border-radius:2px;' + (rec || passe ? 'background:#fff' : prochain ? 'background:var(--red)' : 'border:2px solid var(--grey)') + '"></span>' +
        '<span class="col" style="gap:2px;flex:1;min-width:0"><span style="font-size:13px;font-weight:700">' + nomB + '</span><span style="font-size:12px;color:var(--soft)">' + S.jourCourt(b.when).toLowerCase() + '. ' + S.dateCourte(b.when) + ' · ' + E(b.note) + '</span></span>' +
        '<span style="font-size:11px;font-weight:700;border-radius:20px;padding:5px 10px;white-space:nowrap;' + (rec ? 'background:var(--line);color:var(--soft)' : passe ? 'background:var(--red);color:#fff' : prochain ? 'background:var(--red);color:#fff' : 'color:var(--soft);border:1px solid var(--edge)') + '">' + (rec ? 'Fait' : bsf ? 'Max à ajouter' : passe ? 'À faire' : dans(n)) + '</span></div>' +
        (rec || n <= 2 ? '<a href="#" data-act="' + (rec ? 'bilans' : 'bilan') + '" data-v="' + (rec ? g.n : S.iso(b.when)) + '" data-s="' + g.n + '" data-t="' + E(b.k) + '" style="height:40px;border-radius:12px;font-size:12px;font-weight:700;display:flex;align-items:center;justify-content:center;gap:6px;' + (rec ? 'background:var(--line);color:var(--soft)' : 'background:var(--red);color:#fff') + '">' + (rec ? 'Voir les bilans' : bsf ? 'Ajouter ses max' : 'Faire le bilan') + ic('chev', 16, rec ? 'var(--soft)' : '#fff', 2.4) + '</a>' : '') + '</div>';
    }).join('');
    return '<div class="card" style="gap:14px">' +
      '<div class="between" style="align-items:flex-start;gap:10px"><div class="col" style="gap:3px"><span class="over">Saga ' + g.n + '</span><span style="font-size:14px;font-weight:600">Du ' + S.jourCourt(g.start).toLowerCase() + '. ' + S.dateCourte(g.start) + ' au ' + S.jourCourt(g.end).toLowerCase() + '. ' + S.dateCourte(g.end) + '</span></div>' +
      '<div class="col" style="align-items:flex-end;gap:1px;flex-shrink:0"><span class="h1" style="font-size:26px;line-height:1">' + reste + '</span><span style="font-size:11px;color:var(--soft);white-space:nowrap">semaine' + (reste > 1 ? 's' : '') + ' restante' + (reste > 1 ? 's' : '') + '</span></div></div>' +
      '<div class="col" style="gap:4px"><div style="position:relative;height:14px">' + moisLabels(g.start, g.end, pos) + '</div>' +
      '<div style="position:relative;height:40px;margin:0 6px">' + tick +
      '<span style="position:absolute;top:19px;left:0;right:0;height:12px;border-radius:6px;background:var(--edge)"></span>' +
      '<span style="position:absolute;top:19px;left:0;height:12px;border-radius:6px;background:var(--red);opacity:.55;width:' + pos(t) + '%"></span>' +
      g.bilans.map(function (b, i) { return losange(pos(b.when), b.when < t, i === next && bilanProche(b.when, t)); }).join('') + '</div>' +
      '<div class="between" style="font-size:10px;color:var(--grey)"><span>S1</span><span>S16</span></div></div>' +
      '<div class="col" style="gap:8px">' + rows + '</div></div>';
  }
  function vCalendrier() {
    var t = S.today(), w0 = S.addDays(t, -42 - ((t.getDay() + 6) % 7)), w1 = S.addDays(w0, 168), span = 168, all = [];
    function pos(x) { return Math.max(0, Math.min(100, S.daysBetween(w0, x) / span * 100)); }
    var lanes = st.clients.slice().sort(function (a, b) { return a.c.prenom.localeCompare(b.c.prenom); }).map(function (m) {
      var g = sagaInfo(m, t);
      var marks = g.bilans.map(function (b) {
        if (b.when >= t) all.push({ m: m, k: b.k, when: b.when });
        return (b.when < w0 || b.when > w1) ? '' : losange(pos(b.when), b.when < t, false);
      }).join('');
      var a = pos(g.start), z = pos(g.end), f = Math.max(a, pos(t));
      return '<a href="#" data-act="open" data-id="' + E(m.c.id) + '" class="row" style="gap:8px;min-height:40px">' +
        '<span class="col" style="width:62px;flex-shrink:0;gap:1px"><span style="font-size:13px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + E(m.c.prenom) + '</span><span style="font-size:10px;color:var(--grey)">Saga ' + g.n + '</span></span>' +
        '<span style="position:relative;flex:1;height:40px;display:block">' +
        '<span style="position:absolute;top:4px;bottom:4px;width:2px;background:#fff;opacity:.7;left:' + pos(t) + '%"></span>' +
        '<span style="position:absolute;top:19px;height:12px;border-radius:6px;background:var(--edge);left:' + a + '%;width:' + (z - a) + '%"></span>' +
        '<span style="position:absolute;top:19px;height:12px;border-radius:6px;background:var(--red);opacity:.55;left:' + a + '%;width:' + (f - a) + '%"></span>' + marks + '</span></a>';
    }).join('');
    all.sort(function (x, y) { return x.when - y.when; });
    var up = all.slice(0, 6).map(function (b) {
      var n = S.daysBetween(t, b.when);
      return '<a href="#" data-act="open" data-id="' + E(b.m.c.id) + '" class="card" style="flex-direction:row;align-items:center;padding:10px 12px;gap:12px;min-height:48px;border:2px solid ' + (bilanProche(b.when, t) ? 'var(--red)' : 'transparent') + '">' +
        '<span class="col" style="width:44px;align-items:center;flex-shrink:0"><span class="h1" style="font-size:20px;line-height:1">' + b.when.getDate() + '</span><span style="font-size:10px;color:var(--soft);text-transform:uppercase;letter-spacing:1px">' + MOISC[b.when.getMonth()] + '</span></span>' +
        '<span class="col" style="gap:2px;flex:1;min-width:0"><span style="font-size:14px;font-weight:700">' + E(nomComplet(b.m.c)) + '</span><span style="font-size:12px;color:var(--soft)">' + b.k + '</span></span>' +
        '<span style="font-size:11px;color:var(--soft);white-space:nowrap">' + dans(n) + '</span></a>';
    }).join('') || '<div class="empty">Aucun bilan à venir.</div>';
    return '<span class="h3" style="font-size:17px">PROCHAINS BILANS</span><div class="col" style="gap:6px">' + up + '</div>' +
      '<span class="h3" style="font-size:17px;margin-top:4px">LES SAGAS EN COURS</span>' +
      '<div class="card" style="gap:6px;padding:12px">' +
      '<div class="row" style="gap:8px"><span style="width:62px;flex-shrink:0"></span><span style="position:relative;flex:1;height:14px;display:block">' + moisLabels(w0, w1, pos) + '</span></div>' + lanes +
      '<div class="row" style="gap:12px;font-size:11px;color:var(--soft);flex-wrap:wrap;padding-left:70px">' +
      '<span class="row" style="gap:5px"><span style="width:9px;height:9px;transform:rotate(45deg);background:#fff"></span>Bilan passé</span>' +
      '<span class="row" style="gap:5px"><span style="width:9px;height:9px;transform:rotate(45deg);border:2px solid var(--red);box-sizing:border-box"></span>Bilan à venir</span>' +
      '<span class="row" style="gap:5px"><span style="width:2px;height:12px;background:#fff"></span>Aujourd\'hui</span></div></div>';
  }

  /* ---------- Rendu ---------- */
  function render() {
    var key = st.view + '|' + st.tab + '|' + (st.cid || '') + '|' + (st.pid || ''), sk = st.adj ? st.adj.msgId : '';
    var fermeVolet = !sk && st.lastSheet && key === st.lastKey;
    root.classList.toggle('static', key === st.lastKey);
    root.classList.toggle('sheetstatic', !!sk && sk === st.lastSheet);
    st.lastKey = key; st.lastSheet = sk;
    var html;
    if (st.view === 'bilan') html = vBilan();
    else if (st.view === 'contact') html = vContact();
    else if (st.view === 'cform') html = vContactForm();
    else if (st.view === 'bsante') html = vBilanSante();
    else if (st.view === 'inscription') { if (st.ins) lireIns(); html = vInscription(); }
    else if (st.view === 'inscrit') html = vInscrit();
    else if (st.view === 'edit') { if (st.se && !st.seFrais) lireSE(); st.seFrais = false; html = vEdit(); }
    else if (st.view === 'bilans') html = vBilans();
    else if (st.view === 'fiche') html = vFiche() + (st.adj ? vAdj() : '');
    else html = vListe();
    var prof = { fiche: 1, contact: 1, bilan: 2, bilans: 2, bsante: 2, cform: 2, inscription: 2, inscrit: 1, edit: 2 };
    var pos = { key: key, lvl: prof[st.view] || 0, idx: ['prospects', 'leads', 'clients', 'calendrier'].indexOf(st.tab) };
    var avant = st.lastPos; st.lastPos = pos;
    var vue = st.view;
    S.fermerPuis(root, fermeVolet, function () { S.anime(root, avant, pos, function () {
      root.innerHTML = html;
      if (vue === 'fiche') { var sel = root.querySelector('[data-act=wk][data-v="' + st.wk + '"]'); if (sel && sel.scrollIntoView) sel.scrollIntoView({ inline: 'center', block: 'nearest' }); }
    }); });
    histo();
  }

  S.swipeRetour(root, function () { return st.lastPos && st.lastPos.lvl > 0 && !st.adj; }, function () {
    if (histo.profondeur() > 0) { history.back(); return; }
    st.view = { bilan: st.bdRetour || 'fiche', bilans: 'fiche', bsante: 'contact', inscription: 'contact', edit: 'fiche', cform: st.cf && st.cf.id ? 'contact' : 'liste' }[st.view] || 'liste';
    window.scrollTo(0, 0); render();
  });
  var histo = S.historique({
    key: function () { return st.view + '|' + st.tab + '|' + (st.cid || '') + '|' + (st.pid || '') + '|' + (st.adj ? st.adj.msgId : '') + '|' + (st.view === 'bilan' && st.bd ? st.bd.date : '') + (st.view === 'bilans' ? st.cmpSaga : ''); },
    snap: function () { return { view: st.view, tab: st.tab, cid: st.cid, pid: st.pid, adj: st.adj, bd: st.bd, cmpSaga: st.cmpSaga, cf: st.cf, bs: st.bs }; },
    restore: function (s) {
      if (s.view !== st.view || s.cid !== st.cid) window.scrollTo(0, 0);
      if (s.view === 'fiche' && s.cid !== st.cid) { st.wk = null; st.day = null; st.ex = null; }
      st.view = s.view; st.tab = s.tab; st.cid = s.cid; st.pid = s.pid; st.adj = s.adj; if (s.cf) st.cf = s.cf; if (s.bs) st.bs = s.bs; if (s.bd) st.bd = s.bd; if (s.cmpSaga) st.cmpSaga = s.cmpSaga;
      render();
    }
  });

  /* Grands bilans (fiche de bilan du 06/12/2026) : formulaire au format téléphone, puis vue des 3 bilans d'une saga */
  function lienSur(u) { return /^https?:\/\//i.test(String(u || '')) ? String(u) : ''; }
  function sagaDeDate(m, iso) { return Math.max(1, Math.ceil(S.semaineDe(m, S.parse(iso)) / 16)); }
  function bilansDeSaga(m, saga) {
    return S.bilansSaga(m, saga).map(function (b, i) { return { t: ['Départ', 'Mi-parcours', 'Final'][i], titre: b.t, iso: b.iso, d: b.d, b: avecSante(m, b.iso, S.lireBilan(m.bilans[b.iso])) }; });
  }
  /* Le bilan santé gratuit sert de bilan de départ : on retrouve la fiche contact du client par son numéro. */
  function numero(x) { var d = String(x || '').replace(/\D/g, ''); return d.length >= 9 ? d.slice(-9) : ''; }
  function santeDe(m) {
    var n = numero(m.c.whatsapp); if (!n) return null;
    var c = contacts().filter(function (x) { return x.bilan && numero(x.telephone) === n; })[0]; if (!c) return null;
    try { return { c: c, r: JSON.parse(c.bilan) || {} }; } catch (e) { return null; }
  }
  function estDepart(m, iso) { return iso === S.iso(m.debut); }
  function avecSante(m, iso, b) { var s = b && estDepart(m, iso) && santeDe(m); if (s) b.r = Object.assign({}, b.r, s.r); return b; }
  /* Vers l'appli client : seulement l'objectif et les 5 notes. Les commentaires et la santé restent côté coach. */
  function reponsesClient(r) {
    var o = {}; if (r.objectif && r.objectif.t) o.objectif = { t: r.objectif.t };
    S.COMMUNS.forEach(function (k) { if (r[k] && r[k].n) o[k] = { n: r[k].n }; }); return o;
  }
  function vDepart(m, bd, sante) {
    var tests = bd.tests.map(function (x, i) {
      var u = S.uniteTest(x[0]);
      return '<div class="row" style="gap:8px;border-top:1px solid var(--line);padding-top:10px"><input class="field" data-tn="' + i + '" value="' + E(x[0]) + '" placeholder="Nom du test" style="height:48px;font-size:14px;font-weight:700;text-align:left;padding:0 12px;flex:1;min-width:0">' +
        '<input class="field" data-tv="' + i + '" value="' + E(x[1]) + '" placeholder="—" style="width:84px;height:48px;font-size:18px;font-weight:700;padding:0 4px"><span class="muted" style="font-size:11px;width:18px">' + u + '</span>' +
        '<button data-act="btestdel" data-v="' + i + '" aria-label="Retirer ce test" style="width:36px;height:44px;border:none;background:transparent;display:flex;align-items:center;justify-content:center;padding:0">' + ic('x', 14, 'var(--grey)', 2.4) + '</button></div>';
    }).join('');
    var mes = [['taille', 'Tour de taille', 'cm'], ['poids', 'Poids', 'kg']].map(function (x) {
      var v = bd.m[x[0]];
      return '<div class="between" style="border-top:1px solid var(--line);padding-top:10px;font-size:14px"><span style="font-weight:600">' + x[1] + '</span>' + (v ? '<span><b>' + E(v) + '</b> ' + x[2] + '</span>' : '<span class="muted" style="font-size:12px">Pas encore rempli</span>') + '</div>';
    }).join('');
    var rep = questionsDe(sante.r).filter(function (q) { var r = sante.r[q.k]; return r && (r.t || r.n); }).map(function (q) {
      var r = sante.r[q.k];
      return '<div class="row" style="gap:12px;align-items:flex-start;border-top:1px solid var(--line);padding-top:12px"><span class="col" style="gap:4px;flex:1;min-width:0"><span class="soft" style="font-size:12px;font-weight:600">' + E(q.q) + '</span>' + (r.t ? '<span style="font-size:14px;line-height:1.5">' + E(r.t) + '</span>' : '') + '</span>' +
        (r.n ? '<span class="oswald" style="font-size:18px;font-weight:600;white-space:nowrap">' + E(r.n) + '<span class="muted" style="font-size:12px"> / 5</span></span>' : '') + '</div>';
    }).join('');
    return '<main class="screen" style="padding-bottom:40px"><a href="#" data-act="bfermer" class="row soft" style="font-size:13px;min-height:40px">' + ic('back', 20) + E(m.c.prenom) + '</a>' +
      '<div class="col"><span class="over">Saga 1 · ' + S.dateLongue(S.parse(bd.date)) + '</span><span class="h1">Bilan santé</span><span class="muted" style="font-size:12px">C’est aussi son bilan de départ</span></div>' +
      '<div class="card" style="gap:10px"><span class="h3">Ses max</span>' + tests + '<button data-act="btestadd" class="chip" style="align-self:flex-start;margin-top:4px">+ Ajouter un test</button></div>' +
      '<button class="btn" data-act="bsave">ENREGISTRER</button>' +
      '<div class="card" style="gap:10px"><div class="col" style="gap:3px"><span class="h3">Ses mesures</span><span class="muted" style="font-size:11px">' + E(m.c.prenom) + ' les remplit dans son appli</span></div>' + mes +
        '<div class="between" style="border-top:1px solid var(--line);padding-top:10px;gap:12px"><span style="font-size:14px;font-weight:600">Photos</span><input class="field" data-mz="photos" value="' + E(bd.m.photos || '') + '" placeholder="Coller le lien du dossier privé" style="height:44px;font-size:12px;text-align:left;padding:0 10px;flex:1;min-width:0"></div></div>' +
      '<div class="card" style="gap:12px"><div class="col" style="gap:3px"><span class="h3">Ses réponses</span><span class="muted" style="font-size:11px">Bilan santé' + (sante.c.bilan_date ? ' du ' + S.dateCourte(S.parse(sante.c.bilan_date)) : '') + ' · ' + S.AIDE_NOTE + '</span></div>' + rep + '</div></main>';
  }
  function noteBtn(k, v, on) {
    return '<button data-act="bnote" data-k="' + k + '" data-v="' + v + '" aria-pressed="' + on + '" aria-label="Note ' + v + ' sur 5" style="width:44px;height:44px;border-radius:12px;border:2px solid ' + (on ? 'var(--red);background:var(--red);color:#fff' : 'var(--edge);background:transparent;color:var(--soft)') + ';font-family:Oswald,sans-serif;font-size:18px;font-weight:600;padding:0">' + v + '</button>';
  }
  function lireFormBilan() {
    var bd = st.bd; if (!bd) return;
    root.querySelectorAll('[data-rt]').forEach(function (el) { var k = el.getAttribute('data-rt'); (bd.r[k] = bd.r[k] || {}).t = el.value; });
    root.querySelectorAll('[data-mz]').forEach(function (el) { bd.m[el.getAttribute('data-mz')] = el.value; });
    root.querySelectorAll('[data-tn]').forEach(function (el) { var i = +el.getAttribute('data-tn'); if (bd.tests[i]) bd.tests[i][0] = el.value; });
    root.querySelectorAll('[data-tv]').forEach(function (el) { var i = +el.getAttribute('data-tv'); if (bd.tests[i]) bd.tests[i][1] = el.value; });
    var rg = document.getElementById('b_reg'); if (rg) bd.reg = rg.value;
  }
  function vBilan() {
    var m = client(), bd = st.bd, type = S.typeBilan(bd.titre), saga = bd.saga;
    var sante = estDepart(m, bd.date) && santeDe(m); if (sante) return vDepart(m, bd, sante);
    var prec = bilansDeSaga(m, saga).filter(function (x) { return x.iso < bd.date && x.b; });
    var champ = function (q) {
      var cur = bd.r[q.k] || {}, av = '';
      if (q.n && q.c) av = prec.map(function (x) { var n = x.b.r[q.k] && x.b.r[q.k].n; return n ? (prec.length > 1 ? x.t.slice(0, 3).replace('Mi-', 'Mi') + ' ' : 'Départ : ') + n : ''; }).filter(Boolean).join(' · ');
      return '<div class="col" style="gap:10px;border-top:1px solid var(--line);padding-top:16px">' +
        '<span style="font-size:16px;font-weight:600;line-height:1.4">' + E(q.q) + '</span>' + (q.n ? aideNote() : '') +
        (q.n ? '<div class="between" style="gap:8px"><div class="row" style="gap:6px">' + [1, 2, 3, 4, 5].map(function (v) { return noteBtn(q.k, v, +cur.n === v); }).join('') + '</div><span class="muted" style="font-size:11px;text-align:right">' + E(av) + '</span></div>' : '') +
        '<textarea class="field" data-rt="' + q.k + '" rows="5" style="min-height:120px;font-size:15px;line-height:1.5">' + E(cur.t || '') + '</textarea></div>';
    };
    var qs = S.QBILAN[type].filter(function (q) { return q.k !== 'prochain'; }).map(champ).join('');
    var suite = S.QBILAN[type].filter(function (q) { return q.k === 'prochain'; }).map(champ).join('');
    if (suite) suite = '<div class="card" style="gap:4px"><span class="h3">Et la suite</span>' + suite + '</div>';
    var reg = '';
    if (type !== 'depart') {
      var rr = S.regulariteBilan(m, saga, bd.date);
      var tiles = rr ? [[rr.parfaites + ' / ' + rr.semaines, 'semaines parfaites'], [rr.faites + ' / ' + rr.seances, 'séances faites'], [rr.ecarts, 'écarts sur ' + rr.repas + ' repas'], [rr.habitudes === null ? '—' : rr.habitudes + ' %', 'habitudes tenues']] : [];
      if (rr && type === 'final') tiles.splice(1, 0, [rr.chapitre, 'chapitre atteint']);
      reg = '<div class="card" style="gap:12px"><div class="col" style="gap:4px"><span class="h3">Dans l’appli</span><span class="muted" style="font-size:11px">Calculé automatiquement</span></div>' +
        (tiles.length ? '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">' + tiles.map(function (x) { return '<div style="background:var(--bg);border-radius:12px;padding:10px 12px" class="col"><span class="oswald" style="font-size:22px;font-weight:700">' + E(x[0]) + '</span><span class="muted" style="font-size:11px">' + E(x[1]) + '</span></div>'; }).join('') + '</div>' : '<span class="muted" style="font-size:13px">Pas encore de semaine terminée.</span>') +
        '<label class="soft" style="font-size:13px;font-weight:600;display:flex;flex-direction:column;gap:6px">Ce qu’on en dit<textarea class="field" id="b_reg" rows="3" style="font-size:15px">' + E(bd.reg || '') + '</textarea></label></div>';
    }
    var cols = prec.map(function (x) { return x.t; }).concat(['Aujourd’hui']);
    var tmpl = '78px repeat(' + cols.length + ',minmax(0,1fr))';
    var mrows = S.MESURES.map(function (mz) {
      var cells = prec.map(function (x) { var v = x.b.m[mz[0]] || ''; return mz[0] === 'photos' ? (lienSur(v) ? '<a href="' + E(lienSur(v)) + '" target="_blank" rel="noopener" class="soft" style="text-align:center;font-size:12px;text-decoration:underline">Voir</a>' : '<span class="muted" style="text-align:center">—</span>') : '<span class="muted" style="text-align:center;font-size:13px">' + E(v || '—') + '</span>'; }).join('');
      var input = mz[0] === 'photos' ? '<input class="field" data-mz="photos" value="' + E(bd.m.photos || '') + '" placeholder="Coller le lien" style="height:44px;font-size:12px;text-align:left;padding:0 10px">'
        : '<span class="row" style="gap:3px"><input class="field" data-mz="' + E(mz[0]) + '" value="' + E(bd.m[mz[0]] || '') + '" placeholder="—" inputmode="' + (mz[0] === '2 km rameur' ? 'text' : 'decimal') + '" style="height:44px;font-size:16px;font-weight:700;padding:0 4px">' + (mz[2] ? '<span class="muted" style="font-size:10px">' + mz[2] + '</span>' : '') + '</span>';
      return '<div style="display:grid;grid-template-columns:' + tmpl + ';gap:6px;align-items:center;border-top:1px solid var(--line);padding-top:10px"><span style="font-size:13px;font-weight:700">' + mz[1] + '</span>' + cells + input + '</div>';
    }).join('');
    var trows = bd.tests.map(function (x, i) {
      var cells = prec.map(function (p) { var v = S.valTest(p.b, x[0]); return '<span class="muted" style="text-align:center;font-size:13px">' + E(v || '—') + '</span>'; }).join('');
      var u = S.uniteTest(x[0]);
      return '<div class="col" style="gap:6px;border-top:1px solid var(--line);padding-top:10px">' +
        '<div class="row" style="gap:6px"><input class="field" data-tn="' + i + '" value="' + E(x[0]) + '" placeholder="Nom du test" style="height:40px;font-size:13px;font-weight:700;text-align:left;padding:0 10px;flex:1">' +
        '<button data-act="btestdel" data-v="' + i + '" aria-label="Retirer ce test" style="width:40px;height:40px;border-radius:10px;border:1px solid var(--edge);background:transparent;display:flex;align-items:center;justify-content:center;padding:0">' + ic('x', 14, 'var(--grey)', 2.4) + '</button></div>' +
        '<div style="display:grid;grid-template-columns:' + tmpl + ';gap:6px;align-items:center"><span></span>' + cells +
        '<span class="row" style="gap:3px"><input class="field" data-tv="' + i + '" value="' + E(x[1]) + '" placeholder="—" style="height:44px;font-size:16px;font-weight:700;padding:0 4px">' + (u ? '<span class="muted" style="font-size:10px">' + u + '</span>' : '') + '</span></div></div>';
    }).join('');
    mrows += '<span class="over" style="font-size:10px;margin-top:6px">Tests</span>' + trows + '<button data-act="btestadd" class="chip" style="align-self:flex-start;margin-top:4px">+ Ajouter un test</button>';
    return '<main class="screen" style="padding-bottom:40px"><a href="#" data-act="bfermer" class="row soft" style="font-size:13px;min-height:40px">' + ic('back', 20) + E(m.c.prenom) + '</a>' +
      '<div class="col"><span class="over">Saga ' + saga + ' · ' + S.dateLongue(S.parse(bd.date)) + ' · en salle</span><span class="h1">' + E(bd.titre) + '</span></div>' +
      '<div class="card" style="gap:4px"><span class="h3">Échange</span>' +
        qs + '</div>' + reg + suite +
      '<div class="card" style="gap:10px"><span class="h3">Mesures</span><div style="display:grid;grid-template-columns:' + tmpl + ';gap:6px"><span></span>' + cols.map(function (c) { return '<span class="muted" style="text-align:center;font-size:10px;text-transform:uppercase;letter-spacing:1px;font-weight:700">' + c + '</span>'; }).join('') + '</div>' + mrows +
      '<span class="muted" style="font-size:11px;line-height:1.4">Photos : lien vers un dossier privé de ton Drive (jamais « toute personne ayant le lien »).</span></div>' +
      '<button class="btn" data-act="bsave">ENREGISTRER LE BILAN</button></main>';
  }
  function vBilans() {
    var m = client(), saga = st.cmpSaga, bs = bilansDeSaga(m, saga), faits = bs.filter(function (x) { return x.b; });
    function pill(n, last) { return n ? '<span class="oswald" style="width:30px;height:30px;border-radius:8px;display:inline-flex;align-items:center;justify-content:center;font-size:15px;font-weight:600;' + (last ? 'background:var(--red)' : 'background:var(--line);color:var(--soft)') + '">' + n + '</span>' : '<span></span>'; }
    function bloc(lab, vals) {
      return '<div class="col" style="gap:6px;border-top:1px solid var(--line);padding-top:12px"><span style="font-size:14px;font-weight:700">' + E(lab) + '</span>' + vals.map(function (v, i) {
        var last = i === vals.length - 1;
        return '<div style="display:grid;grid-template-columns:76px 30px minmax(0,1fr);gap:8px;align-items:start"><span class="muted" style="font-size:11px;padding-top:7px">' + v.t + '</span>' + pill(v.n, last) + '<span style="font-size:13px;line-height:1.45;padding-top:6px;color:' + (last ? '#fff' : 'var(--soft)') + '">' + (v.txt ? E(v.txt) : '—') + '</span></div>';
      }).join('') + '</div>';
    }
    var rep = function (x, k) { return x.b.r[k] || {}; };
    var obj = bloc('L’objectif', faits.map(function (x) { return { t: x.t, txt: rep(x, 'objectif').t }; }));
    var suite = bloc('Et la suite', faits.map(function (x) { var ty = S.typeBilan(x.titre); return { t: x.t, txt: rep(x, ty === 'depart' ? 'lacher' : ty === 'mi' ? 'coince' : 'prochain').t }; }));
    var vieux = S.ANCIENNES.filter(function (q) { return q.n && faits.some(function (x) { var r = rep(x, q.k); return r.n || r.t; }); });
    var ress = S.QBILAN.depart.filter(function (q) { return S.COMMUNS.indexOf(q.k) >= 0; }).concat(vieux).map(function (q) { var k = q.k; return bloc(q.c, faits.map(function (x) { var r = rep(x, k); return { t: x.t, n: r.n, txt: r.t }; })); }).join('');
    var mes = S.MESURES.map(function (mz) {
      if (mz[0] === 'photos') return '<div class="between" style="border-top:1px solid var(--line);padding-top:10px;font-size:13px"><span style="font-weight:700">Photos</span><span class="row" style="gap:12px">' + faits.map(function (x) { return lienSur(x.b.m.photos) ? '<a href="' + E(lienSur(x.b.m.photos)) + '" target="_blank" rel="noopener" style="font-size:12px;font-weight:700;text-decoration:underline">' + x.t.replace('-parcours', '') + '</a>' : ''; }).join('') + '</span></div>';
      var vals = faits.map(function (x) { return x.b.m[mz[0]] || ''; });
      if (!vals.some(Boolean)) return '';
      var a = parseFloat(String(vals[0]).replace(',', '.')), z = parseFloat(String(vals[vals.length - 1]).replace(',', '.')), delta = '';
      if (vals.length > 1 && !isNaN(a) && !isNaN(z) && mz[0] !== '2 km rameur') { var d = Math.round((z - a) * 10) / 10; delta = (d > 0 ? '+' : d < 0 ? '−' : '') + String(Math.abs(d)).replace('.', ',') + ' ' + mz[2]; }
      return '<div class="between" style="border-top:1px solid var(--line);padding-top:10px;font-size:13px;gap:8px"><span style="font-weight:700">' + mz[1] + '</span><span class="row" style="gap:8px"><span>' + vals.map(function (v, i) { return '<span style="' + (i === vals.length - 1 ? 'font-weight:700;color:#fff' : 'color:var(--grey)') + '">' + E(v || '—') + '</span>'; }).join(' <span style="color:var(--slate)">→</span> ') + (mz[2] ? ' <span class="muted" style="font-size:11px">' + mz[2] + '</span>' : '') + '</span>' + (delta ? '<span style="color:#3DBE7A;font-size:11px;font-weight:700">' + delta + '</span>' : '') + '</span></div>';
    }).join('');
    mes += S.nomsTests(faits.map(function (x) { return x.b; })).map(function (nom) {
      var vals = faits.map(function (x) { return S.valTest(x.b, nom); }), u = S.uniteTest(nom);
      if (!vals.some(Boolean)) return '';
      var pleins = vals.filter(Boolean), delta = pleins.length > 1 ? S.ecart(pleins[0], pleins[pleins.length - 1], u) : '';
      return '<div class="between" style="border-top:1px solid var(--line);padding-top:10px;font-size:13px;gap:8px"><span style="font-weight:700">' + E(nom) + '</span><span class="row" style="gap:8px"><span>' + vals.map(function (v, k) { return '<span style="' + (k === vals.length - 1 ? 'font-weight:700;color:#fff' : 'color:var(--grey)') + '">' + E(v || '—') + '</span>'; }).join(' <span style="color:var(--slate)">→</span> ') + (u ? ' <span class="muted" style="font-size:11px">' + u + '</span>' : '') + '</span>' + (delta ? '<span style="color:#3DBE7A;font-size:11px;font-weight:700">' + delta + '</span>' : '') + '</span></div>';
    }).join('');
    var regs = bloc('Régularité', faits.map(function (x) {
      if (S.typeBilan(x.titre) === 'depart' && x.iso === S.bilansSaga(m, saga)[0].iso) return { t: x.t, txt: '' };
      var rr = S.regulariteBilan(m, saga, x.iso);
      return { t: x.t, txt: rr ? rr.parfaites + '/' + rr.semaines + ' semaines parfaites · ' + rr.faites + '/' + rr.seances + ' séances' + (S.typeBilan(x.titre) === 'final' ? ' · chapitre ' + rr.chapitre : '') + (x.b.reg ? ' — ' + x.b.reg : '') : x.b.reg };
    }));
    var modif = bs.map(function (x) {
      var ouvert = x.b || S.daysBetween(S.today(), x.d) <= 2;
      return ouvert ? '<a href="#" data-act="bilan" data-v="' + x.iso + '" data-t="' + E(x.titre) + '" class="chip" style="' + (x.b ? '' : 'background:var(--red);border-color:var(--red);color:#fff') + '">' + (x.b ? 'Modifier · ' : 'Faire · ') + x.t + '</a>' : '';
    }).join('');
    return '<main class="screen" style="padding-bottom:40px"><a href="#" data-act="bfermer" class="row soft" style="font-size:13px;min-height:40px">' + ic('back', 20) + E(m.c.prenom) + '</a>' +
      '<div class="col"><span class="over">Saga ' + saga + '</span><span class="h1">Tes ' + (faits.length > 1 ? faits.length + ' bilans' : 'bilans') + '</span></div>' +
      '<span class="muted" style="font-size:11px">' + bs.map(function (x) { return x.t + ' ' + S.dateCourte(x.d); }).join(' · ') + '</span>' +
      (faits.length ? '<div class="card" style="gap:4px"><span class="h3">Objectif</span>' + obj + suite + '</div>' +
        '<div class="card" style="gap:4px"><span class="h3">Ressenti</span>' + ress + '</div>' +
        '<div class="card" style="gap:4px"><span class="h3">Mesures</span>' + mes + '</div>' +
        '<div class="card" style="gap:4px"><span class="h3">Dans l’appli</span>' + regs + '</div>' : '<div class="empty">Aucun bilan rempli pour cette saga.</div>') +
      '<div class="row" style="gap:8px;flex-wrap:wrap">' + modif + '</div></main>';
  }

  function vListe() {
    var t = S.today();
    var rows = st.clients.map(function (m) { return { m: m, s: suivi(m), u: nonLus(m).length }; });
    rows.sort(function (x, y) {
      return y.s.retard - x.s.retard || y.u - x.u || (x.s.adh === null ? 101 : x.s.adh) - (y.s.adh === null ? 101 : y.s.adh) || x.m.c.prenom.localeCompare(y.m.c.prenom);
    });
    var totR = 0, totU = 0; rows.forEach(function (r) { totR += r.s.retard; totU += r.u; });
    var resume = [];
    if (totR) resume.push(totR + ' séance' + (totR > 1 ? 's' : '') + ' en retard');
    if (totU) resume.push(totU + ' message' + (totU > 1 ? 's' : ''));
    var cards = rows.map(function (r) {
      var m = r.m, cur = S.semaineCourante(m, t), avant = S.daysBetween(m.debut, t) < 0, flag = r.s.retard || r.u, a = r.s.adh;
      var etat = avant || !m.seances.length ? '' : r.s.retard
        ? '<div class="row" style="font-size:13px;font-weight:700;color:#FF6B6B;background:rgba(217,37,37,.14);border-radius:10px;padding:8px 10px"><span class="dot" style="width:8px;height:8px"></span>' + r.s.retard + ' séance' + (r.s.retard > 1 ? 's' : '') + ' en retard</div>'
        : '<span style="font-size:12px;color:#3DBE7A;font-weight:600">✓ Séances à jour</span>';
      var barre = avant || a === null ? '' :
        '<div class="col" style="gap:8px"><div class="between" style="align-items:baseline"><span style="font-size:12px;color:var(--soft);font-weight:600">Adhérence <span style="white-space:nowrap;font-family:Oswald,sans-serif;font-size:18px;color:' + couleurAdh(a) + '">' + a + ' %</span></span>' +
        (r.s.sem !== null ? '<span class="soft" style="font-size:12px">Cette semaine ' + r.s.sem + '\u00a0%</span>' : r.s.prev !== null ? '<span class="soft" style="font-size:12px">Sem. dernière ' + r.s.prev + '\u00a0%</span>' : '') + '</div>' +
        miniGrille(m, cur, t, false) + '</div>';
      return '<a href="#" data-act="open" data-id="' + E(m.c.id) + '" class="card" style="gap:10px;border:2px solid ' + (flag ? 'var(--red)' : 'transparent') + '">' +
        '<div class="between"><div class="col"><span class="h2" style="font-size:20px;text-transform:none">' + E(nomComplet(m.c)) + '</span><span class="muted" style="font-size:12px">' + (avant ? 'Début le ' + S.dateCourte(m.debut) : 'Saga ' + Math.ceil(cur / 16) + ' · semaine ' + (((cur - 1) % 16) + 1)) + '</span></div>' +
        '<div class="row">' + (r.u ? '<span style="font-size:12px;font-weight:700;background:var(--red);border-radius:20px;padding:5px 10px;white-space:nowrap">' + r.u + ' message' + (r.u > 1 ? 's' : '') + '</span>' : '') + ic('chev', 20, 'var(--grey)') + '</div></div>' +
        etat + barre + '</a>';
    }).join('');
    var titres = { prospects: 'Prospects', leads: 'Leads', clients: 'Tes clients', calendrier: 'Calendrier' };
    return '<main class="screen" style="padding-bottom:40px"><div class="between" style="align-items:flex-end"><div class="col"><span class="over">Espace coach · ' + S.dateLongue(t) + '</span><span class="h1" style="font-size:28px">' + titres[st.tab] + '</span></div>' +
      (st.tab === 'prospects' || st.tab === 'leads' ? '<button class="chip" data-act="cnew" style="height:36px;border-color:var(--red);color:#fff">+ Ajouter</button>' : '') +
      '<button class="x" data-act="refresh" aria-label="Actualiser">' + ic('reload', 18, '#fff') + '</button></div>' +
      ongletsCoach() + '<div class="col glisse' + (st.tabAnim ? ' g' + st.tabAnim : '') + '" style="gap:14px">' +
      (st.tab === 'calendrier' ? vCalendrier() : st.tab === 'prospects' || st.tab === 'leads' ? vContacts(st.tab) :
        (rows.length ? blocContacter(clientsAContacter(t), 'clients') + blocProgrammes(t) + '<span class="muted" style="font-size:12px">' + (resume.length ? resume.join(' · ') : 'Aucune séance en retard, aucun message') + '</span>' + cards
          : '<div class="empty">Aucun client pour l\'instant. Inscris un lead pour créer son espace.</div>')) + '</div></main>';
  }

  function vFiche() {
    var m = client(), t = S.today(), cur = S.semaineCourante(m, t);
    var weeksAll = {}; m.seances.forEach(function (s) { weeksAll[+s.semaine] = true; });
    var wks = Object.keys(weeksAll).map(Number).sort(function (a, b) { return a - b; });
    if (st.wk === null) st.wk = weeksAll[cur] ? cur : (wks[wks.length - 1] || cur);
    var unread = nonLus(m), unreadWeeks = {};
    unread.forEach(function (x) { var w = msgSemaine(m, x); if (w) unreadWeeks[w] = true; });
    if (wks.indexOf(st.wk) < 0) wks = wks.concat([st.wk]).sort(function (a, b) { return a - b; });
    var chips = wks.map(function (w) {
      var sel = w === st.wk, u = unreadWeeks[w];
      return '<button data-act="wk" data-v="' + w + '" style="flex:0 0 auto;height:46px;min-width:74px;padding:0 10px;border-radius:12px;font-size:12px;font-weight:700;display:flex;align-items:center;justify-content:center;gap:5px;border:2px solid ' +
        (sel ? 'var(--red);background:var(--red);color:#fff' : u ? 'var(--red);background:#3A1620;color:#fff' : 'var(--edge);background:transparent;color:var(--soft)') + '">Sem ' + (((w - 1) % 16) + 1) + (u ? '<span class="dot" style="background:#fff"></span>' : '') + '</button>';
    }).join('') + '<button data-act="wk" data-v="' + (wks[wks.length - 1] + 1) + '" aria-label="Ajouter une semaine" style="flex:0 0 auto;height:46px;min-width:46px;border-radius:12px;font-size:20px;font-weight:700;border:2px dashed var(--edge);background:transparent;color:var(--soft)">+</button>';
    var lunW = S.lundi(m, st.wk), aw = lunW <= t ? S.adherenceDue(m, st.wk, t) : null;
    var sum = '<div class="card" style="gap:10px;padding:12px 14px"><div class="between" style="align-items:baseline"><span class="muted" style="font-size:12px">' + S.plage(lunW, S.addDays(lunW, 6)) + '</span>' +
      (aw === null ? '' : '<span style="font-size:12px;color:var(--soft);font-weight:600">Adhérence <span style="font-family:Oswald,sans-serif;font-size:18px;color:' + couleurAdh(aw) + '">' + aw + '\u00a0%</span></span>') + '</div>' + miniGrille(m, st.wk, t, true) + '</div>';
    var bs = m.bilansSem[st.wk];
    if (bs) sum += '<div class="card" style="gap:6px;padding:12px 14px"><div class="between"><span class="over" style="font-size:10px">Son bilan de la semaine</span><span class="oswald" style="font-size:18px">' + E(bs.ressenti) + '/5</span></div>' +
      (bs.mot ? '<span style="font-size:13px;line-height:1.45">« ' + E(bs.mot) + ' »</span>' : '') + (bs.poids ? '<span class="soft" style="font-size:12px">Poids : ' + E(bs.poids) + ' kg</span>' : '') + '</div>';
    var days = S.seancesSemaine(m, st.wk).map(function (s) { return carte(m, s); }).join('') || '<div class="empty">Pas de séance programmée cette semaine.</div>';
    days += '<button class="btn ghost" data-act="senew">+ AJOUTER UNE SÉANCE</button>';
    if (weeksAll[st.wk] && !weeksAll[st.wk + 1]) days += '<button class="chip" data-act="secopie" data-v="' + st.wk + '" style="align-self:center">Copier cette semaine en semaine ' + ((st.wk % 16) + 1) + '</button>';
    var repasMsgs = m.msgs.filter(function (x) { return x.type_cible === 'repas' && x.destinataire === 'coach' && msgSemaine(m, x) === st.wk; });
    var repasU = false;
    var repas = repasMsgs.length ? '<div class="card" style="border:2px solid ' + (repasU ? 'var(--red)' : 'transparent') + '"><span class="h3">Notes sur l\'alimentation</span>' + repasMsgs.map(function (x) {
      var p = String(x.cible_id).split('#'), nom = m.repasNoms[+p[1] - 1] || 'Repas';
      return '<div class="col" style="gap:8px;border-top:1px solid var(--line);padding-top:8px"><span class="over" style="font-size:10px">' + E(nom) + ' · ' + S.dateCourte(S.parse(p[0])) + '</span><span style="font-size:13px">' + E(x.texte) + '</span>' + actions(m, x, null) + '</div>';
    }).join('') + '</div>' : '';
    return '<main class="screen" style="padding-bottom:40px"><a href="#" data-act="back" class="row soft" style="font-size:13px;min-height:40px">' + ic('back', 20) + 'Tes clients</a>' +
      '<div class="col"><span class="h1" style="font-size:28px">' + E(nomComplet(m.c)) + '</span><span class="muted" style="font-size:13px">' + (S.daysBetween(m.debut, t) < 0 ? 'Début le ' + S.dateCourte(m.debut) : 'Saga ' + Math.ceil(cur / 16) + ' · semaine ' + (((cur - 1) % 16) + 1)) + '</span></div>' + blocSaga(m, t) + '<span class="h3" style="font-size:17px;margin-top:4px">PROGRAMME</span>' +
      '<div style="display:flex;gap:6px;overflow-x:auto;padding:2px 0 4px;scrollbar-width:none">' + chips + '</div>' + '<div class="col glisse' + (st.wkAnim ? ' g' + st.wkAnim : '') + '" style="gap:14px">' + sum + repas + days + '</div></main>';
  }

  /* ---------- Modifier le programme (28/12/2026) ---------- */
  function typeExo(e) { return /superset/i.test(e.bloc || '') ? 'superset' : String(e.format).toLowerCase() === 'force' || /force|principal/i.test(e.bloc || '') ? 'force' : 'muscu'; }
  function exoSimple(e) { return !e.format || /^(classique|force)$/i.test(e.format); }
  function ouvrirSeance(m, s) {
    var n = S.seancesSemaine(m, st.wk).length + 1;
    st.se = s ? { id: s.id, semaine: +s.semaine, jour: s.jour, nom: s.nom, avec: s.avec_coach === 'oui', date: (m.plan[s.id] || {}).date || '', date0: (m.plan[s.id] || {}).date || '', ex: (m.exos[s.id] || []).map(function (e) { return Object.assign({}, e, { type: typeExo(e), nom0: e.nom }); }) }
      : { id: '', semaine: st.wk, jour: 'Jour ' + n, nom: '', avec: m.c.formule !== 'Autonomie', date: '', date0: '', ex: [nouvelExo('')] };
    st.se.ex.forEach(preparerLignes); st.se.copie = ''; st.se.jusqua = st.wk + 1; st.se.sup = false; st.view = 'edit'; window.scrollTo(0, 0); render();
  }
  var WODS = [['amrap', 'AMRAP'], ['emom', 'EMOM'], ['fortime', 'For time'], ['hiit', 'HIIT']];
  function genre(e) { var f = String(e.format || '').toLowerCase(); return f === 'course' ? 'cardio' : WODS.some(function (x) { return x[0] === f; }) ? 'wod' : 'exo'; }
  function dureeDe(e) { var x = String(e.nom + ' ' + e.cible).match(/(\d+)\s*(min|')/i); return x ? x[1] : ''; }
  /* Lignes à 3 cases : WOD = mouvement, reps, charge ; cardio = étape, contenu, détail. */
  function preparerLignes(e) { if (genre(e) !== 'exo') { e.lignes = S.lignes(e.contenu).map(function (l) { return [l[0] || '', l[1] || '', l.slice(2).join(' · ')]; }); e.duree = dureeDe(e); if (!e.lignes.length) e.lignes = [['', '', '']]; } return e; }
  /* Le minuteur de l'appli client lit la durée dans le nom du WOD : « AMRAP 12 min », « For time · cap 18 min ». */
  function nomWod(e) {
    var lab = WODS.filter(function (x) { return x[0] === e.format; })[0][1], n = String(e.nom || '').trim(), d = String(e.duree || '').replace(/\D/g, ''), re = /(\d+)(\s*(?:min|'))/i;
    var exmom = e.format === 'emom' && /\be\d+mom\b/i.test(n); /* « E5MOM » reste tel quel */
    if (!exmom) n = n.replace(/amrap|\be\d*mom\b|for time|hiit/i, lab);
    if (!exmom && n.toLowerCase().indexOf(lab.toLowerCase()) < 0) n = n ? n + ' · ' + lab : lab;
    if (!d) return n.replace(/\s*(?:·\s*cap\s*)?\d+\s*(?:min|')/i, '').trim();
    if (re.test(n)) return n.replace(re, d + '$2');
    return n + (e.format === 'fortime' ? ' · cap ' : ' ') + d + ' min';
  }
  function nouvelExo(format) { return { id: '', nom: '', cible: '', repos: '', consigne: '', contenu: '', tempo: '', bloc: '', format: format || 'classique', type: 'muscu' }; }
  function lireSE() {
    var n = document.getElementById('se_nom'); if (n) st.se.nom = n.value.trim();
    root.querySelectorAll('[data-se]').forEach(function (el) { var p = el.getAttribute('data-se').split('|'); var x = st.se.ex[+p[0]]; if (!x) return;
      if (p[1] === 'l') { if (x.lignes[+p[2]]) x.lignes[+p[2]][+p[3]] = el.value.trim(); } else x[p[1]] = el.value.trim(); });
  }
  /* Champs déjà lus avant la modification : les relire ici décalerait les exercices. */
  function redessinerSE() { var y = window.scrollY; st.seFrais = true; render(); window.scrollTo(0, y); }
  function vEdit() {
    var m = client(), z = st.se; if (!m || !z) { st.view = m ? 'fiche' : 'liste'; return m ? vFiche() : vListe(); }
    function inp(i, k, ph, lab, x) { return '<input class="field" data-se="' + i + '|' + k + '" aria-label="' + lab + '" value="' + E(z.ex[i][k] || '') + '" placeholder="' + E(ph) + '" style="text-align:left;padding:0 12px;min-width:0;' + (x || '') + '">'; }
    var pet = 'width:36px;height:36px;border-radius:10px;border:1px solid var(--edge);background:transparent;display:flex;align-items:center;justify-content:center;padding:0;color:var(--soft)';
    var cartes = z.ex.map(function (e, i) {
      var g = genre(e), corps;
      function cel(li, c, ph, lab, x) { return '<input class="field" data-se="' + i + '|l|' + li + '|' + c + '" aria-label="' + lab + '" value="' + E(e.lignes[li][c]) + '" placeholder="' + E(ph) + '" style="text-align:left;padding:0 10px;min-width:0;font-size:14px;' + (x || '') + '">'; }
      function ote(li) { return '<button data-act="selout" data-id="' + i + '" data-v="' + li + '" aria-label="Retirer la ligne" style="' + pet + ';border:none">' + ic('x', 13, 'var(--grey)', 2.4) + '</button>'; }
      if (g === 'wod') corps =
        '<div class="row" style="gap:6px;flex-wrap:wrap">' + WODS.map(function (x) { return '<button class="chip' + (e.format === x[0] ? ' on' : '') + '" data-act="sewod" data-id="' + i + '" data-v="' + x[0] + '" style="height:34px;font-size:12px;padding:0 12px">' + x[1] + '</button>'; }).join('') + '</div>' +
        '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">' + inp(i, 'duree', e.format === 'fortime' ? 'Cap (min)' : 'Durée (min)', 'Durée en minutes') + inp(i, 'cible', 'RPE : @7', 'RPE ou objectif') + '</div>' +
        inp(i, 'nom', 'Nom (facultatif)', 'Nom du WOD', 'font-weight:700') +
        e.lignes.map(function (l, li) { return '<div style="display:grid;grid-template-columns:2fr 1fr 1fr 30px;gap:6px;align-items:center">' + cel(li, 0, 'Mouvement', 'Mouvement', 'font-weight:600') + cel(li, 1, 'Reps', 'Reps') + cel(li, 2, 'Charge', 'Charge') + ote(li) + '</div>'; }).join('') +
        '<button class="chip" data-act="selin" data-id="' + i + '" style="align-self:flex-start;height:34px;font-size:12px">+ Mouvement</button>' + inp(i, 'consigne', 'Stratégie (facultatif)', 'Stratégie', 'font-size:14px');
      else if (g === 'cardio') corps =
        inp(i, 'nom', 'Seuil, footing, rameur, vélo…', 'Nom', 'font-weight:700') + inp(i, 'cible', 'Objectif : 45\' Z2, @6… (facultatif)', 'Objectif') +
        e.lignes.map(function (l, li) { return '<div class="col" style="gap:6px;border-top:1px solid var(--line);padding-top:8px"><div style="display:grid;grid-template-columns:1fr 30px;gap:6px;align-items:center">' + cel(li, 0, 'Étape', 'Étape', 'font-weight:600;color:var(--soft)') + ote(li) + '</div>' + cel(li, 1, li === 1 ? '5 x 3 min au seuil' : 'Footing 10 min', 'Contenu') + cel(li, 2, 'Récup, allure (facultatif)', 'Détail') + '</div>'; }).join('') +
        '<button class="chip" data-act="selin" data-id="' + i + '" style="align-self:flex-start;height:34px;font-size:12px">+ Étape</button>' + inp(i, 'consigne', 'Consigne (facultatif)', 'Consigne', 'font-size:14px');
      else corps = inp(i, 'nom', 'Hack squat', 'Nom', 'font-weight:700') +
        '<div style="display:grid;grid-template-columns:1.7fr 1fr;gap:8px">' + inp(i, 'cible', '3x8-12 @8', 'Séries, reps, RPE') + inp(i, 'repos', 'Repos 2\'', 'Repos') + '</div>' +
        '<div class="row" style="gap:6px">' + [['muscu', 'Muscu'], ['force', 'Force'], ['superset', 'Superset']].map(function (x) { return '<button class="chip' + (e.type === x[0] ? ' on' : '') + '" data-act="setype" data-id="' + i + '" data-v="' + x[0] + '" style="height:34px;font-size:12px;padding:0 12px">' + x[1] + '</button>'; }).join('') + '</div>' +
        inp(i, 'consigne', 'Consigne (facultatif)', 'Consigne', 'font-size:14px');
      return '<div class="card" style="gap:8px;padding:12px"><div class="between"><span class="over">' + (i + 1) + ' · ' + { exo: 'Exercice', wod: 'WOD', cardio: 'Cardio' }[g] + '</span><span class="row" style="gap:6px">' +
        '<button data-act="seup" data-v="' + i + '" aria-label="Monter" style="' + pet + (i ? '' : ';opacity:.3') + '"><span style="display:flex;transform:rotate(180deg)">' + ic('down', 16) + '</span></button>' +
        '<button data-act="sedown" data-v="' + i + '" aria-label="Descendre" style="' + pet + (i < z.ex.length - 1 ? '' : ';opacity:.3') + '">' + ic('down', 16) + '</button>' +
        '<button data-act="sedel" data-v="' + i + '" aria-label="Retirer" style="' + pet + '">' + ic('x', 14, 'currentColor', 2.4) + '</button></span></div>' + corps + '</div>';
    }).join('');
    var lun = S.lundi(m, z.semaine), jours = [0, 1, 2, 3, 4, 5, 6].map(function (n) { var d = S.addDays(lun, n), iso = S.iso(d), on = z.date === iso;
      return '<button data-act="sejour" data-v="' + iso + '" aria-pressed="' + on + '" style="height:46px;border-radius:10px;font-size:11px;font-weight:700;padding:0;border:2px solid ' + (on ? 'var(--red);background:var(--red);color:#fff' : 'var(--edge);background:transparent;color:var(--soft)') + '">' + S.jourCourt(d) + '<br>' + d.getDate() + '</button>'; }).join('');
    var apres = z.id && m.seances.some(function (s) { return +s.semaine > z.semaine && !S.faite(m, s); });
    return '<main class="screen" style="padding-bottom:40px"><a href="#" data-act="seclose" class="row soft" style="font-size:13px;min-height:40px">' + ic('back', 20) + 'Annuler</a>' +
      '<div class="col"><span class="over">' + E(nomComplet(m.c)) + ' · semaine ' + (((z.semaine - 1) % 16) + 1) + '</span><span class="h1">' + (z.id ? 'Modifier la séance' : 'Nouvelle séance') + '</span></div>' +
      '<div class="card" style="gap:12px"><input class="field" id="se_nom" aria-label="Nom de la séance" maxlength="60" value="' + E(z.nom) + '" placeholder="Nom de la séance : Jambes 1" style="text-align:left;padding:0 12px;font-weight:700">' +
        '<div class="between"><span style="font-size:14px;font-weight:600">Avec toi</span><button class="switch' + (z.avec ? ' on' : '') + '" data-act="seavec" role="switch" aria-checked="' + z.avec + '" aria-label="Séance avec toi"><i></i></button></div>' +
        '<div class="col" style="gap:6px"><span class="muted" style="font-size:12px">' + (z.date ? 'Jour prévu' : 'Jour : sans choix, le client la place lui-même') + '</span><div style="display:grid;grid-template-columns:repeat(7,1fr);gap:4px">' + jours + '</div></div></div>' +
      cartes +
      '<div class="row" style="gap:8px"><button class="btn ghost" data-act="seadd" data-v="classique" style="flex:1.3;font-size:14px;padding:0">+ EXERCICE</button><button class="btn ghost" data-act="seadd" data-v="amrap" style="flex:1;font-size:14px;padding:0">+ WOD</button><button class="btn ghost" data-act="seadd" data-v="course" style="flex:1;font-size:14px;padding:0">+ CARDIO</button></div>' +
      '<div class="card" style="gap:10px"><span class="h3">Semaines suivantes</span><div class="row" style="gap:6px;flex-wrap:wrap">' + [['', 'Ne rien changer'], ['identique', 'Copier la séance']].concat(apres ? [['noms', 'Changer l’exercice seulement']] : []).map(function (x) { return '<button class="chip' + (z.copie === x[0] ? ' on' : '') + '" data-act="secop" data-v="' + x[0] + '" aria-pressed="' + (z.copie === x[0]) + '">' + x[1] + '</button>'; }).join('') + '</div>' +
        (z.copie === 'identique' ? '<span class="soft" style="font-size:13px;font-weight:600">Jusqu’à la semaine</span><div class="row" style="gap:6px;flex-wrap:wrap">' + [1, 2, 3, 4, 5, 6, 7].map(function (n) { var w = z.semaine + n; return '<button class="chip' + (z.jusqua === w ? ' on' : '') + '" data-act="sejusq" data-v="' + w + '" style="min-width:42px;padding:0 10px">' + (((w - 1) % 16) + 1) + '</button>'; }).join('') + '</div>' : '') +
        '<span class="muted" style="font-size:12px;line-height:1.45">' + (z.copie === 'identique' ? 'La séance du même nom est remplacée, ou créée si elle n’existe pas. Une séance faite ou commencée n’est pas touchée.' : z.copie === 'noms' ? 'Un exercice renommé ici change aussi de nom dans toutes les séances à venir. Séries et reps gardées.' : 'Seule la semaine ' + (((z.semaine - 1) % 16) + 1) + ' est modifiée.') + '</span></div>' +
      '<button class="btn" data-act="sesave">ENREGISTRER</button>' +
      (z.id ? '<button class="chip" data-act="sesup" style="align-self:center;' + (z.sup ? 'background:var(--red);border-color:var(--red);color:#fff' : '') + '">' + (z.sup ? 'Toucher encore pour supprimer' : 'Supprimer la séance') + '</button>' : '') + '</main>';
  }
  /* « 3x8-12@8 » → « 3 × 8-12 @8 », lu par l'appli client. */
  function cibleNette(t) { return String(t || '').replace(/(\d)\s*[x×*]\s*(?=\d)/gi, '$1 × ').replace(/\s*@\s*/g, ' @').trim(); }
  function preparerExos(ex) {
    var lettre = 64, prec = null;
    ex.forEach(function (e) { var k = String(e.bloc || '').match(/superset\s+([A-Z])/i); if (k) lettre = Math.max(lettre, k[1].toUpperCase().charCodeAt(0)); });
    return ex.map(function (e) {
      if (genre(e) === 'exo') return e;
      var w = genre(e) === 'wod', ls = e.lignes.filter(function (l) { return w ? l[0] : l[1] || l[2]; }).map(function (l) { var t = l.map(function (x) { return String(x).replace(/\|/g, '/'); }); while (t.length > 1 && !t[t.length - 1]) t.pop(); return t.join(' | '); });
      return Object.assign({}, e, { contenu: ls.join('\n'), nom: w ? (ls.length || e.nom ? nomWod(e) : '') : e.nom });
    }).filter(function (e) { return e.nom; }).map(function (e) {
      var o = { id: e.id || '', nom: e.nom, cible: exoSimple(e) ? cibleNette(e.cible) : e.cible, repos: String(e.repos || '').replace(/^(r|repos)\s*(?=\d)/i, ''), consigne: e.consigne || '', contenu: e.contenu || '', tempo: e.tempo || '', format: e.format || 'classique', bloc: e.bloc || '' };
      if (exoSimple(e) && typeExo(e) !== e.type) {
        o.format = 'classique';
        if (e.type === 'superset') { if (prec && /superset/i.test(prec.bloc)) o.bloc = prec.bloc; else o.bloc = 'Superset ' + String.fromCharCode(++lettre); }
        else o.bloc = e.type === 'force' ? 'A · Force' : 'Muscu';
      }
      prec = o; return o;
    });
  }
  /* Remplace dans la copie locale ce que le script vient d'écrire, sans attendre le rechargement. */
  function integrer(m, r, retire) {
    var ids = {}; r.seances.forEach(function (s) { ids[s.id] = 1; }); if (retire) ids[retire] = 1;
    var raw = m.raw;
    raw.seances = raw.seances.filter(function (s) { return !ids[s.id]; }).concat(r.seances);
    raw.exercices = raw.exercices.filter(function (e) { return !ids[e.seance_id]; }).concat(r.exercices);
    raw.planning = raw.planning.filter(function (p) { return !(retire && p.seance_id === retire) && !(r.planning && p.seance_id === r.planning.seance_id); }).concat(r.planning ? [r.planning] : []);
    st.clients = st.clients.map(function (x) { if (x.c.id !== m.c.id) return x; var y = S.model(raw); y.p = S.progression(y); return y; });
  }
  function envoyerProg(el, action, payload, ok) {
    var lib = el.textContent; el.disabled = true; el.textContent = 'ENREGISTREMENT…';
    st.pending = (st.pending || 0) + 1; st.wseq = (st.wseq || 0) + 1;
    S.api(action, Object.assign({ token: st.token, client_id: st.cid }, payload)).then(function (r) { st.pending--; ok(r); load(true); }).catch(function (e) {
      st.pending--; el.disabled = false; el.textContent = lib; var x = String(e.message);
      toast(/action_inconnue/.test(x) ? 'Le script doit être mis à jour (version 6)' : /deja_faite/.test(x) ? 'Séance déjà faite : elle ne se modifie plus' : /deja_commence/.test(x) ? 'Un exercice retiré a déjà des séries notées' : /semaine_occupee/.test(x) ? 'La semaine suivante a déjà des séances' : 'Pas enregistré, vérifie ta connexion');
    });
  }

  function carte(m, s) {
    var exos = m.exos[s.id] || [], done = S.faite(m, s), d = S.datePrevue(m, s), t = S.today();
    var open = st.day === s.id;
    var status = done ? (d ? S.jourCourt(d) + ' ' + d.getDate() + ' · ' : '') + 'faite' : d ? (d < t ? S.jourCourt(d) + ' ' + d.getDate() + ' · en retard' : S.jourCourt(d) + ' ' + d.getDate() + ' · prévue') : 'pas encore placée';
    var body = '';
    if (open) {
      body = '<div class="ctab"' + (st.anim === s.id ? ' style="animation:fadein .28s ease"' : '') + '><div class="cth"><span>Exercice</span><span>Kg</span><span>Reps</span><span>RPE</span></div>' +
        exos.map(function (e) { return ligne(m, e); }).join('') + '</div>' + (done ? '' : '<button class="chip" data-act="seopen" data-id="' + E(s.id) + '" style="border-color:var(--red);color:#fff">Modifier la séance</button>');
    }
    return '<section class="card" style="gap:12px"><button data-act="day" data-id="' + E(s.id) + '" aria-expanded="' + open + '" style="background:none;border:none;padding:0;color:#fff;display:flex;justify-content:space-between;align-items:center;gap:10px;min-height:44px;text-align:left">' +
      '<span class="col" style="gap:3px;min-width:0"><span style="font-size:12px;font-weight:600;color:' + (done ? '#3DBE7A' : d && d < t ? '#FF7A7A' : 'var(--grey)') + '">' + E(s.jour) + ' · ' + status + '</span><span class="h3">' + E(s.nom) + '</span></span>' +
      '<span style="display:flex;flex-shrink:0;transition:transform .2s;' + (open ? 'transform:rotate(180deg)' : '') + '">' + ic('down', 18, 'var(--soft)') + '</span></button>' + body + '</section>';
  }

  /* Un exercice : nom et objectif à gauche, une ligne par série à droite, puis la note du client en bulle. */
  function ligne(m, e) {
    var r = m.retEx[e.id] || {}, sr = m.series[e.id] || {}, open = st.ex === e.id;
    var msgs = m.msgs.filter(function (x) { return x.type_cible === 'exercice' && x.cible_id === e.id && x.destinataire === 'coach'; });
    function c(v) { return '<span>' + E(v || '–') + '</span>'; }
    var ks = Object.keys(sr).sort(function (a, b) { return a - b; });
    var vals = ks.length ? ks.map(function (k) { var x = sr[k], kg = S.num(x.kg); return '<div class="cts">' + c(kg ? S.kgTexte(kg) : '') + c(x.reps) + c(String(x.rpe || '').replace('6 ou moins', '≤6').replace('.', ',')) + '</div>'; }).join('')
      : r.resultat ? '<span class="ctr">' + E(r.resultat) + (r.rpe ? ' · @' + E(r.rpe) : '') + '</span>'
      : '<div class="cts">' + c(r.kg) + c('') + c(r.rpe) + '</div>';
    var notes = msgs.length ? '<div class="ctn">' + S.filNote(m.c.prenom, m.c.prenom + ' · ' + S.dateCourte(S.parse(msgs[0].date)), msgs) +
      msgs.filter(function (x) { return !x.reponse; }).map(function (x) { return open ? '<div class="col" style="gap:8px">' + actions(m, x, e) + '</div>' : ''; }).join('') +
      (open || !msgs.some(function (x) { return !x.reponse; }) ? '' : '<button class="ctrep" data-act="ex" data-id="' + E(e.id) + '">Répondre</button>') +
      (msgs.some(function (x) { return x.reponse; }) ? ajusterLien(msgs.filter(function (x) { return x.reponse; }).pop(), e) : '') + '</div>' : '';
    return '<div class="cte"><div class="ctl"><div class="col" style="gap:2px;min-width:0"><b>' + E(e.nom) + '</b><small>' + E(e.cible) + '</small></div><div class="ctv">' + vals + '</div></div>' + notes + '</div>';
  }
  function ajusterLien(x, e) { return '<button class="ctrep" data-act="adjust" data-id="' + E(x.id) + '" data-ex="' + E(e.id) + '">Ajuster le prochain</button>'; }

  function actions(m, x, e) {
    if (x.reponse) return '<span class="reply">Ta réponse : ' + E(x.reponse) + '</span>' + (e ? ajusterBtn(x, e) : '');
    var chip = 'height:40px;margin:0;border-radius:20px;border:1px solid var(--edge);background:var(--card);color:#fff;font-size:12px;font-weight:600;display:flex;align-items:center;justify-content:center;padding:0 6px';
    var num = String(m.c.whatsapp || '').replace(/\D/g, '');
    var quoi = e ? 'ton ' + e.nom : 'ton repas';
    var wa = 'https://wa.me/' + num + '?text=' + encodeURIComponent('À propos de ' + quoi + ' : ');
    return '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px">' +
      '<button data-act="quick" data-id="' + E(x.id) + '" data-v="👍" aria-label="Envoyer un pouce levé" style="' + chip + '">' + ic('thumb', 16, '#fff') + '</button>' +
      '<button data-act="quick" data-id="' + E(x.id) + '" data-v="C’est noté" style="' + chip + '">C\'est noté</button>' +
      '<button data-act="quick" data-id="' + E(x.id) + '" data-v="Bien joué" style="' + chip + '">Bien joué</button></div>' +
      '<div style="display:grid;grid-template-columns:' + (e ? '1fr 1fr' : '1fr') + ';gap:6px">' +
      '<a href="' + E(wa) + '" target="_blank" rel="noopener" data-act="wa" data-id="' + E(x.id) + '" style="height:42px;border-radius:12px;background:var(--line);color:#fff;font-size:12px;font-weight:700;display:flex;align-items:center;justify-content:center;text-align:center">Répondre sur WhatsApp</a>' +
      (e ? '<button data-act="adjust" data-id="' + E(x.id) + '" data-ex="' + E(e.id) + '" style="height:42px;margin:0;border-radius:12px;border:none;background:var(--red);color:#fff;font-size:12px;font-weight:700">Ajuster le prochain</button>' : '') + '</div>';
  }
  function ajusterBtn(x, e) { return '<button data-act="adjust" data-id="' + E(x.id) + '" data-ex="' + E(e.id) + '" style="height:40px;border-radius:12px;border:none;background:var(--red);color:#fff;font-size:12px;font-weight:700">Ajuster le prochain</button>'; }

  function vAdj() {
    var m = client(), a = st.adj, e = exById(m, a.exId), nx = S.prochainSimilaire(m, e), msg = m.msgs.filter(function (x) { return x.id === a.msgId; })[0];
    var titre = nx ? 'Sem ' + (((+nx.seance.semaine - 1) % 16) + 1) + ' · ' + nx.seance.jour + ' · ' + nx.seance.nom : 'Pas encore programmé';
    var cue = a.draft !== undefined ? a.draft : (nx ? nx.ex.consigne : '');
    return '<div class="overlay" data-act="closebg"><div class="sheet" role="dialog"><span class="grab"></span>' +
      '<div class="between" style="align-items:flex-start"><div class="col"><span class="over">Prochain exercice identique</span><span class="h2" style="font-size:24px">' + E(e.nom) + '</span><span class="soft" style="font-size:13px">' + E(titre) + '</span>' + (nx ? '<span class="soft" style="font-size:13px">' + E(nx.ex.cible) + '</span>' : '') + '</div>' +
      '<button class="x" data-act="closeadj" aria-label="Fermer">' + ic('x', 18, '#fff', 2.2) + '</button></div>' +
      (msg ? '<div class="card" style="gap:3px"><span class="over" style="font-size:10px">Sa note</span><span style="font-size:13px">' + E(msg.texte) + '</span></div>' : '') +
      (nx ? '' : '<span class="soft" style="font-size:12px">Cette consigne sera gardée en attente. Claude l\'appliquera au prochain « ' + E(e.nom) + ' » quand tu donneras le programme suivant.</span>') +
      '<label class="over" style="display:flex;flex-direction:column;gap:6px">Consigne du coach<textarea class="field" id="cue" rows="4" style="text-transform:none;letter-spacing:0;font-weight:400">' + E(cue) + '</textarea></label>' +
      '<button class="btn" data-act="savecue">ENREGISTRER LA CONSIGNE</button></div></div>';
  }

  /* ---------- Contacts : prospects, leads, rappels (22/12/2026) ----------
     Prospect = contact eu, bilan santé pas encore fait. Lead = bilan santé fait, décision en attente.
     Rappels : prospect sans nouvelles → relance J+3 puis rappel tous les 30 jours ; bilan prévu → confirmer la veille ;
     lead → relances J+2 et J+7 après le bilan ; anniversaire ; nouvel an (1er au 7 janvier). Perdu : seulement le nouvel an. */
  var ACT_LIB = { contact: 'Premier contact', relance: 'Relance faite', rappel: 'Rappel fait', confirmer: 'Bilan confirmé', bilan_prevu: 'Bilan santé prévu',
    bilan_fait: 'Bilan santé fait', relance_j2: 'Relance J+2 faite', relance_j7: 'Relance J+7 faite', anniversaire: 'Message d’anniversaire fait',
    nouvel_an: 'Message de nouvel an fait', lead: 'Passé en lead', prospect: 'Repassé en prospect', inscrit: 'Inscrit', perdu: 'Perdu' };
  var TAGS = { relance: ['Relance', 'rel'], rappel: ['Rappel', 'rap'], confirmer: ['Confirmer', 'conf'], relance_j2: ['Relance', 'rel'], relance_j7: ['Relance', 'rel'], anniversaire: ['Anniversaire', 'anniv'] };
  var OFFRES = ['Saga · 1 séance', 'Saga · 2 séances', 'Saga · 3 séances', 'Saga · 4 séances', 'Autonomie', 'À la séance', 'Duo'];
  var BS_Q = S.QBILAN.depart;
  /* Questions du jour + anciennes questions déjà remplies. */
  function questionsDe(r) { return BS_Q.concat(S.ANCIENNES.filter(function (q) { return r && r[q.k] && (r[q.k].t || r[q.k].n); })); }
  function aideNote() { return '<span class="muted" style="font-size:11px;margin-top:-4px">' + S.AIDE_NOTE + '</span>'; }
  function nomComplet(c) { return String(c.prenom || '') + (c.nom ? ' ' + c.nom : ''); }
  function contacts() { return (st.ct && st.ct.contacts) || []; }
  function contactById(id) { return contacts().filter(function (c) { return c.id === id; })[0]; }
  function actionsDe(id) { return ((st.ct && st.ct.actions) || []).filter(function (a) { return a.contact_id === id; }).sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; }); }
  /* Les notes ne sont pas des échanges avec la personne : elles ne comptent ni pour les rappels ni pour la fraîcheur. */
  var PAS_ECHANGE = { note: 1, lead: 1, prospect: 1, inscrit: 1, perdu: 1 };
  function echanges(id) { return actionsDe(id).filter(function (a) { return !PAS_ECHANGE[a.type]; }); }
  function notesDe(id) { return actionsDe(id).filter(function (a) { return a.type === 'note'; }); }
  /* Fraîcheur du dernier échange : vert jusqu'à 3 jours, orange de 4 à 6, rouge à partir d'une semaine. */
  function fraicheur(c, t) {
    var ex = echanges(c.id), d = ex.length ? ex[ex.length - 1].date : (c.cree_le || S.iso(t));
    var j = Math.max(0, S.daysBetween(S.parse(d), t));
    return { j: j, cls: j >= 7 ? 'rouge' : j >= 4 ? 'orange' : 'vert', txt: j === 0 ? 'Aujourd’hui' : j === 1 ? 'Hier' : 'Il y a ' + j + ' j' };
  }
  function pastille(c, t) {
    if (c.statut === 'perdu' || c.statut === 'inscrit') return '';
    var f = fraicheur(c, t);
    return '<span class="fresh ' + f.cls + '" title="Dernier échange">' + f.txt + '</span>';
  }
  function aFait(acts, type, depuis) { return acts.some(function (a) { return a.type === type && (!depuis || a.date >= depuis); }); }
  function waNum(tel) { var d = String(tel || '').replace(/[^\d+]/g, ''); if (/^\+/.test(d)) return d.slice(1); if (/^0\d{9}$/.test(d)) return '33' + d.slice(1); return d; }
  function telJoli(tel) { var d = String(tel || '').replace(/\D/g, ''); if (/^33\d{9}$/.test(d)) d = '0' + d.slice(2); return /^0\d{9}$/.test(d) ? d.replace(/(\d{2})(?=\d)/g, '$1 ') : String(tel || ''); }
  function waLien(tel) { var n = waNum(tel); return n ? 'https://wa.me/' + n : ''; }
  /* Anniversaire « JJ/MM » ou « AAAA-MM-JJ » : vrai si c'est aujourd'hui. */
  function anniv(a, t) {
    var x = String(a || '').trim(), j, mo;
    var m1 = x.match(/^(\d{1,2})[\/.\-](\d{1,2})/), m2 = x.match(/^\d{4}-(\d{2})-(\d{2})/);
    if (m2) { mo = +m2[1]; j = +m2[2]; } else if (m1) { j = +m1[1]; mo = +m1[2]; } else return false;
    return t.getDate() === j && t.getMonth() + 1 === mo;
  }
  function nouvelAn(t) { return t.getMonth() === 0 && t.getDate() <= 7; }
  function plusJours(iso, n) { return S.iso(S.addDays(S.parse(iso), n)); }
  /* Le rappel du jour pour un contact (ou null), et sa prochaine échéance. */
  function rappel(c, t) {
    var iso = S.iso(t), acts = echanges(c.id), an = String(t.getFullYear()), out = null, next = '';
    var dernier = acts.length ? acts[acts.length - 1].date : (c.cree_le || iso);
    if (c.statut === 'perdu' || c.statut === 'inscrit') return { due: null, next: c.statut === 'perdu' ? 'Plus de relance' : 'Inscrit' };
    if (anniv(c.anniversaire, t) && !aFait(acts, 'anniversaire', an)) out = { type: 'anniversaire', why: 'C’est son anniversaire aujourd’hui' };
    if (c.statut === 'lead') {
      var bd = c.bilan_date || dernier;
      if (!aFait(acts, 'relance_j2', bd)) { if (iso >= plusJours(bd, 2)) out = out || { type: 'relance_j2', why: 'Bilan santé fait le ' + S.dateCourte(S.parse(bd)) + ' · J+2' }; else next = 'Relance J+2 le ' + S.dateCourte(S.parse(plusJours(bd, 2))); }
      else if (!aFait(acts, 'relance_j7', bd)) { if (iso >= plusJours(bd, 7)) out = out || { type: 'relance_j7', why: 'Bilan santé fait le ' + S.dateCourte(S.parse(bd)) + ' · J+7' }; else next = 'Relance J+7 le ' + S.dateCourte(S.parse(plusJours(bd, 7))); }
      else next = 'Relances faites';
      return { due: out, next: next };
    }
    // prospect
    var bp = c.bilan_prevu;
    if (bp && bp >= iso) {
      if (iso >= plusJours(bp, -1) && !aFait(acts, 'confirmer', plusJours(bp, -3))) out = out || { type: 'confirmer', why: 'Bilan santé ' + (bp === iso ? 'aujourd’hui' : 'demain') + ' · à confirmer' };
      next = 'Bilan santé le ' + S.dateCourte(S.parse(bp));
      return { due: out, next: next };
    }
    if (bp && bp < iso) { out = out || { type: 'rappel', why: 'Bilan santé prévu le ' + S.dateCourte(S.parse(bp)) + ', pas encore fait' }; return { due: out, next: '' }; }
    var autres = acts.filter(function (a) { return a.type !== 'contact'; });
    if (!autres.length) {
      if (iso >= plusJours(c.cree_le || iso, 3)) out = out || { type: 'relance', why: 'Pas de nouvelles depuis le premier contact (' + S.dateCourte(S.parse(c.cree_le || iso)) + ')' };
      else next = 'Relance le ' + S.dateCourte(S.parse(plusJours(c.cree_le || iso, 3)));
    } else {
      var j = S.daysBetween(S.parse(dernier), t);
      if (j >= 30) out = out || { type: 'rappel', why: 'Dernier contact il y a ' + j + ' jours' };
      else next = 'Rappel le ' + S.dateCourte(S.parse(plusJours(dernier, 30)));
    }
    return { due: out, next: next };
  }
  /* Clients : anniversaire (colonne anniversaire de la base). */
  function clientsAContacter(t) {
    var an = String(t.getFullYear());
    return st.clients.filter(function (m) { return anniv(m.c.anniversaire, t) && !aFait(actionsDe(m.c.id), 'anniversaire', an); })
      .map(function (m) { return { id: m.c.id, nom: nomComplet(m.c), tel: m.c.whatsapp, type: 'anniversaire', why: 'C’est son anniversaire aujourd’hui' }; });
  }
  function ligneNouvelAn(id, nom, tel) {
    return '<div class="between nyrow"><span class="col" style="gap:1px"><span style="font-size:14px;font-weight:600">' + E(nom) + '</span><span class="soft" style="font-size:12px">' + E(telJoli(tel) || 'Pas de numéro') + '</span></span>' +
      '<span class="row" style="gap:6px">' + (waLien(tel) ? '<a class="sq wa" href="' + E(waLien(tel)) + '" target="_blank" rel="noopener" data-act="walink" aria-label="Ouvrir WhatsApp">' + icWa() + '</a>' : '') +
      '<button class="sq ok" data-act="cfait" data-id="' + E(id) + '" data-v="nouvel_an" aria-label="Fait">✓</button></span></div>';
  }
  function blocNouvelAn(liste) {
    var t = S.today(), an = String(t.getFullYear());
    if (!nouvelAn(t)) return '';
    var rest = liste.filter(function (x) { return !aFait(actionsDe(x.id), 'nouvel_an', an + '-01-01'); });
    var open = !!st.nyOpen;
    return '<div class="nybox"><button class="between" data-act="nyopen" style="background:none;border:none;padding:0;color:#fff;text-align:left;width:100%"><span class="col" style="gap:2px"><span class="over" style="color:#7FB6F0">Nouvel an</span><span style="font-size:15px;font-weight:700">' +
      (rest.length ? rest.length + ' numéro' + (rest.length > 1 ? 's' : '') + ' à contacter' : 'Tout le monde a eu son message') + '</span></span><span style="font-size:12px;color:#7FB6F0;font-weight:700">' + (open ? 'Fermer' : 'Voir la liste') + '</span></button>' +
      (open ? rest.map(function (x) { return ligneNouvelAn(x.id, x.nom, x.tel); }).join('') : '') + '</div>';
  }
  function icWa() { return '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 0 1-13.5 7.8L3 21l1.2-4.4A9 9 0 1 1 21 12z"/></svg>'; }
  function ligneDue(x, act) {
    var tg = TAGS[x.type] || ['À faire', 'rap'];
    return '<div class="cdue' + (tg[1] === 'rel' ? ' rel' : '') + '"><a href="#" class="col" data-act="' + act + '" data-id="' + E(x.id) + '" style="gap:3px;flex:1;min-width:0"><span class="row" style="gap:8px"><span style="font-size:15px;font-weight:700">' + E(x.nom) + '</span>' + (x.fresh || '') + '</span>' +
      '<span class="row" style="gap:6px;flex-wrap:wrap"><span class="ctag ' + tg[1] + '">' + tg[0] + '</span><span class="soft" style="font-size:12px">' + E(x.why) + '</span></span></a>' +
      (waLien(x.tel) ? '<a class="sq wa" href="' + E(waLien(x.tel)) + '" target="_blank" rel="noopener" data-act="walink" aria-label="Ouvrir WhatsApp">' + icWa() + '</a>' : '') +
      '<button class="sq ok full" data-act="cfait" data-id="' + E(x.id) + '" data-v="' + x.type + '" aria-label="Fait">✓</button></div>';
  }
  function blocContacter(dues, tab) {
    var ny = blocNouvelAn(tab === 'clients' ? st.clients.map(function (m) { return { id: m.c.id, nom: nomComplet(m.c), tel: m.c.whatsapp }; }) : []);
    if (!dues.length) return ny;
    return ny + '<span class="over">À contacter · ' + dues.length + '</span>' + dues.map(function (x) { return ligneDue(x, 'open'); }).join('');
  }
  function ongletsCoach() {
    return '<div class="seg seg4">' + [['prospects', 'Prospects'], ['leads', 'Leads'], ['clients', 'Clients'], ['calendrier', 'Calendrier']].map(function (x) {
      return '<button data-act="tab" data-v="' + x[0] + '" class="' + (st.tab === x[0] ? 'on' : '') + '">' + x[1] + '</button>';
    }).join('') + '</div>';
  }
  /* Agenda : rien à dire quand tout va bien (st.ct.agenda absent = script antérieur à la v7). */
  function ligneAgenda() {
    var a = st.ct.agenda; if (!a) return '';
    var txt = a.ok === false ? 'Agenda non relié : les nouveaux rendez-vous « Bilan » n’arrivent pas ici.' :
      (a.incomplets || []).length ? 'Dans ton agenda, ajoute le nom ou le numéro : ' + a.incomplets.map(function (x) { return '« ' + x + ' »'; }).join(', ') : '';
    return txt ? '<span style="font-size:12px;color:#F0A23B;font-weight:600">' + E(txt) + '</span>' : '';
  }
  function vContacts(tab) {
    if (!st.ct) return st.ctErr ? '<div class="card"><span class="h3">Contacts indisponibles</span><span class="soft" style="font-size:13px">' + (/action_inconnue/.test(st.ctErr) ? 'Le script de la base doit être mis à jour (version 4). Demande à Claude la marche à suivre.' : 'Vérifie ta connexion et réessaie.') + '</span></div>' : '<div class="loader" style="min-height:200px"><div class="spin"></div></div>';
    var t = S.today(), statuts = tab === 'leads' ? ['lead'] : ['prospect', 'perdu'];
    var liste = contacts().filter(function (c) { return statuts.indexOf(c.statut || 'prospect') >= 0; });
    var dues = [], rest = [];
    liste.forEach(function (c) {
      var r = rappel(c, t), dernier = actionsDe(c.id).slice(-1)[0];
      if (r.due) dues.push({ id: c.id, nom: nomComplet(c), tel: c.telephone, type: r.due.type, why: r.due.why, fresh: pastille(c, t) });
      else rest.push({ c: c, next: r.next, d: dernier ? dernier.date : c.cree_le || '' });
    });
    rest.sort(function (a, b) { return (a.c.statut === 'perdu') - (b.c.statut === 'perdu') || (a.d < b.d ? 1 : a.d > b.d ? -1 : 0); });
    var ny = blocNouvelAn(liste.map(function (c) { return { id: c.id, nom: nomComplet(c), tel: c.telephone }; }));
    var html = ny + (dues.length ? '<span class="over">À contacter · ' + dues.length + '</span>' + dues.map(function (x) { return ligneDue(x, 'copen'); }).join('') : '');
    if (tab === 'prospects') html = ligneAgenda() + html;
    html += '<span class="over" style="margin-top:4px">' + (tab === 'leads' ? 'Tous tes leads' : 'Tous tes prospects') + '</span>';
    html += rest.length ? rest.map(function (x) {
      var c = x.c, sub = (c.telephone || c.statut === 'perdu' ? '' : 'numéro à ajouter · ') + (c.statut === 'perdu' ? 'Perdu' : c.statut === 'lead' && c.bilan_date ? 'bilan le ' + S.dateCourte(S.parse(c.bilan_date)) : 'contact le ' + S.dateCourte(S.parse(c.cree_le || S.iso(t))));
      return '<a href="#" class="crow' + (c.statut === 'perdu' ? ' lost' : '') + '" data-act="copen" data-id="' + E(c.id) + '"><span class="col" style="gap:2px;min-width:0"><span class="row" style="gap:8px"><span style="font-size:15px;font-weight:700">' + E(nomComplet(c)) + '</span>' + pastille(c, t) + '</span><span class="muted" style="font-size:12px">' + E(sub) + '</span></span>' +
        '<span class="row" style="gap:6px;flex-shrink:0"><span class="muted" style="font-size:11px;text-align:right">' + E(x.next) + '</span>' + ic('chev', 18, 'var(--grey)') + '</span></a>';
    }).join('') : (dues.length ? '' : '<div class="empty">' + (tab === 'leads' ? 'Pas encore de lead. Un prospect devient lead quand tu as fait son bilan santé.' : 'Aucun prospect pour l’instant. Ajoute la première personne avec qui tu as échangé.') + '</div>');
    return html;
  }
  function vContact() {
    var c = contactById(st.pid);
    if (!c) { st.view = 'liste'; return vListe(); }
    var t = S.today(), r = rappel(c, t), acts = actionsDe(c.id).filter(function (a) { return a.type !== 'note'; }).reverse(), lead = c.statut === 'lead';
    var etapes = ['prospect', 'lead'].map(function (k) { var on = (c.statut || 'prospect') === k;
      return '<button data-act="cstat" data-v="' + k + '" class="chip' + (on ? ' on' : '') + '" style="flex:1;border-radius:12px">' + (k === 'lead' ? 'Lead' : 'Prospect') + '</button>'; }).join('');
    var prochaine = r.due ? '<div class="nextbox due"><span class="over" style="color:#FF6B6B">À faire aujourd’hui</span><span style="font-size:14px;font-weight:600">' + E((TAGS[r.due.type] || [''])[0] + ' · ' + r.due.why) + '</span>' +
      '<div class="row" style="gap:8px;margin-top:6px">' + (waLien(c.telephone) ? '<a class="chip" style="display:flex;align-items:center;gap:6px;color:#fff" href="' + E(waLien(c.telephone)) + '" target="_blank" rel="noopener" data-act="walink">' + icWa() + 'WhatsApp</a>' : '') + '<button class="chip on" data-act="cfait" data-id="' + E(c.id) + '" data-v="' + r.due.type + '" style="background:#3DBE7A;border-color:#3DBE7A;color:#0A192F">✓ Fait</button></div></div>'
      : r.next ? '<div class="nextbox"><span class="over">Prochaine action</span><span style="font-size:14px;font-weight:600">' + E(r.next) + '</span></div>' : '';
    var infos = [['Anniversaire', c.anniversaire || '—'], ['Abonné On-Air', c.onair || '—']];
    if (c.offre) infos.push(['Proposé', c.offre]);
    if (c.bilan_prevu && !lead) infos.push(['Bilan santé prévu', S.dateCourte(S.parse(c.bilan_prevu))]);
    return '<main class="screen" style="padding-bottom:40px">' + '<a href="#" data-act="back" class="row soft" style="font-size:13px;min-height:40px">' + ic('back', 20) + (lead ? 'Tes leads' : 'Tes prospects') + '</a>' +
      '<div class="between" style="align-items:flex-end"><div class="col" style="gap:3px;min-width:0"><span class="h1" style="font-size:26px">' + E(nomComplet(c)) + '</span><span class="row" style="gap:8px"><span class="soft" style="font-size:12px">' + E(telJoli(c.telephone) || 'Pas de numéro') + '</span>' + pastille(c, t) + '</span></div>' +
      '<button class="chip" data-act="cedit" style="height:36px">Modifier</button></div>' +
      '<div class="col" style="gap:8px"><span class="over">Étape</span><div class="row" style="gap:6px">' + etapes + '</div>' +
      '<div class="row" style="gap:6px"><button class="chip" data-act="insopen" style="flex:1;border-radius:12px;border-color:#3DBE7A;color:#3DBE7A">Inscrit → client</button><button class="chip" data-act="cstat" data-v="perdu" style="flex:1;border-radius:12px' + (c.statut === 'perdu' ? ';background:var(--slate);color:#fff' : '') + '">Perdu</button></div></div>' +
      (c.bilan ? '<button class="btn ghost" data-act="bsopen">VOIR LE BILAN SANTÉ</button>' : '<button class="btn" data-act="bsopen">FAIRE LE BILAN SANTÉ</button>') +
      prochaine +
      '<div class="card" style="gap:8px"><span class="over">Infos</span>' + infos.map(function (x) { return '<div class="between" style="font-size:13px"><span class="muted">' + E(x[0]) + '</span><span style="font-weight:600;text-align:right">' + E(x[1]) + '</span></div>'; }).join('') + '</div>' +
      '<div class="card" style="gap:10px"><span class="over">Notes</span>' +
        '<textarea class="field" id="cnote" rows="2" maxlength="200" placeholder="Ce qu’il faut retenir : objectif, dispo, ce qui le freine…" style="min-height:70px;font-size:14px;line-height:1.45"></textarea>' +
        '<button class="chip" data-act="cnoteadd" style="align-self:flex-end;height:36px">Ajouter la note</button>' +
        notesDe(c.id).slice().reverse().map(function (n) { return '<div class="col" style="gap:2px;border-top:1px solid var(--line);padding-top:8px"><span style="font-size:14px;line-height:1.45;white-space:pre-wrap">' + E(n.detail) + '</span><span class="muted" style="font-size:11px">' + E(S.dateLongue(S.parse(n.date))) + '</span></div>'; }).join('') + '</div>' +
      '<div class="col" style="gap:0"><span class="over" style="padding-bottom:8px">Historique</span>' + (acts.length ? acts.map(function (a, i) {
        return '<div class="row" style="gap:12px;align-items:stretch"><span class="hrail"><i' + (i === 0 ? ' class="on"' : '') + '></i>' + (i < acts.length - 1 ? '<b></b>' : '') + '</span><span class="col" style="gap:1px;padding-bottom:12px"><span style="font-size:13px;font-weight:600">' + E((ACT_LIB[a.type] || a.type) + (a.type === 'bilan_prevu' && a.detail ? ' le ' + S.dateCourte(S.parse(a.detail)) : a.type === 'contact' && a.detail === 'Agenda' ? ' · Agenda' : '')) + '</span><span class="muted" style="font-size:11px">' + E(S.dateLongue(S.parse(a.date))) + '</span></span></div>';
      }).join('') : '<span class="muted" style="font-size:13px">Rien pour l’instant.</span>') + '</div></main>';
  }
  function vContactForm() {
    var f = st.cf;
    function champ(k, lab, ph, type) { return '<label class="soft" style="font-size:13px;font-weight:600;display:flex;flex-direction:column;gap:6px">' + lab + '<input class="field" data-cf="' + k + '" ' + (type ? 'type="' + type + '" ' : '') + 'value="' + E(f[k] || '') + '" placeholder="' + E(ph || '') + '" style="text-align:left;padding:0 12px;height:48px"></label>'; }
    return '<main class="screen" style="padding-bottom:40px"><a href="#" data-act="cfclose" class="row soft" style="font-size:13px;min-height:40px">' + ic('back', 20) + 'Annuler</a>' +
      '<span class="h1">' + (f.id ? 'Modifier' : 'Nouveau contact') + '</span>' +
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">' + champ('prenom', 'Prénom') + champ('nom', 'Nom') + '</div>' +
      '<label class="soft" style="font-size:13px;font-weight:600;display:flex;flex-direction:column;gap:6px">Téléphone (WhatsApp)<input class="field" data-cf="telephone" data-fmt="tel" type="tel" inputmode="tel" value="' + E(telJoli(f.telephone)) + '" placeholder="06 12 34 56 78" style="text-align:left;padding:0 12px;height:48px"></label>' +
      champ('bilan_prevu', 'Bilan santé prévu le', '', 'date') +
      '<button class="btn" data-act="cfsave">ENREGISTRER</button></main>';
  }
  function lireCF() { root.querySelectorAll('[data-cf]').forEach(function (el) { var k = el.getAttribute('data-cf'); st.cf[k] = k === 'telephone' ? telBrut(el.value) : el.value.trim(); }); }
  /* Téléphone : on garde les chiffres seuls ; les espaces ne sont que de l'affichage. */
  function telBrut(v) { var x = String(v || '').trim(); return (x.charAt(0) === '+' ? '+' : '') + x.replace(/\D/g, ''); }
  function telSaisie(v) { var b = telBrut(v), plus = b.charAt(0) === '+', d = plus ? b.slice(1) : b; return (plus ? '+' : '') + d.replace(/(\d{2})(?=\d)/g, '$1 '); }
  function annivSaisie(v) { var d = String(v || '').replace(/\D/g, '').slice(0, 4); return d.length > 2 ? d.slice(0, 2) + '/' + d.slice(2) : d; }
  function vBilanSante() {
    var c = contactById(st.pid), bs = st.bs;
    var qs = questionsDe(bs.r).map(function (q) {
      var cur = bs.r[q.k] || {};
      return '<div class="col" style="gap:10px;border-top:1px solid var(--line);padding-top:16px"><span style="font-size:16px;font-weight:600;line-height:1.4">' + E(q.q) + '</span>' + (q.n ? aideNote() : '') +
        (q.n ? '<div class="row" style="gap:6px">' + [1, 2, 3, 4, 5].map(function (v) { var on = +cur.n === v; return '<button data-act="bsnote" data-k="' + q.k + '" data-v="' + v + '" aria-pressed="' + on + '" style="width:44px;height:44px;border-radius:12px;border:2px solid ' + (on ? 'var(--red);background:var(--red);color:#fff' : 'var(--edge);background:transparent;color:var(--soft)') + ';font-family:Oswald,sans-serif;font-size:18px;font-weight:600;padding:0">' + v + '</button>'; }).join('') + '</div>' : '') +
        '<textarea class="field" data-bs="' + q.k + '" rows="4" style="min-height:100px;font-size:15px;line-height:1.5">' + E(cur.t || '') + '</textarea></div>';
    }).join('');
    var dejaLead = c.statut === 'lead' && !!c.bilan;
    return '<main class="screen" style="padding-bottom:40px"><a href="#" data-act="bsclose" class="row soft" style="font-size:13px;min-height:40px">' + ic('back', 20) + E(nomComplet(c)) + '</a>' +
      '<div class="col"><span class="over">' + (c.statut === 'lead' ? 'Lead' : 'Prospect') + ' · ' + S.dateLongue(S.parse(c.bilan_date || S.iso(S.today()))) + ' · en salle</span><span class="h1">Bilan santé gratuit</span></div>' +
      '<div class="card" style="gap:4px"><span class="h3">Échange</span>' +
        qs +
        '<div class="col" style="gap:10px;border-top:1px solid var(--line);padding-top:16px"><span style="font-size:16px;font-weight:600;line-height:1.4">Ta date d’anniversaire</span><input class="field" id="bs_anniv" data-fmt="anniv" inputmode="numeric" value="' + E(bs.anniv || '') + '" placeholder="JJ/MM" style="width:120px;height:48px;font-size:17px;font-weight:700"></div>' + '</div>' +
      '<div class="card" style="gap:12px"><span class="h3">Ce que je lui propose</span><div class="row" style="gap:6px;flex-wrap:wrap">' + OFFRES.map(function (x) { return '<button class="chip' + (bs.offre === x ? ' on' : '') + '" data-act="bsoffre" data-v="' + E(x) + '">' + E(x) + '</button>'; }).join('') + '</div>' +
      '<div class="between" style="border-top:1px solid var(--line);padding-top:10px"><span class="soft" style="font-size:13px">Abonné On-Air</span><div class="row" style="gap:6px">' + ['Oui', 'Non'].map(function (x) { return '<button class="chip' + (bs.onair === x ? ' on' : '') + '" data-act="bsonair" data-v="' + x + '" style="height:36px">' + x + '</button>'; }).join('') + '</div></div></div>' +
      (dejaLead ? '' : '<div class="card swcard' + (bs.lead ? ' on' : '') + '"><span class="col" style="gap:3px"><span style="font-size:15px;font-weight:700">Passer en lead</span><span class="muted" style="font-size:12px">' + (bs.lead ? 'Il passe dans tes leads : relances J+2 et J+7' : 'Il reste prospect : rappel dans 30 jours') + '</span></span>' +
        '<button class="switch' + (bs.lead ? ' on' : '') + '" data-act="bslead" role="switch" aria-checked="' + bs.lead + '" aria-label="Passer en lead"><i></i></button></div>') +
      '<button class="btn" data-act="bssave">' + (dejaLead ? 'ENREGISTRER' : 'TERMINER LE BILAN') + '</button></main>';
  }
  /* ---------- Inscription : un contact devient client, son espace est créé par le script (28/12/2026) ---------- */
  var FORMULES = ['Saga', 'Autonomie', 'Duo', 'À la séance'];
  var REPAS_CHOIX = [['2', '2'], ['3', '3'], ['4', '4'], ['5', '5'], ['0', 'Pas de suivi']];
  function lundis() { var t = S.today(), l = S.addDays(t, -((t.getDay() + 6) % 7)); return [0, 7, 14, 21].map(function (n) { return S.addDays(l, n); }); }
  function ouvrirInscription(c) {
    var f = String(c.offre || '').split(' · ')[0];
    st.ins = { formule: FORMULES.indexOf(f) >= 0 ? f : '', debut: S.iso(lundis()[1]), repas: '3', h: [['Pas', '7 000 pas'], ['Sommeil', '23 h – 7 h'], ['', '']] };
    st.view = 'inscription'; window.scrollTo(0, 0); render();
  }
  function lireIns() { root.querySelectorAll('[data-ih]').forEach(function (el) { var p = el.getAttribute('data-ih').split('-'); st.ins.h[+p[0]][+p[1]] = el.value.trim(); }); }
  function vInscription() {
    var c = contactById(st.pid), n = st.ins;
    if (!c || !n) { st.view = 'liste'; return vListe(); }
    var seance = n.formule === 'À la séance';
    function choix(act, liste, val) { return '<div class="row" style="gap:6px;flex-wrap:wrap">' + liste.map(function (x) { return '<button class="chip' + (val === x[0] ? ' on' : '') + '" data-act="' + act + '" data-v="' + E(x[0]) + '" aria-pressed="' + (val === x[0]) + '">' + E(x[1]) + '</button>'; }).join('') + '</div>'; }
    var ls = lundis();
    return '<main class="screen" style="padding-bottom:40px"><a href="#" data-act="insclose" class="row soft" style="font-size:13px;min-height:40px">' + ic('back', 20) + E(nomComplet(c)) + '</a>' +
      '<div class="col"><span class="over">Nouveau client</span><span class="h1">Inscrire ' + E(c.prenom) + '</span></div>' +
      '<div class="card" style="gap:10px"><span class="h3">Formule</span>' + choix('insform', FORMULES.map(function (x) { return [x, x]; }), n.formule) + '</div>' +
      (seance ? '<div class="card"><span class="soft" style="font-size:13px;line-height:1.45">À la séance : pas de programme ni de suivi, donc pas d’espace dans l’appli.</span></div>' :
        '<div class="card" style="gap:10px"><span class="h3">Début de la semaine 1</span>' + choix('insdeb', ls.map(function (d, i) { return [S.iso(d), (i === 0 && S.iso(d) === S.iso(S.today()) ? 'Aujourd’hui' : 'Lun. ' + S.dateCourte(d))]; }), n.debut) + '</div>' +
        '<div class="card" style="gap:10px"><span class="h3">Repas à cocher par jour</span>' + choix('insrep', REPAS_CHOIX, n.repas) + '</div>' +
        '<div class="card" style="gap:10px"><span class="h3">Habitudes</span><span class="muted" style="font-size:12px">Laisse vide pour en avoir moins de 3.</span>' + n.h.map(function (h, i) {
          return '<div style="display:grid;grid-template-columns:1fr 1.2fr;gap:8px"><input class="field" data-ih="' + i + '-0" maxlength="40" aria-label="Habitude ' + (i + 1) + '" value="' + E(h[0]) + '" placeholder="Habitude ' + (i + 1) + '" style="text-align:left;padding:0 12px"><input class="field" data-ih="' + i + '-1" maxlength="60" aria-label="Objectif ' + (i + 1) + '" value="' + E(h[1]) + '" placeholder="Objectif" style="text-align:left;padding:0 12px"></div>'; }).join('') + '</div>') +
      '<button class="btn" data-act="inssave">' + (seance ? 'MARQUER COMME INSCRIT' : 'CRÉER SON ESPACE') + '</button></main>';
  }
  function vInscrit() {
    var o = st.insOk; if (!o) { st.view = 'liste'; return vListe(); }
    var txt = 'Voici ton espace Saga Trainings, il est personnel : ' + o.lien;
    return '<main class="screen" style="padding-bottom:40px"><a href="#" data-act="insfin" class="row soft" style="font-size:13px;min-height:40px">' + ic('back', 20) + 'Tes clients</a>' +
      '<div class="col"><span class="over">' + E(o.nom) + '</span><span class="h1">' + (o.deja ? 'Espace déjà créé' : 'Espace créé') + '</span></div>' +
      '<div class="card" style="gap:12px"><span class="h3">Son lien personnel</span><span class="soft" style="font-size:13px;line-height:1.45;word-break:break-all">' + E(o.lien) + '</span>' +
      '<a class="btn" style="display:flex;align-items:center;justify-content:center;gap:8px" href="' + E(waLien(o.tel) + '?text=' + encodeURIComponent(txt)) + '" target="_blank" rel="noopener" data-act="walink">' + icWa() + 'ENVOYER SUR WHATSAPP</a>' +
      '<button class="btn ghost" data-act="inscopie">COPIER LE LIEN</button></div>' +
      '<div class="nextbox"><span class="over">Prochaine action</span><span style="font-size:14px;font-weight:600">Programme à faire : le rappel est dans tes clients</span></div></main>';
  }
  /* Rappel « Programme à faire » : rien d'écrit pour la semaine prochaine (ou pour la semaine 1). Disparaît quand les séances sont écrites. */
  function programmeAFaire(m, t) {
    if (m.c.formule === 'À la séance') return null;
    var avant = S.daysBetween(m.debut, t) < 0, cur = avant ? 0 : S.semaineCourante(m, t), der = 0;
    m.seances.forEach(function (s) { der = Math.max(der, +s.semaine || 0); });
    if (der > cur) return null;
    if (!der) return { rang: 0, why: 'Rien d’écrit · semaine 1 ' + (avant ? 'le ' : 'commencée le ') + S.dateCourte(m.debut) };
    var fin = S.addDays(m.debut, der * 7 - 1);
    return { rang: der < cur ? 1 : 2, why: (der < cur ? 'Programme terminé le ' : 'Programme écrit jusqu’au ') + S.dateCourte(fin) };
  }
  function blocProgrammes(t) {
    var l = st.clients.map(function (m) { return { m: m, p: programmeAFaire(m, t) }; }).filter(function (x) { return x.p; }).sort(function (a, b) { return a.p.rang - b.p.rang; });
    if (!l.length) return '';
    return '<span class="over">Programmes à faire · ' + l.length + '</span>' + l.map(function (x) {
      return '<a href="#" class="cdue' + (x.p.rang < 2 ? ' rel' : '') + '" data-act="open" data-id="' + E(x.m.c.id) + '"><span class="col" style="gap:3px;flex:1;min-width:0"><span style="font-size:15px;font-weight:700">' + E(nomComplet(x.m.c)) + '</span><span class="row" style="gap:6px;flex-wrap:wrap"><span class="ctag ' + (x.p.rang < 2 ? 'rel' : 'rap') + '">Programme</span><span class="soft" style="font-size:12px">' + E(x.p.why) + '</span></span></span>' + ic('chev', 18, 'var(--grey)') + '</a>'; }).join('');
  }
  function lireBS() { var an = document.getElementById('bs_anniv'); if (an) st.bs.anniv = an.value.trim(); root.querySelectorAll('[data-bs]').forEach(function (el) { var k = el.getAttribute('data-bs'); (st.bs.r[k] = st.bs.r[k] || {}).t = el.value; }); }
  /* Écriture locale immédiate, puis envoi au script. */
  function ajouterAction(id, type, detail) {
    var a = { contact_id: id, type: type, date: S.iso(S.today()), detail: detail || '' };
    if (st.ct) st.ct.actions.push(a);
    ecrireCt('coach.action', { token: st.token, contact_id: id, type: type, date: a.date, detail: a.detail });
  }
  function ecrireCt(action, payload) {
    st.pending = (st.pending || 0) + 1;
    return S.api(action, payload).then(function (r) { st.pending--; if (!st.pending) loadContacts(); return r; })
      .catch(function (e) { st.pending--; toast(/action_inconnue/.test(String(e.message)) ? 'Le script doit être mis à jour (version 4)' : 'Pas enregistré, vérifie ta connexion'); });
  }

  /* ---------- Événements ---------- */
  root.addEventListener('click', function (ev) {
    var el = ev.target.closest('[data-act]'); if (!el) return;
    var a = el.getAttribute('data-act'), id = el.getAttribute('data-id');
    if (a === 'closebg') { if (ev.target === el) { st.adj = null; render(); } return; }
    if (el.tagName === 'A' && a !== 'wa' && a !== 'walink') ev.preventDefault();
    var m = st.view === 'fiche' || st.view === 'bilan' || st.view === 'bilans' || st.view === 'edit' ? client() : null, v = el.getAttribute('data-v');
    switch (a) {
      case 'retry': start(); break;
      case 'create':
        var p1 = document.getElementById('pw').value, p2 = document.getElementById('pw2').value;
        if (p1.length < 8) return toast('8 caractères minimum');
        if (p1 !== p2) return toast('Les deux mots de passe sont différents');
        loader(); S.api('coach.setPassword', { password: p1 }).then(connecte).catch(function (e) { toast('Erreur : ' + e.message); start(); }); break;
      case 'login':
        var pw = document.getElementById('pw').value; if (!pw) return;
        el.disabled = true;
        S.api('coach.login', { password: pw }).then(connecte).catch(function () { el.disabled = false; toast('Mot de passe incorrect'); }); break;
      case 'refresh': load(); break;
      case 'open': st.cid = id; st.view = 'fiche'; st.wk = null; st.day = null; st.ex = null; window.scrollTo(0, 0); render(); break;
      case 'back': if (st.view === 'contact') { var cx = contactById(st.pid); if (cx) st.tab = cx.statut === 'lead' ? 'leads' : 'prospects'; } st.view = 'liste'; render(); break;
      case 'walink': break;
      case 'nyopen': st.nyOpen = !st.nyOpen; render(); break;
      case 'copen': st.pid = id; st.view = 'contact'; window.scrollTo(0, 0); render(); break;
      case 'cnew': st.cf = { statut: st.tab === 'leads' ? 'lead' : 'prospect' }; st.view = 'cform'; window.scrollTo(0, 0); render(); break;
      case 'cedit': var c0 = contactById(st.pid); st.cf = Object.assign({}, c0); st.cfBp0 = c0.bilan_prevu || ''; st.view = 'cform'; window.scrollTo(0, 0); render(); break;
      case 'cfclose': st.view = st.cf && st.cf.id ? 'contact' : 'liste'; render(); break;
      case 'cfsave':
        lireCF(); var f = st.cf;
        if (!f.prenom) return toast('Le prénom, au moins');
        var pl = { token: st.token, id: f.id || '', prenom: f.prenom, nom: f.nom || '', telephone: f.telephone || '', anniversaire: f.anniversaire || '', bilan_prevu: f.bilan_prevu || '', statut: f.statut || 'prospect' };
        var ancien = f.id ? contactById(f.id) : null;
        if (!st.ct) st.ct = { contacts: [], actions: [] };
        if (ancien) { Object.assign(ancien, pl); delete ancien.token; }
        var tmpId = f.id || 'tmp' + Date.now();
        if (!ancien) { st.ct.contacts.push(Object.assign({}, pl, { id: tmpId, cree_le: S.iso(S.today()), token: undefined })); st.ct.actions.push({ contact_id: tmpId, type: 'contact', date: S.iso(S.today()), detail: '' }); }
        st.pid = tmpId; st.view = 'contact'; render(); toast('Contact enregistré');
        ecrireCt('coach.saveContact', pl).then(function (o) {
          if (!f.id && o && o.id) { st.ct.contacts.forEach(function (x) { if (x.id === tmpId) x.id = o.id; }); st.ct.actions.forEach(function (x) { if (x.contact_id === tmpId) x.contact_id = o.id; }); if (st.pid === tmpId) st.pid = o.id;
            if (pl.bilan_prevu) ajouterAction(o.id, 'bilan_prevu', pl.bilan_prevu); }
          else if (f.id && pl.bilan_prevu && (!ancien || pl.bilan_prevu !== st.cfBp0)) ajouterAction(f.id, 'bilan_prevu', pl.bilan_prevu);
        });
        break;
      case 'cstat':
        var cc = contactById(st.pid); if (!cc || cc.statut === v) return;
        cc.statut = v; ajouterAction(cc.id, v);
        ecrireCt('coach.saveContact', { token: st.token, id: cc.id, statut: v });
        toast(v === 'perdu' ? 'Plus de relance' : v === 'lead' ? 'Passé en lead' : 'Repassé en prospect');
        render(); break;
      case 'senew': ouvrirSeance(m, null); break;
      case 'seopen': ouvrirSeance(m, seanceById(m, id)); break;
      case 'seclose': st.se = null; st.view = 'fiche'; window.scrollTo(0, 0); render(); break;
      case 'seadd': lireSE(); var ne = preparerLignes(nouvelExo(v));
        if (v === 'course') ne.lignes = [['Échauffement', '', ''], ['Corps de séance', '', ''], ['Retour au calme', '', '']];
        st.se.ex = st.se.ex.filter(function (e) { return e.id || e.nom || genre(e) !== 'exo' || v === 'classique'; }); st.se.ex.push(ne); redessinerSE(); break;
      case 'sewod': lireSE(); st.se.ex[+id].format = v; redessinerSE(); break;
      case 'selin': lireSE(); st.se.ex[+id].lignes.push(['', '', '']); redessinerSE(); break;
      case 'selout': lireSE(); st.se.ex[+id].lignes.splice(+v, 1); redessinerSE(); break;
      case 'secop': lireSE(); st.se.copie = v; redessinerSE(); break;
      case 'sejusq': lireSE(); st.se.jusqua = +v; redessinerSE(); break;
      case 'sedel':
        lireSE(); var xs = st.se.ex[+v];
        if (xs.id && m.series[xs.id]) return toast('Des séries sont déjà notées sur cet exercice');
        st.se.ex.splice(+v, 1); redessinerSE(); break;
      case 'seup': case 'sedown':
        lireSE(); var i1 = +v, i2 = a === 'seup' ? i1 - 1 : i1 + 1; if (!st.se.ex[i2]) return;
        var tmpE = st.se.ex[i1]; st.se.ex[i1] = st.se.ex[i2]; st.se.ex[i2] = tmpE; redessinerSE(); break;
      case 'setype': lireSE(); st.se.ex[+id].type = v; redessinerSE(); break;
      case 'seavec': lireSE(); st.se.avec = !st.se.avec; redessinerSE(); break;
      case 'sejour': lireSE(); st.se.date = st.se.date === v && !st.se.date0 ? '' : v; redessinerSE(); break;
      case 'sesave':
        lireSE(); var z = st.se, exs = preparerExos(z.ex);
        if (!z.nom) return toast('Donne un nom à la séance');
        if (!exs.length) return toast('Ajoute au moins un exercice');
        if (z.ex.some(function (e) { return genre(e) !== 'wod' && (e.id || genre(e) === 'cardio') && !e.nom; })) return toast('Donne un nom à chaque exercice et cardio');
        var ren = z.copie === 'noms' ? z.ex.filter(function (e) { return e.nom0 && e.nom && e.nom0 !== e.nom; }).map(function (e) { return [e.nom0, e.nom]; }) : [];
        envoyerProg(el, 'coach.saveSeance', { seance_id: z.id, semaine: z.semaine, jour: z.jour, nom: z.nom, avec_coach: z.avec ? 'oui' : 'non', date: z.date !== z.date0 ? z.date : '', exercices: exs, renommer: ren, jusqua: z.copie === 'identique' ? z.jusqua : '' }, function (r) {
          integrer(m, r); st.se = null; st.view = 'fiche'; st.day = r.seances[0].id;  render(); toast(r.sautees ? 'Enregistrée. Déjà commencées, non touchées : ' + r.sautees : 'Séance enregistrée'); }); break;
      case 'sesup':
        lireSE(); if (!st.se.sup) { st.se.sup = true; redessinerSE(); return; }
        var sid = st.se.id;
        envoyerProg(el, 'coach.supprimerSeance', { seance_id: sid }, function () { integrer(m, { seances: [], exercices: [] }, sid); st.se = null; st.view = 'fiche'; render(); toast('Séance supprimée'); }); break;
      case 'secopie':
        envoyerProg(el, 'coach.copierSemaine', { semaine: +v }, function (r) { integrer(m, r); st.wk = +v + 1; st.day = null; render(); toast('Semaine copiée'); }); break;
      case 'insopen': var ci = contactById(st.pid); if (ci) ouvrirInscription(ci); break;
      case 'insclose': st.view = 'contact'; window.scrollTo(0, 0); render(); break;
      case 'insform': case 'insdeb': case 'insrep':
        lireIns(); st.ins[a === 'insform' ? 'formule' : a === 'insdeb' ? 'debut' : 'repas'] = v;
        var y6 = window.scrollY; render(); window.scrollTo(0, y6); break;
      case 'inssave':
        lireIns(); var ck = contactById(st.pid), ni = st.ins;
        if (!ni.formule) return toast('Choisis la formule');
        if (/^tmp/.test(ck.id)) return toast('Contact en cours d’enregistrement, réessaie');
        if (ni.formule === 'À la séance') {
          ck.statut = 'inscrit'; ck.offre = ni.formule; ajouterAction(ck.id, 'inscrit');
          ecrireCt('coach.saveContact', { token: st.token, id: ck.id, statut: 'inscrit', offre: ni.formule });
          st.view = 'liste'; render(); toast('Marqué comme inscrit'); break;
        }
        if (waNum(ck.telephone).length < 9) return toast('Ajoute d’abord son numéro (Modifier)');
        var hs = ni.h.filter(function (h) { return h[0]; });
        el.disabled = true; el.textContent = 'CRÉATION…';
        S.api('coach.inscrire', { token: st.token, contact_id: ck.id, formule: ni.formule, date_debut: ni.debut, repas_par_jour: ni.repas, whatsapp: waNum(ck.telephone), habitudes: hs }).then(function (o) {
          ck.statut = 'inscrit';
          st.insOk = { nom: nomComplet(ck), tel: ck.telephone, deja: o.deja, lien: location.origin + '/app/?c=' + o.jeton };
          st.tab = 'clients'; st.view = 'inscrit'; window.scrollTo(0, 0); render(); load(true);
        }).catch(function (e) {
          el.disabled = false; el.textContent = 'CRÉER SON ESPACE';
          toast(/action_inconnue/.test(String(e.message)) ? 'Le script doit être mis à jour (version 6)' : 'Pas créé, vérifie ta connexion');
        }); break;
      case 'inscopie':
        (navigator.clipboard ? navigator.clipboard.writeText(st.insOk.lien) : Promise.reject()).then(function () { toast('Lien copié'); }).catch(function () { toast('Copie impossible : sélectionne le lien'); }); break;
      case 'insfin': st.insOk = null; st.view = 'liste'; st.tab = 'clients'; render(); break;
      case 'cnoteadd':
        var tn = document.getElementById('cnote'), txt = tn ? tn.value.trim() : '';
        if (!txt) return toast('Écris ta note d’abord');
        ajouterAction(st.pid, 'note', txt.slice(0, 200)); toast('Note ajoutée'); render(); break;
      case 'cfait':
        ajouterAction(id, v); toast('Noté'); render(); break;
      case 'bsopen':
        var cb = contactById(st.pid), lu0 = {}; try { lu0 = JSON.parse(cb.bilan || '{}') || {}; } catch (x) { lu0 = {}; }
        st.bs = { r: lu0, offre: cb.offre || '', onair: cb.onair || '', lead: true, anniv: cb.anniversaire || '' }; st.view = 'bsante'; window.scrollTo(0, 0); render(); break;
      case 'bsclose': st.view = 'contact'; window.scrollTo(0, 0); render(); break;
      case 'bsnote': lireBS(); var kk = el.getAttribute('data-k'); (st.bs.r[kk] = st.bs.r[kk] || {}).n = +v; var yy = window.scrollY; render(); window.scrollTo(0, yy); break;
      case 'bsoffre': lireBS(); st.bs.offre = st.bs.offre === v ? '' : v; var y3 = window.scrollY; render(); window.scrollTo(0, y3); break;
      case 'bsonair': lireBS(); st.bs.onair = v; var y4 = window.scrollY; render(); window.scrollTo(0, y4); break;
      case 'bslead': lireBS(); st.bs.lead = !st.bs.lead; var y5 = window.scrollY; render(); window.scrollTo(0, y5); break;
      case 'bssave':
        lireBS(); var cs = contactById(st.pid), dl = cs.statut === 'lead' && !!cs.bilan, passe = !dl && st.bs.lead;
        var jb = JSON.stringify(st.bs.r);
        if ((st.bs.anniv || '') !== (cs.anniversaire || '')) { cs.anniversaire = st.bs.anniv; ecrireCt('coach.saveContact', { token: st.token, id: cs.id, anniversaire: st.bs.anniv || '' }); }
        cs.bilan = jb; cs.offre = st.bs.offre; cs.onair = st.bs.onair; if (!dl) cs.bilan_date = S.iso(S.today());
        if (passe) cs.statut = 'lead';
        if (!dl && st.ct) st.ct.actions.push({ contact_id: cs.id, type: 'bilan_fait', date: S.iso(S.today()), detail: passe ? 'lead' : '' });
        st.view = 'contact'; if (passe) st.tab = 'leads'; window.scrollTo(0, 0); render(); toast(passe ? 'Bilan enregistré · passé en lead' : 'Bilan enregistré');
        if (dl) ecrireCt('coach.saveBilanSante', { token: st.token, contact_id: cs.id, bilan: jb, offre: cs.offre, onair: cs.onair, maj: true });
        else ecrireCt('coach.saveBilanSante', { token: st.token, contact_id: cs.id, bilan: jb, offre: cs.offre, onair: cs.onair, lead: passe });
        break;
      case 'tab':
        var ancienT = ['prospects', 'leads', 'clients', 'calendrier'].indexOf(st.tab), nouvT = ['prospects', 'leads', 'clients', 'calendrier'].indexOf(v);
        // Sans View Transitions (vieux navigateurs), seul le contenu sous les onglets glisse.
        st.tabAnim = document.startViewTransition ? '' : (nouvT > ancienT ? 'r' : 'l');
        st.tab = v; render(); st.tabAnim = ''; break;
      case 'wk': var nwk = +el.getAttribute('data-v'); st.wkAnim = nwk > st.wk ? 'r' : nwk < st.wk ? 'l' : ''; st.wk = nwk; st.day = null; st.ex = null; render(); st.wkAnim = ''; break;
      case 'day': st.day = st.day === id ? null : id; st.ex = null; st.anim = id; render(); st.anim = null; break;
      case 'ex': st.ex = st.ex === id ? null : id; st.anim = id; render(); st.anim = null; break;
      case 'quick':
        var txt = el.getAttribute('data-v');
        marquer(m, id, txt === '👍' ? '👍' : txt); toast('Réponse envoyée'); break;
      case 'wa': marquer(m, id, ''); break;
      case 'adjust': st.adj = { msgId: id, exId: el.getAttribute('data-ex') }; marquer(m, id, null); render(); break;
      case 'closeadj': st.adj = null; render(); break;
      case 'bilan':
        if (!m.bilans[v] && S.daysBetween(S.today(), S.parse(v)) > 2) return;
        var lu = S.lireBilan(m.bilans[v]) || { r: {}, m: {}, reg: '' };
        st.bdRetour = st.view === 'bilans' ? 'bilans' : 'fiche';
        var tl = lu.t && lu.t.length ? lu.t : null;
        if (!tl) { var avant = Object.keys(m.bilans).filter(function (d) { return d < v; }).sort().reverse().map(function (d) { return S.lireBilan(m.bilans[d]); }).filter(function (b) { return b.t.length; })[0]; tl = avant ? avant.t.map(function (x) { return [x[0], '']; }) : S.TESTS_DEFAUT.map(function (n) { return [n, '']; }); }
        st.bd = { tests: tl.map(function (x) { return [x[0], x[1]]; }), date: v, saga: +(el.getAttribute('data-s') || st.cmpSaga || sagaDeDate(m, v)), titre: (m.bilans[v] && m.bilans[v].titre) || el.getAttribute('data-t'), r: JSON.parse(JSON.stringify(lu.r)), m: Object.assign({}, lu.m), reg: lu.reg };
        st.view = 'bilan'; window.scrollTo(0, 0); render(); break;
      case 'bnote':
        lireFormBilan(); var bk = el.getAttribute('data-k'); (st.bd.r[bk] = st.bd.r[bk] || {}).n = +v;
        var y0 = window.scrollY; render(); window.scrollTo(0, y0); break;
      case 'btestadd': lireFormBilan(); st.bd.tests.push(['', '']); var y1 = window.scrollY; render(); window.scrollTo(0, y1); break;
      case 'btestdel': lireFormBilan(); st.bd.tests.splice(+v, 1); var y2 = window.scrollY; render(); window.scrollTo(0, y2); break;
      case 'bilans': st.cmpSaga = +v; st.view = 'bilans'; window.scrollTo(0, 0); render(); break;
      case 'bfermer': st.view = st.view === 'bilan' ? (st.bdRetour || 'fiche') : 'fiche'; window.scrollTo(0, 0); render(); break;
      case 'bsave':
        lireFormBilan(); var b = st.bd;
        var tests = b.tests.filter(function (x) { return String(x[0]).trim(); }).map(function (x) { return String(x[0]).trim().replace(/\|/g, '/') + ' | ' + String(x[1]).trim().replace(/\|/g, '/'); }).join('\n');
        var payload = { token: st.token, client_id: m.c.id, date: b.date, titre: b.titre, reponses: JSON.stringify(b.r), poids: String(b.m.poids || '').trim(), taille: String(b.m.taille || '').trim(), photos: String(b.m.photos || '').trim(), tests: tests, regularite: String(b.reg || '').trim() };
        if (estDepart(m, b.date)) { var sd = santeDe(m); if (sd) { payload.reponses = JSON.stringify(reponsesClient(sd.r)); var pm = m.bilans[b.date] || {}; payload.poids = pm.poids || ''; payload.taille = pm.taille || ''; var parClient = true; } }
        m.bilans[b.date] = { date: b.date, titre: b.titre, reponses: payload.reponses, poids: payload.poids, taille: payload.taille, photos: payload.photos, tests: tests, regularite: payload.regularite };
        st.cmpSaga = b.saga; st.view = 'bilans'; window.scrollTo(0, 0); render(); toast('Bilan enregistré');
        if (parClient) { delete payload.poids; delete payload.taille; }
        ecrire('coach.saveBilan', payload); break;
      case 'savecue':
        var cue = document.getElementById('cue').value.trim(), e = exById(m, st.adj.exId), nx = S.prochainSimilaire(m, e);
        if (nx) { nx.ex.consigne = cue; ecrire('coach.setConsigne', { token: st.token, exercice_id: nx.ex.id, consigne: cue }); }
        else ecrire('coach.setConsigne', { token: st.token, client_id: m.c.id, exercice: e.nom, consigne: cue });
        st.adj = null; render(); toast(nx ? 'Consigne mise à jour' : 'Consigne gardée en attente'); break;
    }
  });

  function marquer(m, msgId, reponse) {
    var x = m.msgs.filter(function (y) { return y.id === msgId; })[0]; if (!x) return;
    x.lu = 'oui'; if (reponse) x.reponse = reponse;
    render();
    ecrire('coach.reply', { token: st.token, message_id: msgId, reponse: reponse || '' });
  }
  function ecrire(action, payload) {
    st.pending = (st.pending || 0) + 1; st.wseq = (st.wseq || 0) + 1;
    return S.api(action, payload).then(function () { st.pending--; if (!st.pending) load(true); })
      .catch(function () { st.pending--; toast('Pas enregistré, vérifie ta connexion'); });
  }
  function connecte(r) { st.token = r.token; try { localStorage.setItem('saga_coach', r.token); } catch (e) {} load(); }

  root.addEventListener('input', function (ev) {
    var el = ev.target, f = el.getAttribute && el.getAttribute('data-fmt');
    if (!f) return;
    var avant = el.value, pos = el.selectionStart, chiffresAvant = avant.slice(0, pos).replace(/\D/g, '').length;
    var apres = f === 'tel' ? telSaisie(avant) : annivSaisie(avant);
    if (apres === avant) return;
    el.value = apres;
    var i = 0, n = 0; while (i < apres.length && n < chiffresAvant) { if (/\d/.test(apres.charAt(i))) n++; i++; }
    try { el.setSelectionRange(i, i); } catch (e) {}
  });
  root.addEventListener('keydown', function (ev) {
    if (ev.key === 'Enter' && (ev.target.id === 'pw' || ev.target.id === 'pw2')) { var b = root.querySelector('[data-act=login],[data-act=create]'); if (b) b.click(); }
  });
  document.addEventListener('visibilitychange', function () { if (!document.hidden && st.token && st.clients.length) load(true); });

  start();
  if ('serviceWorker' in navigator && !window.SAGA_MOCK) navigator.serviceWorker.register('/sw.js').catch(function () {});
})();
