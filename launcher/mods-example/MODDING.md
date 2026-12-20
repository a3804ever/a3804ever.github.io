# Making RED-EYE mods

A mod is a folder with two files inside the RED-EYE mods folder. In the Intermountain Launcher, open RED-EYE → **Mods** → **Open mods folder**.

```
mods/red-eye/
  my-cool-mod/
    mod.json     ← name and info
    mod.js       ← the code
```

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

Your code runs when the game opens, before you click to board. Everything is on the `REDEYE` object.

### Change the planes
`REDEYE.TYPES` has `jumbo`, `regional` and `dd`. Useful numbers:

| Field | What it is |
|---|---|
| `patrol` | walking speed (meters per second) |
| `chase` | speed while hunting you |
| `turn` | how fast it turns |
| `sight` | how far it can see you, in meters (7.6 m = 25 ft) |
| `hearRun` / `hearWalk` | how close it hears you running / walking |
| `lose` | seconds before it gives up looking |
| `hull`, `stripe` | colors, like `0xff0000` |
| `name`, `death` | the name and the "you got caught" message |

```js
REDEYE.TYPES.jumbo.chase = 9;          // a much faster Jumbo
REDEYE.TYPES.regional.sight = 15;      // the Regional sees twice as far
REDEYE.TYPES.jumbo.death = 'BONK.';    // new game-over message
```
Change colors and names before the planes are drawn, so put those at the top of `mod.js`. Colors only affect planes you spawn yourself.

### Spawn things
```js
REDEYE.spawn('jumbo', x, z);           // add a plane (x/z go from about -70 to 70)
REDEYE.addPass(x, z);                  // add a boarding pass
REDEYE.addBattery(x, z);               // add a battery
REDEYE.randomOpenPoint();              // a random empty spot: {x, z}
```

### React to the game
```js
REDEYE.on('start',   (mode, chapter) => {});  // a run began: mode is 'classic' or 'story'
REDEYE.on('restart', ()        => {});  // "try again" in OG RED-EYE
REDEYE.on('frame',   (dt, t)   => {});  // every frame while playing
REDEYE.on('pickup',  (kind)    => {});  // 'pass', 'battery', 'bag' (suitcase) or 'flare'
REDEYE.on('caught',  (planeKey)=> {});  // a plane got you
REDEYE.on('win',     (seconds) => {});  // you escaped in OG RED-EYE
REDEYE.on('chapter', (num, seconds) => {});  // you finished a Story Mode chapter
REDEYE.on('modsloaded', (names) => {});  // every mod finished loading
REDEYE.on('cutscene', (name)    => {});  // a Story Mode cutscene started: 'depart1', 'lastflight', 'flares' or 'sunrise'
```

### Other handy things
- `REDEYE.say('text', seconds)` shows a message at the bottom of the screen.
- `REDEYE.radio('text')` makes Rosa say something over the radio.
- `REDEYE.mode` is `'classic'` or `'story'`, and `REDEYE.chapter` is the Story Mode chapter (1 to 6: 8:00 PM, Layover, Night Shift, Final Boarding, Wrong Plane, Sunrise). The planes are `jumbo`, `regional`, `dd` and `redeye` (THE RED-EYE, which spots your flashlight from far away).
- `REDEYE.play('classic')` or `REDEYE.play('story', 2)` starts a game. `REDEYE.menu()` goes back to the main menu.
- `REDEYE.settings` holds the player's settings (volume, mouse sensitivity, field of view...). Read them, but don't change them.
- `REDEYE.tone(freq, seconds, 'sine', volume)` plays a beep.
- `REDEYE.player` holds `x`, `z`, `stamina`, `battery`, `passes` and `light`.
- `REDEYE.monsters` is the list of planes. Each one has `x`, `z`, `state` and `key`.
- `REDEYE.scene`, `REDEYE.camera` and `REDEYE.THREE` give full Three.js access, for building new things.

## Tips
- Turn mods on and off in the launcher, or from **MODS** in RED-EYE's main menu. Changes start working after RED-EYE restarts (the Mods menu has a **Restart now** button).
- If a mod breaks, the game keeps running. Your mod just stops.
- Only use mods from people you trust. A mod is code.
