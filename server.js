'use strict'
/*
 * Brick Hill relay for Render.
 *
 * - Runs node-hill (as a child process, in local mode) for ONE map at a time.
 * - Accepts WebSocket connections on /tunnel and relays the raw bytes to/from node-hill's TCP port.
 * - The map can only be switched when nobody is connected.
 *
 * Env vars:
 *   ACCESS_KEY   (required) shared secret players must send
 *   PORT         set by Render (default 10000)
 *   DEFAULT_MAP  map file used when a client does not ask for one
 *   MAX_CLIENTS  default 8
 *   SESSION_CAP_MB  optional soft cap on outbound MB since the service last woke up (0 = off)
 *   GAME_PORT    internal node-hill port (default 42480)
 */
const http = require('http')
const net = require('net')
const fs = require('fs')
const path = require('path')
const crypto = require('crypto')
const { spawn } = require('child_process')
const { WebSocketServer } = require('ws')

const PORT = parseInt(process.env.PORT || '10000', 10)
const GAME_PORT = parseInt(process.env.GAME_PORT || '42480', 10)
const ACCESS_KEY = process.env.ACCESS_KEY || ''
const DEFAULT_MAP = process.env.DEFAULT_MAP || ''
const MAX_CLIENTS = parseInt(process.env.MAX_CLIENTS || '8', 10)
const SESSION_CAP_MB = parseFloat(process.env.SESSION_CAP_MB || '0')
const GAME_SCRIPT = process.env.GAME_SCRIPT || path.join(__dirname, 'game.js')
const MAPS_DIR = path.join(__dirname, 'maps')

if (!ACCESS_KEY || ACCESS_KEY.length < 8) {
  console.error('ACCESS_KEY is missing or too short (need at least 8 characters). Set it in the Render environment variables.')
  process.exit(1)
}

// ---------- helpers ----------
const startedAt = Date.now()
let bytesOut = 0 // server -> players
let bytesIn = 0  // players -> server

const mb = (n) => (n / 1e6).toFixed(2)

function listMaps() {
  try {
    return fs.readdirSync(MAPS_DIR).filter((f) => f.toLowerCase().endsWith('.brk')).sort()
  } catch (e) {
    return []
  }
}

// Only ever returns a name that really exists in the maps folder.
function findMap(name) {
  if (!name) return null
  const lower = String(name).toLowerCase()
  return listMaps().find((f) => f.toLowerCase() === lower) || null
}

function sha(s) { return crypto.createHash('sha256').update(String(s)).digest() }
function keyOk(k) { return crypto.timingSafeEqual(sha(k), sha(ACCESS_KEY)) }

function clientIp(req) {
  const xf = req.headers['x-forwarded-for']
  if (xf) return String(xf).split(',')[0].trim()
  return req.socket.remoteAddress || '?'
}

// crude brute-force guard: 10 wrong keys in 10 minutes -> blocked for the rest of the window
const fails = new Map()
function noteFail(ip) {
  const now = Date.now()
  const e = fails.get(ip) || { n: 0, t: now }
  if (now - e.t > 600000) { e.n = 0; e.t = now }
  e.n++
  fails.set(ip, e)
}
function blocked(ip) {
  const e = fails.get(ip)
  return !!e && Date.now() - e.t <= 600000 && e.n >= 10
}

function waitForPort(port, timeoutMs, isDead) {
  return new Promise((resolve, reject) => {
    const deadline = Date.now() + timeoutMs
    const attempt = () => {
      if (isDead()) return reject(new Error('game process died'))
      const s = net.connect(port, '127.0.0.1')
      s.once('connect', () => { s.destroy(); resolve() })
      s.once('error', () => {
        s.destroy()
        if (Date.now() > deadline) reject(new Error('timed out waiting for the game server'))
        else setTimeout(attempt, 300)
      })
    }
    attempt()
  })
}

// ---------- game process manager ----------
let game = null // { proc, map, ready, dead }
const conns = new Set()
let chain = Promise.resolve()

function launchGame(map) {
  console.log('[game] starting node-hill with map ' + map)
  const proc = spawn(process.execPath, [GAME_SCRIPT], {
    cwd: __dirname,
    env: Object.assign({}, process.env, { MAP: map, GAME_PORT: String(GAME_PORT) }),
    stdio: ['pipe', 'inherit', 'inherit'], // keep stdin open: node-hill has a console prompt
  })
  const g = { proc, map, dead: false, ready: null }
  proc.on('exit', (code, sig) => {
    g.dead = true
    console.log('[game] exited (code=' + code + ', signal=' + sig + ')')
    if (game === g) game = null
    // only players attached to THIS game process (a map switch must not kick the player who triggered it)
    for (const c of conns) { if (c.game === g) { try { c.ws.close(1011, 'Game server stopped') } catch (e) {} } }
  })
  proc.on('error', (e) => { g.dead = true; console.error('[game] failed to start:', e.message) })
  g.ready = waitForPort(GAME_PORT, 60000, () => g.dead)
  game = g
  return g
}

function stopGame() {
  const g = game
  if (!g) return Promise.resolve()
  game = null
  if (g.dead || g.proc.exitCode !== null) return Promise.resolve()
  return new Promise((resolve) => {
    g.proc.once('exit', resolve)
    g.proc.kill('SIGTERM')
    setTimeout(() => { try { g.proc.kill('SIGKILL') } catch (e) {} }, 3000)
  })
}

// Serialized: make sure the right map is running for this connection.
function ensureGame(conn) {
  const run = chain.then(async () => {
    const other = [...conns].find((c) => c !== conn && c.map !== conn.map)
    if (other) {
      return { ok: false, code: 4003, reason: 'Server is busy playing "' + other.map + '". Try again when everyone has left.' }
    }
    try {
      if (game && !game.dead && game.map === conn.map) {
        await game.ready
        return { ok: true }
      }
      await stopGame()
      launchGame(conn.map)
      await game.ready
      return { ok: true }
    } catch (e) {
      console.error('[game] could not start:', e.message)
      await stopGame()
      return { ok: false, code: 4004, reason: 'Game server failed to start' }
    }
  })
  chain = run.catch(() => {})
  return run
}

// ---------- HTTP ----------
function sendJson(res, status, obj) {
  const body = JSON.stringify(obj)
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Cache-Control': 'no-store',
  })
  res.end(body)
}

const server = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://localhost')
  if (u.pathname === '/health') {
    return sendJson(res, 200, {
      ok: true,
      map: game && !game.dead ? game.map : null,
      players: conns.size,
      uptimeSec: Math.round((Date.now() - startedAt) / 1000),
      outMB: Number(mb(bytesOut)),
      inMB: Number(mb(bytesIn)),
    })
  }
  if (u.pathname === '/maps') {
    const ip = clientIp(req)
    if (blocked(ip)) return sendJson(res, 429, { error: 'Too many wrong keys' })
    if (!keyOk(u.searchParams.get('key') || '')) {
      noteFail(ip)
      return sendJson(res, 401, { error: 'Wrong access key' })
    }
    return sendJson(res, 200, { maps: listMaps(), current: game && !game.dead ? game.map : null })
  }
  res.writeHead(404, { 'Content-Type': 'text/plain' })
  res.end('Brick Hill relay')
})

// ---------- WebSocket tunnel ----------
const wss = new WebSocketServer({ noServer: true, maxPayload: 1 << 20 })

server.on('upgrade', (req, socket, head) => {
  const u = new URL(req.url, 'http://localhost')
  if (u.pathname !== '/tunnel') return socket.destroy()
  const ip = clientIp(req)
  if (blocked(ip)) {
    socket.write('HTTP/1.1 429 Too Many Requests\r\nConnection: close\r\n\r\n')
    return socket.destroy()
  }
  wss.handleUpgrade(req, socket, head, (ws) => handleTunnel(ws, u, ip))
})

async function handleTunnel(ws, u, ip) {
  ws.isAlive = true
  ws.on('pong', () => { ws.isAlive = true })
  ws.on('error', () => {})

  const key = u.searchParams.get('key') || ''
  if (!keyOk(key)) { noteFail(ip); return ws.close(4001, 'Wrong access key') }
  if (conns.size >= MAX_CLIENTS) return ws.close(4005, 'Server is full')
  if (SESSION_CAP_MB > 0 && bytesOut > SESSION_CAP_MB * 1e6) return ws.close(4006, 'Bandwidth budget used up for now')

  const map = findMap(u.searchParams.get('map') || DEFAULT_MAP)
  if (!map) return ws.close(4002, 'Map not found on the server')

  const conn = { ws, map, tcp: null, game: null, closed: false, ready: false, queue: [] }
  conns.add(conn)
  console.log('[tunnel] + ' + ip + ' map=' + map + ' (' + conns.size + ' connected)')

  const cleanup = () => {
    if (conn.closed) return
    conn.closed = true
    conns.delete(conn)
    if (conn.tcp) conn.tcp.destroy()
    console.log('[tunnel] - ' + ip + ' (' + conns.size + ' connected)')
  }
  ws.on('close', cleanup)

  // Messages can arrive before node-hill is reachable: queue them.
  ws.on('message', (data, isBinary) => {
    if (!isBinary) return
    bytesIn += data.length
    if (conn.ready) conn.tcp.write(data)
    else if (conn.queue.length < 200) conn.queue.push(data)
  })

  const r = await ensureGame(conn)
  if (conn.closed) return
  if (!r.ok) return ws.close(r.code, r.reason)
  conn.game = game

  const tcp = net.connect(GAME_PORT, '127.0.0.1')
  conn.tcp = tcp
  tcp.setNoDelay(true)
  tcp.on('connect', () => {
    conn.ready = true
    for (const d of conn.queue) tcp.write(d)
    conn.queue.length = 0
  })
  tcp.on('data', (chunk) => {
    if (ws.readyState !== ws.OPEN) return
    bytesOut += chunk.length
    ws.send(chunk, { binary: true }, () => {
      if (tcp.isPaused() && ws.bufferedAmount < 256 * 1024) tcp.resume()
    })
    if (ws.bufferedAmount > 1024 * 1024) tcp.pause()
  })
  tcp.on('close', () => { try { ws.close(1011, 'Game connection closed') } catch (e) {} })
  tcp.on('error', () => {})
}

// keep connections alive through Render's proxy and drop dead ones
setInterval(() => {
  for (const c of conns) {
    if (!c.ws.isAlive) { c.ws.terminate(); continue }
    c.ws.isAlive = false
    try { c.ws.ping() } catch (e) {}
  }
}, 30000)

// bandwidth log (counter resets whenever the service restarts or wakes up)
let lastLogged = 0
setInterval(() => {
  const total = bytesOut + bytesIn
  if (total !== lastLogged) {
    console.log('[bandwidth] since wake-up: out=' + mb(bytesOut) + ' MB, in=' + mb(bytesIn) + ' MB, players=' + conns.size)
    lastLogged = total
  }
}, 60000)

// ---------- start / stop ----------
server.listen(PORT, '0.0.0.0', () => {
  console.log('Relay listening on port ' + PORT + '. Maps: ' + (listMaps().join(', ') || '(none!)'))
})

async function shutdown() {
  console.log('Shutting down...')
  try { await stopGame() } catch (e) {}
  server.close()
  process.exit(0)
}
process.on('SIGTERM', shutdown)
process.on('SIGINT', shutdown)
