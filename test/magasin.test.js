const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const { creerMagasin } = require("../src/magasin");

const H = 3_600_000, T0 = new Date(2026, 11, 27, 10, 0).getTime();
const fichier = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), "timer-")), "etat.json");
const lancer = (m) => {
  m.agir({ type: "deroule", nom: "Culte", heureDebut: "", etapes: [{ id: "a", titre: "Louange", duree: 20 }] });
  m.agir({ type: "suivant" });
};

test("relancée en plein culte, l'application reprend le timer", () => {
  const f = fichier();
  lancer(creerMagasin(f, () => T0));
  assert.equal(creerMagasin(f, () => T0 + 5 * 60_000).vue().courant.restantMs, 15 * 60_000);
});

test("relancée une semaine plus tard, elle garde le déroulé et repart à zéro", () => {
  const f = fichier();
  lancer(creerMagasin(f, () => T0));
  const v = creerMagasin(f, () => T0 + 7 * 24 * H).vue();
  assert.equal(v.demarre, false);
  assert.equal(v.etapes[0].titre, "Louange");
});

test("fichier abîmé : l'application s'ouvre et garde l'ancien de côté", () => {
  for (const contenu of ["{pas du json", "null", '{"etapes":5}', '{"etapes":[],"direct":{"courant":"zz"}}']) {
    const f = fichier();
    fs.writeFileSync(f, contenu);
    const m = creerMagasin(f, () => T0);
    assert.equal(m.vue().etapes.length, 0);
    assert.match(m.avertissement, /illisible/);
    assert.ok(fs.readdirSync(path.dirname(f)).some((n) => n.includes("abime")));
  }
});

test("prévient à chaque changement", () => {
  const m = creerMagasin(fichier(), () => T0);
  let appels = 0;
  m.surChangement(() => appels++);
  lancer(m);
  assert.equal(appels, 2);
});
