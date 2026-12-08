# Règles du projet - Prototype Roguelike (Corgi Atlas Survivor / PoE 2)

## Stack technique
- Vite + TypeScript + HTML5 Canvas (pas de moteur lourd pour ce prototype).
- Architecture modulaire :
  - `src/engine/` : boucle de jeu, caméra, entrées, audio procédural, effets visuels et partitionnement spatial (`SpatialHash`).
  - `src/graphics/` : génération et mise en cache offscreen des sprites pixel art 3/4 (`imageSmoothingEnabled = false`).
  - `src/world/` : carte procédurale infinie multi-biomes inspirée de l'Atlas PoE 2 streamée par chunks offscreen avec cache **LRU** (éviction automatique des chunks lointains), grandes Tours Précurseur 3/4, Citadelles/Forteresses/Donjons à Boss, et spawner à difficulté croissante soutenue.
  - `src/entities/` : joueur (Corgi), monstres variés + meutes d'élites + Boss de Citadelles, projectiles et drops (XP, Aimant à XP, Orbes de Chaos, reliques rares, soins).
  - `src/skills/` : 5 sorts inspirés de Path of Exile (Fireball, Cyclone, Rain of Arrows, Contagion, Arc), choix de départ (Fireball / Arc / Contagion), limite de **3 sorts débloqués simultanément**, et génération du stock de la boutique du Chaos.
  - `src/ui/` : HUD Canvas inspiré de PoE 2 (Globe de Vie cramoisi, barre d'XP dorée segmentée en bas, hotbar 3 sorts, compteur d'Orbes de Chaos, barre de Boss, boussole des Citadelles, minimap streaming) et menus DOM (Choix de départ, Level-Up, Marchand du Chaos, Pause & Réglages, Game Over).

## Règles de développement & performances
- Garder le code simple, lisible et strictement typé (`strict: true`).
- Ne pas ajouter de librairies externes sans demander.
- Après chaque modification majeure, vérifier que `npm run build` passe sans erreur TypeScript.
- **Direction visuelle** : Pixel art 3/4 vue du dessus (orientation gauche/droite avec contours sombres nets, ombres au sol et tri en Y / *Y-sorting* avec le décor), esthétique et HUD inspirés de Path of Exile 2.
- **Performance** : pré-rendre les sprites et les chunks de terrain sur des canvas offscreen, limiter la génération hors-écran par frame et évincer les chunks distants (LRU) ainsi que les monstres/gemmes très éloignés ; utiliser le `SpatialHash` pour les collisions/recherches de cibles afin de rester fluide à 60 FPS en monde infini.
