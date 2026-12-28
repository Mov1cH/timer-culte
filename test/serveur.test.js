const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path"), http = require("node:http");
const { creerMagasin } = require("../src/magasin");
const { creerServeur } = require("../src/serveur");

async function demarrer(t) {
  const magasin = creerMagasin(path.join(fs.mkdtempSync(path.join(os.tmpdir(), "timer-")), "etat.json"));
  magasin.agir({ type: "deroule", etapes: [{ id: "a", titre: "Louange", duree: 20 }, { id: "b", titre: "Annonces", duree: 5 }] });
  const serveur = creerServeur({ magasin, code: "secret" });
  const port = await serveur.ecouter(0);
  t.after(() => serveur.fermer());
  const base = `http://127.0.0.1:${port}`;
  const agir = (corps, code = "secret") => fetch(`${base}/action`, { method: "POST", headers: { "x-code": code }, body: typeof corps === "string" ? corps : JSON.stringify(corps) });
  return { magasin, serveur, base, port, agir };
}

test("le téléphone pilote avec le bon code, pas avec un mauvais", async (t) => {
  const { agir, magasin } = await demarrer(t);
  assert.equal((await agir({ type: "suivant", depuis: null }, "faux")).status, 403);
  assert.equal(magasin.vue().demarre, false);
  const rep = await agir({ type: "suivant", depuis: null });
  assert.equal(rep.status, 200);
  assert.equal((await rep.json()).courant.titre, "Louange");
});

test("requêtes invalides : message clair, le serveur continue", async (t) => {
  const { agir } = await demarrer(t);
  for (const corps of ["{", "null", '{"type":"exploser"}']) {
    const rep = await agir(corps);
    assert.equal(rep.status, 400);
    assert.ok((await rep.json()).erreur);
  }
  assert.equal((await agir("x".repeat(200_000)).catch(() => ({ status: 413 }))).status, 413);
  assert.equal((await agir({ type: "suivant" })).status, 200);
});

test("chaque écran reçoit l'état à la connexion puis à chaque changement", async (t) => {
  const { base, magasin } = await demarrer(t);
  const lecteur = (await fetch(`${base}/evenements`)).body.pipeThrough(new TextDecoderStream()).getReader();
  assert.match((await lecteur.read()).value, /"demarre":false/);
  magasin.agir({ type: "suivant" });
  assert.match((await lecteur.read()).value, /"demarre":true/);
  await lecteur.cancel();
});

test("pages servies, le reste du disque est inaccessible", async (t) => {
  const { base, port } = await demarrer(t);
  assert.match(await (await fetch(`${base}/telecommande`)).text(), /<html/);
  assert.match(await (await fetch(`${base}/affichage`)).text(), /<html/);
  const brut = await new Promise((ok) => http.get({ port, host: "127.0.0.1", path: "/../package.json" }, ok));
  assert.equal(brut.statusCode, 404);
});

test("si le port est pris, un autre est utilisé", async (t) => {
  const { port, magasin } = await demarrer(t);
  const autre = creerServeur({ magasin, code: "x" });
  t.after(() => autre.fermer());
  assert.notEqual(await autre.ecouter(port), port);
});
