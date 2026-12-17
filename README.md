# Cloudbreak aim trainer

Browser aim trainer with a sniper, an assault rifle, the Wildcat, a scythe and a battle axe, built with Three.js.

    npm install
    npm run dev     # play locally with live reload
    npm test        # weapon rules checked against the stat sheet
    npm run build   # writes dist/index.html, one file that opens by double-clicking

| Change | File |
| --- | --- |
| Gun and melee stats, dash and spin strength | `src/weapons.js` |
| Map pieces, in grid squares | `src/layout.js` |
| Target health, hitboxes, movement, respawn time | `src/targets.js` |
| Player speed, jump, slide, climb, gravity | `src/player.js` |
| Fly trainer: points, flight path, height | `src/fly.js` |
| Score for the other drills | `src/score.js` |
| Drills, HUD, results | `src/main.js` |
| Sniper model | `src/rifle.js` |
| Assault rifle model | `src/assault.js` |
| Wildcat model | `src/wildcat.js` |
| Recoil strength and recovery | `src/recoil.js` |
| How guns move: recoil, reload, aiming | `src/viewmodel.js` |
| Scythe model and swing | `src/scythe.js` |
| Battle axe model, swing and spin | `src/axe.js` |
| When melee weapons swing, dash, spin and go away | `src/melee.js` |
| Scope view | `#scope` in `src/style.css` |
