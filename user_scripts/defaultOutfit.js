// Default look for every player (Brick Hill's avatar service is gone).
// Faces/heads depend on patch-node-hill.js (runs on npm install). Do not call outfit.face().
const YELLOW = '#f5cd30'
const RED    = '#c4281c'
const BLUE   = '#0d69ac'

const outfit = new Outfit().body(YELLOW)
for (const n of ['torso']) if (typeof outfit[n] === 'function') outfit[n](RED)
for (const n of ['leftLeg', 'rightLeg', 'legs']) if (typeof outfit[n] === 'function') outfit[n](BLUE)

Game.on('playerJoin', (p) => {
    p.on('avatarLoaded', () => p.setOutfit(outfit))
})
