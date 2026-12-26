// Run after "npm install" (package.json "postinstall"). Makes node-hill work with MBrickPlayer figures.
//
// 1) For every EMPTY asset slot node-hill writes one "none"; MBrickPlayer reads TWO strings for hats, so it
//    misreads the packet and drops colours/face. We only send the face and slots that really have an asset.
// 2) MBrickPlayer's remote-player prefab has NO default face, so "none" gives a white faceless head.
//    We allow a face id like "tex:bhface": the server sends the texture name "bhface" directly, and the
//    client loads cache\bhface.png (the portable launchers copy that file there).
//
// 4) (see above) admin lockdown.
// Safe to run many times, and upgrades earlier versions. Local use: node patch-node-hill.js <node_modules\node-hill>
const fs = require('fs')
const path = require('path')
const base = process.argv[2] || path.join(__dirname, 'node_modules', 'node-hill')
const p = (...a) => path.join(base, 'dist', 'src', ...a)
let failed = false

function patch(file, name, mark, fn) {
  let s
  try { s = fs.readFileSync(file, 'utf8') } catch (e) { console.error('[patch] cannot read ' + file); failed = true; return }
  if (s.includes(mark)) { console.log('[patch] ' + name + ': already applied'); return }
  const out = fn(s)
  if (out === null) { console.error('[patch] ' + name + ': expected code not found (node-hill version changed?)'); failed = true; return }
  fs.writeFileSync(file, out)
  console.log('[patch] ' + name + ': applied')
}

patch(p('net', 'BrickHillPackets', 'assetIds.js'), 'assetIds', '/* patch v2 */', (s) => {
  const rx = /const packetId = idString\.split\(""\)\.filter\(\(id\) => ASSET_TYPE\[id\][^\n]*;[^\n]*/
  if (!rx.test(s)) return null
  return s.replace(rx, () => 'const packetId = idString.split("").filter((id) => ASSET_TYPE[id] && (id === "g" || id === "Q" || ASSET_TYPE[id](entity))); /* patch v2 */')
})

patch(p('net', 'PacketBuilder.js'), 'PacketBuilder', '/* patch v3 */', (s) => {
  const rx = /const data = yield AssetDownloader_1\.default\.getAssetData\(assetId\)/
  if (!rx.test(s)) return null
  return s.replace(rx, () => 'if (typeof assetId === "string" && assetId.startsWith("tex:")) return this.write("string", assetId.slice(4)); /* patch v3 */ const data = yield AssetDownloader_1.default.getAssetData(assetId)')
})

patch(p('class', 'AssetDownloader.js'), 'AssetDownloader', '/* patch v3 */', (s) => {
  const rx = /(getAssetData\(assetId\) \{[\s\S]*?)if \(!assetId\)/
  if (!rx.test(s)) return null
  return s.replace(rx, (m, a) => a + 'if (!assetId || (typeof assetId === "string" && assetId.startsWith("tex:"))) /* patch v3 */')
})


// 3) In local mode node-hill makes EVERY player an admin (Cheats commands). Nobody is admin unless the server
//    sets the environment variable NH_ADMIN_ALL=1 (for private testing only).
function findFile(dir, name, needle) {
  let entries
  try { entries = fs.readdirSync(dir, { withFileTypes: true }) } catch (e) { return null }
  for (const e of entries) {
    const full = path.join(dir, e.name)
    if (e.isDirectory()) { if (e.name === 'node_modules') continue; const r = findFile(full, name, needle); if (r) return r }
    else if (e.name === name) { try { if (fs.readFileSync(full, 'utf8').includes(needle)) return full } catch (x) {} }
  }
  return null
}
const adminFile = findFile(base, 'admin.js', 'cheatsAdmin.owners.add(p.userId)')
if (!adminFile) { console.error('[patch] admin.js: file not found (node-hill version changed?)'); failed = true }
else patch(adminFile, 'admin.js', '/* patch v4 */', (s) => {
  const rx = /Game\.on\("playerJoin", \(p\) => Game\.cheatsAdmin\.owners\.add\(p\.userId\)\);/
  if (!rx.test(s)) return null
  return s.replace(rx, () => 'if (process.env.NH_ADMIN_ALL === "1") Game.on("playerJoin", (p) => Game.cheatsAdmin.owners.add(p.userId)); /* patch v4 */')
})

process.exit(failed ? 1 : 0)
