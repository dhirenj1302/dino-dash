# Aaryan & Jamie's Dino Dash

Cloudflare Pages game with a shared D1 leaderboard.

## Database

Database name: `dino-dash-scores`

Database ID: `d4ebb32e-e0ba-422b-9cbf-23a1cdd16cd1`

Run the contents of `schema.sql` once in the Cloudflare D1 console.

## Cloudflare Pages binding

Create a D1 binding with the exact variable name:

`DB`

Select the `dino-dash-scores` database, save, and redeploy.

## Build settings

- Framework preset: None
- Build command: leave blank
- Build output directory: `.`

## Privacy

Only nicknames and game scores are submitted. Selfies stay in the player's browser and are never sent to the server.
