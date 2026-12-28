# Trailer engine

Turns a storyboard file into a video on your own computer. No AI, no account, nothing uploaded.

**You need** [Node.js 22+](https://nodejs.org), [FFmpeg](https://ffmpeg.org/download.html), and Chrome or Edge. Then run `npm install` once in this repository.

The easiest way in is the Studio, a page in your browser: run `npm start` and choose **Make a trailer**. Everything it does is saved in `trailer.json`, so you can also work by hand:

```bash
node engine/cli.mjs new    "My Vault/Sessions/Session 12.md" --out my-trailer   # first storyboard from your notes
node engine/cli.mjs check  my-trailer/trailer.json   # finds mistakes
node engine/cli.mjs stills my-trailer/trailer.json   # one picture per scene, in stills/
node engine/cli.mjs script my-trailer/trailer.json   # lines to record, and what to call each file
node engine/cli.mjs render my-trailer/trailer.json   # makes trailer.mp4
node engine/cli.mjs render my-trailer/trailer.json --phone   # makes trailer-phone.mp4, a tall one
node engine/cli.mjs discord my-trailer/trailer.json   # makes trailer-discord.mp4 from the finished video, under 20 MB
```

Scenes you haven't changed are reused from `.trailer-cache/`, which is safe to delete.

## From notes to a storyboard

`new` runs the spoiler filter on a session or campaign note, then places your own words and pictures with a template. It never writes new lines.

| Template | For | Starts from |
|---|---|---|
| `intro` | the next session | a session note |
| `recap` | "previously on", then what comes next | a session note with `previously`; put what happened under `## Player Safe` in the last session |
| `promo` | the whole campaign | the campaign note |
| `oneshot` | a single evening | a session note |

Leave out `--template` and it picks `promo` for a campaign note, `oneshot` when `format` is `oneshot`, and `intro` otherwise. Without `--out` the project goes in `trailer-output/`. It won't write into a folder that already has something in it.

The project folder holds:

- `trailer.json`, the storyboard to edit. Your trailer beats are listed under `notes`, as reminders.
- `player-safe-source.md`, everything the trailer was allowed to know. **Read it before you share anything.**
- `player-view.json`, only when you chose what players see in the Studio: what you picked.
- `gm-report.md`, what was held back. It contains spoilers.
- `withheld.json`, the names of secret notes in scrambled form. `check` uses it to refuse a line that names one. It can't catch a nickname that isn't in the note's `aliases`, or a hint.

A long text is cut to fit. Whole paragraphs stop at a redacted name, because what follows is probably about the secret.

## Mood, pace and length

```bash
node engine/cli.mjs new "My Vault/Campaign.md" --mood epic --pace fast --length 60 --out my-trailer
```

| Mood | Feels like |
|---|---|
| `mysterious` | slow bells, moonlit mist, old print |
| `dread` | cold, wrong and closing in |
| `epic` | brass, drums, embers and carved letters |
| `whimsical` | light, playful and a little magical |
| `sombre` | grief, memory and quiet strings |

`--pace` is `slow` (7 to 10 seconds a scene), `steady` (5 to 7) or `fast` (3 to 5). `--length` is in seconds. It uses as much of your note as fits, so a short note makes a shorter trailer. Without these, the mood comes from the note's `tone` property, the pace follows the mood, and the length depends on the template.

In `trailer.json` they are `style` and `pace`. `font` (`fell`, `cinzel`, `almendra`, `cormorant`) and `soundtrack` (the name of a mood) change the lettering or music alone. One track plays all the way through; `flow` can be `second` (the mood's other track), `free` (one that needs no credit), or `blend` or `cut`, which change at the scene named in `turn`. In the Studio you can add your own track, kept as `tune` and played when `flow` is `own`. `ends` (`normal`, `long`, `none`) sets how the music starts and finishes. The timings and music are worked out when the draft is written or when the Studio saves it, so if you edit by hand, change those yourself.

## The storyboard

Keep pictures and recordings in the same folder as `trailer.json`. Files outside it are refused.

```json
{
  "scenes": [
    {
      "id": "hall", "effect": "room", "seconds": 8, "image": "images/hall.jpg",
      "lights": [{ "x": 494, "y": 228, "radius": 170, "outAt": 4.8 }],
      "captions": [{ "text": "The lamps are\ngoing out.", "at": 1.2 }],
      "sounds": [{ "name": "drone", "at": 0 }]
    }
  ],
  "music": [{ "file": "my-music.mp3", "until": "hall" }]
}
```

Times are seconds from the start of the scene. Positions are in pixels of your picture.

### Effects

| Effect | What it does | Options (**bold** is required) |
|---|---|---|
| `backdrop` | a painted place in layers, with near things moving past far ones: water runs, clouds drift, lamps flicker | **`place`** (`coast`, `forest`, `mountains`, `ruins`, `tavern`, `crypt`, `city`, `palace` or `throne`), `move` (`in`, `out`, `left`, `right` or `up`) |
| `room` | a picture whose lamps flicker, and can go out; with no lights, a slow push-in | **`image`**, `lights` (`x`, `y`, `radius`, `outAt`; up to 16) |
| `flow` | part of a picture swirls: sea, sky, portal | **`image`**, `opening` (outline points) or `mask` (white moves), `centre`, `clockwise`, `speed`, `flashes` (times), `flashAt` (`[x, y, radius]`) |
| `page` | candlelit parchment with an engraving; best with light-coloured drawings | `image`, `side`, `scale` |
| `ink` | words written as you watch | caption `perLetter` |
| `float` | a book, letter or relic hanging in space | `image`, `backdrop` |
| `shards` | broken pieces of pictures | **`images`** |
| `figure` | a bright drawing on black becomes a figure of light, turns cold, crumbles to dust | **`image`**, `backdrop`, `side`, `coldAt`, `dustAt` |
| `puppets` | a shadow play on lamplit paper | `play`, `lead`, `other`, `behind`, `lamp` (see Shadow puppets) |
| `cards` | fortune cards dealt onto a cloth and turned over | `cards`, `cloth` (see Fortune cards) |
| `book` | a pop-up storybook, with the words printed on its pages | `book` (see Pop-up storybook) |
| `shaft` | falling down a stone shaft | `vein` (`[r, g, b]`) |
| `corridor` | walking through winding stone corridors | `speed`, `stone` (three numbers, 0 to 1) |
| `mist` | mist over dark water, for when there is no picture | `tint` (three numbers, 0 to 1), `seed` (moves the light) |
| `dark` | plain darkness, for words, props or drawn effects | `ground` (two colours, top and bottom) |
| `eyes` | eyes open, blink, stare and vanish | `where` (`bed` or `dark`), `openAt`, `closeAt`, `colour`, `pupil` (`slit` or `round`) |
| `roll` | a twenty-sided die tumbles across a table and lands on a number; 20 shines gold and 1 turns red | `roll` (1 to 20, usually 20) |
| `title` | the last card | **`title`**, `subtitle`, `date`, `credit`, `emblem` (light on black), `spin`, `backdrop` |

`room` and `flow` also take `camera`: `{ "from": [x, y, zoom], "to": [x, y, zoom] }`, where zoom 1 just fills the frame. Every scene takes `fadeIn` and `fadeOut`.

### Someone in the scene

A figure can stand in a `backdrop`, `room`, `flow`, `mist`, `dark` or `corridor`. The list is in [figures.js](figures.js).

- `"who"`: `stranger`, `knight`, `keeper` or `traveller`, or a creature: `dragon`, `rider` (a skeleton on horseback), `hydra`, `fiend` or `griffin`.
- `"arrive"`: `dark` (a black shape that the light reaches), `eyes` (only the eyes, then the rest) or `shadow` (its shadow passes, and it is never seen). Leave it out for someone who is there from the start.
- `"stand"`: `left`, `middle` or `right` (usual).
- `"near"`: `near`, `middle` (usual) or `far`.

A first draft never adds one, because a stranger in a scene can give something away.

### The GM's own characters

The Studio cuts these out of the GM's own pictures. Each is kept in `Characters`, beside the trailers, and copied into the `people` folder of any trailer that uses it. `trailer.json` then lists it under `"people"`, and its id works wherever a figure's does: `"who"`, `"lead"`, `"other"`, a card's `"who"`, and a book's `"left"` and `"right"`.

```json
{ "people": { "own-3f9a02c1d7": { "label": "Captain Vey", "image": "people/own-3f9a02c1d7-1a2b3c4d.webp", "puppet": "people/own-3f9a02c1d7-1a2b3c4d-puppet.webp", "wide": 510, "mid": 293, "beast": false, "eyes": [[0.61, 0.12]], "parts": [{ "kind": "strike", "cut": [[0, 200], [250, 200], [250, 400]], "at": [250, 300] }] } } }
```

- Both pictures face left. `"wide"` and everything in `"parts"` are in thousandths of the picture's height, and `"mid"` is where the middle of the body is.
- `"parts"` are the pieces that bend as a puppet: the loop to cut along, the pin it turns on, and `"kind"`: `head`, `strike`, `arm`, `leg` or `sway`.
- `"eyes"` are where they glow for `"arrive": "eyes"`, from 0 to 1 across and down. Without them, the character steps out of the dark instead.

`cutout.js` finds the outline from the colours inside and outside the box. It's ordinary arithmetic, with no AI model. A connected AI is told that a scene has one of these characters, but not the name.

### Drawn in ink

```json
{ "effect": "backdrop", "place": "ruins", "begins": "ink", "seconds": 11 }
```

With `"begins": "ink"`, a scene starts as a drawing. The pen draws it line by line, colour spreads through it, and then the picture starts to move. It works with `backdrop`, `room`, `float` and `flow`, so it can draw your own pictures too, and it draws anyone standing there. Clear shapes make better drawings than soft or blurry pictures. `"inkFor"` is how many seconds all of that takes: 5.4 if left out, or shorter in a short scene. Have the words start near the end of it.

### Shadow puppets

```json
{ "effect": "puppets", "play": "attack", "lead": "knight", "other": "dragon", "behind": "castle", "lamp": "moon", "seconds": 8 }
```

- `"play"`: `journey`, `meeting`, `attack`, `fall` or `wakes`. A play fills its scene, however long that is, and needs about 6.5 seconds.
- `"lead"` is the only puppet, or the first of two. `"other"` is the second, for `meeting` and `attack`, and it is the one that strikes. They are the same figures as in "Someone in the scene".
- `"behind"`: `hills` (the default), `forest`, `castle` or `sea`. At sea, people stand in boats.
- `"lamp"`: `amber` (the default), `moon` or `blood`.

The puppets' joints are in `puppets.js`. Their pictures are the figures, pierced by `scripts/make_figures.py` so the lamp shines through.

### Fortune cards

```json
{ "effect": "cards", "cloth": "crimson", "cards": [{ "who": "knight", "name": "The Drowned King" }, { "prop": "crown", "way": "reversed" }, { "prop": "d20", "way": "down" }] }
```

- `"cards"` has one to three cards, dealt left to right. Each shows exactly one of `"prop"`, `"who"`, `"place"` or `"image"`, and `"name"` is written along the bottom, in up to 30 letters.
- `"way"` is `up` if left out, `reversed` for upside down, or `down` to stay face down. Players never see what is on a card that stays down, but the file would still say, so the app keeps nothing on it.
- The first card turns with the first words, the second with the second, and so on. A card without words of its own turns soon after the one before.
- `"cloth"` is `violet`, `crimson`, `green` or `black`.
- A sound with `"when": "cards"` plays as each card lands and turns.

The cards are this project's own design, drawn by `card-art.js`.

### Pop-up storybook

```json
{ "effect": "book", "book": { "title": "Tales of the Coast", "place": "coast", "front": "sea", "left": "knight", "right": "dragon" } }
```

- Each scene is two facing pages. The first opens the cover. If the scene before is a storybook too, the page turns instead, whatever `"transition"` says.
- `"book"` needs either `"place"` (a painted place) or `"image"` (your own picture) for the back.
- `"front"` is the cut paper in front of it: `forest`, `meadow`, `sea`, `graves` or `hall`. At sea, people stand in boats.
- `"left"` and `"right"` are who stands there, if anyone.
- `"title"` goes on the cover, in up to 40 letters. Only the first scene of a book shows it. Without one, the title card's title is used.
- Two pages hold about 240 letters. On a phone video the words go under the book, where they're big enough to read.

`book-art.js` draws it with WebGL 2.

### Light and weather

These work on any look except `page`, `ink` and `title`, so they suit your own pictures too. Both are in [backdrops.js](backdrops.js).

- `"light"`: `dusk`, `night`, `fire`, `cold` or `dread`. Lamps in a `room` or `backdrop` keep their warm colour.
- `"weather"`: `mist`, `fog`, `rain`, `storm`, `snow`, `embers` or `dust`.

### Transitions

`"transition"` at the top of the storyboard sets how every scene becomes the next: `fade` (through black, the default), `blend`, `cut` or `mist`. On a scene, it sets how that one arrives.

`"quality": "best"` at the top makes a 1440p video at 60 frames a second, with lighter compression. Leave it out for 1080p at the storyboard's own `fps`. Best takes about four times as long, and the file is about four times the size.

`"calm": true` at the top reduces flashing: lightning, candles and drawn effects change slowly and softly. `check` warns about a scene that flashes more than three times in a second.

### Props

```json
"props": [{ "name": "d20", "x": 960, "y": 400, "size": 380, "arrive": "draw", "at": 0.5 }]
```

Line drawings that sit on top of the scene and behind the words, up to 6 at a time: `d20`, `dice`, `scroll`, `map`, `book`, `key`, `sword`, `shield`, `bag`, `potion`, `coins`, `candle`, `lantern`, `crown`, `skull` and `tankard`. Use `image` in place of `name` for a picture of your own. `x` and `y` are the middle, on a 1920 by 1080 frame. `arrive` is `fade`, `draw`, `tumble` or `rise`. `turn` is in degrees, and `colour` is optional.

### Drawn effects

```json
"drawings": [
  { "ready": "rune", "x": 0, "y": 0, "size": 1, "strength": 1 },
  { "name": "Lamp", "layers": [
    { "circle": [960, 400, 200], "fill": ["#ffcc66", "#ffcc6600"], "way": "out", "blend": "light",
      "moves": [{ "change": "opacity", "from": 0, "to": 1, "at": 0.2, "takes": 1.5 }],
      "sway": [{ "change": "opacity", "by": 0.1, "every": 0.8, "how": "flicker" }] }
  ] }
]
```

Up to 3 in a scene, over its look and behind its props and words. `ready` is one that comes with the app: `rune`, `portal`, `cracks`, `lightning`, `hand`, `watchers`, `bats`, `embers`, `snow` or `rain`. Otherwise give a `name` and `layers`, back to front. [ready.js](ready.js) has ten worked examples.

- **A layer is one shape:** `path` (an SVG path), `circle`, `oval` or `specks` (many dots), with a `fill`, a `stroke` or both. It can have `blur`, `glow`, `blend`, and `repeat` for many copies.
- **`moves` happen once, `sway` never stops.** Either can change `opacity`, `x`, `y`, `size`, `width`, `height`, `turn` or `shape` (from `path` to `becomes`). `moves` can also `draw` an outline bit by bit. `at` is a part of the scene from 0 to 1, and `takes` is in seconds.
- **`with`** makes a layer follow an earlier one, and **`within`** shows only the part inside it, such as a pupil inside an eye.

[drawing.js](drawing.js) lists every setting and limit. It refuses anything else, and says what is wrong. Nothing in a drawing is run as code.

### Captions

`text` (`\n` for a new line), `at`, `until`, `place` (`low`, `centre`, `high`, `left`, `right`) or `x` and `y`, `size`, `italic`, `colour`, `pace` (seconds between words), `silent` (leaves the line out of `script`).

### Voice

Record each line and save it under the name `script` gives you, such as `voice/hall-1.wav` (mp3, m4a, ogg, flac and webm also work). Set `"delivery": "whisper"` on a caption for a breathier treatment. For a free computer voice, use the Studio, or see the top of [voice.py](voice.py). `"voice": "none"` at the top of the storyboard leaves all recordings out of the video.

### Sound

- **Sounds:** the 30 in [sounds.js](sounds.js), such as `rain`, `swords` and `roar`, or your own file. `at` is in seconds. Or give `when`: `start`, `words`, `end`, `scene` (all through the scene) or `trailer` (all through the trailer). `gain` is in decibels.
- **Music:** `file`, `scene` and `at` (when it starts), `until` (the scene it runs to the end of), `from` (where in the track to start), `fadeIn`, `fadeOut`, `gain`, `speed`, `tone` (cuts brightness above this frequency). It dips under speech on its own. `crossIn` and `crossOut` keep two overlapping tracks equally loud. Fifteen tracks are [bundled](music/README.md). Ten need a credit.

## What worked

- For mystery, slow, low and flat works best. A lively voice or a drum beat breaks the mood.
- Keep the music going. Total silence sounds like a fault.
- Build around one strong thing: a rhyme, a quote, a promise.
- Check what pictures give away, not just words.

## Your own AI

An AI app that supports MCP can work on the trailer that is open in the Studio. The **Connect your AI** page, on the start page, adds it to Claude Desktop, and has the settings for other apps. The connector is `node engine/cli.mjs connect`. What an AI can do is in [ai.mjs](ai.mjs).

## Settings

`TRAILER_BROWSER` and `TRAILER_FFMPEG` point to those programs if they aren't found. `TRAILER_WORKERS` sets how many scenes are drawn at once. `TRAILER_NARRATOR` moves the computer voice, which is normally in `.patrons-favour/narrator` in your home folder.

## Licences

Code is MIT. The props and drawn effects are [CC0](https://creativecommons.org/publicdomain/zero/1.0/). The fonts are under the [SIL Open Font License](fonts/OFL.txt). The [painted places](backdrops/README.md) and [figures](figures/README.md) are public domain. Music and sounds have [their own](music/README.md) [terms](../skills/trailer/assets/README.md).
