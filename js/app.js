/* Saga Trainings — application client */
(function () {
  'use strict';
  var S = window.Saga, E = S.esc;
  var root = document.getElementById('app');
  var st = { m: null, view: 'accueil', open: {}, sheet: null, target: 'moi', run: null, timer: null, histWeek: null, planDraft: null, editHab: null };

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
      if (c) { st.m = S.model(c); autoPlanning(); render(); silent = true; }
      else root.innerHTML = '<div class="loader"><div class="spin"></div>Chargement de ta saga…</div>';
    }
    var seq = st.wseq || 0, premier = !st.m;
    return S.api('client.load', { jeton: JETON }).then(function (d) {
      ecrireCache(d);
      if ((st.pending || 0) > 0 || (st.wseq || 0) !== seq) { setTimeout(function () { load(true); }, 1500); return; }
      if (!premier && occupe()) { setTimeout(function () { load(true); }, 3000); return; }
      st.m = S.model(d);
      if (premier) autoPlanning();
      render();
    }).catch(function (e) {
      if (!premier && String(e.message).indexOf('lien_invalide') < 0) return; // hors ligne : on garde l'affichage en mémoire
      root.innerHTML = '<div class="loader"><div class="h2">Oups</div><div class="soft" style="text-align:center;max-width:300px">' +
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
    else if (v === 'nutrition') h = vNutrition();
    else if (v === 'historique') h = vHistorique();
    else if (v === 'passee') h = vPassee();
    else if (v === 'workout') h = vWorkout();
    else if (v === 'planning') h = vPlanning();
    else h = vAccueil();
    var full = v === 'workout' || v === 'planning';
    var key = v + '|' + (st.histWeek || ''), sk = st.sheet ? st.sheet.type + (st.sheet.id || '') : '';
    root.classList.toggle('static', key === st.lastKey);
    root.classList.toggle('sheetstatic', !!sk && sk === st.lastSheet);
    st.lastKey = key; st.lastSheet = sk;
    root.innerHTML = h + (full ? '' : nav()) + (st.sheet ? vSheet() : '');
    st.anim = null;
    histo();
  }

  var histo = S.historique({
    key: function () { return st.view + '|' + (st.histWeek || '') + '|' + (st.sheet ? st.sheet.type + (st.sheet.id || '') : ''); },
    snap: function () { return { view: st.view, histWeek: st.histWeek, sheet: st.sheet, run: st.run }; },
    restore: function (s) {
      if (s.view !== st.view) { stopTimer(); window.scrollTo(0, 0); }
      st.view = s.view; st.histWeek = s.histWeek; st.sheet = s.sheet;
      if (s.view === 'workout' && s.run && (!st.run || st.run.id !== s.run.id)) st.run = { id: s.run.id, running: false, before: 0, startAt: 0 };
      render();
    }
  });

  function nav() {
    var tabs = [['accueil', 'home', 'Accueil'], ['semaine', 'cal', 'Semaine'], ['nutrition', 'leaf', 'Nutrition'], ['historique', 'book', 'Historique']];
    var cur = st.view === 'passee' ? 'historique' : st.view;
    return '<nav class="nav"><div class="in">' + tabs.map(function (t) {
      return '<a href="#" data-act="go" data-v="' + t[0] + '" class="' + (cur === t[0] ? 'on' : '') + '">' + ic(t[1], 24) + t[2] + '</a>';
    }).join('') + '</div></nav>';
  }

  function backLink(label, act, v) {
    return '<a href="#" data-act="' + act + '" data-v="' + (v || '') + '" class="row soft" style="font-size:13px;min-height:40px">' + ic('back', 20) + E(label) + '</a>';
  }

  /* Accueil */
  function vAccueil() {
    var m = st.m, t = S.today(), p = S.progression(m, t), cur = p.semaine;
    var avant = S.daysBetween(m.debut, t) < 0;
    var sc = S.scoreSemaine(m, Math.max(cur, 1), t);
    var pct = Math.min(100, Math.max(0, (p.xp - p.seuilBas) / (p.seuilHaut - p.seuilBas) * 100));
    var depuis = Math.max(0, Math.floor(S.daysBetween(m.debut, t) / 7));
    var sagaStart = (p.saga - 1) * 16 + 1;
    var cells = '';
    for (var n = sagaStart; n < sagaStart + 16; n++) {
      var stt = n > cur ? 'todo' : S.statutSemaine(p.semaines[n - 1] || { n: n, xp: 0 }, cur);
      cells += '<div class="' + stt + '">' + (n - sagaStart + 1) + '</div>';
    }
    var plan = planningAFaire();
    var auj = S.seancesSemaine(m, Math.max(cur, 1)).filter(function (s) { var d = S.datePrevue(m, s); return d && S.iso(d) === S.iso(t); });
    var retard = S.enRetard(m, t).filter(function (s) { return +s.semaine >= cur - 1; });
    var cta = '';
    if (plan) cta = '<a href="#" data-act="plan" data-v="' + plan + '" class="card" style="background:var(--red);flex-direction:row;justify-content:space-between;align-items:center"><div class="col"><span class="over" style="color:#fff">Ta semaine prochaine</span><span class="h2" style="font-size:21px">PLACE TES SÉANCES</span></div>' + ic('chev', 26, '#fff', 2.2) + '</a>';
    else if (auj.length) cta = '<a href="#" data-act="go" data-v="semaine" class="card" style="background:var(--red);flex-direction:row;justify-content:space-between;align-items:center"><div class="col"><span class="over" style="color:#fff">Aujourd\'hui</span><span class="h2" style="font-size:21px">' + E(auj.map(function (s) { return s.nom; }).join(' + ')) + '</span></div>' + ic('chev', 26, '#fff', 2.2) + '</a>';
    else if (retard.length) cta = '<a href="#" data-act="go" data-v="semaine" class="card" style="background:var(--card);border:2px solid var(--red);flex-direction:row;justify-content:space-between;align-items:center"><div class="col"><span class="over">À rattraper</span><span class="h2">' + E(retard.map(function (s) { return s.nom; }).join(' + ')) + '</span></div>' + ic('chev', 24) + '</a>';

    return '<main class="screen">' +
      '<div class="between"><div class="col"><span class="muted" style="font-size:13px">Salut</span><span class="h1">' + E(m.c.prenom) + '</span></div>' +
      '<div class="col" style="align-items:flex-end"><span class="over">' + (avant ? 'Début le' : 'En route depuis') + '</span><span class="h2" style="font-size:20px">' + (avant ? S.dateCourte(m.debut) : depuis + (depuis > 1 ? ' SEMAINES' : ' SEMAINE')) + '</span></div></div>' +
      '<div class="card" style="padding:20px;gap:12px;border-radius:20px"><span class="over">Saga ' + p.saga + ' · semaine ' + p.semaineSaga + ' sur 16</span>' +
      '<div class="row" style="gap:14px"><span class="oswald" style="font-size:60px;line-height:1;font-weight:700;color:var(--red)">' + p.chapitre + '</span>' +
      '<div class="col"><span class="over">Chapitre</span><span class="h2" style="font-size:22px">' + E(p.chapitre ? p.nom : 'Ton histoire commence') + '</span></div></div>' +
      '<div class="bar" style="height:10px"><i style="width:' + pct.toFixed(1) + '%"></i></div>' +
      '<div class="between muted" style="font-size:12px"><span>' + p.xp + ' / ' + p.seuilHaut + ' XP</span><span>Prochain : Ch. ' + p.suivant + ' · ' + E(S.nomChapitre(p.suivant)) + '</span></div></div>' +
      '<div class="card" style="border-radius:20px"><span class="h3">Cette semaine</span>' +
      barre('Entraînement', sc.faites + ' / ' + sc.seances + ' séance' + (sc.seances > 1 ? 's' : ''), sc.entrainement) +
      barre('Alimentation', sc.restants >= 0 ? sc.restants + ' écart' + (sc.restants > 1 ? 's' : '') + ' restant' + (sc.restants > 1 ? 's' : '') : 'Limite dépassée', sc.joursComptes ? sc.alim : 1) +
      barre('Habitudes', sc.possibles ? sc.coches + ' / ' + sc.possibles + ' cochées' : 'À partir de demain', sc.possibles ? sc.habitudes : 0) +
      '</div>' +
      '<div class="col" style="gap:8px"><div class="between"><span class="h3">Ta saga</span><span class="muted" style="font-size:11px">1 case = 1 semaine</span></div>' +
      '<div class="saga16">' + cells + '</div>' +
      '<div class="legend"><span><i class="full"></i>Parfaite</span><span><i class="part" style="box-sizing:border-box"></i>En partie</span><span><i class="miss"></i>Manquée</span><span><i style="background:var(--blue)"></i>À venir</span></div></div>' +
      cta + '</main>';
  }
  function barre(label, detail, frac) {
    return '<div class="col" style="gap:5px"><div class="between" style="font-size:12px"><span style="font-weight:600">' + label + '</span><span class="soft">' + E(detail) + '</span></div><div class="bar" style="height:6px"><i style="width:' + Math.round(Math.max(0, Math.min(1, frac)) * 100) + '%"></i></div></div>';
  }

  /* Semaine */
  function vSemaine() {
    var m = st.m, t = S.today(), cur = S.semaineCourante(m, t);
    var lun = S.lundi(m, cur), ss = S.seancesSemaine(m, cur);
    var retard = S.enRetard(m, t).filter(function (s) { return +s.semaine === cur - 1; });
    var p = S.progression(m, t);
    var days = '';
    for (var i = 0; i < 7; i++) {
      var d = S.addDays(lun, i), iso = S.iso(d);
      var here = ss.filter(function (s) { var pd = S.datePrevue(m, s); return pd && S.iso(pd) === iso; });
      var tag = here.map(function (s) { return String(s.jour).replace(/jour\s*/i, 'J'); }).join('·');
      var done = here.length && here.every(function (s) { return S.faite(m, s); });
      days += '<div class="day' + (iso === S.iso(t) ? ' today' : '') + '"><span class="over" style="font-size:10px;letter-spacing:1px">' + S.jourCourt(d) + '</span><span class="oswald" style="font-size:16px">' + d.getDate() + '</span><span style="font-size:9px;font-weight:700;height:12px;color:' + (done ? 'var(--red)' : 'var(--blue-l)') + '">' + E(tag) + '</span></div>';
    }
    var locked = ss.length && ss.every(function (s) { return m.plan[s.id] && m.plan[s.id].verrouille === 'oui'; });
    var lockLine = ss.length ? '<div class="row muted" style="font-size:11px">' + ic('lock', 14) + '<span>' + (locked ? 'Planning verrouillé · ' : 'Planning pas encore verrouillé · ') + '</span><a href="#" data-act="plan" data-v="' + cur + '" class="soft" style="text-decoration:underline">' + (locked ? 'modifier' : 'placer mes séances') + '</a></div>' : '';
    var list = retard.map(function (s) { return carteSeance(s, true); }).join('') + ss.map(function (s) { return carteSeance(s, false); }).join('');
    if (!ss.length && !retard.length) list = '<div class="empty">Pas encore de séances programmées cette semaine. Ton coach les prépare.</div>';
    return '<main class="screen"><div class="col"><span class="over">Saga ' + p.saga + ' · semaine ' + p.semaineSaga + '</span><span class="h1">' + S.plageLongue(lun, S.addDays(lun, 6)).toUpperCase() + '</span></div>' +
      '<div class="col" style="gap:6px"><div class="week7">' + days + '</div>' + lockLine + '</div>' + list + '</main>';
  }

  function estAujourdhui(s) { var d = S.datePrevue(st.m, s); return d && S.iso(d) === S.iso(S.today()); }

  function carteSeance(s, rattrapage) {
    var m = st.m, done = S.faite(m, s), d = S.datePrevue(m, s);
    if (!done && d && d < S.today()) rattrapage = true;
    var isOpen = st.open[s.id] !== undefined ? st.open[s.id] : (!done && estAujourdhui(s));
    var exos = m.exos[s.id] || [];
    var status = done ? 'Faite' : rattrapage ? 'À rattraper' : d ? (estAujourdhui(s) ? 'Aujourd\'hui' : S.jour(d).replace(/^./, function (c) { return c.toUpperCase(); })) : 'À placer';
    var sub = s.avec_coach === 'oui' ? 'Avec le coach' : '';
    var head = '<button class="row" data-act="toggle" data-id="' + E(s.id) + '" style="background:none;border:none;padding:0;color:#fff;justify-content:space-between;min-height:44px;width:100%;text-align:left" aria-expanded="' + isOpen + '">' +
      '<span class="col"><span class="h3" style="font-size:17px">' + E(s.jour) + ' · ' + E(s.nom) + '</span>' + (sub ? '<span class="muted" style="font-size:12px">' + sub + '</span>' : '') + '</span>' +
      '<span class="row">' + (done ? '<span style="width:30px;height:30px;border-radius:50%;background:var(--red);display:flex;align-items:center;justify-content:center">' + ic('check', 16, '#fff', 3) + '</span>' : '<span style="font-size:11px;color:' + (rattrapage ? 'var(--red)' : 'var(--soft)') + ';font-weight:600">' + status + '</span>') +
      '<span style="transition:transform .2s;display:flex;' + (isOpen ? 'transform:rotate(180deg)' : '') + '">' + ic('down', 22, 'var(--soft)', 2.2) + '</span></span></button>';
    var body = '';
    if (isOpen) {
      body = '<div class="col" style="gap:12px;' + (st.anim === s.id ? 'animation:fadein .28s ease' : '') + '">' + blocs(exos) +
        (done ? '<div class="muted" style="font-size:12px;text-align:center">Séance validée' + (m.retSe[s.id].date ? ' le ' + S.dateCourte(S.parse(m.retSe[s.id].date)) : '') + '</div>'
          : '<button class="btn" data-act="valider" data-id="' + E(s.id) + '">VALIDER LA SÉANCE</button>') + '</div>';
    }
    var border = (!done && (estAujourdhui(s) || rattrapage)) ? 'border:2px solid ' + (rattrapage ? 'var(--red)' : 'var(--blue)') : 'border:2px solid transparent';
    return '<section class="card" style="' + border + ';gap:8px">' + head + body + '</section>';
  }

  function blocs(exos) {
    var out = '', last = null;
    exos.forEach(function (e) {
      if (e.bloc && e.bloc !== last) { out += '<span class="over" style="font-size:10px;margin-top:2px">' + E(e.bloc) + '</span>'; last = e.bloc; }
      out += exo(e);
    });
    return out || '<div class="muted">Contenu à venir.</div>';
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
    var titre, sous = '', bloc = '', type, id;
    if (sh.type === 'exercice') {
      var e = m.exercices ? null : null;
      e = findEx(sh.id); type = 'exercice'; id = e.id;
      titre = e.nom; sous = [e.cible, e.tempo ? 'tempo ' + e.tempo : ''].filter(Boolean).join(' · ');
      bloc = (e.consigne ? '<div class="card" style="gap:4px"><span class="over" style="font-size:10px">Consigne du coach</span><span style="font-size:13px;line-height:1.5">' + E(e.consigne) + '</span></div>' : '') +
        '<div class="row muted" style="padding:10px 14px;border-radius:14px;border:1px dashed var(--edge);font-size:13px">' + ic('video', 20, 'var(--grey)') + 'Vidéo de démonstration · bientôt</div>';
    } else {
      type = 'repas'; id = sh.id; // id = date#n
      var n = +id.split('#')[1], nom = m.repasNoms[n - 1];
      titre = nom; sous = S.dateLongue(S.parse(id.split('#')[0]));
      var jt = m.journee.filter(function (j) { return String(j.repas).toLowerCase() === nom.toLowerCase(); })[0];
      bloc = '<div class="card" style="gap:4px"><span class="over" style="font-size:10px">Dans ta journée type</span><span style="font-size:13px;line-height:1.5">' + (jt ? E(jt.contenu) : '<span class="muted">Ton plan arrive bientôt.</span>') + '</span></div>';
    }
    var notes = m.msgs.filter(function (x) { return x.type_cible === type && x.cible_id === id; }).slice(-3).map(function (x) {
      return '<div class="card" style="gap:4px;background:var(--bg)"><span class="over" style="font-size:10px">' + (x.destinataire === 'coach' ? 'Ton message au coach' : 'Ta note') + ' · ' + S.dateCourte(S.parse(x.date)) + '</span><span style="font-size:13px">' + E(x.texte) + '</span>' +
        (x.destinataire === 'coach' ? (x.reponse ? '<span class="reply">Réponse du coach : ' + E(x.reponse) + '</span>' : (x.lu === 'oui' ? '<span class="reply">Vu par ton coach</span>' : '')) : '') + '</div>';
    }).join('');
    var ph = type === 'repas' ? (st.target === 'moi' ? 'Ex. : resto ce midi, j’ai pris un plat du jour' : 'Ex. : je n’ai pas faim le matin, je peux décaler ?')
      : (st.target === 'moi' ? 'Ex. : genou un peu sensible, garder la même charge' : 'Ex. : la dernière série était très dure, on en parle ?');
    body = '<div class="between" style="align-items:flex-start"><div class="col"><span class="h2" style="font-size:24px">' + E(titre) + '</span><span class="soft" style="font-size:13px">' + E(sous) + '</span></div>' + xBtn() + '</div>' + bloc + notes +
      '<div class="seg"><button data-act="target" data-v="moi" class="' + (st.target === 'moi' ? 'on' : '') + '">Note pour moi</button><button data-act="target" data-v="coach" class="' + (st.target === 'coach' ? 'on' : '') + '">Message au coach</button></div>' +
      '<textarea class="field" id="note" rows="3" placeholder="' + E(ph) + '">' + E(sh.draft || '') + '</textarea>' +
      '<button class="btn" data-act="sendnote" data-type="' + type + '" data-id="' + E(id) + '">ENREGISTRER</button>';
    return overlay(body);
  }
  function overlay(body) { return '<div class="overlay" data-act="closebg"><div class="sheet" role="dialog"><span class="grab"></span>' + body + '</div></div>'; }
  function xBtn() { return '<button class="x" data-act="close" aria-label="Fermer">' + ic('x', 18, '#fff', 2.2) + '</button>'; }
  function findEx(id) { return st.m.raw.exercices.filter(function (e) { return e.id === id; })[0]; }

  /* Nutrition */
  function vNutrition() {
    var m = st.m, t = S.today(), iso = S.iso(t), cur = S.semaineCourante(m, t), sc = S.scoreSemaine(m, cur, t);
    var meals = m.repasNoms.map(function (nom, i) {
      var k = iso + '#' + (i + 1), v = m.repas[k];
      return '<div class="card" style="flex-direction:row;align-items:center;justify-content:space-between;padding:8px 10px;gap:8px">' +
        '<button class="tile" data-act="meal" data-id="' + k + '" style="width:auto;flex:1;height:40px;padding:0 10px 0 12px;min-width:0"><span class="row" style="font-weight:700;font-size:14px;min-width:0"><span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + E(nom) + '</span>' + noteDot('repas', k) + '</span>' + ic('chev', 16, 'var(--soft)', 2.4) + '</button>' +
        '<div class="row" style="gap:6px"><button class="chip' + (v === 'ok' ? ' on' : '') + '" data-act="repas" data-id="' + k + '" data-v="ok">OK</button><button class="chip' + (v === 'ecart' ? ' ko' : '') + '" data-act="repas" data-id="' + k + '" data-v="ecart">Écart</button></div></div>';
    }).join('');
    var warn = sc.restants <= 2 ? '<span style="font-size:12px;font-weight:700;padding:6px 10px;border-radius:20px;' + (sc.restants <= 0 ? 'background:var(--red)' : 'border:2px solid var(--red)') + '">' + Math.max(0, sc.restants) + ' écart' + (Math.max(0, sc.restants) > 1 ? 's' : '') + ' restant' + (Math.max(0, sc.restants) > 1 ? 's' : '') + '</span>' : '';
    var habs = m.habActives.map(function (h) {
      var on = !!m.hab[iso + '#' + h.n];
      return '<button data-act="hab" data-n="' + h.n + '" aria-pressed="' + on + '" style="height:92px;border-radius:14px;display:flex;flex-direction:column;justify-content:space-between;align-items:flex-start;padding:12px;text-align:left;color:#fff;border:2px solid ' + (on ? 'var(--red);background:var(--red)' : 'var(--line);background:var(--card)') + '">' +
        '<span style="width:26px;height:26px;border-radius:50%;display:flex;align-items:center;justify-content:center;' + (on ? 'background:var(--red-dark)' : 'border:2px solid var(--edge)') + '">' + (on ? '<span style="display:flex;animation:pop .3s ease-out">' + ic('check', 14, '#fff', 3) + '</span>' : '') + '</span>' +
        '<span class="col" style="gap:1px"><span style="font-size:14px;font-weight:700">' + E(h.label) + '</span><span style="font-size:10px;color:var(--soft)">' + E(h.objectif) + '</span></span></button>';
    }).join('');
    if (m.habActives.length < 3) habs += '<button data-act="habopen" style="height:92px;border-radius:14px;border:2px dashed var(--edge);background:transparent;color:var(--grey);font-size:11px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px">' + ic('plus', 20, 'var(--grey)') + 'Ta ' + (m.habActives.length + 1) + 'ᵉ habitude</button>';
    var jt = m.journee.length ? m.journee.map(function (j) {
      return '<div class="col" style="border-top:1px solid var(--line);padding-top:9px"><span style="font-size:13px;font-weight:700">' + E(j.repas) + '</span><span class="soft" style="font-size:12px;line-height:1.45">' + E(j.contenu) + '</span></div>';
    }).join('') : '<span class="muted" style="font-size:13px">Ton plan alimentaire arrive bientôt.</span>';
    return '<main class="screen"><div class="col"><span class="over">' + S.dateLongue(t) + '</span><span class="h1">Alimentation</span></div>' +
      '<div class="between"><span class="soft" style="font-size:13px">' + sc.okRepas + ' / ' + sc.totalRepas + ' repas OK · objectif 80 %</span>' + warn + '</div>' +
      '<div class="col" style="gap:8px">' + meals + '</div>' +
      '<div class="col" style="gap:8px"><div class="between"><span class="h2" style="font-size:20px">Habitudes</span><a href="#" data-act="habopen" class="soft" style="font-size:12px;text-decoration:underline">Modifier</a></div>' +
      '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px">' + habs + '</div></div>' +
      '<div class="card" style="gap:9px"><div class="between"><span class="h2">Ta journée type</span></div>' + jt + '</div></main>';
  }

  /* Historique */
  function vHistorique() {
    var m = st.m, t = S.today(), p = S.progression(m, t);
    var tiles = [[p.saga, 'Saga'], [p.chapitre, 'Chapitres'], [p.seancesFaites, 'Séances']].map(function (x) {
      return '<div class="card" style="padding:12px;gap:2px"><span class="oswald" style="font-size:26px;color:var(--red);font-weight:700">' + x[0] + '</span><span class="muted" style="font-size:11px">' + x[1] + '</span></div>';
    }).join('');
    var chap = p.debloques.map(function (c) {
      return '<div class="row" style="gap:12px;padding:8px 0"><span class="oswald" style="width:30px;height:30px;border-radius:50%;background:var(--red);display:flex;align-items:center;justify-content:center">' + c.n + '</span><span style="flex:1;font-size:14px;font-weight:600">' + E(c.nom) + '</span><span class="muted" style="font-size:12px">' + S.dateCourte(c.date) + '</span></div>';
    }).join('') + '<div class="row" style="gap:12px;padding:8px 0"><span class="oswald muted" style="width:30px;height:30px;border-radius:50%;border:2px dashed var(--blue);display:flex;align-items:center;justify-content:center">' + p.suivant + '</span><span class="muted" style="flex:1;font-size:14px">' + E(S.nomChapitre(p.suivant)) + ' · encore ' + Math.max(0, Math.ceil(p.seuilHaut - p.xp)) + ' XP</span></div>';
    var weeks = '', lastSaga = null;
    for (var i = p.semaines.length - 1; i >= 0; i--) {
      var sc = p.semaines[i], saga = Math.ceil(sc.n / 16);
      if (saga !== lastSaga) { weeks += '<span class="h3" style="margin-top:6px">Saga ' + saga + ' · tes semaines</span>'; lastSaga = saga; }
      weeks += '<a href="#" data-act="week" data-v="' + sc.n + '" class="card" style="flex-direction:row;align-items:center;gap:12px;padding:12px 14px;border-radius:12px"><span class="oswald" style="width:54px">SEM ' + (((sc.n - 1) % 16) + 1) + '</span><span class="muted" style="flex:1;font-size:12px">' + S.plage(sc.lundi, S.addDays(sc.lundi, 6)) + '</span><span style="font-size:13px;font-weight:700;color:' + (sc.faites === sc.seances && sc.seances ? '#fff' : 'var(--grey)') + '">' + sc.faites + '/' + sc.seances + '</span>' + ic('chev', 18, 'var(--grey)') + '</a>';
    }
    return '<main class="screen"><div class="col"><span class="over">Depuis le ' + S.dateCourte(m.debut) + '</span><span class="h1">Ton histoire</span></div>' +
      '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px">' + tiles + '</div>' +
      '<div class="col"><span class="h3">Chapitres débloqués</span>' + chap + '</div>' +
      '<div class="col" style="gap:8px">' + (weeks || '<div class="empty">Ton historique apparaîtra ici.</div>') + '</div></main>';
  }

  function vPassee() {
    var m = st.m, n = st.histWeek, t = S.today(), sc = S.scoreSemaine(m, n, t), lun = S.lundi(m, n);
    var ss = S.seancesSemaine(m, n).map(function (s) {
      var done = S.faite(m, s), exos = m.exos[s.id] || [];
      var rows = exos.map(function (e) {
        var r = m.retEx[e.id] || {};
        return '<div style="display:grid;grid-template-columns:minmax(0,1fr) 52px 44px;gap:8px;align-items:center;border-top:1px solid var(--line);padding-top:9px"><div class="col" style="min-width:0"><span style="font-size:13px;font-weight:700">' + E(e.nom) + '</span><span class="muted" style="font-size:11px">' + E(e.cible) + '</span></div><span style="text-align:right;font-weight:600;font-size:13px">' + E(r.kg || (r.resultat || '–')) + '</span><span class="soft" style="text-align:right;font-weight:600;font-size:13px">' + E(r.rpe || '–') + '</span></div>';
      }).join('');
      return '<div class="card" style="gap:8px' + (done ? '' : ';opacity:.75') + '"><div class="between"><div class="col"><span class="h3">' + E(s.jour) + ' · ' + E(s.nom) + '</span><span class="muted" style="font-size:12px">' + (done ? 'Faite' + (s.avec_coach === 'oui' ? ' · avec le coach' : '') : 'Non faite') + '</span></div>' +
        (done ? '<span style="width:30px;height:30px;border-radius:50%;background:var(--red);display:flex;align-items:center;justify-content:center">' + ic('check', 16, '#fff', 3) + '</span>' : '<span style="width:30px;height:30px;border-radius:50%;border:2px solid var(--slate)"></span>') + '</div>' +
        (rows ? '<div style="display:grid;grid-template-columns:minmax(0,1fr) 52px 44px;gap:8px;font-size:10px;color:var(--grey);text-transform:uppercase;letter-spacing:1px"><span>Exercice</span><span style="text-align:right">Kg</span><span style="text-align:right">RPE</span></div>' + rows : '') + '</div>';
    }).join('');
    return '<main class="screen">' + backLink('Ton histoire', 'go', 'historique') +
      '<div class="col"><span class="over">Saga ' + Math.ceil(n / 16) + ' · semaine ' + (((n - 1) % 16) + 1) + '</span><span class="h1">' + S.plageLongue(lun, S.addDays(lun, 6)).toUpperCase() + '</span></div>' +
      '<div class="card">' + barre('Entraînement', sc.faites + ' / ' + sc.seances + ' séances', sc.entrainement) + barre('Alimentation', sc.okRepas + ' / ' + sc.totalRepas + ' repas OK', sc.alim) + barre('Habitudes', Math.round(sc.habitudes * 100) + ' %', sc.habitudes) + '</div>' +
      (ss || '<div class="empty">Aucune séance cette semaine-là.</div>') + '</main>';
  }

  /* Workout (cardio + minuteur) */
  function dureeMin(e) { var x = String(e.nom + ' ' + e.cible).match(/(\d+)\s*(min|')/i); return x ? +x[1] : 0; }
  function vWorkout() {
    var e = findEx(st.run.id), f = String(e.format).toLowerCase(), r = st.m.retEx[e.id] || {};
    var w = st.run, total = dureeMin(e) * 60;
    var el = w.before + (w.running ? (Date.now() - w.startAt) / 1000 : 0);
    var countUp = f === 'fortime';
    var shown = countUp ? el : Math.max(0, total - el);
    if (!total && !countUp) shown = el;
    var done = total && el >= total;
    var mm = Math.floor(shown / 60), ss = Math.floor(shown % 60);
    var minute = f === 'emom' && total ? '<span class="soft" id="tmin" style="font-size:14px">Minute ' + Math.min(Math.floor(el / 60) + 1, total / 60) + ' / ' + (total / 60) + '</span>' : '';
    var lignes = S.lignes(e.contenu).map(function (l, i) {
      return '<div class="between" style="font-size:15px;font-weight:600;' + (i ? 'border-top:1px solid var(--line);padding-top:10px' : '') + '"><span>' + E(l[0]) + '</span><span class="soft">' + E(l.slice(1).join(' · ')) + '</span></div>';
    }).join('');
    var res = f === 'amrap'
      ? '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px"><label class="soft" style="font-size:12px;display:flex;flex-direction:column;gap:6px;white-space:nowrap">Tours<input class="field" id="r1" inputmode="numeric" placeholder="0" style="height:48px;background:var(--card);font-size:18px"></label><label class="soft" style="font-size:12px;display:flex;flex-direction:column;gap:6px;white-space:nowrap">Reps en plus<input class="field" id="r2" inputmode="numeric" placeholder="0" style="height:48px;background:var(--card);font-size:18px"></label></div>'
      : f === 'fortime' ? '<label class="soft" style="font-size:12px;display:flex;flex-direction:column;gap:6px">Ton temps<input class="field" id="r1" placeholder="mm:ss" value="' + (el ? (mm < 10 ? '0' : '') + mm + ':' + (ss < 10 ? '0' : '') + ss : '') + '" style="height:48px;background:var(--card);font-size:18px"></label>' : '';
    return '<main class="screen" style="padding-bottom:30px">' + backLink('Retour à la séance', 'go', 'semaine') +
      '<div class="col"><span class="over">' + E(e.bloc || 'Cardio') + '</span><span class="h1" style="font-size:34px">' + E(e.nom) + '</span>' + (e.cible ? '<span class="muted" style="font-size:12px">' + E(e.cible) + '</span>' : '') + '</div>' +
      (lignes ? '<div class="card">' + lignes + '</div>' : '') +
      (e.consigne ? '<div class="soft" style="font-size:13px">' + E(e.consigne) + '</div>' : '') +
      '<div class="col" style="align-items:center;gap:12px;padding:6px 0"><span class="oswald" id="clock" style="font-size:84px;line-height:1;font-weight:700;letter-spacing:2px;color:' + (done ? 'var(--red)' : '#fff') + '">' + (mm < 10 ? '0' : '') + mm + ':' + (ss < 10 ? '0' : '') + ss + '</span>' + minute +
      (total ? '<div class="bar" style="width:100%"><i id="tbar" style="animation:none;width:' + Math.min(100, el / total * 100).toFixed(1) + '%"></i></div>' : '') +
      '<div class="row" style="gap:12px"><button class="btn" data-act="tgo" style="width:150px;border-radius:26px">' + (done ? 'TERMINÉ' : w.running ? 'PAUSE' : w.before ? 'REPRENDRE' : 'GO') + '</button><button class="x" data-act="treset" style="width:52px;height:52px;border:2px solid var(--edge);background:transparent" aria-label="Remettre à zéro">' + ic('reset', 20, '#fff') + '</button></div></div>' +
      '<div class="col" style="gap:10px;margin-top:auto"><span class="over">Ton résultat</span>' + res +
      (r.fait === 'oui' ? '<span class="reply">Déjà validé' + (r.resultat ? ' · ' + E(r.resultat) : '') + '</span>' : '') +
      '<button class="btn white" data-act="wsave">VALIDER LE WORKOUT</button></div></main>';
  }
  function tick() {
    if (st.view !== 'workout' || !st.run || !st.run.running) return;
    var e = findEx(st.run.id), f = String(e.format).toLowerCase(), total = dureeMin(e) * 60;
    var el = st.run.before + (Date.now() - st.run.startAt) / 1000;
    if (total && el >= total && f !== 'fortime') { st.run.before = total; st.run.running = false; stopTimer(); beep(3); render(); return; }
    var curMin = Math.floor(el / 60);
    if (f === 'emom' && st.run.lastMin !== undefined && curMin !== st.run.lastMin) beep(1);
    st.run.lastMin = curMin;
    var shown = f === 'fortime' || !total ? el : Math.max(0, total - el);
    var mm = Math.floor(shown / 60), ss = Math.floor(shown % 60);
    var c = document.getElementById('clock'); if (c) c.textContent = (mm < 10 ? '0' : '') + mm + ':' + (ss < 10 ? '0' : '') + ss;
    var b = document.getElementById('tbar'); if (b && total) b.style.width = Math.min(100, el / total * 100).toFixed(1) + '%';
    var t = document.getElementById('tmin'); if (t && total) t.textContent = 'Minute ' + Math.min(curMin + 1, total / 60) + ' / ' + (total / 60);
    var r1 = document.getElementById('r1'); if (r1 && f === 'fortime' && document.activeElement !== r1) r1.value = c ? c.textContent : '';
  }
  var audio;
  function beep(n) {
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      for (var i = 0; i < n; i++) {
        var o = audio.createOscillator(), g = audio.createGain();
        o.frequency.value = 880; o.connect(g); g.connect(audio.destination);
        g.gain.setValueAtTime(0.25, audio.currentTime + i * 0.35);
        o.start(audio.currentTime + i * 0.35); o.stop(audio.currentTime + i * 0.35 + 0.2);
      }
      if (navigator.vibrate) navigator.vibrate(200);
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
    if (['kg', 'rpe', 'habedit'].indexOf(a) >= 0) return;
    if (el.tagName === 'A') ev.preventDefault();
    switch (a) {
      case 'reload': load(); break;
      case 'go': stopTimer(); st.view = v; st.sheet = null; window.scrollTo(0, 0); render(); break;
      case 'toggle':
        var s = m.seances.filter(function (x) { return x.id === id; })[0];
        var curOpen = st.open[id] !== undefined ? st.open[id] : (!S.faite(m, s) && estAujourdhui(s));
        st.open[id] = !curOpen; st.anim = id; render(); break;
      case 'note': st.sheet = { type: 'exercice', id: id }; st.target = 'moi'; render(); break;
      case 'meal': st.sheet = { type: 'repas', id: id }; st.target = 'moi'; render(); break;
      case 'target': var ta = document.getElementById('note'); if (ta) st.sheet.draft = ta.value; st.target = v; render(); break;
      case 'close': st.sheet = null; render(); break;
      case 'sendnote':
        var txt = (document.getElementById('note') || {}).value || '';
        if (!txt.trim()) { toast('Écris quelque chose avant d\'enregistrer'); return; }
        var type = el.getAttribute('data-type');
        var tmp = { id: 'tmp' + Date.now(), type_cible: type, cible_id: id, destinataire: st.target, texte: txt.trim(), date: S.iso(S.today()), lu: st.target === 'coach' ? 'non' : 'oui', reponse: '' };
        m.msgs.push(tmp); st.sheet = null; render(); toast(st.target === 'coach' ? 'Message envoyé à ton coach' : 'Note enregistrée');
        save('client.sendNote', { type_cible: type, cible_id: id, destinataire: st.target, texte: txt.trim() }).then(function (msg) { Object.assign(tmp, msg); });
        break;
      case 'valider':
        m.retSe[id] = { seance_id: id, validee: 'oui', date: S.iso(S.today()) }; st.open[id] = false; render(); toast('Séance validée, bien joué');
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
        st.run = { id: id, running: false, before: 0, startAt: 0 }; st.view = 'workout'; window.scrollTo(0, 0); render(); break;
      case 'tgo':
        var w = st.run, e = findEx(w.id), tot = dureeMin(e) * 60;
        if (tot && w.before >= tot && String(e.format).toLowerCase() !== 'fortime') return;
        if (w.running) { w.before += (Date.now() - w.startAt) / 1000; w.running = false; keepAwake(false); }
        else { w.running = true; w.startAt = Date.now(); beep(1); keepAwake(true); startTimer(); }
        render(); break;
      case 'treset': stopTimer(); st.run = { id: st.run.id, running: false, before: 0, startAt: 0 }; render(); break;
      case 'wsave':
        var ex = findEx(st.run.id), f = String(ex.format).toLowerCase(), resultat = '';
        var r1 = (document.getElementById('r1') || {}).value || '', r2 = (document.getElementById('r2') || {}).value || '';
        if (f === 'amrap') resultat = (r1 || '0') + ' tours' + (r2 ? ' + ' + r2 + ' reps' : '');
        else if (f === 'fortime') resultat = r1;
        var prev = m.retEx[ex.id] || {};
        m.retEx[ex.id] = Object.assign({}, prev, { exercice_id: ex.id, fait: 'oui', resultat: resultat });
        stopTimer(); st.view = 'semaine'; render(); toast('Workout validé');
        save('client.saveExo', { exercice_id: ex.id, kg: prev.kg || '', rpe: prev.rpe || '', fait: 'oui', resultat: resultat }); break;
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
    if (el.getAttribute('data-act') === 'habedit') st.editHab[+el.getAttribute('data-i')][el.getAttribute('data-k')] = el.value;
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
