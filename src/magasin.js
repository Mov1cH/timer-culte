// Garde l'état en mémoire et sur disque : l'application peut être relancée en plein culte.
const fs = require("node:fs");
const { nouvelEtat, directVide, verifierEtat, appliquer, vue } = require("./logique");

const DIRECT_PERIME_MS = 12 * 3_600_000;

/** Écrit à côté puis renomme : une coupure de courant ne laisse jamais un fichier à moitié écrit. */
function ecrireJson(chemin, donnees) {
  fs.writeFileSync(`${chemin}.tmp`, JSON.stringify(donnees, null, 2));
  for (let essai = 1; ; essai++) {
    try { return fs.renameSync(`${chemin}.tmp`, chemin); }
    catch (erreur) { // sous Windows, l'antivirus peut tenir le fichier un court instant
      if (essai === 5 || !["EPERM", "EACCES", "EBUSY"].includes(erreur.code)) throw erreur;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20);
    }
  }
}

function creerMagasin(chemin, horloge = Date.now) {
  const ecouteurs = new Set();
  let etat = nouvelEtat(), avertissement = "";

  if (fs.existsSync(chemin)) {
    try {
      etat = verifierEtat(JSON.parse(fs.readFileSync(chemin, "utf8")));
      if (etat.direct.demarreA !== null && horloge() - etat.direct.demarreA > DIRECT_PERIME_MS) etat = { ...etat, direct: directVide() };
    } catch {
      const copie = `${chemin}.abime-${horloge()}`;
      try { fs.renameSync(chemin, copie); } catch { /* fichier verrouillé : on repart quand même d'un déroulé vide */ }
      avertissement = `Le déroulé enregistré était illisible. L'ancien fichier est gardé ici : ${copie}`;
    }
  }

  return {
    get avertissement() { return avertissement; },
    vue: () => vue(etat, horloge()),
    surChangement(fn) { ecouteurs.add(fn); return () => ecouteurs.delete(fn); },
    agir(action) {
      etat = appliquer(etat, action, horloge());
      try {
        ecrireJson(chemin, etat);
        if (avertissement.startsWith("Enregistrement")) avertissement = "";
      } catch (erreur) {
        avertissement = `Enregistrement impossible (${erreur.code ?? erreur.message}). Le timer continue, mais ne fermez pas l'application.`;
      }
      ecouteurs.forEach((fn) => fn());
    },
  };
}

module.exports = { creerMagasin, ecrireJson };
