# Controls

Movement and aiming are independent. Firing never needs a second button: holding an
aim direction fires, and a plain fire button with no aim direction shoots at the nearest
member of staff. The Rating Rifle never reloads (0.15). A pick-up weapon reloads by itself when its magazine is
empty; the HUD shows RELOAD and a RELOADING tag appears over the contestant.

## In the show

| | Move | Aim and fire | Fire at nearest | Dodge | Pause |
| --- | --- | --- | --- | --- | --- |
| Controller | Left stick or D-pad | Right stick (fires while pushed) | RT, RB, X, Y or B | LT, LB or A | Menu (Start), View, or both sticks clicked together |
| Keyboard and mouse | W A S D | Move the mouse, hold left button | F, E or left Ctrl | Space or left Shift | Esc or P |
| Keyboard only | W A S D | Arrow keys (fires that way) | F, E or left Ctrl | Space or left Shift | Esc or P |
| Touch | Left thumb anywhere on the left half | Hold right thumb to fire, drag to aim | Hold without dragging | DASH button | Pause button, bottom right |

## On an Xbox, in the Edge browser (0.16)

The console's browser uses the controller as a mouse pointer until it is told otherwise, and the
game cannot change that itself. A gold notice at the top of the screen says what to do:

1. Press **A** once anywhere on the game while the pointer is showing. That click is what lets the
   sound start (a controller button on its own is not enough for a browser).
2. Hold the **Menu** button and choose **Use game controls**. Now the sticks and buttons are the
   game's, and B no longer means "back".
3. Hold the **View** button for full screen.
4. To pause, click **both sticks together** (the browser keeps a held Menu or View press for itself).

The game also asks the browser for the controller by itself and guards the B button's "back"; if
the console honours that, step 2 is not needed and the notice simply never asks for it.

GRAPHICS starts on MEDIUM on the console. If the picture ever drops out, reload the page: the game
will have set GRAPHICS to LOW. Not tested on a console: see `scripts/xbox-check.mjs`.

## Two contestants on one screen

| Set-up | Contestant 1 | Contestant 2 |
| --- | --- | --- |
| Two controllers | First controller | Second controller |
| One controller | Keyboard and mouse | The controller |
| No controller | W A S D, mouse to aim and fire, Space to dodge | Arrow keys to move, I J K L to fire that way, right Shift to dodge |

The main menu shows which device each contestant is using before PLAY.

## Menus

| | Move | Choose | Back |
| --- | --- | --- | --- |
| Controller | Left stick or D-pad | A | B |
| Keyboard | Arrow keys or W A S D | Enter or Space | Esc |
| Mouse or touch | Point | Click or tap | BACK button |

In the commercial break the three sponsor adverts sit side by side: left and right to
move between them, then choose.

## Testing switches (not for players)

`?xbox` switches on the Xbox layout and notices on any device. `?test` exposes `window.__deadair` (world, view, `start(n)`, `setBot(on)`, `skip()`, `fast(seconds)`).
`?autostart=1` or `?autostart=2` skips the menu. `?bot` lets the scripted contestant play.
