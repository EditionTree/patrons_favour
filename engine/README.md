# Trailer engine

Turns a storyboard file into a video on your own computer. No AI, no account, nothing uploaded.

**You need** [Node.js 22+](https://nodejs.org), [FFmpeg](https://ffmpeg.org/download.html), and Chrome or Edge. Then run `npm install` once in this repository.

```bash
node engine/cli.mjs check  my-trailer/trailer.json   # finds mistakes
node engine/cli.mjs stills my-trailer/trailer.json   # one picture per scene, in stills/
node engine/cli.mjs script my-trailer/trailer.json   # lines to record, and what to call each file
node engine/cli.mjs render my-trailer/trailer.json   # makes trailer.mp4
```

Scenes you haven't changed are reused from `.trailer-cache/`, which is safe to delete. Start by copying [the example](../examples/drowned-bell-cinematic/).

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
| `eyes` | eyes open, blink, stare and vanish | `where` (`bed` or `dark`), `openAt`, `closeAt`, `colour`, `pupil` (`slit` or `round`) |
| `title` | the last card | **`title`**, `subtitle`, `date`, `credit`, `emblem` (light on black), `spin`, `backdrop` |

`room` and `flow` also take `camera`: `{ "from": [x, y, zoom], "to": [x, y, zoom] }`, where zoom 1 just fills the frame. Every scene takes `fadeIn` and `fadeOut`.

### Captions

`text` (`\n` for a new line), `at`, `until`, `place` (`low`, `centre`, `high`, `left`, `right`) or `x` and `y`, `size`, `italic`, `colour`, `pace` (seconds between words).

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
