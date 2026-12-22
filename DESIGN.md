---
name: Draft Duck
description: A light, mobile-first fantasy basketball workspace inspired by box scores.
colors:
    background: '#f4f6f9'
    foreground: '#172331'
    card: '#ffffff'
    primary: '#2455d6'
    primary-hover: '#2046a3'
    primary-foreground: '#ffffff'
    secondary: '#eaf0ff'
    secondary-foreground: '#2046a3'
    muted: '#edf0f5'
    muted-foreground: '#526176'
    destructive: '#af3548'
    border: '#dce2ea'
    input: '#c4cdd9'
    heat-good: '#d8eee5'
    heat-bad: '#f4dfe3'
    strength-good: '#227a5b'
    strength-bad: '#af4351'
typography:
    display:
        fontFamily: 'Public Sans Variable, ui-sans-serif, system-ui, sans-serif'
        fontSize: '2.25rem'
        fontWeight: 600
        lineHeight: 1.25
        letterSpacing: '-0.025em'
    headline:
        fontFamily: 'Public Sans Variable, ui-sans-serif, system-ui, sans-serif'
        fontSize: '1.875rem'
        fontWeight: 600
        lineHeight: 1.25
        letterSpacing: '-0.025em'
    title:
        fontFamily: 'Public Sans Variable, ui-sans-serif, system-ui, sans-serif'
        fontSize: '1.125rem'
        fontWeight: 600
        lineHeight: 1.25
        letterSpacing: '-0.025em'
    body:
        fontFamily: 'Public Sans Variable, ui-sans-serif, system-ui, sans-serif'
        fontSize: '1rem'
        fontWeight: 400
        lineHeight: 1.625
    label:
        fontFamily: 'Public Sans Variable, ui-sans-serif, system-ui, sans-serif'
        fontSize: '0.875rem'
        fontWeight: 400
        lineHeight: '1.25rem'
rounded:
    sm: '4.8px'
    md: '6.4px'
    lg: '8px'
    xl: '11.2px'
spacing:
    1: '4px'
    2: '8px'
    3: '12px'
    4: '16px'
    5: '20px'
    6: '24px'
    8: '32px'
    12: '48px'
    16: '64px'
components:
    button-primary:
        backgroundColor: '{colors.primary}'
        textColor: '{colors.primary-foreground}'
        rounded: '{rounded.lg}'
        height: '44px'
        padding: '0 16px'
    button-outline:
        backgroundColor: '{colors.card}'
        textColor: '{colors.foreground}'
        rounded: '{rounded.lg}'
        height: '44px'
        padding: '0 16px'
    button-secondary:
        backgroundColor: '{colors.secondary}'
        textColor: '{colors.secondary-foreground}'
        rounded: '{rounded.lg}'
        height: '44px'
        padding: '0 16px'
    button-ghost:
        backgroundColor: 'transparent'
        textColor: '{colors.foreground}'
        rounded: '{rounded.lg}'
        height: '44px'
        padding: '0 16px'
    input:
        backgroundColor: 'transparent'
        textColor: '{colors.foreground}'
        rounded: '{rounded.lg}'
        height: '44px'
        padding: '8px 12px'
    navigation:
        textColor: '{colors.muted-foreground}'
        height: '44px'
    stance:
        backgroundColor: '{colors.primary}'
        textColor: '{colors.primary-foreground}'
        rounded: '{rounded.md}'
        height: '44px'
    card:
        backgroundColor: '{colors.card}'
        textColor: '{colors.foreground}'
        rounded: '{rounded.lg}'
        padding: '16px'
    weight-chart:
        backgroundColor: '{colors.muted}'
        textColor: '{colors.muted-foreground}'
        rounded: '{rounded.sm}'
---

# Design System: Draft Duck

## Overview

A mobile-first workspace where category priorities and player evidence are easy to scan. Compact context headers, distinct view controls, and ruled statistical rows follow the hierarchy of a box score. Cool off-white ground, white surfaces, graphite text, and cobalt actions give dense information a clear hierarchy. Duck personality comes through familiar copy and the lowercase text wordmark.

The interface uses Public Sans throughout, restrained corners, borders, and tonal changes. Design the phone layout first, then use the extra desktop width for inline controls, wider tables, and side-by-side content. The light interface uses Lucide icons and the Draft Duck text wordmark.

**Key Characteristics:**

- Light surfaces with clear graphite text and selective cobalt emphasis.
- Compact data presentation with readable controls and optional numerical detail.
- Plain statistical language, labelled charts, and visible keyboard focus.
- Responsive composition that keeps the current decision accessible.

## Colors

The palette combines cool paper neutrals with a confident cobalt action color and restrained green/rose statistical signals. Frontmatter contains the normative values; CSS aliases for brand, accent, popover, ring, and chart colors reuse this palette.

### Primary

- **Action Cobalt** (`primary`): primary actions, selected choices, progress, category weights, active navigation, and focus. Primary buttons use deep cobalt (`primary-hover`) on hover.
- **Cobalt Wash / Deep Cobalt** (`secondary`, `secondary-foreground`): secondary and selected presentation controls, with a lighter background than primary actions.

### Secondary

- **Strength Green / Strength Rose** (`strength-good`, `strength-bad`): signed player strength bars. Pair them with numerical signs and labels.
- **Green Heat / Rose Heat** (`heat-good`, `heat-bad`): table strength fills, mixed with transparency in proportion to score intensity.
- **Error Rose** (`destructive`): errors, invalid fields, and destructive actions; it is separate from statistical rose.

### Neutral

- **Cool Ground** (`background`): page background and quiet controls.
- **White Surface** (`card`, `primary-foreground`): cards, sheets, and reversed primary text.
- **Graphite** (`foreground`): headings, body, numerical controls.
- **Slate** (`muted-foreground`): explanatory copy and metadata.
- **Quiet Fill / Hairline / Field Stroke** (`muted`, `border`, `input`): chart tracks, group bands, dividers, and field boundaries.

**The Evidence Color Rule.** Color reinforces the stated value or state; signs, labels, and selection semantics carry the meaning independently.

## Typography

**Display Font / Body Font:** Public Sans Variable, with UI sans-serif and system sans-serif fallbacks. There is no separate display or monospace face.

Headings are direct and compact; regular-weight prose and quieter metadata support scanning. Shared buttons use sentence case, semibold weight, and body-sized text. Tabular numerals align ranks and statistics.

- **Display:** Home, Team, and How it works use a compact page title (1.875rem, growing to 2.25rem at medium width).
- **Headline:** baseline page titles use the same size pair. Board and quiz titles use 1.5rem / 1.875rem.
- **Title:** the shared panel title starts at 1.125rem and grows to 1.25rem at the small breakpoint.
- **Body:** paragraphs use the relaxed body role. Buttons and fields use the same size with a more compact line height (1.5).
- **Label:** metadata, chart labels, and table values use the label role. Small text supports the decision; it does not replace primary control labels.

## Layout

Use a four-pixel spacing rhythm with common gaps and insets drawn from the frontmatter scale. Page gutters grow from compact phone space (16px) to wider space at medium width (32px). Reading shells cap at 48rem, focused/home shells at 72rem, and the shared wide shell at 88rem. Keep flex and grid children able to shrink.

The medium breakpoint (768px) changes board control placement, pinned identity columns, and drawer direction. The large breakpoint (1024px) changes quiz composition. Described choice rows begin wrapping horizontally at the small breakpoint (640px). Do not equate every desktop adaptation with one shared cutoff.

The board's build header and search share a sticky block at the safe-area top. Phones place the labelled **Board view** button beside search and open the presentation controls in a bottom sheet. Desktop shows the toolbar inline. The statistics table scrolls horizontally in its own container. Rank and player name pin together at every width, with 52px and 120px tracks on phones. The visual column headings pin below the measured board header and share the table's horizontal scroll offset. The real table retains its semantic header. The NBA team column is visible from the medium breakpoint.

The Team header places league context and account actions above **Roster / Matchup / Season**. The view buttons and Refresh stick together at the top while scrolling. The three view buttons share the width on phones and stay grouped on desktop. The selected view uses cobalt text, semibold weight, and an underline. Stack Your Build below Connect Yahoo. Roster leads with category findings and the swap entry. Place counts below and at or above the median inside Current roster rankings. Show league rank, signed gap and Your Build recommendations together. Expand a category for rates and coverage. Keep Best fit in the summary. Mark stronger build priorities with an up arrow on Green Heat and weaker ones with a down arrow on Rose Heat. Other strengths stay plain. Keep table column widths consistent across loading, refresh and populated states at each breakpoint. The weights chart fills the Your Build card. Charts and their corresponding tables follow FG%, FT%, 3PM, PTS, REB, AST, STL, BLK, TOV. Skip absent categories and append unsupported league stats in provider order. Ranked insights keep their analytical order. During swaps, show Roster opportunities and the swap comparison in place of Current roster rankings. Matchup leads with the matchup score, and Season leads with the manager's category ranks. The league tables pin team identity and show the manager first.

The weekly matchup table shows Category, You, Them and Gap. Keep the category cell plain. Highlight only the winning stat with bold text. Show the severity label above the signed margin in Gap when league data supports it. Both weekly and roster gaps use positive values for advantages, including fewer turnovers. Shooting gaps use % with an explanation of percentage points. Shade the weekly Gap cell with the Season gradient, mixing from muted to Green Heat for leads or Rose Heat for deficits in proportion to the share of the weekly league range. Leave ties and unmeasured gaps unshaded. Link to Current roster rankings on Roster.

Use short labels, grouped values and complete sentences for metadata. Avoid middle dots between terms.

Quiz category weights stay expanded at every step. **Closest build** remains in the league-stage priorities panel, rather than a separate quiz step. The walkthrough chart has no extra visible heading; its accessible summary remains. Walkthrough charts precede answers at every size: compact vertical bars and stacked answers on phones, taller vertical bars and side-by-side answers at large width. Editable priorities use horizontal rows below large width and vertical bars above it. The quiz action footer is fixed with reserved content space and safe-area padding.

These are observed responsive patterns; page persuasion strategy and first-viewport copy remain in `.impeccable/direction.md`.

## Elevation & Depth

Depth comes from white surfaces on cool ground, hairline borders, subdued fills, and a translucent foreground drawer overlay. Shared cards and task panels use a hairline border. Focus uses a cobalt ring (3px at 50% opacity), while ordinary links receive an offset outline (2px). Slider thumbs use small structural rings and a stronger keyboard-focus ring. Player-name table buttons use an inset outline to remain visible inside clipped cells.

**The Quiet Surface Rule.** Separate information with borders, spacing, and tonal fills; reserve stronger rings for interactive focus.

## Shapes

The base corner (8px) frames shared cards, task panels, and buttons. Small chart bars, segmented controls, and bottom sheets use the derived radius scale in frontmatter. Table rows share a rounded container without individual rounded corners. Link and summary focus outlines use a 4px corner to follow the focused text. Slider tracks and progress fills use fully rounded ends, and slider thumbs are circular.

Lucide icons use simple stroked SVGs, usually at compact control size (16px), with accessible text or control labels. Keep the wordmark as **draft duck**, without punctuation or an illustrated logo. Native select chevrons sit inside the right edge (12px), with enough right padding (40px) to keep text clear; forced-colors mode restores native select appearance.

## Components

### Buttons

Primary cobalt buttons have white text. Outline buttons use a field border and white fill. Secondary buttons use the cobalt wash. Ghost buttons reveal a muted fill on hover. Shared buttons default to a 44px target, with established smaller and larger variants. Keyboard focus adds the ring. Ordinary activation moves down 1px when motion is enabled. Popup triggers stay in place. Disabled controls reduce opacity and prevent interaction. Destructive and link variants retain their distinct semantics.

### Chips

Choice controls reuse button treatments. The quiz stance bar reads **Punt → Neutral → Need**: selected Punt is muted, selected Neutral or Need is cobalt, and a custom numeric weight leaves the segments unselected with a Custom label. The shared category editor uses separate full-width preset buttons in the same order, with cobalt for any selected preset and outline for the others. Badge primitives use the smaller derived corner and compact height (28px), rather than a pill silhouette.

### Cards / Containers

Shared cards and task panels use white fill, 8px corners, and a hairline border. Standard horizontal insets grow from 16px to 20px at the small breakpoint. Small cards keep 12px insets. Home presets form a single divided list, with the build name, focus categories, punts, and weight preview in each touchable row. The weight preview sits beside the text at medium widths. Team results use muted table headers, ruled rows, and tabular values.

### Inputs / Fields

Fields share body-sized text, the base radius, input stroke, and comfortable height (44px). Search adds white fill. Placeholder text stays slate; focus changes the border and adds the cobalt ring. Invalid states use error rose; disabled inputs receive a subdued fill and reduced opacity. The same category-priority editor supplies preset and numerical editing in both build settings and the weights drawer.

### Category priorities

The shared editor shows each resolved weight once beneath the category title, with an inline **Fine-tune** heading action that includes the category name. **Fine-tune** replaces the **Punt / Neutral / Need** preset row with an inline slider; **Use presets** replaces that action in the same heading. Saved Custom weights open in the precise state. The slider retains a screen-reader label without repeating a visible category/weight heading or value. **Use presets** reveals the choices without changing the weight; only choosing a preset changes its stance. A Neutral weight boosted to complement punted categories (1.25) has an explicit explanation. Precise sliders cover the weight range (0–3, in 0.05 steps), use a graphite fill/thumb, and retain keyboard focus. The editor is shared by ProfileSettings and WeightsDrawer rather than maintaining separate priority and numerical sections.

### Navigation

Home, Team, and How it works share a compact masthead with the `draft duck` wordmark and the guide link. On Team and the guide, the wordmark links back to Home. The deprecated draft board remains available by direct URL and its sticky header shows the ranking basis at every width. The shared white header and footer serve the draft board and fallback. `/about` redirects to How it works. The focused quiz header keeps a home exit and a small context label.

Connect Yahoo and Choose your league use Home’s content width, title scale, and spacing. League choices use full-width divided rows with trailing chevrons. The connected Team workspace uses the wide shell.

### Data and overlays

The full player table serves every screen size, using tabular numerals, restrained row fills, score heat, and horizontally pinned identity columns. Player-name buttons carry a Lucide cue for the explanation drawer. Player explanations pair signed strengths and exact values with explicit **No attempts** / **Unavailable** states and weighted contribution text.

Settings, numerical weights, and player explanations use white Vaul drawers, with rounded bottom sheets on phones and a right-side panel from medium width (28rem, capped at 90vw). **Board view** is a content-height bottom sheet. Preserve labelled dialogs and dismissal focus behavior. Settings choice groups share the available sheet width across their columns. Settings and the weights drawer keep edits local until Apply. Cancel discards them.

Weight and progress changes use a 300ms ease-out transition. Table state colors use short 150ms transitions, and the loading pulse is motion-safe. The shared sheet and overlay disable transitions for reduced motion.

## Do's and Don'ts

### Do:

- **Do** use the light palette, Public Sans, and restrained radius scale for new shared UI.
- **Do** preserve visible focus, labelled charts, numerical signs, and explicit missing-data states.
- **Do** keep primary controls body-sized and touchable while making data rows compact.
- **Do** preserve access to full statistics and numerical priorities across screen sizes.
- **Do** keep page-specific compositions in the direction brief and record implemented reusable behavior here.

### Don't:

- **Don't** replace the text wordmark with a generated logo or add decorative raster assets.
- **Don't** use color alone to communicate strength, selection, or errors.
- **Don't** hide always-expanded quiz weights behind a disclosure.
- **Don't** conflate raw-stat display with ranking basis.
- **Don't** add decorative drop shadows to resting surfaces.
