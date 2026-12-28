// Exécute un appui de télécommande, venu du Wi-Fi ou du relais Internet, si le code secret est le bon.
const { timingSafeEqual } = require("node:crypto");

function creerAcces({ magasin, code }) {
  const attendu = Buffer.from(code);
  const codeBon = (recu) => { const b = Buffer.from(String(recu ?? "")); return b.length === attendu.length && timingSafeEqual(b, attendu); };
  return function executer(recu, action) {
    if (!codeBon(recu)) return { statut: 403, donnees: { erreur: "Ce lien n'est plus valable : scannez à nouveau le QR code sur l'ordinateur." } };
    try {
      if (!action || typeof action !== "object") throw new Error("Action invalide.");
      magasin.agir(action);
      return { statut: 200, donnees: magasin.vue() };
    } catch (erreur) { return { statut: 400, donnees: { erreur: erreur.message } }; }
  };
}
module.exports = { creerAcces };
