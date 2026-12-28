---
paths:
  - "apps/*/{app,src}/**"
  - "packages/shared/src/**"
  - "packages/ui/src/docs/**"
---

## 5. Styling: apps, `shared`, and the docs app

5.4 An app renders a link with `Link` from `ui/link`, not `next/link`, and an image with `next/image`, not `<img>` (`noRestrictedImports`, `noImgElement`).

5.6 An app, the docs app, and `shared` write no `gap-*` or `space-*` class.
A layout with a gap is a structure unit, whose `gap` prop steps with density (`app-gap-boundary.test.ts`).

5.7 In Places, an icon-only button takes `variant="bare"`, or `variant="flush"` at the end of a row (`require-bare-icon-button`).

5.12 In an app and in `shared`, muted text is `<Text tone="muted">`, and no text is fainter than the muted rung.
The neutral palette is zinc (`no-faint-text-color`).
