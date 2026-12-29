/* Vidéos des exercices (YouTube, playlist « Bibliothèque exercice » de Geoffrey).
   Une ligne par vidéo : [identifiant YouTube, noms d'exercices qui l'utilisent].
   Les noms sont comparés sans accents ni majuscules, sans ce qui suit « · ». Pas de correspondance approchée :
   mieux vaut aucune vidéo qu'une vidéo du mauvais mouvement. */
(function () {
  var LISTE = [
    ['f1wdNlX69HA', 'squat|back squat'],
    ['6hdkqw-Z2Os', 'front squat'],
    ['8wrtlo2Plg4', 'box squat'],
    ['bbxS6EDArAI', 'goblet squat|goblet squats'],
    ['do8QhR_5vEY', 'deadlift'],
    ['w3xffbvo9lE', 'deadlift kettlebell'],
    ['7SYte_3YaqE', 'rdl'],
    ['NvUUxGJ9GSM', 'nordic curl|nordic'],
    ['aXjhoW3ctZs', 'ghd'],
    ['4z0IHYG5Sl0', 'fentes bulgares|fente bulgare'],
    ['GT4FQnwF790', 'fentes marchees|walking lunges'],
    ['eFrZ2hlwjSs', 'step-up|step up|step-ups|box step-ups'],
    ['qwDAA_kwJd0', 'strict press|developpe militaire barre'],
    ['Zi5jSvoIYmg', 'dips|dips lestes|dips vitesse'],
    ['QljAqza_6RM', 'traction|tractions|tractions lestees|tractions vitesse'],
    ['vbw7ErRTDBI', 'pompes'],
    ['u4iJ82toEX4', 'pompes assistees'],
    ['EG4IPTeq1Ts', 'rowing barre'],
    ['IylJ3uh3RGw', 'rowing bucheron'],
    ['PuNePBF0fzU', 'tirage vertical'],
    ['WHoa7UeGvWc', 'tirage unilateral'],
    ['ySxX-jtDTZQ', 'face pull'],
    ['5UrNS3D8nvQ', 'pull apart|band pull-apart'],
    ['3oJctzKOCGc', 'ecarte poulie'],
    ['SDgHTse-oHI', 'elevations laterales|elevations laterales poulie'],
    ['v8uoWr28DVE', 'curl poulie'],
    ['JjDNaL0_Etk', 'triceps katana|katana|extension katana'],
    ['bQyZEATS8Y8', 'triceps poulie|triceps corde'],
    ['6U_cgTpjChc', 'triceps kickback'],
    ['kzD6Hrt8l9c', 'wall ball|wall balls'],
    ['nW-ZlmQl9m4', 'kb swing|kb swings'],
    ['ETwoEOzleYU', 'burpees|burpee'],
    ['qFUe0MvZlUc', 'burpees broad jump|burpee broad jump'],
    ['cJ6iCMSTGTo', 'devil press'],
    ['0xk-jzx1pyU', 'sled pull']
  ];
  var idx = {};
  LISTE.forEach(function (l) { l[1].split('|').forEach(function (n) { idx[n] = l[0]; }); });
  function cle(nom) {
    return String(nom || '').replace(/^\s*min\s*\d+\s*·\s*/i, '').split(' · ')[0]
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
  }
  /* Identifiant de la vidéo d'un exercice, ou '' s'il n'y en a pas. */
  window.SAGA_VIDEO = function (nom) { var k = cle(nom); return Object.prototype.hasOwnProperty.call(idx, k) ? idx[k] : ''; };
})();
