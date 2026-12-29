/* Saga Trainings — fonctions partagées (client et coach) : API, dates, calculs de progression. */
(function () {
  'use strict';
  var S = window.Saga = {};

  /* ---------- API ---------- */
  S.api = function (action, payload) {
    var body = Object.assign({ action: action }, payload || {});
    if (window.SAGA_MOCK) return window.SAGA_MOCK(body);
    return fetch(window.SAGA_API, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(body),
      redirect: 'follow'
    }).then(function (r) { return r.json(); }).then(function (res) {
      if (!res.ok) throw new Error(res.error || 'erreur');
      return res.data;
    });
  };

  /* ---------- Échappement ---------- */
  S.esc = function (v) {
    return String(v === undefined || v === null ? '' : v)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  };

  /* ---------- Dates (locales, sans fuseau) ---------- */
  S.parse = function (iso) { var p = String(iso).slice(0, 10).split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); };
  S.iso = function (d) {
    var m = d.getMonth() + 1, j = d.getDate();
    return d.getFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (j < 10 ? '0' : '') + j;
  };
  S.addDays = function (d, n) { var x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() + n); return x; };
  S.today = function () {
    if (window.SAGA_TODAY) return S.parse(window.SAGA_TODAY);
    var n = new Date(); return new Date(n.getFullYear(), n.getMonth(), n.getDate());
  };
  S.daysBetween = function (a, b) { return Math.round((b - a) / 86400000); };
  var JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
  var JOURS_C = ['Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam'];
  var MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  var MOIS_C = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
  S.jour = function (d) { return JOURS[d.getDay()]; };
  S.jourCourt = function (d) { return JOURS_C[d.getDay()]; };
  S.dateLongue = function (d) { var j = JOURS[d.getDay()]; return j.charAt(0).toUpperCase() + j.slice(1) + ' ' + d.getDate() + ' ' + MOIS[d.getMonth()]; };
  S.dateCourte = function (d) { return d.getDate() + ' ' + MOIS_C[d.getMonth()]; };
  S.plage = function (a, b) {
    if (a.getMonth() === b.getMonth()) return a.getDate() + ' – ' + b.getDate() + ' ' + MOIS_C[b.getMonth()];
    return S.dateCourte(a) + ' – ' + S.dateCourte(b);
  };
  S.plageLongue = function (a, b) {
    if (a.getMonth() === b.getMonth()) return 'du ' + a.getDate() + ' au ' + b.getDate() + ' ' + MOIS[b.getMonth()];
    return 'du ' + a.getDate() + ' ' + MOIS[a.getMonth()] + ' au ' + b.getDate() + ' ' + MOIS[b.getMonth()];
  };

  /* ---------- Chapitres ---------- */
  var SEUILS = [100, 300, 600, 1000, 1600];
  var NOMS = ['Le premier pas', 'Les fondations', 'Le rythme', 'La régularité', 'La saga parfaite'];
  S.seuil = function (n) { return n <= 5 ? SEUILS[n - 1] : 1600 + (n - 5) * 800; };
  S.nomChapitre = function (n) { return n <= 0 ? 'Le départ' : (n <= 5 ? NOMS[n - 1] : 'Discipline'); };
  S.chapitre = function (xp) { var n = 0; while (xp >= S.seuil(n + 1) - 0.001) n++; return n; };

  /* ---------- Modèle client ---------- */
  S.REPAS_NOMS = {
    2: ['Déjeuner', 'Dîner'],
    3: ['Petit-déjeuner', 'Déjeuner', 'Dîner'],
    4: ['Petit-déjeuner', 'Déjeuner', 'Collation', 'Dîner'],
    5: ['Petit-déjeuner', 'Collation du matin', 'Déjeuner', 'Collation', 'Dîner']
  };

  /* Construit un modèle pratique à partir des données brutes renvoyées par le script. */
  S.model = function (d) {
    var m = { raw: d, c: d.client };
    m.debut = S.parse(d.client.date_debut);
    // repas_par_jour = 0 : pas de suivi des repas (ni cases, ni plan alimentaire, ni note d'alimentation).
    m.nRepas = String(d.client.repas_par_jour).trim() === '0' ? 0 : Math.min(5, Math.max(2, parseInt(d.client.repas_par_jour, 10) || 3));
    m.sansRepas = m.nRepas === 0;
    m.repasNoms = m.sansRepas ? [] : S.REPAS_NOMS[m.nRepas];
    m.habitudes = (d.client.habitudes || []).map(function (h, i) { return { n: i + 1, label: h.label || '', objectif: h.objectif || '' }; });
    m.habActives = m.habitudes.filter(function (h) { return h.label; });
    m.exos = {}; d.exercices.forEach(function (e) { (m.exos[e.seance_id] = m.exos[e.seance_id] || []).push(e); });
    Object.keys(m.exos).forEach(function (k) { m.exos[k].sort(function (a, b) { return (+a.ordre || 0) - (+b.ordre || 0); }); });
    m.seances = d.seances.slice().sort(function (a, b) { return (+a.semaine - +b.semaine) || ((+a.ordre || 0) - (+b.ordre || 0)); });
    m.retEx = {}; d.retours_exercices.forEach(function (r) { m.retEx[r.exercice_id] = r; });
    m.retSe = {}; d.retours_seances.forEach(function (r) { m.retSe[r.seance_id] = r; });
    m.plan = {}; d.planning.forEach(function (p) { m.plan[p.seance_id] = p; });
    m.repas = {}; d.repas.forEach(function (r) { m.repas[r.date + '#' + r.repas] = r.statut; });
    m.hab = {}; d.habitudes.forEach(function (h) { m.hab[h.date + '#' + h.habitude] = h.cochee === 'oui'; });
    m.msgs = d.messages || [];
    m.journee = d.journee_type || [];
    m.bilansSem = {}; (d.bilans_semaine || []).forEach(function (b) { m.bilansSem[+b.semaine] = b; });
    /* Première semaine comptée dans l'adhérence quand les premières étaient des tests : ligne « semaine 0 » de Bilans_semaine,
       mot = « adherence depuis 3 ». N'agit que sur l'adhérence : programme, XP et dates des bilans ne bougent pas. */
    var dep = /^adherence depuis (\d+)$/.exec((m.bilansSem[0] || {}).mot || '');
    m.adhDepuis = dep ? Math.max(1, +dep[1]) : 1;
    m.bilans = {}; (d.bilans || []).forEach(function (b) { m.bilans[b.date] = b; });
    m.series = {}; (d.series || []).forEach(function (x) { (m.series[x.exercice_id] = m.series[x.exercice_id] || {})[+x.serie] = x; });
    return m;
  };

  S.semaineDe = function (m, date) { return Math.floor(S.daysBetween(m.debut, date) / 7) + 1; };
  S.lundi = function (m, n) { return S.addDays(m.debut, (n - 1) * 7); };
  S.seancesSemaine = function (m, n) { return m.seances.filter(function (s) { return +s.semaine === n; }); };
  S.faite = function (m, s) { var r = m.retSe[s.id]; return !!r && r.validee === 'oui'; };
  S.datePrevue = function (m, s) { var p = m.plan[s.id]; return p && p.date ? S.parse(p.date) : null; };
  /* Séances triées par jour prévu (celles pas encore placées à la fin, dans l'ordre du programme). */
  S.parDate = function (m, liste) {
    return liste.slice().sort(function (a, b) {
      var da = m.plan[a.id] && m.plan[a.id].date || '9999', db = m.plan[b.id] && m.plan[b.id].date || '9999';
      return da < db ? -1 : da > db ? 1 : (+a.ordre || 0) - (+b.ordre || 0);
    });
  };

  /* Score d'une semaine (0 à 100). jusqua = dernier jour compté (exclu) pour l'alimentation et les habitudes. */
  S.scoreSemaine = function (m, n, today) {
    today = today || S.today();
    var lun = S.lundi(m, n);
    var fin = S.addDays(lun, 7);
    var limite = today < fin ? today : fin; // jours passés seulement
    var jours = Math.max(0, Math.min(7, S.daysBetween(lun, limite)));
    var ss = S.seancesSemaine(m, n);
    var faites = ss.filter(function (s) { return S.faite(m, s); }).length;
    var ent = ss.length ? faites / ss.length : 0;
    // Alimentation
    var total = 7 * m.nRepas, autorises = Math.round(total * 0.2), ecarts = 0, ok = 0;
    for (var j = 0; j < jours; j++) {
      var iso = S.iso(S.addDays(lun, j));
      for (var r = 1; r <= m.nRepas; r++) { if (m.repas[iso + '#' + r] === 'ok') ok++; else ecarts++; }
    }
    var ecartsJour = 0, isoT = S.iso(today);
    // un repas non coché n'est compté comme écart qu'une fois la journée passée
    var alim = ecarts <= autorises ? 1 : Math.max(0, 1 - (ecarts - autorises) / Math.max(1, total - autorises));
    // Habitudes
    var coches = 0, possibles = jours * m.habActives.length;
    for (var j2 = 0; j2 < jours; j2++) {
      var iso2 = S.iso(S.addDays(lun, j2));
      m.habActives.forEach(function (h) { if (m.hab[iso2 + '#' + h.n]) coches++; });
    }
    var hab = possibles ? coches / possibles : 0;
    var finie = today >= fin;
    var xp = m.sansRepas ? ent * 80 + hab * 20 * (jours / 7) : ent * 60 + (jours ? alim * 25 * (jours / 7) : 0) + hab * 15 * (jours / 7);
    if (!ss.length && finie && !jours) xp = 0;
    return {
      n: n, lundi: lun, seances: ss.length, faites: faites, entrainement: ent,
      ecarts: ecarts + ecartsJour, autorises: autorises, restants: autorises - ecarts - ecartsJour, okRepas: ok,
      totalRepas: total, alim: alim, habitudes: hab, coches: coches, possibles: possibles,
      xp: Math.round(xp * 10) / 10, finie: finie, joursComptes: jours
    };
  };

  /* Ce qui était dû dans la semaine jusqu'à aujourd'hui (bilan de la semaine côté client, adhérence côté client et coach).
     Une séance est due si elle est faite ou si son jour est passé. Repas et habitudes : jours passés, plus ce qui est
     déjà coché aujourd'hui ; ce qui n'est pas encore coché aujourd'hui ne compte pas contre le client. */
  S.duSemaine = function (m, n, t) {
    t = t || S.today();
    var lun = S.lundi(m, n), fin = S.addDays(lun, 7), sc = S.scoreSemaine(m, n, t), jours = sc.joursComptes;
    var auj = t >= lun && t < fin ? S.iso(t) : null, rj = 0;
    var dues = S.seancesSemaine(m, n).filter(function (s) {
      if (S.faite(m, s)) return true;
      var d = S.datePrevue(m, s); return d ? d < t : t >= fin;
    }).length;
    if (auj) for (var r = 1; r <= m.nRepas; r++) if (m.repas[auj + '#' + r] === 'ok') rj++;
    return {
      seances: { faits: sc.faites, dus: dues, avenir: sc.seances - dues },
      repas: { faits: sc.okRepas + rj, dus: jours * m.nRepas + rj },
      habitudes: m.habActives.map(function (h) {
        var c = 0, hj = auj && m.hab[auj + '#' + h.n] ? 1 : 0;
        for (var j = 0; j < jours; j++) if (m.hab[S.iso(S.addDays(lun, j)) + '#' + h.n]) c++;
        return { label: h.label, faits: c + hj, dus: jours + hj };
      })
    };
  };
  /* Adhérence en % de ce qui était dû (séances 60 · repas 25 · habitudes 15 ; sans repas : 80 · 20). Même calcul client et coach.
     null si rien n'était dû. Plusieurs semaines : tout ce qui a été fait sur tout ce qui était dû. */
  function pctAdherence(m, semaines, t) {
    var f = [0, 0, 0], du = [0, 0, 0], poids = m.sansRepas ? [80, 0, 20] : [60, 25, 15], p = 0, v = 0;
    semaines.forEach(function (n) {
      var d = S.duSemaine(m, n, t);
      f[0] += d.seances.faits; du[0] += d.seances.dus; f[1] += d.repas.faits; du[1] += d.repas.dus;
      d.habitudes.forEach(function (h) { f[2] += h.faits; du[2] += h.dus; });
    });
    poids.forEach(function (x, i) { if (x && du[i]) { p += x; v += x * (f[i] / du[i]); } });
    return p ? Math.round(v / p * 100) : null;
  }
  S.adherenceDue = function (m, n, t) { return n < m.adhDepuis ? null : pctAdherence(m, [n], t); };
  /* Adhérence d'une semaine ; rien de dû pour l'instant (lundi matin) : 100 %. */
  S.adherence = function (m, n, t) { if (n < 1) return null; var a = pctAdherence(m, [n], t); return a === null ? 100 : a; };
  /* Adhérence depuis le début, ou depuis m.adhDepuis (appli coach). */
  S.adherenceTotale = function (m, t) {
    var l = [], cur = S.semaineDe(m, t); for (var n = m.adhDepuis; n <= cur; n++) l.push(n);
    var a = pctAdherence(m, l, t); return a === null ? 100 : a;
  };
  /* Une valeur par semaine depuis le début (semaines où rien n'était dû : absentes). */
  S.courbeAdherence = function (m, t) {
    var l = [], cur = S.semaineDe(m, t);
    for (var n = m.adhDepuis; n <= cur; n++) { var a = S.adherenceDue(m, n, t); if (a !== null) l.push({ n: n, a: a, cours: n === cur }); }
    return l;
  };
  S.couleurAdh = function (a) { return a === null ? 'var(--grey)' : a >= 80 ? '#3DBE7A' : a >= 50 ? '#F0A23B' : '#FF6B6B'; };

  S.semaineCourante = function (m, today) { return Math.max(1, S.semaineDe(m, today || S.today())); };

  /* Progression complète : XP cumulée, chapitre, dates de déblocage. */
  S.progression = function (m, today) {
    today = today || S.today();
    var cur = S.semaineDe(m, today);
    var xp = 0, chap = 0, debloques = [], semaines = [];
    for (var n = 1; n <= Math.max(cur, 0); n++) {
      var sc = S.scoreSemaine(m, n, today);
      semaines.push(sc);
      xp += sc.xp;
      while (xp >= S.seuil(chap + 1) - 0.001) {
        chap++;
        var quand = sc.finie ? S.addDays(sc.lundi, 6) : today;
        debloques.push({ n: chap, nom: S.nomChapitre(chap), date: quand });
      }
    }
    var faites = m.seances.filter(function (s) { return S.faite(m, s); }).length;
    return {
      xp: Math.round(xp), chapitre: chap, nom: S.nomChapitre(chap), suivant: chap + 1,
      seuilBas: chap ? S.seuil(chap) : 0, seuilHaut: S.seuil(chap + 1), debloques: debloques,
      semaines: semaines, semaine: cur, saga: Math.ceil(Math.max(cur, 1) / 16),
      semaineSaga: ((Math.max(cur, 1) - 1) % 16) + 1, seancesFaites: faites
    };
  };

  S.statutSemaine = function (sc, cur) {
    if (sc.n > cur) return 'todo';
    if (sc.n === cur) return 'now';
    if (sc.xp >= 99.5) return 'full';
    if (sc.xp > 0) return 'part';
    return 'miss';
  };

  /* Séances en retard : prévues avant aujourd'hui, non faites, rattrapables jusqu'au dimanche de la même semaine.
     Une nouvelle semaine efface les séances non faites de la semaine d'avant (abandonnées). */
  S.enRetard = function (m, today) {
    today = today || S.today();
    var cur = S.semaineDe(m, today);
    return m.seances.filter(function (s) {
      if (+s.semaine !== cur || S.faite(m, s)) return false;
      var d = S.datePrevue(m, s);
      var finSemaine = S.addDays(S.lundi(m, +s.semaine), 7);
      var ref = d || finSemaine;
      return ref < today;
    });
  };

  /* Prochain exercice identique (même nom) pas encore fait, après une séance donnée. */
  S.prochainSimilaire = function (m, ex) {
    var seance = m.seances.filter(function (s) { return s.id === ex.seance_id; })[0];
    if (!seance) return null;
    var nom = String(ex.nom).trim().toLowerCase();
    var apres = m.seances.filter(function (s) {
      return (+s.semaine > +seance.semaine || (+s.semaine === +seance.semaine && (+s.ordre || 0) > (+seance.ordre || 0))) && !S.faite(m, s);
    });
    for (var i = 0; i < apres.length; i++) {
      var list = m.exos[apres[i].id] || [];
      for (var j = 0; j < list.length; j++) if (String(list[j].nom).trim().toLowerCase() === nom) return { seance: apres[i], ex: list[j] };
    }
    return null;
  };

  /* Lignes de contenu « A | B | C » (cardio, course). */
  S.lignes = function (txt) {
    return String(txt || '').split(/\n/).map(function (l) { return l.trim(); }).filter(Boolean)
      .map(function (l) { return l.split('|').map(function (x) { return x.trim(); }); });
  };

  /* Transitions entre écrans (22/12/2026) : glissé latéral entre onglets, glissé « pousser » vers un écran plus profond,
     « retirer » au retour. pos = { lvl: profondeur, idx: rang de l'onglet, key: écran }. View Transitions si le navigateur
     les connaît (l'ancien écran sort pendant que le nouveau entre), sinon animation d'entrée seule. */
  /* Glisser le doigt sur le côté pour revenir à l'écran précédent (écrans profonds seulement).
     On laisse les bords de l'écran au geste natif du téléphone, et on ignore les zones qui défilent en largeur. */
  S.swipeRetour = function (el, peutRevenir, retour) {
    var x0 = 0, y0 = 0, t0 = 0, actif = false;
    el.addEventListener('touchstart', function (ev) {
      var t = ev.touches[0]; actif = false;
      if (ev.touches.length !== 1 || !peutRevenir()) return;
      if (t.clientX < 24 || t.clientX > window.innerWidth - 24) return;
      var n = ev.target;
      while (n && n !== el) { if (n.scrollWidth > n.clientWidth + 2 && /auto|scroll/.test(getComputedStyle(n).overflowX)) return; if (/INPUT|TEXTAREA|SELECT/.test(n.tagName)) return; n = n.parentNode; }
      x0 = t.clientX; y0 = t.clientY; t0 = Date.now(); actif = true;
    }, { passive: true });
    el.addEventListener('touchend', function (ev) {
      if (!actif) return; actif = false;
      var t = ev.changedTouches[0], dx = t.clientX - x0, dy = t.clientY - y0;
      if (Math.abs(dx) > 70 && Math.abs(dy) < Math.abs(dx) * 0.5 && Date.now() - t0 < 700 && !document.querySelector('.overlay')) retour();
    }, { passive: true });
  };
  /* Fermeture d'un volet : il redescend avant que l'écran soit redessiné. */
  S.fermerPuis = function (root, ferme, suite) {
    clearTimeout(S._fermeT);
    var ov = ferme && root.querySelector('.overlay');
    if (!ov || (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)) { suite(); return; }
    ov.classList.add('out');
    S._fermeT = setTimeout(suite, 200);
  };
  S.anime = function (root, prev, next, apply) {
    var dir = '';
    if (prev && next && prev.key !== next.key) {
      if (next.lvl === prev.lvl && next.idx !== prev.idx && next.lvl === 0) dir = next.idx > prev.idx ? 'right' : 'left';
      else dir = next.lvl < prev.lvl ? 'pop' : 'push';
    }
    var calme = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!dir || calme) { apply(); return; }
    var html = document.documentElement;
    if (document.startViewTransition) {
      html.setAttribute('data-vt', dir);
      try {
        var t = document.startViewTransition(function () { root.classList.add('static'); apply(); });
        var fin = function () { html.removeAttribute('data-vt'); };
        t.finished.then(fin, fin);
        return;
      } catch (e) { html.removeAttribute('data-vt'); }
    }
    apply();
    root.setAttribute('data-enter', dir);
    clearTimeout(S._enterT); S._enterT = setTimeout(function () { root.removeAttribute('data-enter'); }, 400);
  };

  S.RPE = ['6', '6,5', '7', '7,5', '8', '8,5', '9', '9,5', '10'];
  /* Choix du RPE (série par série) : du plus dur au plus facile, avec les reps en réserve. */
  S.RPE_CHOIX = [['10', 'Rien de plus', 'Maximal'], ['9,5', 'Peut-être 1 rep', 'Presque max'], ['9', '1 rep en réserve', 'Très dur'], ['8,5', '1 à 2 reps', 'Dur +'],
    ['8', '2 reps en réserve', 'Dur'], ['7,5', '2 à 3 reps', 'Soutenu +'], ['7', '3 reps en réserve', 'Soutenu'], ['6,5', '3 à 4 reps', 'Modéré'], ['6 ou moins', '4 reps et +', 'Facile']];
  S.rpeCourt = function (r) { return r === '6 ou moins' ? '≤ 6' : r; };

  /* Lecture d'une cible : « 4 × 5 @7 · 65 % RM », « 3 séries @9-10 », « 1 × 3 @6,5 · 77–82 % RM ». */
  S.cible = function (txt) {
    var t = String(txt || ''), o = { n: 0, reps: '', rpe: '', pct: null };
    var a = t.match(/(\d+)\s*[×x]\s*(\d+(?:\s*[-–]\s*\d+)?)/);
    if (a) { o.n = +a[1]; o.reps = a[2].replace(/\s/g, '').replace('–', '-'); }
    else { var b = t.match(/(\d+)\s*séries?/i); if (b) o.n = +b[1]; }
    var r = t.match(/@\s*([\d,]+(?:\s*[-–]\s*[\d,]+)?)/); if (r) o.rpe = r[1].replace(/\s/g, '').replace('–', '-');
    var p = t.match(/(\d+(?:[,.]\d+)?)(?:\s*[-–]\s*(\d+(?:[,.]\d+)?))?\s*%\s*(?:de\s*)?(?:ton\s*)?RM/i);
    if (p) { var x = parseFloat(p[1].replace(',', '.')), y = p[2] ? parseFloat(p[2].replace(',', '.')) : x; o.pct = (x + y) / 2; }
    return o;
  };
  /* « Dips · top set » → { base: 'Dips', sous: 'top set' } */
  S.nomBase = function (nom) { var i = String(nom).indexOf(' · '); return i < 0 ? { base: String(nom), sous: '' } : { base: String(nom).slice(0, i), sous: String(nom).slice(i + 3) }; };
  S.num = function (v) { var x = parseFloat(String(v || '').replace(',', '.')); return isNaN(x) ? 0 : x; };
  S.kgTexte = function (x) { return String(Math.round(x * 10) / 10).replace('.', ','); };
  /* Max d'un mouvement d'après le dernier grand bilan (tests Squat, Bench, Deadlift). */
  S.maxBilan = function (m, nom) {
    var n = String(nom).toLowerCase(), test = /^(back )?squat\b/.test(n) ? 'squat' : /bench|développé couché/.test(n) ? 'bench' : /deadlift|soulevé de terre/.test(n) && !/rdl|roumain/.test(n) ? 'deadlift' : '';
    if (!test) return 0;
    var dates = Object.keys(m.bilans).sort();
    for (var i = dates.length - 1; i >= 0; i--) {
      var b = S.lireBilan(m.bilans[dates[i]]), v = S.num(S.valTest(b, test));
      if (v) return v;
    }
    return 0;
  };
  /* Séries faites la dernière fois sur ce mouvement, avant la séance donnée : { s: séance, series: [{kg, reps, rpe}] } ou null.
     D'abord la même séance (même nom) d'une autre semaine : un 4 × 8 se compare au 4 × 8 du même jour, pas au 4 × 4 du dimanche.
     Puis, à défaut : le même exercice dans une autre séance ; « Dips · back-off » accepte alors un autre « Dips ». */
  S.derniereFois = function (m, ex) {
    function norm(x) { return String(x || '').trim().toLowerCase(); }
    var nom = norm(ex.nom), base = norm(S.nomBase(ex.nom).base), ordre = {}, best = null;
    m.seances.forEach(function (s, i) { ordre[s.id] = i; });
    var cur = ordre[ex.seance_id], ici = m.seances[cur];
    if (!ici) return null;
    m.raw.exercices.forEach(function (e) {
      if (e.id === ex.id || !(ordre[e.seance_id] < cur)) return;
      var n = norm(e.nom), memeBase = norm(S.nomBase(e.nom).base) === base;
      if (!memeBase) return;
      var sr = m.series[e.id] || {}, l = Object.keys(sr).sort(function (a, b) { return a - b; }).map(function (k) { return sr[k]; }).filter(function (x) { return x.reps || x.kg; });
      if (!l.length && m.retEx[e.id] && S.num(m.retEx[e.id].kg)) l = [{ kg: m.retEx[e.id].kg, reps: '', rpe: m.retEx[e.id].rpe }];
      if (!l.length) return;
      var s = m.seances[ordre[e.seance_id]], note = (n === nom ? 2 : 0) + (norm(s.nom) === norm(ici.nom) ? 1 : 0);
      if (!best || note > best.note || (note === best.note && ordre[s.id] > ordre[best.s.id])) best = { note: note, s: s, e: e, series: l };
    });
    return best;
  };
  /* Notes laissées la dernière fois sur ce mouvement (machine, élastique, douleur…), même sans série notée. */
  S.dernieresNotes = function (m, ex) {
    function norm(x) { return String(x || '').trim().toLowerCase(); }
    var d = S.derniereFois(m, ex), ordre = {}, src = d && d.e, vus = {};
    m.seances.forEach(function (s, i) { ordre[s.id] = i; });
    function de(e) { return m.msgs.filter(function (x) { return x.type_cible === 'exercice' && x.cible_id === e.id; }); }
    if (!src) m.raw.exercices.forEach(function (e) {
      if (norm(e.nom) === norm(ex.nom) && ordre[e.seance_id] < ordre[ex.seance_id] && de(e).length && (!src || ordre[e.seance_id] > ordre[src.seance_id])) src = e;
    });
    if (!src) return null;
    var l = de(src).filter(function (x) { var k = norm(x.texte); return vus[k] ? false : (vus[k] = true); });
    return { s: m.seances[ordre[src.seance_id]], notes: l };
  };
  /* Note et réponse en discussion (même dessin côté client et côté coach) : le client à gauche, le coach à droite. */
  S.filNote = function (prenom, titre, notes) {
    var E = S.esc;
    return '<div class="fil">' + notes.map(function (x, i) {
      return '<div class="fl"><span class="finit">' + E(String(prenom || '?').trim().charAt(0).toUpperCase()) + '</span><div class="fb">' + (i ? '' : '<span class="fq">' + E(titre) + '</span>') + E(x.texte) + '</div></div>' +
        (x.reponse ? '<div class="fl rep"><div class="fb">' + E(x.reponse) + '</div><img src="/img/coach-tete.png" width="30" height="30" alt="Coach"></div>' : '');
    }).join('') + '</div>';
  };
  /* Charge la plus lourde de cette dernière fois (kg proposés). */
  S.derniereCharge = function (m, ex) {
    var d = S.derniereFois(m, ex);
    return d ? d.series.reduce(function (a, x) { return Math.max(a, S.num(x.kg)); }, 0) : 0;
  };
  /* « 30 kg × 8 @9,5 », les séries identiques qui se suivent regroupées. */
  S.texteSeries = function (series) {
    var out = [];
    series.forEach(function (x) {
      var kg = S.num(x.kg), r = String(x.rpe || '').replace('.', ','), t = (kg ? S.kgTexte(kg) + ' kg' + (x.reps ? ' × ' + x.reps : '') : x.reps + ' reps') + (r ? ' @' + (r === '6 ou moins' ? '≤6' : r) : '');
      var d = out[out.length - 1];
      if (d && d.t === t) d.n++; else out.push({ t: t, n: 1 });
    });
    return out.map(function (x) { return (x.n > 1 ? x.n + ' fois ' : '') + x.t; });
  };

  /* Grands bilans : questions de la fiche de bilan (validée le 06/12/2026).
     n = la question a une note de 1 à 5 ; c = libellé court pour l'avant / après (questions communes aux 3 bilans). */
  /* Ordre (28/12/2026) : questions générales, puis les 5 notes, puis régularité et prochain objectif (affiché après la régularité). */
  S.QBILAN = {
    /* Bilan santé gratuit = bilan de départ : une seule liste, dans cet ordre (28/12/2026). « prive » : jamais envoyé à l'appli client. */
    depart: [
      { k: 'objectif', q: 'Ton objectif : qu’est-ce que tu veux atteindre, pour quand, et pourquoi maintenant ?' },
      { k: 'travail', q: 'Ton mode de vie (travail, famille, rythme de ta semaine)', prive: 1 },
      { k: 'dispos', q: 'Tes disponibilités (combien d’entraînements par semaine)', prive: 1 },
      { k: 'sante', q: 'Ton historique de santé (opérations, antécédents, douleurs actuelles, contre-indications, traitement)', prive: 1 },
      { k: 'histo', q: 'Ton historique sportif', prive: 1 },
      { k: 'corps', q: 'Comment tu te sens dans ton corps ?', n: 1, c: 'Ton corps' },
      { k: 'sommeil', q: 'Ton sommeil (coucher, lever, qualité)', n: 1, c: 'Ton sommeil' },
      { k: 'alim', q: 'Ton alimentation (repas, grignotage, ce qui coince)', n: 1, c: 'Ton alimentation' },
      { k: 'energie', q: 'Ton énergie au quotidien', n: 1, c: 'Ton énergie' },
      { k: 'stress', q: 'Ton stress', n: 1, c: 'Ton stress' }
    ],
    mi: [
      { k: 'objectif', q: 'Ton objectif est-il toujours le bon ?' },
      { k: 'marche', q: 'Ce qui marche bien' },
      { k: 'coince', q: 'Ce qui coince (séances, douleurs, alimentation, habitudes)' },
      { k: 'changements', q: 'Changements dans ton quotidien (travail, vacances, déménagement…)' },
      { k: 'corps', q: 'Comment tu te sens dans ton corps ?', n: 1, c: 'Ton corps' },
      { k: 'sommeil', q: 'Ton sommeil', n: 1, c: 'Ton sommeil' },
      { k: 'alim', q: 'Ton alimentation', n: 1, c: 'Ton alimentation' },
      { k: 'energie', q: 'Ton énergie au quotidien', n: 1, c: 'Ton énergie' },
      { k: 'stress', q: 'Ton stress', n: 1, c: 'Ton stress' }
    ],
    final: [
      { k: 'objectif', q: 'Objectif atteint ? (oui / en partie / non) et pourquoi' },
      { k: 'change', q: 'Ce qui a le plus changé pour toi' },
      { k: 'dur', q: 'Ce qui a été le plus dur' },
      { k: 'corps', q: 'Comment tu te sens dans ton corps ?', n: 1, c: 'Ton corps' },
      { k: 'sommeil', q: 'Ton sommeil', n: 1, c: 'Ton sommeil' },
      { k: 'alim', q: 'Ton alimentation', n: 1, c: 'Ton alimentation' },
      { k: 'energie', q: 'Ton énergie au quotidien', n: 1, c: 'Ton énergie' },
      { k: 'stress', q: 'Ton stress', n: 1, c: 'Ton stress' },
      { k: 'prochain', q: 'Ton prochain objectif' }
    ]
  };
  S.AIDE_NOTE = '5 = tout va très bien · 1 = ça ne va pas du tout';
  /* Anciennes questions : plus posées, mais leurs réponses restent affichées. */
  S.ANCIENNES = [{ k: 'pourquoi', q: 'Pourquoi maintenant ?' }, { k: 'lacher', q: 'Ce qui pourrait te faire lâcher' },
    { k: 'bobos', q: 'Est-ce qu’il y a des bobos qui te gênent pour l’activité ?', n: 1, c: 'Les bobos' }];
  S.COMMUNS = ['corps', 'sommeil', 'alim', 'energie', 'stress'];
  S.MESURES = [['poids', 'Poids', 'kg'], ['taille', 'Taille', 'cm'], ['photos', 'Photos', '']];
  /* Tests par défaut au premier bilan ; ensuite on reprend ceux du bilan précédent (modifiables, on peut en ajouter). */
  S.TESTS_DEFAUT = ['Squat', 'Bench', 'Deadlift', '2 km rameur'];
  S.uniteTest = function (nom) { return /^(squat|bench|deadlift)$/i.test(String(nom).trim()) ? 'kg' : ''; };
  S.nomsTests = function (lus) {
    var vus = {}, out = [];
    lus.forEach(function (b) { (b ? b.t : []).forEach(function (x) { var k = x[0].trim().toLowerCase(); if (k && !vus[k]) { vus[k] = 1; out.push(x[0].trim()); } }); });
    return out;
  };
  S.valTest = function (b, nom) { var k = String(nom).trim().toLowerCase(), f = (b ? b.t : []).filter(function (x) { return x[0].trim().toLowerCase() === k; })[0]; return f ? f[1] : ''; };
  S.ecart = function (a, z, unite) {
    if (/:/.test(a + z)) return '';
    var x = parseFloat(String(a).replace(',', '.')), y = parseFloat(String(z).replace(',', '.'));
    if (isNaN(x) || isNaN(y)) return '';
    var d = Math.round((y - x) * 10) / 10;
    return (d > 0 ? '+' : d < 0 ? '−' : '') + String(Math.abs(d)).replace('.', ',') + (unite ? ' ' + unite : '');
  };
  S.typeBilan = function (titre) { return /final/i.test(titre) ? 'final' : /mi/i.test(titre) ? 'mi' : 'depart'; };
  /* Contenu d'un bilan enregistré : réponses { clé: { n, t } } et mesures { clé: valeur }. */
  S.lireBilan = function (rec) {
    if (!rec) return null;
    var r = {}; try { r = JSON.parse(rec.reponses || '{}') || {}; } catch (e) { r = {}; }
    var mz = { poids: rec.poids || '', taille: rec.taille || '', photos: rec.photos || '' };
    var t = S.lignes(rec.tests).map(function (x) { return [x[0] || '', x[1] || '']; }).filter(function (x) { return x[0]; });
    return { r: r, m: mz, t: t, reg: rec.regularite || '', titre: rec.titre, date: rec.date };
  };
  /* Régularité dans l'appli entre le début de la saga et le bilan (semaines terminées avant le lundi du bilan). */
  S.regulariteBilan = function (m, saga, dateBilan) {
    var p = S.progression(m, S.parse(dateBilan)), deb = (saga - 1) * 16 + 1;
    var ws = p.semaines.filter(function (sc) { return sc.n >= deb && sc.finie; });
    if (!ws.length) return null;
    var parf = ws.filter(function (sc) { return sc.xp >= 99.5; }).length, f = 0, s = 0, e = 0, rep = 0, hc = 0, hp = 0;
    ws.forEach(function (sc) { f += sc.faites; s += sc.seances; e += sc.ecarts; rep += sc.totalRepas; hc += sc.coches; hp += sc.possibles; });
    return { semaines: ws.length, parfaites: parf, faites: f, seances: s, ecarts: e, repas: rep, habitudes: hp ? Math.round(hc / hp * 100) : null, chapitre: p.chapitre, nom: p.nom };
  };

  /* Les 3 grands bilans d'une saga (départ = bilan final de la saga précédente à partir de la 2ᵉ). */
  S.bilansSaga = function (m, n) {
    var base = (n - 1) * 16;
    return [['Bilan de départ', n > 1 ? base : 1], ['Bilan mi-parcours', base + 9], ['Bilan final', base + 16]].map(function (b) {
      var d = S.lundi(m, b[1]); return { t: b[0], d: d, iso: S.iso(d), rec: m.bilans ? m.bilans[S.iso(d)] : null };
    });
  };

  /* Bilan de la semaine : ouvert le samedi et le dimanche de la semaine en cours. */
  S.bilanOuvert = function (m, t) {
    t = t || S.today();
    return S.daysBetween(m.debut, t) >= 0 && (t.getDay() === 6 || t.getDay() === 0);
  };

  /* Noms courts des repas pour les petites cases (accueil, grille de suivi). */
  S.repasCourts = function (m) {
    var court = { 'Petit-déjeuner': 'Petit-déj', 'Collation du matin': 'Collation', 'Déjeuner': 'Déjeuner', 'Collation': m.nRepas === 5 ? 'Goûter' : 'Collation', 'Dîner': 'Dîner' };
    return m.repasNoms.map(function (n) { return court[n] || n; });
  };

  /* Série : semaines terminées d'affilée à 80 % ou plus (la semaine en cours ne compte pas encore). */
  S.serie = function (m, p) {
    var cours = 0, record = 0, run = 0;
    p.semaines.forEach(function (sc) {
      if (!sc.finie) return;
      run = sc.xp >= 80 ? run + 1 : 0; if (run > record) record = run;
    });
    cours = run;
    return { cours: cours, record: record };
  };

  /* Retour arrière (glisser depuis le bord, bouton retour Android) : chaque écran ou volet ouvert
     ajoute une entrée à l'historique du navigateur ; revenir en arrière réaffiche l'écran précédent
     au lieu de quitter l'appli. o.key() décrit l'écran, o.snap() le mémorise, o.restore(s) le réaffiche. */
  S.historique = function (o) {
    var stack = [], idx = 0, ignore = 0, started = false;
    window.addEventListener('popstate', function (e) {
      if (ignore) { ignore--; return; }
      var i = e.state && typeof e.state.saga === 'number' ? e.state.saga : 0;
      if (i < 0 || i >= stack.length) i = 0;
      idx = i; o.restore(stack[i].s);
    });
    var f = function () {
      var k = o.key();
      if (!started) { started = true; stack = [{ k: k, s: o.snap() }]; idx = 0; try { history.replaceState({ saga: 0 }, ''); } catch (e) {} return; }
      if (k === stack[idx].k) { stack[idx].s = o.snap(); return; }
      if (idx > 0 && k === stack[idx - 1].k) { idx--; stack[idx].s = o.snap(); ignore++; history.back(); return; }
      stack = stack.slice(0, idx + 1); stack.push({ k: k, s: o.snap() }); idx++;
      try { history.pushState({ saga: idx }, ''); } catch (e) {}
    };
    f.profondeur = function () { return idx; };
    return f;
  };
})();
