---
paths:
  - "packages/ui/src/__tests__/browser/**"
  - "packages/ui/vitest.browser*.{ts,mts}"
  - "packages/ui/src/__tests__/boundary/test-isolation-boundary.test.ts"
---

## 10. Testing: browser suite

§10.5 continues here for the browser suite.

When the subject is a coarse pointer, the test goes in `browser/coarse/`, the `coarse` instance.
Its page has a touch screen, so the real `pointer-coarse:` rules apply.
Do not copy a coarse rule or set the floor with a stylesheet in another instance.

A browser test whose subject is the result for a reader who asks for reduced motion goes in `browser/reduced-motion/`, the `reduced-motion` instance, which `test:reduced-motion` runs.
Its page asks for reduced motion, and Motion is real.
Thus the hooks, the `motion-reduce:` and `motion-safe:` rules of the CSS, and Motion all read the platform setting.
Do not stub `matchMedia` with the reduced-motion query in a browser test: the stub reaches only the hooks.
A case of the Motion setting of `AppearanceProvider` stays in its instance and adds the root class with `holdRootClass`.

10.6 A browser test starts at the viewport that `vitest.browser.config.ts` declares.
Vitest resets the page to it before each file, so a file inherits no size from the file before it.
A file whose geometry needs another size states it once, as `beforeAll(() => page.viewport(w, h))`.
`test-isolation-boundary.test.ts` holds that placement.
A call inside an `it` reaches the later cases of the file, and nothing restores the size there.
