# Making RED-EYE 1 mods

A mod is a `mod.json` file and a `mod.js` file. In the Intermountain app, open RED-EYE → **Mods** → **Add mod files** and pick both files together (hold Shift or Ctrl/Cmd).

## mod.json

```json
{
  "name": "My Cool Mod",
  "version": "1.0.0",
  "author": "You",
  "description": "What it does, in one sentence.",
  "game": "red-eye",
  "main": "mod.js"
}
```

## mod.js

Your code runs when the game opens. Everything is on the `REDEYE` object. This is version 2 of the mod tools (`REDEYE.version` is `2`).

**Playing online:** the host's computer runs the monsters, so the host's mods change the monsters for everyone. Your own mods can still show messages and sounds on your screen.

### Change the planes
`REDEYE.TYPES` has `jumbo`, `regional`, `dd` (the Double-Decker) and `redeye` (THE RED-EYE). Useful numbers:

| Field | What it is |
|---|---|
| `patrol` | walking speed (meters per second) |
| `chase` | speed while hunting someone |
| `turn` | how fast it turns |
| `sight` | how far it can see you, in meters |
| `lightSight` | THE RED-EYE only: how far it sees a flashlight |
| `hearRun` / `hearWalk` | how close it hears you running / walking (crouching is silent) |
| `lose` | seconds before it gives up looking |
| `hull`, `stripe` | colors, like `0xff0000` (planes spawned after the change) |
| `name`, `death` | its name and the "you got caught" message |

```js
REDEYE.TYPES.jumbo.chase = 9;          // a much faster Jumbo
REDEYE.TYPES.regional.sight = 30;      // the Regional sees twice as far
REDEYE.TYPES.jumbo.death = 'BONK';     // new message when it catches you
```

### Spawn things (solo, or when you're the host)
```js
REDEYE.spawn('jumbo', x, z);           // add a plane (x from -110 to 110, z from -84 to 84)
REDEYE.addBattery(x, z);               // add a flashlight battery
REDEYE.randomOpenPoint();              // a random empty spot: {x, z}
```

### React to the game
```js
REDEYE.on('start',   (mode, players) => {});  // a night began (host or solo only): mode is 'coop', players is how many
REDEYE.on('restart', ()        => {});  // any new night (everyone)
REDEYE.on('frame',   (dt, t)   => {});  // every frame while playing
REDEYE.on('pickup',  (kind)    => {});  // 'breaker', 'fuel', 'fueldone', 'card' or 'battery' (host or solo)
REDEYE.on('caught',  (planeKey, wasMe) => {});  // a plane caught someone
REDEYE.on('event',   (ev)      => {});  // anything that happened: ev.e is 'power', 'redeye', 'ready', 'down', 'revive', 'board', 'landed'…
REDEYE.on('win',     (seconds) => {});  // the plane took off
REDEYE.on('lose',    (seconds) => {});  // everyone was caught, or the sun came up
REDEYE.on('modsloaded', (names) => {});  // every mod finished loading
```

### Other handy things
- `REDEYE.say('text', seconds)` shows a message at the bottom of the screen.
- `REDEYE.tone(freq, seconds, 'sine', volume)` plays a beep.
- `REDEYE.player` holds your `x`, `z`, `stamina`, `battery`, `light`, `down` and `carrying`.
- `REDEYE.players` is everyone in the night. `REDEYE.monsters` is the list of planes (`x`, `z`, `state`, `key`).
- `REDEYE.isHost` is true when your computer runs the monsters. `REDEYE.online` is true in an online game.
- `REDEYE.play()` starts a solo night. `REDEYE.menu()` goes back to the main menu.
- `REDEYE.settings` holds the player's settings. Read them, but don't change them.
- `REDEYE.scene`, `REDEYE.camera` and `REDEYE.THREE` give full Three.js access, for building new things.

Mods made for the early RED-EYE preview that used boarding passes (`addPass`, `'pass'`) still load, but those parts don't do anything anymore.
