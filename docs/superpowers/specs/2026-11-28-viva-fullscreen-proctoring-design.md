# Viva full-screen proctoring — design (approved 2026-11-28)

**Problem:** students copied answers using split screen during the AI Mentor viva.

## Behaviour
- **Start:** clicking Start (MCQ or Descriptive) requests full screen. The request is made in the click itself, because browsers need a user gesture. The rules banner reads: "Full screen required. Leaving full screen, split screen or switching tabs counts as a warning. The 3rd warning ends the test."
- **Warnings:** all of these go to the existing server counter (`tabSwitches`), so reloading the page doesn't reset them:
  1. Leaving full screen.
  2. Split screen: the window is under 85% of the screen width, or under 75% of the screen height. The height check is skipped while a text box has focus, because a phone keyboard shrinks the window.
  3. Switching tabs or minimising (as today).
  4. Losing focus for more than 2 s.
- **One leave = one warning:** a warning opens an "away" episode. Nothing else counts until the student is fully back: visible, focused, not split, and in full screen if the test started in full screen.
- **While away:** the questions are hidden behind "⚠ Warning N of 3: you left the test window" and a [Return to full screen] button. Answers stay saved. When the student is back, the questions show again. The 3rd warning ends the test as today.
- **No full screen** (iPhone Safari, or Google's frame blocks it): the test runs without full screen. Split-screen, focus and tab warnings still count. The server records "No full screen (device)", and faculty results show it.
- **Unchanged:** copy/paste/right-click blocking, the 3-warning limit, and the end-of-test flow (queued answers are sent first, then the results open).

## Limits
- A second device (such as a phone) can't be detected.
- Clicking Google's own banner above the app counts as losing focus.
- Check first on the sandbox that Google's frame allows full screen.
