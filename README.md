<h1 align="center"><img src="docs/images/patrons-favour.png" alt="Patron's Favour" width="480"></h1>

Two tools for tabletop GMs who keep their notes in Obsidian. Each works without the other, and both run on your own computer.

- **Set up a vault:** folders, note templates and a campaign dashboard, for a new campaign or a vault you already have.
- **Make a trailer:** turn a session or campaign note into a video for your players, without spoiling the story.

## Install it on Windows

Download `Patrons-Favour-Setup.exe` from the [releases page](https://github.com/EditionTree/patrons_favour/releases) and open it. It works on 64-bit Windows 10 and 11, installs for you alone, and brings everything it needs. Then open **Patron's Favour** from the Start menu.

Windows may say "Windows protected your PC", because the installer isn't signed. If you got the file from this repository, choose **More info**, then **Run anyway**.

Your trailers are kept in `Videos\Patrons Favour`. Removing the program from Windows Settings leaves them, and your vaults, alone.

## Run it from this folder

This works for anyone, and is the only way on a Mac or Linux for now. You need [Node.js 22+](https://nodejs.org). To make trailers you also need [FFmpeg](https://ffmpeg.org/download.html), and Chrome or Edge. In this folder, run:

```bash
npm install
npm start
```

The first line is only needed once. The second opens a page in your browser with both tools. No AI is needed, and nothing is uploaded.

## Set up a vault

Choose **Set up a vault** on the start page. For a new campaign, give its name and where to keep it. For a vault you already have, you see what will be added first.

A new vault has folders, a template for each kind of note, and a **campaign dashboard**: one board with a how-to guide, the campaign overview, player characters, sessions, NPCs, locations, factions, and a check of what players may be shown. The panels are live lists, so a new note appears by itself and clicking a name opens it. It uses Obsidian's own Canvas and Bases, so there are no plugins to install, but you need Obsidian 1.9.10 or newer. The board shows secrets: keep it off a shared screen.

It never overwrites a file. To do the same from the command line:

```bash
node engine/cli.mjs vault new "My Vault" --title "The Drowned Coast"
node engine/cli.mjs vault dashboard "My Existing Vault"
```

To see one filled in, open [examples/vault](examples/vault/) in Obsidian.

## Make a trailer

1. Choose your vault and a note. There is an [example vault](examples/vault/) to try.
2. Highlight the sentences and pictures your players may see. Add people, places or your last session from other notes. Everything else stays secret.
3. Pick the type, mood, pace, length and voice. Suggestions from your note are filled in.
4. Change the words, pictures and order of the scenes. Add props, sounds and transitions, and play it all back.
5. Check the words for spoilers, then make the video.

It uses your own words and pictures and doesn't need AI. It runs on your computer, uploads nothing and never changes your vault. Trailers are kept in `Videos\Patrons Favour`, or in `trailer-output/` if you run it from this folder. Share only `trailer.mp4`, because the other files there contain spoilers.

The computer voice is optional. The Studio offers to download it (about 420 MB), and it then runs on your computer. It brings its own private copy of Python and doesn't touch any other. On a Mac, which is untested, it may also need Apple's command line tools.

Prefer the command line? [Everything works from there too](engine/README.md).

## The Claude Code skill

The original version, for Claude Code, is adapted from [brag](https://github.com/latent-spaces/brag) (MIT). You don't need it for either tool. It makes a short trailer from one note:

```
/trailer "path/to/Session 12.md"
```

See [an example](examples/the-drowned-bell/) made from the [example vault](examples/vault/).

Copy `skills/trailer` (and `skills/trailer-slim`, if you want it on its own) into `~/.claude/skills/`. You need Node.js 22+ and FFmpeg. The full workflow also uses Hyperframes, which `npx hyperframes doctor` checks.

## How spoilers are kept out

In the app, you pick what players see, sentence by sentence. A secret note stays locked unless you unlock it for that one trailer, and even then only what you highlight is used and its name stays hidden until you allow it. `## GM Only` sections and `%% comments %%` can never be picked. Secret names are only recognised when written in full, so look out for nicknames.

From the command line and in the Claude Code skill, your headings and properties decide instead. A script reads the vault, and the model never does. It writes `player-safe-source.md`, and the trailer is made from that file alone. You check it before anything is rendered. What was held back is listed in `gm-report.md`, which the model is told not to open.

Note text is hidden unless you put it under a `## Player Safe` heading or in a property meant for the screen, such as `hook`. A session's `## Premise` and `## Trailer beats` also count as player-facing. The full rules and all the properties are in [note-schema.md](skills/trailer/references/note-schema.md).

## Coming from OneNote

Use Obsidian's official [Importer](https://obsidian.md/help/import/onenote) plugin. It reads a signed-in Microsoft account, or `.onepkg` and `.one` files with no account. Then:

1. On the start page, choose **Set up a vault**, then **Sort my notes**, and open your vault. Read each note and say what it is, or set a whole folder at once. Plain folder names, such as NPCs or Locations, are filled in for you to check.

   Nothing changes until you press **Sort**. It then adds properties at the top of those notes, without touching your writing or moving anything. Everything except sessions and campaign notes starts as `secret: true`. A copy of each note is kept outside the vault, and **Undo the last sort** puts them back.

   You can also do a folder from the command line. Without `--write` it only shows what would change, and it keeps no copies.

   ```bash
   node engine/cli.mjs vault tag "My Vault/NPCs" --type npc --write
   ```
2. That's all a trailer made in the app needs: you highlight what players may see as you make it. For the command line or the Claude Code skill, also set `secret` to `false` and fill in `hook` on each note you want to use.
3. Check long page titles, because imported titles have been [reported cut short](https://github.com/obsidianmd/obsidian-importer/issues/710). A secret note's name can only be redacted if the title is complete.
4. Read `gm-report.md` on the first run to see what was held back.

## Layout

| Path | What it is |
|---|---|
| `engine/` | notes to storyboard to video, without AI; `engine/studio/` is the browser page |
| `installer/` | makes the Windows installer; GitHub runs it after each change |
| `docs/SPEC.md` | what this is becoming, and what is left |
| `skills/trailer/` | full skill: story, Hyperframes, narration |
| `skills/trailer-slim/` | single-file version for newer models, which `/trailer` switches to on its own |
| `skills/trailer/scripts/prepare_source.mjs` | the spoiler filter |
| `skills/trailer/assets/` | music and sound effects; the default music there needs a [credit](skills/trailer/assets/README.md) |
| `scripts/` | tools that made the bundled audio and the example art |
| `tests/` | `node --test tests/*.test.mjs` |

`trailer/slim.md` and the filter script are duplicated into `trailer-slim/`. After changing either, copy it across; a test fails if they differ.
