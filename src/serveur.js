// Petit serveur local : sert les pages aux écrans du même Wi-Fi et reçoit les appuis de la télécommande.
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { creerAcces } = require("./acces");

const PUBLIC = path.join(__dirname, "..", "public");
const html = "text/html; charset=utf-8";
const FICHIERS = { // liste fermée : rien d'autre du disque n'est accessible
  "/telecommande": ["telecommande.html", html],
  "/affichage": ["affichage.html", html],
  "/regie": ["regie.html", html],
  "/regie.js": ["regie.js", "text/javascript; charset=utf-8"],
  "/copie": ["copie.html", html],
  "/commun.js": ["commun.js", "text/javascript; charset=utf-8"],
  "/commun.css": ["commun.css", "text/css; charset=utf-8"],
  "/archivo.woff2": ["archivo.woff2", "font/woff2"],
};
const RAPPEL_MS = 3000; // les écrans savent ainsi en quelques secondes si la connexion est perdue
const CORPS_MAX = 100_000;

function creerServeur({ magasin, code }) {
  const clients = new Set();
  const executer = creerAcces({ magasin, code });
  const envoyer = (rep) => rep.write(`data: ${JSON.stringify(magasin.vue())}\n\n`);
  const diffuser = () => clients.forEach(envoyer);
  const json = (rep, statut, donnees) => rep.writeHead(statut, { "content-type": "application/json", "cache-control": "no-store" }).end(JSON.stringify(donnees));

  function recevoirAction(req, rep) {
    let corps = "", trop = false;
    req.setEncoding("utf8");
    req.on("data", (bout) => {
      if (trop) return;
      corps += bout;
      if (corps.length > CORPS_MAX) { trop = true; json(rep, 413, { erreur: "Envoi trop volumineux." }); }
    });
    req.on("end", () => {
      if (trop) return;
      let action;
      try { action = JSON.parse(corps); } catch { return json(rep, 400, { erreur: "Envoi illisible." }); }
      const { statut, donnees } = executer(req.headers["x-code"], action);
      json(rep, statut, donnees);
    });
  }

  const serveur = http.createServer((req, rep) => {
    const chemin = req.url.split("?")[0];
    if (req.method === "POST" && chemin === "/action") return recevoirAction(req, rep);
    if (req.method !== "GET") return json(rep, 405, { erreur: "Méthode refusée." });
    if (chemin === "/evenements") {
      rep.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-store", connection: "keep-alive" });
      clients.add(rep);
      rep.on("close", () => clients.delete(rep));
      return envoyer(rep);
    }
    if (chemin === "/") return rep.writeHead(302, { location: "/affichage" }).end();
    const fichier = Object.hasOwn(FICHIERS, chemin) && FICHIERS[chemin];
    if (!fichier) return json(rep, 404, { erreur: "Page introuvable." });
    fs.readFile(path.join(PUBLIC, fichier[0]), (erreur, contenu) => {
      if (erreur) return json(rep, 404, { erreur: "Page introuvable." });
      rep.writeHead(200, { "content-type": fichier[1], "cache-control": "no-cache" }).end(contenu);
    });
  });

  const arreterEcoute = magasin.surChangement(diffuser);
  const rappel = setInterval(diffuser, RAPPEL_MS);
  const essayer = (port) => new Promise((ok, ko) => {
    serveur.once("error", ko);
    serveur.listen(port, "0.0.0.0", () => { serveur.off("error", ko); ok(serveur.address().port); });
  });

  return {
    /** Garde le même port d'un dimanche à l'autre si possible ; sinon en prend un libre. */
    ecouter: (port) => essayer(port).catch((e) => { if (e.code === "EADDRINUSE" || e.code === "EACCES") return essayer(0); throw e; }),
    fermer() { arreterEcoute(); clearInterval(rappel); serveur.close(); serveur.closeAllConnections(); },
  };
}

module.exports = { creerServeur };
