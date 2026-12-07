# Design direction: Ledger

## Product and job

Token Radar is a pre-token protocol radar. Its reader is a crypto farmer or analyst who scans a ranked list, then reads one protocol closely before spending capital.

The screen has one job: find the few tokenless protocols worth farming, and check why one ranks where it does. Everything on the page serves that job or leaves.

## Identity

A printed markets sheet, not a terminal. Paper, ink, one vermilion accent, hairline rules, serif headlines, tabular figures. The reference is a newspaper's markets page and a research note, not a SaaS dashboard.

The design should still feel specific if the wordmark were swapped: the paper stock, the double rule under the masthead, the ranked table as the centerpiece, and the research-note detail view are the identity.

## Dials

- ENERGY 2: confident but quiet. The table speaks; nothing else competes.
- RHYTHM 2: masthead, asymmetric lead, table, method and detail note vary in composition.
- MOTION 1: hover and focus states only. No loops, no pulses, no entrance animation.

## Palette

- Paper `#f4efe4`, sheet `#fbf7ee`: the reading surface.
- Ink `#191610`, secondary `#3d382d`, muted `#6a6252`: text hierarchy.
- Rule `#d8cfbd`: structure without shadow.
- Accent `#b6402a`: the active sort, the focus ring, and the implied value in a detail view. It marks the decision moment and nothing else.
- Up `#2f6b46`, down `#a03b2a`: semantic only, on seven-day changes.

Two core colors plus one accent. Green and red are semantic, not part of the brand palette.

## Typography

- Display and figures: Iowan Old Style, Palatino, Georgia, serif. Serif gives the sheet editorial authority and separates reading from scanning.
- Body and controls: Segoe UI, system sans. Legible at 12 to 15 px, which the table needs.
- Every figure uses tabular numerals so columns align.
- No monospace headings. No uppercase labels with wide tracking.

## Layout

- Masthead: wordmark, edition line, floor, closed by a double rule.
- Lead: asymmetric two columns. The headline and deck on the left, an "In this edition" fact list on the right.
- Board: the centerpiece. A dense ranked table with search, category, chain and a tokenless/live switch above it.
- Method: a foot section that states the formula and its constants.
- Detail: a research note. Name, figures, farm plan, arithmetic ledger, nearby rows.

## Theme

Fixed light. Reason: the identity is a printed sheet, and the product is a calm reading surface, not a monitoring console. A dark terminal would contradict that position, so no theme toggle ships.

## Restraint

No radius, shadow, glow, glass or background pattern. Hairline rules carry all structure. The only decoration is the double rule under the masthead, which is a print convention, not a trend.

## States

- Pre-render: "Reading the snapshot."
- Error: the snapshot did not load, with the file it needs and the command that writes it.
- Empty: filters match nothing, with the cause and a clear-filters action.
- Live view: protocols whose token already trades, priced by the market, with the reason they are not ranked.

## Accessibility

Native buttons, links and selects. Visible focus ring in the accent color. Aria-sort on sortable columns. One h1 per view. Labels on every field. Touch targets at least 44 px. The skip link reaches the board.

## Reasons for the decisions

- The table is the page because the reader's decision is a comparison across protocols.
- No KPI cards: four equal cards would flatten the one fact that matters, the ranking.
- No chart: the ranked table answers the screen's question; a chart would be texture.
- No icons: no glyph is more specific than the column label.
- Serif figures: the number is the product, so it gets the reading typeface.
- Light paper: the sheet is read, not monitored in a dark room.
- One accent: the accent lands only on the active sort, focus, and the detail value.
