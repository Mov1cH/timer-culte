// Pilote l'application en marche : par l'adresse locale, puis comme un téléphone en 4G/5G à travers le relais.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

const [, , etape, code, port = "4747"] = process.argv, base = `http://127.0.0.1:${port}`;
const attendre = (ms) => new Promise((ok) => setTimeout(ok, ms));
async function insister(quoi, fn, essais = 60) {
  for (let i = 1; ; i++) try { return await fn(); } catch (e) { if (i === essais) throw new Error(`${quoi} : ${e.message}`); await attendre(500); }
}
async function agir(action) {
  const rep = await fetch(`${base}/action`, { method: "POST", headers: { "x-code": code }, body: JSON.stringify(action) });
  const donnees = await rep.json();
  assert.equal(rep.status, 200, donnees.erreur);
  return donnees;
}
async function etat() {
  const lecteur = (await fetch(`${base}/evenements`)).body.pipeThrough(new TextDecoderStream()).getReader();
  const { value } = await lecteur.read();
  await lecteur.cancel();
  return JSON.parse(value.slice(value.indexOf("{")));
}
await insister("L'application ne démarre pas", etat);

if (etape === "piloter") {
  await agir({ type: "deroule", nom: "Culte d'essai", etapes: [{ id: "a", titre: "Louange", duree: 20 }, { id: "b", titre: "Annonces", duree: 5 }] });
  assert.equal((await agir({ type: "suivant", depuis: null })).courant.titre, "Louange");
  console.log("   local : démarré");

  const { adresse } = JSON.parse(readFileSync("src/adresse-relais.json", "utf8"));
  const salle = createHash("sha256").update(`timer-culte:${code}`).digest("hex");
  await insister("Le relais ne répond pas", () => new Promise((ok, ko) => {
    const ws = new WebSocket(`${adresse.replace(/^http/, "ws")}/salle/${salle}?role=telephone`), limite = setTimeout(() => { ws.close(); ko(new Error("pas de réponse")); }, 4000);
    ws.onerror = () => { clearTimeout(limite); ko(new Error("liaison refusée")); };
    ws.onopen = () => ws.send(JSON.stringify({ id: "1", code, action: { type: "ajouter", depuis: "a", minutes: 3 } }));
    ws.onmessage = (e) => {
      const m = JSON.parse(e.data);
      if (m.id !== "1") return;
      clearTimeout(limite); ws.close();
      if (m.statut === 200) ok(); else ko(new Error(m.donnees.erreur));
    };
  }), 8);
  assert.ok((await etat()).courant.restantMs > 21 * 60_000);
  console.log("   relais Internet : + 3 min reçu");
} else {
  const vue = await etat();
  assert.equal(vue.courant?.titre, "Louange");
  assert.ok(vue.courant.restantMs > 18 * 60_000 && vue.courant.restantMs < 23 * 60_000);
  console.log(`   repris sur ${vue.courant.titre}, reste ${Math.round(vue.courant.restantMs / 1000)} s`);
}
process.exit();
