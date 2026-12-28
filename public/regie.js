"use strict";
const $ = (id) => document.getElementById(id);
const icone = (d) => { const s = document.createElementNS("http://www.w3.org/2000/svg", "svg"); s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("aria-hidden", "true"); const p = document.createElementNS(s.namespaceURI, "path"); p.setAttribute("d", d); s.append(p); return s; };
const HAUT = "M12 19V5M5 12l7-7 7 7", BAS = "M12 5v14M5 12l7 7 7-7", CROIX = "M6 6l12 12M18 6L6 18";

let code = "", etapes = [], charge = false, minuterie = null, vueActuelle = null;
const erreur = (m) => { $("erreur").textContent = m; $("erreur").hidden = !m; };

// --- Déroulé : cette fenêtre est la seule à le modifier, elle garde donc sa copie et l'enregistre toute seule. ---
async function enregistrer() {
  if (!minuterie) return;
  clearTimeout(minuterie); minuterie = null;
  const v = await Timer.agir({ type: "deroule", nom: $("nom").value, heureDebut: $("heure").value, etapes }, code);
  erreur(""); recevoir(v);
}
function modifie() {
  clearTimeout(minuterie);
  minuterie = setTimeout(() => enregistrer().catch((e) => { erreur(e.message); recharger(); }), 350);
  resumer();
}
function recharger() { // le serveur a refusé : on revient à ce qui est réellement enregistré
  if (!vueActuelle) return;
  $("nom").value = vueActuelle.nom; $("heure").value = vueActuelle.heureDebut;
  etapes = vueActuelle.etapes.map(({ id, titre, personne, duree }) => ({ id, titre, personne, duree }));
  dessinerEtapes();
}
function resumer() {
  const total = etapes.reduce((s, e) => s + e.duree, 0);
  if (!etapes.length) return $("resume").textContent = "Ajoutez chaque temps du culte avec sa durée, par exemple Louange, 20 min.";
  let texte = `${etapes.length} étape${etapes.length > 1 ? "s" : ""}, ${Timer.duree(total)} au total`;
  if ($("heure").value) { const [h, m] = $("heure").value.split(":").map(Number); texte += `, fin prévue à ${Timer.heure(new Date(2000, 0, 1, h, m + total))}`; }
  $("resume").textContent = texte + ".";
}
function champ(etape, cle, libelle, options = {}) {
  const i = Object.assign(document.createElement("input"), { value: etape[cle], maxLength: 80, ...options });
  i.setAttribute("aria-label", libelle);
  i.addEventListener("input", () => { etape[cle] = cle === "duree" ? Math.min(600, Math.max(0, i.valueAsNumber || 0)) : i.value; modifie(); });
  i.addEventListener("keydown", (e) => { if (e.key === "Enter") champSuivant(i); });
  return i;
}
/** Entrée valide la saisie et descend d'une ligne ; elle n'ajoute jamais d'étape, pour éviter les ajouts involontaires en plein culte. */
function champSuivant(champ) {
  const ligne = champ.closest(".ligne"), rang = [...ligne.querySelectorAll("input")].indexOf(champ);
  const dessous = ligne.nextElementSibling?.querySelectorAll("input")[rang];
  if (dessous) dessous.focus(); else champ.blur();
}
function dessinerEtapes() {
  $("titres").hidden = !etapes.length;
  $("etapes").replaceChildren(...etapes.map((etape, i) => {
    const ligne = Object.assign(document.createElement("div"), { className: "ligne" });
    ligne.dataset.id = etape.id;
    const minutes = Object.assign(document.createElement("div"), { className: "minutes" });
    const duree = champ(etape, "duree", "Durée en minutes", { type: "number", min: 0, max: 600, step: "any" });
    duree.addEventListener("focus", () => duree.select());
    minutes.append(duree);
    const outils = Object.assign(document.createElement("div"), { className: "outils" });
    const outil = (libelle, d, desactive, action) => { const b = Object.assign(document.createElement("button"), { title: libelle, disabled: desactive, onclick: action }); b.setAttribute("aria-label", `${libelle} : ${Timer.nom(etape)}`); b.append(icone(d)); return b; };
    const deplacer = (de) => () => { etapes.splice(i + de, 0, etapes.splice(i, 1)[0]); dessinerEtapes(); modifie(); };
    outils.append(outil("Monter", HAUT, i === 0, deplacer(-1)), outil("Descendre", BAS, i === etapes.length - 1, deplacer(1)),
      outil("Supprimer", CROIX, false, () => { etapes.splice(i, 1); dessinerEtapes(); modifie(); }));
    ligne.append(champ(etape, "titre", "Nom du temps", { placeholder: "Nom du temps" }), champ(etape, "personne", "Responsable"), minutes, outils);
    return ligne;
  }));
  marquer(); resumer();
}
function marquer() {
  const statuts = new Map(vueActuelle?.etapes.map((e) => [e.id, e.statut]));
  const demarre = vueActuelle?.demarre;
  for (const l of $("etapes").children) l.dataset.statut = demarre ? statuts.get(l.dataset.id) ?? "avenir" : "avenir";
}
function ajouter() {
  etapes.push({ id: crypto.randomUUID(), titre: "", personne: "", duree: 5 });
  dessinerEtapes(); modifie();
  $("etapes").lastElementChild.querySelector("input").focus();
}
$("ajouter").onclick = ajouter;
$("nom").oninput = $("heure").oninput = modifie;

// --- Direct ---
let commande, recevoir = () => {};
function dessinerDirect(vue, restantMs, etat) {
  if (vue !== vueActuelle) {
    vueActuelle = vue;
    commande.maj(vue);
    if (!charge) { charge = true; recharger(); }
    marquer();
    $("frise").replaceChildren(...vue.etapes.map((e) => { const s = document.createElement("span"); s.style.flexGrow = e.duree || 0.5; s.className = vue.demarre ? e.statut : ""; return s; }));
  }
  document.querySelector(".direct").dataset.etat = etat;
  const texte = etat === "attente" ? "Prêt" : etat === "termine" ? "Terminé" : Timer.clock(restantMs);
  $("titre").textContent = vue.courant ? Timer.nom(vue.courant) : vue.nom || "Culte";
  $("temps").textContent = texte;
  $("temps").className = `temps ${vue.courant ? (texte.length > 6 ? "long" : "") : "mot"}`;
  $("suite").textContent = vue.enPause ? "En pause" : vue.suivant ? `Ensuite : ${Timer.nom(vue.suivant)}` : vue.courant ? "Dernier temps" : "";
  $("retard").textContent = vue.retardMs === null ? "" : Timer.retard(vue.retardMs);
  $("fin").textContent = vue.finEstimee === null || vue.termine ? "" : `Fin vers ${Timer.heure(vue.finEstimee)}`;
}

// --- Ce poste : écrans, réseau, QR code ---
let adresse = null, dernierPoste, acces = localStorage.getItem("acces") ?? "internet";
function options(select, liste, valeur, vide) {
  const elements = liste.map(([v, t]) => new Option(t, v, false, v === valeur));
  if (!liste.some(([v]) => v === valeur)) elements.unshift(Object.assign(new Option(vide, "", true, true), { disabled: true }));
  select.replaceChildren(...elements);
}
function dessinerPoste(p) {
  dernierPoste = p;
  const { reglages: r } = p;
  const ecrans = p.ecrans.map((e) => {
    const homonyme = p.ecrans.filter((x) => x.nom === e.nom).length > 1; // la taille ne sert qu'à distinguer deux écrans de même nom
    return [String(e.id), e.nom + (homonyme ? `, ${e.largeur} × ${e.hauteur}` : "") + (e.principal ? " (principal)" : "")];
  });
  options($("ecran"), ecrans, String(p.ecranActif ?? ""), r.ecran ? `${r.ecran.label} (débranché)` : "Choisir un écran");
  options($("source"), ecrans, String(p.sourceActive ?? ""), r.source ? `${r.source.label} (débranché)` : "Choisir un écran");
  $("mode").value = r.mode;
  $("zone-source").hidden = r.mode !== "copie";
  if (document.activeElement !== $("taille")) $("taille").value = r.taille;
  if (document.activeElement !== $("opacite")) $("opacite").value = r.opacite;
  $("opacite-valeur").textContent = `${Math.round(r.opacite * 100)} %`;
  $("afficher").textContent = r.afficher ? "Masquer le timer" : "Afficher le timer";
  $("alerte").textContent = p.alerte; $("alerte").hidden = !p.alerte;
  if (p.avertissement) erreur(p.avertissement);

  if (!p.liens.some((l) => l.ip === adresse)) adresse = p.liens[0]?.ip ?? null;
  const parInternet = Boolean(p.internet) && acces === "internet";
  const lien = parInternet ? p.internet : p.liens.find((l) => l.ip === adresse);
  $("zone-acces").hidden = !p.internet;
  for (const c of document.getElementsByName("acces")) c.checked = c.value === (parInternet ? "internet" : "wifi");
  $("sans-relais").hidden = !parInternet || p.internet.connecte;
  $("consigne").textContent = parInternet ? "Scannez ce code avec l'appareil photo. Le téléphone peut rester en 4G ou 5G ; cet ordinateur doit avoir Internet."
    : "Scannez ce code avec l'appareil photo. Le téléphone doit être sur le même Wi-Fi que cet ordinateur.";
  $("zone-qr").hidden = $("adresse").hidden = !lien;
  $("tablette").hidden = !lien || parInternet;
  $("sans-reseau").hidden = Boolean(lien);
  $("zone-reseau").hidden = parInternet || p.liens.length < 2;
  options($("reseau"), p.liens.map((l) => [l.ip, l.ip]), adresse, "");
  if (lien) { $("qr").src = `data:image/svg+xml,${encodeURIComponent(lien.qr)}`; $("adresse").textContent = lien.url; $("adresse-tablette").textContent = new URL(lien.url).host; }
}
const regler = (r) => window.poste.regler(r).then(dessinerPoste);
$("afficher").onclick = () => regler({ afficher: !dernierPoste.reglages.afficher });
$("ecran").onchange = (e) => regler({ ecranId: Number(e.target.value) });
$("source").onchange = (e) => regler({ sourceId: Number(e.target.value) });
$("mode").onchange = (e) => regler({ mode: e.target.value });
$("taille").oninput = (e) => regler({ taille: e.target.valueAsNumber });
$("opacite").oninput = (e) => regler({ opacite: e.target.valueAsNumber });
for (const c of document.getElementsByName("acces")) c.onchange = () => { localStorage.setItem("acces", acces = c.value); dessinerPoste(dernierPoste); };
$("reseau").onchange = (e) => { adresse = e.target.value; dessinerPoste(dernierPoste); };
for (const b of document.querySelectorAll("[data-coin]")) b.onclick = () => { const [x, y] = b.dataset.coin.split(",").map(Number); regler({ position: { x, y } }); };

(async () => {
  const p = await window.poste.lire();
  code = p.code;
  commande = Timer.telecommande({ code, avant: enregistrer, surErreur: erreur });
  recevoir = Timer.suivre(dessinerDirect);
  commande.relier(recevoir);
  dessinerPoste(p);
  window.poste.surChangement(dessinerPoste);
})();
