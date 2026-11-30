'use strict'
// Starts node-hill for the map given in the MAP environment variable.
// Run by server.js as a child process, from this folder.
const nh = require('node-hill')

nh.startServer({
    hostKey: 'offline',     // not used in local mode
    gameId: 1,
    port: parseInt(process.env.GAME_PORT || '42480', 10),
    local: true,            // no brick-hill.com login; listens only on 127.0.0.1 (the relay connects to it)
    mapDirectory: './maps/',
    map: process.env.MAP,
    scripts: './user_scripts',
    modules: []
})
