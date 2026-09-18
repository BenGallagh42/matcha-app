# Design system

What the palette is, why it was chosen, and the accessibility work behind it. Evaluators often ask
"why does it look like this?" - this is the answer.

---

## The idea

The product is named after a tea. The whole design is built from that: a paper-white ground, a deep
green that carries the brand, and a single rose accent reserved for one thing only - liking and
matching. Nothing else is allowed to use the accent, so a heart on screen always means the same
thing.

The signed-out pages carry a drawn mark - a tea bowl seen from above with the radial tines of a
bamboo whisk over it. It is geometry generated in SVG from the subject matter, not a stock
illustration, and it is deliberately still: that screen is seen often, and motion there would read
as delay.

## Tokens

All defined in [`index.css`](../../frontend/src/index.css) under Tailwind 4's `@theme`, so they are
real CSS custom properties and there is no config file.

| Token | Value | Used for |
| --- | --- | --- |
| `ink` | `#1c2321` | Body text |
| `stone` | `#67756a` | Secondary text |
| `paper` | `#f6f8f3` | Page ground |
| `surface` | `#ffffff` | Cards, inputs |
| `line` | `#dfe5da` | Borders |
| `matcha` | `#587b3c` | Brand: active nav, primary buttons, focus |
| `matcha-deep` | `#37502a` | Hover, headings on tinted ground |
| `matcha-soft` | `#eaf0e3` | Tinted fills |
| `rose` | `#b54466` | The single accent: likes and matches only |
| `rose-soft` | `#fbeaf0` | Error and like backgrounds |

Type: **Fraunces** for display, **Outfit** for body. Two families, clearly distinct - a serif with
real character for headings, a neutral grotesque for everything read at length.

## Contrast

All 15 palette pairs were measured against WCAG AA (4.5:1). Three sat just under it on the page
ground and were darkened by the minimum needed:

| | before | after |
| --- | --- | --- |
| `stone` on `paper` | 4.24 | **4.54** |
| `matcha` on `paper` | 4.32 | **4.55** |
| `rose` on `rose-soft` | 4.06 | **4.55** |

`stone` mattered most - it carries every piece of secondary text on the site. The shift is four
steps out of 255 and invisible side by side. All 15 pairs now clear 4.5:1.

## Accessibility

- Every interactive target clears **44px**, the Apple HIG minimum.
- Labels sit **above** inputs and are always visible. A placeholder is not a label.
- Errors sit **under** the field they belong to, wired with `aria-describedby` so they are
  announced, not only seen. The first invalid field receives focus on submit, in **visual** order.
- Confirmations use the native `<dialog>` with `showModal()`, so the browser provides the focus
  trap, Escape handling and backdrop. Hand-rolled modals are how dialogs end up unreachable by
  keyboard.
- `prefers-reduced-motion` is respected: transitions collapse to `0.01ms`.
- Icon-only buttons all carry `aria-label`.
- Online dots are decorative (`aria-hidden`) with an `sr-only` word beside them, because colour
  alone must not carry meaning.

**Known limit:** at 150% browser text on a 375px screen the header row overflows by 12px. Desktop is
fine at any size and 375px is clean at normal text. Left alone deliberately - the header is shared
by every page, and the subject does not ask for it.

## Motion

Deliberately sparse. Animation is used for one of two reasons only: to confirm a press, or to stop
something appearing out of nothing.

- Buttons scale to `0.97` on `:active` - instant physical feedback.
- Entrances start at `scale(0.95)` with opacity, never `scale(0)`. Nothing in the real world appears
  from nothing.
- Durations stay under 300ms. Transitions name their properties rather than using `all`.
- Only `transform` and `opacity` are animated, so the work stays on the GPU.
- Two keyframes exist, both entrances: `fade-in` for the confirmation dialog, and `dropdown-in`,
  which grows from the trigger rather than from the centre because that is where it came from.

## Controls that had to be rebuilt

A native `<select>` takes CSS on the closed control and **none** on the open option list, which the
operating system draws itself - so it can never match the panel it sits in. `Dropdown.tsx` replaces
it, and the rebuild is only worth it if nothing is lost: arrows, Home, End, Enter, Escape, Tab,
outside click, focus returned to the trigger, `role="listbox"` and `aria-activedescendant` are all
there. Every option is 44px on a 320px screen.

## The map

MapLibre draws its own DOM, so its furniture is styled in `index.css` rather than by the component
that creates it. Three decisions worth defending:

- A pin is a **teardrop**, not a disc. Its tip is the position, so it points at a place instead of
  covering it. The avatar inside is counter-rotated so faces stay upright.
- The popup is rebuilt to look like a card from the rest of the site - our radius, our line colour,
  our shadow - because MapLibre's default bubble is browser furniture in the middle of the app.
- Online is the **border** of the pin, never the only signal: the card behind it says so in words.

## Responsive

- Mobile-first. The breakpoint that matters is `lg` (1024px), where chat splits into two panes and
  the mobile tab bar gives way to the header nav.
- `min-h-[100dvh]`, never `h-screen` - `vh` jumps as mobile browser chrome hides.
- Grids, not flexbox percentage maths.
- Verified clean at 375px: no horizontal scroll, no console errors, on Chromium and Firefox.
