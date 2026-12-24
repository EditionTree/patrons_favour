# Product spec (draft 2)

Status: draft for the GM to review. It replaces the original one-command brief.

## What it is

A free tool that turns an Obsidian vault into a cinematic trailer that never spoils the story. It runs on the user's own computer. AI makes it quicker to use, but is never required.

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
| **Any chat AI** (ChatGPT, Claude, Gemini, or a local model) | the tool and a chat window | the tool writes a prompt file; they paste it in, then save the reply |
| **An AI agent** (Claude Code, Codex and similar) | the tool and the agent | the agent interviews them, edits the file and runs the commands |

All three share the same steps:

1. **Gather.** The filter reads the vault and writes the player-safe text. The GM checks it.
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
| Campaign dashboard | works, checked in Obsidian 1.16.2 on Linux |
| Props, sounds, transitions and music that needs no credit | works; nobody has judged how the new music and sounds feel |
| Storyboard file, checker, 12 effects, sound mix, render | works, tested on Linux and Windows |
| Local narrator and whisper | works; an optional download with its own Python |
| Notes to storyboard, with four templates | works, tested on the example vault only |
| Start page, vault setup and trailer Studio in the browser | works, tested on Linux and Windows |
| Chat prompt | **missing** |
| Windows installer | works, tested on GitHub's Windows machine |
| Mac | **not tested**, no installer |
| `/trailer` skill | still uses the old seven-beat, one-shot workflow |

## Roadmap

Built so far: trailers without AI from the command line, the start page and Studio, vault setup with a dashboard, sorting imported notes, and the Windows installer.

| Phase | What it adds | Done when |
|---|---|---|
| **1. Player view** (0.3), built | choose what players may see in your notes, inside the app | an imported note makes a full trailer without editing it in Obsidian |
| **2. Scene toolkit** (0.3), built | 16 props, 14 new sounds and your own, four transitions, music that needs no credit beside the credited tracks | all can be added to a scene and previewed |
| **3. Real campaign** (0.4) | the GM's own notes, then two or three other GMs, then fixes; timed on an ordinary PC | they finish a trailer without help |
| **4. Optional AI help** (0.5) | a prompt to paste into any chatbot, `AGENTS.md`, and `/trailer` rewritten to use the same commands | two AIs from different companies each write a storyboard that passes the checker, and the app still works without one |
| **5. Restyle** (0.3.1), built early | the look and layout of the app | the GM is happy to show it off |
| **6. Launch** (1.0) | signing, a showcase trailer, licences checked, the repository made public | a stranger installs it and makes a trailer |

Rules for every phase:

- It stays free. Nothing may depend on a paid service or an API key.
- New pictures and sounds must be made here or CC0, so nobody has to credit them. The Kevin MacLeod music (CC BY 4.0) stays, with its credit added automatically.
- No official D&D logos, art or monsters.
- Mac has no phase yet. It is untested.

## Known limits

- Without AI, results depend on the template and the user's own words. It will look good, but won't be as tailored.
- Effects are general. A scene unique to one story still needs new code, by a person or an AI.
- Landscape 1920×1080 only for now.
- One minute of video took about 3.5 minutes to draw on a 4-core machine with no graphics card. Not yet timed on an ordinary PC.
- No AI here can judge how the voice and music feel. The GM has to listen.

## Out of scope for version one

An Obsidian plugin, AI-generated pictures or video, hosting, accounts and payment.

## Decided

- A secret note can be unlocked for one trailer. Nothing in it is picked for the GM, its name stays hidden until allowed, and the note isn't changed.
- The pages are designed for a PC: a monitor, mouse and keyboard. Phones are not a target.
- One download, two tools on one start page: set up a vault, and make a trailer. Each works without the other. They share the note properties and the spoiler rules, so they stay in one repository.
- It is called Patron's Favour. File and folder names leave out the apostrophe.
- Version one is for tabletop GMs only.
- The browser form must be in the first public release.
- Vault setup includes a campaign dashboard, built on Obsidian's own features so nobody has to install a plugin.

## Decisions needed

1. Which trailer is the public showcase? It must use only artwork we have the right to publish.
