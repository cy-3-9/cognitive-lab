# Cognitive Lab

**English** · [简体中文](README.zh-CN.md)　 |　[Play online](https://cy-3-9.github.io/cognitive-lab/) · [Download ZIP](https://github.com/cy-3-9/cognitive-lab/releases/download/v2.3.9/cognitive-lab-2.3.9.zip)

A red three goes left. Did it go left because it was red, odd, or below seven? The next card might tell you. A few cards later, the rule might change.

Cognitive Lab started with that card game. It now includes seven short experiments in attention, memory, reasoning and creative writing. Play in English or Chinese in your browser, or download the ZIP to play offline on your computer. No account, installation or subscription required.

![Cognitive Lab in English with Rule Switch and the six other activities](media/screenshots/preview-en.png)

## Start with a hand of cards

Open **Rule Switch → Tutorial & short rounds** for a guided 16-card game. Use the arrow keys or tap a side. If a red three went left, a black three can test whether color mattered.

In **Practice**, pick a card to test a hunch. The guess menu lists this round’s rules first. If you type a guess, it takes precedence until you clear the text. **Experiment** saves the explanation for the end. The report shows where the rule changed, which cards helped distinguish it and how long you took to adapt.

## Pick your next experiment

| Experiment | What you do |
| --- | --- |
| **Rule Switch** | Discover a sorting rule from feedback. Try a different explanation when the pattern breaks. Inspired by the Wisconsin Card Sorting Test. |
| **Schulte Table** | Find numbers or letters in order on a 3×3 to 10×10 grid. Try alternating red and black, then compare time and misses with recent rounds on this device using the same settings and input method. |
| **Stroop Effect** | Match the word to a color block or the ink to a color name. Try 4, 6 or 8 colors for 30, 60 or 120 seconds, or complete 10–70 trials. Compare speed and accuracy on matching and conflicting trials. |
| **Dual N-Back** | Compare a position, a sound or both with a cue 1–7 steps earlier. Play the first pair in the four-step demo when ready. The first cue follows two quiet seconds. Responses are final in training. Only the demo allows changes. |
| **False Memory** | Study 6, 12, 24 or 48 words. See which familiar-sounding words you remember despite never seeing them. |
| **Guess the Rule** | Test sets of three numbers. Can you find a counterexample to your first guess? |
| **Five-Sense Story** | Draw 3, 5 or 7 nouns or noun phrases from a bank of 144. Combine everyday objects, different eras or imaginary worlds in one scene. |

### Try the Stroop challenge

When RED appears in blue, **read the word** by choosing the red block, or **choose the ink** by selecting the label BLUE. Keys 1 through 8 map to red, blue, green, yellow, purple, pink, black and orange. Only the colors in play are active.

- **Timed** rounds advance immediately. See how many you can get right before time runs out.
- **Fixed count** starts at 20 trials and adjusts in steps of 10. The brief feedback after each response is excluded from your time.

Mean reaction time uses correct answers only. Expand the trial history to see each word, ink, choice and time. Because the answer cues have changed, the archive tracks earlier versions separately.

## Finding your way around

Explore, My archive and About share a navigation bar at the top. It fades as you scroll. Once it’s out of sight, tap ☰ or move the pointer to the top edge to open the floating menu without losing your place. Swipe up on the menu, scroll the page, tap × or press Esc to dismiss it. Experiment setup screens start with the menu tucked away.

Choose a tab or the logo to go to the top of its page. To return to the experiment you picked in the list, use the back arrow or your browser’s Back button instead.

Choose **History** on the results screen to open the round you just finished. **My archive** in the navigation bar opens the overview.

On long pages, tap ↑ near the bottom right to return to the top. Open instructions and settings stay as they are.

On short landscape screens, smaller illustrations and tighter spacing bring the setup controls closer together. Guess the Rule and Five-Sense Story start with the puzzle or nouns in view.

On phones and tablets, the Schulte grid fits the available space when you rotate the screen. If the grid still looks tiny or the page title stays visible during a round, refresh the page and try an up-to-date browser. When reporting a layout issue, include the device, browser version and screen orientation.

The Schulte grid hides and its clock pauses while you confirm a restart or exit. False Memory asks for confirmation if you submit with no words selected.

## Play offline

1. Download the ZIP above and extract the **whole folder**.
2. Open `index.html` in Chrome or Edge. You can also open `app/index.html` directly.
3. Select **EN** at the top right. Choose a dark, light or system theme. For N-Back, use **Test sound** before starting.

Keep the audio files under `app/assets/audio/`. Position-only N-Back also works without sound.

## Keep your records

**My archive** compares sessions with the same settings. Completed sessions and saved stories stay in the current browser. There is no cloud sync. The story editor can copy your text and a feedback prompt, and you choose whether to share them.

**Avoid private or incognito browsing if you want to keep your records.** A private window may show a saved round until the last private window closes. Export your records before closing it.

| Action | What to expect |
| --- | --- |
| Return to the same address with the same browser and profile | Your records and theme usually remain available. |
| Clear only browsing history or cached files | Records usually stay intact. |
| Clear cookies **and site data**, clear app data or uninstall the browser | Records, stories and preferences may be removed. The app uses local storage, which is separate from cookies alone. |
| Switch devices, browsers, profiles or domains, or move the extracted folder | Check the original browser and address first. The new location may have a separate archive. |

Automatic cleanup, browser storage limits or low device space can affect saving. If a save fails, export before refreshing or closing the page. If the archive is damaged, download the original data for recovery and export the readable records separately. The raw file is not an importable backup.

**Back up and restore**

- In My archive, choose **Export JSON** and keep the file outside the browser. Choose **Import JSON** in the new location to merge completed records. Keep the file private. It contains your stories and detailed results. CSV contains summaries only.
- Drafts, unfinished card sessions and preferences stay separate. Close older versions before updating and resume any one card session in a single tab.
- **Coming from v12?** Export JSON from the old trend window, then import it in My archive. The earlier format stores summaries only. The new app does not automatically read the old storage key.

## Run the tests

The app uses plain HTML, CSS and JavaScript. Node.js and Playwright are only needed for development.

```sh
cd app
npm ci
npx playwright install chromium
npm test
```

The [test suite](app/tests/) covers scoring, seeded sequences, saved sessions, concurrent tabs, recovery and browser interactions. It also simulates older browsers missing modern layout features. For Firefox or WebKit, install the corresponding Playwright browser and set `BROWSER` to `firefox` or `webkit`.

[Report a problem](https://github.com/cy-3-9/cognitive-lab/issues) with the activity, settings, browser and steps to reproduce it. Please leave personal records and stories out of public reports.

## License

Code © 2026 涧微 · [MIT License](LICENSE).
