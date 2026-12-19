# DESIGN.md - Wish & Tell

## Context (from discovery)

- Artifact type: mobile app (installable web app), conversational game for two people
- Positioning: playful/consumer, warm and personal rather than "fun party app"
- Audience: couples, friends, families and teams, worldwide, 17 languages, mostly on phones | Primary action: start a round of questions
- Adjectives: warm, close, unhurried, handmade, honest
- Visual word translations:
  - warm -> kraft-paper background, red stamp ink, no cold grey UI chrome
  - close -> one person's letter: a single white sheet per screen, generous margins
  - unhurried -> slow reading measure, book serif for questions, no attention-grabbing motion
  - handmade -> perforated stamp edge, handwritten margin notes (Caveat), paper grain
  - honest -> plain text labels, no fake urgency, no glow
- Aesthetic essence: letters, ink, stamps
- Single-minded proposition: "a question is a small letter you send to someone"
- Archetype: Lover / Caregiver
- References: postage stamps and airmail correspondence (transposed: perforation, postmark, stamp ink); avoid: party-game neon, chat-app bubbles, the 2026 cream + italic serif default
- Mode: both, follows the system (Settings can force light or dark) | Density: balanced
- Constraints: plain CSS custom properties, no build step; 17 languages incl. RTL (ar, he, ur) and CJK/Indic scripts; WCAG 2.2 AA

## Aesthetic

- Direction: bespoke "correspondence"
- Defining trait: brown kraft envelope (page) holds white letter paper (cards); ink is blue-black, the only loud colour is stamp red
- Signature move: the question card is a perforated postage stamp (CSS mask punches one row of holes along each edge), with a thin stamp-ink frame in the deck's colour; the home screen shows today's question as a stamp with a postmark

## Typography

- Display: Literata (opsz 24 instance, 400-700) | Google Fonts | OFL
- Body: Golos Text (400-900) | Google Fonts | OFL
- Handwriting accent: Caveat (500-700), only for the "Talk about it" margin note | Google Fonts | OFL
- Hebrew: Frank Ruhl Libre / Assistant. Other scripts use the best system face (see the :lang rules at the end of styles/app.css); handwriting falls back to the body face there.
- Scale: ratio 1.25, base 17px

| step | size | line-height | use |
|------|------|-------------|-----|
| 3xl | 41.5px | 1.0-1.05 | wordmark, score numbers, portrait name |
| 2xl | 33px | 1.15 | rare large headings |
| xl | 26.5px | 1.15-1.25 | card titles, question of the day |
| l | 21px | 1.2 | screen titles, mode names, section headings |
| m | 17px | 1.55 | body, options, buttons |
| s | 15px | 1.45 | secondary text, chips |
| xs | 13.6px | 1.4 | meta, captions |

- Weights: 400/500/600 | Measure: questions max 22ch on the stamp, body 60ch | Tracking: -0.02em on the wordmark only

## Color

- Strategy: earthy postal palette; deliberately outside the indigo/violet band and away from cream. Kraft is saturated enough (C 0.042) to read as paper, not beige.
- Distribution: 60 kraft / 30 white paper + ink / 10 stamp red
- Palette, light (role -> OKLCH | approx hex):
  - bg: oklch(0.86 0.042 72) | #D9C6A5
  - surface: oklch(0.985 0.004 85) | #FBFAF7
  - surface-2: oklch(0.955 0.009 80) | #F3EFE8
  - fg (ink): oklch(0.27 0.045 250) | #2B3445
  - muted: oklch(0.46 0.035 250) | #5A6274
  - border: oklch(0.87 0.014 80) | #DED8CE
  - accent (stamp red): oklch(0.54 0.185 27) | #B8394A
  - accent-fg: oklch(0.99 0.004 85) | #FDFCFA
  - postmark (secondary ink): oklch(0.42 0.09 245) | #2F5378
  - success / warning / error: oklch(0.47 0.11 155) / oklch(0.55 0.13 70) / oklch(0.5 0.18 22)
- Palette, dark ("a letter read at night"): bg oklch(0.2 0.018 250) #1B2330, surface oklch(0.255 0.02 250), surface-2 oklch(0.3 0.022 250), fg oklch(0.94 0.012 85), muted oklch(0.76 0.02 250), accent oklch(0.68 0.15 28) (lighter, less saturated sibling), postmark oklch(0.78 0.07 245)
- Deck inks (categorical): base #2F5D8C, light #C98A2B, deep #24476E, couple #B8394A, memory #A98232, taste #C9583A, what-if #2C8794, family #5E8B3A, team #3D7A68, custom #7A6650

## Tokens

All in `styles/app.css` `:root`. Legacy names (`--paper`, `--ink`, `--lamp`...) are aliases kept for the screens and must point at these roles.

- Space: 4px base: 4, 8, 12, 16, 24, 32, 48
- Radius: 12px (cards, inputs, tiles) and pill (buttons, chips). Stamps are square-cornered.
- Elevation: one approach, a defined edge (1px ink line at 8% plus a 2px bottom line). No diffuse shadows, no glows.
- Motion: ease-out cubic-bezier(.22,.8,.32,1); 120ms for hover/press, 200ms for screen/sheet entry. Only transform and opacity.
- Focus: 2px background gap + 2.5px postmark-blue ring.

## Craft decisions

- Layout: left-aligned masthead (wordmark + tagline), then the tilted question-of-the-day stamp, then three mode letters. Not centered-hero-plus-cards.
- Components: buttons ranked primary (stamp red), secondary (outline), tertiary (underlined text). Options are bordered tiles with a checkbox/radio glyph; selected = ink border, right/wrong = semantic tints plus text marks. Every control has hover, active, focus and disabled states.
- Iconography: existing 24px stroke set, one stroke width, shown as ink line icons in a thin ring on the home screen (no coloured icon tiles).
- Imagery: no mascots on the home screen. The generated portrait/avatar stays as product content. Graphic devices: perforation, postmark, faint paper grain.
- Dark mode: designed, near-black blue ink background, elevation by lighter surfaces, desaturated accent; no transition on theme switch.
- Accessibility: AA contrast in both modes, 44px targets, reduced-motion swaps animation for an instant change, focus always visible, colour never the only signal (right/wrong also has text).

## Slop audit (2026-12-19)

- Score: 1/10 tells. Removed from the previous version: radial lamp glow, cream cards, hand-drawn SVG mascots on home, coloured icon tiles, side-stripe deck tiles, 22px blob radius, glowing button shadow, italic serif prompts.
- Remaining watch item: the generated avatar still uses its own illustrative palette.
- Signature present: perforated stamp on the question card and on today's question.

## Changelog

- 2026-12-19: "correspondence" system replaces the "evening card table" theme.
