# Timer Culte

Affiche le temps en cours du culte sur l'écran de retour, piloté depuis un téléphone, par le même Wi-Fi ou en 4G/5G.

- Lancer sans installer : `npm install`, puis `npm start`
- Tests : `npm test`
- Fabriquer l'application Mac : `npm run mac` (résultat dans `dist/`)
- Fabriquer l'installateur Windows : `npm run windows`. GitHub le fabrique et l'essaie aussi sur un vrai Windows à chaque envoi
  (onglet Actions, fichier « installateur-windows »).
- Mettre en ligne le relais 4G/5G : `npx wrangler@4 login` une fois, puis `npm run relais`. Écrire l'adresse obtenue
  (`https://timer-culte.….workers.dev`) dans `src/adresse-relais.json`, puis refaire l'application.
  À relancer si la page de la télécommande change.

## Installer sous Windows (10 ou 11, 64 bits)

1. Lancer `Timer-Culte-Installation-….exe`. Aucun droit d'administrateur n'est nécessaire.
2. Si Windows affiche « Windows a protégé votre ordinateur » : Informations complémentaires, puis Exécuter quand même
   (l'application n'est pas signée).
3. Si le pare-feu demande une autorisation : accepter pour utiliser « Même Wi-Fi ». En 4G/5G, on peut refuser.

Le déroulé et les réglages sont enregistrés dans le dossier de données de l'application (`Timer Culte`).
Conception et plan : dossier `docs/`.
