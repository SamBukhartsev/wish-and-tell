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

- Strategy: the owner's original palette, kept on request: evening wine background, cream letter paper, lamp-amber accent. The stamp structure, type and craft layer stay from the "correspondence" system.
- Distribution: 60 wine (or rosy light) / 30 cream paper + ink / 10 amber
- Palette (hex):
  - bg: dark #111A2E (deep navy), light #EFE5EA
  - surface (cards in both modes): #FBF3E6, surface-2 #F1E5D2, surface-3 #E7D7BE, field #FFFAF2
  - fg on paper: #2A1720, muted #6E5560, border #E2D1B8
  - fg on background: dark #F6ECEF / #D2BEC8, light #2A1720 / #6E5560
  - accent (primary buttons, progress): #F7B538, hover #FFCB63, text on accent #2A1720
  - accent ink (on paper): #A0521D; ampersand in the wordmark: amber on dark, #A0521D on light
  - postmark and handwriting: #52293E
  - success #1F5641 / #DDF1E7, warning #A0521D / #FBEBD0, error #8A2638 / #F9E0E4
- Deck inks: base #C6B7F2, light #F2A65A, deep #7C7FE0, couple #E0708A, memory #E3B341, taste #E86F52, what-if #5FB3D9, family #8DBF6A, team #4FB3A9, custom #B9A6F5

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
- 2026-12-19: original wine / cream / amber colours restored at the owner's request; layout, stamps and type kept.
- 2026-12-20: dark mode moved from wine to deep navy (bg #111A2E, cards #1A2541, text #EEF2FA, postmark #A9C2F2); amber accent kept.
