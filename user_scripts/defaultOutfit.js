// Default look for every player (Brick Hill's avatar service is gone).
// Test switches: change ONE at a time, redeploy, and check both windows.
const EXPLICIT_HEAD = false   // outfit.head(YELLOW)
const EXPLICIT_FACE = false   // outfit.face(0)  <- suspected cause of white faceless heads
const REFRESH_LATER = true    // re-send outfits to everyone 2s after each join (once)

const YELLOW = '#f5cd30'
const RED    = '#c4281c'
const BLUE   = '#0d69ac'

const outfit = new Outfit().body(YELLOW)
if (EXPLICIT_HEAD && typeof outfit.head === 'function') outfit.head(YELLOW)
if (EXPLICIT_FACE && typeof outfit.face === 'function') outfit.face(0)

function paint(names, color) {
    let found = false
    for (const name of names) {
        if (typeof outfit[name] === 'function') { outfit[name](color); found = true }
    }
    if (!found) console.warn('[defaultOutfit] No Outfit method found for: ' + names.join(' / '))
}
paint(['torso'], RED)
paint(['leftLeg', 'rightLeg', 'legs'], BLUE)

Game.on('playerJoin', (p) => {
    p.on('avatarLoaded', () => {
        p.setOutfit(outfit)
        if (REFRESH_LATER) {
            setTimeout(() => {
                for (const q of (Game.players || [])) {
                    try { q.setOutfit(outfit) } catch (e) { console.warn('[defaultOutfit] ' + e.message) }
                }
            }, 2000)
        }
    })
})
