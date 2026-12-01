// Default look for every player (Brick Hill's avatar service is gone).
const YELLOW = '#f5cd30'
const RED    = '#c4281c'
const BLUE   = '#0d69ac'

const outfit = new Outfit()
    .body(YELLOW)   // everything yellow: head and arms stay this color
if (typeof outfit.head === 'function') outfit.head(YELLOW)
if (typeof outfit.face === 'function') outfit.face(0)

function paint(names, color) {
    let found = false
    for (const name of names) {
        if (typeof outfit[name] === 'function') {
            outfit[name](color)
            found = true
        }
    }
    if (!found) console.warn('[defaultOutfit] No Outfit method found for: ' + names.join(' / '))
}

paint(['torso'], RED)
paint(['leftLeg', 'rightLeg', 'legs'], BLUE)

// Re-send every player's look to everybody. A player who joins late may be sent the
// existing players' data before their outfit was applied, which shows a white head.
function refreshAll() {
    const list = Game.players || []
    for (const q of list) {
        try { q.setOutfit(outfit) } catch (e) { console.warn('[defaultOutfit] ' + e.message) }
    }
}

Game.on('playerJoin', (p) => {
    p.on('avatarLoaded', () => {
        p.setOutfit(outfit)
        setTimeout(refreshAll, 1500)
        setTimeout(refreshAll, 5000)
    })
})
