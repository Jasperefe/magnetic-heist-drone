# Magnetic Heist Drone

Pilot a magnetic heist drone, swing safes and vans through walls, and fling the loot into the portal across 100 levels.

**Play:** https://jasperefe.github.io/magnetic-heist-drone/

Built with Three.js, Rapier physics and Howler.js in TypeScript.

## Builds

```bash
npm install
npm run build      # dist/bundle.js — Pillowfort / GitHub Pages (Three.js & Rapier from the CDN import map)
npm run build:gd   # build/gd/      — GameDistribution package (everything bundled, GD SDK, ads, touch controls)
npm run typecheck
```

Zip the **contents** of `build/gd/` (so `index.html` is at the top level) and upload it to GameDistribution.

## Ads (GameDistribution build)

Game ID `8b060b00a80044ca889b8a0fa2d2ac6a` is set in `tools/index.gd.html`.
Turn on **Rewarded Ads** for the game in the GameDistribution developer dashboard, or reward ads won't load.

Reward ads (player chooses to watch):

| Where | Reward |
|---|---|
| Results, drone destroyed | Revive with 50% armor (full armor in the Arena), once per run |
| Results, time ran out | +20 seconds, once per run |
| Results, heist won | 2× the cash from that heist |
| Results, heist failed | Keep 100% of the loot (failed heists bank 50%) |
| Results, failed the same level 3× | Skip to the next level |
| Results / title screen | Power Pack for the next heist: Magnet + Shield + Turbo for 20 s, and one boss armor plate cracked |
| Title screen | Daily bonus ×2 (streak days 1–7) |
| Garage | Free cash (every 2 minutes), free upgrade when you can't afford one (3 per day), Crimson Striker (3 ads) and Arctic Cryo (5 ads) skins |

Interstitials: only after a heist, when the player taps Next, Retry or Main Menu; at most one every 2.5 minutes;
none until 3 heists are cleared; none right after a reward ad. The game pauses and mutes during every ad.

Test every ad flow without the SDK by adding `?ads=mock` (or `?ads=mock-fail`) to the URL.

## Level settings

Every part of the campaign has its own look (`src/game/levelStyles.ts`): Bank, Art Museum, Cargo Ship, Vault,
Foundry, Penthouse, and one per late sector — Neon Foundry, Orbital Mint, Diamond Gallery, Titan Fleet,
Obsidian Black-Site, Singularity Spire, Omega Citadel — plus the Fight Arena. Each changes floor, sky, fog,
lighting, wall colors and the scenery around the arena. Generated levels 31–100 alternate mirrored layouts,
so no two levels share a floor plan.

## Difficulty

`src/game/difficulty.ts` gives every level a smoothly rising enemy skill (fire rate, bullet speed, aim) from
level 1 to 100, then corrects each level's enemy strength and timer toward a smooth target curve, so levels
no longer zig-zag. Levels 1–3 are never made harder than designed.

## Economy

See `src/game/economy.ts` and `src/game/meta.ts`. Campaign payouts grow gently (≈$4k on level 1 → ≈$26k on level 100
including smash and time bonuses). Upgrades cost ×2.9 per level, perks $15k–75k, skins $5k–160k, so upgrades are
usually maxed around levels 50–65 and the last skins around level 80 — progress keeps pace with the difficulty.
Failed heists bank 50% of the loot.
