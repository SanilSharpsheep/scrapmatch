# ScrapMatch

**[Open the live app](https://sanilsharpsheep.github.io/scrapmatch/)** · [Public code](https://github.com/SanilSharpsheep/scrapmatch)

Which piece of scrap should I check first, and why?

You type in a rectangular part. ScrapMatch checks every offcut you have measured, tries the part turned 90° if you allow it, and tells you which bin to look in. A to-scale drawing shows how it fits.

**The problem.** A student may ask for new stock while a usable offcut sits on the rack, because its size and location are hard to check. This is an idea to test with a real team, not a proven finding.

**Who it is for.** A student at a computer who needs a part, and a teammate at the scrap rack who measures pieces on a phone.

## Try it in 30 seconds

1. Press **Try sample project** (no profile needed). The answer is "Check A1 first", using 38.4% of that piece.
2. Switch on **Allow 90° rotation**. A 180 mm wide plate does not fit in the 90 mm left inside the margin of a 100 mm wide offcut. Turned, it fits.
3. The answer is now "Check B2 first", using 72% of a smaller piece. The bigger one stays available.
4. Press **Show** next to AL-033 to see a piece that misses by 1 mm.
5. Change the height from 80 to 79. That 1 mm makes AL-033 fit, so the answer moves to C4, with a tight-fit warning.

A link that ends in `#sample` opens the sample directly.

## New in 1.12

1.12.2: a shared link now shows a title, a sentence and a picture. The finished page also carries its own safety rules: it can only load and send things at its own address, and it does not run scripts that are added to it. A free ArgosX scan of 1.12.1 on December 31, 2026 asked for these. It scored 98.7 out of 100 and found nothing serious. It read only what a visitor sees and did not use the app. This version also fixes the fit drawing: when its row got taller for a moment, the drawing stayed tall. In Safari's engine that could also set off a "ResizeObserver loop" browser message.

1.12.1: fixing the size or name of a missing piece no longer puts it back in the suggestions. Before, any edit did.

**Not there.** Someone walks to the bin and the piece is gone. One press sets it aside and shows the next best piece.

- The answer says which piece would have fit, where it was looked for and when. **Found it** brings it back, which also undoes a wrong press.
- A piece that was not found leaves the rack drawings, the counts, the labels and every suggestion. Inventory shows it as "Not found", and the Status filter lists them all.
- Combining lists shares it. The newest look at the shelf it is kept on wins, but if a teammate had moved the piece or cut it, that explains the empty spot, so the mark does not count.
- Moving the piece clears the mark, because whoever moved it had it. Fixing its size or name does not. Scanning its label offers **Found it**.
- A mark only says that someone looked and did not see it. It does not mean the piece was used, so nothing goes into History.

## New in 1.11

- A guided tour in six steps, on the sample rack, using the real buttons and the real answer.
- The pages before an answer sit on a blueprint that lights up around the mouse. The 3D rack has darker, shop-style lighting.
- The answer is a dark plate with the bin on a tag. The percentage rolls to its new value, and rows slide when the answer changes.
- Everything that moves on its own stops by itself, and none of it moves if the device asks for less motion.
- Which pieces fit, and in what order, has not changed.

1.11.1 fixes bugs found by pressing every button at laptop and iPhone sizes, the iPhone ones in WebKit, the engine inside Safari. It was not a test with students or on a real iPhone.

- Backing out of the photo picker no longer closes the form and loses what was typed.
- On an iPhone, messages like "marked as used", with their Undo button, are on screen when they appear.
- A piece with a photo can be saved in a private Safari window.
- On a tablet or a phone on its side, **Watch it in 3D** no longer covers the rotation switch.
- Keyboard focus moves to the new answer when the button that was pressed goes away.
- **Print labels** can be pressed again even if the browser never says that printing ended.
- The tour works when ScrapMatch is started from a ready-made copy.

1.11.2 fixes problems on weak internet and with inches.

- If the 3D view cannot be downloaded, the rest of the page stays up. Before, the whole page went blank. That could also happen to someone who had the page open while a new version went online.
- If the tour cannot be downloaded, the page says so. A tour that is still loading no longer opens on another page.
- The tour uses inches when the page does.
- On a laptop, the word that swings in on the first page no longer covers the unit switch and **Add piece** for a moment.
- The code no longer uses a pattern that browsers before iOS 16.4 cannot read. It has not been tried on a phone that old.

1.11.3 fixes about 50 small bugs. The owner found the thickness one. Claude agents found the rest by going through long sequences, printing, keyboard use and the wording. It was not a test with students.

- In inches, thicknesses can be told apart. Sheets saved as 4.76 and 4.763 mm used to read "3/16 in" twice. Rounded inches now show the millimeters too. A part typed as 0.188 in is told that a 3/16 in sheet may be the same one. For that, the "may be the same sheet" note now covers a difference of up to 0.013 mm. It was 0.01 mm. The piece is still refused.
- When two people cut the same piece, the later cut and its leftovers are kept behind the earlier one. If the earlier one was a mistake and is undone, the piece stays used. Before, it came back as available.
- Undoing a cut no longer puts an old size and shelf back over newer ones. Renamed and swapped IDs go through when lists are combined.
- A scanned label is always about this device's own list, even if the sample was open.
- Printing an answer that is not a match no longer gives a blank page. On the setup sheet, an X and its Y stay on one line.
- "Another photo" keeps the paper size that was chosen.
- Better keyboard focus, high contrast and reduced motion. The license texts are published with the app.

## What changed in 1.10

From a teammate's review of the app on an emulated phone screen and of the code. It was not a test with students.

- The part name is optional. Left empty, the part is called "Unnamed part".
- When nothing fits, the answer lists the other thicknesses you have of that material and how many pieces would fit at each one. One tap searches again at that thickness.
- On a phone, choosing another piece or switching rotation scrolls the answer back into view. Typing never scrolls the page.
- **Save and add another** keeps the material, thickness and location, and suggests the next ID.
- Inventory has a Status filter, and the search also finds material names.
- Which pieces fit, and in what order, has not changed.

1.10.1 fixes slips made by an AI agent that tried the app as a first-time user. It was not a test with students.

- When a smaller piece would fit if the part were turned, the answer says so with a button above **Mark as used**.
- Sizes too big to be inches, like 300 × 150, are questioned before they are saved. One tap saves them as millimeters.
- With under 3/8 inch beside the part and no cutter size typed, the answer asks for one. Type 0 if your tool needs no room.
- The location box suggests places already in use. A new piece in "shelf1" goes on "Shelf 1".
- Pressing **Find matches** clears the note about a thickness from an earlier search.

## What changed in 1.9

- The pick slip is now a **setup sheet**. **Print setup sheet** adds a part for the machine: where every part sits, measured from a zero corner, and a checklist for before you cut.
- Pick the zero corner under **Cutter, clamps and zero** on the form. It starts at bottom left. It never changes which piece fits.
- X goes right and Y goes up, so a corner on the right or at the top gives negative numbers. Each position is the part's own bottom left corner. Inches are printed as decimals, not fractions.

## What changed in 1.8

- **Cutter and clamps**, an optional part of the form. Type the width of your cutter, pick which edges the clamps sit on and how far they reach in. ScrapMatch works out the space to keep at each edge and between parts, and shows the clamps and the cutter's path on the drawing and the pick slip.
- Try it on the sample: allow rotation, then add a 6.35 mm (1/4 inch) cutter and clamps on the left and right reaching in 20 mm. The answer moves from B2 to A1, because B2 no longer has room.
- Left empty, everything works exactly as before.

## What changed in 1.7

- A login page. You set up a name tag: your name, team and an optional PIN. It is saved only in this browser and works offline.
- It is not an account and not real security. Nothing is sent anywhere, lists do not sync, saved pieces are not encrypted, and anyone using the browser can replace the profile.
- With a PIN, the app asks for it again after you sign out or open it in a new browser session or tab. A forgotten PIN is solved by removing the profile. The saved pieces stay.
- A list that was already saved in the browser is kept as it is.
- The sample and scanned QR labels open without a profile.
- 1.7.1, from tests on emulated phones: photos up to 25 MB are accepted, a failed save with a photo says to remove the photo, two small controls are bigger on touch screens, and the photo window is taller on a phone held sideways. 1.7.2 stops the History link sliding under the profile button at 320 px.
- 1.7.3, from a review of 1.7.1: on a phone "Try sample project" comes first on the login page, the header edge no longer covers the unit switch, the 3D rack says "No available pieces" when all are used and warns about small labels on a phone, the header fits at 768 px, and keyboard focus is kept after "Remove this profile" and Sign out.
- 1.7.4: the profile button no longer runs off the edge of a 768 px touch screen, the header takes two rows and not three at 360 px, a long name no longer makes the page slide sideways, focus moves to the message after "Not you?" and back after "Keep it", the Tab key reaches the sample button first on a phone, and removing a profile also clears a half-typed part.

## What changed in 1.6

1.6.1 fixes a review of 1.6.0: the near-miss hint follows inches, keyboard focus stays on the 3D buttons, the drawing is back to its 1.5 size, and the 3D button no longer covers a dimension.

A 3D view of the rack, in the 1.5 look. Matching, sizes and saved data work exactly as before.

- On the first page the sample rack is now 3D: it checks each offcut and says why, turns the part and traces it onto the piece it picked. It loads only once it is on screen. On phones it sits below the form.
- On a result, **Watch it in 3D** shows the chosen piece coming off the rack with the part traced on it. The measured drawing is still what shows first. Nothing is cut.
- Inventory has a **3D** view beside List and Rack.
- The "it fits if you turn it" hint and near misses moved up under the answer.
- Without WebGL the flat rack and drawings are used. With reduced motion nothing moves.
- The Start file also serves the pictures and the 3D model.
- Adds `three` and `@react-three/fiber`, more tests (random-input and automated accessibility scans) and notes for AI coding tools (`AGENTS.md`, `docs/website-workflow.md`).

Checked on Linux with Chrome: lint, type check, 256 unit tests and 50 browser journeys against the build. Not tried: real phones, Safari, Firefox, screen readers, printers.

## What changed in 1.5

A tidier look. Matching, sizes and saved data work exactly as before.

- On phones, the form comes right after the opening text. The pictures follow it.
- Rack shelves fill the whole width, and the rack on the inventory page has its own panel.
- Small pictures of pieces show their material, so acrylic no longer looks like aluminum.
- Empty inventory and history pages have a drawing, and totals use the same style everywhere.
- The inventory list is shorter on phones, and the header fits on two rows at 320 px.
- On tall desktop windows, the form stays in view while you scroll the answer.

## What changed in 1.4

Three changes suggested by Prelint, an AI reviewer that read the 1.3 pull request.

- In inches, the material price is per square foot. It is still saved per square meter, to the cent, so switching units never changes it.
- 3/16 inch is 4.763 mm, and people often write 4.76. Those are still different thicknesses, so the piece is refused. If everything else fits and the difference is at most 0.01 mm, the app now says it may be the same sheet, and **Use thickness** searches again with that piece's thickness.
- The labels panel says which unit the labels will print in.

Version 1.4.1 adds one more, from Prelint's review of 1.4. After **Use thickness**, a note on the result says which thickness was searched, which piece it came from, what you had typed, and that pieces saved with the typed thickness are left out. It goes away when you type a thickness yourself.

## What changed in 1.3

You can now work in inches. The **mm / in** switch is at the top of every page, and this browser remembers your choice.

- Type 3.5, 3 1/2, 3-1/2, 1/2, ½ or 3 1/2". A fraction needs a space or dash after the whole number. "31/2" is refused with a hint, because it could be read as 15 1/2.
- Sizes that are a neat fraction show as one, down to 1/64. Others show as a decimal, so a 100 mm piece is 3.937 in.
- Switching rewrites what is in the form, so the part stays exactly the same size.
- Shared files and QR labels always hold millimeters, so teammates can each use the unit they like.

The matching rules did not change.

## What changed in 1.2

Version 1.2.1 fixes problems found in a review of 1.2.0: the bundled fonts now load when the app is opened with the Start file, long bin names and IDs stay readable on the rack, and pieces stand on their shelf. Version 1.2.0 is a visual redesign (the shop-rack look, materials drawn as they look in real life, and a Rack view of every piece to one scale). The matching rules did not change.

## What changed in 1.1

Version 1.1.1 had two fixes from a review of 1.1, described at the end of this list.


- If an incoming list would change existing pieces, check the affected IDs in **Review team changes**. Cancel to leave the list alone. New pieces without conflicts still import directly.
- A teammate can export the deletion of the final piece. A conflicting edit during review stops the import and prompts a fresh review. If two teammates saved too much leftover material, check the physical rack and correct the duplicate before combining again.
- Drag a photo handle, tap it then tap the photo, or use arrow keys (Shift moves ten pixels). A short line connects a displaced handle to the measured point. A new photo starts at zero corners. **I checked it with a ruler** clears the estimate after you check both dimensions.
- See [the field test](docs/Field-test.md) for a short, repeatable trial with a teammate.
- 1.1.1: dragging a handle that had been moved aside used to put its corner off by the same distance, up to about 20 mm on a phone. Now a corner always lands where you drop the centre of its handle, and a browser test checks every corner after a drag.
- 1.1.1: the Start file no longer serves an out-of-date ready-made copy. Each build records a fingerprint of the code it came from. If the code has changed since, the Start file starts the normal way instead.

## Run it on your computer

**Quickest way (any computer with Node.js 22.12+ or 24+):** unzip the project, open a terminal in the folder, and run one file. It checks your Node version, installs everything, builds the app and opens it in your browser.

- Windows: double-click **Setup ScrapMatch.bat**
- macOS or Linux: run `bash setup.sh`

After that, **Start ScrapMatch.bat** (Windows) or `bash setup.sh` again starts it any time.

**Windows release ZIP**  Extract everything into a new folder. With Node installed, double-click **Start ScrapMatch.bat**. Open http://localhost:5173/#sample for the demo. Use the same browser and address as before to access existing personal records. Save a copy of your list before trying a team import.

**Source development**

You need [Node.js](https://nodejs.org) 22.12 or newer (22 LTS or 24 LTS). These commands work in Windows PowerShell, Command Prompt, macOS and Linux.

```
cd scrapmatch
npm install
npm run dev
```

Open http://localhost:5173. Press Ctrl+C in the terminal to stop.

On Windows, extract the complete release ZIP and double-click **Start ScrapMatch.bat**. If the bundled `dist` folder is present and was built from the code in the folder, the launcher serves it on localhost using Node alone, with no npm or internet access. If the code has changed since that build, it says so and starts the normal way (`npm install` if needed, then `npm run dev`). **Start for phone.bat** also lets a phone on the same Wi-Fi open the app.

If PowerShell says running scripts is disabled, use Command Prompt, or type `npm.cmd` in place of `npm`.

No account, API key, environment variable or internet connection is needed once it is installed.

## How matching works, in five sentences

1. A piece must be the same material and exactly the same thickness as the part.
2. The edge margin is taken off all four sides, which leaves the usable area. A cutter or clamps can make that space bigger.
3. The part is tried as entered, and also turned 90° if you allow it.
4. It fits when both its width and its height are no bigger than the usable area.
5. Among the pieces that fit, the smallest one comes first, so bigger pieces stay free for bigger parts.

Ties go to the piece that needs no turning, then to ID order. This is a simple rule that anyone can check. It does not plan ahead. Cutting a small part from a long, narrow piece could use up the only piece long enough for tomorrow's part, so the app lists every piece that fits and you can choose another one.

### Several parts at once

Ask for 2 to 200 identical parts and set the gap between them. ScrapMatch lays them out in one simple grid: parts across × parts down, all facing the same way.

- Parts across = (usable width + gap) ÷ (part width + gap), rounded down. Parts down works the same way.
- If no single piece holds them all, it says how many the pieces hold together and how many need new stock.

A cleverer layout, such as mixing turned and unturned parts, can sometimes fit more. ScrapMatch does not look for one.

### Cutter and clamps

To cut a part free, the cutter goes around its outside and removes a path as wide as itself. That path has to stay on the piece and off the clamps.

- Space kept at an edge = the bigger of the edge margin and (clamp reach + cutter width). An edge without a clamp counts a reach of 0.
- Gap between parts = the bigger of the typed gap and the cutter width, because neighbors share one pass.
- The margin is never added on top. If you want extra room, type a bigger margin.
- Left, right, top and bottom are the edges of the piece as it is drawn. Clamps go on opposite edges, or on all four.
- Positions on the setup sheet are measured from a corner of the **clear area**, which may not be a corner of the piece itself. Mark that corner first. Parts sit in the middle of the usable area, as drawn.
- Positions are the edges of the finished part. They are not a toolpath, and the app does not make G-code.

### Why turning helps, and why area is not enough

A rectangle has to fit in two directions at once. A 180 × 80 mm plate cannot go across a 90 mm wide space, but turned it only needs 80 mm across and 180 mm down.

Area alone gives wrong answers. AL-033 has 89 × 210 = 18,690 mm² and the part needs only 14,400 mm², so there is plenty of area. After the margin it is still 79 mm wide, and the part needs 80.

### Worked sample

Part: 180 × 80 mm, 3.175 mm Aluminum 6061-T6, 5 mm margin.

| Piece | Bin | Clear area | Usable area | Result |
| --- | --- | --- | --- | --- |
| AL-014 | B2 | 100 × 200 | 90 × 190 | Fits turned. 14,400 ÷ 20,000 = 72% |
| AL-021 | A1 | 250 × 150 | 240 × 140 | Fits as entered. 14,400 ÷ 37,500 = 38.4% |
| AL-033 | C4 | 89 × 210 | 79 × 200 | 1 mm too narrow, even turned |
| AL-042 | D3 | 200 × 100 | | Wrong thickness, 3.2 mm |
| AC-005 | E1 | 200 × 100 | | Wrong material |

The sample stock is fictional. Only the sizes are stored. Every result is calculated when you open it.

### Formulas

- Usable width = piece width − 2 × the space kept at the left and right edges. Height works the same way with top and bottom.
- Piece area used = area of all the parts ÷ whole clear area of the piece. The margin counts as part of the piece.
- Estimated value = area of all the parts in m² × price per m². Sample: 0.0144 m² × $300 = $4.32.

Estimated value is roughly what that much material costs to replace. It does not prove money was saved. The jump from 38.4% to 72% is not a 33.6% saving either: the part is the same size both times.

### Estimating a size from a photo

Put a sheet of paper flat beside the piece and take the photo from above. You mark the four corners of the paper and the four corners of the clear rectangle. Nothing is recognized by AI.

The paper's real size is known, so the app can work out exactly how the camera stretched the flat surface and undo it. The method is called a homography. Then it moves every corner slightly to see how much the answer changes, which gives the margin of error, and fills in the size rounded down past that margin.

It assumes the paper and the piece lie in the same flat plane. In a test with a simulated camera, 2 pixels of shake and 3,000 random views, the margin covered the true size more than 95% of the time. Real photos still need checking.

### Why lengths are stored as whole numbers

Computers store most decimals approximately, so `0.1 + 0.2` is not exactly `0.3`. ScrapMatch stores micrometers: 3.175 mm becomes 3175. Whole numbers compare exactly, so a 189.999 mm piece is correctly refused when 190 mm is needed.

One inch is exactly 25,400 micrometers, but 1/16 inch is 1587.5, which is not a whole number. A size like that is rounded once, when you type it: piece sizes up, part sizes, margins and gaps down, and thickness to the nearest. Rounding everything to the nearest would refuse parts that fit exactly. A 6 inch part on a 6 1/8 inch piece with a 1/16 inch margin would come out 1 micrometer too big. Each number moves by less than 1 micrometer, which no ruler can show. The app still warns when a fit has less than 2 mm to spare.

## Where your data lives

- Your inventory, photos and history stay in this browser on this device, in a built-in database called IndexedDB. Nothing is uploaded.
- The name, team and PIN from the login page stay in this browser too (`localStorage`). The PIN is not stored as typed, but a short PIN is easy to guess, so treat it as a name tag and not a lock. One browser has one profile and one list.
- There is no live team list. To share, open **Inventory** and choose **Save list to a file**. Send it to a teammate, who chooses **Combine with a file** and sends theirs back. The file holds everything in the list, photos and history included, so share it only with people you trust.
- When lists are combined, the newest details win, a piece that anyone used stays used, and if two people used the same piece the earlier use counts and the app says so. The later one is kept with it, leftovers included, so if the earlier one was a mistake and gets undone, the piece still stays used. Two different pieces with the same ID are never merged. One has to be renamed.
- "Newest" depends on each device's clock being right.
- With three or more people, lists can differ for a while in rare cases. They match once everyone has combined with everyone else.
- Printed QR labels hold the piece's ID, size, material and location in the code itself. Anyone who scans one can read those details, so don't put private information in a location name. The details stay in the phone's browser and are not sent to a server. A printed label can't update, so print a new one if the piece changes.
- Labels printed at a Wi-Fi address only work on that Wi-Fi, while ScrapMatch is running there. The app says so.
- Clearing site data can remove your inventory. A saved list also works as a backup.
- Photos are shrunk to 1200 pixels and redrawn, which drops the original file and its location data.
- The sample lives in memory only. It has no connection to the database, so **Reset sample** cannot touch your records. Refreshing leaves the sample.

## What it does not do

- One part size at a time and one rectangular clear area per piece. No odd shapes, and no mixing different parts on one sheet.
- Parts sit square to the edges. No 45° placement.
- Lengths are in millimeters or inches, one at a time for the whole screen. No feet and inches together, like 1' 6".
- A ruler is still best. The photo tool only estimates a size, and those pieces stay marked until someone measures them.
- It knows the width of your cutter and how far your clamps reach in, and nothing else about the machine. It does not know about clamp height, tool holders, tabs, cutting depth, bed size, or speeds and feeds.
- After a cut, you measure what is left and choose **Add what is left**. The app fills in the material, thickness and location, and refuses a size with more area than the cut could leave. Undoing the cut removes that leftover, so the same material is not counted twice. If a teammate already used the leftover, the app says so and asks you to check the rack.
- Measurements can be wrong. The app warns when a fit or a miss is within 2 mm, so you know to measure again.

**Size check only. Verify the actual piece, material and usable area before fabrication.**

## How the code is organized

| Place | Job |
| --- | --- |
| `src/domain/` | The rules: units, matching, ranking, values, drawing geometry. No screen code, so it can be tested alone. |
| `src/data/` | Sample data, the two stores (memory and IndexedDB), the rules they share, photo shrinking, reading and writing shared lists. |
| `src/components/` | The parts of the screen. |
| `src/App.tsx` | Page switching, sample or personal mode, dialogs. |
| `tests/` | Checks on the rules. |
| `e2e/` | A real browser clicking through the app. |
| `docs/` | A real-size paper kit for testing the app with a teammate. `tools/make-test-kit.ts` makes it. |

Built with React, TypeScript, Vite, plain CSS and hand-written SVG. The same matching code runs for the sample and for real inventory.

## Tests

```
npm run lint
npm run typecheck
npm test
npx playwright install chromium
npm run test:e2e
npm run test:e2e:preview
```

`test:e2e` uses the development version and `test:e2e:preview` builds and tests the finished version. `npm run check` runs everything except the install and the development browser tests.

If the browser download is blocked, point the tests at your own Chrome. In PowerShell:

```
$env:PLAYWRIGHT_CHROME = "C:\Program Files\Google\Chrome\Application\chrome.exe"
npm run test:e2e
```

To run the same tests in Safari's engine, build first, then:

```
npx playwright install webkit
npx playwright test --config playwright.safari.config.ts
```

Only Chrome can make a PDF in these tests. In WebKit the setup sheet tests lay the page out at the size of the paper and count the sheets. In Chrome that count must match the real PDF.

### Results for 1.12.2

December 31, 2026. Windows 11 and Google Chrome. Lint and TypeScript passed. All 330 unit tests passed. All 138 browser journeys passed against the built app. In development 137 passed, and one was skipped because only the finished page carries the rules it checks. In WebKit 27.2 on Windows, all 138 passed. The full WebKit run before that one had 13 journeys pass the 30-second limit on a slow computer. The limit there is now 60 seconds, and in the final run the slowest took 23.3. Before the drawing was fixed, the "ResizeObserver loop" message came up 5 times in 88 tries. After the fix it came up 0 times in 102. Not tested: real phones, Firefox, screen readers, printers, students.

### Results for 1.12.1

December 31, 2026. Windows 11 and Google Chrome. Lint and TypeScript passed. All 330 unit tests passed. All 135 browser journeys passed in development and against the built app. In WebKit 27.2 on Windows, 132 passed. Two make a PDF, which WebKit cannot do there. One label journey stopped at its first click because the browser stalled. Repeated 20 times, it passed every time. An earlier run failed in a login journey that typed before the app had moved the cursor to its message, so the text went nowhere. The journeys now wait for the cursor. Not tested: real phones, Firefox, screen readers, printers, students.

### Results for 1.12.0

December 30, 2026. Windows 11 and Google Chrome. Lint and TypeScript passed. All 328 unit tests passed. All 135 browser journeys passed in development and against the built app. In WebKit 27.2 on Windows, 133 passed. The other two make a PDF, which WebKit cannot do there. In earlier runs, journeys timed out while two suites ran at once, one journey found that a double press on a slow device could set two pieces aside, which was fixed, and two journeys were changed to wait for an animation or a save. A Claude agent tried to break **Not there** and found 11 problems, which were fixed. It was not a test with students. Not tested: real phones, Firefox, screen readers, printers.

### Results for 1.11.3

December 30, 2026. Windows 11 and Google Chrome. Lint and TypeScript passed. All 311 unit tests passed. All 127 browser journeys passed against the built app. In development 125 passed the first time. The other 2 measured the rack while its pieces were still sliding in, and passed after the test was changed to wait. In WebKit 27.2 on Windows, 124 passed. Two make a PDF, which WebKit cannot do there. One tour journey stopped on a "ResizeObserver loop" browser message, and then passed 5 times out of 5 when run again. Not tested: real phones, Firefox, screen readers, printers.

### Results for 1.11.2

December 30, 2026. Windows 11 and Google Chrome. Lint and TypeScript passed. All 295 unit tests passed. All 111 browser journeys passed in development and again against the built app. In WebKit 27.2 on Windows, 109 pass, one of them after a timing flaw in the test itself was fixed. The other 2 make a PDF, which WebKit cannot do there. One-time checks, not kept as tests: matching agreed with laying parts down one by one on 300,000 random pieces, two lists edited apart came out the same in 1,200 combines, 6,000 damaged list files were refused or read safely, and a list of 1,500 pieces worked. Not tested: a real iPhone or any other real phone, iOS older than 16.4, Safari on a Mac, Firefox, screen readers, printers, or students with real scrap.

### Results for 1.11.1

December 30, 2026. Windows 11 and Google Chrome. Lint and TypeScript passed. All 294 unit tests passed. All 106 browser journeys passed in development and again against the built app. In WebKit 27.2 on Windows, the engine inside Safari, 104 passed. The other 2 make a PDF, which WebKit cannot do there. A script also pressed about 370 buttons, links and switches one at a time at laptop size in Chrome and at iPhone 15 size in WebKit, and another made about 10,000 random presses and odd entries in Chrome. Not tested: a real iPhone or any other real phone, Safari on a Mac, Firefox, screen readers, printers, or students with real scrap.

### Results for 1.11.0

December 29, 2026. Windows 11 and Google Chrome. Lint and TypeScript passed. All 294 unit tests passed. All 101 browser journeys passed in development and again against the built app. Not tested: real phones, Safari, Firefox, screen readers, printers, or students with real scrap.

### Results for 1.10.1

December 28, 2026. Windows 11 and Google Chrome. Lint and TypeScript passed. All 294 unit tests passed. All 95 browser journeys passed in development and again against the built app. Not tested: real phones, Safari, Firefox, screen readers, printers, or students with real scrap.

### Windows results for 1.5.0

December 26, 2026. Windows 11, Node 26.13.0 and Google Chrome 159. Lint and TypeScript passed. All 228 unit tests passed. All 45 browser journeys passed in development and again against the built app. In earlier runs, a few journeys timed out while the computer was busy. One of them had a timing flaw in the test itself, which was fixed. Another timed out once, then passed 34 repeats. axe-core was run on 44 screens from 320 to 1440 px wide and found no violations. That is an automated scan and does not prove WCAG compliance. Not tested: real phones, Safari, Firefox, screen readers, printers.

### Windows results for 1.4.1

December 26, 2026. Windows 11, Node 26.13.0 and Google Chrome 159. Lint and TypeScript passed. All 228 unit tests passed. All 44 browser journeys passed in development and again against the built app. axe-core was run on 44 screens from 320 to 1440 px wide, including the new note, and found no violations. That is an automated scan and does not prove WCAG compliance. Not tested: real phones, Safari, Firefox, screen readers, printers.

### Windows results for 1.4.0

December 26, 2026. Windows 11, Node 26.13.0 and Google Chrome 159. Lint and TypeScript passed. All 227 unit tests passed. All 43 browser journeys passed in development and again against the built app. axe-core was run on 40 screens from 320 to 1440 px wide, mostly in inches. It found one problem, a button whose spoken name did not match its text. That was fixed, and the scan was run again with no violations. That is an automated scan and does not prove WCAG compliance. Not tested: real phones, Safari, Firefox, screen readers, printers.

### Windows results for 1.3.0

December 26, 2026. Windows 11, Node 26.13.0 and Google Chrome 159. Lint and TypeScript passed. All 222 unit tests passed, 61 of them new for inches. All 41 browser journeys passed in development and again against the built app. Eight are new and run in inches, at four screen sizes from 320 to 1440 px wide. The axe-core scans were not repeated for this version. Not tested: real phones, Safari, Firefox, screen readers, printers.

### Windows results for 1.2.1

December 25, 2026. Windows 11, Node 26.13.0 and Google Chrome 159. A clean `npm install` worked. Lint and TypeScript passed. All 161 unit tests passed. All 33 browser journeys passed in development and again against the built app. **Setup ScrapMatch.bat** and **Start ScrapMatch.bat** were each run on a copy with nothing installed, and both installed, started and served the app. With the ready-made build, every font file was served, and the two the sample page uses loaded with no errors. The axe-core scans were not repeated on Windows, and **Start for phone.bat** was not tried. Not tested: real phones, Safari, Firefox, screen readers, printers.

### Linux results for 1.2.1

December 24, 2026. Linux, Node 22.23.5 and Google Chrome. Lint and TypeScript passed. All 161 unit tests passed. All 33 browser journeys passed in development and again against the built app. axe-core was run on 79 screens from 320 to 1440 px wide, plus the photo tool, with the app served by the same server the Start file uses. It found no violations. That is an automated scan and does not prove WCAG compliance. Not tested in this run: Windows (see above), real phones, Safari, Firefox, screen readers, printers.

### Linux results for 1.2.0

December 19, 2026. Linux, Node 22.23.5 and Google Chrome. Lint and TypeScript passed with no warnings. All 160 unit tests passed. All 29 browser journeys passed against the built app (`npm run check`). axe-core (WCAG 2.0/2.1 A and AA plus best-practice rules) was run on 32 screens at 1440, 768, 390 and 320 px wide (first visit, result, turned fit, near miss, add dialog, inventory list, inventory rack, history) and found no violations. That is an automated scan and does not prove WCAG compliance. Not tested: real phones, Safari, Firefox, screen readers, printers.

### Linux results for 1.1.1

December 18, 2026. Linux, Node 22.23.5 and Chrome for Testing 158. Lint and TypeScript passed. All 154 unit tests passed. All 27 browser journeys passed in development and again against the built app. The axe-core scans were run again on all 67 screens and found no violations, including the photo tool on a phone at Fit zoom. In a simulated phone photo, a 105 × 205 mm piece read as 105 × 205 mm. In 1.1 before the fix it read 86 × 205 mm.

These checks have not been run on Windows for 1.1.1.

### Windows results for 1.1

December 18, 2026. Windows, Node 26.13.0 and installed Google Chrome. Lint, TypeScript and production build passed. All 154 unit tests passed. All 27 browser journeys passed in development and again against the built app. The offline server also opened the sample in Chrome, switched from A1 to B2 when rotation was enabled and refused a request for the source package manifest.

The Windows run reused existing dependencies plus the upstream qrcode-generator 2.0.4 files. A clean npm install was unavailable in this environment. The phone-size browser test now checks all eight hit areas for overlap, and the replacement-photo test checks error recovery and tap placement. The 67 axe scans were not repeated on Windows. Physical phone, printer, screen reader, Firefox, Safari and real-shop testing remain open.

### Previous results

Run on December 17, 2026 on Linux with Node 22.23.5 and Chrome for Testing 158.

| Check | Result |
| --- | --- |
| Lint and type check | No errors or warnings |
| Unit tests | 140 passed |
| Browser journeys, development version | 25 passed |
| Browser journeys, production build | 25 passed |
| QR labels printed to PDF and read back with OpenCV | 14 of 14 read |
| Accessibility scans with axe-core, 67 runs across desktop, phone and small-window sizes | One problem found: in the photo tool on a phone, two corner handles can overlap until you zoom in to 2× |

The original Windows installation from December 16 remains separate from the 1.1 release.

Still to check by hand: a real phone and its camera, scanning a paper label, Safari and Firefox, a screen reader, and paper from a real printer. An automated scan finds only some accessibility problems, so it does not prove the app meets WCAG.

## Publishing

The live app is at https://sanilsharpsheep.github.io/scrapmatch/ and the code is at https://github.com/SanilSharpsheep/scrapmatch. Each push to `main` runs lint and the unit tests, builds the app and updates the live site with GitHub Pages. The steps are in `.github/workflows/pages.yml`.

Before each push, look for anything private: photos, names, `.env` files and exported lists. GitHub keeps old versions, so removing something later does not fully hide it.

December 25, 2026: the live app was opened signed out in Google Chrome at 1440 × 900 and at a 390 × 844 phone size. The sample gave A1, then B2 with rotation, then C4 at 79 mm. A saved piece was still there after a refresh, the fonts loaded and no page errors were logged. This was not a real phone.

See [CREDITS.md](CREDITS.md) and [DEMO.md](DEMO.md).
