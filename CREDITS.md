# Credits

## Packages

Used by the running app:

| Package | Version | License | Used for |
| --- | --- | --- | --- |
| react, react-dom | 19.3.1 | MIT | Building the screen |
| dexie | 4.4.7 | Apache-2.0 | Saving records in the browser |
| lucide-react | 1.93.0 | ISC | Button icons |
| qrcode-generator | 2.0.4 | MIT | Turning a label's web address into a QR pattern |
| @fontsource-variable/archivo, @fontsource-variable/jetbrains-mono | 5.3.1, 5.3.1 | OFL-1.1 | Bundled fonts |

Used only while developing:

| Package | Version | License | Used for |
| --- | --- | --- | --- |
| vite, @vitejs/plugin-react | 8.4.4, 6.3.1 | MIT | Development server and build |
| typescript | 7.0.2 | Apache-2.0 | Type checking |
| vitest | 5.1.2 | MIT | Unit tests |
| @playwright/test | 1.66.0 | Apache-2.0 | Browser tests |
| oxlint | 1.98.0 | MIT | Code style checks |
| @types/node, @types/react, @types/react-dom | 26.6.12, 19.3.4, 19.3.0 | MIT | Type information |

The project started from the official Vite `react-ts` starter. Its demo page, styles and images were removed. The config files and the line that starts React come from it. axe-core (MPL-2.0) was first run once as an outside check. Since 1.6 it is part of the tests, but not of the app.

## Pictures and fonts

The logo, drawings and measuring illustration are original SVG made for this project. Fonts are Archivo and JetBrains Mono, bundled with the app so it works offline (both SIL Open Font License 1.1, from the @fontsource-variable packages). There are no outside photos, video clips or team logos.

## How AI was used

| Work | Who did it |
| --- | --- |
| Written brief: problem, features, rules, sample data, design direction | Written by me (SanilSharpsheep), without AI help |
| App code, styles, drawings | Claude (Anthropic), following that brief |
| Automated tests and running them | Claude |
| First drafts of the README, credits, demo plan and Devpost text | Claude |
| Practice judge review that suggested several parts at once, saving leftovers, the tight-fit warning, QR labels and the 1 mm demo | ChatGPT (OpenAI) |
| Version 1.2 redesign: shop-rack look, material textures, Rack view, first-visit rack, layout checks | Claude (Anthropic), working from the direction of Harshit Ravlua, a teammate |
| December 18 code review, fixes, team review dialog, photo controls, regression tests, Windows build and documentation updates | ChatGPT with Codex (OpenAI), using selected review guides from [pstack](https://github.com/cursor/plugins/tree/main/pstack) and [gstack](https://github.com/garrytan/gstack) |
| December 18 review of 1.1: fixed a corner landing off where its handle was dropped, kept the Start file from serving an out-of-date build, reran all tests and accessibility scans | Claude |
| December 24 review of 1.2.0: fonts missing from the Start file, long names on the rack, colors, unused buttons, font licenses, new tests | Claude |
| December 26, versions 1.3 and 1.4: inches, price per square foot, the hint for almost equal thickness and the note after using it, new tests | Claude |
| December 26, version 1.5: layout and visual polish, drawings for the empty pages | Claude |
| Review of 11 of the first 12 pull requests. On the ones for 1.3 and 1.4 it suggested the price per square foot, the thickness hint, the note about label units and the note after **Use thickness** | [Prelint](https://prelint.com), an AI review tool |
| Screen recordings and the silent captioned video | Claude, recorded from the app with a scripted mouse pointer |
| Trying it with real scrap and real people | **Not done yet** |
| Demo video | The workshop scenes were made in Blender with Claude's help. The voice was made with Voicebox, an AI voice tool |

## Added in 1.11

| Package | Version | License | Used for |
| --- | --- | --- | --- |
| driver.js | 1.14.0 | MIT | The guided tour |
| @number-flow/react | 0.6.2 | MIT | The percentage that rolls |
| @formkit/auto-animate | 0.11.0 | MIT | Rows that slide to their new places |

SanilSharpsheep chose the direction and a list of UI projects to learn from. The code and its tests were written by Claude (Anthropic). The blueprint background was written for this project. No components were copied from the UI projects.

## Added in 1.10

A teammate reviewed the app with Claude's help and suggested the changes. The code and its tests were written by Claude (Anthropic). The 1.10.1 fixes came from a Claude agent trying the app without knowing it.

## Added in 1.8 and 1.9

Cutter and clamp space, the setup sheet, and their tests were written by Claude (Anthropic). Claude suggested both when asked what would help a CNC machinist, and SanilSharpsheep chose them.

## Added in 1.7

The login page (a name, team and optional PIN kept in the browser) and its tests were written by Claude (Anthropic), working from the direction of SanilSharpsheep and Harshit Ravlua.

## Added in 1.6

| Package | Version | License | Used for |
| --- | --- | --- | --- |
| three | 0.182.0 | MIT | Drawing the 3D rack (ships in the app) |
| @react-three/fiber | 9.8.2 | MIT | Using three.js from React (ships in the app) |
| fast-check | 5 | MIT | Random-input tests (tests only) |
| @axe-core/playwright | 4 | MPL-2.0 | Automated accessibility scans (tests only) |

@react-three/fiber brings react-reconciler, zustand, suspend-react, its-fine, react-use-measure and use-sync-external-store with it (all MIT). The full license texts are in [THIRD-PARTY-NOTICES.txt](THIRD-PARTY-NOTICES.txt), which is also published with the app.

The material pictures on the 3D rack (`src/assets/tex-*.jpg`) were generated with Canva's AI image tools. The 3D laser head was built in code by Claude. Details are in `src/assets/assets.md`. The 1.6 code was written by Claude (Anthropic), working from the direction of SanilSharpsheep and Harshit Ravlua.
