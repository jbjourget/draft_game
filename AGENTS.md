# Règles du projet - Prototype Roguelike

## Stack technique
- Vite + TypeScript + HTML5 Canvas (pas de moteur lourd pour ce prototype).
- Architecture modulaire : séparer la boucle de jeu (`engine/`), les entités (`entities/`), la génération de niveaux (`world/`) et l'interface (`ui/`).

## Règles de développement
- Garder le code simple, lisible et strictement typé.
- Ne pas ajouter de librairies externes sans demander.
- Après chaque modification majeure, vérifier que `npm run build` passe sans erreur TypeScript.
- Pour les visuels : utiliser des formes géométriques propres et lisibles (placeholders) avec un bon contraste, pas besoin d'assets externes au début.
