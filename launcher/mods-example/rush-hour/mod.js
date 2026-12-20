// Rush Hour: an example RED-EYE mod. Open MODDING.md (in the mods folder) to learn what you can change.

// 1) Make every plane 20% faster
for (const key in REDEYE.TYPES) {
  const t = REDEYE.TYPES[key];
  if (t.patrol) t.patrol *= 1.2;
  if (t.chase) t.chase *= 1.2;
}

// 2) Add a second Jumbo when the run starts (only once; "Try again" puts it back at its start spot)
let added = false;
REDEYE.on('start', () => {
  if (added) return;
  added = true;
  REDEYE.spawn('jumbo', 40, -10);
  REDEYE.say('🚦 RUSH HOUR: a second Jumbo is taxiing around!', 6);
});

// 3) Cheer when you grab a boarding pass
REDEYE.on('pickup', kind => {
  if (kind === 'pass') REDEYE.tone(1200, 0.15, 'square', 0.1);
});
