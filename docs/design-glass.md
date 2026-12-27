# Glass design in EduMan

EduMan uses one glass material. It follows Apple's Liquid Glass rules, with the
web translation from three sources:

- `alexburlis/glassyui` — the material recipe: a backdrop blur with saturation,
  a lit rim, a top sheen, and a translucent tint.
- `dickwu/apple-design-skill` (`references/hig/liquid-glass.md`) — where glass
  belongs, which variant to use, and the accessibility states.
- `emilkowalski/skills` — motion and performance rules.

## Two layers

Apple puts glass on the functional layer only. EduMan keeps that split:

| Layer | What it holds | Material |
| --- | --- | --- |
| Functional | Bottom pill nav, header, sidebar, sheets, menus, dialogs, AI panel, buttons, fields | `.glass`, `.glass-strong`, `.glass-control` |
| Content | Cards, tables, list rows | `.card`, `.table-wrap` — one light frost, no lens |

Glass on content is limited to one faint frost, so cards stay readable. The
strong glass sits only on things that float above the page.

## Rules we apply

1. Restraint. One strong glass surface per floating group. No glass on glass:
   a `.table-wrap` inside a `.card` drops its own blur.
2. One selected tab gets the tint. The other tabs stay monochrome.
3. Small parts do not blur. Badges and table headers use a tint and a lit edge,
   because a blur on a 24 px box costs paint and shows nothing.
4. Accessibility. Reduce Transparency turns the glass into the flat canvas,
   Increase Contrast adds a solid edge, and Reduce Motion stops the capsule
   glide. A browser without `backdrop-filter` gets the flat canvas.
5. Scroll edge. The phone pill floats over the page with a safe-area offset, so
   content passes under it. The main area keeps `pb-28` on small screens.

## Speed

- Three blur sizes only: `--blur-content` 18px, `--blur-float` 24px,
  `--blur-control` 14px. They never change, so no blur animates.
- The selected-tab capsule moves with `transform: translate3d`, not `left` and
  `width`. Its travel happens on the compositor.
- Tab widths are equal, so the capsule needs no measurement, no `ResizeObserver`
  and no re-render on resize.
- Transitions list exact properties. There is no `transition: all`.
- Full-screen overlay blurs were removed from the AI panel.

## No gradients, and no pixels

Every surface is one flat translucent tone: `--glass-bg`, `--card-bg`,
`--bottom-nav-bg`, `--nav-capsule-bg`, `--btn-bg`. The coloured background
wash, the sheen, the brand panel, the primary button, the avatars and the
progress bar used to be gradients. They are now solid colours.

All sizes are in `rem`. Borders, blurs and shadows were converted from pixels.
One exception: `src/lib/email.ts` keeps pixels, because email clients ignore
`rem`.

## The liquid lens

The selected tab is a real object, not a moving highlight:

- `pointerdown` starts the track phase. The lens follows the finger 1:1 with no
  transition, and stretches along the drag, then squashes as it settles.
- Moving past a tab lifts that icon (`.is-near`), as if the glass bends light.
- It rubber-bands at the two ends instead of stopping dead.
- On release a spring, seeded with the finger's speed, carries it to the nearest
  tab, and the route changes. A tap is left to the link.
- All of it is `transform` only: `translate3d` plus `scale`. No layout, no
  React render per move, no keyframes.
- `prefers-reduced-motion` jumps straight to the tab.

## Theme

The material reads from `--glass-*` and `--nav-capsule-*` tokens in
`src/app/globals.css`. Change the material there, not in components.
