# Vibrant Noir Chat

ConvoTalk's visual identity is **Vibrant Noir Chat**: a sleek, focused, technical communication product with a green primary accent, dark-first surfaces, and a calm dark/light pair of themes.

> Before building or changing UI, read this document and `docs/TOKEN-CONTRACT.md`.
>
> `DESIGN.md` is the authority for the visual identity, typography roles, layout principles, shape, elevation, component behaviour, and accessibility expectations. `docs/TOKEN-CONTRACT.md` is the technical reference for semantic token names, theme values, and token rules. `client/src/index.css` remains the executable source of literal token values.
>
> Phase 2 is migrating existing UI to this contract. Legacy palette utilities and older token names still exist in current components and are not precedent. `TOKEN-CONTRACT.md` documents the implemented roles and the legacy tokens still being removed.

## Identity and Principles

- **Dark-first, not dark-only.** Dark mode is the canonical experience and sets the default palette, contrast, and atmosphere. Light mode is officially supported and must meet the same quality, legibility, and completeness bar.
- **Sleek, focused, technical.** The interface stays quiet around content and conversation. Avoid decorative chrome, generic SaaS ornament, and visual novelty that does not clarify hierarchy or state.
- **One green identity.** Green is the brand and primary-action signal. It is not a generic success color, a presence color, or a decorative tint for unrelated states; those have their own semantic roles.
- **Tonal depth over heavy chrome.** Hierarchy comes primarily from the surface ramp, borders, contrast, and spacing. Shadows are reserved for elements that genuinely sit above the page.
- **Content first.** Chat, people, and user-generated content are the visual focus. Interfaces should make the next action obvious without competing with the content itself.
- **Consistent, not uniform.** Shared patterns should feel like one product, while preserving intentional local character (for example the Profile editorial layout and marketing illustration compositions).

## Themes

- Themes are selected with `data-theme="dark"` and `data-theme="light"` on the document root; `dark` is the default and canonical theme.
- Components consume semantic roles and let the theme switch values. Do not build separate dark/light component trees or rely on `dark:` palette pairs for new semantic work.
- `@theme` defines the canonical dark roles. `html[data-theme="light"]` overrides those same roles with light values. Do not use `@theme inline` for theme-dependent roles.
- Every semantic role used by a component must have defined behavior in both themes unless the token contract explicitly documents an illustration or identity exception.
- Light mode uses a deeper `primary` green for text and solid actions. The bright dark-mode swatch is not a text-safe color on light surfaces.
- Use `color-scheme` matching the active theme so native controls and scrollbars behave correctly.

## Color System

Color is organized by **semantic role**, not by palette name. Use the roles below; see `docs/TOKEN-CONTRACT.md` for exact token names and current values.

| Role family | Purpose | Use it for | Do not use it for |
|---|---|---|---|
| `background`, `surface-container-*`, `surface-bright` | Tonal page and component surfaces | Page canvas, panels, cards, inputs, nested surfaces | Borders or text |
| `on-surface`, `on-surface-variant` | Primary and secondary foreground text | Body copy, headings, muted metadata and hints | Large decorative fills |
| `outline`, `outline-variant` | Structural boundaries | `outline` for control boundaries; `outline-variant` for dividers, card borders, and decorative separators | Text or solid fills |
| `primary`, `on-primary`, `primary-hover`, `primary-active` | Brand emphasis and solid primary actions | Primary CTAs, primary links/accents, brand emphasis | Success banners, online presence, destructive actions |
| `primary-gradient-*`, `accent-gradient-*` | Brand gradient emphasis | Marketing CTAs and heading accents implemented with the shared recipes | Replacing semantic solid-action states or body text |
| `primary-soft`, `primary-border` | Subtle primary backgrounds and selected states | Selected navigation/tabs/chips, soft primary highlights; pair with `primary` text where text is present | Solid primary action fills; success/warning/error feedback |
| `success` (+ surface/border companions) | Successful operations and positive feedback | Success banners, confirmations, completed-state feedback | Primary CTAs, presence dots as a substitute for the presence role |
| `warning` (+ surface/border companions) | Cautionary feedback | Pending state, permission/configuration warnings | Errors or destructive confirmations |
| `error` (+ surface/border companions) | A problem or invalid state | Validation messages, failed operations, error banners | Destructive buttons or irreversible-action affordances |
| `danger` (+ action/companion roles) | Destructive intent and destructive actions | Delete/remove/leave actions and destructive confirmation affordances | Ordinary errors, warnings, or primary actions |
| `presence-online`, `presence-offline` | User availability and reachability | Presence dots, online/offline labels and rings | Success messages, general status banners, or primary actions |
| `identity-*` | Identity-related visual distinction | Generated avatar backgrounds and their foreground partner | Semantic success/warning/error meaning |
| `focus-ring` | Keyboard focus indication | Focus outlines on every interactive control | Decorative borders |
| `bubble-out-*` | Outgoing message surface and foreground | Outgoing/deleted-own message bubbles | Incoming messages, cards, or general brand emphasis |

### Error and danger are distinct

- **Error** communicates that something is wrong: validation feedback, failed loading, or a rejected operation. Use the error family.
- **Danger** communicates destructive intent: an action that deletes, removes, leaves, or irreversibly changes something. Use danger for the action and its confirmation surface.
- Do not use danger red as a generic replacement for every error message, and do not use error colors for a destructive button without the danger intent.

### Status companions, presence, and identity

- Status families may provide `-surface` and `-border` companions for banners, alerts, and inline feedback. Introduce a companion only when a concrete component pattern needs it; do not build a complete palette for completeness.
- `info` is not part of the current contract. Do not add an information role until a concrete information-state pattern exists; use existing text/neutral or primary roles where appropriate in the meantime.
- Presence is its own signal. User availability/reachability indicators use the presence roles and a shared size/ring recipe, not success/primary colors. App-level connection banners use warning for reconnecting and error for offline unless a dedicated connection-state presence role is approved; do not overload a user presence role for global network chrome.
- Identity colors preserve the variety of generated avatars. They are not status colors and must use contrast-tested foreground partners in both themes.

### Semantic tokens vs. raw palette

- Components use semantic tokens or shared recipes. Raw palette utilities (such as `emerald-*`, `green-*`, `slate-*`, `zinc-*`, `red-*`, `amber-*`, `yellow-*`, and legacy `noir-*`) are implementation values, not component API, and are being migrated out of application UI.
- Do not add new components or features with raw palette utilities, hex values, inline colors, or `dark:` palette pairs. Existing legacy usage is migration debt, not an approved pattern.
- `TOKEN-CONTRACT.md` lists the implemented roles and the legacy tokens still being removed. Existing legacy usage is migration debt; new work uses the implemented semantic roles.

## Typography

### Font responsibilities

| Family | Role | Existing definitions / aliases | Use |
|---|---|---|---|
| **Hanken Grotesk** | Primary content and interface typography | `--font-sans` maps to Hanken Grotesk; `--font-hanken` / `font-hanken` remains an explicit alias | Headings, body copy, messages, buttons and general interface text |
| **Geist** | Labels, metadata and compact interface information | `--font-geist`, `font-geist` | Form labels, compact control/chip labels, timestamps, counts, helper metadata, section micro-labels |
| **Monospace** | Code, identifiers, and technical values where literal alignment or character distinction matters | Existing `font-mono` stack; no dedicated brand mono family is defined | Code, IDs, tokens, technical values; not as a decorative label font |

- `font-sans` resolves to Hanken Grotesk through the canonical `--font-sans` alias. `font-hanken` remains available as the explicit family utility; neither alias should fall back to an operating-system sans stack in product UI.
- Geist is not a replacement for Hanken in body copy or long-form content. Monospace is not a replacement for Geist in general metadata.
- Do not add another typeface or font-loading mechanism as part of design-system work.

### Type roles

| Role | Typical size / line height | Weight | Family | Use |
|---|---|---|---|---|
| Display | 36/44 mobile; 60/66 desktop | 800 | Hanken Grotesk | Public marketing heroes and display moments; use balanced wrapping |
| Auth hero | 30/36 mobile; 48/56 desktop | 800 | Hanken Grotesk | Brand-side authentication hero panel |
| Page title | 24/32 | 700 | Hanken Grotesk | Primary app page title; keep consistent across Discover, Feed, Friends, Profile and Settings |
| Section title | 16/24 | 600-700 | Hanken Grotesk | Card, panel, and major section headings |
| Group title | 14/20 | 600 | Hanken Grotesk | Subsection and grouped-content headings |
| Body | 16/24 comfortable; 14/20 compact | 400 | Hanken Grotesk | Messages, prose, descriptions, standard control text |
| Label | 13/18 | 500 | Geist | Form labels and compact interface labels; tracking may be 0.02em |
| Metadata | 12/16 | 500 | Geist | Timestamps, counts, helper copy, secondary compact information |
| Micro-label | 11/16 | 600 | Geist | Short uppercase section/category labels only; tracking about 0.05em |

- **Minimum functional text size is 12px.** Text that a user needs to read, operate, or understand a state must not be smaller than 12px. This includes body copy, control labels, navigation labels, field labels, hints, errors, and essential metadata.
- **11px is a narrow exception** for short uppercase micro-labels (such as a non-essential section/category caption) where the label remains legible and contrast-tested. It must not become a general convention for navigation, form labels, hints, errors, dialog descriptions, or message metadata. No functional text should be 10px or 9px.
- Use `text-balance` for marketing display headings where supported, and `text-pretty` for short descriptive paragraphs where it improves wrapping. For single-line content use truncation with `min-w-0`; for multi-line content use a defined line clamp rather than uncontrolled overflow.
- Keep line heights tight only in dense data patterns. Body copy and message content need comfortable leading; do not compress text to gain density.
- Metadata rows should use one consistent family. Do not set a row to monospace and then override its children back to a sans family without a clear technical reason.

## Spacing and Layout

### Spacing

- The layout follows a **4px base unit**. Common steps are 4, 8, 12, 16, 24, 32, and 48px; dense chat/settings patterns may use smaller internal gaps only when hit areas and readable type are preserved.
- Main containers use consistent horizontal padding: roughly 16px on mobile and 24-32px on larger viewports. Avoid page-specific one-off outer padding.
- Spacing should express grouping: tighter within a label/control or message cluster, larger between sections and panels. Do not use large empty gaps to compensate for weak surface hierarchy.

### Responsive breakpoints

Use the existing Tailwind breakpoints and mobile-first rules: `sm` 640px, `md` 768px, `lg` 1024px, `xl` 1280px. Do not add a product-specific breakpoint without a demonstrated need.

- **Below `lg`:** Chat is a single-pane experience. The conversation list is an off-canvas drawer, the message thread owns the viewport width, and the bottom navigation may be present.
- **At `lg` and above:** Chat uses the three-pane shell: navigation rail, conversation list, and fluid message thread. Only one navigation pattern should be active at a time.
- **Content pages (Discover, Feed, Friends, Profile):** Use a single column on mobile. At larger widths they may introduce a filter/sidebar column, feed column, or right rail according to the page's existing content model, with contained maximum widths and consistent gutters.
- **Settings:** Uses the app shell plus its own category sub-navigation at larger widths; forms stack in one column and keep comfortable reading widths.
- **Authentication:** Split brand panel + form on desktop; on mobile the form is primary and decorative illustration content must not interfere with reading, interaction, or accessibility.
- **Public marketing and legal:** Use a constrained content width with shared outer gutters; keep long legal content readable rather than stretching it across the viewport.

Layout should not rely on fixed pixel widths that break at 768px or 1024px. Avoid horizontal overflow at any supported width, including long localized labels and user-generated content.

## Shape and Radius

| Element | Radius | Tailwind equivalent | Notes |
|---|---|---|---|
| Controls (buttons, inputs, selects, compact interactive controls) | **8px** | `rounded-lg` | Consistent across forms, chat composer controls and auth actions |
| Cards and content surfaces | **12px** | `rounded-xl` | Feed, Discover, Friends, profile cards, and settings content cards |
| Dialogs, sheets and overlay panels | **16px** | `rounded-2xl` | Mobile bottom sheets may round only the top corners; fullscreen overlays use 0 radius |
| Message bubbles | **12px** | `rounded-xl` | Incoming and outgoing bubbles share the same base shape in both themes; grouping may tighten one corner consistently across themes |

- Pills, tags, count badges, avatars, and circular icon buttons may use `rounded-full` when their semantic form is circular/pill-shaped. This is an intentional shape, not a reason to use full rounding on ordinary buttons or inputs.
- Status indicators are circles; their size and ring recipe belongs to the shared presence pattern, not to arbitrary per-component values.
- Marketing illustration mockups and decorative media frames may use intentionally larger shapes as part of the illustration, but they must not redefine the application control/card/overlay scale.
- Do not introduce additional radius steps for ordinary UI. A one-off radius is a visual inconsistency unless documented as an intentional exception.

## Surfaces and Elevation

The interface primarily communicates hierarchy through **tonal layering, borders, and contrast**, not heavy shadows.

| Layer | Typical semantic surface | Use |
|---|---|---|
| Base | `background` | Page canvas / app background |
| Low | `surface-container-lowest`, `surface-container-low` | Side panels, input wells, quiet cards, and surfaces that should recede or separate from the page |
| Default | `surface-container` | Standard panels, sections, and ordinary surface blocks |
| High / Highest | `surface-container-high`, `surface-container-highest` | Nested controls, selected/hover fills, and emphasis inside a surface |
| Bright | `surface-bright` | High-emphasis surface where the palette calls for it, especially in light mode |
| Overlay | Surface/border tokens plus an overlay scrim and an approved elevation shadow | Dialogs, sheets, popovers, menus, tooltips, toasts |

- Use `outline` for boundaries essential to identifying controls. Use `outline-variant` for dividers, card borders, and decorative separation; do not use dividers as the only indication of a control boundary.
- **Dark theme:** surface differences are more visible; rely on the ramp and borders. Shadows read weakly and should not be used to carry in-page hierarchy.
- **Light theme:** tonal steps are subtler; borders carry more of the separation. The same surface roles and border rules apply.
- **Cards and in-page sections:** use tonal surfaces and a 1px border; avoid large decorative shadows such as `shadow-xl` on ordinary settings or content cards.
- **Overlays:** dialogs, menus, popovers, sheets, and toasts may use a stronger shadow together with a border/scrim because they genuinely sit above the page. Elevation must be implemented through shared overlay primitives and should not be duplicated by ad-hoc shells.
- Focus rings and overlays must remain visible in both themes; an overlay shadow never replaces a border, focus indicator, or scrim where those are needed for clarity or accessibility.

## Component Principles

These are principles, not an exhaustive component catalogue. Reuse existing shared primitives and recipes before inventing another local shell.

### Actions and buttons

- **Primary:** solid `primary` with `on-primary` text, using `primary-hover` and `primary-active` for interaction states. Marketing/CTA gradients use the tokenized primary gradient recipes. Never use white text on a bright green fill; never use `primary-container` or raw green utilities as a primary CTA foreground.
- **Secondary, outline, and ghost:** use semantic surfaces, `outline`/`outline-variant`, and `on-surface`/`primary`. Do not hardcode zinc/slate/noir pairs.
- **Danger:** destructive actions use the danger family and clear destructive wording. Destructive confirmation defaults to the least-destructive action receiving initial focus.
- Standard actions meet the minimum 44px touch target (or provide an equivalent expanded hit area), expose visible hover/active/focus/disabled states, and use the shared focus recipe. Loading actions keep their label context and expose busy state; hover/active feedback must not run while disabled.
- Use the shared `Button`/action recipes where the standard pattern fits. Highly custom chat, menu, gesture, or icon-only controls may remain local, but must follow the same token, state, and accessibility rules.

### Forms and inputs

- Every field has a visible label associated with the control; placeholder text is an example/hint, never the only label.
- Inputs use the semantic surface/border roles, `on-surface` text, and `on-surface-variant` placeholder/metadata. Focus uses the shared `focus-ring` outline, not a border-color change alone.
- Hints and errors are placed with the field and connected programmatically. Error feedback uses the error family, not danger styling for a normal validation message.
- Controls meet the 44px touch-target minimum. Disabled, loading, read-only, and error states are visually distinct and do not depend on color alone.
- Use the shared field recipe/`TextField` where appropriate; keep comboboxes, message editors, and custom pickers local when their behavior requires it.

### Selection and navigation

- Selected/active states use `primary-soft` for the tinted background, `primary-border` for the associated border, and `primary` for the label/icon where text or icon is present. Do not use raw emerald tint pairs.
- Selection must remain understandable without color alone: use `aria-current`, `aria-selected`/`aria-pressed`, a visible indicator bar, or another structural cue in addition to color.
- Navigation items and tabs meet the 44px touch target, keep consistent label sizing, and expose a visible keyboard focus state.

### Status and feedback

- Success, warning, error, and danger feedback use their semantic families. Use `-surface` and `-border` companions for banners/callouts instead of ad-hoc opacity tints.
- Error and danger remain distinct in wording and color: "This field is invalid" is an error; "Delete account" is a danger action.
- Status messages that appear asynchronously use appropriate live-region/alert semantics and remain understandable without color. Do not use success styling for a primary action; do not use primary styling for a success banner.
- Toasts, banners, and inline messages share the same status hierarchy and spacing rather than each defining a new palette.

### Cards and content surfaces

- Standard content cards use the 12px card radius, tonal surface, and a 1px border. Padding follows the shared card pattern (commonly 16-20px; larger only for deliberate editorial layouts).
- Interactive cards must expose hover/focus feedback and keep their primary action/link clear; do not rely on a hover-only affordance.
- Avoid large shadows on in-page cards. Settings sections and list cards follow the same elevation rule as the rest of the page.
- Preserve intentional local character (for example Profile's editorial sidebar) without introducing a parallel token/palette system.

### Overlays and dialogs

- Use the shared `Modal`/`Dialog` lifecycle for dialogs, sheets, and fullscreen overlays. Do not build a new portal/focus-trap/scroll-lock shell for a new surface.
- Overlay panels use the 16px dialog radius, semantic surface/border roles, and elevation reserved for overlays. Center dialogs, bottom sheets, and fullscreen overlays retain their distinct layout behaviors while sharing the same accessibility lifecycle.
- Opening moves focus into the overlay, traps it while open, marks background content inert, locks page scroll, closes on Escape where appropriate, and restores focus to the trigger on close. Nested overlays follow the modal stack.
- Backdrop/scrim contrast and overlay shadows must remain clear in both themes.

### Messaging

- Message bubbles use the 12px bubble radius in both themes. Grouping may tighten one corner consistently across themes; the shape must not change merely because the theme changed.
- Outgoing messages use the `bubble-out-*` surface, foreground, and border roles. Incoming messages use the semantic incoming surface with `on-surface` text and an appropriate outline/border. Pending, failed, read, and deleted states must use approved semantic status or foreground roles where they convey state. No separate delivery-state token family exists in the current contract; reuse approved roles and do not introduce raw green unless a dedicated delivery role is approved.
- Keep message text at a readable body size (currently the compact body role) and preserve wrapping/overflow protection for long words, links, code, mentions, and attachments.
- Presence is shown with the shared presence indicator; do not use message-delivery colors as presence colors.

### Presence, avatars, and identity

- Avatars are circular. Missing-image fallbacks use identity colors that preserve variety and meet contrast with their foreground initial/text partner in both themes.
- Presence dots use the shared presence size/ring recipe and the presence roles. Do not mix success, primary, and ad-hoc green values for the same indicator.
- Identity color is not status color. Do not use identity hues to imply success, warning, danger, or online state.

### Iconography

- Functional UI icons should use one consistent visual language within a surface: consistent construction (stroke or filled), optical weight, size steps, and alignment. Brand illustrations and decorative mockups may keep their own language.
- Decorative icons are hidden from assistive technology; icon-only controls have an accessible name and a 44px target where interactive.
- Choose between the existing icon set and inline stroke icons before expanding both; do not add a new icon dependency without an explicit decision.

## Motion

- Motion is purposeful: feedback, state change, spatial continuity, or explanation. Frequency and function decide whether something animates; keyboard-initiated high-frequency actions should not add delay.
- Keep interface transitions short (typically 150-250ms for small UI; overlays/drawers may need slightly longer) and use easing appropriate to the change. Prefer transform/opacity; avoid animating layout properties.
- Do not use `transition: all`. Name the properties being animated. Do not scale elements from zero; use opacity plus a small scale/translate where an entrance is needed.
- Hover-driven motion is gated to hover-capable pointers. `prefers-reduced-motion` must receive a meaningful reduced experience (fewer/gentler animations, no essential movement, no smooth-scroll override), not merely broken frozen states.
- Theme switching should not animate the entire component tree; keep theme changes responsive and avoid broad descendant transitions.

## Accessibility

Accessibility is part of the design contract, not a separate checklist after visual work.

- **Standard:** WCAG 2.2 AA is the minimum target.
- **Contrast:** Normal text and muted text must meet at least **4.5:1** on their actual surface. Large text and meaningful graphics/UI boundaries must meet at least **3:1** where WCAG requires it; component boundaries essential to identifying controls, focus rings, and meaningful state indicators must remain distinguishable. Primary solid/gradient actions must meet 4.5:1 at default, hover, and active stops (including gradient midpoints). Disabled controls are exempt from WCAG contrast minimums but must still be perceivable through the shared disabled treatment.
- **Focus:** Every interactive element has a clearly visible keyboard focus indicator. The default is a 2px `focus-ring` outline with a 2px offset; never use `outline-none` without an equivalent replacement. Focus must not be hidden by sticky headers, overlays, or overflow, and overlay focus follows the shared modal lifecycle.
- **States:** Hover, active, selected, disabled, loading, and error states are explicitly designed and distinguishable. Do not use color as the only indication of state; preserve text, icon, ARIA, or structural cues.
- **Themes:** Both dark and light themes must satisfy the same contrast, focus, state, and legibility requirements. Theme-specific defects are release-blocking defects.
- **Targets:** Interactive controls meet a 44x44px minimum touch target on touch/mobile layouts, or provide an expanded hit area. Inline text links may use an expanded hit area without visually enlarging the text.
- **Typography:** Functional text follows the 12px minimum and the label exception rules above. Support 200% zoom and text resizing without clipping or blocking controls; handle long labels and user-generated content.
- **Semantics:** Use native elements and established accessible names/roles/relationships. Decorative visuals are hidden from assistive technology. Async status/errors are announced appropriately. Modals trap focus, make the background inert, and restore focus.
- **Motion:** Honor `prefers-reduced-motion`; avoid flashing, parallax, or decorative loops that obscure function or cannot be paused/stopped where required.

## Change and Migration Rules

- New or edited UI follows this document and `docs/TOKEN-CONTRACT.md`. If an existing component uses a conflicting legacy pattern, migrate that component as part of the change when practical rather than copying the legacy pattern.
- Prefer existing semantic roles, recipes, and primitives. Add a new token only when a real, repeated design decision cannot be expressed by an existing role; follow the rules for introducing tokens in `TOKEN-CONTRACT.md`.
- Do not introduce new visual language, dependencies, or component primitives as part of routine polish. Do not weaken measured accessibility guarantees for aesthetic preference.
- The Phase 2 migration order and acceptance gates live in `docs/design/PHASE-2-PLAN.md`. This document defines the target; the plan defines how existing UI reaches it and which legacy compatibility layers are removed last.


