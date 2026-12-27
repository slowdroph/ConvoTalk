# ConvoTalk Semantic Token Contract

`docs/TOKEN-CONTRACT.md` is the technical reference for ConvoTalk's semantic design tokens. It is the companion to [`DESIGN.md`](../DESIGN.md): `DESIGN.md` defines the visual language and usage principles; this document defines token names, responsibilities, theme behavior, contrast rules, and the boundary between semantic tokens and raw palette values.

`client/src/index.css` is the executable source of literal values. This document records the contract those values must satisfy. Token names and values must stay in sync with the CSS and with the tests that enforce them.

> **Implementation status:** This contract reflects the Phase 2.1 foundation. Roles marked **Implemented** exist in `client/src/index.css` and are covered by the token contrast tests described in Section 8. Existing components still contain legacy palette utilities and older tokens until the area migrations in the Phase 2 plan; those legacy uses are migration debt and must not be copied into new work.

## 1. Token Layers and Naming

### 1.1 Semantic roles versus raw palette values

- A **semantic token** represents a design decision: `primary`, `on-primary`, `surface-container`, `success-surface`, `presence-online`, or `bubble-out-text`. Its name describes purpose and expected use, not a visual hue. Components consume semantic tokens or shared recipes built from them.
- A **raw palette value** is a lookup resource such as `emerald-500`, `slate-100`, `zinc-800`, or `red-600`. Raw palette values may appear only inside token/theme definitions, approved identity/illustration definitions, or migration code that is being removed. They are not the API of a component.
- **Legacy `noir-*` tokens** are a second neutral ramp from an earlier implementation. They are not part of this contract, must not be added to, and are removed after Phase 2 migrations complete.
- Palette-name remapping in `html[data-theme="light"]` (for example turning `zinc-800` into white) is a compatibility mechanism, not a token contract. New components must not depend on it.
- The Tailwind utility name generated from a token follows the CSS namespace: a `--color-<role>` token is consumed through utilities such as `bg-<role>`, `text-<role>`, `border-<role>`, `outline-<role>`, `from-<role>`, `to-<role>`, `fill-<role>`, or `stroke-<role>`. Do not introduce a second naming system for the same role.

### 1.2 Naming conventions

- Color custom properties use `--color-<role>`; role names are lowercase kebab-case and describe meaning (`primary`, `surface-container-high`, `success-border`, `presence-online`). Font families use `--font-<role>`, such as `--font-hanken` and `--font-geist`.
- Reusable suffix meanings:
  - **base role** (`primary`, `success`, `warning`, `error`, `danger`): the main role color, used according to its family rules (solid fill, text/icon, or accent);
  - **`on-<role>`**: foreground approved for use on the role's solid fill (for example `on-primary`, `on-danger`);
  - **`-hover` / `-active`**: interaction state for a solid/interactive role;
  - **`-soft`**: subtle tinted background/fill for a selected or softly emphasized state;
  - **`-surface`**: background surface for a status banner or callout;
  - **`-border`**: border belonging to the role or state;
  - **`-gradient-from` / `-via` / `-to`** and **`-gradient-hover-*`**: tokenized gradient stops;
  - **`presence-online` / `presence-offline`**: presence roles (the family prefix comes before the state).
- Do not add hue-based semantic names (`green-primary`, `red-error`). Hue belongs in palette values, not in the semantic role name.
- Add a suffix only when it represents a real, reusable state or surface. Do not pre-create a full matrix of unused variants.
- **Typography aliases:** `--font-hanken`/`font-hanken` and `--font-geist`/`font-geist` are direct family aliases. `--font-sans`/`font-sans` is the canonical interface/content alias and resolves to Hanken Grotesk. `font-mono` is reserved for code, identifiers, and technical values using the existing Tailwind monospace stack. Do not introduce a new typeface under an alias.
- Shape/radius is currently expressed through the agreed utility scale documented in `DESIGN.md` (8px controls, 12px cards/bubbles, 16px dialogs). There are no `--radius-*` semantic tokens in the current implementation; do not create a parallel radius-token system without a concrete need.

### 1.3 Theme model

- `@theme` contains the canonical **dark** values. `html[data-theme="light"]` overrides the same variables with **light** values.
- Do not use `@theme inline` for theme-dependent roles. Components must not branch on theme by hardcoding raw palette pairs; the semantic role must switch automatically.
- Every role used by a component must have both dark and light behavior, unless this contract explicitly documents a theme-invariant identity or illustration exception. An unoverridden dark-only role is not automatically valid in light mode just because it compiles.
- Theme-specific utility pairs such as `text-slate-900 dark:text-noir-text-bright` are legacy migration patterns. New semantic work uses a single role whose dark/light values are defined in the theme layer.
- The light palette is a complete palette, not an inverted filter. Light-mode `primary` is a deep green for text and actions, not the bright dark-mode swatch. Light-mode surfaces use the light ramp and stronger border separation.

## 2. Current Implemented Roles

The values below are the current contract values in `client/src/index.css`. They are listed for reference; the CSS remains the executable source. Where a role is described as a surface or foreground, use the corresponding semantic utilities rather than the literal hex value.

### 2.1 Surfaces, foregrounds, and boundaries

| Role | Token | Dark | Light | Purpose |
|---|---|---|---|---|
| Page canvas | `background` | `#0e150e` | `#f8fafc` | App/page background; base of the surface ramp. `surface` is currently a compatibility alias with the same value; prefer `background` for the page canvas. |
| Bright surface | `surface-bright` | `#343b33` | `#ffffff` | Highest-emphasis surface where the palette calls for it. |
| Lowest surface | `surface-container-lowest` | `#091009` | `#ffffff` | Quiet wells/inputs and surfaces that should visually recede or separate. |
| Low surface | `surface-container-low` | `#161d16` | `#f8fafc` | Side panels, quiet containers, and secondary surfaces. |
| Default surface | `surface-container` | `#1a211a` | `#f1f5f9` | Standard panels/sections. |
| High surface | `surface-container-high` | `#252c24` | `#e2e8f0` | Nested controls and raised areas inside a surface. |
| Highest surface | `surface-container-highest` | `#2f372f` | `#cbd5e1` | Strongest in-page surface contrast for nested content. |
| Primary text | `on-surface` | `#dde5d9` | `#0f172a` | Primary content and headings. |
| Muted text | `on-surface-variant` | `#bccaba` | `#475569` | Secondary text, metadata, hints, and placeholder text where it is needed. |
| Control border | `outline` | `#879485` | `#64748b` | Minimum boundary role for an interactive control that depends on a visible edge. |
| Divider/card border | `outline-variant` | `#3d4a3d` | `#cbd5e1` | Dividers, card borders, and decorative separation; not the sole boundary of an essential control. |

Surface rules:

- Use the ramp according to hierarchy, not decoration. A component that is not actually nested should not use a high/highest surface merely to look busy.
- `outline` is the minimum role for a boundary essential to identifying an interactive control. `outline-variant` is for separators and non-essential borders.
- Cards and in-page sections use tonal surfaces plus borders, not heavy shadows. Overlay surfaces may add approved overlay elevation.

### 2.2 Primary and brand action roles

| Role | Token | Dark | Light | Purpose |
|---|---|---|---|---|
| Solid primary fill / brand accent | `primary` | `#59e07b` | `#065f46` | Solid primary action background and primary accent text/icon on surfaces. Both uses are contrast-tested. |
| Foreground on primary | `on-primary` | `#003915` | `#ffffff` | The only approved text/icon color on a solid `primary` fill. |
| Primary hover | `primary-hover` | `#6ee78c` | `#047857` | Hover state for solid primary actions and primary text where a hover change is appropriate. |
| Primary active | `primary-active` | `#49c96a` | `#034c38` | Active/pressed state for solid primary actions. |
| CTA gradient start | `primary-gradient-from` | `#00b553` | `#065f46` | Start stop for primary CTA gradients. |
| CTA gradient end | `primary-gradient-to` | `#59e07b` | `#047857` | End stop for primary CTA gradients. |
| CTA hover gradient start | `primary-gradient-hover-from` | `#00bf5b` | `#047857` | Hover start stop for primary CTA gradients. |
| CTA hover gradient end | `primary-gradient-hover-to` | `#6ee78c` | `#035c43` | Hover end stop for primary CTA gradients. |
| Heading accent gradient start | `accent-gradient-from` | `#59e07b` | `#065f46` | Start stop for large heading accent gradients. |
| Heading accent gradient midpoint | `accent-gradient-via` | `#77fd94` | `#047857` | Midpoint stop for heading accent gradients. |
| Heading accent gradient end | `accent-gradient-to` | `#00a84b` | `#065f46` | End stop for heading accent gradients. |

Primary rules:

- `on-primary` is the only approved foreground on `primary`. Never place white or `on-accent` on a bright green primary fill.
- `primary` is not the success role and is not the presence role. Do not use it for success banners or online dots.
- `primary-container` and `primary-fixed*` are legacy Material-derived decorative roles. They are not valid text or CTA foreground sources, must not be used in new components, and are scheduled for cleanup after migration.
- Marketing/CTA gradients must use the tokenized gradient stops and tokenized hover stops; do not invent unverified intermediate colors. Every stop and midpoint must meet the contrast requirement for its text.

### 2.3 Focus and outgoing-message roles

| Role | Token | Dark | Light | Purpose |
|---|---|---|---|---|
| Focus outline | `focus-ring` | `#f8fafc` | `#0f172a` | Keyboard focus outline; at least 3:1 against relevant adjacent surfaces. |
| Outgoing bubble gradient start | `bubble-out-from` | `#04220f` | `#d1fae5` | Start stop of the outgoing/deleted-own bubble surface. |
| Outgoing bubble gradient midpoint | `bubble-out-via` | `#0a351a` | `#d1fae5` | Midpoint stop. |
| Outgoing bubble gradient end | `bubble-out-to` | `#072b14` | `#d1fae5` | End stop. |
| Outgoing bubble text | `bubble-out-text` | `#eaf4ee` | `#0f172a` | Foreground on every outgoing bubble stop. |
| Outgoing bubble border | `bubble-out-border` | `#1b5637` | `transparent` | Outgoing bubble edge where a border is used. |

- Outgoing bubbles are already tokenized; do not replace them with raw green/emerald utilities. Both themes must use the same silhouette/radius rules from `DESIGN.md`, even though the values differ by theme.
- `.auth-dark` is a removed legacy exception: authentication follows the normal theme and must not reintroduce a local dark-only focus lock.

## 3. Soft Primary, Status, Presence, and Identity Roles

These roles are implemented in `client/src/index.css` as of Phase 2.1. The tables record dark/light values, intended combinations, and usage restrictions. Automated contrast coverage lives in `client/src/__tests__/tokens.test.ts`; a role is not valid for a use not listed here without new tests and a contract update.

### 3.1 Soft primary and selected states

| Token | Dark | Light | Responsibility | Intended combinations and restrictions |
|---|---|---|---|---|
| `primary-soft` | `#102a1a` | `#d1fae5` | Subtle primary background for selected navigation, tabs, chips, and soft emphasis. | Background only. Pair with `primary` text/icon (tested at >=4.5:1) or `on-surface`; do not use as a solid primary action fill. |
| `primary-border` | `#34d399` | `#047857` | Border associated with primary/selected states. | Border/non-text boundary. Tested at >=3:1 against the semantic surface ramp and `primary-soft`; do not use as text. |

### 3.2 Status and destructive-action roles

| Token | Dark | Light | Responsibility | Intended combinations and restrictions |
|---|---|---|---|---|
| `success` | `#4ade80` | `#166534` | Successful operations, completed states, positive confirmation text/icons. | Text/icon on the semantic surfaces and `success-surface` (tested at >=4.5:1). Not a primary action or presence color. |
| `success-surface` | `#0f2e1d` | `#dcfce7` | Background surface for success banners/callouts and positive inline feedback. | Pair with `success` text/icon (>=4.5:1) or `on-surface`; not a decorative fill. |
| `success-border` | `#22c55e` | `#15803d` | Border/state boundary for success callouts and indicators. | Non-text boundary; tested at >=3:1 against the surface ramp and `success-surface`; not text. |
| `warning` | `#fbbf24` | `#92400e` | Cautionary feedback, temporary connection degradation, pending states. | Text/icon on the semantic surfaces and `warning-surface` (>=4.5:1). Not an error or destructive-action color. |
| `warning-surface` | `#3a2a0a` | `#fef3c7` | Background surface for warnings and reconnecting/degraded connection banners. | Pair with `warning` text/icon (>=4.5:1) or `on-surface`; not a decorative fill. |
| `warning-border` | `#f59e0b` | `#b45309` | Border/state boundary for warning callouts and indicators. | Non-text boundary; tested at >=3:1 against the surface ramp and `warning-surface`; not text. |
| `error` | `#fda4af` | `#9f1239` | Problems, invalid input, failed operations, unexpected connection failure. | Text/icon on the semantic surfaces and `error-surface` (>=4.5:1). Not a destructive-action fill; keep distinct from `danger`. |
| `error-surface` | `#3a121c` | `#fff1f2` | Background surface for error banners, validation summaries, and failure callouts. | Pair with `error` text/icon (>=4.5:1) or `on-surface`; not a decorative fill. |
| `error-border` | `#fb7185` | `#be123c` | Border/state boundary for error callouts and indicators. | Non-text boundary; tested at >=3:1 against the surface ramp and `error-surface`; not text. |
| `danger` | `#fca5a5` | `#991b1b` | Destructive intent: solid destructive actions and destructive emphasis text/icons. | On a solid fill, pair only with `on-danger`; as text/icon, use on semantic surfaces or `danger-soft` (>=4.5:1 tested). Never use for ordinary validation errors. |
| `danger-hover` | `#fb7185` | `#7f1d1d` | Hover state for solid destructive actions. | Pair only with `on-danger` (>=4.5:1 tested); not a text color. |
| `danger-active` | `#f87171` | `#6b1414` | Active/pressed state for solid destructive actions. | Pair only with `on-danger` (>=4.5:1 tested); not a text color. |
| `on-danger` | `#450a0a` | `#ffffff` | Foreground approved on solid danger fills. | Only on `danger`, `danger-hover`, and `danger-active` (>=4.5:1 tested). Never use on `primary`. |
| `danger-soft` | `#3b1212` | `#fee2e2` | Destructive confirmation/container background (for example Danger Zone surfaces). | Pair with `danger` text/icon (>=4.5:1) or `on-surface`; not a generic error banner. |
| `danger-border` | `#fb7185` | `#b91c1c` | Border for destructive containers and destructive affordances. | Non-text boundary; tested at >=3:1 against the surface ramp and `danger-soft`; not text. |

### 3.3 Presence roles

| Token | Dark | Light | Responsibility | Intended combinations and restrictions |
|---|---|---|---|---|
| `presence-online` | `#34d399` | `#14532d` | Online user availability and reachability indicators. | Presence dots, rings, labels, and icons. Tested at >=4.5:1 against the semantic surface ramp; not a success or primary-action color. |
| `presence-offline` | `#9ca3af` | `#475569` | Offline user availability indicators. | Presence dots, rings, labels, and icons. Tested at >=4.5:1 against the surface ramp; neutral/muted, not an error state. |

Connection-state mapping remains semantic rather than a dedicated token family: reconnecting/temporary degradation uses `warning`, unexpected failure uses `error`, and an intentional offline state uses neutral presentation. Do not add a `connection-*` family in this phase.

### 3.4 Identity roles

The eight identity slots preserve the variety required by generated avatar fallbacks (the current avatar palette has eight colors). Dark theme uses saturated fills with light foregrounds; light theme uses tinted fills with dark foregrounds. Every paired `on-identity-*` / `identity-*` combination is tested at >=4.5:1 in both themes.

| Slot | `identity-*` dark | `identity-*` light | `on-identity-*` dark | `on-identity-*` light |
|---|---|---|---|---|
| 1 | `#dc2626` | `#fecaca` | `#ffffff` | `#7f1d1d` |
| 2 | `#c2410c` | `#fed7aa` | `#ffffff` | `#7c2d12` |
| 3 | `#b45309` | `#fde68a` | `#ffffff` | `#78350f` |
| 4 | `#15803d` | `#bbf7d0` | `#ffffff` | `#14532d` |
| 5 | `#0f766e` | `#99f6e4` | `#ffffff` | `#134e4a` |
| 6 | `#1d4ed8` | `#bfdbfe` | `#ffffff` | `#1e3a8a` |
| 7 | `#7e22ce` | `#ddd6fe` | `#ffffff` | `#4c1d95` |
| 8 | `#be185d` | `#fbcfe8` | `#ffffff` | `#831843` |

Identity tokens are for generated avatar backgrounds and their foreground partner only. They are not status, presence, or primary-action colors; do not use them for meaningful state or use them without the paired foreground.

### 3.5 Roles explicitly not in the contract

- **`info`:** no dedicated information-state pattern currently needs an `info` token. Do not add one merely to complete a palette. Use existing neutral/primary/status roles where a concrete pattern exists; introduce `info` later only with a real consumer and the normal token-review process.
- **`presence-away` / `presence-busy`:** no current product state requires these. Do not add presence states until the product actually exposes them.
- **Additional status surface/border levels:** add a companion only when a component pattern needs it. Do not pre-create a full state x surface matrix.
- **Delivery/read-receipt roles:** no separate delivery-state token family exists in the current contract. Use existing approved foreground/primary/status roles for pending, failed, read, or deleted indicators; add a dedicated family later only if those roles cannot express a concrete repeated pattern, following the normal token-review process.
- **Chart/data-visualization roles:** no chart system exists in the current scope. Define those with a real chart implementation, not in this foundation phase.

### 3.6 Status, presence, and identity responsibilities

| Family | Communicates | Typical use | Do not use it for |
|---|---|---|---|
| Success | A successful operation or positive outcome | Success banner, verified/completed marker, confirmation icon/text | Primary buttons, online presence, decorative green |
| Warning | Caution or attention needed, not a failure | Pending email/state, permission or configuration caution | Errors, destructive actions |
| Error | Something is wrong or invalid | Field validation, failed load, rejected action, error banner | Delete/remove destructive buttons; ordinary brand emphasis |
| Danger | Destructive intent | Delete/remove/leave actions and destructive confirmation containers | Validation errors, warnings, generic emphasis |
| Presence | Whether a person is available/reachable | Online/offline dot, ring, label | Success banners, action fill, identity color |
| Identity | Distinguishing generated user identity | Avatar fallback background and initial/text partner | Semantic status, availability, primary action |

- **Error vs danger:** error is problem communication; danger is destructive intent. A destructive action may also fail and show an error, but the action itself uses danger and the failure feedback uses error. Do not collapse the families into one red role.
- **Status semantics:** status text/icons should be understandable without hue alone (labels, icons, live-region/alert semantics). Use `*-surface`/`*-border` for callouts instead of ad-hoc opacity tints on raw palette colors.
- **Presence semantics:** presence is a separate signal from success and primary. Use the shared presence scale/ring recipe; do not use `success` or `primary` as a shortcut for an online dot.
- **Connection states:** presence roles cover user availability/reachability and any approved connection indicator. For the current app-level connection banner, the transient reconnecting state is cautionary (warning family) and the offline state is failure feedback (error family) unless a dedicated connection-state presence role is approved later. Do not add speculative presence states just to cover every network condition.
- **Identity semantics:** identity slots are for variety, not status. Do not use `danger`, `success`, or `presence-*` as avatar identity colors, and do not flatten the generated palette into the primary green.

## 4. Legacy Tokens and Raw Palette Rules

The following are **not** part of the target contract and must not be used for new or edited components:

- **Legacy neutral ramp:** `noir-base`, `noir-surface`, `noir-surface-alt`, `noir-card`, `noir-border`, `noir-border-light`, `noir-text-muted`, `noir-text-bright` (including their light remaps). Migrate according to intent: surfaces to `background`/`surface-container-*`, text to `on-surface`/`on-surface-variant`, borders to `outline`/`outline-variant`.
- **Raw Tailwind palette utilities:** `emerald-*`, `green-*`, `slate-*`, `zinc-*`, `red-*`, `rose-*`, `amber-*`, `yellow-*`, `orange-*`, and other hue utilities in component markup. They are values for token definitions, not semantic component API.
- **Palette-name light overrides:** the block in `index.css` that redefines `zinc-*`, `slate-*`, `green-*`, `emerald-*`, `red-*`, `yellow-*` under `html[data-theme="light"]`. This is a migration compatibility layer to remove after consumers are migrated; it is not a public theming contract.
- **Legacy Material-derived roles:** `secondary*`, `tertiary*`, `primary-container`, `primary-fixed*`, `on-primary-fixed*`, `inverse-primary`, `inverse-surface`, `inverse-on-surface`, `surface-dim`, `surface-variant`, `on-background`, and `error-container`/`on-error`/`on-error-container` unless/until explicitly remapped by the error-family migration. They may remain in the CSS temporarily because existing code still references them; do not introduce new uses or treat them as approved semantic roles.
- **Legacy `on-accent`:** reserved only for existing non-primary solid-fill compatibility (currently legacy danger/avatar usage). It must never be used on `primary`. New destructive actions use `on-danger`; new identity fallbacks use `on-identity-*`.
- **Literal colors in components:** no hex values, `rgb()/rgba()`/`hsl()` literals, arbitrary color utilities, or inline color styles in application TSX. Decorative glows/patterns must use semantic tokens, approved effect tokens, or token-layer `color-mix()` definitions.

### 4.1 Component usage rules

1. Use semantic tokens or shared recipes (`buttonStyles`, field styles, card/state recipes, overlay primitives) for all new or migrated UI.
2. Do not write `dark:` raw palette pairs to implement theming. A semantic token already resolves per theme.
3. Do not use opacity modifiers on semantic colors as a substitute for an approved soft/status role when text, state, or a meaningful boundary is involved. Opacity modifiers are acceptable for purely decorative effects that carry no contrast or state meaning.
4. Do not use `outline-none`/`focus:outline-none` without an equivalent `focus-visible` replacement. The shared focus recipe is the default.
5. Never add a raw color exception in a feature component. If an illustration or generated-content palette needs literal/palette values, define it in the token/asset layer with a documented exception and test its contrast.

## 5. Primary Action and Selected-State Conventions

### 5.1 Primary actions

`client/src/components/ui/buttonStyles.ts` is the source for the shared primary-action recipes. Call sites keep their own size, padding, radius, transition, and layout classes, but must use the shared tokenized color and focus classes.

- **Solid primary recipe:** `bg-primary text-on-primary hover:bg-primary-hover active:bg-primary-active`, plus the shared focus outline recipe. Disabled states must suppress hover/active changes and use the shared disabled treatment.
- **Gradient primary recipe:** `bg-linear-to-r from-primary-gradient-from to-primary-gradient-to text-on-primary`, with tokenized hover stops and the shared focus outline recipe.
- **Focus recipe:** `focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring` (or the shared focus utility).
- **Forbidden:** white or `on-accent` on bright green `primary`; `primary-container`/`primary-fixed*` as CTA foreground; `bg-emerald-500 text-zinc-950`-style raw palette pairs; unverified gradient stops; hover/active states that reduce text contrast below AA.
- Primary link/text accents use `primary` (with `primary-hover` where appropriate). In light mode `primary` is `#065f46`, not the bright dark-mode swatch.

### 5.2 Selected and soft-primary states

- Selected navigation, tabs, chips, and similar stateful controls use `primary-soft` for the tinted background, `primary-border` for the associated border, and `primary` for text/icon where present. They must not use raw `emerald-*`/`green-*` tint pairs, and `bg-primary/10` is not a substitute for `primary-soft`.
- Selection must also be exposed structurally: `aria-current`, `aria-selected`, `aria-pressed`, a visible indicator bar, or another non-color cue. Do not rely on the tint alone.
- If a selected state has no border, `primary-border` is not required; if a border is used to identify the state, it uses `primary-border`.
- Do not use selected-state tokens for success, warning, error, or danger feedback. Those families own their own surfaces and borders.

### 5.3 Interaction states

- Hover and active states must remain readable at every state; check the actual foreground/background pair, not only the base role.
- Disabled controls are not focusable and do not need to meet WCAG contrast minimums, but must still use the shared disabled opacity/cursor treatment and must not respond to hover/active styling as if enabled.
- Focus-visible styling is always present on interactive controls, including primary, danger, selected, menu, and icon-only controls.

## 6. Focus and Accessibility Expectations

Semantic tokens must make the documented accessibility contract the easiest path, not an afterthought.

### 6.1 Contrast requirements

| Pair / element | Minimum | Notes |
|---|---:|---|
| `on-surface` and `on-surface-variant` on every semantic surface in the ramp | **4.5:1** | Applies in dark and light; verify all surfaces used by text, including nested surfaces. |
| `primary` as text/accent on semantic surfaces | **4.5:1** | Light `primary` must be the deep green, not the bright dark swatch. |
| Solid primary/danger actions: foreground (`on-primary`/`on-danger`) on default, hover, and active fills | **4.5:1** | Check every state, not only the default. |
| Primary gradient actions: foreground on every declared stop and midpoint | **4.5:1** | Verify both default and hover gradients. |
| Heading accent gradients | **3:1** | Large-text threshold against the actual background; verify stops and midpoints. |
| Outgoing bubble text on every gradient stop and midpoint | **4.5:1** | Both themes use the `bubble-out-*` roles. |
| `outline` and `focus-ring` against relevant adjacent surfaces | **3:1** | `outline` is the minimum control-boundary role; focus rings must never disappear. |
| Status foreground on its `-surface`; status borders/state indicators where they identify state | **4.5:1 text / 3:1 non-text** | Add companions only where concrete patterns need them. |
| Presence/identity indicators where they carry state or text | **4.5:1 for text; 3:1 for meaningful non-text** | Identity avatar initials are text and use the paired `on-identity-*` role. |

Disabled controls are exempt from WCAG contrast minimums, but they must remain perceivable through the shared disabled treatment. Do not use disabled styling for enabled-but-secondary content. Do not rely on font weight or size alone to claim a lower large-text threshold unless the rendered text actually qualifies.

### 6.2 Focus indicators

- Every interactive element must show a visible keyboard focus indicator using `focus-ring` (currently `#f8fafc` in dark and `#0f172a` in light).
- The default is a 2px outline with 2px offset via the shared focus recipe and the global base `:focus-visible` rule. Do not use `outline-none` or `focus:outline-none` without an equivalent visible replacement.
- Focus must be visible against both the element and its surrounding surface; primary, danger, dark-surface, and light-surface contexts all need verification.
- Focus must not be obscured by sticky headers, bottom navigation, overlays, or overflow clipping. Opening an overlay moves focus inside, traps it within the topmost modal, and restores it on close; background content is inert while a modal is open.
- Authentication follows the normal theme focus tokens. `.auth-dark` is not a valid focus exception and must not return.

### 6.3 Targets, states, themes, and motion

- **Touch targets:** 44x44px minimum for interactive controls on touch/mobile layouts, or an expanded hit area with the same effective target. Compact inline text links may visually stay text-sized but need an expanded hit area.
- **States:** default, hover, active, focus-visible, selected, disabled, loading, and error states are all part of the contract. Each must be visually distinguishable; do not use color as the sole indicator of state.
- **Themes:** dark and light are both first-class. A token that only works in dark mode is incomplete unless this contract explicitly documents an exception. Test the actual rendered foreground/background pair in both themes and on every surface where the role is used.
- **No color alone:** success/warning/error/danger states include text, iconography, ARIA/live-region semantics, or structure in addition to color. Presence and selected states include a label, ring, indicator, or ARIA state.
- **Reduced motion:** honor `prefers-reduced-motion` with a meaningful reduced experience; do not rely on frozen/broken keyframe endpoints. Keyboard-initiated, high-frequency actions should not add animation delay.
- **Semantics:** use native controls where possible, label icon-only controls, name dialogs, hide decorative icons, and announce asynchronous status/errors appropriately.

## 7. Rules for Introducing or Changing Tokens

A token is a shared design decision, not a shortcut for a one-off style. Introduce or change a token only when all of these hold:

1. **A concrete use case exists.** At least one real component or repeated state needs the role; "the palette looks incomplete" is not a use case.
2. **No existing role fits.** Search the contract and `index.css` first; reuse or compose existing roles where possible. Do not introduce synonyms, duplicate values, or an `info`/extra status role without a concrete consumer.
3. **The name states intent.** Use a semantic, lowercase kebab-case name with an approved suffix (`on-*`, `-hover`, `-active`, `-soft`, `-surface`, `-border`, gradient suffixes). Do not name a role after a hue.
4. **Theme behavior is defined.** Provide dark and light behavior, or document and justify a theme-invariant identity/illustration exception. Do not add a dark-only token and leave light mode to fail silently.
5. **Contrast is verified.** Add the foreground/background pairs and state variants to the automated contrast checks before or with the token. Do not rely on visual judgment alone.
6. **CSS and contract change together.** Add the value(s) in `client/src/index.css` and record the role, values, purpose, and status in this document in the same change. Update the token tests and any guard/allowlist needed.
7. **Legacy is handled deliberately.** If the new token replaces a legacy role, mark the old role deprecated, migrate consumers, and remove it only after the usage scan is zero. Keep an alias only when the migration plan explicitly needs one.
8. **No unused declarations.** Remove or decline tokens with no consumer. Intentional aliases must be named as aliases and covered by tests. Do not expand the palette to appear complete.
9. **No raw palette leak.** New semantic tokens may derive from palette resources inside the theme layer, but component code must consume only the semantic role or shared recipe.
10. **Review the contract impact.** A token change is a design-system change: update `DESIGN.md` only if a stable design principle changes; update this contract for token-level changes; update the Phase 2 plan only if sequencing/scope changes.

## 8. Implementation Status, Migration, and Enforcement

### 8.1 Role status snapshot

| Area | Status | Notes |
|---|---|---|
| Surface/foreground/border ramp | **Implemented** | `background`, `surface-container-*`, `surface-bright`, `on-surface`, `on-surface-variant`, `outline`, `outline-variant` are in `index.css`. `surface`/`surface-dim`/`surface-variant`/`on-background` are compatibility aliases/legacy duplicates, not preferred new roles. |
| Primary solid/gradient/focus | **Implemented** | `primary`, `on-primary`, hover/active, primary/accent gradients, and `focus-ring` are present and covered by existing token tests. |
| `primary-soft`, `primary-border` | **Implemented (2.1)** | Dark/light values and contrast coverage added for selected/soft-primary states. |
| Success | **Implemented (2.1)** | `success`, `success-surface`, and `success-border` exist with dark/light values and contrast tests. |
| Warning | **Implemented (2.1)** | `warning`, `warning-surface`, and `warning-border` exist with dark/light values and contrast tests. |
| Error | **Implemented (2.1)** | `error` now has light-mode value `#9f1239`; `error-surface` and `error-border` added. Legacy `error-container`/`on-error`/`on-error-container` remain legacy until their migration. |
| Danger | **Implemented (2.1)** | `danger`, hover/active states, `on-danger`, `danger-soft`, and `danger-border` exist and remain distinct from error. |
| Presence | **Implemented (2.1)** | `presence-online` and `presence-offline` exist with dark/light values and contrast tests. |
| Identity | **Implemented (2.1)** | Eight identity slots with paired `on-identity-*` foregrounds, dark/light values, and contrast tests. |
| Outgoing bubbles | **Implemented** | `bubble-out-*` are tokenized; shape consistency between themes is a design/component fix, not a new value family. |
| Fonts | **Implemented (2.1)** | `--font-hanken` and `--font-geist` remain the direct family aliases; `--font-sans` resolves to Hanken Grotesk and `font-mono` remains the Tailwind monospace stack. |
| Shape/radius | **Documented in DESIGN.md** | No semantic radius tokens exist; use the agreed utility mapping and do not create a parallel system without a concrete need. |
| Raw palette / `noir-*` / palette remaps | **Legacy; migrate out** | Not part of the contract. Keep temporarily for unmigrated components; remove after Phase 2 area migration and zero-consumer verification. |

### 8.2 Enforcement and tests

Current test and guard files relevant to this contract:

- `client/src/__tests__/tokens.test.ts` reads `client/src/index.css` and checks the implemented surface text pairs, primary/action/gradient/focus/bubble pairs, soft-primary/selected pairs, status text/surface/border pairs, danger action states, presence roles, identity pairs, and the font aliases in both themes. Extend it whenever a new role, pair, or usage is added.
- `client/src/__tests__/primaryPairs.test.ts` retires selected dangerous primary pairs. It is intentionally narrower than a full color guard and must be extended for real retired pairs as phases complete, without introducing brittle regex guesses about arbitrary class combinations.
- `client/src/__tests__/hexColors.test.ts` currently blocks hex values in selected UI source roots. It does not yet cover `rgb()/rgba()/hsl()`, arbitrary color utilities, or raw palette names; Phase 2.2/2.9 extend guards only after the corresponding migration makes the baseline enforceable.
- `client/src/__tests__/focusStyles.test.ts` and `client/src/__tests__/touchTargets.test.tsx` protect specific focus/target behaviors.
- `client/e2e/specs/theme-contrast.spec.ts` and `client/e2e/specs/touch-targets.spec.ts` validate rendered contrast, focus, and touch targets on the covered states/routes. Their coverage expands with the Phase 2 plan; do not assume an uncovered state is compliant.

### 8.3 Transitional rules after the foundation

- **Phase 2.1 (complete)** implements the roles in Section 3 and the font alias, records their dark/light values here, and adds contrast coverage. It does not rewrite feature components.
- **Phase 2.2** will migrate the known light-theme Settings/Chat failures to the new roles and expand guards, without waiting for the full area migration.
- **Area waves** replace legacy palette usage by intent (primary, soft/selected, success, warning, error, danger, presence, identity, neutral surface/text/border) and must not merely rename prefixes.
- **Removal of legacy layers** (`noir-*`, raw palette light remaps, unused Material roles) happens only after all consumers are migrated and the full test/browser validation passes. Until then, existing legacy classes are tolerated only as migration debt; new code must not add them.
- If an implemented role's value cannot satisfy contrast or visual quality in one theme after a change, stop and revise the role/value with design review rather than shipping a raw palette fallback in a component.


