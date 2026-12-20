// Rush Hour: an example RED-EYE mod. Read "How to make mods" in RED-EYE's Mods menu to learn what you can change.

// 1) Make every plane 20% faster
for (const key in REDEYE.TYPES) {
  const t = REDEYE.TYPES[key];
  if (t.patrol) t.patrol *= 1.2;
  if (t.chase) t.chase *= 1.2;
}

// 2) Add a second Jumbo every night (only works when you're solo or the host)
REDEYE.on('start', () => {
  const p = REDEYE.randomOpenPoint();
  REDEYE.spawn('jumbo', p.x, p.z);
  REDEYE.say('🚦 RUSH HOUR: a second Jumbo is taxiing around!', 6);
});

// 3) Cheer when someone flips a breaker
REDEYE.on('event', ev => {
  if (ev.e === 'breaker') REDEYE.tone(1200, 0.15, 'square', 0.1);
});
