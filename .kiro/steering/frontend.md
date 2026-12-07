---
inclusion: always
---

# Frontend style: minimalist sizes

Apply these to all UI work in VoxelMarket. Prefer small, quiet, compact interfaces with plenty of whitespace around few elements.

## Typography
- Base body text: 14px (`text-sm`). Secondary and meta text: 12px (`text-xs`).
- Headings stay small: page title 20px, section title 16px, card title 14px. No heading above 24px, including on landing pages.
- Weights: 400 for body, 500 for labels and headings. Avoid 700 and above.
- Line height 1.4 to 1.5 for body, 1.25 for headings.

## Spacing and layout
- Use a 4px spacing scale. Common gaps: 8px, 12px, 16px. Section spacing up to 32px.
- Page content max width: 1120px. Prose max width: 640px.
- Card padding: 12px. Dense lists and tables: 8px row padding.
- Grids of asset cards: minimum card width 180px.

## Components
- Buttons and inputs: height 32px by default, 28px for compact and 36px at most. Horizontal padding 12px.
- Icons: 16px by default, 14px inside buttons and inputs, 20px at most.
- Border radius: 6px for controls, 8px for cards. No pill shapes except tags.
- Borders: 1px, low-contrast. Shadows: none by default, one subtle shadow for overlays.
- Avatars: 24px in lists, 32px in headers.
- Modals and popovers: max width 420px.

## Look
- Neutral palette with one accent color. Use color only for primary actions, status and focus.
- Keep the 3D viewer as the visual focus. Surrounding chrome (toolbars, panels) stays thin: toolbar height 40px, side panel width 240px.
- Motion: short (150ms) and only for state changes. Respect `prefers-reduced-motion`.

## Rules
- Use `rem` or Tailwind scale values, not arbitrary pixel values, so sizes follow user font settings.
- Do not add large hero sections, oversized buttons, or decorative elements unless asked.
- Keep touch targets at least 32px on desktop and 44px on touch layouts, even when the visible element is smaller (pad the hit area).
