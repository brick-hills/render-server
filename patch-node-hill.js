// Run after "npm install". Makes node-hill skip asset slots that are 0 ("none") when it sends
// player figures. Otherwise the client shows a white, faceless head for players who were already
// in the game when you joined (the avatar service is gone, so every slot is 0).
// Safe to run many times. Usage (local copy):  node patch-node-hill.js <path to node_modules\node-hill>
const fs = require('fs')
const path = require('path')
const base = process.argv[2] || path.join(__dirname, 'node_modules', 'node-hill')
const file = path.join(base, 'dist', 'src', 'net', 'BrickHillPackets', 'assetIds.js')
const OLD = 'const packetId = idString.split("").filter((id) => ASSET_TYPE[id]);'
const NEW = 'const packetId = idString.split("").filter((id) => ASSET_TYPE[id] && (id === "g" || ASSET_TYPE[id](entity))); /* patched: skip empty slots */'
let s
try { s = fs.readFileSync(file, 'utf8') } catch (e) { console.error('[patch] cannot read ' + file); process.exit(1) }
if (s.includes('patched: skip empty slots')) { console.log('[patch] already applied'); process.exit(0) }
if (!s.includes(OLD)) { console.error('[patch] expected line not found; node-hill version changed?'); process.exit(1) }
fs.writeFileSync(file, s.replace(OLD, NEW))
console.log('[patch] applied to ' + file)
