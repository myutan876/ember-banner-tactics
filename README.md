# Ember Banner Tactics

An original turn-based tactics game in plain static files (canvas, no libraries,
no network requests). Lead a five-hero squad — Knight, Lancer, Archer, Mage and
Cleric — across three hand-made stages on a 12×8 grid.

- Blue tiles show movement range (terrain costs: forest 2, mountain 3, river
  impassable, bridge crossable); red tiles show attack reach / enemy threat.
- Terrain grants defence and avoid; forts also heal 4 HP per turn.
- Battle forecast (damage / hit % / crit / counterattack) before committing,
  counterattacks, critical hits, healing, undo-move, enemy inspection.
- Enemy AI phase that advances, picks targets, uses cover and focuses the cleric.
- Turn-order strip, unit cards, battle log, phase banners, floating damage,
  particles, projectiles, generated WebAudio sound effects, title / help /
  victory / defeat / campaign-clear screens.
- Mouse and keyboard (arrows/WASD, Enter, Tab, E, Esc, H, M).

Run locally with `node serve.ts`, then open http://localhost:8080.
Screenshot scenes: `?shot=cover|play|title|end&seed=1`.
