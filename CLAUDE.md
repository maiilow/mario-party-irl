# Countdown Cove companion app

Read `CONCEPT.md` before writing any code. Look at the pictures in `design/` before building a screen.

- `board.json` is the only source for spaces, routes, shops and Star spots. Never retype or edit it by hand.
- Every amount, price, item, event and character name belongs in `game.config.ts`, never inside a component.
- The server owns the game state. Clients send actions and show what the server returns.
- Every change to the state goes through one reducer, is logged and can be undone.
- Build in the phases listed in `CONCEPT.md`. After each phase, run the tests, say how to try it, and stop.
- Rules marked OPEN are not decided. Use the default, keep it in the config, and do not invent further rules.
- The companion app lives in `companion-app/`. All commands run from there.
- Do not use Nintendo artwork, music, or logos. Character names are used as identifiers only.
- After each meaningful change, commit and push to the remote.
