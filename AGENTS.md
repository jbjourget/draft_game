# Règles du projet - Prototype Roguelike (Exile Atlas Survivor / PoE 2)

## Stack technique
- Vite + TypeScript + HTML5 Canvas (pas de moteur lourd pour ce prototype).
- Architecture modulaire :
  - `src/engine/` : boucle de jeu, caméra, entrées (ZQSD/WASD, Dodge Roll `Espace`, Flacon de Vie `F`/`1`), audio procédural (Loot Filter PoE), effets visuels (blending additif, particules par biome) et partitionnement spatial (`SpatialHash`).
  - `src/graphics/` : génération et mise en cache offscreen des sprites pixel art 3/4 (`imageSmoothingEnabled = false`) pour les 5 classes PoE 2 (Sorceress, Monk, Witch, Ranger, Warrior), monstres, boss et décors.
  - `src/world/` : carte procédurale infinie multi-biomes inspirée de l'Atlas PoE 2 streamée par chunks offscreen (`ImageData` / `Uint32Array`) avec cache **LRU**, Tours Précurseur activables (brouillard de guerre + Tablettes Précurseur), rencontres de Ligue (Breach & Ritual), 3 types de Citadelles à Crisis Fragments + Burning Monolith (Boss final).
  - `src/entities/` : classes d'Exilés PoE 2 (`Classes.ts`, `Player.ts`), monstres variés (dont cultistes à distance) + meutes d'élites + 4 variantes de Boss à patterns télégraphiés (`Enemy.ts`), projectiles avec Fork/Chain + hazards au sol (`Projectile.ts`), et drops (XP scalée, Aimant à XP, Orbes de Chaos, Crisis Fragments, reliques rares, soins).
  - `src/skills/` : 5 sorts inspirés de Path of Exile (Fireball, Cyclone, Rain of Arrows, Contagion, Arc) avec tags, altérations d'état (Shock, Ignite, Pin, Contagion), limite de **3 sorts débloqués simultanément**, **Gemmes de Support** (2 par sort), **Réserve d'Esprit** (Herald of Ash, Blasphemy, Herald of Thunder), et stock de la boutique du Chaos.
  - `src/ui/` : HUD Canvas inspiré de PoE 2 (vignette sombre, Globe de Vie cramoisi, Flacon de Vie rechargeable aux kills, barre d'XP dorée segmentée en bas, hotbar 3 sorts + sockets Support + Spirit + 3 Crisis Fragments, compteur d'Orbes de Chaos, barre de Boss, boussole colorée des Citadelles, minimap mise en cache avec brouillard de guerre) et menus DOM (Choix de classe PoE 2, Level-Up / Faveur de Rituel, Tablette Précurseur, Marchand du Chaos, Pause & Réglages, Victoire, Game Over).

## Règles de développement & performances
- Garder le code simple, lisible et strictement typé (`strict: true`).
- Ne pas ajouter de librairies externes sans demander.
- Après chaque modification majeure, vérifier que `npm run build` passe sans erreur TypeScript.
- **Direction visuelle** : Pixel art 3/4 vue du dessus (orientation gauche/droite avec contours sombres nets, ombres au sol, cape dynamique et tri en Y / *Y-sorting* avec le décor), esthétique dark fantasy et HUD inspirés de Path of Exile 2.
- **Performance** : pré-rendre les sprites et les chunks de terrain via `ImageData` (`Uint32Array`) sur canvas offscreen, mettre en cache le fond de minimap, limiter la génération hors-écran par frame et évincer les chunks distants (LRU) ainsi que les monstres/gemmes très éloignés ; utiliser le `SpatialHash` pour les collisions/recherches de cibles afin de rester fluide à 60 FPS en monde infini.
