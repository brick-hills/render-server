// Default look for every player (Brick Hill's avatar service is gone).
const YELLOW = '#f5cd30'
const RED    = '#c4281c'
const BLUE   = '#0d69ac'

const outfit = new Outfit()
    .body(YELLOW)   // everything yellow: head and arms stay this color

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

Game.on('playerJoin', (p) => {
    p.on('avatarLoaded', () => {
        p.setOutfit(outfit)
    })
})
