<p align="center"><img src="docs/img/jordie-readme.jpg" alt="Jordie's Adventure: Jordie leaps toward Dusty, who waits on an oak bough below the Squirrel King at sunset over Acorn Hollow" width="100%"></p>

A gentle storybook jumping game for phones and computers. The Squirrel King has
carried Dusty off to the Squirrel Keep, and Jordie sets out through wood, down
and cavern to bring Dusty home, jumping fences, brambles and gaps along the way.

A tribute to the feel of early-80s console jumping games, made as an original
game with its own characters, art, music and design.

## Play

**<https://harpmudd.github.io/jordies-adventure/>**

Nothing to install. It runs in the browser:

| Where | How to run |
|---|---|
| iPhone / iPad | Open the address in Safari. For full screen, tap Share, then **Add to Home Screen**. |
| Android | Open the address in Chrome. For full screen, open the menu, then **Add to Home screen**. |
| Computer | Open the address in any current browser. |

It works upright or sideways on a phone. The game updates itself when you open
it: **Settings > Get the latest version** fetches a new version straight away
(and starts you back at the title).

## How to play

Cross each screen from left to right. Jump the fences, mounds, brambles, spikes
and gaps, duck under low bats, and keep your feet down when a hawk flies high.
Reach the Squirrel Keep and Dusty is home. Then the Squirrel King snatches
Dusty again, and the next journey is harder and more dangerous.

- **Jump:** standing still you go straight up; running, you hop forward.
- **Big leap:** tap jump again in the air, or just as you land.
- You cannot steer in mid-air, and one knock costs a try. You start with five.
- Energy drains as you go. Reaching a new land refills it and pays a bonus.
- Treats hang over hurdles and gaps. Jump through them for extra points.
- Cardinals and chipmunks are friends and never hurt you.

| Level | What it's like |
|---|---|
| Easy | Fewer, slower creatures and more energy |
| Normal | The classic game (the default) |
| Hard | More, faster creatures |

On every level the game builds as you go: creatures get quicker in the later
lands and on each new journey.

### Controls

| Action | Touch | Keyboard | Gamepad |
|---|---|---|---|
| Walk | ← → buttons | ← → / A D | D-pad / left stick |
| Jump | Jump button | Space, ↑, W or Z | A or B, or D-pad ↑ |
| Duck | ↓ button | ↓ / S | D-pad / stick down |
| Pause | Pause button | P or Esc | Start |

**Music** turns the music off and on, and **Leave** saves your place and offers
**Quit to title**. **Settings** has music, sounds, button size, which side the
jump button is on, Jordie's outfit and picture instructions.

On a phone held upright the view is closer and follows Jordie. Sideways, or on a
computer, the whole screen shows.

## Saving and high scores

Your settings are saved in the browser. If you leave partway through a game, you
can carry on from the land you reached. Once you run out of tries, the next game
starts from the beginning.

**High scores** is on the title screen. The top ten are shared by everyone who
plays at the address above. After a game, type your name and tap **Add my
score**; a top-ten score then flashes in its place on the list. A name is
required, and the game remembers it on that device for next time. The list is
public: it is kept in [scores.json](../../blob/scores/scores.json) in this
repository.

From December 1 to Christmas Day the game dresses up for Christmas.

## Running and testing it yourself

The game is plain HTML and JavaScript with no build step.

- Run it: `python -m http.server`, then open <http://localhost:8000>. Add
  `?touch` to show the touch buttons on a computer.
- Before publishing, `python tools/stamp.py` gives the build a new version number
  so phones fetch every file afresh.
- `node tools/solve.js` checks that every screen can be beaten.
- `node server/test.mjs` tests the high-score keeper, a small Cloudflare
  Worker in `server/`.

## Credits

- At Christmas the title music is either "Deck the Halls", a traditional Welsh carol, or "Jingle Bells" (James Pierpont, 1857). Both are in the public domain.
- On January 1 and 2 the title music is "Auld Lang Syne", a traditional Scottish song in the public domain.
- Lettering: [Berkshire Swash](https://fonts.google.com/specimen/Berkshire+Swash)
  by Brian J. Bonislawsky (Astigmatic) and
  [Grandstander](https://fonts.google.com/specimen/Grandstander) by the
  Grandstander Project Authors (Etcetera Type Co), both bundled under the
  SIL Open Font License (see [fonts/](fonts/)).
