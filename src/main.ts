import { Game } from './engine/Game';

const canvas = document.getElementById('game-canvas');
if (!(canvas instanceof HTMLCanvasElement)) {
  throw new Error('Élément <canvas id="game-canvas"> introuvable');
}

const game = new Game(canvas);
game.start();
