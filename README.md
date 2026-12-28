<h1 align="center"><img src="docs/images/patrons-favour.png" alt="Patron's Favour" width="480"></h1>

<p align="center"><a href="docs/promo.mp4"><img src="docs/images/promo.webp" alt="Play the 74-second promo: a pop-up storybook open at a stormy sea, from a trailer made with the app" width="720"></a><br><a href="docs/promo.mp4">Watch the promo</a> (74 seconds, with music)</p>

Two tools for tabletop GMs. Each works without the other, and both run on your own computer.

- **Make a trailer:** turn your story into a video for your players, without spoiling it. Write it, paste it from anywhere, open a Word file, or choose a note from Obsidian.
- **Set up a vault:** if you use Obsidian, get folders, note templates and a campaign dashboard, for a new campaign or a vault you already have.

It's free and open source, needs no account or AI, and uploads nothing unless you [connect your own AI](#connect-your-own-ai). It's an early version that is still being tested, so expect changes.

![The start page, with a button for each tool](docs/images/start.webp)

## Install it on Windows

Download `Patrons-Favour-Setup.exe` from the [releases page](https://github.com/EditionTree/patrons_favour/releases) and open it. It works on 64-bit Windows 10 and 11, installs for you alone, and brings everything it needs except the optional computer voice. To update, open the newer installer: your trailers and settings stay. Then open **Patron's Favour** from the Start menu.

Windows may say "Windows protected your PC", because the installer isn't signed. If you got the file from this repository, choose **More info**, then **Run anyway**.

Your trailers are kept in `Videos\Patrons Favour`. Removing the program from Windows Settings leaves them, and your vaults, alone.

## Run it from this folder

This works for anyone, and is the only way on a Mac or Linux for now. You need [Node.js 22+](https://nodejs.org). To make trailers you also need [FFmpeg](https://ffmpeg.org/download.html), and Chrome or Edge. In this folder, run:

```bash
npm install
npm start
```

The first line is only needed once. The second opens a page in your browser with both tools. No AI is needed.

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

1. Choose where your story is:
   - **Write, paste or open it.** Type it, copy it from Word, Google Docs, OneNote or anywhere else, or open a Word (`.docx`), text or Markdown file. From Google Docs, choose File, Download, Microsoft Word. Headings, lists and pictures come too; hidden text, deleted words and pictures under a GM Only heading don't. Add people, places and pictures if you like. A name stays secret until you tick that players know it. It's saved as you type, and **Start the next session** reuses the same people and pictures.
   - **Use my Obsidian vault.** Choose your vault and a note. There is an [example vault](examples/vault/) to try.
   - **Recap last session.** Paste what happened, open it, or choose a session note you've played, for a "Previously on…" video. Five or six good moments are plenty.
2. Highlight the sentences and pictures your players may see. Add people, places or your last session from other notes. Everything else stays secret.

   ![Choosing what players see: highlighted sentences in a note, with a list of everything players will see beside it](docs/images/players.webp)
3. Pick the type, mood, pace, length and voice. Suggestions from your note are filled in, or the look you saved for your campaign.
4. Edit the scenes and play them back. Each scene has a tab for its **Words**, **Picture**, **Props**, **Effects** and **Sounds**. Mood, voice, music, lettering and transitions are set below the preview.

   ![The scene editor: scenes on the left, the preview in the middle, and the tabs for one scene on the right](docs/images/scenes.webp)
5. Check the words for spoilers, then make the video. **Standard** quality is 1080p. **Best** is 1440p at 60 frames a second, for a big screen or YouTube. It takes about four times as long.
6. Share it. The app can also make:
   - **a copy for Discord**, which takes files of up to 20 MB from people without a paid plan
   - **a tall version for phones**, with every scene laid out again rather than cropped. You can choose which part of each picture shows.
   - **a poster**, from any scene, with your title and date

   ![The Share page: a copy for Discord, a preview of the phone version, and a preview of the poster](docs/images/share.webp)

You can add:

- **Painted places:** a stormy coast, a forest, mountains, ruins, a tavern, a crypt, a harbour city, a palace hall and a throne of the dead. They are old paintings and drawings cut into layers, so the camera moves through them. If you have no pictures, your first draft uses the ones your words mention.
- **Figures:** a cloaked stranger, a knight, a robed scholar or a traveller, standing close, a few steps away or in the distance. They take on the light of the place.
- **Creatures:** a dragon, a skeleton on horseback, a hydra, a three-headed fiend and a griffin, from old bronzes, carvings and engravings. They, or anyone else, can step out of the dark, open their eyes before you see them, or pass by as only a shadow.
- **Your own characters:** cut someone out of your own picture and use them anywhere a figure can go: in a scene, in the storybook, on a card or as a shadow puppet. Draw a box around them, brush over anything the outline got wrong, and circle what should move. It all happens on your computer, with no AI and nothing to install. Choose **Add your own** beside the figures, or **Your characters** on the start page.

  ![Cutting a character out of a painting: a gold outline around a swordfighter, with Keep and Remove brushes and a preview of them standing in some ruins. The painting is by Manet, and is in the public domain](docs/images/character.webp)

- **A dice roll:** a twenty-sided die tumbles in and lands on the number you choose. A 20 shines gold, and a 1 turns red.

  ![A dragon by a mountain lake, a hydra on a stormy coast, a skeleton rider in a throne room, a three-headed fiend over a harbour, a griffin in ruins, and a die showing 20](docs/images/creatures.webp)

- **Drawn in ink:** a scene can begin as a pen drawing that appears line by line, fills with colour and then comes alive. It works on the painted places and on your own pictures.
- **Shadow puppets:** a legend or a backstory acted out on lamplit paper. Choose from five little plays, nine jointed puppets, four settings and three lamps. In an attack, the dragon breathes fire.
- **Fortune cards:** deal up to three cards onto a cloth, and each turns over with its own words. A card can show a drawing, a figure, a painted place or your own picture, with a name you choose. One can stay face down, to hint at something without giving it away.
- **Pop-up storybook:** a leather book opens on a table and the scene rises out of it in cut paper, with your words printed on the pages. Put a few of these scenes together and the page turns from one to the next. Choose the place or your own picture, the cut paper in front, who stands there, and the title on the cover.
- **Light and weather:** night, dusk, firelight, mist, rain, snow or embers, on these or on your own pictures.

  ![Painted places, some with a figure: a knight in a palace, a stranger in a forest, a scholar in a crypt and more](docs/images/places.webp)

- **Props:** 16 line drawings, such as a d20, a scroll or a lantern, or your own pictures.
- **Effects:** 10 that move, such as a rune that lights up, a portal, lightning or watching eyes. A connected AI can draw new ones.
- **Sounds:** 30, such as rain, swords, a dragon's roar and a tavern crowd, or your own.
- **Reduce flashing:** makes lightning, candles and other quick changes of light slow and soft. The app tells you when a trailer has flashing light, so you can warn anyone with photosensitive epilepsy. It works from what the effects are told to do, so it isn't a medical test.
- **A voice:** record yourself, use a recording, or have the computer read the lines.
- **Music:** each mood has its own tracks. Those by Kevin MacLeod need a credit, which is added to the title card for you. Each mood also has one that needs no credit. Or use your own file: choose where it starts, how loud it is, and any credit it needs.

**The same look every time.** Under the preview, or beside the finished video, open **Keep this look for next time** and give it a name. It keeps the mood, pace, voice, lettering, music and title card, but not the title, date or story. The next trailer from the same vault or story starts with it, and you can choose another or none. The title card's picture is kept only if you tick it, and never if it came from a secret note you unlocked for one trailer.

Making a trailer never changes your vault. Trailers are kept in `Videos\Patrons Favour`, or in `trailer-output/` if you run it from this folder. Stories you write in the app are kept there too, in `Stories`, saved looks in `Campaign looks`, and your own characters in `Characters`. Share only `trailer.mp4`, `trailer-discord.mp4`, `trailer-phone.mp4` and `poster.jpg`, because the other files there contain spoilers. You can rename, copy or delete a trailer from the list where you choose a note. A deleted one can be put back until you delete it for good.

The computer voice is optional. The Studio offers to download it (about 420 MB), and it then runs on your computer. It brings its own private copy of Python and doesn't touch any other. On a Mac, which is untested, it may also need Apple's command line tools.

**New versions.** When the app opens, it asks GitHub whether there is a newer version and shows a link if there is. It never downloads or installs anything itself. Nothing about you or your stories is sent, though GitHub sees your internet address, as any website does. To stop it, untick **Tell me about new versions** on the start page.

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
| `engine/` | notes to storyboard to video, without AI; `engine/studio/` is the app's pages |
| `installer/` | makes the Windows installer; GitHub runs it after each change |
| `docs/SPEC.md` | what this is becoming, and what is left |
| `skills/trailer/` | full skill: story, Hyperframes, narration |
| `skills/trailer-slim/` | single-file version for newer models, which `/trailer` switches to on its own |
| `skills/trailer/scripts/prepare_source.mjs` | the spoiler filter |
| `skills/trailer/assets/` | music and sound effects; the default music there needs a [credit](skills/trailer/assets/README.md) |
| `scripts/` | tools that made the bundled music, sounds, textures, painted places, figures and example art |
| `tests/` | `node --test tests/*.test.mjs` |

`trailer/slim.md` and the filter script are duplicated into `trailer-slim/`. After changing either, copy it across; a test fails if they differ.

## Connect your own AI

Optional, and new in version 0.4. If you use Claude Desktop, it can help with a trailer while you watch: tighten words, reorder scenes, add props and sounds, and draw effects the app doesn't have. You need no API key.

A drawn effect is a description of shapes, light and movement. The app checks it, then draws it. It never runs code from an AI.

1. On the start page, choose **Connect your AI**, then **Add to Claude**, and press Install in Claude.
2. Open a trailer and press **Let my AI help** on the Scenes page. You do this for each trailer.
3. Ask Claude, in its own window. Each change shows in your preview and can be undone.

Claude sees the words and pictures in that trailer and the text you chose for players, which go to Anthropic. It can't see your vault, locked notes or what was held back. If your Claude can also read your vault another way, such as through an Obsidian plugin, it may already know your secrets, so check its words. Other apps that support MCP can connect too; the same page has the settings.

### ChatGPT, Gemini and other chatbots

If your AI can't connect, you can carry the messages yourself. On the Scenes page, open **Use ChatGPT, Gemini or another chatbot**.

1. Say what you'd like, press **Copy the prompt**, and paste it into the chatbot. You can read the prompt first.
2. Copy its whole answer, paste it into the box, and press **Use this answer**.

Each change is checked like any other and can be undone. If one can't be used, the app says why and gives you a reply to send back. The prompt holds the trailer's words and the text you chose for players, never your vault or what was held back.

## Licence

The code is under the [MIT licence](LICENSE). The rest has its own terms:

| What | Terms |
|---|---|
| The [painted places](engine/backdrops/README.md) and [figures](engine/figures/README.md), from The Metropolitan Museum of Art | Public domain ([CC0](https://creativecommons.org/publicdomain/zero/1.0/)): no credit needed |
| Sounds, props, drawn effects, and the music written for this project | [CC0](https://creativecommons.org/publicdomain/zero/1.0/): no credit needed |
| Music by Kevin MacLeod | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/): keep the credit. See the [list of tracks](engine/music/README.md) |
| Fonts | [SIL Open Font License](engine/fonts/OFL.txt) |

The Windows installer also brings FFmpeg, Node.js and Playwright. Their licences are in [licences.txt](installer/licences.txt).
