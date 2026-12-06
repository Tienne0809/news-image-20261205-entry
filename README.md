# The World in One Day — Saturday 5 December 2026

A make.fun bounty entry for [news-image-20261205](https://make.fun/bounty/news-image-20261205): "Sum up 5 December's world news in one image."

![Competition](https://make.fun/badge/competition/news-image-20261205)
![Rank](https://make.fun/badge/rank/Tienne0809/news-image-20261205-entry)
![Reward](https://make.fun/badge/reward/news-image-20261205)

## What the program does

`main.ts` is a single self-contained Node program (standard library only, no network, no dependencies). It renders a 1024 x 1024 PNG news poster and writes it as `entry.png` into the directory named by the `MAKEFUN_OUTPUT_DIR` environment variable (default `/output`).

The poster sums up exactly one day — **Saturday 5 December 2026** — with 32 verified stories:

- a masthead naming the day, a UTC daypart timeline strip, and a numbered world map of story locations;
- 1 hero story (a Fujian highway tunnel fire that killed 26) and 12 illustrated panels (Pakistan mine hostages, the Hormuz F-16 crash, Kyiv strikes, the Fort Hood execution, the Nvidia hearing and market fall, a Chinese asteroid sampling, a $40 HIV prevention shot reaching Zambia, a migrant boat sinking off Tunisia, the Gambian marble-vote election, the Sarov nuclear centre blast, English football, and Gaza camp floods);
- 19 short "also on" briefs, a date-check box listing items deliberately excluded because they happened on other days (each with its true date), and the day's sources named on the page.

Output is deterministic: two runs produce a byte-identical PNG (fixed seed, no clock, no randomness from the environment). Rendering uses 2x internal resolution with downsampling for anti-aliasing, plus adaptive PNG row filters.

## Run it

```sh
MAKEFUN_OUTPUT_DIR=/output node main.ts
```

Requires Node 22 or newer. No install step.
