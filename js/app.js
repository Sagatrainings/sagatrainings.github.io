/* Saga Trainings — application client */
(function () {
  'use strict';
  var S = window.Saga, E = S.esc;
  var root = document.getElementById('app');
  var st = { m: null, view: 'accueil', open: {}, sheet: null, run: null, timer: null, histWeek: null, planDraft: null, editHab: null, ser: {}, jour: null, seanceId: null };

  /* ---------- Icônes ---------- */
  var I = {
    home: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>',
    cal: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
    leaf: '<path d="M12 21c-4-2-7-6-7-10a7 7 0 0 1 14 0c0 4-3 8-7 10z"/><path d="M12 8v6"/>',
    book: '<path d="M4 19V5a2 2 0 0 1 2-2h12v18H6a2 2 0 0 1-2-2z"/><path d="M8 7h6M8 11h6"/>',
    chev: '<path d="M9 6l6 6-6 6"/>', back: '<path d="M15 6l-6 6 6 6"/>', down: '<path d="M6 9l6 6 6-6"/>',
    check: '<path d="M5 12l5 5 9-10"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
    plus: '<path d="M12 5v14M5 12h14"/>', reset: '<path d="M4 12a8 8 0 1 0 3-6.2"/><path d="M4 4v4h4"/>',
    video: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M10 9l5 3-5 3z"/>'
  };
  function ic(name, size, color, sw) {
    return '<svg width="' + (size || 20) + '" height="' + (size || 20) + '" viewBox="0 0 24 24" fill="none" stroke="' + (color || 'currentColor') + '" stroke-width="' + (sw || 2) + '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + I[name] + '</svg>';
  }

  function toast(msg) {
    var t = document.createElement('div'); t.className = 'toast'; t.textContent = msg;
    document.body.appendChild(t); setTimeout(function () { t.remove(); }, 2400);
  }

  /* ---------- Jeton et installation ---------- */
  function jeton() {
    var q = new URLSearchParams(location.search).get('c');
    if (q) { try { localStorage.setItem('saga_jeton', q); } catch (e) {} return q; }
    try { return localStorage.getItem('saga_jeton'); } catch (e) { return null; }
  }
  var JETON = jeton();
  /* Android : manifeste fixe (l'appli installée retrouve le lien grâce au stockage local).
     iPhone : pas de manifeste, l'écran d'accueil garde l'adresse complète avec le lien personnel. */
  function manifest() {
    var ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    if (ios) return;
    var l = document.createElement('link'); l.rel = 'manifest'; l.href = '/app/manifest.webmanifest?v=4';
    document.head.appendChild(l);
  }

  /* ---------- Chargement ----------
     Affichage immédiat depuis la mémoire du téléphone, puis mise à jour discrète depuis la base. */
  var CK = 'saga_cache_' + (JETON || '');
  function lireCache() { try { return JSON.parse(localStorage.getItem(CK) || 'null'); } catch (e) { return null; } }
  function ecrireCache(d) { try { localStorage.setItem(CK, JSON.stringify(d)); } catch (e) {} }
  function occupe() {
    var a = document.activeElement;
    return !!st.sheet || st.view === 'workout' || (a && /INPUT|TEXTAREA|SELECT/.test(a.tagName));
  }
  function load(silent) {
    if (!silent) {
      var c = lireCache();
      if (c) { st.m = S.model(c); reprendreVue(); autoPlanning(); render(); silent = true; }
      else root.innerHTML = '<div class="loader"><div class="spin"></div>Chargement de ta saga…</div>';
    }
    var seq = st.wseq || 0, premier = !st.m;
    return S.api('client.load', { jeton: JETON }).then(function (d) {
      ecrireCache(d);
      if ((st.pending || 0) > 0 || (st.wseq || 0) !== seq) { setTimeout(function () { load(true); }, 1500); return; }
      if (!premier && occupe()) { setTimeout(function () { load(true); }, 3000); return; }
      st.m = S.model(d);
      if (premier) { reprendreVue(); autoPlanning(); }
      render();
    }).catch(function (e) {
      if (!premier && String(e.message).indexOf('lien_invalide') < 0) return; // hors ligne : on garde l'affichage en mémoire
      root.innerHTML = '<div class="loader">' + avatar(110, 'coach-gene') + '<div class="h2">Oups</div><div class="soft" style="text-align:center;max-width:300px">' +
        (String(e.message).indexOf('lien_invalide') >= 0 ? 'Ce lien ne fonctionne pas. Demande à ton coach ton lien personnel.' : 'Impossible de charger tes données. Vérifie ta connexion et réessaie.') +
        '</div><button class="btn" style="max-width:240px" data-act="reload">RÉESSAYER</button></div>';
    });
  }

  function save(action, payload) {
    payload.jeton = JETON;
    st.pending = (st.pending || 0) + 1; st.wseq = (st.wseq || 0) + 1;
    return S.api(action, payload).then(function (r) {
      st.pending--; if (!st.pending) load(true); return r;
    }).catch(function () { st.pending--; toast('Pas enregistré : vérifie ta connexion'); throw new Error('save'); });
  }

  /* Planning : à partir du dimanche, tant que la semaine suivante n'est pas verrouillée. */
  function planningAFaire() {
    var m = st.m, t = S.today();
    var cur = S.semaineCourante(m, t);
    var cible = t.getDay() === 0 ? cur + 1 : null;
    if (S.daysBetween(m.debut, t) < 0) cible = 1; // avant le début : planifier la semaine 1
    if (!cible) {
      // Semaine en cours jamais planifiée : la proposer aussi.
      var ssC = S.seancesSemaine(m, cur);
      if (ssC.length && ssC.every(function (s) { return !m.plan[s.id]; })) cible = cur;
    }
    if (!cible) return null;
    var ss = S.seancesSemaine(m, cible);
    if (!ss.length) return null;
    var lock = ss.every(function (s) { return m.plan[s.id] && m.plan[s.id].verrouille === 'oui'; });
    return lock ? null : cible;
  }
  /* Après un rechargement de la page, on revient sur l'écran où l'on était. */
  function reprendreVue() {
    if (st.vueReprise) return; st.vueReprise = true;
    try {
      var s = JSON.parse(sessionStorage.getItem('sagaVue') || 'null');
      if (s && s.v) { st.view = s.v; if (s.v === 'passee') { if (s.w) st.histWeek = s.w; else st.view = 'historique'; } if (s.v === 'seance') { if (s.s) st.seanceId = s.s; else st.view = 'semaine'; } }
    } catch (e) {}
  }
  function autoPlanning() { var n = planningAFaire(); if (n) openPlanning(n); }

  function openPlanning(n) {
    var m = st.m, draft = {};
    S.seancesSemaine(m, n).forEach(function (s) { var p = m.plan[s.id]; if (p && p.date) draft[s.id] = p.date; });
    st.planDraft = { n: n, picks: draft, locked: S.seancesSemaine(m, n).every(function (s) { return m.plan[s.id] && m.plan[s.id].verrouille === 'oui'; }) };
    st.view = 'planning';
  }

  /* ---------- Rendu ---------- */
  function render() {
    var v = st.view, h;
    if (v === 'semaine') h = vSemaine();
    else if (v === 'seance') h = vSeance();
    else if (v === 'nutrition') h = vNutrition();
    else if (v === 'historique') h = vHistorique();
    else if (v === 'passee') h = vPassee();
    else if (v === 'workout') h = vWorkout();
    else if (v === 'planning') h = vPlanning();
    else if (v === 'bravo') h = vBravo();
    else if (v === 'bilan') h = vBilan();
    else if (v === 'bilanfait') h = vBilanFait();
    else if (v === 'bilancourbe') h = vCourbe();
    else h = vAccueil();
    var full = v === 'workout' || v === 'planning' || v === 'bravo' || v === 'bilan' || v === 'bilanfait' || v === 'bilancourbe' || v === 'seance';
    var key = v + '|' + (st.histWeek || '') + '|' + (v === 'seance' ? st.seanceId : ''), sk = st.sheet ? st.sheet.type + (st.sheet.id || '') : '';
    var onglets = ['accueil', 'semaine', 'nutrition', 'historique'], prof = { passee: 1, seance: 1, planning: 1, bilan: 1, bilanfait: 1, bilancourbe: 2, workout: 2, bravo: 2 };
    var pos = { key: key, lvl: prof[v] || 0, idx: onglets.indexOf(v) };
    var fermeVolet = !sk && st.lastSheet && key === st.lastKey;
    root.classList.toggle('static', key === st.lastKey);
    root.classList.toggle('sheetstatic', !!sk && sk === st.lastSheet);
    st.lastKey = key; st.lastSheet = sk;
    var avant = st.lastPos; st.lastPos = pos;
    var html = h + (full ? '' : nav()) + (st.sheet ? vSheet() : '');
    S.fermerPuis(root, fermeVolet, function () { S.anime(root, avant, pos, function () {
      root.innerHTML = html;
      if (v === 'bravo') setTimeout(function () { var b = document.getElementById('bbar'); if (b && st.bravo) b.style.width = st.bravo.apres.toFixed(1) + '%'; }, 60);
      if (tuto) tutoAfficher(); else tutoVerifier();
    }); });
    st.anim = null;
    try { if (['accueil', 'semaine', 'seance', 'nutrition', 'historique', 'passee'].indexOf(v) >= 0) sessionStorage.setItem('sagaVue', JSON.stringify({ v: v, w: st.histWeek, s: st.seanceId })); } catch (e) {}
    histo();
  }

  S.swipeRetour(root, function () { return st.lastPos && st.lastPos.lvl > 0 && !tuto; }, function () {
    if (st.view === 'bilancourbe') { st.view = 'bilanfait'; window.scrollTo(0, 0); render(); return; }
    if (histo.profondeur() > 0) { history.back(); return; }
    var parent = { seance: 'semaine', passee: 'historique', workout: 'seance' }[st.view] || 'accueil';
    if (st.view === 'workout') stopTimer();
    st.view = parent; window.scrollTo(0, 0); render();
  });
  var histo = S.historique({
    key: function () { return (st.view === 'bilanfait' || st.view === 'bilancourbe' ? 'bilan' : st.view) + '|' + (st.histWeek || '') + '|' + (st.view === 'seance' ? st.seanceId : '') + '|' + (st.sheet ? st.sheet.type + (st.sheet.id || '') : ''); },
    snap: function () { return { view: st.view, histWeek: st.histWeek, sheet: st.sheet, run: st.run, seanceId: st.seanceId }; },
    restore: function (s) {
      if (s.view !== st.view) { stopTimer(); window.scrollTo(0, 0); }
      st.view = s.view; st.histWeek = s.histWeek; st.sheet = s.sheet; if (s.seanceId) st.seanceId = s.seanceId;
      if (s.view === 'workout' && s.run && (!st.run || st.run.id !== s.run.id)) st.run = { id: s.run.id, running: false, before: 0, startAt: 0 };
      render();
    }
  });

  function nav() {
    var tabs = [['accueil', 'home', 'Accueil'], ['semaine', 'cal', 'Semaine'], ['nutrition', 'leaf', 'Suivi'], ['historique', 'book', 'Historique']];
    var cur = st.view === 'passee' ? 'historique' : st.view === 'seance' ? 'semaine' : st.view;
    return '<nav class="nav"><div class="in">' + tabs.map(function (t) {
      return '<a href="#" data-act="go" data-v="' + t[0] + '" class="' + (cur === t[0] ? 'on' : '') + '">' + ic(t[1], 24) + t[2] + '</a>';
    }).join('') + '</div></nav>';
  }

  function backLink(label, act, v) {
    return '<a href="#" data-act="' + act + '" data-v="' + (v || '') + '" class="row soft" style="font-size:13px;min-height:40px">' + ic('back', 20) + E(label) + '</a>';
  }

  /* Accueil : la journée (séance, repas, habitudes), puis le chapitre */
  function avatar(size, img) {
    size = size || 40;
    return '<img class="avatar" src="/img/' + (img || 'coach-tete') + '.png" width="' + size + '" height="' + size + '" style="width:' + size + 'px;height:' + size + 'px" alt="" aria-hidden="true">';
  }
  function bulle(contenu, act) {
    return '<div class="bubblerow">' + avatar(40) + '<div class="bubble' + (act ? ' closable' : '') + '">' + contenu +
      (act ? '<button class="bx" data-act="' + act + '" aria-label="Fermer">' + ic('x', 14, '#0A192F', 2.5) + '</button>' : '') + '</div></div>';
  }
  function itemJour(i, lab, titre, act, v) {
    var attrs = 'href="#" data-act="' + act + '" data-v="' + E(v || '') + '"';
    if (i === 0) return '<a ' + attrs + ' class="dayitem first"><span class="col" style="gap:2px"><span class="over" style="color:#fff">' + E(lab) + '</span><span class="oswald" style="font-size:22px">' + E(titre) + '</span></span>' + ic('chev', 26, '#fff', 2.2) + '</a>';
    return '<a ' + attrs + ' class="dayitem"><span class="col" style="gap:2px"><span class="over">' + E(lab) + '</span><span class="oswald" style="font-size:19px">' + E(titre) + '</span></span>' + ic('chev', 22, 'var(--soft)', 2.2) + '</a>';
  }
  function chapitreInfo(m, t) {
    var p = S.progression(m, t);
    var pct = Math.min(100, Math.max(0, (p.xp - p.seuilBas) / (p.seuilHaut - p.seuilBas) * 100));
    return { p: p, pct: pct };
  }
  /* Bilan de départ : le client ajoute son tour de taille et son poids pendant la première semaine. */
  function carteMesures(m, t) {
    var j = S.daysBetween(m.debut, t), r = m.bilans[S.iso(m.debut)] || {};
    if (j < 0 || j > 6 || (r.poids && r.taille && !st.mesEdit)) return '';
    var d = st.mesD || (st.mesD = { taille: r.taille || '', poids: r.poids || '' });
    function champ(k, lab, u, aide) {
      return '<div class="between" style="border-top:1px solid var(--line);padding-top:10px"><span class="col" style="gap:2px"><span style="font-size:14px;font-weight:600">' + lab + '</span>' + (aide ? '<span class="muted" style="font-size:11px">' + aide + '</span>' : '') + '</span><span class="row" style="gap:6px"><input class="field" data-mes="' + k + '" aria-label="' + lab + '" inputmode="decimal" placeholder="—" value="' + E(d[k]) + '" style="width:84px;height:48px;font-size:18px;font-weight:700"><span class="soft" style="font-size:13px;width:20px">' + u + '</span></span></div>';
    }
    return '<div class="card" style="border-radius:20px;gap:10px"><div class="col" style="gap:2px"><span class="over">Ton bilan de départ</span><span class="h2" style="font-size:20px">Tes mesures</span></div>' +
      champ('taille', 'Tour de taille', 'cm', 'Au niveau du nombril') + champ('poids', 'Poids', 'kg') +
      '<button class="btn" data-act="mesures" style="height:48px">ENREGISTRER</button></div>';
  }
  root.addEventListener('input', function (e) { var k = e.target.getAttribute && e.target.getAttribute('data-mes'); if (k && st.mesD) st.mesD[k] = e.target.value; });
  function vAccueil() {
    var m = st.m, t = S.today(), iso = S.iso(t), ci = chapitreInfo(m, t), p = ci.p, cur = p.semaine;
    var avant = S.daysBetween(m.debut, t) < 0;
    var items = [], plan = planningAFaire();
    if (S.bilanOuvert(m, t) && !m.bilansSem[cur]) items.push(['À faire ce week-end', 'TON BILAN DE LA SEMAINE', 'bilan', 'accueil']);
    if (plan) items.push([avant ? 'Ta première semaine' : plan === cur ? 'Ta semaine' : 'Ta semaine prochaine', 'PLACE TES SÉANCES', 'plan', plan]);
    S.seancesSemaine(m, Math.max(cur, 1)).forEach(function (s) {
      var d = S.datePrevue(m, s);
      if (d && S.iso(d) === iso && !S.faite(m, s)) items.push([(items.length ? 'Ensuite' : 'Aujourd\'hui') + ' · ' + (s.avec_coach === 'oui' ? 'avec le coach' : 'en autonomie'), String(s.nom).toUpperCase(), 'seance', s.id]);
    });
    var retard = S.enRetard(m, t);
    if (retard.length === 1) items.push(['À rattraper', String(retard[0].nom).toUpperCase(), 'seance', retard[0].id]);
    else if (retard.length > 1) items.push(['À rattraper', retard.length + ' SÉANCES', 'go', 'semaine']);
    var jour = items.length ? items.map(function (x, i) { return itemJour(i, x[0], x[1], x[2], x[3]); }).join('')
      : '<div class="dayitem"><span class="col" style="gap:2px"><span class="over">Aujourd\'hui</span><span class="oswald soft" style="font-size:22px">' + (S.seancesSemaine(m, Math.max(cur, 1)).some(function (s) { var d = S.datePrevue(m, s); return d && S.iso(d) === iso; }) ? 'SÉANCE FAITE' : 'REPOS') + '</span></span></div>';
    var courts = S.repasCourts(m);
    var repas = m.repasNoms.map(function (nom, i) {
      var k = iso + '#' + (i + 1), v = m.repas[k] || '';
      return '<button data-act="cycle" data-id="' + k + '" style="' + (m.nRepas >= 5 ? 'font-size:11px' : '') + '" class="mtile ' + (v === 'ok' ? 'ok' : '') + (st.anim === k ? ' pop' : '') + '" aria-label="' + E(nom) + '">' + (v === 'ok' ? ic('check', 18, '#fff', 3) : '') + '<span>' + E(courts[i]) + '</span></button>';
    }).join('');
    var habs = m.habActives.map(function (h) {
      var on = !!m.hab[iso + '#' + h.n];
      return '<button data-act="hab" data-n="' + h.n + '" class="htile' + (on ? ' on' : '') + '" aria-pressed="' + on + '">' + (on ? ic('check', 16, '#fff', 3) : '') + '<span>' + E(h.label) + '</span></button>';
    }).join('');
    var serie = S.serie(m, p);
    return '<main class="screen">' +
      '<div class="between" style="align-items:flex-end"><div class="col"><span class="muted" style="font-size:13px">Salut</span><span class="h1">' + E(m.c.prenom) + '</span></div>' +
      '<span class="over" style="text-align:right">' + (avant ? 'Début le ' + S.dateCourte(m.debut) : 'Saga ' + p.saga + ' · semaine ' + p.semaineSaga + ' sur 16') + '</span></div>' +
      (st.bulleAccueil && !st.bulleFermee ? bulle(E(st.bulleAccueil), 'closebulle') : '') +
      '<div class="card" style="padding:0;gap:0;overflow:hidden;border-radius:20px">' + jour +
      '<div class="col" style="gap:14px;padding:14px">' +
      (m.nRepas ? '<div style="display:grid;grid-template-columns:repeat(' + m.nRepas + ',minmax(0,1fr));gap:6px">' + repas + '</div>' : '') +
      (habs ? '<div style="display:grid;grid-template-columns:repeat(' + m.habActives.length + ',minmax(0,1fr));gap:6px">' + habs + '</div>' : '') +
      '</div></div>' +
      carteMesures(m, t) +
      '<div class="card" style="border-radius:20px;gap:10px"><div class="row" style="gap:14px"><span class="oswald" style="font-size:56px;line-height:1;font-weight:700">' + p.chapitre + '</span>' +
      '<div class="col"><span class="over">Chapitre</span><span class="h2" style="font-size:22px">' + E(p.chapitre ? p.nom : 'Ton histoire commence') + '</span></div></div>' +
      '<div class="bar" style="height:10px"><i style="width:' + ci.pct.toFixed(1) + '%"></i></div>' +
      '<span class="muted" style="font-size:12px">Prochain : Ch. ' + p.suivant + ' · ' + E(S.nomChapitre(p.suivant)) + '</span>' +
      (serie.cours || serie.record ? '<div style="border-top:1px solid var(--line);padding-top:10px;font-size:12px"><b>' + serie.cours + ' semaine' + (serie.cours > 1 ? 's' : '') + ' d\'affilée</b><span class="muted"> · record ' + serie.record + '</span></div>' : '') +
      '</div></main>';
  }
  function barre(label, detail, frac) {
    return '<div class="col" style="gap:5px"><div class="between" style="font-size:12px"><span style="font-weight:600">' + label + '</span><span class="soft">' + E(detail) + '</span></div><div class="bar" style="height:6px"><i style="width:' + Math.round(Math.max(0, Math.min(1, frac)) * 100) + '%"></i></div></div>';
  }

  /* Semaine : bande des 7 jours, puis les séances du jour touché */
  function seanceTexte(s) {
    var ex = st.m.exos[s.id] || [], f = ex.length === 1 ? String(ex[0].format || '').toLowerCase() : '';
    if (f === 'course') return /rameur|v[ée]lo|bike|ski|assault|elliptique|escalier|ergo|natation/i.test(ex[0].nom) ? 'Cardio' : 'Course';
    if (['amrap', 'emom', 'fortime', 'hiit'].indexOf(f) >= 0) return 'Cardio';
    var n = groupes(ex).length;
    return (s.avec_coach === 'oui' ? 'Avec le coach' : 'En autonomie') + (n ? ' · ' + n + ' exercice' + (n > 1 ? 's' : '') : '');
  }
  function vSemaine() {
    var m = st.m, t = S.today(), cur = Math.max(1, S.semaineCourante(m, t));
    var lun = S.lundi(m, cur), ss = S.seancesSemaine(m, cur), p = S.progression(m, t), isoT = S.iso(t);
    var fin = S.addDays(lun, 6);
    if (!st.jour || st.jour < S.iso(lun) || st.jour > S.iso(fin)) st.jour = isoT >= S.iso(lun) && isoT <= S.iso(fin) ? isoT : S.iso(lun);
    var faites = ss.filter(function (s) { return S.faite(m, s); }).length;
    var days = '';
    for (var i = 0; i < 7; i++) {
      var d = S.addDays(lun, i), iso = S.iso(d), on = iso === st.jour;
      var here = ss.filter(function (s) { var pd = S.datePrevue(m, s); return pd && S.iso(pd) === iso; });
      var dots = here.slice(0, 3).map(function (s) {
        var c = S.faite(m, s) ? (on ? '#fff' : '#3DBE7A') : (iso < isoT ? (on ? '#fff' : 'var(--red)') : (on ? 'rgba(255,255,255,.55)' : 'var(--blue-l)'));
        return '<i style="background:' + c + '"></i>';
      }).join('');
      days += '<button class="dpill' + (on ? ' on' : '') + (iso === isoT ? ' today' : '') + '" data-act="jour" data-v="' + iso + '" aria-pressed="' + on + '"><span class="dl">' + S.jourCourt(d).charAt(0) + '</span><span class="dn">' + d.getDate() + '</span><span class="dd">' + dots + '</span></button>';
    }
    var jour = S.parse(st.jour);
    var duJour = S.parDate(m, ss.filter(function (s) { var pd = S.datePrevue(m, s); return pd && S.iso(pd) === st.jour; }));
    var premier = -1; duJour.forEach(function (s, i) { if (premier < 0 && !S.faite(m, s)) premier = i; });
    var cartes = duJour.map(function (s, i) {
      var done = S.faite(m, s), late = !done && st.jour < isoT, first = i === premier && st.jour === isoT;
      var over = (duJour.length > 1 ? 'Séance ' + (i + 1) + ' sur ' + duJour.length : (done ? 'Faite' : late ? 'À rattraper' : st.jour === isoT ? 'Aujourd’hui' : 'Prévue'));
      return '<a href="#" class="scard' + (first ? ' first' : done ? ' done' : late ? ' late' : '') + '" data-act="seance" data-v="' + E(s.id) + '">' +
        '<span class="col" style="gap:3px;min-width:0"><span class="sover">' + E(over) + '</span><span class="oswald" style="font-size:21px;line-height:1.15">' + E(s.nom) + '</span><span class="ssub">' + E(seanceTexte(s)) + '</span></span>' +
        (done ? '<span class="okc">' + ic('check', 16, '#0A192F', 3) + '</span>' : ic('chev', 22, first ? '#fff' : 'var(--soft)', 2.2)) + '</a>';
    }).join('');
    if (!duJour.length) cartes = '<div class="card" style="padding:22px 18px"><span class="oswald soft" style="font-size:22px">REPOS</span><span class="muted" style="font-size:13px">Rien de prévu. Profite, récupère.</span></div>';
    var aPlacer = ss.filter(function (s) { return !S.datePrevue(m, s); });
    var placer = aPlacer.length ? '<span class="over" style="margin-top:6px">À placer dans ta semaine</span>' + aPlacer.map(function (s) {
      return '<a href="#" class="scard" data-act="seance" data-v="' + E(s.id) + '"><span class="col" style="gap:3px"><span class="oswald" style="font-size:19px">' + E(s.nom) + '</span><span class="ssub">' + E(seanceTexte(s)) + '</span></span>' + ic('chev', 22, 'var(--soft)', 2.2) + '</a>';
    }).join('') : '';
    var locked = ss.length && ss.every(function (s) { return m.plan[s.id] && m.plan[s.id].verrouille === 'oui'; });
    var lockLine = ss.length ? '<div class="row muted" style="font-size:11px">' + ic('lock', 14) + '<span>' + (locked ? 'Planning verrouillé · ' : 'Planning pas encore verrouillé · ') + '</span><a href="#" data-act="plan" data-v="' + cur + '" class="soft" style="text-decoration:underline">' + (locked ? 'modifier' : 'placer mes séances') + '</a></div>' : '';
    if (!ss.length) cartes = '<div class="empty">Pas encore de séances programmées cette semaine. Ton coach les prépare.</div>';
    return '<main class="screen"><div class="between" style="align-items:flex-end"><div class="col"><span class="over">Saga ' + p.saga + ' · semaine ' + p.semaineSaga + '</span><span class="h1">Ta semaine</span></div>' +
      (ss.length ? '<span class="soft" style="font-size:12px;font-weight:600">' + faites + ' / ' + ss.length + ' faites</span>' : '') + '</div>' +
      '<div class="col" style="gap:8px"><div class="days7">' + days + '</div>' + lockLine + '</div>' +
      '<div class="col glisse' + (st.jourAnim ? ' g' + st.jourAnim : '') + '" style="gap:14px"><div class="col" style="gap:2px"><span class="over">' + (st.jour === isoT ? 'Aujourd’hui' : st.jour < isoT ? 'Passé' : 'À venir') + '</span><span class="oswald" style="font-size:22px">' + S.dateLongue(jour).toUpperCase() + '</span></div>' +
      cartes + '</div>' + placer + '</main>';
  }

  function estAujourdhui(s) { var d = S.datePrevue(st.m, s); return d && S.iso(d) === S.iso(S.today()); }

  /* ---------- Séance série par série ---------- */
  var WODS = ['amrap', 'emom', 'fortime', 'hiit'];
  function estForce(e) { return String(e.format).toLowerCase() === 'force' || /force|principal/i.test(e.bloc || '') || S.cible(e.cible).pct !== null; }
  /* Regroupe « Dips · top set », « Dips · back-off »… en une carte ; « Superset » dans le bloc = une carte à deux exercices. */
  function groupes(exos) {
    var out = [];
    exos.forEach(function (e) {
      var f = String(e.format || 'classique').toLowerCase(), last = out[out.length - 1];
      if (f === 'course' || WODS.indexOf(f) >= 0) { out.push({ type: f === 'course' ? 'course' : 'wod', ex: [e] }); return; }
      if (/superset/i.test(e.bloc || '')) {
        if (last && last.type === 'ss' && last.bloc === e.bloc) last.ex.push(e); else out.push({ type: 'ss', bloc: e.bloc, ex: [e] });
        return;
      }
      var base = S.nomBase(e.nom).base.trim().toLowerCase();
      if (last && last.type === 'exo' && last.base === base) last.ex.push(e);
      else out.push({ type: 'exo', base: base, ex: [e] });
    });
    return out;
  }
  /* Lignes de séries d'un exercice : objectif, valeurs saisies ou proposées. */
  function lignesSeries(e) {
    var m = st.m, c = S.cible(e.cible), n = c.n || 1, force = estForce(e), sr = m.series[e.id] || {};
    var max = c.pct ? S.maxBilan(m, e.nom) : 0;
    var prop = max ? Math.round(max * c.pct / 100 / 2.5) * 2.5 : S.derniereCharge(m, e);
    var propKg = prop ? S.kgTexte(prop) : '';
    var repsObj = /^\d+$/.test(c.reps) ? c.reps : '';
    var sous = S.nomBase(e.nom).sous, out = [], prec = S.derniereFois(m, e);
    for (var k = 1; k <= n; k++) {
      var key = e.id + '#' + k, dr = st.ser[key] || {}, sv = sr[k] || {};
      var kg = dr.kg !== undefined ? dr.kg : (sv.kg || (force ? '' : propKg));
      var reps = dr.reps !== undefined ? dr.reps : (sv.reps || '');
      var rpe = dr.rpe !== undefined ? dr.rpe : (sv.rpe || '');
      out.push({ e: e, k: k, prec: prec, key: key, kg: kg, kgPh: force ? (propKg || 'kg') : (propKg ? propKg : 'kg'), kgProp: force ? propKg : '',
        reps: reps, repsPh: c.reps || 'reps', repsObj: repsObj, rpe: rpe,
        obj: (c.reps ? c.reps + ' reps' : 'Série'), objSous: sous ? sous : (c.pct ? String(c.pct).replace('.', ',') + ' %' : (c.rpe ? '@' + c.rpe : '')) });
    }
    return out;
  }
  function serieFaite(l) { return !!((l.reps || l.repsObj) && l.rpe); }
  function ligneSerieHtml(l, i) {
    var done = serieFaite(l); l.num = i + 1;
    return '<div class="srow' + (done ? ' done' : '') + '" data-key="' + E(l.key) + '">' +
      '<span class="snum" data-n="' + l.num + '">' + (done ? '✓' : l.num) + '</span>' +
      '<span class="sobj"><span>' + E(l.obj) + '</span><small>' + E(l.objSous) + '</small></span>' +
      '<input class="sin" data-act="sval" data-k="kg" data-key="' + E(l.key) + '" inputmode="decimal" aria-label="Charge en kg" placeholder="' + E(l.kgPh) + '" value="' + E(l.kg) + '">' +
      '<input class="sin" data-act="sval" data-k="reps" data-key="' + E(l.key) + '" inputmode="numeric" aria-label="Répétitions" placeholder="' + E(l.repsPh) + '" value="' + E(l.reps) + '">' +
      '<button class="srpe' + (l.rpe ? ' has' : '') + '" data-act="rpeopen" data-v="' + E(l.key) + '" aria-label="Choisir le RPE">' + (l.rpe ? E(S.rpeCourt(l.rpe)) : 'RPE') + '</button>' + rappelSerie(l) + '</div>';
  }
  function enteteExo(e, titre, lab) {
    var c = S.cible(e.cible), force = estForce(e), noted = st.m.msgs.some(function (x) { return x.type_cible === 'exercice' && x.cible_id === e.id; });
    return '<div class="col" style="gap:4px"><div class="between" style="gap:10px"><span class="row" style="gap:8px;flex-wrap:wrap;min-width:0">' + (lab ? '<span class="sslab">' + E(lab) + '</span>' : '') +
      '<span class="oswald" style="font-size:20px;text-transform:none">' + E(titre) + '</span><span class="etag ' + (emomDe(e) || force ? 'force' : 'muscu') + '">' + (emomDe(e) ? 'EMOM' : force ? 'Force' : 'Muscu') + '</span></span>' +
      boutonVoir(e) + '</div>' +
      '<span class="soft" style="font-size:13px;font-weight:600">' + E(String(e.cible || '').replace(/\s*@[\d,\-–]+/, '')) + (c.rpe ? ' <span style="color:#fff;font-weight:700">@' + E(c.rpe) + '</span>' : '') + '</span></div>';
  }
  /* EMOM avec charges : « Deadlift · E2MOM » = une série toutes les 2 min. Minuteur dans la carte, au-dessus des séries. */
  function emomDe(e) {
    var x = String(e.nom || '').match(/\be(\d*)mom\b/i), n = S.cible(e.cible).n;
    return x && n ? { min: +x[1] || 1, n: n } : null;
  }
  function emomEtat(e) {
    var c = emomDe(e), w = st.emom && st.emom.id === e.id ? st.emom : { running: false, before: 0 }, tour = c.min * 60, total = tour * c.n;
    var el = Math.min(total, w.before + (w.running ? (Date.now() - w.startAt) / 1000 : 0)), fini = el >= total;
    var i = Math.min(c.n - 1, Math.floor(el / tour)), reste = fini ? 0 : Math.ceil(tour - (el - i * tour));
    return { c: c, w: w, el: el, total: total, fini: fini, i: i, txt: ('0' + Math.floor(reste / 60)).slice(-2) + ':' + ('0' + reste % 60).slice(-2), pct: (el / total * 100).toFixed(1) };
  }
  function emomHtml(e) {
    var c = emomDe(e), s = st.m.seances.filter(function (x) { return x.id === e.seance_id; })[0];
    if (!c || (s && S.faite(st.m, s))) return '';
    var t = emomEtat(e);
    return '<div class="emom"><div class="between" style="gap:10px"><div class="col" style="gap:2px"><span class="over" id="emn">Série ' + (t.i + 1) + ' / ' + c.n + '</span><span class="oswald emclock" id="emc">' + t.txt + '</span></div>' +
      '<div class="row" style="gap:8px"><button class="btn" data-act="emgo" data-id="' + E(e.id) + '" style="width:120px">' + (t.fini ? 'TERMINÉ' : t.w.running ? 'PAUSE' : t.el ? 'REPRENDRE' : 'GO') + '</button>' +
      '<button class="x" data-act="emreset" aria-label="Remettre à zéro">' + ic('reset', 18, '#fff') + '</button></div></div>' +
      '<div class="bar" style="height:5px"><i id="emb" style="animation:none;width:' + t.pct + '%"></i></div>' +
      '<span class="soft" style="font-size:12px">1 série toutes les ' + (c.min > 1 ? c.min + ' min' : '60 s') + ' · ' + c.min * c.n + ' min au total</span></div>';
  }
  var emTimer = null;
  function emStop() { clearInterval(emTimer); emTimer = null; keepAwake(false); }
  function emTick() {
    var w = st.emom, e = w && findEx(w.id);
    if (!e || !w.running || st.view !== 'seance' || st.seanceId !== e.seance_id) { if (w) w.running = false; st.emom = null; emStop(); return; }
    var t = emomEtat(e);
    if (t.fini) { w.before = t.total; w.running = false; emStop(); beep(3); if (!st.sheet) render(); return; }
    if (t.i !== w.tour) { w.tour = t.i; beep(2); }
    var a = document.getElementById('emc'), b = document.getElementById('emn'), d = document.getElementById('emb');
    if (a) a.textContent = t.txt;
    if (b) b.textContent = 'Série ' + (t.i + 1) + ' / ' + t.c.n;
    if (d) d.style.width = t.pct + '%';
  }
  function emBouton(id) {
    var e = findEx(id); if (!e || !emomDe(e)) return;
    if (!st.emom || st.emom.id !== id) st.emom = { id: id, running: false, before: 0, startAt: 0, tour: 0 };
    var w = st.emom;
    if (emomEtat(e).fini) return;
    if (w.running) { w.before += (Date.now() - w.startAt) / 1000; w.running = false; emStop(); }
    else { w.running = true; w.startAt = Date.now(); beep(1); keepAwake(true); clearInterval(emTimer); emTimer = setInterval(emTick, 250); }
    render();
  }
  function carteGroupe(g, idx) {
    var m = st.m;
    if (g.type === 'course') return '<section class="card">' + exo(g.ex[0]) + notesDernieres(g.ex) + '</section>';
    if (g.type === 'wod') {
      var e = g.ex[0], r = m.retEx[e.id] || {};
      var mv = S.lignes(e.contenu).map(function (l) { return '<span class="row" style="gap:9px;font-size:15px;font-weight:600"><i class="wdot"></i>' + E(l.filter(Boolean).join(' · ')) + '</span>'; }).join('');
      return '<section class="card wodcard"><div class="col" style="gap:5px;align-items:flex-start"><span class="etag force">WOD</span><span class="oswald" style="font-size:20px;text-transform:none">' + E(e.nom) + '</span>' + (e.cible ? '<span class="soft" style="font-size:13px">' + E(e.cible) + '</span>' : '') + '</div>' +
        (mv ? '<div class="col" style="gap:6px">' + mv + '</div>' : '') +
        (e.consigne ? '<span class="cnote">' + E(e.consigne) + '</span>' : '') +
        (r.fait === 'oui' ? '<span class="reply">Fait' + (r.resultat ? ' · ' + E(r.resultat) : '') + (r.rpe ? ' · RPE ' + E(r.rpe) : '') + '</span>' : '') +
        '<a href="#" class="wodbtn" data-act="workout" data-id="' + E(e.id) + '">' + (r.fait === 'oui' ? 'REVOIR LE WOD' : 'OUVRIR LE WOD') + ic('chev', 15, '#fff', 2.4) + '</a></section>';
    }
    var lignes = [], head = '';
    if (g.type === 'ss') {
      var parts = g.ex.map(function (e, i) {
        var ls = lignesSeries(e); lignes = lignes.concat(ls);
        return '<div class="col" style="gap:9px;padding-top:8px;border-top:1px solid var(--line)">' + enteteExo(e, e.nom, 'A' + (i + 1)) + notesDernieres([e]) + entetesGrille() + ls.map(ligneSerieHtml).join('') + noteLien(e) + '</div>';
      }).join('');
      return '<section class="card sscard"><span class="col" style="gap:3px"><span class="over" style="color:#E8C77A">' + E(g.bloc) + '</span><span class="soft" style="font-size:12px">Enchaîne les exercices, puis repos.</span></span>' + parts + '</section>';
    }
    var e0 = g.ex[0];
    g.ex.forEach(function (e) { lignes = lignes.concat(lignesSeries(e)); });
    var titre = g.ex.length > 1 ? S.nomBase(e0.nom).base : e0.nom;
    if (g.ex.length > 1) {
      var forceG = g.ex.some(estForce);
      head = '<div class="col" style="gap:4px"><div class="between" style="gap:10px"><span class="row" style="gap:8px;flex-wrap:wrap;min-width:0"><span class="oswald" style="font-size:20px;text-transform:none">' + E(titre) + '</span><span class="etag ' + (forceG ? 'force' : 'muscu') + '">' + (forceG ? 'Force' : 'Muscu') + '</span></span>' +
        boutonVoir(e0) + '</div>' +
        g.ex.map(function (e) { return '<span class="soft" style="font-size:12px"><b style="color:#fff;font-weight:600">' + E(cap(S.nomBase(e.nom).sous)) + '</b> · ' + E(e.cible) + '</span>'; }).join('') + '</div>';
    } else head = enteteExo(e0, titre);
    var consignes = g.ex.map(function (e) { return e.consigne; }).filter(Boolean).filter(function (x, i, a) { return a.indexOf(x) === i; });
    return '<section class="card excard">' + head + consignes.map(function (c) { return '<span class="cnote">' + E(c) + '</span>'; }).join('') + notesDernieres(g.ex) + (g.ex.length === 1 ? emomHtml(e0) : '') + entetesGrille() + lignes.map(ligneSerieHtml).join('') + noteLien(e0) + '</section>';
  }
  /* « Semaine dernière », « Il y a 2 semaines »… */
  function quandDerniere(e, d) {
    var ici = st.m.seances.filter(function (s) { return s.id === e.seance_id; })[0], ec = +ici.semaine - +d.semaine;
    return ec === 0 ? 'Cette semaine' : ec === 1 ? 'Sem. dernière' : 'Il y a ' + ec + ' sem.';
  }
  /* Sous une série : la même série de la dernière fois, alignée sur les colonnes Kg, Reps et RPE. */
  function rappelSerie(l) {
    var x = l.prec && l.prec.series[l.k - 1]; if (!x) return '';
    var kg = S.num(x.kg);
    return '<span class="pv plab">' + (l.k === 1 ? E(quandDerniere(l.e, l.prec.s)) : '') + '</span><span class="pv">' + (kg ? E(S.kgTexte(kg)) + ' kg' : '–') + '</span><span class="pv">' + E(x.reps || '–') + '</span><span class="pv">' + (x.rpe ? '@' + E(S.rpeCourt(String(x.rpe).replace('.', ','))).replace('≤ ', '≤') : '–') + '</span>';
  }
  /* La note de la dernière fois, puis celle d'aujourd'hui, en bulles sous la consigne du coach. */
  function blocNote(titre, notes) { return notes.length ? S.filNote(st.m.c.prenom, titre, notes) : ''; }
  function notesDernieres(exs) {
    var vus = {}, avant = [], quand = '', ici = [];
    function neuf(x) { return vus[x.id] ? false : (vus[x.id] = true); }
    exs.forEach(function (e) {
      var n = S.dernieresNotes(st.m, e);
      if (n && n.notes.length) { avant = avant.concat(n.notes.filter(neuf)); quand = quand || quandDerniere(e, n.s); }
      ici = ici.concat(st.m.msgs.filter(function (x) { return x.type_cible === 'exercice' && x.cible_id === e.id; }).filter(neuf));
    });
    return blocNote('Toi · ' + quand.replace('Sem.', 'semaine').replace(' sem.', ' semaines').replace('Il y', 'il y').replace('Cette', 'cette'), avant) + blocNote('Toi · aujourd’hui', ici);
  }
  function cap(x) { x = String(x || ''); return x.charAt(0).toUpperCase() + x.slice(1); }
  function entetesGrille() { return '<div class="shead"><span></span><span>Objectif</span><span>Kg</span><span>Reps</span><span>RPE</span></div>'; }
  /* Un seul bouton par exercice, bien visible : vidéo, consigne et note dans le même volet. */
  function boutonVoir(e) {
    var noted = st.m.msgs.some(function (x) { return x.type_cible === 'exercice' && x.cible_id === e.id; });
    var vid = window.SAGA_VIDEO(e.nom);
    return '<button class="voirbtn' + (vid ? '' : ' sans') + '" data-act="voir" data-id="' + E(e.id) + '" aria-label="' + (vid ? 'Vidéo, consigne et note' : 'Consigne et note') + '">' + (vid ? '<svg width="13" height="13" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>Vidéo · Note' : 'Note') + (noted ? '<i class="vdot"></i>' : '') + '</button>';
  }
  function noteLien() { return ''; }
  /* Miniature d'abord : le lecteur YouTube n'est chargé qu'au toucher (données mobiles). */
  function videoHtml(vid) {
    return '<button class="vidbox yt" data-act="lirevideo" data-id="' + E(vid) + '" aria-label="Lire la vidéo"><img src="https://i.ytimg.com/vi/' + E(vid) + '/hqdefault.jpg" alt=""><svg width="34" height="34" viewBox="0 0 24 24" fill="#fff" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg></button>';
  }
  /* Lignes d'un WOD : le mouvement ouvre sa vidéo s'il en a une. */
  function nomWod(nom) {
    return window.SAGA_VIDEO(nom) ? '<button class="wvid" data-act="voirvideo" data-id="' + E(nom) + '" aria-label="Vidéo : ' + E(nom) + '">' + E(nom) + '<svg width="12" height="12" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg></button>' : '<span>' + E(nom) + '</span>';
  }
  function vSeance() {
    var m = st.m, s = m.seances.filter(function (x) { return x.id === st.seanceId; })[0];
    if (!s) { st.view = 'semaine'; return vSemaine(); }
    var exos = m.exos[s.id] || [], gs = groupes(exos), d = S.datePrevue(m, s), done = S.faite(m, s);
    var nSeries = 0; gs.forEach(function (g) { if (g.type === 'exo' || g.type === 'ss') g.ex.forEach(function (e) { nSeries += S.cible(e.cible).n || 1; }); });
    var meta = [gs.length + ' bloc' + (gs.length > 1 ? 's' : '')]; if (nSeries) meta.push(nSeries + ' séries');
    var over = (d ? S.dateLongue(d) : 'À placer') + ' · ' + (s.avec_coach === 'oui' ? 'avec le coach' : 'en autonomie');
    return '<main class="screen" style="padding-bottom:110px">' + backLink('Ta semaine', 'go', 'semaine') +
      '<div class="col" style="gap:4px"><span class="over">' + E(over) + '</span><span class="h1" style="font-size:28px">' + E(s.nom) + '</span><span class="soft" style="font-size:12px">' + E(meta.join(' · ')) + '</span></div>' +
      (gs.length ? gs.map(carteGroupe).join('') : '<div class="muted">Contenu à venir.</div>') +
      '<div class="sfoot">' + (done ? '<div class="btn ghost" style="pointer-events:none">' + ic('check', 18, '#3DBE7A', 3) + 'SÉANCE VALIDÉE' + (m.retSe[s.id].date ? ' LE ' + S.dateCourte(S.parse(m.retSe[s.id].date)).toUpperCase() : '') + '</div>'
        : '<button class="btn" data-act="valider" data-id="' + E(s.id) + '">' + ic('check', 18, '#fff', 3) + 'SÉANCE TERMINÉE</button>') + '</div></main>';
  }
  /* Une série complète (reps + RPE) est enregistrée ; les kg proposés comptent comme saisis. */
  function trouverLigne(key) {
    var exId = key.split('#')[0], e = findEx(exId);
    if (!e) return null;
    return lignesSeries(e).filter(function (l) { return l.key === key; })[0];
  }
  function sauverSerie(key) {
    var l = trouverLigne(key); if (!l || !serieFaite(l)) return;
    var e = l.e, kg = l.kg || l.kgProp || '', reps = l.reps || l.repsObj;
    var sr = st.m.series[e.id] = st.m.series[e.id] || {};
    sr[l.k] = { client_id: st.m.c.id, exercice_id: e.id, serie: String(l.k), kg: kg, reps: reps, rpe: l.rpe };
    var tous = lignesSeries(e).every(serieFaite);
    clearTimeout(kgTimers[key]);
    kgTimers[key] = setTimeout(function () {
      save('client.saveSerie', { exercice_id: e.id, serie: l.k, kg: kg, reps: reps, rpe: l.rpe, fait: tous }).then(function () { delete st.ser[key]; }, function () {});
    }, 500);
  }

  function rpeSelect(e, val, big) {
    return '<select class="field" data-act="rpe" data-id="' + E(e.id) + '" aria-label="RPE" style="' + (big ? 'height:50px;border:2px solid var(--red);font-family:Oswald,sans-serif;font-size:18px;font-weight:700' : 'width:72px') + '"><option value="">' + (big ? 'Choisis' : 'RPE') + '</option>' +
      S.RPE.map(function (r) { return '<option' + (r === val ? ' selected' : '') + '>' + r + '</option>'; }).join('') + '</select>';
  }

  function noteDot(type, id) {
    var has = st.m.msgs.some(function (x) { return x.type_cible === type && x.cible_id === id; });
    return has ? '<span class="dot"></span>' : '';
  }

  function exo(e) {
    var r = st.m.retEx[e.id] || {}, f = String(e.format || 'classique').toLowerCase();
    var tileInner = '<span class="col" style="min-width:0"><span class="row" style="font-size:14px;font-weight:700;gap:6px">' + E(e.nom) + noteDot('exercice', e.id) + '</span>' +
      (e.cible ? '<span style="font-size:12px">' + E(e.cible) + '</span>' : '') +
      ((e.tempo || e.repos) ? '<span class="muted" style="font-size:11px">' + E([e.tempo ? 'Tempo ' + e.tempo : '', e.repos ? 'repos ' + e.repos : ''].filter(Boolean).join(' · ')) + '</span>' : '') + '</span>' + ic('chev', 16, 'var(--soft)', 2.4);
    if (['amrap', 'emom', 'fortime', 'hiit'].indexOf(f) >= 0) {
      return '<a href="#" class="tile" data-act="workout" data-id="' + E(e.id) + '" style="padding:14px"><span class="col"><span class="oswald" style="font-size:20px;color:var(--red)">' + E(e.nom) + '</span>' +
        '<span class="soft" style="font-size:12px">' + (r.fait === 'oui' ? 'Fait' + (r.resultat ? ' · ' + E(r.resultat) : '') : 'Ouvrir le workout et le minuteur') + '</span></span>' + ic('chev', 20, 'var(--grey)') + '</a>';
    }
    if (f === 'course') {
      var steps = S.lignes(e.contenu);
      var stepsHtml = steps.length ? '<div class="steps">' + steps.map(function (l, i) {
        return '<div class="step"><div class="rail"><b></b>' + (i < steps.length - 1 ? '<i></i>' : '') + '</div><div class="col" style="padding-bottom:12px"><span class="over" style="font-size:10px">' + E(l[0] || '') + '</span><span style="font-size:14px;font-weight:700">' + E(l[1] || '') + '</span>' + (l[2] ? '<span class="soft" style="font-size:12px">' + E(l[2]) + '</span>' : '') + '</div></div>';
      }).join('') + '</div>' : '';
      return '<div class="col" style="gap:10px"><button class="tile" data-act="note" data-id="' + E(e.id) + '">' + tileInner + '</button>' + stepsHtml +
        '<label class="over" style="font-size:10px;display:flex;flex-direction:column;gap:8px">Ton RPE' + rpeSelect(e, r.rpe, true) + '</label></div>';
    }
    var withKg = f !== 'force';
    return '<div style="display:grid;grid-template-columns:minmax(0,1fr)' + (withKg ? ' 56px' : '') + ' 72px;gap:8px;align-items:center">' +
      '<button class="tile" data-act="note" data-id="' + E(e.id) + '">' + tileInner + '</button>' +
      (withKg ? '<input class="field" data-act="kg" data-id="' + E(e.id) + '" inputmode="decimal" placeholder="kg" aria-label="Charge en kg" value="' + E(r.kg || '') + '">' : '') +
      rpeSelect(e, r.rpe) + '</div>';
  }

  /* Volet (exercice, repas, habitudes) */
  function vSheet() {
    var sh = st.sheet, m = st.m, body = '';
    if (sh.type === 'habitudes') {
      body = '<div class="between"><span class="h2" style="font-size:22px">TES HABITUDES</span>' + xBtn() + '</div>' +
        '<span class="soft" style="font-size:13px">Jusqu\'à 3 habitudes. Laisse la 3ᵉ vide si tu n\'en veux que 2.</span>' +
        [0, 1, 2].map(function (i) {
          var h = st.editHab[i] || { label: '', objectif: '' };
          return '<div class="col" style="gap:6px"><span class="over">Habitude ' + (i + 1) + '</span><div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">' +
            '<input class="field" data-act="habedit" data-i="' + i + '" data-k="label" placeholder="Nom" value="' + E(h.label) + '" style="text-align:left;padding:0 12px">' +
            '<input class="field" data-act="habedit" data-i="' + i + '" data-k="objectif" placeholder="Objectif" value="' + E(h.objectif) + '" style="text-align:left;padding:0 12px"></div></div>';
        }).join('') + '<button class="btn" data-act="habsave">ENREGISTRER</button>';
      return overlay(body);
    }
    if (sh.type === 'rpe') {
      var wod = sh.wod, cur = wod ? (st.wodRpe || '') : ((trouverLigne(sh.id) || {}).rpe || '');
      var titreR = wod ? 'WOD' : (function () { var l = trouverLigne(sh.id); return l ? S.nomBase(l.e.nom).base + ' · série ' + l.k : ''; })();
      body = '<div class="between" style="align-items:baseline"><span class="h2" style="font-size:19px;text-transform:none">RPE · ' + E(titreR) + '</span><span class="muted" style="font-size:12px">' + (wod ? 'Effort ressenti' : 'Reps qu’il te restait') + '</span></div>' +
        '<div class="rpegrid">' + S.RPE_CHOIX.map(function (r) {
          return '<button class="rpeb' + (r[0] === cur ? ' on' : '') + '" data-act="rpepick" data-v="' + E(r[0]) + '"><b style="font-size:' + (r[0].length > 4 ? 14 : 18) + 'px">' + E(r[0]) + '</b><small>' + E(wod ? r[2] : r[1]) + '</small></button>';
        }).join('') + '</div>';
      return overlay(body);
    }
    if (sh.type === 'video') return overlay('<div class="between" style="align-items:flex-start"><span class="h2" style="font-size:24px">' + E(String(sh.id).replace(/^min\s*\d+\s*·\s*/i, '')) + '</span>' + xBtn() + '</div>' + videoHtml(window.SAGA_VIDEO(sh.id)));
    var titre, sous = '', bloc = '', type, id;
    if (sh.type === 'exercice') {
      var e = m.exercices ? null : null;
      e = findEx(sh.id); type = 'exercice'; id = e.id;
      /* Carte regroupée (« Back squat · top set / back-off ») : titre de base, toutes les consignes. */
      var base = S.nomBase(e.nom).base.trim().toLowerCase();
      var freres = (m.exos[e.seance_id] || []).filter(function (x) { return S.nomBase(x.nom).base.trim().toLowerCase() === base; });
      titre = freres.length > 1 ? S.nomBase(e.nom).base : e.nom;
      sous = freres.length > 1 ? freres.map(function (x) { return cap(S.nomBase(x.nom).sous) + ' ' + x.cible; }).join(' · ') : [e.cible, e.tempo ? 'tempo ' + e.tempo : ''].filter(Boolean).join(' · ');
      var cons = freres.map(function (x) { return x.consigne; }).filter(Boolean).filter(function (x, i, a) { return a.indexOf(x) === i; });
      bloc = cons.map(function (c) { return bulle(E(c)); }).join('');
    } else {
      type = 'repas'; id = sh.id; // id = date#n
      var n = +id.split('#')[1], nom = m.repasNoms[n - 1];
      titre = nom; sous = S.dateLongue(S.parse(id.split('#')[0]));
      var jt = m.journee.filter(function (j) { return String(j.repas).toLowerCase() === nom.toLowerCase(); })[0] || m.journee[n - 1];
      var items = jt ? String(jt.contenu).split(/\s*[·\n]\s*/).filter(Boolean).map(function (x) {
        var q = x.match(/^((?:\d+(?:[.,]\d+)?|½|¼|¾)\s*(?:kg|g|ml|cl|l)?)\s+(?:de |d’|d')?(.*)$/i);
        return '<div class="between" style="font-size:14px;border-top:1px solid var(--line);padding:9px 0 0"><span style="font-weight:600">' + E(q ? q[2].charAt(0).toUpperCase() + q[2].slice(1) : x.charAt(0).toUpperCase() + x.slice(1)) + '</span><span style="font-weight:700;color:' + (q ? '#3DBE7A' : 'var(--grey)') + '">' + E(q ? q[1] : '—') + '</span></div>';
      }).join('') : '';
      bloc = ''; // le plan est affiché en entier dans Suivi : le volet ne sert qu'aux notes
    }
    var notes = blocNote('Toi · aujourd’hui', m.msgs.filter(function (x) { return x.type_cible === type && x.cible_id === id; }).slice(-3));
    if (type === 'repas') notes = notes.replace('Toi · aujourd’hui', 'Toi');
    var ph = type === 'repas' ? 'Ex. : resto ce midi, j’ai pris un plat du jour' : 'Ex. : élastique bleu, genou un peu sensible';
    var tete = '<div class="between" style="align-items:flex-start"><div class="col"><span class="h2" style="font-size:24px">' + E(titre) + '</span><span class="soft" style="font-size:13px">' + E(sous) + '</span></div>' + xBtn() + '</div>';
    /* ▶ : vidéo et consigne seulement. « + Note » : la note seule, champ prêt à écrire. */
    if (type === 'exercice' && window.SAGA_VIDEO(titre)) bloc = videoHtml(window.SAGA_VIDEO(titre)) + bloc;
    body = tete + bloc + notes +
      '<label class="col" for="note" style="gap:2px"><span class="h3">Ta note</span><span class="muted" style="font-size:12px">' + (type === 'exercice' ? 'Tu la retrouveras la prochaine fois. Ton coach la voit aussi.' : 'Ton coach la voit aussi.') + '</span></label>' +
      '<textarea class="field" id="note" rows="2" placeholder="' + E(ph) + '">' + E(sh.draft || '') + '</textarea>' +
      '<button class="btn" data-act="sendnote" data-type="' + type + '" data-id="' + E(id) + '">ENREGISTRER</button>';
    return overlay(body);
  }
  function overlay(body) { return '<div class="overlay" data-act="closebg"><div class="sheet" role="dialog"><span class="grab"></span>' + body + '</div></div>'; }
  function xBtn() { return '<button class="x" data-act="close" aria-label="Fermer">' + ic('x', 18, '#fff', 2.2) + '</button>'; }
  function findEx(id) { return st.m.raw.exercices.filter(function (e) { return e.id === id; })[0]; }

  function aliments(jt) {
    return jt ? String(jt.contenu).split(/\s*[·\n]\s*/).filter(Boolean).map(function (x) {
      var q = x.match(/^((?:\d+(?:[.,]\d+)?|½|¼|¾)\s*(?:kg|g|ml|cl|l)?)\s+(?:de |d’|d')?(.*)$/i);
      return q ? [q[2].charAt(0).toUpperCase() + q[2].slice(1), q[1]] : [x.charAt(0).toUpperCase() + x.slice(1), ''];
    }) : [];
  }
  /* Suivi : la semaine (repas et habitudes, jours passés corrigeables), plan alimentaire, habitudes */
  function vNutrition() {
    var m = st.m, t = S.today(), cur = S.semaineCourante(m, t), lun = S.lundi(m, cur), isoT = S.iso(t);
    var courts = S.repasCourts(m);
    var head = '<span></span>';
    for (var j = 0; j < 7; j++) { var d = S.addDays(lun, j); head += '<span class="gday' + (S.iso(d) === isoT ? ' today' : '') + '">' + S.jourCourt(d).slice(0, 1).toUpperCase() + '<b>' + d.getDate() + '</b></span>'; }
    function ligne(label, cell) {
      var h = '<span class="glabel">' + E(label) + '</span>';
      for (var j = 0; j < 7; j++) { var d = S.addDays(lun, j); h += cell(S.iso(d), d > t); }
      return h;
    }
    var rows = m.repasNoms.map(function (nom, i) {
      return ligne(courts[i], function (iso, futur) {
        if (futur) return '<span class="gcell fut"></span>';
        var v = m.repas[iso + '#' + (i + 1)] || '';
        return '<button class="gcell ' + (v === 'ok' ? 'ok' : '') + '" data-act="cycle" data-id="' + iso + '#' + (i + 1) + '" aria-label="' + E(nom) + ' ' + iso + '">' + (v === 'ok' ? ic('check', 13, '#fff', 3) : '') + '</button>';
      });
    }).join('');
    /* Une couleur par habitude, la même que dans les camemberts et la liste « Tes habitudes ». */
    var HABC = ['#3F8FE0', '#6FB0F2', '#A6D2FA'];
    var hrows = m.habActives.map(function (h, hi) {
      var col = HABC[hi] || HABC[0];
      return ligne(h.label, function (iso, futur) {
        if (futur) return '<span class="gcell fut"></span>';
        var on = !!m.hab[iso + '#' + h.n];
        return '<button class="gcell ' + (on ? 'hon' : '') + '"' + (on ? ' style="background:' + col + ';border-color:' + col + '"' : '') + ' data-act="habd" data-id="' + iso + '#' + h.n + '" aria-pressed="' + on + '" aria-label="' + E(h.label) + ' ' + iso + '">' + (on ? ic('check', 13, hi === 2 ? '#0A192F' : '#fff', 3) : '') + '</button>';
      });
    }).join('');
    /* Plan alimentaire affiché en entier : un bloc par repas, aliments en liste à puces, quantités à droite. */
    var plan = m.repasNoms.map(function (nom, i) {
      var jt = m.journee.filter(function (j) { return String(j.repas).toLowerCase() === nom.toLowerCase(); })[0] || m.journee[i];
      var al = aliments(jt);
      return '<div class="pmeal"><button class="pmhead" data-act="meal" data-id="' + isoT + '#' + (i + 1) + '"><span class="pmnum">' + (i + 1) + '</span><span class="oswald" style="font-size:17px;flex:1;text-align:left">' + E(nom) + '</span><span class="pmnote"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>Note</span></button>' +
        (al.length ? '<ul class="pmlist">' + al.map(function (a) { return '<li><span>' + E(a[0]) + '</span>' + (a[1] ? '<b>' + E(a[1]) + '</b>' : '') + '</li>'; }).join('') + '</ul>' : '<span class="muted" style="font-size:12px;padding:0 0 4px 34px">À venir</span>') + '</div>';
    }).join('');
    var habs = m.habActives.map(function (h, hi) { return '<div class="between" style="font-size:13px;border-top:1px solid var(--line);padding-top:8px"><span class="row" style="gap:8px;font-weight:700"><i style="width:10px;height:10px;border-radius:50%;background:' + (HABC[hi] || HABC[0]) + '"></i>' + E(h.label) + '</span><span class="soft">' + E(h.objectif) + '</span></div>'; }).join('');
    return '<main class="screen"><div class="col"><span class="over">Semaine ' + (((cur - 1) % 16) + 1) + ' · ' + S.plage(lun, S.addDays(lun, 6)) + '</span><span class="h1">Suivi</span></div>' +
      '<div class="card" style="gap:8px;padding:14px 12px"><div class="grid8">' + head + rows + (hrows ? (rows ? '<span class="gsep"></span>' : '') + hrows : '') + '</div></div>' +
      (m.bilansSem[cur] ? '<a href="#" data-act="bilanvoir" data-v="nutrition" class="card" style="flex-direction:row;align-items:center;justify-content:space-between;background:transparent;border:1.5px solid var(--line)"><span class="col"><span style="font-size:13px;font-weight:700">Ton bilan de la semaine</span><span class="muted" style="font-size:12px">Envoyé · voir ton adhérence</span></span><span class="okdot" style="width:26px;height:26px">' + ic('check', 14, '#fff', 3) + '</span></a>'
        : S.bilanOuvert(m, t) ? '<a href="#" data-act="bilan" data-v="nutrition" class="card" style="background:var(--red);flex-direction:row;justify-content:space-between;align-items:center"><span class="col"><span class="over" style="color:#fff">À faire ce week-end</span><span class="oswald" style="font-size:19px">TON BILAN DE LA SEMAINE</span></span>' + ic('chev', 24, '#fff', 2.2) + '</a>'
        : '<div class="card" style="flex-direction:row;align-items:center;justify-content:space-between;background:transparent;border:1.5px solid var(--line)"><span class="col"><span style="font-size:13px;font-weight:700;color:var(--soft)">Ton bilan de la semaine</span><span class="muted" style="font-size:12px">S\'ouvre samedi</span></span>' + ic('lock', 18, 'var(--grey)') + '</div>') +
      (m.sansRepas ? '' : '<div class="card" style="gap:12px"><span class="h3">Ton plan alimentaire</span>' + (m.journee.length ? plan : '<span class="muted" style="font-size:13px;padding:8px 0">Ton plan alimentaire arrive bientôt.</span>') + '</div>') +
      '<div class="card" style="gap:8px"><div class="between"><span class="h3">Tes habitudes</span><a href="#" data-act="habopen" class="soft" style="font-size:12px;text-decoration:underline">Modifier</a></div>' + (habs || '<span class="muted" style="font-size:13px">Aucune habitude pour l\'instant.</span>') + '</div></main>';
  }

  /* Historique : sagas, chapitres, séances ; bilans et semaines de la saga en cours ; sagas précédentes repliées */
  function bilansSaga(m, saga, t) { return S.bilansSaga(m, saga); }
  function ligneSemaine(sc) {
    return '<a href="#" data-act="week" data-v="' + sc.n + '" class="card" style="flex-direction:row;align-items:center;gap:12px;padding:12px 14px;border-radius:12px"><span class="oswald" style="width:54px">SEM ' + (((sc.n - 1) % 16) + 1) + '</span><span class="muted" style="flex:1;font-size:12px">' + S.plage(sc.lundi, S.addDays(sc.lundi, 6)) + '</span><span style="font-size:13px;font-weight:700;color:' + (sc.faites === sc.seances && sc.seances ? '#fff' : 'var(--grey)') + '">' + sc.faites + '/' + sc.seances + '</span>' + ic('chev', 18, 'var(--grey)') + '</a>';
  }
  function lienSur(u) { return /^https?:\/\//i.test(String(u || '')) ? String(u) : ''; }
  function ligneBilan(b, idx, liste) {
    var r = b.rec, open = r && !!(st.bOpen || {})[b.iso];
    var dot = r ? '<span class="okdot">' + ic('check', 11, '#fff', 3.5) + '</span>' : '<span class="okdot" style="background:transparent;border:2px solid var(--edge)"></span>';
    var tete = dot + '<span style="flex:1;font-size:13px;font-weight:600">' + b.t + '</span><span class="muted" style="font-size:12px">' + S.dateCourte(b.d) + '</span>';
    if (!r) return '<div class="row" style="gap:10px;padding:9px 0;border-top:1px solid var(--line);opacity:.45">' + tete + '</div>';
    var detail = '';
    if (open) {
      var faits = (liste || [b]).slice(0, idx + 1).filter(function (x) { return x.rec; }).map(function (x) { return S.lireBilan(x.rec); });
      var cur = faits[faits.length - 1], noms = ['Départ', 'Mi', 'Final'];
      var etapes = (liste || [b]).slice(0, idx + 1).filter(function (x) { return x.rec; }).map(function (x) { return noms[(liste || [b]).indexOf(x)] || ''; });
      var ress = S.COMMUNS.map(function (k) {
        var q = S.QBILAN.depart.filter(function (x) { return x.k === k; })[0];
        var vals = faits.map(function (f, i) { return { e: etapes[i], n: f.r[k] && f.r[k].n }; }).filter(function (x) { return x.n; });
        if (!vals.length) return '';
        return '<div class="between" style="border-top:1px solid var(--line);padding-top:9px"><span style="font-size:13px;font-weight:600">' + q.c + '</span><span class="row" style="gap:4px">' + vals.map(function (v, i) {
          var last = i === vals.length - 1;
          return '<span class="col" style="align-items:center;gap:2px"><span class="oswald" style="width:28px;height:28px;border-radius:8px;display:flex;align-items:center;justify-content:center;font-size:14px;' + (last ? 'background:var(--red)' : 'background:var(--line);color:var(--soft)') + '">' + v.n + '</span><span class="muted" style="font-size:9px">' + v.e + '</span></span>';
        }).join('<span style="color:var(--slate);font-size:11px;margin-bottom:12px">›</span>') + '</span></div>';
      }).join('');
      var tests = S.nomsTests(faits).map(function (k) {
        var vals = faits.map(function (f) { return S.valTest(f, k); }).filter(Boolean), u = S.uniteTest(k);
        if (!vals.length) return '';
        return '<div class="between" style="font-size:13px;border-top:1px solid var(--line);padding-top:8px"><span style="font-weight:600">' + E(k) + '</span><span>' + (vals.length > 1 ? '<span class="muted">' + E(vals[0]) + '</span> <span style="color:var(--slate)">→</span> ' : '') + '<b>' + E(vals[vals.length - 1]) + '</b>' + (u ? ' ' + u : '') + '</span></div>';
      }).join('');
      var ty = S.typeBilan(cur.titre), obj = cur.r.objectif && cur.r.objectif.t, proch = cur.r.prochain && cur.r.prochain.t;
      var suite = [obj ? (ty === 'final' ? 'Objectif atteint ? ' : ty === 'mi' ? 'Ton objectif : ' : 'Ton objectif : ') + obj : '', proch ? 'Ton prochain objectif : ' + proch : ''].filter(Boolean);
      var ph = lienSur(cur.m.photos);
      var mes = [['taille', 'Tour de taille', 'cm'], ['poids', 'Poids', 'kg']].map(function (x) {
        var vals = faits.map(function (f) { return f.m[x[0]]; }).filter(Boolean);
        return vals.length ? '<div class="between" style="font-size:13px;border-top:1px solid var(--line);padding-top:8px"><span class="soft">' + x[1] + '</span><span>' + (vals.length > 1 ? '<span class="muted">' + E(vals[0]) + '</span> → ' : '') + '<b>' + E(vals[vals.length - 1]) + '</b> ' + x[2] + '</span></div>' : '';
      }).join('');
      detail = '<div class="col" style="gap:12px;padding:4px 0 14px;animation:fadein .25s ease">' +
        (suite.length ? '<div class="col" style="gap:6px"><span class="over" style="font-size:10px">Ton objectif</span>' + suite.map(function (o) { return '<span style="font-size:14px;line-height:1.45">' + E(o.replace(/^Ton objectif : /, '')) + '</span>'; }).join('') + '</div>' : '') +
        (ress ? '<div class="col" style="gap:6px"><span class="over" style="font-size:10px">Ton ressenti</span><span class="muted" style="font-size:11px">' + S.AIDE_NOTE + '</span>' + ress + '</div>' : '') +
        (tests ? '<div class="col" style="gap:6px"><span class="over" style="font-size:10px">Tes tests</span>' + tests + '</div>' : '') +
        (ph ? '<a href="' + E(ph) + '" target="_blank" rel="noopener" class="btn ghost" style="height:44px;font-size:13px">' + ic('video', 18) + 'Voir tes photos</a>' : '') +
        (mes ? '<div class="col" style="gap:6px"><span class="over" style="font-size:10px">Tes mesures</span>' + mes + (b.iso === S.iso(st.m.debut) && S.daysBetween(st.m.debut, S.today()) <= 6 ? '<button data-act="mesedit" class="chip" style="align-self:flex-start;margin-top:4px">Modifier mes mesures</button>' : '') + '</div>' : '') + '</div>';
    }
    return '<div style="border-top:1px solid var(--line)"><button data-act="bopen" data-v="' + b.iso + '" aria-expanded="' + open + '" class="row" style="gap:10px;padding:9px 0;width:100%;background:none;border:none;color:#fff;text-align:left;min-height:44px">' + tete +
      '<span style="display:flex;transition:transform .2s;' + (open ? 'transform:rotate(180deg)' : '') + '">' + ic('down', 18, 'var(--grey)') + '</span></button>' + detail + '</div>';
  }
  function vHistorique() {
    var m = st.m, t = S.today(), p = S.progression(m, t), sagaCur = p.saga;
    var tiles = [[sagaCur, sagaCur > 1 ? 'Sagas' : 'Saga'], [p.chapitre, p.chapitre > 1 ? 'Chapitres' : 'Chapitre'], [p.seancesFaites, 'Séances']].map(function (x) {
      return '<div class="card" style="padding:12px;gap:2px"><span class="oswald" style="font-size:26px;color:var(--red);font-weight:700">' + x[0] + '</span><span class="muted" style="font-size:11px">' + x[1] + '</span></div>';
    }).join('');
    var parSaga = {};
    p.semaines.forEach(function (sc) { if (!sc.finie) return; var s = Math.ceil(sc.n / 16); (parSaga[s] = parSaga[s] || []).push(sc); });
    var weeks = (parSaga[sagaCur] || []).slice().reverse().map(ligneSemaine).join('');
    var prev = '';
    for (var s = sagaCur - 1; s >= 1; s--) {
      var open = !!(st.sagaOpen || {})[s], ws = parSaga[s] || [];
      var deb = S.lundi(m, (s - 1) * 16 + 1), fin = S.addDays(S.lundi(m, s * 16), 6);
      prev += '<div class="card" style="gap:8px;padding:6px 14px"><button data-act="sagaopen" data-v="' + s + '" aria-expanded="' + open + '" class="between" style="background:none;border:none;padding:6px 0;color:#fff;text-align:left;min-height:48px;width:100%">' +
        '<span class="row" style="gap:12px"><span class="oswald" style="font-size:20px;color:var(--red);width:22px;text-align:center">' + s + '</span><span class="col"><span style="font-size:14px;font-weight:700">Saga ' + s + ' · terminée</span><span class="muted" style="font-size:12px">' + S.dateCourte(deb) + ' – ' + S.dateCourte(fin) + ' · 16 semaines</span></span></span>' +
        '<span style="display:flex;transition:transform .2s;' + (open ? 'transform:rotate(180deg)' : '') + '">' + ic('down', 18, 'var(--grey)') + '</span></button>' +
        (open ? '<div class="col" style="gap:0;padding-bottom:10px;animation:fadein .25s ease">' + bilansSaga(m, s, t).map(ligneBilan).join('') + '<div class="col" style="gap:8px;margin-top:10px">' + ws.slice().reverse().map(ligneSemaine).join('') + '</div></div>' : '') + '</div>';
    }
    return '<main class="screen"><div class="col"><span class="over">Depuis le ' + S.dateCourte(m.debut) + '</span><span class="h1">Ton histoire</span></div>' +
      '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px">' + tiles + '</div>' +
      '<div class="card" style="gap:0"><span class="h3" style="padding-bottom:6px">Saga ' + sagaCur + ' · tes bilans</span>' + bilansSaga(m, sagaCur, t).map(ligneBilan).join('') + '</div>' +
      '<div class="col" style="gap:8px"><span class="h3">Saga ' + sagaCur + ' · tes semaines</span>' + (weeks || '<div class="empty" style="padding:16px">Tes semaines apparaîtront ici.</div>') + '</div>' +
      (prev ? '<div class="col" style="gap:8px"><span class="h3">Tes sagas précédentes</span>' + prev + '</div>' : '') + '</main>';
  }

  function camembert(frac, couleur, taille, label, detail) {
    var pc = Math.round(Math.max(0, Math.min(1, frac)) * 100);
    return '<div class="col" style="align-items:center;gap:6px"><div class="pie" style="width:' + taille + 'px;height:' + taille + 'px;background:conic-gradient(' + couleur + ' 0 ' + pc + '%,var(--slate) ' + pc + '% 100%)"><span style="font-size:' + (taille > 90 ? 16 : 11) + 'px">' + pc + ' %</span></div>' +
      '<span style="font-size:' + (taille > 90 ? 13 : 11) + 'px;font-weight:700;text-align:center">' + E(label) + '</span>' + (detail ? '<span class="muted" style="font-size:11px">' + E(detail) + '</span>' : '') + '</div>';
  }
  function vPassee() {
    var m = st.m, n = st.histWeek, t = S.today(), sc = S.scoreSemaine(m, n, t), lun = S.lundi(m, n);
    var habPies = m.habActives.map(function (h, i) {
      var c = 0, poss = 0;
      for (var j = 0; j < sc.joursComptes; j++) { poss++; if (m.hab[S.iso(S.addDays(lun, j)) + '#' + h.n]) c++; }
      return camembert(poss ? c / poss : 0, ['#3F8FE0', '#6FB0F2', '#A6D2FA'][i] || '#3F8FE0', 64, h.label, c + '/' + poss);
    }).join('');
    var ss = S.parDate(m, S.seancesSemaine(m, n)).map(function (s) {
      var done = S.faite(m, s), exos = m.exos[s.id] || [], open = done && !!st.open['p' + s.id];
      var rows = exos.map(function (e) {
        var r = m.retEx[e.id] || {}, sr = m.series[e.id] || {}, det = Object.keys(sr).sort(function (a, b) { return a - b; }).map(function (k) { return sr[k]; });
        if (det.length) return '<div class="col" style="gap:4px;border-top:1px solid var(--line);padding-top:9px"><span style="font-size:13px;font-weight:700">' + E(e.nom) + '</span><span class="muted" style="font-size:11px">Objectif : ' + E(e.cible) + '</span><span class="dval">' + S.texteSeries(det).map(function (x) { return '<i>' + E(x) + '</i>'; }).join('') + '</span></div>';
        return '<div style="display:grid;grid-template-columns:minmax(0,1fr) 52px 44px;gap:8px;align-items:center;border-top:1px solid var(--line);padding-top:9px"><div class="col" style="min-width:0"><span style="font-size:13px;font-weight:700">' + E(e.nom) + '</span><span class="muted" style="font-size:11px">' + E(e.cible) + '</span></div><span style="text-align:right;font-weight:600;font-size:13px">' + E(r.kg || (r.resultat || '–')) + '</span><span class="soft" style="text-align:right;font-weight:600;font-size:13px">' + E(r.rpe || '–') + '</span></div>';
      }).join('');
      var icon = done ? '<span class="okdot" style="width:28px;height:28px">' + ic('check', 15, '#fff', 3) + '</span>' : '<span class="okdot" style="width:28px;height:28px;background:var(--slate)"><span style="width:10px;height:2px;background:var(--grey);border-radius:1px"></span></span>';
      var head = '<span class="col"><span class="h3">' + E(s.nom) + '</span><span class="muted" style="font-size:12px">' + (done ? 'Validée' : 'Non faite') + '</span></span><span class="row">' + icon + (done ? '<span style="display:flex;transition:transform .2s;' + (open ? 'transform:rotate(180deg)' : '') + '">' + ic('down', 20, 'var(--soft)') + '</span>' : '') + '</span>';
      if (!done) return '<div class="card" style="flex-direction:row;justify-content:space-between;align-items:center;background:transparent;border:1px solid var(--line)">' + head + '</div>';
      return '<div class="card" style="gap:8px"><button data-act="popen" data-id="' + E(s.id) + '" aria-expanded="' + open + '" class="between" style="background:none;border:none;padding:0;color:#fff;text-align:left;min-height:44px;width:100%">' + head + '</button>' +
        (open && rows ? '<div class="col" style="gap:8px;animation:fadein .25s ease">' + (exos.every(function (e) { return m.series[e.id]; }) ? '' : '<div style="display:grid;grid-template-columns:minmax(0,1fr) 52px 44px;gap:8px;font-size:10px;color:var(--grey);text-transform:uppercase;letter-spacing:1px"><span>Exercice</span><span style="text-align:right">Kg</span><span style="text-align:right">RPE</span></div>') + rows + '</div>' : '') + '</div>';
    }).join('');
    return '<main class="screen">' + backLink('Ton histoire', 'go', 'historique') +
      '<div class="col"><span class="over">Saga ' + Math.ceil(n / 16) + ' · semaine ' + (((n - 1) % 16) + 1) + '</span><span class="h1">' + S.plageLongue(lun, S.addDays(lun, 6)).toUpperCase() + '</span></div>' +
      '<div class="card" style="gap:16px"><div style="display:grid;grid-template-columns:' + (m.sansRepas ? '1fr' : '1fr 1fr') + ';gap:10px">' +
      camembert(sc.entrainement, 'var(--red)', 104, 'Séances', sc.faites + '/' + sc.seances) +
      (m.sansRepas ? '' : camembert(sc.totalRepas ? sc.okRepas / sc.totalRepas : 0, '#3DBE7A', 104, 'Nutrition', sc.okRepas + '/' + sc.totalRepas + ' repas')) + '</div>' +
      (habPies ? '<div style="display:grid;grid-template-columns:repeat(' + m.habActives.length + ',1fr);gap:8px">' + habPies + '</div>' : '') + '</div>' +
      (ss || '<div class="empty">Aucune séance cette semaine-là.</div>') + '</main>';
  }

  /* Bilan de la semaine (samedi et dimanche) */
  var RESSENTIS = [['1', 'Dur'], ['2', 'Moyen'], ['3', 'Correct'], ['4', 'Bien'], ['5', 'Top']];
  /* Camembert « faits / dus » : ce qui reste à faire n'est pas compté. */
  function camembertDu(x, couleur, taille, label) {
    var pc = x.dus ? x.faits / x.dus * 100 : 0, grand = taille > 90;
    return '<div class="col" style="align-items:center;gap:6px"><div class="pie" style="width:' + taille + 'px;height:' + taille + 'px;background:conic-gradient(' + couleur + ' 0 ' + pc.toFixed(1) + '%,var(--slate) ' + pc.toFixed(1) + '% 100%)"><span style="font-size:' + (grand ? 20 : 14) + 'px">' + (x.dus ? x.faits + '/' + x.dus : '–') + '</span></div>' +
      '<span style="font-size:' + (grand ? 14 : 12) + 'px;font-weight:700;text-align:center">' + E(label) + '</span>' +
      '</div>';
  }
  function vBilan() {
    var m = st.m, t = S.today(), n = S.semaineCourante(m, t), lun = S.lundi(m, n), dr = st.bilanDraft;
    var notes = RESSENTIS.map(function (x) {
      var on = dr.ressenti === x[0];
      return '<button data-act="bres" data-v="' + x[0] + '" aria-pressed="' + on + '" style="height:58px;border-radius:12px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;border:2px solid ' + (on ? 'var(--red);background:var(--red);color:#fff' : 'var(--edge);background:transparent;color:var(--soft)') + '"><span class="oswald" style="font-size:20px">' + x[0] + '</span><span style="font-size:9px;font-weight:600">' + x[1] + '</span></button>';
    }).join('');
    return '<main class="screen" style="padding-bottom:40px">' + backLink('Fermer', 'go', st.bilanRetour || 'accueil') +
      '<div class="col"><span class="over">Semaine ' + (((n - 1) % 16) + 1) + ' · ' + S.plage(lun, S.addDays(lun, 6)) + '</span><span class="h1">Ton bilan de la semaine</span></div>' +
      '<div class="bubblerow" style="align-items:center">' + avatar(72, 'coach-carnet') + '<div class="bubble">Comment s\'est passée ta semaine ? 30 secondes, et je m\'adapte.</div></div>' +
      '<div class="card" style="gap:10px"><span class="h3">Ton ressenti</span><div style="display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:6px">' + notes + '</div>' +
      '<label class="soft" style="font-size:12px;font-weight:600;display:flex;flex-direction:column;gap:6px">Un mot sur ta semaine (facultatif)<textarea class="field" id="bmot" rows="2">' + E(dr.mot || '') + '</textarea></label></div>' +
      '<div class="card" style="flex-direction:row;align-items:center;justify-content:space-between"><span class="col"><span class="soft" style="font-size:12px;font-weight:600">Ton poids (facultatif)</span><span class="row muted" style="font-size:11px;gap:5px">' + ic('lock', 13, 'var(--grey)') + 'Visible par Geoffrey seulement</span></span>' +
      '<span class="row" style="gap:6px"><input class="field" id="bpoids" inputmode="decimal" placeholder="—" value="' + E(dr.poids || '') + '" style="width:84px;height:48px;font-size:18px;font-weight:700"><span class="soft" style="font-size:13px">kg</span></span></div>' +
      '<button class="btn" data-act="bsend"' + (dr.ressenti ? '' : ' disabled') + '>VALIDER</button></main>';
  }
  /* Résultat affiché une fois le bilan validé : même adhérence que dans l'appli coach. */
  function vBilanFait() {
    var m = st.m, t = S.today(), n = S.semaineCourante(m, t), lun = S.lundi(m, n), d = S.duSemaine(m, n, t), a = S.adherence(m, n, t), col = S.couleurAdh(a);
    var reste = d.seances.avenir;
    var habs = d.habitudes.map(function (h, i) { return camembertDu(h, ['#3F8FE0', '#6FB0F2', '#A6D2FA'][i] || '#3F8FE0', 80, h.label); }).join('');
    return '<main class="screen" style="padding-bottom:40px">' + backLink('Fermer', 'go', st.bilanRetour || 'accueil') +
      '<div class="col"><span class="over">Semaine ' + (((n - 1) % 16) + 1) + ' · ' + S.plage(lun, S.addDays(lun, 6)) + '</span><span class="h1">Ta semaine</span></div>' +
      '<div class="card" style="gap:10px"><div class="between" style="align-items:baseline"><span class="h3">Ton adhérence</span><span class="oswald" style="font-size:44px;line-height:1;font-weight:700;color:' + col + '">' + a + ' %</span></div>' +
      '<span style="height:10px;border-radius:5px;background:#0A192F;overflow:hidden;display:block"><span style="display:block;height:10px;border-radius:5px;width:' + a + '%;background:' + col + '"></span></span>' +
      (reste ? '<span class="soft" style="font-size:13px;line-height:1.45">' + (reste > 1 ? 'Il te reste ' + reste + ' séances à faire cette semaine. Elles ne sont pas encore comptées.' : 'Il te reste 1 séance à faire cette semaine. Elle n\'est pas encore comptée.') + '</span>' : '') + '</div>' +
      '<div class="card"><div style="display:grid;grid-template-columns:' + (m.sansRepas ? '1fr' : '1fr 1fr') + ';gap:10px">' +
      camembertDu(d.seances, 'var(--red)', 112, 'Entraînement') + (m.sansRepas ? '' : camembertDu(d.repas, '#3DBE7A', 112, 'Nutrition')) + '</div></div>' +
      (habs ? '<div class="card" style="gap:14px"><span class="h3">Tes habitudes</span><div style="display:grid;grid-template-columns:repeat(' + d.habitudes.length + ',1fr);gap:8px">' + habs + '</div></div>' : '') +
      '<button class="btn" data-act="courbe">VOIR MON ÉVOLUTION</button></main>';
  }
  /* Dernier écran : l'adhérence de chaque semaine depuis le début. Toucher une semaine affiche sa valeur. */
  function vCourbe() {
    var m = st.m, t = S.today(), pts = S.courbeAdherence(m, t), deb = m.adhDepuis, der = pts.length ? pts[pts.length - 1].n : deb, N = Math.max(der, deb + 3);
    var W = 330, H = 230, g = 34, d = 14, h = 26, b = 28, pas = (W - g - d - 20) / (N - deb);
    var X = function (n) { return g + 10 + (n - deb) * pas; }, Y = function (a) { return h + (H - h - b) * (1 - a / 100); };
    var sel = pts.filter(function (p) { return p.n === st.courbeSel; })[0] || pts[pts.length - 1];
    var svg = '<rect x="' + g + '" y="' + Y(100) + '" width="' + (W - g - d) + '" height="' + (Y(80) - Y(100)) + '" fill="#3DBE7A" opacity=".13"/>';
    [0, 50, 80, 100].forEach(function (v) {
      svg += '<line x1="' + g + '" x2="' + (W - d) + '" y1="' + Y(v) + '" y2="' + Y(v) + '" stroke="' + (v === 80 ? '#3DBE7A' : 'var(--line)') + '" stroke-width="1"/>' +
        '<text x="' + (g - 6) + '" y="' + (Y(v) + 4) + '" text-anchor="end" font-size="11" fill="var(--soft)">' + v + '</text>';
    });
    var saut = Math.ceil((N - deb + 1) / 8);
    for (var n = deb; n <= N; n++) if ((n - deb) % saut === 0) svg += '<text x="' + X(n) + '" y="' + (H - 8) + '" text-anchor="middle" font-size="11" fill="' + (n <= der ? 'var(--soft)' : 'var(--grey)') + '">S' + n + '</text>';
    if (pts.length > 1) svg += '<polyline fill="none" stroke="#fff" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" points="' + pts.map(function (p) { return X(p.n).toFixed(1) + ',' + Y(p.a).toFixed(1); }).join(' ') + '"/>';
    var ray = pas < 12 ? 3 : 5;
    pts.forEach(function (p, i) {
      var av = pts[i - 1], ap = pts[i + 1], bas = (av || ap) && (!av || av.a > p.a) && (!ap || ap.a >= p.a);
      var c = S.couleurAdh(p.a), on = p === sel, r = on ? ray + 2 : ray;
      svg += '<circle cx="' + X(p.n).toFixed(1) + '" cy="' + Y(p.a).toFixed(1) + '" r="' + r + '" fill="' + (p.cours ? 'var(--card)' : c) + '" stroke="' + (p.cours ? c : 'var(--card)') + '" stroke-width="' + (p.cours ? 3 : 2) + '"/>' +
        (N - deb < 8 || on ? '<text x="' + X(p.n).toFixed(1) + '" y="' + (bas ? Y(p.a) + r + 14 : Y(p.a) - r - 6).toFixed(1) + '" text-anchor="middle" stroke="var(--card)" stroke-width="3" paint-order="stroke" font-size="12" font-weight="700" fill="#fff">' + p.a + '</text>' : '') +
        '<rect data-act="courbesel" data-v="' + p.n + '" x="' + (X(p.n) - pas / 2).toFixed(1) + '" y="0" width="' + pas.toFixed(1) + '" height="' + H + '" fill="transparent" style="cursor:pointer"/>';
    });
    var phrase = pts.length < 2 ? 'C\'est ton premier point. La courbe se dessine à partir de la semaine prochaine.' : 'Dans la zone verte (80 % et plus), tu es sur la bonne voie. 100 %, c\'est une semaine sans aucun écart.';
    return '<main class="screen" style="padding-bottom:40px">' + backLink('Ta semaine', 'courberetour') +
      '<div class="col"><span class="over">Depuis le ' + S.dateCourte(S.lundi(m, deb)) + '</span><span class="h1">Ton évolution</span></div>' +
      '<div class="card" style="gap:12px"><div class="col" style="gap:4px"><span class="h3">Ton adhérence par semaine</span>' +
      (sel ? '<span class="soft" style="font-size:13px">Semaine ' + sel.n + (sel.cours ? ' (en cours)' : '') + ' <b style="color:#fff">' + sel.a + '\u00a0%</b></span>' : '') + '</div>' +
      '<svg viewBox="0 0 ' + W + ' ' + H + '" style="width:100%;height:auto;display:block" role="img" aria-label="' + E('Adhérence par semaine : ' + pts.map(function (p) { return 'semaine ' + p.n + ', ' + p.a + ' %'; }).join(' ; ')) + '">' + svg + '</svg>' +
      '<span class="soft" style="font-size:13px;line-height:1.45">' + phrase + '</span></div>' +
      '<button class="btn" data-act="go" data-v="' + E(st.bilanRetour || 'accueil') + '">TERMINÉ</button></main>';
  }

  /* Bulles de tuto : à la première ouverture de chaque écran, Geoffrey explique chaque zone, de haut en bas. */
  function tutoEtapes(v) {
    var m = st.m, main = root.querySelector('main');
    if (!main) return [];
    function q(s) { return main.querySelector(s); }
    function qa(s) { return Array.prototype.slice.call(main.querySelectorAll(s)); }
    function carte(el) { return el ? el.closest('.card') : null; }
    var ecarts = Math.round(7 * m.nRepas * 0.2);
    if (v === 'accueil') return [
      ['libre', '<b>Bienvenue ' + E(m.c.prenom) + ' !</b> Je suis Geoffrey, ton coach. Ta saga dure 16 semaines, avec 3 bilans ensemble. Je te fais faire le tour de l’appli en quelques bulles.'],
      [q('.dayitem'), 'Ici, ta séance du jour. Appuie dessus pour l’ouvrir.'],
      [q('.mtile') && q('.mtile').parentElement, 'Ici, tes repas : appuie dessus quand tu as respecté ton plan. Un repas pas coché à la fin de la journée compte comme un écart. Pour valider ta semaine, tu as droit à <b>' + ecarts + ' écarts</b> maximum.'],
      [q('.htile') && q('.htile').parentElement, 'Ici, tes habitudes : à cocher tous les jours.'],
      [carte(q('.bar')), 'Ici, ta progression : chaque semaine réussie fait avancer ta barre vers le chapitre suivant.'],
      [root.querySelector('.nav'), 'En bas, tout le reste : ta semaine, ton suivi et ton historique.']
    ];
    if (v === 'planning') return [
      [qa('.card'), 'Chaque dimanche, place et verrouille tes jours de sport. Le meilleur moyen de t’y tenir, c’est de te donner rendez-vous à toi-même : prends le temps de bien les choisir.'],
      [q('[data-act=lock]'), 'Tes jours sont choisis ? Verrouille ta semaine : c’est ton engagement.']
    ];
    if (v === 'semaine') return [
      [q('.days7'), 'Ta semaine, jour par jour. Chaque point est une séance prévue : il passe au vert quand elle est faite. Touche un jour pour voir ce qu’il y a.'],
      [qa('.scard').length ? qa('.scard') : null, 'Ici, les séances du jour, dans l’ordre. Appuie sur une séance pour l’ouvrir. Au début, tu vas avoir plein de questions : c’est normal.']
    ];
    if (v === 'seance') {
      var row = qa('.srow').filter(function (r) { return !r.classList.contains('done'); })[0];
      return [
        [q('.voirbtn') && q('.voirbtn').closest('.col'), 'Appuie ici : la vidéo du mouvement quand il y en a une, et ta note. Tu la retrouveras ici la semaine d’après.'],
        [row, 'Les kg et les reps sont déjà remplis, d’après ton max ou ta dernière séance. Tu as fait autre chose ? Corrige : c’est ce qui me permet d’ajuster.'],
        [row && row.querySelector('.srpe'), 'Puis choisis ton RPE : combien de reps il te restait en réserve. La série passe au vert, elle est validée.'],
        [q('.sfoot'), 'Les WOD s’ouvrent dans leur propre écran, avec le chrono. À la fin, valide ta séance ici.']
      ];
    }
    if (v === 'nutrition') return [
      [carte(q('.grid8')), 'Ici, ta nutrition et tes habitudes de la semaine. Tu as oublié un jour ? Tu peux le corriger ici.'],
      [qa('.card').filter(function (c) { return /bilan de la semaine/i.test(c.textContent); })[0], 'Pense à faire ton bilan en fin de semaine : il s’ouvre le samedi.'],
      [carte(q('[data-act=meal]')), 'Ton plan alimentaire : ce sont des recommandations, pas des règles gravées. On les ajuste ensemble au fil des semaines.'],
      [carte(q('[data-act=habopen]')), 'Tes habitudes et leurs objectifs : tu peux les modifier ici.']
    ];
    if (v === 'historique') {
      var semaines = qa('[data-act=week]').filter(function (a) { return !a.closest('.card .card') && a.parentElement && a.parentElement.parentElement === main; });
      return [
        [main.children[1], 'Ton parcours en un coup d’œil : tes sagas, tes chapitres et toutes tes séances.'],
        [carte(q('.okdot')), 'Tes bilans avec moi : appuie sur un bilan fait pour revoir tes notes et tes progrès.'],
        [semaines.length ? semaines : null, 'Ici, tes semaines passées. Appuie sur une semaine pour revoir ce que tu as fait.'],
        [carte(q('[data-act=sagaopen]')), 'Quand une saga est terminée, elle se range ici.']
      ];
    }
    return [];
  }
  var tuto = null, tutoEl = null;
  function tutoVus() { try { return JSON.parse(localStorage.getItem('sagaTuto2:' + st.m.c.id) || '{}'); } catch (e) { return st.tutoMem || (st.tutoMem = {}); } }
  function tutoId(v) { return v === 'semaine' ? 'semaine2' : v; }
  function tutoMarquer(v) { var o = tutoVus(); o[tutoId(v)] = 1; try { localStorage.setItem('sagaTuto2:' + st.m.c.id, JSON.stringify(o)); } catch (e) { st.tutoMem = o; } }
  function tutoVerifier() {
    var v = st.view;
    if (tuto || st.sheet || !st.m || tutoVus()[tutoId(v)]) return;
    var etapes = tutoEtapes(v).filter(function (x) { return x[0] && (!Array.isArray(x[0]) || x[0].length); });
    if (!etapes.length) return;
    tuto = { v: v, i: 0, etapes: etapes };
    setTimeout(tutoAfficher, 350);
  }
  function tutoFin() {
    if (tuto) tutoMarquer(tuto.v);
    tuto = null; if (tutoEl) { tutoEl.remove(); tutoEl = null; }
  }
  function tutoAfficher() {
    if (!tuto) return;
    if (st.view !== tuto.v) { tuto = null; if (tutoEl) { tutoEl.remove(); tutoEl = null; } return; }
    var e = tuto.etapes[tuto.i];
    if (e[0] === 'libre') {
      window.scrollTo(0, 0);
      if (!tutoEl) { tutoEl = document.createElement('div'); tutoEl.className = 'tz'; document.body.appendChild(tutoEl); tutoEl.addEventListener('click', function () { if (!tuto) return; tuto.i++; if (tuto.i >= tuto.etapes.length) tutoFin(); else tutoAfficher(); }); }
      var n0 = tuto.etapes.length;
      tutoEl.innerHTML = '<div style="position:fixed;inset:0;background:rgba(5,12,25,.76)"></div><div class="tbub" style="top:32%">' + avatar(40) +
        '<div class="b"><span>' + e[1] + '</span><div class="between"><span class="muted" style="font-size:11px;color:#5A6070;font-weight:600">' + (tuto.i + 1) + ' / ' + n0 + '</span><span class="tnext">Suivant</span></div></div></div>';
      return;
    }
    var els = Array.isArray(e[0]) ? e[0] : [e[0]];
    if (!els[0] || !document.body.contains(els[0])) { tuto.etapes = tutoEtapes(tuto.v).filter(function (x) { return x[0]; }); e = tuto.etapes[tuto.i]; if (!e) return tutoFin(); els = Array.isArray(e[0]) ? e[0] : [e[0]]; }
    els[0].scrollIntoView({ block: 'center' });
    setTimeout(function () {
      if (!tuto) return;
      var r = els.map(function (x) { return x.getBoundingClientRect(); }).reduce(function (a, b) { return { left: Math.min(a.left, b.left), top: Math.min(a.top, b.top), right: Math.max(a.right, b.right), bottom: Math.max(a.bottom, b.bottom) }; });
      var H = window.innerHeight, W = window.innerWidth, pad = 6, n = tuto.etapes.length, k = tuto.i + 1;
      // le cadre reste toujours visible dans l'écran (barre d'onglets collée en bas, éléments plus hauts que l'écran)
      r = { left: Math.max(pad + 3, r.left), right: Math.min(W - pad - 3, r.right), top: Math.max(pad + 3, r.top), bottom: Math.min(H - pad - 3, r.bottom) };
      var dessous = H - r.bottom > 190 || r.top < 190;
      if (!tutoEl) { tutoEl = document.createElement('div'); tutoEl.className = 'tz'; document.body.appendChild(tutoEl); tutoEl.addEventListener('click', function () { if (!tuto) return; tuto.i++; if (tuto.i >= tuto.etapes.length) tutoFin(); else tutoAfficher(); }); }
      tutoEl.innerHTML = '<div class="tring" style="left:' + (r.left - pad) + 'px;top:' + (r.top - pad) + 'px;width:' + (r.right - r.left + 2 * pad) + 'px;height:' + (r.bottom - r.top + 2 * pad) + 'px"></div>' +
        '<div class="tbub" style="' + (dessous ? 'top:' + Math.min(H - 170, r.bottom + 22) : 'bottom:' + Math.min(H - 170, H - r.top + 22)) + 'px">' + avatar(40) +
        '<div class="b"><span>' + e[1] + '</span><div class="between"><span class="muted" style="font-size:11px;color:#5A6070;font-weight:600">' + k + ' / ' + n + '</span><span class="tnext">' + (k < n ? 'Suivant' : 'C’est parti') + '</span></div></div></div>';
    }, 260);
  }

  /* Pose du coach sur « Séance validée » : fêtes, record, semaine complète, sinon poings levés */
  function poseBravo(b) {
    var d = S.iso(S.today()).slice(5);
    if (d >= '12-24' && d <= '12-26') return 'coach-noel';
    if (d === '12-31' || d <= '01-07') return 'coach-nouvelan';
    if (b.record) return 'coach-record';
    if (b.faites >= b.total) return 'coach-semaine';
    return ['coach-bravo', 'coach-bravo2', 'coach-bravo3', 'coach-bravo4'][b.tirage || 0];
  }
  /* Record : une charge de cette séance dépasse tout ce qui a été fait avant sur le même mouvement */
  function recordSeance(m, seanceId) {
    var ordre = {}; m.seances.forEach(function (x, i) { ordre[x.id] = i; });
    var cur = ordre[seanceId], max = function (e) {
      var sr = m.series[e.id] || {}, kg = 0;
      Object.keys(sr).forEach(function (k) { kg = Math.max(kg, S.num(sr[k].kg)); });
      return kg || S.num((m.retEx[e.id] || {}).kg);
    };
    return m.raw.exercices.some(function (e) {
      if (e.seance_id !== seanceId) return false;
      var kg = max(e), nom = String(e.nom).trim().toLowerCase(), avant = 0;
      if (!kg) return false;
      m.raw.exercices.forEach(function (o) { if (ordre[o.seance_id] < cur && String(o.nom).trim().toLowerCase() === nom) avant = Math.max(avant, max(o)); });
      return avant > 0 && kg > avant;
    });
  }
  /* Séance validée : écran sobre, séances de la semaine et chapitre qui avance */
  function vBravo() {
    var b = st.bravo, m = st.m;
    var bars = '';
    for (var i = 0; i < b.total; i++) bars += '<span class="sbar' + (i < b.faites ? ' on' : '') + (i === b.faites - 1 ? ' pop' : '') + '"></span>';
    return '<main class="screen" style="justify-content:center;align-items:center;gap:22px;padding-bottom:40px;text-align:center">' +
      avatar(120, poseBravo(b)) +
      '<span class="h1" style="font-size:32px;animation:pop .5s ease">Séance validée</span>' +
      '<div class="card" style="width:100%;gap:14px;text-align:left">' +
      '<div class="col" style="gap:8px"><div class="between"><span style="font-size:13px;font-weight:700">Tes séances de la semaine</span><span class="oswald" style="font-size:18px">' + b.faites + '/' + b.total + '</span></div>' +
      '<div style="display:grid;grid-template-columns:repeat(' + b.total + ',minmax(0,1fr));gap:6px">' + bars + '</div></div>' +
      '<div class="col" style="gap:8px;border-top:1px solid var(--line);padding-top:14px"><div class="row" style="gap:12px"><span class="oswald" style="font-size:40px;line-height:1;font-weight:700">' + b.chap + '</span><div class="col"><span class="over">Chapitre</span><span class="h2" style="font-size:19px">' + E(b.nom) + '</span></div></div>' +
      '<div class="bar" style="height:10px"><i id="bbar" style="animation:none;width:' + b.avant.toFixed(1) + '%;transition:width 1.2s ease .4s"></i></div>' +
      '<span class="muted" style="font-size:12px">Prochain : Ch. ' + b.suivant + ' · ' + E(S.nomChapitre(b.suivant)) + '</span></div></div>' +
      '<button class="btn white" data-act="go" data-v="accueil">CONTINUER</button></main>';
  }

  /* Workout (cardio + minuteur) */
  function dureeMin(e) { var x = String(e.nom + ' ' + e.cible).match(/(\d+)\s*(min|')/i); return x ? +x[1] : 0; }
  /* Intervalles d'un WOD (HIIT et EMOM), lus dans le nom, la cible et le contenu. null = minuteur simple.
     HIIT : « 40 s / 20 s » + « 10 × », « 4 × 8 min » ou « 3 tours » dans la cible. Récup entre blocs = le temps qui reste.
     EMOM : « EMOM 40 min » = 1 min, « E5MOM 25 min » = 5 min. Une ligne par minute si le contenu commence par « Min 1 » ou si la consigne parle de rotation. */
  function planWod(e) {
    var f = String(e.format).toLowerCase(), total = dureeMin(e) * 60, cible = String(e.cible || ''), l = [];
    if (!total) return null;
    var lignes = S.lignes(e.contenu).map(function (x) { return x.map(function (y) { return String(y || '').trim(); }); });
    function detail(x) { return x.slice(1).filter(function (y) { return y && !/^\d+\s*s$/i.test(y); }).join(' · '); }
    function pause(n) { return /^(repos|r[ée]cup|tr[èe]s facile)/i.test(n); }
    if (f === 'emom') {
      var x = String(e.nom).match(/\be(\d*)mom\b/i), pas = (x && +x[1] || 1) * 60, n = total / pas;
      if (n !== Math.floor(n)) return null;
      var min = lignes.length > 0 && lignes.every(function (y) { return /^min\s*\d+/i.test(y[0]); });
      var rot = pas === 60 && lignes.length > 1 && (min || /rotation/i.test(e.consigne || ''));
      for (var i = 0; i < n; i++) {
        var li = rot ? lignes[i % lignes.length] : lignes.length === 1 || pas > 60 ? lignes[0] : null, t = rot ? Math.floor(i / lignes.length) : i;
        var nom = li ? li[0].replace(/^min\s*\d+\s*[·:\-]?\s*/i, '') : 'Minute ' + (i + 1), det = li ? detail(li) : '';
        var plus = det.match(/^(\d+),? puis \+\s*(\d+) par tour/i);
        if (plus) det = String(+plus[1] + t * +plus[2]);
        if (!nom) { nom = det || 'Minute ' + (i + 1); det = ''; }
        if (/^\d+$/.test(det)) det += ' reps';
        l.push({ dur: pas, repos: pause(nom), nom: nom, det: det,
          pos: rot ? 'Tour ' + (t + 1) + ' / ' + Math.ceil(n / lignes.length) + ' · minute ' + (i + 1) + ' / ' + n : (pas > 60 ? 'Tour ' : 'Minute ') + (i + 1) + ' / ' + n });
      }
    } else if (f === 'hiit') {
      var c = cible.match(/(\d+)\s*s\s*\/\s*(\d+)\s*s/i); if (!c) return null;
      var eff = +c[1], rep = +c[2], duo = eff + rep, blocs = 1, parBloc = 0, mot = 'Bloc ', y;
      var mv = lignes.filter(function (z) { return z[0] && !pause(z[0]) && !/^effort$/i.test(z[0]); });
      var off = lignes.filter(function (z) { return pause(z[0]); })[0];
      if ((y = cible.match(/(\d+)\s*[×x]\s*(\d+)\s*min/i))) { blocs = +y[1]; parBloc = +y[2] * 60 / duo; }
      else if ((y = cible.match(/(\d+)\s*tours?/i)) && mv.length) { blocs = +y[1]; parBloc = mv.length; mot = 'Tour '; }
      else if ((y = cible.match(/(\d+)\s*[×x]\s*\d+\s*s/i))) parBloc = +y[1];
      else parBloc = total / duo;
      var recup = blocs > 1 ? (total - blocs * parBloc * duo) / (blocs - 1) : 0;
      if (!parBloc || parBloc !== Math.floor(parBloc) || recup < 0 || (blocs === 1 && parBloc * duo !== total)) return null;
      for (var b = 0; b < blocs; b++) {
        for (var k = 0; k < parBloc; k++) {
          var q = mv.length ? mv[k % mv.length] : null, pos = (blocs > 1 ? mot + (b + 1) + ' / ' + blocs + ' · ' : '') + 'intervalle ' + (k + 1) + ' / ' + parBloc;
          pos = pos.charAt(0).toUpperCase() + pos.slice(1);
          l.push({ dur: eff, repos: false, nom: q ? q[0] : 'Effort', det: q ? detail(q) : '', pos: pos });
          if (rep) l.push({ dur: rep, repos: true, nom: off ? off[0] : 'Repos', det: '', pos: pos });
        }
        if (recup && b < blocs - 1) l.push({ dur: recup, repos: true, nom: 'Récup', det: '', pos: mot + (b + 1) + ' / ' + blocs + ' terminé' });
      }
    } else return null;
    var d = 0; l.forEach(function (z) { z.debut = d; d += z.dur; });
    return l.length && Math.abs(d - total) < 1 ? l : null;
  }
  function horloge(s) { return ('0' + Math.floor(s / 60)).slice(-2) + ':' + ('0' + Math.floor(s % 60)).slice(-2); }
  function dureeCourte(s) { return s >= 60 ? Math.floor(s / 60) + ' min' + (s % 60 ? ' ' + s % 60 : '') : s + ' s'; }
  function etatPlan(l, el) {
    var i = 0; while (i < l.length - 1 && el >= l[i + 1].debut) i++;
    var p = l[i], nx = l[i + 1], fin = l[l.length - 1].debut + l[l.length - 1].dur, fini = el >= fin;
    return { i: i, p: p, fini: fini, reste: fini ? 0 : Math.ceil(p.debut + p.dur - el), pct: Math.min(100, el / fin * 100).toFixed(1),
      cls: 'ivl' + (fini ? ' fini' : p.repos ? ' repos' : ''), nom: fini ? 'Terminé' : p.nom, det: fini ? '' : p.det,
      suite: fini ? '' : nx ? 'Ensuite : ' + nx.nom + (nx.det ? ' · ' + nx.det : '') + (nx.dur !== p.dur ? ' · ' + dureeCourte(nx.dur) : '') : 'Dernier intervalle',
      temps: horloge(Math.min(el, fin)) + ' / ' + horloge(fin) };
  }
  function htmlPlan(l, el) {
    var t = etatPlan(l, el);
    return '<div class="' + t.cls + '" id="ivl"><span class="ivpos" id="ivpos">' + E(t.p.pos) + '</span><span class="oswald ivnom" id="ivnom">' + E(t.nom) + '</span><span class="ivdet" id="ivdet">' + E(t.det) + '</span>' +
      '<span class="oswald ivclock" id="clock">' + horloge(t.reste) + '</span><span class="ivsuite" id="ivsuite">' + E(t.suite) + '</span></div>' +
      '<div class="between" style="width:100%;font-size:12px"><span class="muted">Temps total</span><span class="soft" id="ivtemps" style="font-weight:600">' + t.temps + '</span></div>';
  }
  /* Case « score » : seulement si la consigne contient « Score : … » (HIIT et EMOM). */
  function scoreDe(e) {
    var x = ['hiit', 'emom'].indexOf(String(e.format).toLowerCase()) >= 0 && String(e.consigne || '').match(/score\s*:\s*([^.\n]+)/i);
    return x ? { lab: x[1].trim().charAt(0).toUpperCase() + x[1].trim().slice(1), unite: /calorie|\bcal\b/i.test(x[1]) ? 'cal' : '' } : null;
  }
  function vWorkout() {
    var e = findEx(st.run.id), f = String(e.format).toLowerCase(), r = st.m.retEx[e.id] || {};
    var w = st.run, total = dureeMin(e) * 60;
    var el = w.before + (w.running ? (Date.now() - w.startAt) / 1000 : 0);
    var countUp = f === 'fortime', plan = planWod(e), sc = scoreDe(e), lance = !!plan && (w.running || w.before > 0);
    var br = st.wodRes && st.wodRes.id === e.id ? st.wodRes : {};
    var shown = countUp ? el : Math.max(0, total - el);
    if (!total && !countUp) shown = el;
    var done = total && el >= total;
    var mm = Math.floor(shown / 60), ss = Math.floor(shown % 60);
    var minute = f === 'emom' && total ? '<span class="soft" id="tmin" style="font-size:14px">Minute ' + Math.min(Math.floor(el / 60) + 1, total / 60) + ' / ' + (total / 60) + '</span>' : '';
    var lignes = S.lignes(e.contenu).map(function (l, i) {
      return '<div class="between" style="font-size:15px;font-weight:600;' + (i ? 'border-top:1px solid var(--line);padding-top:10px' : '') + '">' + nomWod(l[0]) + '<span class="soft">' + E(l.slice(1).join(' · ')) + '</span></div>';
    }).join('');
    var res = f === 'amrap'
      ? '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px"><label class="soft" style="font-size:12px;display:flex;flex-direction:column;gap:6px;white-space:nowrap">Tours<input class="field" id="r1" inputmode="numeric" placeholder="0" value="' + E(br.r1 || '') + '" style="height:48px;background:var(--card);font-size:18px"></label><label class="soft" style="font-size:12px;display:flex;flex-direction:column;gap:6px;white-space:nowrap">Reps en plus<input class="field" id="r2" inputmode="numeric" placeholder="0" value="' + E(br.r2 || '') + '" style="height:48px;background:var(--card);font-size:18px"></label></div>'
      : f === 'fortime' ? '<label class="soft" style="font-size:12px;display:flex;flex-direction:column;gap:6px">Ton temps<input class="field" id="r1" placeholder="mm:ss" value="' + (br.r1 !== undefined ? E(br.r1) : el ? (mm < 10 ? '0' : '') + mm + ':' + (ss < 10 ? '0' : '') + ss : '') + '" style="height:48px;background:var(--card);font-size:18px"></label>'
      : sc ? '<label class="soft" style="font-size:12px;display:flex;flex-direction:column;gap:6px">' + E(sc.lab) + '<input class="field" id="r1" ' + (sc.unite ? 'inputmode="numeric" placeholder="0"' : 'placeholder="Ton score"') + ' value="' + E(br.r1 !== undefined ? br.r1 : String(r.resultat || '').replace(/ cal$/, '')) + '" style="height:48px;background:var(--card);font-size:18px"></label>' : '';
    if (st.wodRpe === undefined || st.wodRpeId !== e.id) { st.wodRpe = r.rpe || ''; st.wodRpeId = e.id; }
    return '<main class="screen" style="padding-bottom:30px">' + backLink('Retour à la séance', 'seance', e.seance_id) +
      '<div class="col"><span class="over">' + E(e.bloc || 'Cardio') + '</span><span class="h1" style="font-size:34px">' + E(e.nom) + '</span>' + (e.cible ? '<span class="muted" style="font-size:12px">' + E(e.cible) + '</span>' : '') + '</div>' +
      /* Minuteur par intervalles lancé : contenu et stratégie masqués, le chrono reste en haut de l'écran. */
      (lignes && !lance ? '<div class="card">' + lignes + '</div>' : '') +
      (e.consigne && !lance && !(st.stratFermee || {})[e.id] ? bulle('<span class="oswald" style="font-size:13px;color:var(--red);letter-spacing:1px">LA STRATÉGIE</span><span>' + E(e.consigne) + '</span>', 'closestrat') : '') +
      '<div class="col" style="align-items:center;gap:12px;padding:6px 0">' + (plan ? htmlPlan(plan, el) : '<span class="oswald" id="clock" style="font-size:76px;line-height:1;font-weight:700;letter-spacing:2px;color:' + (done ? 'var(--red)' : '#fff') + '">' + (mm < 10 ? '0' : '') + mm + ':' + (ss < 10 ? '0' : '') + ss + '</span>' + minute) +
      (total ? '<div class="bar" style="width:100%"><i id="tbar" style="animation:none;width:' + Math.min(100, el / total * 100).toFixed(1) + '%"></i></div>' : '') +
      '<div class="row" style="gap:12px"><button class="btn" data-act="tgo" style="width:150px;border-radius:26px">' + (done ? 'TERMINÉ' : w.running ? 'PAUSE' : w.before ? 'REPRENDRE' : 'GO') + '</button><button class="x" data-act="treset" style="width:52px;height:52px;border:2px solid var(--edge);background:transparent" aria-label="Remettre à zéro">' + ic('reset', 20, '#fff') + '</button></div></div>' +
      '<div class="col" style="gap:10px;margin-top:auto"><span class="over">Ton résultat</span>' + res +
      '<label class="soft" style="font-size:12px;display:flex;flex-direction:column;gap:6px">RPE<button class="srpe big' + (st.wodRpe ? ' has' : '') + '" data-act="rpeopen" data-v="wod">' + (st.wodRpe ? E(st.wodRpe) : 'Choisis ton RPE') + '</button></label>' +
      (r.fait === 'oui' ? '<span class="reply">Déjà validé' + (r.resultat ? ' · ' + E(r.resultat) : '') + '</span>' : '') +
      '<button class="btn white" data-act="wsave">VALIDER LE WORKOUT</button></div></main>';
  }
  function tick() {
    if (st.view !== 'workout' || !st.run || !st.run.running) return;
    var e = findEx(st.run.id), f = String(e.format).toLowerCase(), total = dureeMin(e) * 60;
    var el = st.run.before + (Date.now() - st.run.startAt) / 1000;
    if (total && el >= total && f !== 'fortime') { st.run.before = total; st.run.running = false; stopTimer(); beep(3); render(); return; }
    var plan = planWod(e);
    if (plan) {
      var t2 = etatPlan(plan, el);
      if (st.run.phase !== undefined && t2.i !== st.run.phase) beep(t2.p.repos ? 1 : 2, t2.p.repos ? 560 : 1040);
      else if (t2.reste <= 3 && t2.reste !== st.run.decompte && t2.p.dur >= 10) beep(1, 740, 0.08);
      st.run.phase = t2.i; st.run.decompte = t2.reste;
      var boite = document.getElementById('ivl'); if (!boite) return;
      boite.className = t2.cls;
      [['ivpos', t2.p.pos], ['ivnom', t2.nom], ['ivdet', t2.det], ['clock', horloge(t2.reste)], ['ivsuite', t2.suite], ['ivtemps', t2.temps]].forEach(function (z) { var o = document.getElementById(z[0]); if (o && o.textContent !== z[1]) o.textContent = z[1]; });
      var bp = document.getElementById('tbar'); if (bp) bp.style.width = t2.pct + '%';
      return;
    }
    var curMin = Math.floor(el / 60);
    if (f === 'emom' && st.run.lastMin !== undefined && curMin !== st.run.lastMin) beep(1);
    st.run.lastMin = curMin;
    var shown = f === 'fortime' || !total ? el : Math.max(0, total - el);
    var mm = Math.floor(shown / 60), ss = Math.floor(shown % 60);
    var c = document.getElementById('clock'); if (c) c.textContent = (mm < 10 ? '0' : '') + mm + ':' + (ss < 10 ? '0' : '') + ss;
    var b = document.getElementById('tbar'); if (b && total) b.style.width = Math.min(100, el / total * 100).toFixed(1) + '%';
    var t = document.getElementById('tmin'); if (t && total) t.textContent = 'Minute ' + Math.min(curMin + 1, total / 60) + ' / ' + (total / 60);
    var r1 = document.getElementById('r1'); if (r1 && f === 'fortime' && document.activeElement !== r1 && !(st.wodRes && st.wodRes.id === e.id)) r1.value = c ? c.textContent : '';
  }
  var audio;
  function beep(n, freq, dur) {
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      for (var i = 0; i < n; i++) {
        var o = audio.createOscillator(), g = audio.createGain();
        o.frequency.value = freq || 880; o.connect(g); g.connect(audio.destination);
        g.gain.setValueAtTime(0.25, audio.currentTime + i * 0.35);
        o.start(audio.currentTime + i * 0.35); o.stop(audio.currentTime + i * 0.35 + (dur || 0.2));
      }
      if (navigator.vibrate) navigator.vibrate(dur ? 60 : 200);
    } catch (e) {}
  }
  var wakeLock = null;
  function keepAwake(on) {
    try {
      if (on && navigator.wakeLock) navigator.wakeLock.request('screen').then(function (l) { wakeLock = l; }).catch(function () {});
      else if (!on && wakeLock) { wakeLock.release(); wakeLock = null; }
    } catch (e) {}
  }

  /* Planning */
  function vPlanning() {
    var m = st.m, dr = st.planDraft, lun = S.lundi(m, dr.n), ss = S.seancesSemaine(m, dr.n);
    var all = ss.every(function (s) { return dr.picks[s.id]; });
    var cards = ss.map(function (s) {
      var days = '';
      for (var i = 0; i < 7; i++) {
        var d = S.addDays(lun, i), iso = S.iso(d), on = dr.picks[s.id] === iso;
        days += '<button data-act="pick" data-id="' + E(s.id) + '" data-v="' + iso + '" aria-pressed="' + on + '" style="height:44px;border-radius:10px;font-size:11px;font-weight:700;padding:0;border:2px solid ' + (on ? 'var(--red);background:var(--red);color:#fff' : 'var(--edge);background:transparent;color:var(--soft)') + ';' + (dr.locked && !on ? 'opacity:.4' : '') + '">' + S.jourCourt(d) + '<br><span style="font-weight:500;font-size:10px">' + d.getDate() + '</span></button>';
      }
      return '<div class="card"><div class="between"><span class="h3" style="font-size:17px">' + E(s.jour) + ' · ' + E(s.nom) + '</span><span class="muted" style="font-size:11px">' + (s.avec_coach === 'oui' ? 'Avec le coach' : 'En autonomie') + '</span></div><div class="week7" style="gap:4px">' + days + '</div></div>';
    }).join('');
    return '<main class="screen" style="padding-bottom:40px">' + backLink('Fermer', 'go', 'accueil') +
      '<div class="col"><span class="over">Semaine ' + (((dr.n - 1) % 16) + 1) + ' · ' + S.plageLongue(lun, S.addDays(lun, 6)) + '</span><span class="h1">Place tes séances</span><span class="soft" style="font-size:13px">Choisis un jour pour chaque séance, puis verrouille ta semaine.</span></div>' +
      cards + '<button class="btn" data-act="lock" ' + (all ? '' : 'disabled') + ' style="' + (dr.locked ? 'background:var(--card);border:2px solid var(--red)' : '') + '">' + ic('lock', 18, '#fff') + (dr.locked ? 'SEMAINE VERROUILLÉE' : 'VERROUILLER MA SEMAINE') + '</button>' +
      '<span class="muted" style="font-size:12px;text-align:center">' + (dr.locked ? 'Un imprévu ? Touche une séance pour la déplacer, puis verrouille à nouveau.' : all ? 'Tout est placé.' : 'Place toutes tes séances pour verrouiller.') + '</span></main>';
  }

  /* ---------- Événements ---------- */
  var kgTimers = {};
  root.addEventListener('click', function (ev) {
    var el = ev.target.closest('[data-act]'); if (!el) return;
    var a = el.getAttribute('data-act'), id = el.getAttribute('data-id'), v = el.getAttribute('data-v'), m = st.m;
    if (a === 'closebg') { if (ev.target === el) { st.sheet = null; render(); } return; }
    if (['kg', 'rpe', 'habedit', 'sval'].indexOf(a) >= 0) return;
    if (el.tagName === 'A') ev.preventDefault();
    switch (a) {
      case 'reload': load(); break;
      case 'go': stopTimer(); st.view = v; st.sheet = null; window.scrollTo(0, 0); render(); break;
      case 'mesures':
        var dm = st.mesD || {}, tl = String(dm.taille || '').trim(), pd = String(dm.poids || '').trim(), im = S.iso(m.debut);
        if (!tl && !pd) { toast('Remplis au moins une mesure'); break; }
        m.bilans[im] = Object.assign({ date: im, titre: 'Bilan de départ' }, m.bilans[im], { taille: tl, poids: pd });
        st.mesEdit = false; st.mesD = null; render(); toast('Mesures enregistrées');
        save('client.saveMesures', { taille: tl, poids: pd }); break;
      case 'mesedit': st.mesEdit = true; st.mesD = null; st.view = 'accueil'; window.scrollTo(0, 0); render(); break;
      case 'bopen': (st.bOpen = st.bOpen || {})[v] = !(st.bOpen || {})[v]; render(); break;
      case 'courbe': st.view = 'bilancourbe'; st.courbeSel = 0; window.scrollTo(0, 0); render(); break;
      case 'courberetour': st.view = 'bilanfait'; window.scrollTo(0, 0); render(); break;
      case 'courbesel': st.courbeSel = +v; render(); break;
      case 'bilanvoir': st.bilanRetour = v || 'accueil'; st.view = 'bilanfait'; window.scrollTo(0, 0); render(); break;
      case 'bilan':
        var bn = S.semaineCourante(m, S.today()), ex0 = m.bilansSem[bn] || {};
        st.bilanDraft = { ressenti: ex0.ressenti || '', mot: ex0.mot || '', poids: ex0.poids || '' }; st.bilanRetour = v || 'accueil';
        st.view = 'bilan'; st.sheet = null; window.scrollTo(0, 0); render(); break;
      case 'bres':
        st.bilanDraft.mot = (document.getElementById('bmot') || {}).value || ''; st.bilanDraft.poids = (document.getElementById('bpoids') || {}).value || '';
        st.bilanDraft.ressenti = v; render(); break;
      case 'bsend':
        var bd = st.bilanDraft, wn = S.semaineCourante(m, S.today());
        bd.mot = ((document.getElementById('bmot') || {}).value || '').trim(); bd.poids = ((document.getElementById('bpoids') || {}).value || '').trim();
        if (!bd.ressenti) return;
        m.bilansSem[wn] = { semaine: wn, ressenti: bd.ressenti, mot: bd.mot, poids: bd.poids, date: S.iso(S.today()) };
        st.view = 'bilanfait'; window.scrollTo(0, 0); render(); toast('Bilan envoyé à Geoffrey');
        save('client.saveBilanSemaine', { semaine: wn, ressenti: bd.ressenti, mot: bd.mot, poids: bd.poids }); break;
      case 'seance': stopTimer(); st.view = 'seance'; st.seanceId = v; st.sheet = null; window.scrollTo(0, 0); render(); break;
      case 'jour': st.jourAnim = v > st.jour ? 'r' : v < st.jour ? 'l' : ''; st.jour = v; render(); st.jourAnim = ''; break;
      case 'rpeopen':
        if (v === 'wod') st.sheet = { type: 'rpe', wod: true };
        else { var inp = root.querySelectorAll('.srow[data-key="' + v + '"] .sin'); Array.prototype.forEach.call(inp, function (x) { var d0 = st.ser[v] = st.ser[v] || {}; d0[x.getAttribute('data-k')] = x.value; }); st.sheet = { type: 'rpe', id: v }; }
        render(); break;
      case 'rpepick':
        var shp = st.sheet; st.sheet = null;
        if (shp.wod) { st.wodRpe = v; render(); break; }
        var dk = st.ser[shp.id] = st.ser[shp.id] || {}; dk.rpe = v;
        render(); sauverSerie(shp.id); break;
      case 'closebulle': st.bulleFermee = true; render(); break;
      case 'closestrat': (st.stratFermee = st.stratFermee || {})[st.run.id] = true; render(); break;
      case 'sagaopen': (st.sagaOpen = st.sagaOpen || {})[v] = !(st.sagaOpen || {})[v]; render(); break;
      case 'popen': st.open['p' + id] = !st.open['p' + id]; render(); break;
      case 'cycle':
        var nx = m.repas[id] === 'ok' ? '' : 'ok';
        m.repas[id] = nx; st.anim = id; render();
        save('client.setRepas', { date: id.split('#')[0], repas: id.split('#')[1], statut: nx }); break;
      case 'habd':
        var hk = id; m.hab[hk] = !m.hab[hk]; render();
        save('client.setHabitude', { date: hk.split('#')[0], habitude: hk.split('#')[1], cochee: m.hab[hk] }); break;
      case 'toggle':
        var s = m.seances.filter(function (x) { return x.id === id; })[0];
        var curOpen = st.open[id] !== undefined ? st.open[id] : (!S.faite(m, s) && estAujourdhui(s));
        st.open[id] = !curOpen; st.anim = id; render(); break;
      case 'note': st.sheet = { type: 'exercice', id: id, mode: 'note' }; render(); setTimeout(function () { var ta = document.getElementById('note'); if (ta) ta.focus(); }, 380); break;
      case 'voir': st.sheet = { type: 'exercice', id: id, mode: 'voir' }; render(); break;
      case 'voirvideo': st.sheet = { type: 'video', id: id }; render(); break;
      case 'lirevideo':
        /* Sans son et en boucle. Remplace la miniature sans redessiner l'écran. */
        var fr = document.createElement('iframe');
        fr.className = 'vidbox yt'; fr.title = 'Vidéo du mouvement'; fr.allow = 'autoplay; encrypted-media; fullscreen'; fr.referrerPolicy = 'strict-origin-when-cross-origin';
        fr.src = 'https://www.youtube-nocookie.com/embed/' + id + '?autoplay=1&mute=1&playsinline=1&loop=1&rel=0&playlist=' + id;
        var ly = document.createElement('a');
        ly.className = 'ytlien'; ly.href = 'https://www.youtube.com/shorts/' + id; ly.target = '_blank'; ly.rel = 'noopener'; ly.textContent = 'Elle ne se lance pas ? Ouvrir sur YouTube';
        el.parentNode.insertBefore(ly, el.nextSibling); el.parentNode.replaceChild(fr, el); break;
      case 'versnote': st.sheet = { type: 'exercice', id: st.sheet.id, mode: 'note' }; render(); setTimeout(function () { var ta = document.getElementById('note'); if (ta) ta.focus(); }, 50); break;
      case 'meal': st.sheet = { type: 'repas', id: id }; render(); break;
      case 'close': st.sheet = null; render(); break;
      case 'sendnote':
        var txt = (document.getElementById('note') || {}).value || '';
        if (!txt.trim()) { toast('Écris quelque chose avant d\'enregistrer'); return; }
        var type = el.getAttribute('data-type');
        var tmp = { id: 'tmp' + Date.now(), type_cible: type, cible_id: id, destinataire: 'coach', texte: txt.trim(), date: S.iso(S.today()), lu: 'non', reponse: '' };
        m.msgs.push(tmp); st.sheet = null; render(); toast('Note enregistrée');
        save('client.sendNote', { type_cible: type, cible_id: id, destinataire: 'coach', texte: txt.trim() }).then(function (msg) { Object.assign(tmp, msg); });
        break;
      case 'valider':
        st.ser = {};
        var tB = S.today(), avant = chapitreInfo(m, tB), sv = m.seances.filter(function (x) { return x.id === id; })[0];
        m.retSe[id] = { seance_id: id, validee: 'oui', date: S.iso(tB) }; st.open[id] = false;
        var apres = chapitreInfo(m, tB), ssB = S.seancesSemaine(m, +sv.semaine);
        st.bravo = { total: ssB.length, faites: ssB.filter(function (x) { return S.faite(m, x); }).length, chap: apres.p.chapitre, nom: apres.p.chapitre ? apres.p.nom : 'Ton histoire commence', suivant: apres.p.suivant,
          avant: apres.p.chapitre > avant.p.chapitre ? 0 : avant.pct, apres: apres.pct, record: recordSeance(m, id), tirage: Math.floor(Math.random() * 4) };
        st.view = 'bravo'; window.scrollTo(0, 0); render();
        save('client.validateSeance', { seance_id: id, date: S.iso(S.today()) }); break;
      case 'repas':
        var nv = m.repas[id] === v ? '' : v; m.repas[id] = nv; render();
        save('client.setRepas', { date: id.split('#')[0], repas: id.split('#')[1], statut: nv }); break;
      case 'hab':
        var n = el.getAttribute('data-n'), k = S.iso(S.today()) + '#' + n; m.hab[k] = !m.hab[k]; render();
        save('client.setHabitude', { date: S.iso(S.today()), habitude: n, cochee: m.hab[k] }); break;
      case 'habopen': st.editHab = m.habitudes.map(function (h) { return { label: h.label, objectif: h.objectif }; }); st.sheet = { type: 'habitudes' }; render(); break;
      case 'habsave':
        var list = st.editHab.map(function (h) { return { label: (h.label || '').trim(), objectif: (h.objectif || '').trim() }; });
        if (!list[0].label || !list[1].label) { toast('Garde au moins 2 habitudes'); return; }
        m.c.habitudes = list; st.m = Object.assign(m, { habitudes: list.map(function (h, i) { return { n: i + 1, label: h.label, objectif: h.objectif }; }) });
        m.habActives = m.habitudes.filter(function (h) { return h.label; });
        st.sheet = null; render(); toast('Habitudes enregistrées');
        save('client.setHabitudesConfig', { habitudes: list }); break;
      case 'week': st.histWeek = +v; st.view = 'passee'; window.scrollTo(0, 0); render(); break;
      case 'workout':
        st.run = { id: id, running: false, before: 0, startAt: 0 }; st.wodRes = null; st.view = 'workout'; window.scrollTo(0, 0); render(); break;
      case 'emgo': emBouton(id); break;
      case 'emreset': emStop(); st.emom = null; render(); break;
      case 'tgo':
        var w = st.run, e = findEx(w.id), tot = dureeMin(e) * 60;
        if (tot && w.before >= tot && String(e.format).toLowerCase() !== 'fortime') return;
        if (w.running) { w.before += (Date.now() - w.startAt) / 1000; w.running = false; keepAwake(false); }
        else { w.running = true; w.startAt = Date.now(); beep(1); keepAwake(true); startTimer(); if (!w.before && planWod(e)) window.scrollTo(0, 0); }
        render(); break;
      case 'treset': stopTimer(); st.run = { id: st.run.id, running: false, before: 0, startAt: 0 }; render(); break;
      case 'wsave':
        var ex = findEx(st.run.id), f = String(ex.format).toLowerCase(), resultat = '';
        var r1 = (document.getElementById('r1') || {}).value || '', r2 = (document.getElementById('r2') || {}).value || '';
        if (f === 'amrap') resultat = (r1 || '0') + ' tours' + (r2 ? ' + ' + r2 + ' reps' : '');
        else if (f === 'fortime') resultat = r1;
        else if (scoreDe(ex)) resultat = r1.trim() + (r1.trim() && scoreDe(ex).unite && /^\d+$/.test(r1.trim()) ? ' ' + scoreDe(ex).unite : '');
        var prev = m.retEx[ex.id] || {};
        var wr = st.wodRpe || prev.rpe || '';
        m.retEx[ex.id] = Object.assign({}, prev, { exercice_id: ex.id, fait: 'oui', resultat: resultat, rpe: wr });
        stopTimer(); st.wodRes = null; st.view = 'seance'; st.seanceId = ex.seance_id; render(); toast('WOD validé');
        save('client.saveExo', { exercice_id: ex.id, kg: prev.kg || '', rpe: wr, fait: 'oui', resultat: resultat }); break;
      case 'plan': openPlanning(+v); window.scrollTo(0, 0); render(); break;
      case 'pick':
        var dr = st.planDraft; dr.picks[id] = v; dr.locked = false; render(); break;
      case 'lock':
        var d2 = st.planDraft, items = Object.keys(d2.picks).map(function (sid) { return { seance_id: sid, date: d2.picks[sid] }; });
        items.forEach(function (it) { m.plan[it.seance_id] = { seance_id: it.seance_id, date: it.date, verrouille: 'oui', semaine: d2.n }; });
        d2.locked = true; render(); toast('Semaine verrouillée');
        save('client.setPlanning', { semaine: d2.n, items: items, verrouille: true });
        setTimeout(function () { if (st.view === 'planning') { st.view = 'semaine'; render(); } }, 900); break;
    }
  });

  root.addEventListener('change', function (ev) {
    var el = ev.target, a = el.getAttribute('data-act'), id = el.getAttribute('data-id'), m = st.m;
    if (a === 'rpe' || a === 'kg') {
      var r = m.retEx[id] = Object.assign({ exercice_id: id }, m.retEx[id] || {});
      r[a] = el.value;
      clearTimeout(kgTimers[id]);
      kgTimers[id] = setTimeout(function () { save('client.saveExo', { exercice_id: id, kg: r.kg || '', rpe: r.rpe || '', fait: r.fait || '', resultat: r.resultat || '' }); }, 400);
    }
  });
  root.addEventListener('input', function (ev) {
    var el = ev.target;
    if ((el.id === 'r1' || el.id === 'r2') && st.view === 'workout') { if (!st.wodRes || st.wodRes.id !== st.run.id) st.wodRes = { id: st.run.id }; st.wodRes[el.id] = el.value; }
    if (el.getAttribute('data-act') === 'habedit') st.editHab[+el.getAttribute('data-i')][el.getAttribute('data-k')] = el.value;
    if (el.getAttribute('data-act') === 'sval') {
      var key = el.getAttribute('data-key'), d = st.ser[key] = st.ser[key] || {};
      d[el.getAttribute('data-k')] = el.value.trim();
      var l = trouverLigne(key), row = el.closest('.srow');
      if (l && row) { var ok = serieFaite(l); row.classList.toggle('done', ok); var sn = row.querySelector('.snum'); sn.textContent = ok ? '✓' : sn.getAttribute('data-n'); if (ok) sauverSerie(key); }
    }
  });

  function startTimer() { stopTimer(true); st.timer = setInterval(tick, 250); }
  function stopTimer(keep) { if (st.timer) clearInterval(st.timer); st.timer = null; if (!keep) keepAwake(false); }

  document.addEventListener('visibilitychange', function () { if (!document.hidden && st.m) load(true); });

  /* ---------- Démarrage ---------- */
  if (!JETON) {
    root.innerHTML = '<div class="loader" style="text-align:center"><div class="h1">Saga Trainings</div><div class="soft" style="max-width:300px">Ouvre l\'application avec le lien personnel que ton coach t\'a envoyé.</div></div>';
  } else {
    manifest();
    load();
  }
  if ('serviceWorker' in navigator && !window.SAGA_MOCK) navigator.serviceWorker.register('/sw.js').catch(function () {});
})();
