// Relais Internet : fait passer les messages entre l'ordinateur du culte et les téléphones en 4G/5G. Il ne garde rien.
// Une salle par ordinateur, nommée d'après l'empreinte de son code secret ; le code lui-même est vérifié par l'ordinateur.
import { DurableObject } from "cloudflare:workers";

const MESSAGE_MAX = 100_000, TELEPHONES_MAX = 20;

export class Salle extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
  }
  fetch(requete) {
    const role = new URL(requete.url).searchParams.get("role") === "ordinateur" ? "ordinateur" : "telephone";
    if (role === "telephone" && this.ctx.getWebSockets("telephone").length >= TELEPHONES_MAX) return new Response("Trop de téléphones connectés.", { status: 429 });
    // Après une coupure, l'ancienne liaison de l'ordinateur peut sembler encore ouverte : la nouvelle la remplace.
    if (role === "ordinateur") for (const ancien of this.ctx.getWebSockets("ordinateur")) ancien.close(4000, "remplacé");
    const { 0: client, 1: serveur } = new WebSocketPair();
    this.ctx.acceptWebSocket(serveur, [role]);
    this.compter();
    return new Response(null, { status: 101, webSocket: client });
  }
  envoyer(role, message) {
    for (const ws of this.ctx.getWebSockets(role)) try { ws.send(message); } catch { /* déjà fermé */ }
  }
  compter(parti) {
    const telephones = this.ctx.getWebSockets("telephone").filter((ws) => ws !== parti).length;
    this.envoyer("ordinateur", JSON.stringify({ telephones }));
  }
  webSocketMessage(ws, message) {
    if (typeof message !== "string" || message.length > MESSAGE_MAX) return ws.close(1009, "message refusé");
    this.envoyer(this.ctx.getTags(ws).includes("ordinateur") ? "telephone" : "ordinateur", message);
  }
  webSocketClose(ws) { this.compter(ws); }
  webSocketError(ws) { this.compter(ws); }
}

export default {
  fetch(requete, env) {
    const salle = /^\/salle\/([0-9a-f]{64})$/.exec(new URL(requete.url).pathname)?.[1];
    if (!salle) return new Response("Page introuvable. Scannez le QR code affiché sur l'ordinateur.", { status: 404 });
    if (requete.headers.get("upgrade") !== "websocket") return new Response("Liaison attendue.", { status: 426 });
    return env.SALLES.get(env.SALLES.idFromName(salle)).fetch(requete);
  },
};
