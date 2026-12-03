/* Saga Trainings — application coach */
(function () {
  'use strict';
  var S = window.Saga, E = S.esc;
  var root = document.getElementById('app');
  var st = { token: null, clients: [], view: 'liste', cid: null, wk: null, day: null, ex: null, adj: null };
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
  function load(silent) {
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
  function nonLus(m) { return m.msgs.filter(function (x) { return x.destinataire === 'coach' && x.lu !== 'oui'; }); }
  function alertes(m) {
    var t = S.today(), cur = S.semaineCourante(m, t), out = [];
    if (S.daysBetween(m.debut, t) < 0) return out;
    var retard = S.enRetard(m, t).filter(function (s) { return +s.semaine >= cur - 1; });
    if (retard.length) out.push(['Entraînement', retard.length + ' séance' + (retard.length > 1 ? 's' : '') + ' en retard']);
    var sc = S.scoreSemaine(m, cur, t);
    if (sc.ecarts > sc.autorises) out.push(['Alimentation', sc.ecarts + ' écarts sur ' + sc.autorises]);
    var ref = sc.possibles ? sc : (cur > 1 ? S.scoreSemaine(m, cur - 1, t) : null);
    if (ref && ref.possibles && ref.habitudes < 0.8) out.push(['Habitudes', Math.round(ref.habitudes * 100) + ' % ' + (ref === sc ? 'cette semaine' : 'la semaine dernière')]);
    return out;
  }
  function client() { return st.clients.filter(function (c) { return c.c.id === st.cid; })[0]; }
  function exById(m, id) { return m.raw.exercices.filter(function (e) { return e.id === id; })[0]; }
  function seanceById(m, id) { return m.seances.filter(function (s) { return s.id === id; })[0]; }
  function msgSemaine(m, x) {
    if (x.type_cible === 'exercice') { var e = exById(m, x.cible_id); var s = e && seanceById(m, e.seance_id); return s ? +s.semaine : null; }
    if (x.type_cible === 'repas') return S.semaineDe(m, S.parse(String(x.cible_id).split('#')[0]));
    return null;
  }

  /* ---------- Rendu ---------- */
  function render() {
    var key = st.view + '|' + (st.cid || ''), sk = st.adj ? st.adj.msgId : '';
    root.classList.toggle('static', key === st.lastKey);
    root.classList.toggle('sheetstatic', !!sk && sk === st.lastSheet);
    st.lastKey = key; st.lastSheet = sk;
    if (st.view === 'fiche') {
      root.innerHTML = vFiche() + (st.adj ? vAdj() : '');
      var sel = root.querySelector('[data-act=wk][data-v="' + st.wk + '"]');
      if (sel && sel.scrollIntoView) sel.scrollIntoView({ inline: 'center', block: 'nearest' });
    }
    else root.innerHTML = vListe();
  }

  function vListe() {
    var t = S.today();
    var rows = st.clients.map(function (m) { return { m: m, a: alertes(m), u: nonLus(m).length }; });
    rows.sort(function (x, y) { return ((y.a.length || y.u) ? 1 : 0) - ((x.a.length || x.u) ? 1 : 0) || x.m.c.prenom.localeCompare(y.m.c.prenom); });
    var flagged = rows.filter(function (r) { return r.a.length || r.u; }).length;
    var cards = rows.map(function (r) {
      var m = r.m, cur = S.semaineCourante(m, t), avant = S.daysBetween(m.debut, t) < 0, flag = r.a.length || r.u;
      return '<a href="#" data-act="open" data-id="' + E(m.c.id) + '" class="card" style="gap:8px;border:2px solid ' + (flag ? 'var(--red)' : 'transparent') + ';' + (flag ? '' : 'opacity:.8') + '">' +
        '<div class="between"><div class="col"><span class="h2" style="font-size:20px">' + E(m.c.prenom) + '</span><span class="muted" style="font-size:12px">' + (avant ? 'Début le ' + S.dateCourte(m.debut) : 'Saga ' + Math.ceil(cur / 16) + ' · semaine ' + (((cur - 1) % 16) + 1)) + '</span></div>' +
        '<div class="row">' + (r.u ? '<span style="font-size:12px;font-weight:700;background:var(--red);border-radius:20px;padding:5px 10px;white-space:nowrap">' + r.u + ' message' + (r.u > 1 ? 's' : '') + '</span>' : '') + ic('chev', 20, 'var(--grey)') + '</div></div>' +
        r.a.map(function (a) { return '<div class="row" style="font-size:13px"><span class="dot" style="width:8px;height:8px"></span><b>' + E(a[0]) + '</b><span class="soft">' + E(a[1]) + '</span></div>'; }).join('') + '</a>';
    }).join('');
    return '<main class="screen" style="padding-bottom:40px"><div class="between" style="align-items:flex-end"><div class="col"><span class="over">Espace coach · ' + S.dateLongue(t) + '</span><span class="h1" style="font-size:28px">Tes clients</span></div>' +
      '<button class="x" data-act="refresh" aria-label="Actualiser">' + ic('reload', 18, '#fff') + '</button></div>' +
      (rows.length ? '<span class="muted" style="font-size:12px">' + (flagged ? flagged + ' à regarder en premier' : 'Tout le monde est dans les clous') + '</span>' + cards : '<div class="empty">Aucun client pour l\'instant. Dis à Claude d\'ajouter ton premier client.</div>') + '</main>';
  }

  function vFiche() {
    var m = client(), t = S.today(), cur = S.semaineCourante(m, t);
    var weeksAll = {}; m.seances.forEach(function (s) { weeksAll[+s.semaine] = true; });
    var wks = Object.keys(weeksAll).map(Number).sort(function (a, b) { return a - b; });
    if (st.wk === null) st.wk = weeksAll[cur] ? cur : (wks[wks.length - 1] || cur);
    var unread = nonLus(m), unreadWeeks = {};
    unread.forEach(function (x) { var w = msgSemaine(m, x); if (w) unreadWeeks[w] = true; });
    var chips = wks.map(function (w) {
      var sel = w === st.wk, u = unreadWeeks[w];
      return '<button data-act="wk" data-v="' + w + '" style="flex:0 0 auto;height:46px;min-width:74px;padding:0 10px;border-radius:12px;font-size:12px;font-weight:700;display:flex;align-items:center;justify-content:center;gap:5px;border:2px solid ' +
        (sel ? 'var(--red);background:var(--red);color:#fff' : u ? 'var(--red);background:#3A1620;color:#fff' : 'var(--edge);background:transparent;color:var(--soft)') + '">Sem ' + (((w - 1) % 16) + 1) + (u ? '<span class="dot" style="background:#fff"></span>' : '') + '</button>';
    }).join('');
    var sc = S.scoreSemaine(m, st.wk, t);
    var sum = '<div class="card" style="flex-direction:row;flex-wrap:wrap;justify-content:space-between;padding:10px 14px;font-size:12px;color:var(--soft)">' +
      '<span>Entraînement <b style="color:#fff">' + sc.faites + '/' + sc.seances + '</b></span><span>Alimentation <b style="color:#fff">' + (sc.joursComptes ? sc.ecarts + ' écarts sur ' + sc.autorises : '–') + '</b></span><span>Habitudes <b style="color:#fff">' + (sc.possibles ? Math.round(sc.habitudes * 100) + ' %' : '–') + '</b></span></div>';
    var days = S.seancesSemaine(m, st.wk).map(function (s) { return carte(m, s, unread); }).join('') || '<div class="empty">Pas de séance programmée cette semaine.</div>';
    var repasMsgs = m.msgs.filter(function (x) { return x.type_cible === 'repas' && x.destinataire === 'coach' && msgSemaine(m, x) === st.wk; });
    var repasU = repasMsgs.some(function (x) { return x.lu !== 'oui'; });
    var repas = repasMsgs.length ? '<div class="card" style="border:2px solid ' + (repasU ? 'var(--red)' : 'transparent') + '"><span class="h3">Messages sur l\'alimentation</span>' + repasMsgs.map(function (x) {
      var p = String(x.cible_id).split('#'), nom = m.repasNoms[+p[1] - 1] || 'Repas';
      return '<div class="col" style="gap:8px;border-top:1px solid var(--line);padding-top:8px"><span class="over" style="font-size:10px">' + E(nom) + ' · ' + S.dateCourte(S.parse(p[0])) + '</span><span style="font-size:13px">' + E(x.texte) + '</span>' + actions(m, x, null) + '</div>';
    }).join('') + '</div>' : '';
    return '<main class="screen" style="padding-bottom:40px"><a href="#" data-act="back" class="row soft" style="font-size:13px;min-height:40px">' + ic('back', 20) + 'Tes clients</a>' +
      '<div class="col"><span class="h1" style="font-size:28px">' + E(m.c.prenom) + '</span><span class="muted" style="font-size:13px">Saga ' + Math.ceil(Math.max(cur, 1) / 16) + ' · semaine ' + (((Math.max(cur, 1) - 1) % 16) + 1) + '</span></div>' +
      '<div style="display:flex;gap:6px;overflow-x:auto;padding:2px 0 4px;scrollbar-width:none">' + chips + '</div>' + sum + repas + days + '</main>';
  }

  function carte(m, s, unread) {
    var exos = m.exos[s.id] || [], done = S.faite(m, s), d = S.datePrevue(m, s), t = S.today();
    var u = unread.some(function (x) { return x.type_cible === 'exercice' && exos.some(function (e) { return e.id === x.cible_id; }); });
    var open = st.day === s.id;
    var status = done ? (d ? S.jourCourt(d) + ' ' + d.getDate() + ' · ' : '') + 'faite' : d ? (d < t ? S.jourCourt(d) + ' ' + d.getDate() + ' · en retard' : S.jourCourt(d) + ' ' + d.getDate() + ' · prévue') : 'pas encore placée';
    var body = '';
    if (open) {
      body = '<div class="col" style="gap:6px;' + (st.anim === s.id ? 'animation:fadein .28s ease' : '') + '"><div style="display:grid;grid-template-columns:minmax(0,1fr) 54px 40px;gap:8px;font-size:10px;color:var(--grey);text-transform:uppercase;letter-spacing:1px;padding:0 8px"><span>Prescrit</span><span style="text-align:right">Kg</span><span style="text-align:right">RPE</span></div>' +
        exos.map(function (e) { return ligne(m, e, unread); }).join('') + '</div>';
    }
    return '<section class="card" style="gap:8px;border:2px solid ' + (u ? 'var(--red)' : 'transparent') + '"><button data-act="day" data-id="' + E(s.id) + '" style="background:none;border:none;padding:0;color:#fff;display:flex;justify-content:space-between;align-items:center;gap:8px;min-height:40px;text-align:left">' +
      '<span class="row"><span class="h3">' + E(s.jour) + ' · ' + E(s.nom) + '</span>' + (u ? '<span class="dot" style="width:8px;height:8px"></span>' : '') + '</span>' +
      '<span class="row"><span style="font-size:11px;color:var(--soft);white-space:nowrap">' + status + '</span><span style="display:flex;transition:transform .2s;' + (open ? 'transform:rotate(180deg)' : '') + '">' + ic('down', 18, 'var(--soft)') + '</span></span></button>' + body + '</section>';
  }

  function ligne(m, e, unread) {
    var r = m.retEx[e.id] || {};
    var msgs = m.msgs.filter(function (x) { return x.type_cible === 'exercice' && x.cible_id === e.id && x.destinataire === 'coach'; });
    var u = unread.some(function (x) { return x.cible_id === e.id && x.type_cible === 'exercice'; });
    var open = st.ex === e.id;
    var kg = r.kg || (r.resultat || '–');
    var head = '<button data-act="ex" data-id="' + E(e.id) + '" ' + (msgs.length ? '' : 'disabled') + ' style="background:none;border:none;padding:0;color:#fff;display:grid;grid-template-columns:minmax(0,1fr) 54px 40px;gap:8px;align-items:center;text-align:left;width:100%;cursor:' + (msgs.length ? 'pointer' : 'default') + '">' +
      '<span class="col" style="min-width:0"><span class="row" style="font-size:13px;font-weight:700;gap:6px">' + E(e.nom) + (u ? '<span class="dot"></span>' : (msgs.length ? '<span class="dot" style="background:var(--blue-l)"></span>' : '')) + '</span><span class="muted" style="font-size:11px">' + E(e.cible) + '</span></span>' +
      '<span style="text-align:right;font-size:13px;font-weight:600">' + E(kg) + '</span><span class="soft" style="text-align:right;font-size:13px;font-weight:600">' + E(r.rpe || '–') + '</span></button>';
    var body = open ? msgs.map(function (x) {
      return '<div class="col" style="background:var(--bg);border-radius:10px;padding:10px 12px;gap:8px;' + (st.anim === e.id ? 'animation:fadein .28s ease' : '') + '"><span class="over" style="font-size:10px">Message de ' + E(m.c.prenom) + ' · ' + S.dateCourte(S.parse(x.date)) + '</span><span style="font-size:13px;line-height:1.45">' + E(x.texte) + '</span>' + actions(m, x, e) + '</div>';
    }).join('') : '';
    return '<div class="col" style="gap:6px;border-radius:10px;padding:8px;' + (u ? 'background:#3A1620;outline:2px solid var(--red)' : '') + '">' + head + body + '</div>';
  }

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
      (msg ? '<div class="card" style="gap:3px"><span class="over" style="font-size:10px">Son message</span><span style="font-size:13px">' + E(msg.texte) + '</span></div>' : '') +
      (nx ? '' : '<span class="soft" style="font-size:12px">Cette consigne sera gardée en attente. Claude l\'appliquera au prochain « ' + E(e.nom) + ' » quand tu donneras le programme suivant.</span>') +
      '<label class="over" style="display:flex;flex-direction:column;gap:6px">Consigne du coach<textarea class="field" id="cue" rows="4" style="text-transform:none;letter-spacing:0;font-weight:400">' + E(cue) + '</textarea></label>' +
      '<button class="btn" data-act="savecue">ENREGISTRER LA CONSIGNE</button></div></div>';
  }

  /* ---------- Événements ---------- */
  root.addEventListener('click', function (ev) {
    var el = ev.target.closest('[data-act]'); if (!el) return;
    var a = el.getAttribute('data-act'), id = el.getAttribute('data-id');
    if (a === 'closebg') { if (ev.target === el) { st.adj = null; render(); } return; }
    if (el.tagName === 'A' && a !== 'wa') ev.preventDefault();
    var m = st.view === 'fiche' ? client() : null;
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
      case 'back': st.view = 'liste'; render(); break;
      case 'wk': st.wk = +el.getAttribute('data-v'); st.day = null; st.ex = null; render(); break;
      case 'day': st.day = st.day === id ? null : id; st.ex = null; st.anim = id; render(); st.anim = null; break;
      case 'ex': st.ex = st.ex === id ? null : id; st.anim = id; render(); st.anim = null; break;
      case 'quick':
        var txt = el.getAttribute('data-v');
        marquer(m, id, txt === '👍' ? '👍' : txt); toast('Réponse envoyée'); break;
      case 'wa': marquer(m, id, ''); break;
      case 'adjust': st.adj = { msgId: id, exId: el.getAttribute('data-ex') }; marquer(m, id, null); render(); break;
      case 'closeadj': st.adj = null; render(); break;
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

  root.addEventListener('keydown', function (ev) {
    if (ev.key === 'Enter' && (ev.target.id === 'pw' || ev.target.id === 'pw2')) { var b = root.querySelector('[data-act=login],[data-act=create]'); if (b) b.click(); }
  });
  document.addEventListener('visibilitychange', function () { if (!document.hidden && st.token && st.clients.length) load(true); });

  start();
  if ('serviceWorker' in navigator && !window.SAGA_MOCK) navigator.serviceWorker.register('/sw.js').catch(function () {});
})();
