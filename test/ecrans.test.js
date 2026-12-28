const test = require("node:test");
const assert = require("node:assert/strict");
const { trouverEcran, decider, placerTimer, positionRelative, memoriser } = require("../src/ecrans");

const pc = { id: 1, label: "PC", bounds: { x: 0, y: 0, width: 1920, height: 1080 } };
const projecteur = { id: 2, label: "EPSON", bounds: { x: 1920, y: 0, width: 1920, height: 1080 } };
const retour = { id: 3, label: "Samsung", bounds: { x: -1280, y: 100, width: 1280, height: 720 } };

test("retrouve l'écran choisi, même si son numéro a changé", () => {
  assert.equal(trouverEcran([pc, projecteur, retour], memoriser(retour)), retour);
  const rebranche = { ...retour, id: 99 };
  assert.equal(trouverEcran([pc, projecteur, rebranche], memoriser(retour)), rebranche);
});

test("écran de retour débranché : le timer se masque, il ne va pas sur le vidéoprojecteur", () => {
  assert.equal(trouverEcran([pc, projecteur], memoriser(retour)), null);
  const d = decider([pc, projecteur], { afficher: true, mode: "flottant", ecran: memoriser(retour) });
  assert.equal(d.timer, null);
  assert.match(d.alerte, /Samsung/);
});

test("deux écrans identiques et numéro inconnu : on ne devine pas", () => {
  const a = { ...projecteur, id: 10 }, b = { ...projecteur, id: 11 };
  assert.equal(trouverEcran([pc, a, b], memoriser(projecteur)), null);
});

test("sans choix enregistré : l'écran unique, sinon rien", () => {
  assert.equal(trouverEcran([pc], null), pc);
  assert.equal(trouverEcran([pc, projecteur], null), null);
});

test("copie : le retour reçoit la copie et le timer, la source reste intacte", () => {
  const base = { afficher: true, mode: "copie", ecran: memoriser(retour) };
  const d = decider([pc, projecteur, retour], { ...base, source: memoriser(projecteur) });
  assert.equal(d.timer, retour);
  assert.deepEqual(d.copie, { source: projecteur, cible: retour });
  assert.match(decider([pc, retour], { ...base, source: memoriser(projecteur) }).alerte, /EPSON/);
  const boucle = decider([pc, retour], { ...base, source: memoriser(retour) });
  assert.equal(boucle.copie, null);
  assert.match(boucle.alerte, /différent/);
});

test("masqué : ni timer ni copie", () => {
  assert.deepEqual(decider([pc], { afficher: false, mode: "flottant" }), { timer: null, copie: null, alerte: "" });
});

test("le timer reste entièrement dans son écran, quel que soit le coin", () => {
  for (const ecran of [pc, projecteur, retour]) for (const x of [0, 0.5, 1, 7]) for (const y of [-3, 0, 1]) for (const taille of [0.15, 0.6]) {
    const c = placerTimer(ecran, { x, y }, taille), b = ecran.bounds;
    assert.ok(c.x >= b.x && c.y >= b.y && c.x + c.width <= b.x + b.width && c.y + c.height <= b.y + b.height);
    assert.ok(Object.values(c).every(Number.isInteger));
  }
});

test("glisser le timer puis relancer le remet au même endroit", () => {
  const cadre = placerTimer(retour, { x: 0.25, y: 0.75 }, 0.3);
  assert.deepEqual(placerTimer(retour, positionRelative(cadre, retour), 0.3), cadre);
});

test("glissé vers un autre écran, il est ramené au bord du sien", () => {
  assert.deepEqual(positionRelative({ x: 500, y: 100, width: 300, height: 130 }, retour), { x: 1, y: 0 });
});
