# Number Holidays: Rebuild Plan (draft)

> Status: **v16 shipped** (2026-11-28). Calibration rounds 1–6 and 9–18 (rating rounds finished for now), the round 7 rarity rule and round 8 share caps (§4). Open problem: density
> (§4, last part). Run `node tools/density.js` to measure it.

## 1. The goal

Open the site at any moment and there's always something fun coming up: about
**at least 4 (ideally ~10) cool ages a day, for one person**, mixing exact units (seconds, Fridays, Mars years…)
and ways of writing the number (decimal, binary, hex words…). Each one should be
fun to see, fun to say out loud, and fun to think about.

The current site has three problems:

- **It's a filter, not a curator.** Every value that passes a pattern check counts
  equally, so "45,329² seconds" ranks the same as "1,000,000,000 seconds".
- **Its density is uneven.** Patterns get sparser as numbers grow, so a 5-year-old
  gets a flood and an 80-year-old gets a trickle. It's also clumpy: ten hits in an hour,
  then nothing for two days.
- **It's form-first.** You fill in checkboxes and get a 250-row table. Nothing tells you
  "this is what's happening *right now*".

## 2. Core idea: generate broadly, score, then pick a set with even density

```
candidates  =  units × representations × patterns      (as many as we can find)
score       =  how cool each one is                     (calibrated on you, §4)
schedule    =  keep everything that passes, ≥4/day goal  (§5)
```

The checkbox filters go away. Users can still mute a unit or a kind of pattern, but the
default view is a curated feed.

## 3. Candidate engine

### Units (exact and canonical only, after calibration)
- **Calendar:** seconds, minutes, hours, days, weeks, fortnights, months, years.
  Months and years follow the calendar, not averages.
- **Weekday counts:** your Nth Monday … Nth Sunday
- **Planet years:** Mercury, Venus, Mars, Jupiter, Saturn
- **Fine / physical:** milliseconds, nanoseconds, Cs-133 ticks, light-distance
  (m, km, miles, AU)
- **Odd but real:** Swatch .beats, microcenturies
- **Banned:** anything estimated (heartbeats, breaths, lunar months, distance
  travelled), arbitrary "units" (songs, movies, records), Planck time (its value isn't
  known exactly)

### Representations
- decimal and SI prefix ("1 gigasecond")
- **binary** (the favourite), hex words shown without `0x` ("C0FFEE, in hex")

### Patterns that survived
- round (d × 10ⁿ), repdigit, 2ⁿ in binary, binary all-ones, hex words, small famous
  integers (69), famous lifespans
- **Dropped:** palindromes, squares and cubes, Fibonacci, digits of constants,
  constants as values, counting digits, niche memes (1337)
- **Being tested:** binary art (block and alternating patterns)

All generators are closed-form or enumerated sequences, keyed to the time window, so
we never scan every integer.

## 4. What makes it cool (calibration round 1)

Twelve samples rated (score /10 after each rule's examples). Rules:

1. **Exact, not estimated. Estimated units are banned** (confirmed by you).
   The unit has to be defined or measurable: no heartbeats, breaths, blinks, or
   "distance travelled around the Sun". The value has to be exact: no approximations
   of irrational numbers.
   *123,456,789 breaths 0 · 2.71828… Jupiter years 4.* Corollary: months and years
   follow the calendar (100 months = the same day of the month), not 30.44-day averages.
2. **The pattern is visible instantly, to anyone, without being told.** Round numbers,
   repdigits, binary 1000…, and small clean integers pass. Long palindromes, squares of
   random bases, Fibonacci, and digits of φ fail ("number soup").
   *binary 2³⁰ 9.5 · 69 Venus years 8 · 100 months 6.5 · Fibonacci 2 · square 1 ·
   palindrome 1.*
3. **Broadly known, not niche.** Culture numbers only if everyone gets them.
   *69: yes. 1337 / 31337: no (1/10).*
4. **No notation clutter.** No `0x`, and no commas breaking symmetry. Put labels
   like "in hex" or "in binary" *beside* the number, never inside it.
   *C0FFEE would be great; 0xC0FFEE scored 5.*
5. **Precision is a feature.** A fine unit pins the moment to the exact minute.
   *22,222,222 minutes 7.*
6. **A representation that makes the pattern more striking is the biggest win.**
   *A 1 followed by thirty 0s in binary scored highest (9.5).*
7. **Obscure units are fine** if they're real and calculable (Venus years, Swatch beats).

Scoring becomes **hard gates** (rules 1–4) plus a ranking among whatever passes
(how striking the representation is, how fine the precision is, how round it is,
how rare it is).

### Problem found: density

With only passing families and exact units (20 units: ns to Saturn years; round,
repdigit, binary powers, base-n powers, hex words, counting digits, 42/69/420), the
expected events per day for **one person** come out like this
(`tools/density.js`):

| age      | 1    | 5    | 10   | 20   | 30   | 50   | 70   | 90   |
|----------|------|------|------|------|------|------|------|------|
| per day  | 1.05 | 0.22 | 0.17 | 0.09 | 0.08 | 0.04 | 0.04 | 0.02 |

For an adult that's roughly **one event every 2–4 weeks**. The goal of 10 a day is
about 100–300× short, and the shortfall can't be closed without breaking the quality
bar. Getting to the target density needs more *subjects*, not looser rules (see §5).

### Calibration round 2: results

| Idea | Score | Verdict |
|------|-------|---------|
| Binary all-ones (111…1 seconds) | 8 | keep |
| Counting weekdays ("your 1,000th Friday") | 8 | keep |
| Hex words without 0x (C0FFEE minutes) | 7 | keep: "a tiny bit arbitrary" |
| Atomic clock (Cs-133) ticks | 7 | keep: exact, though too fast to feel the moment |
| Famous lifespans ("as old as Mozart ever got") | 7 | keep, **only if everyone knows them** |
| Light from your birth (10¹⁶ m away) | 6 | keep, low: "too big a scale for a mere human" |
| Mars sols | 5 | weak: days on another planet feel odd next to its years |
| Decimal / French Revolutionary time | 4 | drop: name too long |
| Counting digits (12,345 days; 1,234,567,890 s) | 3 | drop: the trailing 0 ruins it, and there's no real math pattern |
| Famous durations as units (Bohemian Rhapsodies) | 1 | **drop: opens up a billion arbitrary units** |
| Relational (partner, parents) | no | **one person only** |
| Other subjects (Unix time, pets) | no | **one person only** |
| Lunar months | n/a | **drop: not exact** |

New rules from round 2:

8. **Units must be canonical, not chosen.** A unit is fine if it's a real unit
   (an SI unit, the calendar, a planet's year, a physical constant). It's not fine if
   it's an arbitrary pick from a huge set (songs, movies, records).
9. **Human scale helps.** Astronomically large magnitudes lose some of the magic.
10. **The pattern must be real math or a real word.** "Digits counting up" isn't enough.

Hard constraints: **one person only**, quality bar never lowered, **at least 4/day**.

### The density gap (the main open problem)

Using only families rated 6 or higher, over 22 exact units (`tools/gap.js`):

| age     | 1    | 5    | 10   | 20   | 30   | 50   | 70   | 90   |
|---------|------|------|------|------|------|------|------|------|
| per day | 2.3  | 0.31 | 0.12 | 0.05 | 0.33 | 0.01 | 0.12 | 0.05 |
| target  | 4    | 4    | 4    | 4    | 4    | 4    | 4    | 4    |

Why it's hard: every family of the form "pattern × unit" gets sparser as **1/age**.
From age 30 to 60 your age doubles, but each doubling holds the same number of cool
values. At age 30, 4 a day means about 44,000 qualifying values per unit-doubling,
across all units combined. Right now we have about 1,000.

Ways to close it (each still has to pass calibration):
- **Binary art.** Binary is where the user's taste peaks, and its long strings carry
  the most visible patterns: block patterns (11111 followed by 0s), alternating
  patterns (1010…), and so on. Measured as the densest new family, though it clumps
  near powers of 2.
- **Fine exact units in binary.** Cs ticks and nanoseconds give 60+ bit strings, which
  means more room for patterns.
- **Patterns that recur over time rather than with magnitude** (the only kind that
  can be flat in age). Nothing found yet that passes the bar. **This is the research
  target.**
- **A continuous discovery loop.** Every new family goes through the sampler, gets
  rated, and has its density measured before it ships.

### Calibration round 3: binary art and prefixes

| Idea | Verdict |
|------|---------|
| Binary blocks (11111 followed by 0s) | drop: takes too long to say |
| Binary alternating (1010…) | drop: feels arbitrary |
| 1 followed by 63 zeros, in Cs ticks | acceptable, not great |
| **SI prefixes on any unit** (your idea: femto-decades) | **in**: obscure prefixes sound cool even on unfamiliar units |

11. **Sayable as a short expression.** "2 to the 30" is great; a long binary string with
    no short name isn't. So binary scores fall off past about 40 digits.

Prefixes, as built: every SI prefix (quecto to quetta) × {second, minute, hour, day,
week, year, decade, century, millennium}, with a small count (1–9, repdigits 11–999,
69, 42, 420). Prefixes step by powers of 10, so "1 gigasecond" is the same instant as
1,000,000,000 seconds; there the prefix becomes an alias ("Also: 1 gigasecond").
Genuinely new events come from repdigit and nice counts ("333 megaseconds") and from
long-unit prefixes ("1 millicentury" = 36.5 days). Tiny prefixes like femto would need
a count over 10¹⁴ to reach a human age, so they only re-word round numbers.

### v1 density (real engine, `tools/density.js`, born 1990)

| age | 0 | 1 | 2 | 5 | 10 | 20 | 30 | 40 | 50 | 60 | 70 | 80 | 90 |
|-----|---|---|---|---|----|----|----|----|----|----|----|----|----|
| per day | 2.24 | 0.24 | 0.15 | 0.08 | 0.06 | 0.003 | 0.016 | 0.008 | 0.011 | 0.014 | 0.005 | 0.003 | 0.005 |

Lifetime total from 0 to 90 is 1,624 events (0.05/day); the target is 131,000.
By family: prefix 487, repdigit 256, round 246, weekday 182, pow2 169, hex 134,
ones 89, lifespan 40, nice 21. The UI copes by leading with a live countdown to the
next event and looking years ahead.

### Calibration round 4: decisions (2026-11-27)

- **Any whole count of an elegant prefixed unit is decent**: "68 hectodays". Counts
  stop at 999 ("not really big integers"); above that the next prefix takes over.
- **SI × binary stacked prefixes: in** ("1 picopebiweek"). SI × SI adds nothing
  (always another power of 10).
- **Best name wins:** a prefixed name replaces a plain one at the same moment
  ("1 gibisecond" over "2³⁰ seconds"); the binary/hex visual is kept underneath.
  Ties: smaller count, then standard prefixes (milli over deci), then shorter name.
- **Power towers / up-arrows with one repeated digit: in** (9⁹, 2↑↑4, 3↑↑3), on
  plain and single-prefix units.
- **Every planet birthday: in** (Mercury through Uranus).
- **Other bases (3, 5, 6, 7, 12): out**. Binary and hex only.
- **Duplicate times:** same clock minute keeps only the best (not same hour).
- At most 12 a day (babies would otherwise get hundreds).

Density after round 4 (`tools/density.js`): 15,227 per lifetime (was 1,491).
Per day: about 11 at age 0, 1.0 at 5, 0.4 at 20, 0.13 from 40 on. Still falls as 1/age,
because counts are capped at 999.

### Calibration round 5 (2026-11-28): research-driven candidates

Deep research (`reports/Daily cool age sources.md`) plus a rating page. Results:
- **In:** prefixed calendar months (8–9), Hebrew / tabular-Islamic / Julian birthdays (7),
  Friday-the-13th and leap-day counts (7–8), "33 years, 33 days, 33 minutes, 33 seconds"
  (7), "score" counts (7; "four score years"), "a myriad" (7), BADA55 (8), factorials
  (6–7), the exact Hebrew lunar month (6), famous integers 8,675,309 / 24,601 (5–6, with
  a factual note).
- **Out:** counts above 999 (kept at 999), halakim, shakes, Swatch beats (removed),
  gross, lakh/crore/oku, Maya units, moons, plain weekday counts, prefixed fortnights.
- **New rule 12: the base unit must be one an average person knows.**
- **New rule 13: no unit dominates.** Per day: one per unit, two per unit family,
  and one "unit-maxxing" name (stacked prefix + uninteresting count, e.g.
  "321 rontoyobicenturies"). Stacked names with an interesting count (1, 69, 444) are exempt.

Coverage now (`tools/coverage.js`): 68.8% of days 0–90; ~100% to age 10, ~55% after 40.
Stacked-prefix names supply over half of it (without them: ~27%).

### Calibration round 6 (2026-11-28): second research round + critical thinking

- **In:** small-base powers ("7¹¹ seconds"), more repeats ("31 years, 31 weeks") as long
  as they don't saturate, full moons (actual instants; 500th: 7), seasons/solstices (6),
  blue moons (7), birthday on your birth weekday (7), your birth year's calendar returning (7),
  light in parsecs (7), Earth's spins (6). Lived-through counts only at interesting numbers.
- **Out:** age-equals-the-date coincidences and birth-date numbers ("too many large
  inelegant integers"), decimal ages, golden (4) and Beddian (2) birthdays, same-digit
  tails (1–2), years-and-days after 59 (4), clock readouts ("too random"), countdowns (0),
  time since last birthday (0), Year-2038/GPS captions (1), a mole of femtoseconds (5).
- **Correction:** Julian-calendar birthdays removed. From 1900 to 2099 they fall on the
  Gregorian birthday itself (round 5 wrongly said "13 days later").
- **Fix:** exact-duration moments now subtract the 27 leap seconds (1972–2016).
- Full moons and seasons: Meeus, Astronomical Algorithms (js/astro.js), within ~1 minute.

### Round 7 rule (2026-11-28): nothing more often than once a month

"A user would get sort of bored of seeing the very common attoexbiweeks… remove everything
that happens more often than once a month (unless a very nice number). I would rather have
fewer days of higher quality, and slowly build the site out with hundreds of rare things."

- A series (one unit × one kind of number) whose members come round less than a month
  apart keeps only its nicest numbers: 1, 69, round (300), repdigit (333), and of two nice
  ones under a month apart only the nicer (1 > 69 > round > repdigit). So "347 attoexbiweeks"
  (every 8 days) is gone; "300 attoexbiweeks" stays. Plain lunar-month counts are gone (29.5 d).
- Pattern series: round numbers only where the next one is a month+ away (except 1 followed
  by zeros); 999 before 1,000 is dropped unless it folds into the same minute; hex words,
  powers and towers are thinned per unit so no two are under a month apart (BADA55 wins).
- Weekday counts only for the weekday you were born on (the 1,000th of each weekday fell on
  seven days in a row). "Two score days" etc. are gone; "a score of" and "four score" stay.
- Coverage: 69.0% → 55.2% of days. Without stacked plain counts it would be ~19%, so the
  plan now is to add many rare, high-quality things rather than fill days. `tools/frequency.js`
  lists any series that still repeats within 28 days.

### Round 8 rule (2026-11-28): share caps

"You should be stricter… something like given N different units, each unit should take up
no more than (2·1/N)% of the holidays."

- A per-unit cap alone doesn't work: prefix combos make units for free (284 distinct units
  shown, ~250 of them prefixed; the biggest is 3.7% but together they were 92%), and each new
  prefixed unit would raise N and loosen everyone's cap. So the rule runs at two levels:
  **groups** (what feels like the same kind of holiday: binary, round numbers, expressions,
  hex words, prefix names, stacked prefix names, planets, other calendars, sky, calendar
  counts, number words, repeats, lifespans) and **units** inside each group.
- In each year of life, with K groups present, no group exceeds 2/K of that year's holidays;
  inside a group of N units, no unit exceeds 2/N of the group's (`SHARE_FACTOR = 2`). The
  total is the largest T with T = Σ min(cᵢ, 2T/K), so the amount of filler is set by the
  variety of rare things: every new kind of rare holiday lets more through.
- Inside a capped group: nicer first (half-point quality tiers), ties spread evenly through
  the year, at least one slot per unit. "1 gigasecond" always survives.
- Result (born 1990): ~25–36 holidays a year for adults, 8.8% of days.

### Calibration round 9 (2026-11-28): rare ideas

- **In:** Friday-the-13th birthday (9, "that would be so crazy to see"; only for the 13th-born),
  real birthdays for leap-day babies (8), a full moon on your birthday (7, "nice and simple"),
  π decades (7) and π years, two birthdays on one day (6, "really cool"; Earth and planets,
  every count), light reaching Proxima Centauri and Sirius (6; "only the most commonly known"),
  525,600 minutes (6), hex-years (6; "it should say 30 hex-years"), half your life in each
  century (6), Chinese zodiac returns (6, with a short explanation), birthday on a holiday
  (6; "might as well do it for other holidays too": Easter, Chinese New Year, Passover, Rosh
  Hashanah, Hanukkah, US Thanksgiving, Mother's Day, Father's Day).
- **Out:** same Moon phase as your birth (3, "too arduous to say and think about"), Vega (4),
  π × 10⁸ seconds (4, "the 10⁸ makes it too weird"), New Year's Day counts (2, "the same as
  birthdays"), decades lived in (2, "too boring"), 1,001 nights (0), time-before-you gaps (0).
- **Decisions:** share factor 1.5 (was 2); prefix names with an interesting count are their
  own group; Mercury birthdays only at nice counts (1st, 69th, round, repdigit, multiples of 50).
- New code: new moons and solar longitude (Meeus ch. 49, 25), Chinese New Year (Calendrical
  Calculations ch. 19; checked against 14 known dates, including the 2033/2034 leap-month case).
- Coverage 6.7% of days; about 30 holidays a year for an adult.

### Calibration round 10 (2026-11-28): more coincidences

- **In (7–8):** dog years at nice counts (8), birthdays from two calendars on one day (Hebrew,
  Islamic, Earth and planets together), planet birthdays on Friday the 13th, an eclipse on your
  birthday (solar or umbral lunar, Meeus ch. 54, checked against 2022–2026), a blue moon, a new
  moon, a solstice or equinox on your birthday, e decades, and six more holidays on your
  birthday: Yom Kippur, Mardi Gras, Good Friday, Eid al-Fitr (tabular), the Mid-Autumn
  Festival (Chinese 8/15 with leap months; checked against 10 years), US Labor Day.
- **Out:** φ and τ decades (2), famous durations like the 10,000-hour rule (2), milestones on
  Friday the 13th (3, "not related to the user at all").

### Calibration round 11 (2026-11-28)

- **In:** 25- or 23-hour birthdays when the clocks change (8; the viewer's own time zone),
  planet birthdays on Christmas Day, New Year's Day, Halloween or Valentine's Day (7), cat
  years (7; 15, then 9, then 4 a year), palindrome-date birthdays (7), Earth closest to or
  farthest from the Sun on your birthday (6; from VSOP87 distance terms, within ~30 min).
- **Out:** powers of 2 on planet birthdays (2), and most extra holidays (1–2).
- **Decisions:** Friday-the-13th counts and Hebrew/Islamic birthdays at nice counts only.
- **Rule (user, mid-round):** holidays only if known around the world and dated the same
  everywhere: Easter, Good Friday, Mardi Gras, Chinese New Year, Eid al-Fitr, Passover,
  Hanukkah; Christmas Day, New Year's Day, Halloween, Valentine's Day for planet birthdays.
  Removed: US-only (Thanksgiving, Labor/Memorial/MLK Day), Mother's and Father's Day (dates
  differ by country), Rosh Hashanah, Yom Kippur, the Mid-Autumn Festival.

### Calibration round 12 (2026-11-28): combinations

All rated 7: your birth minute twice (clocks go back through it) or skipped (they go
forward), 25-hour planet birthdays, planet birthdays on the global moving holidays, a full
moon or eclipse on a planet birthday (only the first of a full-moon streak: a Mercury year is
almost exactly 3 lunar months), an Islamic or Hebrew birthday on a fixed holiday, and
repeating-date birthdays (3/3/33).

### Calibration round 13 (2026-11-28): life milestones

- **In:** a birthday on every day of the week (8), all 14 possible calendars lived through (8),
  a Friday the 13th in every month of your life (7), solstices, equinoxes, new moons and
  perihelion/aphelion on planet birthdays (6), 25-hour Hebrew or Islamic birthdays (6).
- User direction: keep going until about one holiday a day again, with coincidences and
  also new ways to represent numbers, like the power towers.

### Calibration round 14 (2026-11-28): new ways to write a number

- **In:** calculator words (8: 5,318,008 minutes, 58,008 hours), c seconds (7), hex colour
  codes (7: FFFFFF white, FF0000 red), perfect numbers (7: 496, 8,128, 33,550,336), every kind
  of eclipse lived through (7), every date on the calendar (7), 1,000 of every weekday (7),
  factorials that are exact weeks (6: 10! s = 6 weeks), squares of 111… (5, "sure").
- **Out:** lakh and crore (2), Roman numerals (2).

### Calibration round 15 (2026-11-28)

- **In (7):** the same number in every unit (1–4), the note on 42, typed calculator words
  (80085, 8008135), π and e on gigaseconds/megaminutes/kilodays/kiloweeks, "a century of
  months" / "a millennium of weeks", all 12 zodiac animals, your Nth birthday counting every
  planet, eclipses lived through at nice counts.
- **Out (2):** the 666 "number of the beast" note, planet birthdays in every month.
- Famous numbers are now their own group (they were losing to repdigits in "round numbers").

### Calibration round 16 (2026-11-28)

- **In:** 69,420 hours (7), 404 weeks (6), 232,792,560 seconds (divisible by 1–20; 6), great
  conjunctions of Jupiter and Saturn (6; dates in right ascension from Wikipedia's table).
- **Out:** "over 9,000" days (2), "a year's worth in a bigger unit" (1).

### Calibration round 17 (2026-11-28)

- **In:** leap seconds you've lived through (7), Mars, Jupiter and Venus days at round counts
  (6; their own group), Gauss's sums 1 + 2 + … + 100/1,000/10,000 (6).
- **Out:** 11⁴ = 14,641, a row of Pascal's triangle (2).

### Calibration round 18 (2026-11-28): density decision, last rating round for now

- **Decision:** share factor 3 (was 1.5). Measured: 1.5 → ~20 holidays a year for an adult
  (6% of days); 3 → ~50–60 (15%); 6 → ~140 (40%); 12 → ~225 (55%). Each rare idea adds only
  ~0.05–0.2 a year, so one a day can't come from rare ideas alone under a strict cap.
- **In:** years of your life spent on weekends (7) and on Mondays (7), your 1,000th, 2,000th…
  weekend (6). **Out:** 69² (0).
- Coverage now 14.8% of days (0–90). At 35, about two-thirds of the year's holidays are
  prefix-name counts (each unit at most monthly, each group at most 3/K of the year).

### Brainstorm queue
- hundreds of rare things (each once in a while, never a stream), per round 7
- events that recur on a fixed schedule instead of thinning out with age

## 5. Scheduling (even density)

- For a given birth moment, compute candidates over a sliding window (for example,
  ±30 days).
- Target **≥4 events per day** (stretch: 10). The quality gates never relax to hit
  that number. If a day falls short, the feed shows a countdown to the next event
  instead of filler.
- Spread events out inside the day: choose greedily by score, with a penalty for
  landing too close to an event already picked. This avoids clumps and empty stretches.
- Make it deterministic, so the same birthday always produces the same feed and
  shared links match.

## 6. Product / UX

- **Now view (home):** a big countdown to the next cool age, plus "today" (what you
  already passed and what's left). Each card shows the number written the cool way, a
  line of copy you can say out loud, and a short "why it's cool".
- **Feed:** the coming days, grouped by day, with infinite scroll.
- ~~Lifetime highlights~~: removed. Ratings explain *why* things are cool; they are not a ranking to show.
- **Link:** the birth moment lives in the URL hash (no server, nothing stored).
- **Add to calendar:** export .ics for one event or for the top N.
- Remembers your birthdate in localStorage. One person only.
- Optional browser notifications for the next event.

## 7. Architecture (as built)

Static site with no build step, served by GitHub Pages from `main`. ES modules, so
local dev needs a server: `python3 -m http.server`.

```
index.html          markup
css/style.css       styles
js/units.js         exact unit catalog + SI prefixes and prefix bases
js/patterns.js      pattern families (pow2, ones, round, repdigit, hex, nice) + scores
js/lifespans.js     famous lifespans (exact dates)
js/calendars.js     Hebrew, tabular Islamic, Julian conversions (Calendrical Calculations)
js/astro.js         full moons, equinoxes, solstices (Meeus)
js/engine.js        computeEvents(birth, from, to): generate, gate, merge
js/format.js        number words, superscripts, countdowns
js/ics.js           calendar export
js/app.js           UI: live odometer stage, day-by-day agenda, click-to-feature
tests/              node --test (npm test)
tools/density.js    events/day by age, using the real engine
tools/coverage.js   share of days with an event, by age band
tools/frequency.js  series that repeat within 28 days (should only be infancy and lifespans)
tools/calibrate.js  permissive sampler for rating rounds
```

## 8. Phases

1. ~~Calibrate~~: three rounds done.
2. ~~Engine + tests~~: v1.
3. ~~Now view and feed~~: v1.
4. **Density research**: the brainstorm queue above. This is the main open problem.
5. Polish: notifications, a share image for each event, better copy.
