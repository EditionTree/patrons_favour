# D&D session trailer skill

`/trailer` turns a GM's Obsidian session note into a short cinematic trailer that the **players** will watch. The skill, its prompts and its assets are the product, not any one video. It is adapted from [brag](https://github.com/latent-spaces/brag) (MIT). `README.md` covers installing and using it.

## Spoiler rules

These outrank everything else.

- Session notes are written for the GM. Treat anything not marked for players as secret.
- When making a trailer, work only from `player-safe-source.md`. Don't read the vault, `Stories` or `gm-report.md`.
- If the filter is unsure about something, it must hide it. Any change to the filter needs a test that tries to leak a secret.
- Don't commit real session notes, or trailers made from them, unless the GM asks. `examples/` is invented.
- In the Studio, the GM picks what players see (`shown` in `prepare_source.mjs`, page in `engine/studio/players.js`). Only text that has been through the filter may be offered. A secret note opens only with `unlocked: true`, for that trailer alone, with nothing picked and its name hidden. That is the GM's decision, and the only exception to "skip secret notes". `tests/players.test.mjs` tries to leak through it; add to it with any change.
- Use images from the vault only. Never generate them.

## Where this is going

`docs/SPEC.md` is the draft plan: a tool that runs on people's own computers, with AI optional. `engine/` is its core. Anything an AI does must also be possible by editing `trailer.json`, so put new abilities in the engine, not in a prompt.

## Working on the code

- Test with `node --test tests/*.test.mjs`. Node 22+. The filter has no dependencies. The engine needs `npm install`, FFmpeg and Chrome or Edge.
- The engine must work on Windows and Mac: no shell commands, no Unix-only paths. GitHub tests every push on Windows (`.github/workflows/windows.yml`). Mac is untested.
- To publish a version: set it in `package.json`, write `docs/releases/v<version>.md`, push `main`, and once its Windows run passes, the GM publishes a release with the tag `v<version>` on GitHub. That starts another run, which adds the installer. Cloud sessions can't push tags. Only do this when the GM asks for a release.
- The icon's pictures are `installer/icon.png` and, for 16 and 20 pixels, `installer/icon-small.png`. `engine/studio/icon.ico` holds every size.
- `installer/build.ps1` makes the Windows program: `launcher.cs` starts `engine/cli.mjs app`, which opens the window. A new folder the program needs must be copied there. `installer/trial.mjs` installs, uses and removes it, and finds buttons by their words, so update it when they change.
- `trailer.json` drafts come from `engine/new.mjs`. A template uses the GM's words exactly and never adds a story line. Every template must pass the leak tests in `tests/new.test.mjs`, and every mood and pace those in `tests/studio.test.mjs`.
- The dashboard is made by `skills/trailer/scripts/dashboard.mjs`, using only Obsidian's own Canvas and Bases. After changing it, delete the generated files in `examples/vault` and run `node engine/cli.mjs vault dashboard examples/vault`. Then open that vault in Obsidian, because tests can't see how it looks.
- The Studio (`engine/studio.mjs`, `engine/studio/`) listens only on 127.0.0.1 and needs the key in its link. Keep the Host, Origin and cookie checks. Never build page HTML from note text: use `h()`. The start page offers two separate tools: vault setup (`engine/studio/vault.js`, using `setup_vault.mjs`) and the trailer Studio. The trailer tool must never write to a vault. Vault setup only adds files, and never replaces one. Sorting (`engine/sort.mjs`, `engine/studio/sort.js`) is the one part that edits a GM's notes: it may only add or change properties, only in notes the GM chose, and only after copying them outside the vault. Any change to it needs a test that undo restores every byte.
- Design the pages for a PC, not a phone. Check them at 1920×950, 1366×650 and half a monitor (960×950). In the scene editor, the preview and the words must be visible together without scrolling the page.
- Moods, paces, voices and fonts live in `engine/styles.js`, and scene timing in `engine/timing.js`. New music must be free to share and listed in `engine/music/README.md`. One track plays throughout by default, because a GM found a change halfway jarring. Each computer voice needs a sample in `engine/samples/`.
- The GM's own track is `board.tune`, played when `board.flow` is `own`. `fit` in `engine/studio.mjs` measures and limits it, because the page's word can't be trusted.
- `engine/shelf.mjs` lists, renames, copies and deletes trailers. A list name lives in `about.json` and never reaches players or an AI, since it may hold a spoiler. Deleting moves a trailer to `Deleted trailers`; only `forget` removes files.
- Props live in `engine/props.js`, sounds in `engine/sounds.js` (made by `scripts/make_audio.py`, and by `scripts/make_creatures.py` from CC0 recordings) and music that needs no credit in `scripts/make_music.py`. New ones must be made here or CC0, and no official D&D art. `tests/toolkit.test.mjs` covers them and the transitions.
- This repository is public. Never commit a GM's real notes, trailers, names or email address, a link to an AI session, or a path from someone's own computer. `tests/privacy.test.mjs` looks for these in every file.
- `engine/chatbot.mjs` serves chatbots that can't connect: a prompt to copy, and a reader for the pasted answer. It is built from `TOOLS` and `RULES` in `engine/ai.mjs` and makes changes only through `answer()`, so a new tool or limit goes there. `tests/chatbot.test.mjs` covers it.
- Stories written in the app are kept by `engine/stories.mjs` in `Stories`, beside the trailers. `story.json` holds what was typed; the notes beside it are made from it each time, so the one spoiler filter reads everything. Files have plain names such as `who-1a2b3c4d.md`, and `names` tells the filter what each is really called. A name is secret unless `known` is true. `engine/studio/story.js` is the page. `tests/stories.test.mjs` tries to leak through it.
- Painted places are in `engine/backdrops.js`, with their pictures in `engine/backdrops/`, made by `scripts/make_backdrops.py`. Use only public domain (CC0) pictures, confirm that in the museum's own record, and add each to `engine/backdrops/README.md`. A draft picks a place only from words players will see. To an AI, `place` already means a scene's position, so there it is called `backdrop`. Figures work the same way: `engine/figures.js`, `engine/figures/` and `scripts/make_figures.py`. A draft never adds a figure, because one can give something away. `tests/backdrops.test.mjs` covers both.
- A scene can begin as an ink drawing (`begins: "ink"`). `engine/trace.js` finds the lines and says when each is drawn; `show()` in `engine/effects.js` holds the picture still until then. Shadow puppets are cut, jointed and directed in `engine/puppets.js` and drawn by `engine/puppet-art.js`. A draft never uses puppets, for the same reason it never adds a figure. A new figure needs its joints there too. `tests/trace.test.mjs` and `tests/puppets.test.mjs` cover them.
- Fortune cards are in `engine/cards.js` (what is on them, and when each turns) and `engine/card-art.js`. They are our own design: never copy a published tarot deck. A card that stays face down keeps no picture or name, so there is nothing to give away. `tests/cards.test.mjs` covers them.
- The pop-up storybook is in `engine/book.js` (what is on a page, how words share two pages, when it opens and turns) and `engine/book-art.js` (paper that folds, in WebGL 2, on a canvas of its own). `joins()` makes neighbouring storybook scenes turn the page, so each is drawn with the one before it and `sceneKey` counts both. A draft never uses it. `tests/book.test.mjs` covers it.
- `once()` in `engine/effects.js` keeps one thing for each key. Two uses with the same scene as the key get each other's answer, so give each its own.
- Draw in units of the frame (`W` by `H`), never in pixels. `SHARP` is how many pixels each unit gets, and best quality makes it 4/3. In a shader use `FC`, not `gl_FragCoord`. `tests/quality.test.mjs` compares the two qualities.
- `engine/document.mjs` reads Word, text and Markdown files, with no dependency. A picture found only in a hidden part of a document is left out by the same functions the filter uses, a note marked secret is refused, and Word's hidden text is never brought in. `tests/document.test.mjs` tries to leak through it.
- The app contacts the internet by itself in one place only: `engine/updates.mjs`, which asks GitHub for the list of releases and can be turned off. It sends nothing about the person and builds its link from the version number alone. Tests must not contact GitHub.
- `engine/frames.js` lists the shapes a scene can be drawn in: wide, phone and poster. Effects are written for the wide frame (1920 by 1080) and each has a tall layout too, so check any change to one with `stills` in both. `engine/share.mjs` names the four files that are safe to share and is the only place that does.
- `engine/campaigns.mjs` keeps a trailer's look for the next one. It copies the files it needs. A picture from a secret note was unlocked for one trailer only, so `reusable()` must refuse it; `once` in `player-view.json` lists those pictures. `tests/campaigns.test.mjs` tries to get one out.
- A recap can be made from the played session itself (`shown.recap`, or `format: recap`). The filter then offers what happened first, and doesn't bring in the session before.
- Flashing light is a health risk. `flashes()` in `engine/drawing.js` counts it, `check()` warns above three a second, and `board.calm` (**Reduce flashing**) slows every change of light. A ready-made effect must stay within three a second, and anything new that flickers must obey `LOOK.calm`.
- Drawn effects are plain data: `engine/drawing.js` says what one may hold, checks it and works out the movement, `engine/drawing-art.js` draws it, and `engine/ready.js` holds the ones that come with the app. Never run code from one, and keep everything a function of time so any frame can be drawn alone. `check()` and the AI's `draw_effect` use the same rules. `tests/drawing.test.mjs` covers them.
- The page file `engine/page.js` draws both the preview and the video, so they always match.
- The app's look is in `engine/studio/studio.css`: plum, gold and cream from the logo, a leather texture that is fainter on working pages, and the logo's star. Anything that takes a while shows the rolling d20 from `engine/studio/die.js`. The patron speaks only on the start page and when a trailer is ready. Everything else is plain English.
- A GM can let their own AI work on the open trailer. `engine/connect.mjs` is the MCP connector the AI app starts, `engine/ai.mjs` holds every tool it has, and `engine/merge.mjs` joins its changes with the GM's. The limits must stay in that code, never in the instructions to the AI: it sees no vault, locked note, planning note or `gm-report.md`, and isn't told that something was held back. Its key opens `/ai` only. Any new tool needs a test in `tests/ai.test.mjs` that tries to leak a secret through it. `engine/extension.mjs` makes the `.mcpb` file that adds it to Claude Desktop, which starts the installed `connect.mjs`, so updates need no new file. Windows may hide what a Store-style app writes in AppData from other programs, so the connector writes no files: it reads `ai.json` and talks to the app.
- What a scene can show, and how it changes from one look to another, is in `engine/looks.js`, for the page and the AI alike.
- A new effect goes in `engine/effects.js`, in `NEEDS` in `engine/storyboard.mjs`, and in the table in `engine/README.md`. It must draw something sensible with only its required options.
- After changing `skills/trailer/slim.md`, copy it to `skills/trailer-slim/SKILL.md`. After changing `skills/trailer/scripts/prepare_source.mjs`, copy it to `skills/trailer-slim/scripts/`. A test fails if they differ.
- Property names are plain: `type`, not `trailer_type`. They are listed in `skills/trailer/references/note-schema.md`.
- A missing optional property must never make a trailer fail.
- The default music is CC BY and needs its credit. See `skills/trailer/assets/README.md`.

## Sorting imported notes into the templates

The GM's notes come from OneNote through Obsidian Importer. This job does read the whole vault, so do it in a different session from making a trailer.

1. Work on a copy, or make a backup first. Never delete or reword the GM's text.
2. Work out each note's type from what it says: `campaign`, `session`, `pc`, `npc`, `location` or `faction`. Leave a note that is none of these where it is, and list it for the GM.
3. Move notes into the matching folder without breaking links or images. Add missing properties with `node engine/cli.mjs vault tag`.
4. Fill in a property only when the note clearly supports it. Never invent lore, dates or quotes.
5. Keep the original text under `## GM Only`. Its own headings must sit at a deeper level than that heading, or they end the section.
6. Keep `secret: true` on characters, places and factions. Suggest what could be shown, but only the GM sets `secret: false` or puts text under `## Player Safe`.
7. Put anything unresolved in a `## To sort` section at the end of the note: missing properties, suggested hooks, unclear facts, broken links, missing images. Don't place it inside a player-facing section.
8. Finish with a short list of what was sorted, what wasn't, and why.

## Not done yet

- Trailer from real notes, a rendered `--campaign` trailer, a full trailer with `--voice`, and a run of `/trailer-slim`.
- The example's audio has been measured but nobody has confirmed how it sounds.

Out of scope for now: an Obsidian plugin and AI image-to-video.
