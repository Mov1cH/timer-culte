// Logique du timer : fonctions pures, sans disque, réseau ni fenêtre.
const MIN = 60_000;
const ESSAI_MS = 3 * 60 * MIN; // au-delà, l'heure prévue ne concerne pas ce lancement (essai en semaine)

const directVide = () => ({ courant: null, demarreA: null, termineA: null, pauseDepuis: null, reel: {} });
const nouvelEtat = () => ({ nom: "", heureDebut: "", etapes: [], direct: directVide() });

function nettoyerDeroule({ nom, heureDebut, etapes }) {
  if (!Array.isArray(etapes) || etapes.length > 100) throw new Error("Déroulé invalide.");
  const heure = heureDebut || "";
  if (heure && !/^([01]\d|2[0-3]):[0-5]\d$/.test(heure)) throw new Error("Heure de début invalide.");
  const texte = (v, max) => (typeof v === "string" ? v : "").trim().slice(0, max);
  const vus = new Set();
  return {
    nom: texte(nom, 80),
    heureDebut: heure,
    etapes: etapes.map((e) => {
      const id = texte(e?.id, 40);
      if (!id || vus.has(id)) throw new Error("Étape sans identifiant ou en double.");
      vus.add(id);
      if (typeof e.duree !== "number" || !(e.duree >= 0 && e.duree <= 600)) throw new Error("La durée doit être entre 0 et 600 minutes.");
      return { id, titre: texte(e.titre, 80), personne: texte(e.personne, 80), duree: e.duree };
    }),
  };
}

/** Vérifie un état relu du disque ; lève une erreur s'il est inutilisable. */
function verifierEtat(brut) {
  const etat = { ...nettoyerDeroule(brut), direct: { ...directVide(), ...brut.direct } };
  const { courant, demarreA, termineA, pauseDepuis, reel } = etat.direct;
  const heureOuVide = (v) => v === null || Number.isFinite(v);
  const reelOk = reel && Object.values(reel).every((r) => Number.isFinite(r.debut) && Number.isFinite(r.pauseMs) && Number.isFinite(r.ajoutMs));
  const courantOk = courant === null || (demarreA !== null && reel?.[courant] && etat.etapes.some((e) => e.id === courant));
  if (!reelOk || !courantOk || ![demarreA, termineA, pauseDepuis].every(heureOuVide)) throw new Error("Direct invalide.");
  return etat;
}

const allouee = (etape, reel) => Math.max(0, etape.duree * MIN + (reel?.ajoutMs ?? 0));

function restant(etape, reel, pauseDepuis, maintenant) {
  return allouee(etape, reel) - ((pauseDepuis ?? maintenant) - reel.debut - reel.pauseMs);
}

function appliquer(etat, action, maintenant) {
  const d = etat.direct;
  const index = etat.etapes.findIndex((e) => e.id === d.courant);
  const direct = (changement) => ({ ...etat, direct: { ...d, ...changement } });
  // L'appui vient d'un écran qui voyait une autre étape : un autre appui est passé avant, on l'ignore.
  const perime = "depuis" in action && (action.depuis ?? null) !== d.courant;

  switch (action.type) {
    case "deroule": {
      const deroule = nettoyerDeroule(action);
      if (d.courant && !deroule.etapes.some((e) => e.id === d.courant)) throw new Error("Cette étape est en cours : passez à la suivante avant de la supprimer.");
      return { ...deroule, direct: d };
    }
    case "suivant": {
      if (!etat.etapes.length) throw new Error("Ajoutez une étape au déroulé avant de démarrer.");
      if (perime || d.termineA !== null) return etat;
      const reel = { ...d.reel };
      if (index >= 0) reel[d.courant] = { ...reel[d.courant], fin: maintenant };
      const prochaine = etat.etapes[index + 1];
      if (prochaine) reel[prochaine.id] = { debut: maintenant, fin: null, pauseMs: 0, ajoutMs: 0 };
      return direct({ reel, courant: prochaine?.id ?? null, demarreA: d.demarreA ?? maintenant, termineA: prochaine ? null : maintenant, pauseDepuis: null });
    }
    case "precedent": {
      if (perime || d.demarreA === null) return etat;
      const cible = etat.etapes[(d.termineA !== null ? etat.etapes.length : index) - 1];
      if (!cible) return etat;
      const reel = { ...d.reel };
      if (d.courant) delete reel[d.courant];
      reel[cible.id] = { debut: maintenant, pauseMs: 0, ajoutMs: 0, ...reel[cible.id], fin: null };
      return direct({ reel, courant: cible.id, termineA: null, pauseDepuis: null });
    }
    case "pause":
      return index < 0 || d.pauseDepuis !== null ? etat : direct({ pauseDepuis: maintenant });
    case "reprendre": {
      if (index < 0 || d.pauseDepuis === null) return etat;
      const r = d.reel[d.courant];
      return direct({ pauseDepuis: null, reel: { ...d.reel, [d.courant]: { ...r, pauseMs: r.pauseMs + maintenant - d.pauseDepuis } } });
    }
    case "ajouter": {
      if (typeof action.minutes !== "number" || !(Math.abs(action.minutes) <= 120)) throw new Error("Le temps ajouté ou retiré ne peut pas dépasser 120 minutes.");
      if (perime || index < 0) return etat;
      const r = d.reel[d.courant];
      const ajoutMs = Math.max(-etat.etapes[index].duree * MIN, r.ajoutMs + Math.round(action.minutes * MIN));
      return direct({ reel: { ...d.reel, [d.courant]: { ...r, ajoutMs } } });
    }
    case "recommencer":
      return { ...etat, direct: directVide() };
    default:
      throw new Error("Action inconnue.");
  }
}

function departPrevu(etat) {
  const { demarreA } = etat.direct;
  if (!etat.heureDebut) return demarreA;
  const prevu = new Date(demarreA);
  prevu.setHours(+etat.heureDebut.slice(0, 2), +etat.heureDebut.slice(3), 0, 0);
  return Math.abs(prevu - demarreA) <= ESSAI_MS ? prevu.getTime() : demarreA;
}

/** Ce que voient les écrans. Le retard est l'écart entre la fin estimée et la fin prévue. */
function vue(etat, maintenant) {
  const d = etat.direct;
  const index = etat.etapes.findIndex((e) => e.id === d.courant);
  const demarre = d.demarreA !== null, termine = d.termineA !== null;
  const etape = etat.etapes[index];
  const suivante = termine ? undefined : etat.etapes[index + 1]; // index -1 avant le départ : la première
  const total = (liste) => liste.reduce((s, e) => s + e.duree * MIN, 0);

  let courant = null, finEstimee = null;
  if (etape) {
    const reel = d.reel[etape.id];
    const restantMs = restant(etape, reel, d.pauseDepuis, maintenant);
    courant = { id: etape.id, titre: etape.titre, personne: etape.personne, restantMs, alloueMs: allouee(etape, reel), ajoutMs: reel.ajoutMs };
    finEstimee = maintenant + Math.max(0, restantMs) + total(etat.etapes.slice(index + 1));
  } else if (termine) finEstimee = d.termineA;

  return {
    maintenant, nom: etat.nom, heureDebut: etat.heureDebut, demarre, termine, enPause: d.pauseDepuis !== null,
    courant, suivant: suivante ? { ...suivante } : null, finEstimee,
    retardMs: finEstimee === null ? null : finEstimee - (departPrevu(etat) + total(etat.etapes)),
    etapes: etat.etapes.map((e, i) => ({ ...e, statut: termine || i < index ? "passe" : i === index ? "encours" : "avenir" })),
  };
}

module.exports = { nouvelEtat, directVide, verifierEtat, appliquer, vue };
