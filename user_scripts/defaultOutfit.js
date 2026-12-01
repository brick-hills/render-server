// Default look for every player (Brick Hill's avatar service is gone).
// The face "tex:bhface" is served by patch-node-hill.js; the client loads cache\bhface.png.
const YELLOW = '#f5cd30'
const RED    = '#c4281c'
const BLUE   = '#0d69ac'
const FACE   = 'tex:bhface'

const outfit = new Outfit().body(YELLOW).face(FACE)
for (const n of ['torso']) if (typeof outfit[n] === 'function') outfit[n](RED)
for (const n of ['leftLeg', 'rightLeg', 'legs']) if (typeof outfit[n] === 'function') outfit[n](BLUE)

Game.on('playerJoin', (p) => {
    p.assets.face = FACE   // already set before the first figure packets go out
    p.on('avatarLoaded', () => p.setOutfit(outfit))
})
