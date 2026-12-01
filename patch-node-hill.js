// Run after "npm install" (package.json "postinstall"). Fixes node-hill figure packets for MBrickPlayer.
//
// Problem: for every EMPTY asset slot node-hill writes one "none" string. MBrickPlayer reads TWO strings
// for hats (mesh + texture), so it reads off by one, misreads the rest of the packet and drops the face and
// colours -> players who were already in the game look white and faceless.
// Fix: only send the face (client turns "none" into its default face) and slots that really have an asset.
//
// Safe to run many times, and upgrades the earlier version of this patch.
// Local use:  node patch-node-hill.js <path to node_modules\node-hill>
const fs = require('fs')
const path = require('path')
const base = process.argv[2] || path.join(__dirname, 'node_modules', 'node-hill')
const file = path.join(base, 'dist', 'src', 'net', 'BrickHillPackets', 'assetIds.js')
const MARK = '/* patch v2 */'
const NEW = 'const packetId = idString.split("").filter((id) => ASSET_TYPE[id] && (id === "g" || id === "Q" || ASSET_TYPE[id](entity))); ' + MARK
let s
try { s = fs.readFileSync(file, 'utf8') } catch (e) { console.error('[patch] cannot read ' + file); process.exit(1) }
if (s.includes(MARK)) { console.log('[patch] v2 already applied'); process.exit(0) }
const rx = /const packetId = idString\.split\(""\)\.filter\(\(id\) => ASSET_TYPE\[id\][^\n]*;[^\n]*/
if (!rx.test(s)) { console.error('[patch] expected line not found; node-hill version changed?'); process.exit(1) }
fs.writeFileSync(file, s.replace(rx, () => NEW))
console.log('[patch] v2 applied to ' + file)
