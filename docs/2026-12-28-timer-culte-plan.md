# Timer de culte : plan de réalisation

**But :** une application de bureau qui affiche le temps en cours sur l'écran de retour, pilotée depuis un téléphone.
**Conception :** `docs/2026-12-28-timer-culte-design.md`
**Technique :** Electron, Node sans framework, SSE pour le direct, `uqr` pour le QR code, `node --test`, `electron-builder`.

## Contraintes
- Rien n'avance sans action ; le temps passe en négatif.
- Le timer ne doit jamais apparaître sur un autre écran que celui choisi.
- Fonctionne sans Internet. Textes en français. Même code pour Mac et Windows.

## Cas à surveiller (chacun a son test)
1. Écran de retour débranché : le timer se masque au lieu de sauter sur le vidéoprojecteur.
2. Deux personnes appuient sur « Suivant » en même temps : une seule étape passe.
3. Application relancée en plein culte : le timer reprend ; relancée le dimanche suivant : il repart à zéro.
4. Fichier de sauvegarde abîmé : l'application s'ouvre quand même et garde l'ancien fichier de côté.
5. Déroulé modifié pendant le culte : le temps en cours continue, l'étape en cours ne peut pas être supprimée.

## Fichiers et interfaces
| Fichier | Rôle |
|---|---|
| `src/logique.js` | `nouvelEtat()`, `appliquer(etat, action, maintenant)`, `vue(etat, maintenant)` ; pur |
| `src/magasin.js` | `creerMagasin(chemin, horloge)` → `{ vue(), agir(action), surChangement(fn), avertissement }` ; sauvegarde sur disque |
| `src/ecrans.js` | `trouverEcran(ecrans, memoire)`, `placerTimer(ecran, position, taille)`, `positionRelative(cadre, ecran)` ; pur |
| `src/reseau.js` | `adressesLocales(interfaces)` : adresses Wi-Fi utilisables, la plus probable d'abord |
| `src/serveur.js` | `creerServeur({ magasin, code })` → `{ ecouter(port), fermer() }` ; `GET /evenements`, `POST /action` |
| `src/main.js`, `src/preload.js` | fenêtres régie, timer, copie ; écrans ; réglages |
| `public/` | `regie`, `telecommande`, `affichage` (timer et tablette), `copie`, `commun.js` |

## Tâches
- [x] 1. Logique + magasin (tests d'abord)
- [x] 2. Serveur + réseau (tests d'abord), télécommande
- [x] 3. Régie
- [x] 4. Écrans (tests d'abord), timer flottant, copie
- [x] 5. Essai complet, y compris au-dessus de PowerPoint
- [x] 6. Application Mac
