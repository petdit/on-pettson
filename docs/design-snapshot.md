# Design snapshot (frozen)

Copied from the Claude Doc Design tab at doc rev 59 on 2026-11-27 for On Leg Day Run 1. Builders read this file, never the live doc. Pending suggestions in the doc are not applied.

## Overview

A goofy lift tracker where you earn points for daily habits, spend them on oaths and drip for your Bro, and swear on those oaths when you post lifts for friends to cap or vouch.

### **Two loops, same currency**

- **Solo loop (daily):** open the app, do the quests, log the workout, earn points, keep the Bro jacked, buy stuff. This loop has to work with zero friends.
- **Social loop:** post a lift sworn on an oath. Friends react: cap, vouch on their own oath, or hype. Small capped point swings, mostly banter and titles.

### **Design principles**

- The logger is genuinely good on its own. If serious lifters wouldn't use it without the jokes, nothing else matters.
- The streak counts showing up, not training every day. Rest days are valid.
- Points come from habits, never from money. Never sell progress, PRs or titles.
- Tone: goofy, gym-bro, self-aware. Visual style for rarity: WoW/Hearthstone item tiers.
- Friends-first social. A public feed comes later.
- **BeReal for the gym** is the guide. People love flexing that they're at the gym, and oaths and caps are what make ours different (GymRats and BeBigger already do gym photos, so never claim to be first). Every feature should make showing up easy to show off. Mechanic (v1): a daily gym check-in posted to the feed, the cheapest kind of oath post. The prompt asks for a selfie or an equipment shot, so other members stay out of the frame.

**Name:** TBD. **Visual style beyond rarity tiers:** TBD.

### Tone and wellbeing

Goofy and ironic on the surface, genuinely on your side underneath. The app roasts excuses, never people.

- **Roast the excuse, not the person.** No jokes about weight, looks, or bodies, from the Bro, oaths, or notifications.
- **Slipping up is never shameful.** Broken streak or relapse: "day 1 again. we go again." The Bro is disappointed in a funny way, then immediately back on your side.
- **Private by default.** Habit quests (especially vices) never auto-post and never show on profiles.
- **Caps are banter, not bullying.** A cap costs a few points at most, never more than 25 per post. Friends-only, mute and block available.
- **No diet-culture pressure.** No calorie or bodyweight leaderboards, no weight-loss competitions. Protein goals, not starvation goals.
- **A real support moment.** Somewhere in settings (and later in Coach), a calm, non-ironic "need to talk to someone?" page with helplines. Content TBD.

## Navigation map

[diagram omitted: page tree · 5 tabs]

Onboarding runs once, then the app opens on Today. Profile is reached from the avatar (TBD: or a 5th tab until Coach ships).

## Onboarding

Goal: a working Today screen and a Bro in under 2 minutes, with the first oath unlocked before any signup wall feels annoying.

1. **Splash / hook:** the oath joke up front ("Every lift is sworn on something.")
2. **Meet your Bro:** he's scrawny. Name him. Pick a starter look (TBD: how many starter options).
3. **Training setup:** days per week, goal (strength / size / just show up), experience level. Feeds templates and quttttest mix.
4. **Pick a template or start empty** (push/pull/legs, upper/lower, full body; list TBD).
5. **First quest set shown,** one already ticked ("Downloaded the app") so the first points land immediately.
6. **First oath unlocked:** pick one common oath for free.
7. **Account + friends:** sign up, find friends via contacts or invite link. Skippable.

TBD: login methods, whether signup comes before or after step 5, notification permission prompt timing.

## Tab 1: Today (home)

The screen you open every morning: your Bro, your streak, and 3–5 quests to tick off.

### **On the page, top to bottom**

- **Bro panel:** your Bro, sized by consistency. Tap to open the Bro page.
- **Streak counter** + next milestone ("2 days to the 30-day chest"). Streak freeze count.
- **Points balance.**
- **Today's quests:** 3–5 cards, tap to complete. All done = bonus + Bro celebration.
- **Weekly side mission** progress bar.
- **Shortcut:** "Start workout" button into the Log tab.

### **Quest types**

| Type | Examples | How it's checked |
| --- | --- | --- |
| Fitness | log a workout, hit protein, 8k steps, stretch 5 min | auto (from Log / protein counter); steps TBD |
| Life | drink 2L water, sleep 7h, make your bed | honor system tap |
| Goofy | send your bro a gym meme, eat a vegetable on purpose, don't skip leg day | honor system tap |
| Rest day | walk, stretch, hit protein | replaces the training quests on rest days |

### **Habit packs (opt-in, private)**

Non-gym quests the user switches on during onboarding or in settings. Examples to be expanded:

- **Vices:** no porn today, no snus/nicotine, no alcohol, no energy drink after 4 pm
- **Mind:** no doomscrolling before bed, read 10 pages, 5 min of quiet, journal one line
- **Social:** call your mom, text a friend, compliment someone
- **Life:** cook a real meal, go outside for 15 min, clean your room
- **Custom:** write your own quest (Finch does this)

Vice packs get their own **"days clean" counter** per habit, separate from the main streak, so a relapse doesn't kill the gym streak. TBD: points per habit quest, whether custom quests earn points.

**Pets (questlines):** hold one habit and a pet that stands for it grows: egg on day 3, hatch on day 7, grown up on day 30 (baby camel → camel). A relapse cools the egg, it doesn't break it. For vice packs the "days clean" counter is the egg, one meter, not two. Pets belong to the companion and live in its room later. Pets show on your profile next to the Bro only if you choose; vice pets stay private by default, like the vice counters. The aim is to widen the appeal beyond gym bros, girls especially.

- 30 days no alcohol → a camel (goes forever without a drink)
- Talk to someone new every day for 30 days → a social butterfly
- 30 days of reading 10 pages → a bookworm
- 30 days of 2L water → a goldfish

Only the butterfly and the alcohol questline are Petter's; the rest are drafts. TBD: whether pets do anything beyond showing off.

### **Rules**

- Training days vs rest days come from the schedule set in onboarding. TBD: can the user swap a day?
- Streak = days with at least N quests done (N TBD), not days trained.
- Quest rotation: TBD (random daily, fixed per user, user-picked, or a mix).

### Sub-page: Bro

- Full-size Bro, current outfit, "swole level" (tied to streak/consistency).
- **Gains decay:** skip days and he slowly shrinks. Rate TBD. Never dies, just gets sad and scrawny.
- Wardrobe: equip drip owned from the shop.
- Later: his room/gym, decorated with items (to be expanded).

**Decided 2026-11-18: pick your companion (Bro, Sis or neutral).** "The Bro" in this doc stands for whichever companion the user picks. The table shows the options that were weighed.

| Option | For | Against |
| --- | --- | --- |
| A non-human creature that gets swole (Claude's pick) | Neutral without being bland, like Duolingo's owl or Finch's bird. One wardrobe to draw. Sits naturally with the pets. Keeps the "bro. it's leg day." voice. | Has to earn its TikTok identity from scratch. |
| Pick your companion: Bro, Sis or neutral | Keeps the Bro character for the guys. | Drip drawn for every body type; a blurrier brand. |
| Keep the Bro | Strongest character today. | Reads as a guys' app, which the pets can't fix. |

Cap and vouch stay either way: calling out a friend is gender-neutral banter. Widen what gets capped from lift numbers to check-ins too ("did you actually go?").

## Tab 2: Log

The actual gym tracker. It must stand on its own against Hevy/Strong, or serious lifters won't stay.

### **Pages**

- **Log home:** start a workout from a template, repeat last workout, or start empty. Recent workouts below.
- **Active workout:**
  - Exercise list, sets as rows (weight × reps).
  - **Last session's numbers shown next to each set.**
  - Tap to complete a set, which starts the rest timer.
  - Plate calculator.
  - Finish workout = summary + points.
- **Rest timer:** countdown overlay. Later: a 60-second mini-game plays during rest, and scores can go to the feed (to be expanded).
- **PR celebration:** auto-detected PR triggers confetti, the Bro flexes, +points, and a "Post this?" prompt (swear on an oath, goes to Feed).
- **Workout summary:** volume, PRs, time, points earned. Share button.
- **History:** calendar of workouts, per-exercise graphs, PR list.
- **Templates:** create/edit routines. Starter templates TBD.
- **Exercise library:** list of exercises. Source TBD (build our own vs a licensed list). Form videos/images TBD.

### **Protein / calories (v1)**

- Quick-add protein counter (+10g / +30g buttons, daily goal). Powers the "hit protein" quest.
- Optional calorie number typed in manually.
- No food database in v1. Health app sync later (to be expanded).

TBD: where the protein counter lives (Log tab vs Today tab), units (kg/lb toggle), PR definition (1RM estimate vs weight × reps).

## Tab 4: Shop / Locker

Where points get spent: oaths for posting, drip for the Bro, chests, and streak freezes.

### **Pages**

- **Shop home:** featured / daily rotating items (rotation TBD), sections below.
- **Oath shop:** browse by tier and by niche. Preview shows the oath in its tier font and animation.
- **Drip shop:** Bro outfits and accessories. Catalog TBD.
- **Chests:** opened from streak milestones and PRs. Roll a random oath or drip. **Earned only, never sold for real money.** Opening animation = Hearthstone-style pack reveal.
- **Streak freezes:** buy with points. Max held TBD.
- **Locker:** everything you own. Oaths, drip, titles, collection progress per niche.

### **Oath tiers**

| Tier | Colour | Style | Examples |
| --- | --- | --- | --- |
| Overstocked | grey | plain font; joke tier, priced like there are too many in the warehouse | on cardio |
| Common | white | plain font | on my mama, on bro, on god |
| Uncommon | green | bolder font | on my PS4, on my pre-workout |
| Rare | blue | stylised font | on kamisama, on my ex |
| Epic | purple | stylised + glow | on the dead homies |
| Legendary | orange | animated: flames, lightning | on zyzz, on piccolo |

**Oath catalog:** 60–100 oaths across niches (gym, anime, gaming, rap/street, family, internet memes, sports, food, Swedish-specific). Full list **to be expanded.**

**Rule for now:** oaths naming real people or brands are earn-only (chests, milestones). Fictional characters are in the points shop; names that are also a franchise or game title (Harry Potter, Spyro) stay out. Text only: no art, logos or catchphrases, and never in marketing. No oath is ever sold for real money (2026-11-25). Not legally verified.

TBD: prices per tier, which legendaries come from chests only, whether users can suggest oaths.

## Points economy

Habits earn small steady points; PRs and milestones earn the big ones. All values are placeholders to tune with real data.

### **Earn**

| Source | Points | Notes |
| --- | --- | --- |
| Each daily quest | 10 | 3–5 per day |
| All of today's quests | +25 bonus |  |
| Log a workout | 30 | max once per day, so it can't be farmed |
| New PR | 50 | bonus if posted to the feed (TBD) |
| Weekly side mission | 100–200 | e.g. log 3 workouts, hit protein 5/7 days, PR anything |
| Streak milestone (7 / 30 / 100 days) | chest | better odds at bigger milestones |
| Unlock a title | 20 |  |

**Spend:** oaths, Bro drip, streak freezes, chests (TBD: buyable with points?), later room decor.

**Anti-cheat:** daily caps on logging points, friends' caps are the only other check (see Reactions).

**Money:** subscription for Coach, extra cosmetics, more streak freezes. No paid point boosts, no paid chests, no oaths for money. Never sell points, PRs, or titles. Price TBD.

TBD: the full side-mission list (to be expanded), whether points expire, prices.

## Release scope

v1 ships the solo loop plus friends, oaths and vouching; anything needing storage, moderation or API costs waits.

| Area | v1 (launch) | Later |
| --- | --- | --- |
| Log | templates, last-session numbers, PRs, rest timer, history, protein quick-add | mini-games in rest timer, health app sync, calories |
| Today | Bro, streak, daily quests, rest-day quests, weekly side mission | more quest packs |
| Bro | sizes with consistency | v1.5: wardrobe, pets. Later: room / gym decorating |
| Shop | oaths with tiers, a few animated legendaries, streak freezes | v1.5: drip shop, chests. Later: seasonal oaths, more animations |
| Feed | friends feed, daily check-in, oath on posts, cap and vouch reactions, titles | witnessed lifts, oath bets, public feed |
| Coach | — | AI coach (subscription) |

TBD: platform (iOS, Android, both), tech stack. Decided after the TikTok test says build.
