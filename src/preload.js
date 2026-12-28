const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("poste", {
  lire: () => ipcRenderer.invoke("poste:lire"),
  regler: (partiel) => ipcRenderer.invoke("poste:regler", partiel),
  surChangement: (fn) => ipcRenderer.on("poste:change", (_e, p) => fn(p)),
  surOpacite: (fn) => ipcRenderer.on("timer:opacite", (_e, o) => fn(o)),
  copieArretee: () => ipcRenderer.send("copie:arretee"),
});
