// Où afficher le timer. Règle : jamais sur un autre écran que celui choisi.
const PROPORTION = 0.58; // hauteur / largeur du timer
const borner = (v) => Math.min(1, Math.max(0, v));

const memoriser = ({ id, label, bounds }) => ({ id, label, largeur: bounds.width, hauteur: bounds.height });

function trouverEcran(ecrans, memoire) {
  if (!memoire) return ecrans.length === 1 ? ecrans[0] : null;
  const ressemble = (e) => e.label === memoire.label && e.bounds.width === memoire.largeur && e.bounds.height === memoire.hauteur;
  const parId = ecrans.find((e) => e.id === memoire.id);
  if (parId) return parId;
  const semblables = ecrans.filter(ressemble); // le numéro change parfois quand on rebranche
  return semblables.length === 1 ? semblables[0] : null;
}

/** Ce qui doit être affiché, d'après les écrans branchés et les réglages. */
function decider(ecrans, { afficher, mode, ecran, source }) {
  const rien = (alerte = "") => ({ timer: null, copie: null, alerte });
  if (!afficher) return rien();
  const cible = trouverEcran(ecrans, ecran);
  if (!cible) return rien(ecran ? `L'écran « ${ecran.label} » n'est plus branché : le timer est masqué.` : "Choisissez l'écran de retour pour afficher le timer.");
  if (mode !== "copie") return { timer: cible, copie: null, alerte: "" };
  const origine = source ? trouverEcran(ecrans, source) : null;
  const seul = (alerte) => ({ timer: cible, copie: null, alerte });
  if (!source) return seul("Choisissez l'écran à copier.");
  if (!origine) return seul(`L'écran à copier « ${source.label} » n'est plus branché.`);
  if (origine.id === cible.id) return seul("L'écran à copier doit être différent de l'écran de retour.");
  return { timer: cible, copie: { source: origine, cible }, alerte: "" };
}

/** position : 0 = bord gauche ou haut, 1 = bord droit ou bas. taille : part de la largeur de l'écran. */
function placerTimer({ bounds: b }, position, taille) {
  const width = Math.round(Math.min(b.width * taille, b.height / PROPORTION));
  const height = Math.min(b.height, Math.round(width * PROPORTION));
  return { x: b.x + Math.round(borner(position.x) * (b.width - width)), y: b.y + Math.round(borner(position.y) * (b.height - height)), width, height };
}

function positionRelative(cadre, { bounds: b }) {
  const part = (v, libre) => (libre > 0 ? borner(v / libre) : 0);
  return { x: part(cadre.x - b.x, b.width - cadre.width), y: part(cadre.y - b.y, b.height - cadre.height) };
}

module.exports = { memoriser, trouverEcran, decider, placerTimer, positionRelative };
