// Application de bureau : fenêtre de régie, timer au premier plan, copie de la projection.
const { app, BrowserWindow, desktopCapturer, dialog, ipcMain, powerSaveBlocker, screen, session, systemPreferences } = require("electron");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { randomBytes } = require("node:crypto");
const { renderSVG } = require("uqr");
const { creerMagasin, ecrireJson } = require("./magasin");
const { creerServeur } = require("./serveur");
const { adressesLocales } = require("./reseau");
const { creerRelais } = require("./relais");
const { memoriser, trouverEcran, decider, placerTimer, positionRelative } = require("./ecrans");

const MAC = process.platform === "darwin";
const PORT = 4747;
const RELAIS = process.env.TIMER_RELAIS ?? require("./adresse-relais.json").adresse; // vide : pas de commande en 4G/5G
if (process.env.TIMER_DONNEES) app.setPath("userData", process.env.TIMER_DONNEES); // essais sans toucher aux vraies données
if (!app.requestSingleInstanceLock()) app.quit();
else app.whenReady().then(demarrer).catch((e) => { dialog.showErrorBox("Timer Culte ne peut pas démarrer", e.message); app.exit(1); });

async function demarrer() {
  const dossier = app.getPath("userData");
  const fichierReglages = path.join(dossier, "reglages.json");
  const reglages = { afficher: false, mode: "flottant", ecran: null, source: null, taille: 0.28, opacite: 1, position: { x: 0.02, y: 0.03 }, code: "", port: PORT };
  try { Object.assign(reglages, JSON.parse(fs.readFileSync(fichierReglages, "utf8"))); } catch { /* premier lancement */ }
  reglages.code ||= randomBytes(9).toString("base64url");

  const magasin = creerMagasin(path.join(dossier, "deroule.json"));
  const serveur = creerServeur({ magasin, code: reglages.code });
  const port = reglages.port = await serveur.ecouter(reglages.port);
  const sauver = () => { try { ecrireJson(fichierReglages, reglages); } catch { /* disque plein : les réglages valent pour cette séance */ } };
  sauver();

  const base = `http://127.0.0.1:${port}`;
  const webPreferences = { preload: path.join(__dirname, "preload.js"), backgroundThrottling: false };
  let timer = null, copie = null, alerteCopie = "", decision = { timer: null, copie: null, alerte: "" };

  // --- Régie ---
  const regie = new BrowserWindow({ width: 1200, height: 860, minWidth: 940, minHeight: 600, title: "Timer Culte", backgroundColor: "#f2f5f8", webPreferences });
  if (!MAC) regie.removeMenu(); // sinon Alt fait apparaître un menu en anglais, et Ctrl+W ferme le timer
  regie.loadURL(`${base}/regie`);
  regie.on("close", (e) => {
    const v = magasin.vue();
    if (!v.demarre || v.termine) return;
    const choix = dialog.showMessageBoxSync(regie, { type: "warning", buttons: ["Continuer le culte", "Quitter"], defaultId: 0, cancelId: 0, message: "Le timer est en cours.", detail: "Si vous quittez, il disparaît de l'écran de retour et le téléphone ne répond plus. Il reprendra si vous rouvrez l'application." });
    if (choix === 0) e.preventDefault();
  });
  regie.on("closed", () => app.quit());
  app.on("second-instance", () => { if (regie.isMinimized()) regie.restore(); regie.focus(); });

  // --- Timer et copie : toujours devant, y compris devant un plein écran ---
  function fenetreDevant(options, niveau) {
    const f = new BrowserWindow({ show: false, paintWhenInitiallyHidden: true, frame: false, resizable: false, maximizable: false, fullscreenable: false, minimizable: false, hasShadow: false, skipTaskbar: true, enableLargerThanScreen: true, ...(MAC ? { type: "panel" } : { focusable: false }), ...options, webPreferences });
    f.setAlwaysOnTop(true, "screen-saver", niveau);
    if (MAC) f.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true, skipTransformProcessType: true });
    return f;
  }

  /** D'un écran à l'autre, Windows applique parfois l'échelle de l'ancien écran : on redemande la bonne taille. */
  function cadrer(f, cadre) {
    f.setBounds(cadre);
    const reel = f.getBounds();
    if (Object.keys(cadre).some((c) => Math.abs(cadre[c] - reel[c]) > 1)) f.setBounds(cadre);
  }
  // Certains logiciels de projection se mettent eux aussi « toujours devant » sous Windows : le timer repasse au-dessus.
  if (!MAC) setInterval(() => { if (timer?.isVisible()) timer.moveTop(); }, 1000);

  const envoyerOpacite = () => timer?.webContents.send("timer:opacite", reglages.opacite);

  function appliquer() {
    const ecrans = screen.getAllDisplays();
    const ancienneCopie = decision.copie;
    decision = decider(ecrans, reglages);

    if (!decision.timer) timer?.hide();
    else {
      if (!timer) {
        timer = fenetreDevant({ transparent: true, title: "Timer" }, 1);
        let attente;
        timer.on("move", () => { clearTimeout(attente); attente = setTimeout(retenirPosition, 250); });
        timer.webContents.on("did-finish-load", envoyerOpacite);
        timer.loadURL(`${base}/affichage?flottant`);
      }
      cadrer(timer, placerTimer(decision.timer, reglages.position, reglages.taille));
      if (!timer.isVisible()) timer.showInactive();
    }

    if (!decision.copie) { copie?.destroy(); copie = null; alerteCopie = ""; }
    else {
      const memeSource = copie && ancienneCopie?.source.id === decision.copie.source.id;
      if (!copie) copie = fenetreDevant({ backgroundColor: "#000", title: "Copie de la projection" }, 0);
      cadrer(copie, decision.copie.cible.bounds);
      if (!memeSource) lancerCopie(copie);
    }
    prevenir();
  }

  function retenirPosition() {
    // Écran débranché : le système déplace la fenêtre, ce n'est pas un choix de l'utilisateur.
    if (!timer?.isVisible() || decider(screen.getAllDisplays(), reglages).timer?.id !== decision.timer?.id) return;
    reglages.position = positionRelative(timer.getBounds(), decision.timer);
    sauver();
    const voulu = placerTimer(decision.timer, reglages.position, reglages.taille), reel = timer.getBounds();
    if (Object.keys(voulu).some((c) => Math.abs(voulu[c] - reel[c]) > 1)) timer.setBounds(voulu); // glissé hors de son écran
  }

  async function lancerCopie(fenetre) {
    await fenetre.loadURL(`${base}/copie`).catch(() => {});
    const motif = fenetre.isDestroyed() ? "" : await fenetre.webContents.executeJavaScript("demarrer()", true).catch((e) => e.message);
    if (fenetre !== copie) return;
    const refuse = MAC && systemPreferences.getMediaAccessStatus("screen") !== "granted";
    alerteCopie = !motif ? "" : refuse
      ? "macOS bloque la copie. Autorisez Timer Culte dans Réglages Système > Confidentialité et sécurité > Enregistrement de l'écran, puis relancez l'application."
      : `La copie de la projection n'a pas démarré (${motif}).`;
    // Sans image, mieux vaut laisser voir ce qui est déjà sur l'écran qu'un écran noir.
    if (motif) fenetre.hide(); else { fenetre.showInactive(); timer?.moveTop(); }
    prevenir();
  }
  session.defaultSession.setDisplayMediaRequestHandler(async (_demande, repondre) => {
    try {
      const sources = await desktopCapturer.getSources({ types: ["screen"], thumbnailSize: { width: 0, height: 0 } });
      const video = sources.find((s) => s.display_id === String(decision.copie?.source.id));
      repondre(video ? { video } : {});
    } catch { repondre({}); }
  });
  let relance;
  ipcMain.on("copie:arretee", () => { clearTimeout(relance); relance = setTimeout(() => copie && lancerCopie(copie), 1000); });

  for (const evenement of ["display-added", "display-removed", "display-metrics-changed"]) screen.on(evenement, appliquer);

  // --- Échanges avec la régie ---
  const liens = () => adressesLocales(os.networkInterfaces()).map((ip) => {
    const url = `http://${ip}:${port}/telecommande#${reglages.code}`;
    return { ip, url, qr: renderSVG(url, { border: 1 }) };
  });
  const relais = RELAIS ? creerRelais({ adresse: RELAIS, code: reglages.code, magasin, surEtat: () => prevenir() }) : null;
  const qrInternet = relais && renderSVG(relais.lien, { border: 1 });
  function poste() {
    const ecrans = screen.getAllDisplays(), principal = screen.getPrimaryDisplay().id;
    return {
      code: reglages.code, liens: liens(), internet: relais && { url: relais.lien, qr: qrInternet, connecte: relais.connecte() }, alerte: alerteCopie || decision.alerte, avertissement: magasin.avertissement,
      ecrans: ecrans.map((e, i) => ({ id: e.id, nom: e.label || `Écran ${i + 1}`, largeur: e.bounds.width, hauteur: e.bounds.height, principal: e.id === principal })),
      ecranActif: trouverEcran(ecrans, reglages.ecran)?.id, sourceActive: reglages.source && trouverEcran(ecrans, reglages.source)?.id,
      reglages: { afficher: reglages.afficher, mode: reglages.mode, ecran: reglages.ecran, source: reglages.source, taille: reglages.taille, opacite: reglages.opacite },
    };
  }
  let dernierEnvoi = "";
  function prevenir() {
    if (regie.isDestroyed()) return;
    const p = poste(), texte = JSON.stringify(p);
    if (texte !== dernierEnvoi) { dernierEnvoi = texte; regie.webContents.send("poste:change", p); }
  }
  ipcMain.handle("poste:lire", poste);
  ipcMain.handle("poste:regler", (_e, r) => {
    const ecran = (id) => { const e = screen.getAllDisplays().find((x) => x.id === id); return e && memoriser(e); };
    if (typeof r.afficher === "boolean") reglages.afficher = r.afficher;
    if (["flottant", "copie"].includes(r.mode)) reglages.mode = r.mode;
    if (r.ecranId !== undefined) reglages.ecran = ecran(r.ecranId) ?? reglages.ecran;
    if (r.sourceId !== undefined) reglages.source = ecran(r.sourceId) ?? reglages.source;
    if (Number.isFinite(r.taille)) reglages.taille = Math.min(0.6, Math.max(0.15, r.taille));
    if (Number.isFinite(r.opacite)) { reglages.opacite = Math.min(1, Math.max(0.1, r.opacite)); envoyerOpacite(); }
    if (Number.isFinite(r.position?.x) && Number.isFinite(r.position?.y)) reglages.position = r.position;
    // L'écran unique convient d'office, mais on le retient : brancher un vidéoprojecteur ne doit rien déplacer.
    if (reglages.afficher && !reglages.ecran) { const seul = trouverEcran(screen.getAllDisplays(), null); if (seul) reglages.ecran = memoriser(seul); }
    sauver(); appliquer();
    return poste();
  });
  setInterval(prevenir, 5000); // changement de Wi-Fi

  // L'ordinateur ne se met pas en veille pendant le culte.
  let veille = null;
  const surveiller = () => {
    const v = magasin.vue(), actif = v.demarre && !v.termine;
    if (actif && veille === null) veille = powerSaveBlocker.start("prevent-display-sleep");
    if (!actif && veille !== null) { powerSaveBlocker.stop(veille); veille = null; }
  };
  magasin.surChangement(surveiller);
  surveiller();
  appliquer();
}
