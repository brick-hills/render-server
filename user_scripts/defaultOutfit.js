// Default look for every player (Brick Hill's avatar service is gone).
const YELLOW = '#f5cd30'
const RED    = '#c4281c'
const BLUE   = '#0d69ac'

// Build an outfit; keepFace is the face the player had before we touched anything.
function makeOutfit(keepFace) {
    const o = new Outfit().body(YELLOW)
    for (const n of ['torso']) if (typeof o[n] === 'function') o[n](RED)
    for (const n of ['leftLeg', 'rightLeg', 'legs']) if (typeof o[n] === 'function') o[n](BLUE)
    if (keepFace !== undefined && keepFace !== null && typeof o.face === 'function') o.face(keepFace)
    return o
}

const faces = new Map()   // player -> face they had before our outfit

Game.on('playerJoin', (p) => {
    p.on('avatarLoaded', () => {
        const f = p.assets ? p.assets.face : undefined
        faces.set(p, f)
        console.log('[defaultOutfit] ' + p.username + ' original face = ' + f)
        p.setOutfit(makeOutfit(f))
        setTimeout(() => {
            for (const q of (Game.players || [])) {
                try { q.setOutfit(makeOutfit(faces.get(q))) } catch (e) { console.warn('[defaultOutfit] ' + e.message) }
            }
        }, 2000)
    })
})
