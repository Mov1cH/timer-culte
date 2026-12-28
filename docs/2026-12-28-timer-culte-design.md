# Timer de culte : conception (validée le 28/12/2026)

## But
Pendant le culte, la personne sur scène (louange, prédication, annonces…) voit sur l'écran de retour le temps en cours,
le temps restant et le prochain temps. La coordination pilote depuis son téléphone. L'assemblée ne voit pas le timer.

## Décidé par Morel
- Outil neuf, sans lien avec Planning EJP ni gestion-eglise.
- Le déroulé se saisit dans l'outil.
- Rien n'avance tout seul : à zéro, le temps devient négatif. Seule la coordination passe au suivant.
- La coordination peut ajouter ou retirer du temps depuis un téléphone.
- Le timer se déplace, reste au premier plan et n'apparaît que sur l'écran de retour, pas sur le vidéoprojecteur.
- Mac d'abord, puis Windows (les PC de l'église).

## Approches étudiées
1. **Application de bureau Electron (retenue)** : même code sur Mac et Windows, fenêtre au premier plan, serveur local pour le téléphone.
2. Page web seule : ne peut pas rester au-dessus d'un plein écran.
3. Application native par système : deux applications à écrire et à maintenir.

## Fonctionnement
- **Ordinateur** : saisie du déroulé (titre, durée, responsable facultatif), enregistrement automatique, choix de l'écran, QR code.
- **Couleurs** : vert en temps normal (choix de Morel), ambre dans la dernière minute, rouge en négatif, gris en pause.
- **Timer** : taille, position et opacité du fond réglables ; les chiffres gardent un contour plein.
- **Écran de retour, deux modes** : « timer flottant » au-dessus de ce qui est affiché, ou « copie + timer » : copie en direct
  de l'écran de projection avec le timer par-dessus (quand le PC envoie deux images séparées).
- **Téléphone** : démarrer, suivant, précédent, pause, + x min, − x min avec x tapé à la main, retard cumulé. Même Wi-Fi, sans Internet,
  ou en 4G/5G par le relais.
- **Plan B** : une page « affichage » en lecture seule, pour une tablette posée près du retour.

## Commande en 4G/5G (demandée par Morel : le PC reste sur le Wi-Fi de la salle, rien à installer en plus)
- Un relais Cloudflare gratuit (`relais/`) fait passer les messages. L'ordinateur et le téléphone l'appellent tous les deux ; il ne garde rien.
- Seule la page de la télécommande est mise en ligne. Le code secret reste vérifié par l'ordinateur.
- La régie propose « En 4G ou 5G » ou « Même Wi-Fi ». Sans Internet, le timer continue et le Wi-Fi reste utilisable.
- Écartés : Supabase gratuit (pause après une semaine sans activité), tunnel Cloudflare provisoire (adresse qui change), Tailscale (à installer partout).

## Windows (0.3.0)
- Même code que sur Mac. Installation par utilisateur, sans droits d'administrateur.
- Le timer repasse devant chaque seconde, car certains logiciels de projection se mettent aussi « toujours devant ».
- Fabriqué et essayé sur une machine Windows de GitHub (`.github/workflows/windows.yml`, `test/windows/`).

## Choix du constructeur
- L'état est tenu par l'ordinateur ; les écrans calculent le décompte à partir de l'heure de l'ordinateur.
- La télécommande est protégée par un code aléatoire contenu dans le QR code.
- L'état est enregistré sur disque : si l'appli est relancée en plein culte, le timer reprend où il en était.
- Deux appuis simultanés sur « Suivant » ne sautent pas deux étapes.

## Hors sujet pour l'instant
Comptes, lien avec les autres applis.
