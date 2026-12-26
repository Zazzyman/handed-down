# Kim’s Recipes

A recipe book for your phone. Everything you type stays on your own phone. There is no account, no ads and nothing to pay for.

## What it does

- Add recipes by typing, by pasting text, or from a photo of a handwritten card
- Make half, double, triple or any number of servings, in real kitchen amounts
- Cook mode: one big step at a time, several named timers, the screen stays on, and it can read steps aloud
- Plan the week and turn it into one shopping list
- Keep the story behind a recipe, written or recorded
- Save how each cooking turned out, with a photo and stars from everyone
- Share one recipe or the whole book as a file
- Print the whole book as a PDF cookbook
- Back up and restore, photos and recordings included
- Eight cloth covers, light and dark, three text sizes, and buttons for either hand
- Short animations: the book opens, pages turn, presents unwrap. They can be turned off, and they stay off for anyone whose phone is set to reduce motion
- Works without internet once it is on the home screen

Phones don't sync with each other. Each one keeps its own book.

An alarm can't sound while the phone is locked or the app isn't on screen. The timer stays right and says so when you come back.

## How it is made

Plain HTML, CSS and JavaScript. Nothing to install and nothing to build. No outside code, fonts or services.

- After changing any app file, run `python tools/stamp.py`. Phones notice an update only when `sw.js` changes.
- `python tests/test_logic.py` checks scaling, shopping lists, step matching and pasted recipes.
- `python tests/test_app.py` uses the whole app on make-believe phones. It needs Python and Google Chrome.
- `python tests/test_update.py` fills a book in an earlier version, updates it, and checks that nothing changed.
- `python tools/icons.py` draws the icons again, and `python tools/cloth.py` weaves the cover cloth.
