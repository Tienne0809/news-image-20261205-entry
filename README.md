# The Saturday World — 5 December 2026 in one image

[![Bounty](https://make.fun/badge/news-image-20261205.svg)](https://make.fun/bounty/news-image-20261205)
[![Rank](https://make.fun/badge/news-image-20261205/Tienne0809/news-image-20261205-entry/rank.svg)](https://make.fun/bounty/news-image-20261205)
[![Reward](https://make.fun/badge/news-image-20261205/Tienne0809/news-image-20261205-entry/reward.svg)](https://make.fun/bounty/news-image-20261205)

An entry for the make.fun bounty **news-image-20261205**: sum up 5 December 2026's world news in one image.

The image is a complete newspaper front page for **Saturday 5 December 2026**, drawn entirely by code. `main.ts` (TypeScript, Node standard library only, no network, no dependencies) renders a 1024 x 1024 PNG with its own small raster engine: a hand-set 5x7 bitmap typeface, layered vector-style illustration scenes, engraved hatching, dithering and a stochastic halftone grain, all in exactly three inks — navy `#1D2F52`, cream `#F7F2E7`, red `#B3352C`.

## What is on the page — 52 stories

- **1 hero story:** a US F-16 went down near the Strait of Hormuz and the pilot was rescued, with a full-width drawn scene (jet, parachute, drone boat, rescue helicopter, sun over the strait) and a short report column.
- **16 illustrated panels**, each with its own drawn scene: the Kyiv and Kaniv dam strike toll, the Reko Diq siege ending, the Plateau village raids in Nigeria, the Fujian tunnel fire, flooded Gaza camps, Saudi Arabia's pledged response to Houthi strikes, the tanker fire near Fujairah, Ebola passing 12,500 cases, Tianwen-2 sampling asteroid Kamo'oalewa, Gambia voting, the MI6 chief's Doha speech, the FBI naming the ARTEX attack tool, Hadjar's maiden F1 pole, Chelsea 3-0 Liverpool, the posthumous pardon for Billie Holiday, and the New Zealand recount.
- **35 one-line briefs** in two columns, every headline leading with the verified result first.
- A **market stat strip** with the day's closes (S&P 500 7,297.07, Brent $91.63, gold $3,783.3 and the index moves) and a **UTC timeline** of the day (03:59 Tianwen-2 contact, 12:30 Chelsea kick-off, 14:00 Abu Dhabi qualifying, 17:00 Gambia polls close, late: the siege ends).

Every story was checked against a real report dated 5 December 2026 before it was set on the page; later developments that only emerged on 6 December were kept off the page.

## Run it

```sh
MAKEFUN_OUTPUT_DIR=/path/to/output node main.ts
```

Needs Node 22 or newer (the harness runs `main.ts` directly). The render is deterministic: fixed seeds, no clock, no randomness from the environment, so two runs produce byte-identical `entry.png` files. The PNG is 1024 x 1024 and well under the 1 MiB cap.

## License

MIT — see `LICENSE`.
