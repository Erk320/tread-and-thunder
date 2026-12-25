# Tread & Thunder: moving to your computer

This folder holds everything needed to continue the Android version in a new local chat.

## What to do

1. Unzip this folder somewhere with a short path and no cloud sync, for example `C:\dev\tread-and-thunder-native`.
2. Open the Claude desktop app, start a new local Claude Code chat, and pick this folder as the project folder.
3. Paste the message below.
4. Have your phone and a USB cable ready. Claude will tell you when to plug it in.

## The message to paste

> Read CLAUDE.md, then docs/PLAN.md and docs/DESIGN.md. You are continuing my Android tank game in Godot. Start with step 0 of the plan: check which tools my computer already has, install what is missing, build the starter, run its tests and put it on my phone. Put the project in my GitHub repository https://github.com/Erk320/tread-and-thunder.git. When step 0 works, continue with step 1. Give me an app to try at the end of every step, and tell me honestly what you tested and what you did not.

One step per chat works well. To continue later, open the same folder and say: "Read CLAUDE.md and continue with the next unfinished step in docs/PLAN.md."

## What is in here

| Folder | What it is |
|---|---|
| `docs/PLAN.md` | The development plan, step by step, with a "done when" list for each step |
| `docs/DESIGN.md` | The new content: Survival events, Frontline events, interactive maps, campaign, unlocks |
| `docs/SETUP.md` | Tools to install and the exact build commands |
| `game/` | The Godot project. Runs today: all 6 maps, 7 tanks and 6 skins with live lighting. Driving only, no combat yet |
| `game/art`, `game/data` | Every picture and every number from the web version, ready for Godot |
| `core/` | The C++ part that runs the battle rules |
| `web-version/` | The finished web game: playable file in `dist/`, full source in `src/`, balance tests in `tests/` |
