// Liaison de cet ordinateur vers le relais Internet, pour les téléphones en 4G/5G.
// C'est l'ordinateur qui appelle : aucun réglage de box ni de pare-feu.
const { createHash } = require("node:crypto");
const { creerAcces } = require("./acces");

const RAPPEL_MS = 3000, PING_MS = 5000, SILENCE_MS = 12_000, ATTENTE_MAX_MS = 15_000;
const salleDe = (code) => createHash("sha256").update(`timer-culte:${code}`).digest("hex"); // même calcul dans public/commun.js

function creerRelais({ adresse, code, magasin, surEtat = () => {}, WebSocket = globalThis.WebSocket }) {
  const url = `${adresse.replace(/^http/, "ws")}/salle/${salleDe(code)}?role=ordinateur`;
  const executer = creerAcces({ magasin, code });
  let ws = null, connecte = false, telephones = 0, essais = 0, dernier = 0, relance = null, ferme = false;

  const etat = (ok) => { if (ok !== connecte) { connecte = ok; surEtat(ok); } };
  const envoyer = (message) => { if (ws?.readyState === 1) ws.send(message); };
  const diffuser = () => { if (telephones) envoyer(JSON.stringify({ vue: magasin.vue() })); };

  function ouvrir() {
    relance = null;
    dernier = Date.now();
    const s = ws = new WebSocket(url);
    s.onmessage = (e) => { if (s === ws) recevoir(e.data); };
    s.onclose = s.onerror = () => { if (s === ws) perdre(); };
  }
  function perdre() {
    const s = ws;
    ws = null; telephones = 0; etat(false);
    try { s?.close(); } catch { /* jamais ouverte */ }
    if (!ferme && !relance) relance = setTimeout(ouvrir, Math.min(ATTENTE_MAX_MS, 1000 * 2 ** essais++));
  }
  function recevoir(texte) {
    dernier = Date.now(); essais = 0; etat(true); // le relais parle dès l'arrivée : la liaison marche vraiment
    if (texte === "pong") return;
    let m;
    try { m = JSON.parse(texte); } catch { return; }
    if (Number.isInteger(m?.telephones)) { telephones = m.telephones; diffuser(); }
    else if (typeof m?.id === "string") envoyer(JSON.stringify({ id: m.id, ...executer(m.code, m.action) }));
  }

  const arreterEcoute = magasin.surChangement(diffuser);
  const rappel = setInterval(diffuser, RAPPEL_MS);
  const ping = setInterval(() => {
    if (!ws) return;
    if (Date.now() - dernier > SILENCE_MS) perdre(); else envoyer("ping"); // coupure muette, changement de Wi-Fi, sortie de veille
  }, PING_MS);
  ouvrir();

  return {
    lien: `${adresse}/telecommande?internet#${code}`,
    connecte: () => connecte,
    fermer() { ferme = true; arreterEcoute(); clearInterval(rappel); clearInterval(ping); clearTimeout(relance); perdre(); },
  };
}
module.exports = { creerRelais, salleDe };
