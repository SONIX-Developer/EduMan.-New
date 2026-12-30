# Glass design in EduMan

EduMan uses one glass material and one quiet content surface. The design is the
web translation of three skills in `.agents/skills`:

- `glassyui` — the material recipe: a backdrop blur with saturation, a soft
  translucent tint, and light caught on the edge instead of a drawn border.
- `apple-design` (`references/hig/liquid-glass.md`, `materials.md`, `motion.md`)
  — glass belongs to the floating functional layer only, variants follow the
  content behind them, and accessibility settings have answers.
- `animate` (Emil Kowalski) — motion has a purpose, uses `transform` and
  `opacity`, uses the shared curves, and stays short. Hover motion is gated to
  real pointers.

`docs/production-readiness.md` maps the Production-Ready App Checklist to the
code. Its PRETTY section is this file's concern.

## Two layers

| Layer | What it holds | Material |
| --- | --- | --- |
| Functional | Bottom pill nav, header, sidebar, sheets, menus, dialogs, AI panel, buttons, fields | `.glass`, `.glass-strong`, `.glass-control` |
| Content | Cards, tables, list rows | `.card`, `.table-wrap` — one quiet frost, no lens |

Glass on content is a light frost with no rim, so cards stay readable. Strong
glass sits only on things that float above the page.

## No outlines

Cards have no border and no ring. They separate from the page with a flat tone
and a soft shadow only. The same is true for glass bars, menus, dialogs, tiles,
badges, inputs, chips and table wrappers.

- The lit glass edge is an inset highlight on a few sides, not a stroke.
- Focus rings stay. A keyboard user can always see where they are.
- Printed receipts keep their table rules, because paper has no fills to group
  rows.

## Cards lift and pop

Every `.card` answers the pointer:

| State | Motion |
| --- | --- |
| Hover (fine pointer only) | `translateY(-0.25rem) scale(1.012)`, brighter tone, larger soft shadow |
| Press | `translateY(-0.0625rem) scale(0.988)` in 90ms |
| Rest | no transform, soft two-part shadow |

The lift is 220ms on `--ease-out` (cubic-bezier(0.23, 1, 0.32, 1)). The shadow
grows with the card, so it feels lifted rather than outlined. `.card-static`
opts a card out when people work inside it, such as the sign-in form and the
loading skeleton. `.tile` gives small action rows the same feedback at a
smaller size. Reduced Motion keeps the tone change and removes the movement.

## Flat colour, no gradients

Every surface is one flat tone: `--glass-bg`, `--card-bg`, `--bottom-nav-bg`,
`--nav-capsule-bg`, `--btn-bg`. There are no gradients anywhere.

Behind the app sit three flat, blurred colour discs (`.app-ambient`). They are
solid tints, not gradients. They give the glass something to pick up in light
and dark themes without decorating the content.

All sizes are in `rem`. One exception: `src/lib/email.ts` keeps pixels, because
email clients ignore `rem`.

## The liquid lens

The bottom pill is an iOS-style tab bar with icons and short labels. Its
selected tab is a real glass object, not a moving highlight:

- The bar fill is about 38% white in light and 46% charcoal in dark, with a
  28px blur, saturation 1.85 and a small brightness lift. Content shows
  through.
- The capsule is a full pill (radius `999rem`) on a 56px-tall tab row. It has a
  strong top highlight, weaker bottom and side highlights, and a small 8px blur
  of its own. It has no hard outline.
- `pointerdown` starts the track phase. The lens follows the finger 1:1 with no
  transition, stretches along the drag, and squashes as it settles. While held
  its highlight sharpens.
- Moving past a tab lifts that icon and label (`.is-near`), as if the glass
  bends light over it.
- It rubber-bands at the two ends instead of stopping dead.
- On release a spring (stiffness 240, damping 26), seeded with the finger's
  speed, carries it to the nearest tab and the route changes. A tap is left to
  the link.
- All of it is `transform` only: `translate3d` plus `scale`. No layout, no
  React render per move, no keyframes.
- `prefers-reduced-motion` jumps straight to the tab.

## Type and copy

- The organisation name is no longer repeated as an eyebrow above every page
  title. The page has one title, one short description and its actions.
- Card headers are plain: a small icon, a title and optional description. The
  coloured icon chips and header rules are gone.
- Stat cards show the number, the label, a short hint and a monochrome icon.
- The owner dashboard folds an empty "Action required" list into one compact
  "All caught up" row, and quick actions sit as four quiet tiles.

## Speed

- Three blur sizes only: `--blur-content` 18px, `--blur-float` 28px,
  `--blur-control` 14px. They never change, so no blur animates. The lens uses
  8px, under the 1.25rem animated-blur budget from the `animate` skill.
- Card and tile lift is `transform` plus a shadow change on a fine pointer. Tab
  icons, labels and the lens move on the compositor.
- Tab widths are equal, so the capsule needs no measurement, no `ResizeObserver`
  and no re-render on resize.
- Transitions list exact properties. There is no `transition: all`.

## Theme

The material reads from the tokens in `src/app/globals.css`. Change the material
there, not in components.
