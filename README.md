# JulegaveRegn (Christmas Gift Rain)

![Blazor WebAssembly](https://img.shields.io/badge/Blazor-WebAssembly-lightgrey)
![.NET 10](https://img.shields.io/badge/.NET-10-lightgrey)
![Installable web app](https://img.shields.io/badge/PWA-installable-lightgrey)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)
[![GitHub stars](https://img.shields.io/github/stars/kreaton/JulegaveRegn?style=flat&logo=github&color=yellow)](https://github.com/kreaton/JulegaveRegn/stargazers)

⭐ If JulegaveRegn earns a place on your machine, [star it on GitHub](https://github.com/kreaton/JulegaveRegn) — it's free, made by one developer, and stars are how other people find it.

![JulegaveRegn: Santa's sleigh over a snowy town, with a gift floating down on a parachute](images/banner.png)

**A Christmas game for kids: drop gifts from Santa's sleigh so they float down on parachutes through the lit roof windows — before dawn.**

▶️ **Play it:** <https://kreaton.github.io/KidsGames/julegaveregn/>

It is a Blazor WebAssembly app (.NET 10) that runs entirely in the browser, with no server or backend, and can be installed to an iPad/phone home screen as a PWA. The game itself is in Danish (*julegaveregn* means "Christmas gift rain").

## How to play

You are Santa's helper (*nissen*) in the sleigh, which the reindeer pull back and forth across the night sky above a row of houses.

* **Tap the gift in the sleigh**, or the big wiggling 🎁 button in the bottom right corner (easier on a phone or iPad), or press the space bar. The gift drops, a striped parachute opens and it floats down.
* It counts only if it goes in through a **roof window with the light on**. On a roof or a chimney it bounces off (*Bonk!*); between the houses it lands in the snow. A window never goes dark while a gift is on its way to it.
* A gift keeps some of the sleigh's speed until the parachute slows it, so let go a little before the window.
* **All the gifts before dawn.** The clock runs from 01:00 to 07:00 while the moon sinks, the stars fade and the sky turns pink; in the last ten seconds it ticks. A win gives fireworks and one to three stars, by how much of the night was left.

| Level | Sleigh speed (1–10) | Windows | Gifts | Time | Lights change | Aiming line | Gift button |
|---|---|---|---|---|---|---|---|
| Lille (for the youngest) | 1 | large | 5 | 3 min | never | yes | yes |
| Let (easy) | 3 | large | 8 | 2½ min | never | yes | yes |
| Mellem (medium) | 5 | medium | 10 | 2 min | slowly | — | yes |
| Svær (hard) | 7 | small | 12 | 2 min | sometimes | — | yes |
| Ekspert | 9 | small | 15 | 2 min | often | — | — |

With **⚙️ Egne** (own settings) a grown-up picks every one of these: sleigh speed 1–10, 3–25 gifts, 1–5 minutes, window size, how often the lights change, and whether the aiming line and the gift button are shown. The settings are kept in the browser.

Everything is drawn with canvas paths and the sound effects are synthesized in the browser; the only asset file is the background music, which loops while you play. The 🔊 button switches all sound off, and the **?** button explains the game and pauses it. The chosen level and the sound setting are kept in the browser (localStorage). Behind the start screen, the helper drops gifts on his own to show how it is done.

## Requirements

- .NET 10 SDK (`dotnet --list-sdks` should list a `10.0.x` version)
- A trusted HTTPS dev certificate for the https URL:

  ```bash
  dotnet dev-certs https --trust
  ```

## Running locally

```bash
dotnet run --project src/JulegaveRegn
```

Then open <http://localhost:5094> (or <https://localhost:7094>). In Visual Studio, open `JulegaveRegn.slnx` and press F5; the `JulegaveRegn` launch profile opens the browser automatically.

The engine tests are a plain console app that needs no test framework:

```bash
dotnet run --project tests/JulegaveRegn.EngineTests
```

They check that on the easy level a drop the dotted line marks as a hit always goes in (and others don't), that ten gifts win and dawn loses, the reload time and the tap area, and that windows and chimneys sit properly on the roofs.

## Publishing

Pushing to `main` runs the engine tests, builds the app and puts it in the `julegaveregn/` folder of the KidsGames GitHub Pages site (<https://kreaton.github.io/KidsGames/julegaveregn/>) with [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml). It needs the repository secret `PAGES_DEPLOY_KEY`: the private half of a deploy key with write access to `kreaton/KidsGames`.

The app is served from a `julegaveregn` sub-path: `<base href>` in [`wwwroot/index.html`](src/JulegaveRegn/wwwroot/index.html) is `julegaveregn`.

## Project layout

| Path | What it is |
| --- | --- |
| `src/JulegaveRegn/Engine/JulegaveRegnGame.cs` | The rules: the sleigh, falling gifts and their parachutes, roofs, windows and lights, the clock, winning and losing |
| `src/JulegaveRegn/Engine/World.cs` | Houses, roof windows, gifts and game events |
| `src/JulegaveRegn/Engine/Level.cs` | The three levels |
| `src/JulegaveRegn/Engine/View.cs` | What the drawing code gets from the engine each frame |
| `src/JulegaveRegn/Components/Game.razor` | Top bar, start, result and help panels; hosts the canvas and calls the engine every frame |
| `src/JulegaveRegn/wwwroot/js/game.js` | Draws everything on the canvas: sky, moon and sunrise, town, sleigh and reindeer, gifts, sparkles, fireworks, the clock |
| `src/JulegaveRegn/wwwroot/js/sounds.js` | Synthesized sound effects and the looping background music |
| `src/JulegaveRegn/wwwroot/audio/holiday-hearth.mp3` | The background music |
| `src/JulegaveRegn/wwwroot/css/app.css` | Page layout and panels; the canvas keeps 16:9 at the largest size that fits |
| `src/JulegaveRegn/wwwroot/index.html` | Host page, icons and PWA meta tags |
| `src/JulegaveRegn/wwwroot/manifest.webmanifest` | PWA manifest for "Add to Home Screen" |
| `src/JulegaveRegn/wwwroot/icons/` | App icons and favicon |
| `tests/JulegaveRegn.EngineTests` | Engine tests |
| `art/icon.svg` | The icon artwork |
| `tools/make-icons.ps1` | Renders the artwork to the icon sizes and copies the 512 px icon to the KidsGames front page (`KidsGames/billeder`) |

## Changelog

See [CHANGELOG.md](https://github.com/kreaton/JulegaveRegn/blob/changelog/CHANGELOG.md) for what changed in each deployed version. It is rebuilt from the commit history after every deploy (`.github/workflows/changelog.yml`).

## License & Authorship

This project is distributed under the terms of the [MIT License](LICENSE), except the background music, which has its own terms (see [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md)).

**AI authorship note:** Most of the source code in this repository was generated with AI coding agents (Claude Code), under my direction and review. Purely AI-generated material may not be eligible for copyright protection in some jurisdictions. To the extent any part of this project is protected by copyright, it is licensed under the MIT License, and the license's warranty and liability disclaimers apply to the project as a whole.

<!-- notices:start -->
### Independent development

JulegaveRegn is an independent, personal project developed by Per Hejndorf. It is not affiliated with, endorsed by or sponsored by Microsoft or any other rights holder. Product names and logos are trademarks of their respective owners and are used only to identify the services and tools the project works with.

### Third-party notices and asset provenance

[THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md) lists every third-party library, font and online service the project uses, with version, licence, source and whether it was modified. It also records where the icons, images, audio and video came from and how they are licensed.
<!-- notices:end -->
