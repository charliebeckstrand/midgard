// `matchMedia`, `ResizeObserver`, `scrollIntoView`, `window.scrollBy`, and
// canvas `getContext` are stubbed globally in `setup/jsdom-stubs.ts`;
// `stubMatchMedia` is importable for a per-test predicate.
//
// The browser suites also import this barrel, so it stays free of node-only
// modules; the boundary tests import `walk-source` (node:fs) directly.
export { act, createEvent, fireEvent, screen, waitFor, within } from '@testing-library/react'
export { noop } from '../../utilities/noop'
export { applyChanges } from './apply-changes'
export { ariaTarget, ariaTargets } from './aria-references'
export { attach } from './attach'
export { clearCookies } from './clear-cookies'
export { deferred } from './deferred'
export { readDensityStep } from './density-step'
export { frame, frames, tick } from './frames'
export { gridCells } from './grid-cells'
export { sampleDrift, watchReveals, windowBody } from './grid-window'
export { type HeldPointer, holdPointer } from './hold-pointer'
// `axe`/`axePage` are intentionally not re-exported here: this barrel is imported
// by most test files, and a re-export evaluates ./axe in every one of them,
// loading axe-core suite-wide. The a11y suites import them directly from './axe'.
export { FIRST_WRITE_MS, expectAnnouncement, flushAnnouncer, liveRegion } from './live-region'
export { makeCanvasContext } from './make-canvas-context'
export { makeChangeEvent, makeFocusEvent, makeKeyEvent, makePointerEvent } from './make-event'
export { makeFileList } from './make-file-list'
export { allRegions, firstRegion, layerScale, tableRows } from './map-queries'
export { mockDomGeometry } from './mock-dom-geometry'
export { mouseClick } from './mouse-click'
export { nonEmpty } from './non-empty'
export { optionByKey, optionKey } from './option-key'
export { present } from './present'
export { renderUI } from './render-ui'
export { settled } from './settled'
export { setupUser } from './setup-user'
export { allBySlot, bySlot, getAllSlots, getSlot } from './slot-queries'
export { stubClipboard } from './stub-clipboard'
export { stubMatchMedia } from './stub-match-media'
export { touchMoveCanceled } from './touch-move'
export { unmountAtCleanup } from './unmount-at-cleanup'
