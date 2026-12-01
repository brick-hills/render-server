// Default look for every player (Brick Hill's avatar service is gone).
// Do NOT call outfit.face(): any explicit face turns remote heads white.
const YELLOW = '#f5cd30'
const RED    = '#c4281c'
const BLUE   = '#0d69ac'

const outfit = new Outfit().body(YELLOW)
for (const n of ['torso']) if (typeof outfit[n] === 'function') outfit[n](RED)
for (const n of ['leftLeg', 'rightLeg', 'legs']) if (typeof outfit[n] === 'function') outfit[n](BLUE)

Game.on('playerJoin', (p) => {
    p.on('avatarLoaded', () => {
        p.setOutfit(outfit)
        setTimeout(() => {
            for (const q of (Game.players || [])) {
                try { q.setOutfit(outfit) } catch (e) { console.warn('[defaultOutfit] ' + e.message) }
            }
        }, 2000)
    })
})
