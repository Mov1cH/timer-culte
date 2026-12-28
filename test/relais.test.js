const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const { creerMagasin } = require("../src/magasin");
const { creerRelais, salleDe } = require("../src/relais");

function demarrer(t) {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval", "Date"] });
  const liaisons = [];
  class FausseLiaison {
    constructor(url) { Object.assign(this, { url, readyState: 1, envois: [] }); liaisons.push(this); }
    send(m) { this.envois.push(m); }
    close() { this.readyState = 3; }
    dire(m) { this.onmessage({ data: typeof m === "string" ? m : JSON.stringify(m) }); }
    recus() { return this.envois.splice(0).filter((m) => m !== "ping").map((m) => JSON.parse(m)); }
  }
  const magasin = creerMagasin(path.join(fs.mkdtempSync(path.join(os.tmpdir(), "timer-")), "etat.json"));
  magasin.agir({ type: "deroule", etapes: [{ id: "a", titre: "Louange", duree: 20 }, { id: "b", titre: "Annonces", duree: 5 }] });
  const etats = [];
  const relais = creerRelais({ adresse: "https://relais.test", code: "secret", magasin, surEtat: (ok) => etats.push(ok), WebSocket: FausseLiaison });
  t.after(() => relais.fermer());
  return { magasin, relais, liaisons, etats, avancer: (ms) => { for (let i = 0; i < ms; i += 500) t.mock.timers.tick(500); } };
}

test("l'ordinateur appelle la salle de son code, sans jamais écrire le code dans l'adresse", (t) => {
  const { liaisons, relais } = demarrer(t);
  assert.equal(liaisons[0].url, `wss://relais.test/salle/${salleDe("secret")}?role=ordinateur`);
  assert.ok(!liaisons[0].url.includes("secret"));
  assert.equal(relais.lien, "https://relais.test/telecommande?internet#secret");
});

test("l'état part à l'arrivée d'un téléphone, à chaque changement, puis régulièrement ; rien sans téléphone", (t) => {
  const { magasin, liaisons: [l], avancer } = demarrer(t);
  l.dire({ telephones: 0 }); magasin.agir({ type: "suivant" }); avancer(3000);
  assert.deepEqual(l.recus(), []);
  l.dire({ telephones: 1 });
  assert.equal(l.recus()[0].vue.courant.titre, "Louange");
  magasin.agir({ type: "suivant" });
  assert.equal(l.recus()[0].vue.courant.titre, "Annonces");
  avancer(3000);
  assert.equal(l.recus().length, 1);
});

test("un appui avec le bon code est exécuté, sinon refusé avec un message ; les messages illisibles sont ignorés", (t) => {
  const { magasin, liaisons: [l] } = demarrer(t);
  l.dire({ id: "1", code: "faux", action: { type: "suivant" } });
  assert.equal(l.recus()[0].statut, 403);
  assert.equal(magasin.vue().demarre, false);
  l.dire({ id: "2", code: "secret", action: { type: "suivant" } });
  const [rep] = l.recus();
  assert.deepEqual([rep.id, rep.statut, rep.donnees.courant.titre], ["2", 200, "Louange"]);
  l.dire({ id: "3", code: "secret", action: null });
  assert.equal(l.recus()[0].statut, 400);
  for (const m of ["{", "null", "[]", "{}"]) l.dire(m);
  assert.deepEqual(l.recus(), []);
});

test("liaison coupée ou muette : l'ordinateur se reconnecte tout seul, de moins en moins souvent", (t) => {
  const { liaisons, etats, avancer, relais } = demarrer(t);
  liaisons[0].dire({ telephones: 0 });
  assert.equal(relais.connecte(), true);
  liaisons[0].onclose();
  assert.equal(relais.connecte(), false);
  avancer(1000); assert.equal(liaisons.length, 2);
  liaisons[1].dire({ telephones: 0 });
  avancer(20_000); // plus aucune réponse aux « ping »
  assert.equal(liaisons.length, 3);
  assert.deepEqual(etats, [true, false, true, false]);
  liaisons[2].onclose(); avancer(1000); assert.equal(liaisons.length, 3);
  avancer(1000); assert.equal(liaisons.length, 4);
});
