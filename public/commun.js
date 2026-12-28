"use strict";
// Partagé par tous les écrans : suivre l'état en direct et mettre en forme les temps.
const Timer = (() => {
  const MIN = 60_000, SILENCE_MS = 8000;
  const INTERNET = new URLSearchParams(location.search).has("internet"); // page ouverte en 4G/5G : tout passe par le relais

  function clock(ms) {
    const s = Math.ceil(ms / 1000), a = Math.abs(s), deux = (n) => String(n).padStart(2, "0");
    const h = Math.floor(a / 3600), m = Math.floor((a % 3600) / 60);
    return (s < 0 ? "\u2212" : "") + (h ? `${h}:${deux(m)}` : m) + ":" + deux(a % 60);
  }
  function duree(minutes) {
    const m = Math.abs(Math.round(minutes));
    return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")}`;
  }
  const heure = (ms) => new Date(ms).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
  const nom = (etape) => etape.titre || "Étape sans titre";
  function retard(ms) {
    const m = Math.round(ms / MIN);
    return m === 0 ? "À l'heure" : `${m > 0 ? "Retard" : "Avance"} : ${duree(m)}`;
  }
  function etat(vue, restantMs) {
    if (!vue.courant) return vue.termine ? "termine" : "attente";
    if (vue.enPause) return "pause";
    return Math.ceil(restantMs / 1000) < 0 ? "depasse" : restantMs <= MIN && vue.courant.alloueMs > MIN ? "fin" : "normal";
  }

  /** Liaison avec l'ordinateur par le relais Internet : reçoit l'état, envoie les appuis et attend leur réponse. */
  const relais = (() => {
    let ws = null, numero = 0;
    const attentes = new Map();
    async function ouvrir(recevoir) {
      const n = ++numero;
      ws?.close(); ws = null;
      const octets = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`timer-culte:${decodeURIComponent(location.hash.slice(1))}`));
      if (n !== numero) return; // une ouverture plus récente a pris la suite
      const salle = [...new Uint8Array(octets)].map((o) => o.toString(16).padStart(2, "0")).join("");
      const s = ws = new WebSocket(`${location.origin.replace(/^http/, "ws")}/salle/${salle}?role=telephone`);
      s.onmessage = (e) => { if (s !== ws) return; const m = JSON.parse(e.data); if (m.vue) recevoir(m.vue); else attentes.get(m.id)?.(m); };
    }
    const agir = (action, code) => new Promise((ok, ko) => {
      if (ws?.readyState !== 1) return ko();
      const id = crypto.randomUUID(), finir = (suite) => (m) => { clearTimeout(limite); attentes.delete(id); suite(m); };
      const limite = setTimeout(finir(ko), 5000);
      attentes.set(id, finir(ok));
      ws.send(JSON.stringify({ id, code, action }));
    });
    return { ouvrir, agir };
  })();

  /** Appelle dessiner(vue, restantMs, etat) en continu, et surConnexion(bool) quand la liaison change. */
  function suivre(dessiner, surConnexion = () => {}) {
    let source, vue, fin, cle, dernier = 0, connecte;
    const connexion = (ok) => { if (ok !== connecte) surConnexion(connecte = ok); };
    function recevoir(nouvelle) {
      const maintenant = performance.now();
      dernier = maintenant;
      connexion(true);
      const c = nouvelle.courant, nouvelleCle = c && !nouvelle.enPause ? `${c.id}/${c.alloueMs}` : null;
      const estimee = c ? maintenant + c.restantMs : 0;
      // Même décompte : on garde la mesure la moins retardée par le réseau, sinon les secondes sautilleraient.
      fin = nouvelleCle && nouvelleCle === cle && Math.abs(estimee - fin) < 500 ? Math.min(fin, estimee) : estimee;
      cle = nouvelleCle;
      vue = nouvelle;
      peindre();
    }
    function peindre() {
      if (!vue) return;
      const restantMs = !vue.courant ? null : vue.enPause ? vue.courant.restantMs : fin - performance.now();
      dessiner(vue, restantMs, etat(vue, restantMs));
    }
    function ouvrir() {
      source?.close();
      dernier = performance.now();
      if (INTERNET) return relais.ouvrir(recevoir);
      source = new EventSource("/evenements");
      source.onmessage = (e) => recevoir(JSON.parse(e.data));
    }
    setInterval(peindre, 200);
    setInterval(() => { if (INTERNET && document.hidden) return; if (performance.now() - dernier > SILENCE_MS) { connexion(false); ouvrir(); } }, 1000);
    // Au réveil du téléphone, la liaison est souvent morte sans le dire.
    document.addEventListener("visibilitychange", () => { if (!document.hidden) ouvrir(); });
    ouvrir();
    return recevoir;
  }

  async function parWifi(action, code) {
    const rep = await fetch("/action", { method: "POST", headers: { "x-code": code }, body: JSON.stringify(action), signal: AbortSignal.timeout(5000) });
    return { statut: rep.status, donnees: await rep.json() };
  }
  async function agir(action, code) {
    let rep;
    try { rep = await (INTERNET ? relais.agir : parWifi)(action, code); }
    catch { throw new Error(INTERNET ? "L'ordinateur ne répond pas. Vérifiez que le téléphone et l'ordinateur ont Internet." : "L'ordinateur ne répond pas. Vérifiez que le téléphone est sur le même Wi-Fi."); }
    if (rep.statut !== 200) throw new Error(rep.donnees.erreur);
    return rep.donnees;
  }

  /** « 5 » ou « 1,5 » tapé à la main, en minutes ; null si ce n'est pas un temps utilisable. */
  function lirePas(texte) {
    const n = Math.round(Number(String(texte).trim().replace(",", ".")) * 60) / 60;
    return n > 0 && n <= 120 ? n : null;
  }
  function texteDuPas(minutes) {
    const m = Math.floor(minutes + 1e-6), s = Math.round((minutes - m) * 60);
    return !m ? `${s} s` : s ? `${m} min ${s}` : `${m} min`;
  }

  /** Branche les boutons [data-action] ; un court verrou évite les doubles appuis. */
  function telecommande({ code, avant = async () => {}, surErreur }) {
    let vue = null, occupe = false;
    // Le temps de « + x » et « − x » se tape dans la case entre les deux boutons ; chaque appareil retient le sien.
    const champ = document.querySelector("[data-pas]"), enTexte = (n) => String(Math.round(n * 100) / 100).replace(".", ",");
    let pas = lirePas(localStorage.getItem("pas")) ?? 1;
    champ.value = enTexte(pas);
    champ.addEventListener("focus", () => champ.select());
    champ.addEventListener("input", () => { pas = lirePas(champ.value); if (pas) localStorage.setItem("pas", pas); actualiser(); });
    champ.addEventListener("keydown", (e) => { if (e.key === "Enter") champ.blur(); });
    champ.addEventListener("blur", () => { pas ??= lirePas(localStorage.getItem("pas")) ?? 1; champ.value = enTexte(pas); actualiser(); });
    const boutons = [...document.querySelectorAll("[data-action]")];
    const actualiser = () => {
      if (!vue) return;
      const actif = Boolean(vue.courant), dernier = actif && !vue.suivant;
      for (const b of boutons) {
        const a = b.dataset.action;
        if (a === "suivant") {
          b.hidden = vue.termine;
          b.textContent = !vue.demarre ? "Démarrer le culte" : dernier ? "Terminer le culte" : "Passer au suivant";
          b.disabled = occupe || !vue.etapes.length;
        } else if (a === "precedent") b.disabled = occupe || !(vue.termine || vue.etapes.findIndex((e) => e.statut === "encours") > 0);
        else if (a === "pause") { b.textContent = vue.enPause ? "Reprendre" : "Pause"; b.disabled = occupe || !actif; }
        else if (a === "ajouter") {
          b.textContent = `${b.dataset.sens === "1" ? "+" : "−"} ${pas ? texteDuPas(pas) : "…"}`;
          b.disabled = occupe || !actif || !pas;
        }
        else if (a === "recommencer") { b.hidden = !vue.demarre; b.disabled = occupe; }
      }
    };
    async function executer(action, verrou = 0) {
      occupe = true; actualiser();
      try { await avant(); recevoir?.(await agir(action, code)); surErreur(""); }
      catch (e) { surErreur(e.message); }
      setTimeout(() => { occupe = false; actualiser(); }, verrou);
    }
    for (const b of boutons) b.addEventListener("click", () => {
      const type = b.dataset.action, depuis = vue?.courant?.id ?? null;
      if (type === "recommencer" && !confirm("Remettre le timer à zéro pour tous les écrans ? Le déroulé est conservé.")) return;
      const action = type === "ajouter" ? { type, depuis, minutes: Number(b.dataset.sens) * pas }
        : type === "pause" ? { type: vue.enPause ? "reprendre" : "pause" }
        : type === "recommencer" ? { type } : { type, depuis };
      executer(action, type === "suivant" || type === "precedent" ? 700 : 0);
    });
    let recevoir;
    return { maj(v) { vue = v; actualiser(); }, relier(fn) { recevoir = fn; } };
  }
  return { clock, duree, heure, nom, retard, suivre, agir, telecommande, MIN, INTERNET };
})();
