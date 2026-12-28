# Product spec (draft 2)

Status: draft for the GM to review. It replaces the original one-command brief.

## What it is

A free tool that turns a GM's story into a cinematic trailer that never spoils it. The story can be written or pasted in, or come from an Obsidian vault. It runs on the user's own computer. AI makes it quicker to use, but is never required.

For version one, the user is a **D&D or tabletop GM** making something for their players: a session intro, a "previously on", a campaign promo or a one-shot teaser. Fantasy writers are next, and nothing in the design should rule them out.

## Principles

1. **The program does the work.** Reading the vault, hiding secrets, checking, drawing, mixing and rendering are ordinary code. An AI may only write or edit the storyboard file.
2. **One plain file is the trailer.** `trailer.json` lists the scenes, words, pictures and sounds. A person, a form or any AI can write it, and all get the same result.
3. **Unsure means secret.** The filter hides anything not marked for players. This is code, so it holds whichever AI is used, or none.
4. **Local by default.** No account, upload or tracking. If someone uses an online AI, only the player-safe text is meant for it.
5. **Feedback is normal.** Nobody gets it right first time. Changing one line must be quick, so unchanged scenes are reused.
6. **The GM's own material.** Their words and pictures come first. The tool animates pictures and draws scenery, but never invents a character's portrait or a plot point.

## How people use it

| | They need | How the storyboard gets written |
|---|---|---|
| **No AI** | the tool | a template and a form in the browser, filled from the player-safe notes |
| **Any chat AI** (ChatGPT, Claude, Gemini, or a local model) | the tool and a chat window | the tool writes a prompt; they paste it in, then paste the reply back |
| **Their own Claude, connected** | the tool and Claude Desktop | they ask in the chat, and it edits the trailer in front of them |
| **An AI agent** (Claude Code, Codex and similar) | the tool and the agent | the agent interviews them, edits the file and runs the commands |

All of them share the same steps:

1. **Gather.** The filter reads the vault, or the story written in the app, and writes the player-safe text. The GM checks it.
2. **Interview.** What do the players already know? Which moment stayed with them? What is the mood? What must not even be hinted at?
3. **Storyboard.** Every line and scene is shown as text and still pictures. The GM approves it before the slow render. A picture can spoil as much as a line can: a moving light in a maze gives away that something is in there.
4. **Voice.** Record the lines on a phone, use the free local voice, or have none.
5. **Render and revise.** Watch it, change it, and only the changed scenes are redrawn.

## Where it stands

| Part | State |
|---|---|
| Spoiler filter | works, tested |
| Vault templates | works, tested |
| Choosing what players see, sentence by sentence | works, tested on invented notes |
| Sorting imported notes, with undo | works, tested on invented notes |
| Writing, pasting or opening a story, without Obsidian | works, tested on invented stories |
| Reduce flashing, and a warning about it | works; an estimate, not a medical test |
| Campaign dashboard | works, checked in Obsidian 1.16.2 on Linux |
| Props, sounds, transitions and music that needs no credit | works; nobody has judged how the new music and sounds feel |
| Drawn effects: ten ready-made, or drawn by a connected AI | works, tested on Linux; not yet tried with a real Claude account |
| Storyboard file, checker, 13 looks, sound mix, render | works, tested on Linux and Windows |
| Your own music; renaming, copying and deleting trailers | works, tested |
| Local narrator and whisper | works; an optional download with its own Python |
| Notes to storyboard, with four templates | works, tested on the example vault only |
| Start page, vault setup and trailer Studio in the browser | works, tested on Linux and Windows |
| Connecting your own AI | reading, editing, drawn effects and the page to connect it work. Not yet tried in Claude Desktop itself |
| A prompt for other chatbots | works, tested with answers written by hand |
| Windows installer | works, tested on GitHub's Windows machine |
| Mac | **not tested**, no installer |
| `/trailer` skill | still uses the old seven-beat, one-shot workflow |

## Roadmap

Built so far: trailers without AI from the command line, the start page and Studio, vault setup with a dashboard, sorting imported notes, and the Windows installer.

| Phase | What it adds | Done when |
|---|---|---|
| **1. Player view** (0.3), built | choose what players may see in your notes, inside the app | an imported note makes a full trailer without editing it in Obsidian |
| **2. Scene toolkit** (0.3), built | 16 props, 14 new sounds and your own, four transitions, music that needs no credit beside the credited tracks | all can be added to a scene and previewed |
| **3. Real campaign** (fixes go out as 0.3.x), under way | the GM's own notes, then two or three other GMs, then fixes; timed on an ordinary PC | they finish a trailer without help |
| **4. Connect your own AI** (0.4), built | a connector so the GM's own Claude can help with a trailer, effects drawn to order, copy and paste for other chatbots, and **Reduce flashing**; see [the plan](#plan-for-04-connect-your-own-ai) | from a chat, Claude adds something like eyes opening under a bed to a scene, the GM sees it in the preview and can undo it, and everything still works with no AI |
| **5. Restyle** (0.3.1), built early | the look and layout of the app | the GM is happy to show it off |
| **6. Start without Obsidian** (0.5), built | write, paste or open a story; see [the plan](#plan-for-05-start-without-obsidian). Also a notice when there's a new version (**built**). Feedback comes from talking to the testers, so there is no report button | a tester who has never used Obsidian makes a trailer without help |
| **7. Getting it to players** (0.6), built | a smaller file for Discord, a vertical version for phones, and a still picture for a poster | each opens properly where it is meant to be shared |
| **8. Every week** (0.7), built. Phases 4 to 8 go out together as 0.7.0 | quick "Previously on…" recaps, and a campaign's look, music, title card and voice kept for next time | a recap takes a few minutes from the write-up |
| **Looks like a film** (0.8), built. It goes out with 0.9.1 | painted places in layers, figures to put in them, creatures and dramatic entrances, a dice roll, creature and magic sounds, light and weather for any picture, and a best-quality setting | someone with no pictures still gets a trailer worth watching |
| **New styles** (0.9), built | scenes that begin as an ink drawing, shadow puppets, fortune cards and a pop-up storybook. Possible later: a GM's own short clips, a route map | a trailer can have a look of its own, not only a mood |
| **Your own characters** (0.9.2), built | cut a character out of a GM's own picture, tidy the outline with a brush, choose what bends, and use them in painted places, the storybook, on cards and as shadow puppets | a GM gets a clean cut-out in a few minutes, without image editing |
| **9. Launch** (1.0) | signing, a showcase trailer, licences checked, and Mac if testers ask for it | a stranger installs it and makes a trailer |

After 1.0: sharing an effect or a style with another GM as a file. No more props, sounds or effects until testers say what is missing.

Rules for every phase:

- It stays free. Nothing may depend on a paid service or an API key.
- New pictures and sounds must be made here or CC0, so nobody has to credit them. The Kevin MacLeod music (CC BY 4.0) stays, with its credit added automatically.
- No official D&D logos, art or monsters.
- Mac is untested.

## Plan for 0.4: connect your own AI

The GM connects the Claude they already use to Patron's Favour, much as a plugin connects it to Obsidian, then asks for help in plain words. It is off until they turn it on. There is no API key, and no cost beyond a plan they already have.

**What they do.** A page called **Connect your AI** gives them one file to open in Claude Desktop. After that they keep Patron's Favour open beside the chat and ask for things like "make the third scene more tense" or "make eyes open under the bed". Changes appear in the preview straight away.

**What Claude can do:**

- read the trailer: its scenes, words, mood, and the props, sounds and effects there are to choose from. It isn't shown the GM's planning notes ("Trailer beats").
- change it: write or tighten lines, reorder scenes, set the mood, and add props, sounds and transitions
- draw an effect that isn't in the app, such as eyes, a creeping shadow or a rune that lights up
- look at a still of a scene, to check its own work

**What it can't do.** These limits are in the program, not in the instructions to the AI:

- see anything the GM didn't pick for this trailer. The vault, locked notes and the list of what was held back are never offered.
- unlock a note, choose what players see, or tick the spoiler check. Only a person does those.
- run code. A drawn effect is a description of shapes, light and movement, which the app checks and then draws.
- make a change that can't be undone

**How it works.** The connector is a local MCP server inside the program, using the same checks as the Studio. It adds no online service of ours.

**Build order:**

1. The connector, reading only: Claude can describe the trailer and suggest changes. **Built.**
2. Edits, shown live in the preview, each with its own undo. **Built.**
3. Drawn effects, with ten ready-made ones for people without an AI. **Built**, and tested with drawings made during development. How well an AI draws from a GM's own description still has to be tried.
4. The **Connect your AI** page. **Built**, and tested with a stand-in for Claude Desktop. It still has to be tried on Windows with a real Claude account.
5. A prompt to copy into any other chatbot, with a box to paste its answer back, for people whose AI can't connect. **Built**, and tested with answers written by hand. Real chatbots still have to be tried.

**Things to know:**

- What the GM picked for the trailer is sent to the AI company they use. The page must say so before they connect, and the README's "uploads nothing" must change to match.
- If their Claude can also read their vault another way, such as through an Obsidian plugin, it may already know the secrets. We can't prevent that, so the page must warn them.
- Checked in December 2026: Claude Desktop on Windows opens extension files directly, though Anthropic now steers makers towards plugins, so choose the format when building. ChatGPT mostly accepts online connectors only, so it gets the prompt at first. LM Studio, which runs models on the user's own PC, can use the same connector, but small models may use it badly.
- Still to check: whether a free Claude account can use it.

## Plan for 0.5: start without Obsidian

Not every GM uses Obsidian, and nothing after the first page needs it. So **Make a trailer** starts with a choice, and every way in leads to the same **What players see** page:

1. **Write or paste it.** A title, the story, the people and places in it, and pictures. **Built**, and tested with invented stories. Nobody has yet pasted from a real copy of Word, Google Docs or OneNote.
2. **Open a file.** Word documents, plain text and Markdown. Google Docs can be saved as Word. PDFs wait, because their text often comes out jumbled. **Built**, and tested with files made by LibreOffice, Pandoc and python-docx. Not yet tried with files from Word itself or Google Docs.
3. **Choose from an Obsidian vault**, as now.

**Rules:**

- Nothing written or pasted is shown until the GM highlights it, the same as in a vault. A person's name counts as secret until the GM says players know it.
- The app writes the story as ordinary notes in a folder of its own, so the one spoiler filter reads everything.
- A story is kept, with its people and pictures, so the next trailer doesn't start from nothing. This is also the groundwork for weekly recaps.
- Someone with no pictures still gets a good trailer.

## Known limits

- Without AI, results depend on the template and the user's own words. It will look good, but won't be as tailored.
- The looks and ready-made effects are general. A connected AI can draw something unique to one story, out of simple shapes. It won't look like a painted picture. The painted places in 0.8 are real paintings, but there are nine of them, with four people and five creatures.
- Landscape 1920×1080 only for now.
- One minute of video took about 3.5 minutes to draw on a 4-core machine with no graphics card. Not yet timed on an ordinary PC.
- No AI here can judge how the voice and music feel. The GM has to listen.

## Out of scope for version one

An Obsidian plugin, AI-generated pictures or video, hosting, accounts and payment.

## Decided

- AI help comes from connecting the AI the GM already has. The app never needs one, and never asks for an API key.
- A secret note can be unlocked for one trailer. Nothing in it is picked for the GM, its name stays hidden until allowed, and the note isn't changed.
- The pages are designed for a PC: a monitor, mouse and keyboard. Phones are not a target.
- One download, two tools on one start page: set up a vault, and make a trailer. Each works without the other. They share the note properties and the spoiler rules, so they stay in one repository.
- It is called Patron's Favour. File and folder names leave out the apostrophe.
- Version one is for tabletop GMs only.
- The browser form must be in the first public release.
- Vault setup includes a campaign dashboard, built on Obsidian's own features so nobody has to install a plugin.

## Decisions needed

1. Which trailer is the public showcase? It must use only artwork we have the right to publish.
