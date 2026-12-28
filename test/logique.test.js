const test = require("node:test");
const assert = require("node:assert/strict");
const { nouvelEtat, appliquer, vue } = require("../src/logique");

const MIN = 60_000;
const T0 = new Date(2026, 11, 27, 10, 0).getTime(); // dimanche 10:00
const deroule = (extra = {}) => ({
  type: "deroule", nom: "Culte", heureDebut: "", ...extra,
  etapes: extra.etapes ?? [
    { id: "a", titre: "Louange", personne: "Chorale", duree: 20 },
    { id: "b", titre: "Annonces", personne: "", duree: 5 },
    { id: "c", titre: "Prédication", personne: "", duree: 40 },
  ],
});
const jouer = (...pas) => pas.reduce((e, [action, t]) => appliquer(e, action, t), appliquer(nouvelEtat(), deroule(), T0));
const suivant = { type: "suivant" };

test("avant le départ : rien en cours, le premier temps est annoncé", () => {
  const v = vue(jouer(), T0);
  assert.equal(v.demarre, false);
  assert.equal(v.courant, null);
  assert.equal(v.suivant.titre, "Louange");
});

test("démarrer lance le premier temps et annonce le prochain", () => {
  const v = vue(jouer([suivant, T0]), T0 + 5 * MIN);
  assert.equal(v.courant.titre, "Louange");
  assert.equal(v.courant.restantMs, 15 * MIN);
  assert.equal(v.suivant.titre, "Annonces");
});

test("à zéro rien n'avance : le temps passe en négatif", () => {
  const v = vue(jouer([suivant, T0]), T0 + 23 * MIN);
  assert.equal(v.courant.titre, "Louange");
  assert.equal(v.courant.restantMs, -3 * MIN);
});

test("ajouter et retirer du temps, même en négatif", () => {
  let e = jouer([suivant, T0], [{ type: "ajouter", minutes: 5 }, T0 + 22 * MIN]);
  assert.equal(vue(e, T0 + 22 * MIN).courant.restantMs, 3 * MIN);
  e = appliquer(e, { type: "ajouter", minutes: -1 }, T0 + 22 * MIN);
  assert.equal(vue(e, T0 + 22 * MIN).courant.restantMs, 2 * MIN);
});

test("temps saisi à la main : minutes et secondes, sans fraction de milliseconde", () => {
  const e = jouer([suivant, T0], [{ type: "ajouter", minutes: 2 + 20 / 60, depuis: "a" }, T0]);
  assert.equal(vue(e, T0).courant.restantMs, 22 * MIN + 20_000);
  assert.throws(() => appliquer(e, { type: "ajouter", minutes: 121 }, T0), /120 minutes/);
});

test("temps saisi pour une étape déjà passée : il n'est pas donné à la suivante", () => {
  const e = jouer([suivant, T0], [suivant, T0 + MIN], [{ type: "ajouter", minutes: 10, depuis: "a" }, T0 + MIN]);
  assert.equal(vue(e, T0 + MIN).courant.restantMs, 5 * MIN);
});

test("retirer du temps ne descend pas sous une durée de zéro", () => {
  const e = jouer([suivant, T0], [{ type: "ajouter", minutes: -60 }, T0]);
  assert.equal(vue(e, T0).courant.restantMs, 0);
});

test("la pause gèle le temps restant", () => {
  let e = jouer([suivant, T0], [{ type: "pause" }, T0 + 5 * MIN]);
  assert.equal(vue(e, T0 + 12 * MIN).courant.restantMs, 15 * MIN);
  assert.equal(vue(e, T0 + 12 * MIN).enPause, true);
  e = appliquer(e, { type: "reprendre" }, T0 + 12 * MIN);
  assert.equal(vue(e, T0 + 14 * MIN).courant.restantMs, 13 * MIN);
});

test("deux appuis simultanés sur Suivant ne passent qu'une étape", () => {
  let e = jouer([suivant, T0]);
  e = appliquer(e, { type: "suivant", depuis: "a" }, T0 + 20 * MIN);
  e = appliquer(e, { type: "suivant", depuis: "a" }, T0 + 20 * MIN + 50);
  assert.equal(vue(e, T0 + 20 * MIN).courant.titre, "Annonces");
});

test("deux appuis simultanés sur Démarrer ne passent pas au deuxième temps", () => {
  let e = jouer([{ type: "suivant", depuis: null }, T0]);
  e = appliquer(e, { type: "suivant", depuis: null }, T0 + 50);
  assert.equal(vue(e, T0).courant.titre, "Louange");
});

test("précédent reprend l'étape d'avant là où elle en était, temps ajouté compris", () => {
  const e = jouer([suivant, T0], [{ type: "ajouter", minutes: 2 }, T0], [suivant, T0 + 10 * MIN], [{ type: "precedent" }, T0 + 11 * MIN]);
  const v = vue(e, T0 + 11 * MIN);
  assert.equal(v.courant.titre, "Louange");
  assert.equal(v.courant.restantMs, 11 * MIN);
});

test("précédent sur le premier temps ne change rien", () => {
  const e = jouer([suivant, T0], [{ type: "precedent" }, T0 + MIN]);
  assert.equal(vue(e, T0 + MIN).courant.restantMs, 19 * MIN);
});

test("après le dernier temps le culte est terminé, et précédent le rouvre", () => {
  let e = jouer([suivant, T0], [suivant, T0 + 20 * MIN], [suivant, T0 + 25 * MIN], [suivant, T0 + 60 * MIN]);
  assert.equal(vue(e, T0 + 60 * MIN).termine, true);
  assert.equal(appliquer(e, suivant, T0 + 61 * MIN).direct.termineA, T0 + 60 * MIN);
  e = appliquer(e, { type: "precedent" }, T0 + 61 * MIN);
  assert.equal(vue(e, T0 + 61 * MIN).courant.titre, "Prédication");
});

test("retard : nul à l'heure, puis dépassement en cours, puis temps ajouté", () => {
  const e = jouer([suivant, T0]);
  assert.equal(vue(e, T0 + 5 * MIN).retardMs, 0);
  assert.equal(vue(e, T0 + 23 * MIN).retardMs, 3 * MIN);
  assert.equal(vue(e, T0 + 23 * MIN).finEstimee, T0 + 68 * MIN);
  assert.equal(vue(appliquer(e, { type: "ajouter", minutes: 5 }, T0), T0).retardMs, 5 * MIN);
});

test("avance : une étape finie plus tôt donne un retard négatif", () => {
  assert.equal(vue(jouer([suivant, T0], [suivant, T0 + 15 * MIN]), T0 + 15 * MIN).retardMs, -5 * MIN);
});

test("retard compté depuis l'heure de début prévue, sauf essai à une tout autre heure", () => {
  let e = appliquer(nouvelEtat(), deroule({ heureDebut: "09:50" }), T0);
  assert.equal(vue(appliquer(e, suivant, T0), T0).retardMs, 10 * MIN);
  e = appliquer(nouvelEtat(), deroule({ heureDebut: "18:00" }), T0);
  assert.equal(vue(appliquer(e, suivant, T0), T0).retardMs, 0);
});

test("modifier le déroulé pendant le culte garde le temps en cours", () => {
  const e = appliquer(jouer([suivant, T0]), deroule({ etapes: [
    { id: "a", titre: "Louange", personne: "", duree: 25 }, { id: "z", titre: "Témoignage", personne: "", duree: 5 },
  ] }), T0 + MIN);
  const v = vue(e, T0 + 5 * MIN);
  assert.equal(v.courant.restantMs, 20 * MIN);
  assert.equal(v.suivant.titre, "Témoignage");
});

test("l'étape en cours ne peut pas être supprimée", () => {
  assert.throws(() => appliquer(jouer([suivant, T0]), deroule({ etapes: [{ id: "b", titre: "Annonces", duree: 5 }] }), T0), /en cours/);
});

test("saisies invalides refusées avec un message clair", () => {
  assert.throws(() => appliquer(nouvelEtat(), suivant, T0), /déroulé/i);
  assert.throws(() => appliquer(nouvelEtat(), deroule({ heureDebut: "25:99" }), T0), /heure/i);
  for (const duree of [-1, 601, "x", NaN]) {
    assert.throws(() => appliquer(nouvelEtat(), deroule({ etapes: [{ id: "a", titre: "A", duree }] }), T0), /durée/i);
  }
  assert.throws(() => appliquer(nouvelEtat(), deroule({ etapes: [{ id: "a", titre: "A", duree: 1 }, { id: "a", titre: "B", duree: 1 }] }), T0), /double/i);
  assert.throws(() => appliquer(jouer([suivant, T0]), { type: "ajouter", minutes: "5" }, T0), /120 minutes/);
  assert.throws(() => appliquer(jouer(), { type: "exploser" }, T0), /inconnue/i);
});

test("recommencer efface le direct et garde le déroulé", () => {
  const v = vue(jouer([suivant, T0], [{ type: "recommencer" }, T0 + MIN]), T0 + MIN);
  assert.equal(v.demarre, false);
  assert.equal(v.etapes.length, 3);
});
