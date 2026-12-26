# Brick Hill relay (Render)

node-hill running for one map at a time, behind a WebSocket relay so it works on Render's free web service
(which only accepts HTTP/WebSocket traffic, not raw TCP).

```
MBrickPlayer --TCP--> bridge.js (your PC) --WebSocket--> server.js (Render) --TCP--> node-hill (same container)
```

## Deploy
1. Put this folder in a GitHub repo (the folder contents at the repo root).
2. Render dashboard > New > Web Service > pick the repo.
   - Runtime: Node
   - Build command: `npm install`
   - Start command: `node server.js`
   - Instance type: Free
   - Region: the closest to you (for Argentina probably Virginia or Ohio)
   - Health check path: `/health`
3. Environment variables:
   - `ACCESS_KEY` (required, 8+ characters, long and random): the shared secret players put in online.config.json
   - `DEFAULT_MAP` (optional): e.g. `normal_house.brk`
   - `MAX_CLIENTS` (optional, default 8)
   - `SESSION_CAP_MB` (optional): refuse new joins after this many MB sent since the service last woke up (0 = off)
   (Or use render.yaml as a Blueprint; it generates ACCESS_KEY for you.)
4. After the deploy, open `https://<your-service>.onrender.com/health`. You should see `{"ok":true,...}`.

## Maps
Put `.brk` files in `maps/`, commit and push. Names are what players request, so for the mockup site
name them after the games ("Castle Keep.brk") or use MAP_FILES in the site.
Only one map runs at a time. A different map can be started only when nobody is connected.

## Things to know
- Free plan: sleeps after 15 min without traffic, wakes in about a minute. Players' traffic keeps it awake.
- Free plan includes 5 GB outbound a month, WebSocket traffic counts. Without a card the service is stopped
  until next month when you pass it. Watch the Bandwidth numbers: `/health` shows MB sent since the last wake-up
  and the logs print them every minute while there is traffic. The counter resets when the service restarts,
  so the Render dashboard is the real monthly number.
- node-hill runs in `local` mode: no login, every player is "PlayerN", and every player gets the Cheats admin
  commands (kick, etc). Keep the access key private and only share it with people you trust.
- Local files are lost on every restart (nothing is saved). The maps live in the repo.
- Wrong access keys: 10 failures in 10 minutes from one address blocks it for the rest of that window.
- This code and node-hill are GPL-3.0.


## Admin commands
node-hill's local mode makes every player an admin. `patch-node-hill.js` (runs on npm install) turns that off.
For private testing only, set the environment variable `NH_ADMIN_ALL=1` on Render to bring it back.
