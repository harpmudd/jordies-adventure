<p align="center"><img src="docs/img/title.png" alt="Jordie's Adventure" width="720"></p>

A gentle storybook jumping game for phones and computers. The Squirrel King has
carried Dusty off to the Squirrel Keep, and Jordie sets out through wood, down
and cavern to bring Dusty home.

A tribute to the feel of early-80s console jumping games, made as an original
game with its own characters, art, music and design.

## Play

**<https://harpmudd.github.io/jordies-adventure/>**

Nothing to install. It works in a phone browser, upright or sideways, and on a
computer. For full screen on a phone, add it to your home screen:

- **iPhone / iPad:** tap Share, then **Add to Home Screen**.
- **Android:** open the browser menu, then **Add to Home screen**.

## How to play

Cross each screen from left to right. Jump the fences, mounds, brambles, spikes
and gaps, duck under low bats, and keep your feet down when a hawk flies high.

- **Hop:** jump while standing still.
- **Running jump:** jump while running. Lower and shorter than a leap.
- **Leap:** jump, then jump again. This clears wide gaps.
- You cannot steer in mid-air, and one knock costs a try. You start with five.
- Energy drains as you go. Reaching a new land refills it and pays a bonus.
- Treats hang over hurdles and gaps. Jump through them for extra points.

| Level | What it's like |
|---|---|
| Sprout | Gentle: no creatures, no tiring, and as many tries as you like |
| Rambler | The classic game |
| Ranger | Faster creatures |
| Warden | Faster still |

### Controls

| Action | Touch | Keyboard | Gamepad |
|---|---|---|---|
| Walk | ← → buttons | ← → / A D | D-pad / left stick |
| Jump | Jump button | Space, ↑, W or Z | A or B, or D-pad ↑ |
| Duck | ↓ button | ↓ / S | D-pad / stick down |
| Pause | ❚❚ | P or Esc | Start |

♫ turns the music off and on, and ✕ saves your place and silences the game.
**Options** sets sound, button size, which side the jump button is on, and
Jordie's outfit.

## Saving and high scores

Your settings and the farthest land you reached are saved in the browser.

The top ten scores are shared by everyone who plays at the address above, with
the name they typed. The list is public: it is kept in
[scores.json](../../blob/scores/scores.json) in this repository.

From December 1 to Christmas Day the game dresses up for Christmas.

## Running and testing it yourself

The game is plain HTML and JavaScript with no build step.

- Run it: `python -m http.server`, then open <http://localhost:8000>. Add
  `?touch` to show the touch buttons on a computer.
- `node tools/solve.js` checks that every screen can be beaten.
- `node server/test.mjs` tests the high-score keeper, a small Cloudflare
  Worker in `server/`.

## Credits

- "Deck the Halls", played at Christmas, is a traditional Welsh carol.
- Lettering: [Berkshire Swash](https://fonts.google.com/specimen/Berkshire+Swash)
  and [Grandstander](https://fonts.google.com/specimen/Grandstander), from
  Google Fonts.
