# Plunder Tides

An original first-person pirate adventure for the browser, built with Three.js and the CrazyGames HTML5 SDK v3.

Sail your own ship across about 30 islands. Dig up buried treasure, hunt cursed skeleton captains, run cargo between outposts, battle enemy ships and storm skeleton fortresses. Rank up three trading companies on the way to becoming a **Legend of the Tides**.

## Highlights
- **Seamless sculpted characters.** Every pirate is one continuous signed-distance sculpt (body, hands, face, clothing), meshed with surface nets and skinned to a 44-bone rig. There are no gaps at joints. There are 30 outfits across 10 body archetypes, plus skeleton enemies built the same way.
- **Gerstner ocean.** The same wave model drives the GPU shader and the ship physics, so ships float on exactly the waves you see. The water has subsurface glow on crests, foam, shore surf, wakes, underwater views and storms.
- **Sailing.** Wind-driven sails with trim, rudder, anchor turns, buoyancy on four points, and three ship classes (sloop, brigantine, galleon).
- **Ship damage.** Holes, a flooding hold, planks and bucket, and sinking.
- **Combat.** A three-hit cutlass combo with lunge and block, a flintlock, cannons with a ballistic aim guide, firing yourself from a cannon, and powder kegs.
- **Enemies.** Skeleton grunts, armoured and gunner variants, exploding powder skeletons, and captains. Enemy AI ships broadside, board and flee.
- **Hired crew** who patch holes, bail water and man the cannons.
- **Voyages.** Treasure maps, riddles (landmark plus paces), bounties with waves and a captain, timed cargo deliveries, fort raids with vaults, island discovery, 21 commendations and a legendary finale.
- **Procedural audio.** Synthesized effects, ambience, and a generative shanty-style soundtrack (original).
- **Interactive tutorial.** The game starts straight into play with no menus.

## Controls
| Key | Action |
|---|---|
| WASD / Shift / Space | Move / sprint / jump |
| Mouse, LMB, RMB | Look, use, aim/block |
| 1-7, wheel | Cutlass, flintlock, shovel, bucket, planks, banana, spyglass |
| E | Interact, pick up/drop, take a station |
| At the wheel | A/D steer, W/S sails, Q/R trim, T auto-trim, X anchor |
| V / L / G | Third person / lantern / emote |
| M / Tab / Esc | Map / captain's log / pause |

## Mobile
Phones and tablets get touch controls automatically: a floating move stick on the left (push it fully to run), swipe on the right to look, and buttons for attack/use, aim/block, jump and context actions such as Take the wheel or Pick up. The helm and cannons get their own buttons. A top bar holds map, log, view, lantern, emote and fullscreen, and you tap the hotbar to switch tools. The HUD reflows for small screens and safe areas, and the game asks for landscape.

The HUD is laid out in fixed zones (compass, left stats column, right ship column, a top-middle band for banners and messages, the hotbar, touch controls) that are checked for overlaps on phone, tablet and desktop sizes, and the middle of the screen is kept clear. Menus and shops are fixed-size sheets: content that doesn't fit is split into pages (‹ › buttons, swipe or arrow keys), so nothing needs scrolling.

Touch devices default to the Low preset: no shadows or bloom, lighter terrain and grass, lower-detail characters, and vendors that load only near their outpost. All presets use adaptive resolution, which drops render scale when the frame rate dips.

## Running locally
The game uses ES modules and web workers, so it must be served over HTTP:
```
python3 -m http.server 8080
# open http://localhost:8080
```

## CrazyGames
- The SDK v3 is loaded in `index.html` and wrapped in `src/core/sdk.js`. If the SDK isn't available, the game falls back to standalone mode.
- The wrapper covers `loadingStart`/`loadingStop`, `gameplayStart`/`gameplayStop` (menus, tab switches), `happytime` (level-ups, sunk ships, tutorial complete), midgame ads after respawns and sales (paced to at least 3 minutes, audio muted while an ad plays), and progress saved through `SDK.data` with a `localStorage` fallback.
- Progress and settings are saved through the SDK **data module** (`SDK.data.setItem/getItem`): cloud saves for signed-in players, handled locally by the SDK for guests. The game writes to `localStorage` only when the SDK is not available (standalone builds). It saves every 30 seconds, after shop visits and quests, and when the tab is hidden or closed.
- Run `./build-crazygames.sh` to produce the upload in `crazygames-upload/`: `plunder-tides-crazygames.zip` contains a single self-contained `index.html` (all code, styles, the character worker and the title font inlined; only the CrazyGames SDK script is loaded from their CDN). The folder also holds the store description and controls text, plus the gameplay videos.
- `./build.sh` still produces a multi-file zip (`plunder-tides.zip`) if you prefer that.

The `test/` folder contains development preview pages and isn't needed in the upload.

`./build-artifact.sh` makes a copy for hosting as a claude.ai artifact (page body only, no third-party SDK script).
