# Trailer engine

Turns a storyboard file into a video on your own computer. No AI, no account, nothing uploaded.

**You need** [Node.js 22+](https://nodejs.org), [FFmpeg](https://ffmpeg.org/download.html), and Chrome or Edge. Then run `npm install` once in this repository.

```bash
node engine/cli.mjs new    "My Vault/Sessions/Session 12.md" --out my-trailer   # first storyboard from your notes
node engine/cli.mjs check  my-trailer/trailer.json   # finds mistakes
node engine/cli.mjs stills my-trailer/trailer.json   # one picture per scene, in stills/
node engine/cli.mjs script my-trailer/trailer.json   # lines to record, and what to call each file
node engine/cli.mjs render my-trailer/trailer.json   # makes trailer.mp4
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
- `gm-report.md`, what was held back. It contains spoilers.
- `withheld.json`, the names of secret notes in scrambled form. `check` uses it to refuse a line that names one. It can't catch a nickname that isn't in the note's `aliases`, or a hint.

A long text is cut to fit. Whole paragraphs stop at a redacted name, because what follows is probably about the secret.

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
| `room` | a picture whose lamps flicker, and can go out; with no lights, a slow push-in | **`image`**, `lights` (`x`, `y`, `radius`, `outAt`; up to 16) |
| `flow` | part of a picture swirls: sea, sky, portal | **`image`**, `opening` (outline points) or `mask` (white moves), `centre`, `clockwise`, `speed`, `flashes` (times), `flashAt` (`[x, y, radius]`) |
| `page` | candlelit parchment with an engraving; best with light-coloured drawings | `image`, `side`, `scale` |
| `ink` | words written as you watch | caption `perLetter` |
| `float` | a book, letter or relic hanging in space | `image`, `backdrop` |
| `shards` | broken pieces of pictures | **`images`** |
| `figure` | a bright drawing on black becomes a figure of light, turns cold, crumbles to dust | **`image`**, `backdrop`, `side`, `coldAt`, `dustAt` |
| `shaft` | falling down a stone shaft | `vein` (`[r, g, b]`) |
| `corridor` | walking through winding stone corridors | `speed`, `stone` (three numbers, 0 to 1) |
| `mist` | mist over dark water, for when there is no picture | `tint` (three numbers, 0 to 1), `seed` (moves the light) |
| `eyes` | eyes open, blink, stare and vanish | `where` (`bed` or `dark`), `openAt`, `closeAt`, `colour`, `pupil` (`slit` or `round`) |
| `title` | the last card | **`title`**, `subtitle`, `date`, `credit`, `emblem` (light on black), `spin`, `backdrop` |

`room` and `flow` also take `camera`: `{ "from": [x, y, zoom], "to": [x, y, zoom] }`, where zoom 1 just fills the frame. Every scene takes `fadeIn` and `fadeOut`.

### Captions

`text` (`\n` for a new line), `at`, `until`, `place` (`low`, `centre`, `high`, `left`, `right`) or `x` and `y`, `size`, `italic`, `colour`, `pace` (seconds between words), `silent` (leaves the line out of `script`).

### Voice

Record each line and save it under the name `script` gives you, such as `voice/hall-1.wav` (mp3, m4a, ogg and flac also work). Set `"delivery": "whisper"` on a caption for a breathier treatment. For a free computer voice, see the top of [voice.py](voice.py).

### Sound

- **Sounds:** `boom`, `bell-toll`, `heartbeat`, `drone`, `braam`, `riser`, `hit-drum`, `whoosh-in`, `whoosh-by`, `thunder`, `puff`, or your own file. `gain` is in decibels.
- **Music:** `file`, `scene` and `at` (when it starts), `until` (the scene it runs to the end of), `from` (where in the track to start), `fadeIn`, `fadeOut`, `gain`, `speed`, `tone` (cuts brightness above this frequency). It dips under speech on its own. Two tracks are [bundled](music/README.md) and need a credit.

## What worked

- Slow, low and flat sounds mysterious. A lively voice or a drum beat breaks the mood.
- Keep the music going. Total silence sounds like a fault.
- Build around one strong thing: a rhyme, a quote, a promise.
- Check what pictures give away, not just words.

## Settings

`TRAILER_BROWSER` and `TRAILER_FFMPEG` point to those programs if they aren't found. `TRAILER_WORKERS` sets how many scenes are drawn at once.

## Licences

Code is MIT. The IM Fell fonts are under the [SIL Open Font License](fonts/OFL.txt). Music and sounds have [their own](music/README.md) [terms](../skills/trailer/assets/README.md).
