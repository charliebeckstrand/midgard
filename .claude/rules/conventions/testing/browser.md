---
paths:
  - "packages/ui/src/__tests__/browser/**"
  - "packages/ui/vitest.browser*.{ts,mts}"
  - "packages/ui/src/__tests__/boundary/test-isolation-boundary.test.ts"
---

## 10. Testing: browser suite

§10.5 continues here for the browser suite.
A test whose subject is a coarse pointer goes in `browser/coarse/`, and a test whose subject is reduced motion goes in `browser/reduced-motion/`.
Do not stub `matchMedia` or copy a coarse rule to fake either one in another instance.

10.6 A browser test starts at the viewport of `vitest.browser.config.ts`.
A file that needs another size sets it once, in `beforeAll` (`test-isolation-boundary.test.ts`).
