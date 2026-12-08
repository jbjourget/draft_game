# Règles du projet - Prototype Roguelike (Corgi Survivor / PoE Atlas)

## Stack technique
- Vite + TypeScript + HTML5 Canvas (pas de moteur lourd pour ce prototype).
- Architecture modulaire :
  - `src/engine/` : boucle de jeu, caméra, entrées, audio procédural, effets visuels et partitionnement spatial (`SpatialHash`).
  - `src/graphics/` : génération et mise en cache offscreen des sprites pixel art 3/4 (`imageSmoothingEnabled = false`).
  - `src/world/` : carte multi-biomes inspirée de l'Atlas PoE 2 rendue par chunks offscreen, obstacles et spawner à difficulté progressive.
  - `src/entities/` : joueur (Corgi), monstres variés + élites, projectiles et drops (XP, reliques, soins).
  - `src/skills/` : définitions et exécution des sorts inspirés de Path of Exile (Fireball, Cyclone, Rain of Arrows, Contagion, Arc).
  - `src/ui/` : HUD Canvas (PV, XP, timer, hotbar des sorts, minimap) et menus DOM (Level-Up, Pause & Réglages, Game Over).

## Règles de développement & performances
- Garder le code simple, lisible et strictement typé (`strict: true`).
- Ne pas ajouter de librairies externes sans demander.
- Après chaque modification majeure, vérifier que `npm run build` passe sans erreur TypeScript.
- **Direction visuelle** : Pixel art 3/4 vue du dessus (orientation gauche/droite avec contours sombres nets, ombres au sol et tri en Y / *Y-sorting* avec le décor), palettes inspirées de l'Atlas PoE 2.
- **Performance** : pré-rendre les sprites et les chunks de terrain sur des canvas offscreen (ne jamais redessiner la carte pixel par pixel à chaque frame) et utiliser le `SpatialHash` pour les collisions/recherches de cibles afin de supporter des centaines d'ennemis à 60 FPS.
