import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { stripSourceComments, walkSource } from '../../../scripts/source/walk'
import { hannou } from '../../recipes/kiso'
import { srcDir, srcRelative } from '../helpers/walk-source'

// Touch-axis boundary.
//
// A surface that a finger drags along one axis keeps the pan of the other axis
// (`hannou.drag`), so a swipe along that axis scrolls the page from each part of
// the surface. `touch-none` takes each pan, so a swipe that starts on the
// surface scrolls nothing. Only a surface that drags along both axes, or a
// surface that must stop each pan for another reason, takes it.
//
// No file but `recipes/kiso/hannou/cursor.ts` (`grab.default`, for a drag along
// both axes) spells `touch-none`. No file but `recipes/kiso/hannou/drag.ts`
// spells the pan of one axis. The files below are the exceptions, each with its
// reason. A one-axis surface in the list moves to `hannou.drag` in its own
// change, and then leaves the list.
//
// The press of such a surface reads its intent through `createAxisGate`, or
// runs through `useTouchAxis`, so each surface keeps one press rule. The
// element of the surface takes `holdTouchScroll` as its ref, so the page stays
// still while a drag runs.

// Every layer that spells Tailwind classes.
const SCAN_ROOTS = [
	join(srcDir, 'recipes'),
	join(srcDir, 'components'),
	join(srcDir, 'modules'),
	join(srcDir, 'primitives'),
	join(srcDir, 'layouts'),
	join(srcDir, 'hooks'),
	join(srcDir, 'structure'),
	join(srcDir, 'docs'),
].filter((root) => existsSync(root))

/** The files that spell the touch rules of a drag: along both axes, and along one axis. */
const HOMES = new Set(['recipes/kiso/hannou/cursor.ts', 'recipes/kiso/hannou/drag.ts'])

/** A touch rule that takes each pan, or that keeps the pan of one axis only. */
const TOUCH_RULE = /\btouch-(?:none|pan-[xy])\b|touch-action:\s*pan-[xy]/

const EXEMPT: Record<string, string> = {
	'modules/map/map-frame.tsx': 'The map pans and zooms along both axes.',
	'recipes/kata/map.ts': 'The inset map takes a drag along both axes.',
	'recipes/kata/signature-pad.ts': 'A signature is a stroke along both axes.',
	'primitives/overlay/overlay.tsx':
		'Not a drag: a modal overlay stops the pan of the page under it.',
	'recipes/kata/color-panel.ts': 'The area drags along both axes.',
	'recipes/kata/lightbox.ts': 'The stage pans a zoomed photo along both axes.',
	'recipes/kata/dashboard.ts': 'The resize corner of a tile drags along both axes.',
}

/**
 * Each file with a one-axis press, and the files that render the element of its surface. Each of
 * those takes `holdTouchScroll` as its ref.
 */
const PRESS_ELEMENTS: Record<string, string[]> = {
	'components/color/use-color-drag.ts': ['components/color/color-slider.tsx'],
	'components/pdf-viewer/pdf-viewer-rail-handle.tsx': [
		'components/pdf-viewer/pdf-viewer-rail-handle.tsx',
	],
	'components/resizable/use-resizable-panel.ts': ['components/resizable/resizable-handle.tsx'],
	'components/slider/use-slider-press.ts': [
		'components/slider/slider.tsx',
		'components/slider/range/range-slider.tsx',
	],
	'components/textarea/textarea-grip.tsx': ['components/textarea/textarea-grip.tsx'],
	'docs/app/index-rail/use-rail-gesture.ts': ['docs/app/index-rail/index-rail.tsx'],
	'hooks/use-panel-resize.ts': [
		'primitives/panel/panel-handle.tsx',
		'docs/kit/example/example.tsx',
	],
	'modules/chart/engine/chart-legend/range-legend.tsx': [
		'modules/chart/engine/chart-legend/range-legend.tsx',
	],
	'modules/dashboard/use-dashboard-resize.ts': ['modules/dashboard/dashboard-resize-handle.tsx'],
	'modules/grid/grid-column-resize-handle.tsx': ['modules/grid/grid-column-resize-handle.tsx'],
}

/** A one-axis press whose element does not hold the page, with the reason. */
const HOLD_EXEMPT: Record<string, string> = {
	'components/lightbox/use-lightbox-track.ts':
		'The Lightbox is a modal overlay, and no page scrolls under it.',
	'components/lightbox/use-lightbox-scrub.ts':
		'The Lightbox is a modal overlay, and no page scrolls under it.',
}

describe('touch-axis boundary', () => {
	it('spells the touch rules of a drag only in hannou, or in a listed file', () => {
		const found = new Set<string>()

		for (const root of SCAN_ROOTS) {
			walkSource(root, (path, source) => {
				if (!/\.(?:tsx?|mts|cts)$/.test(path)) return

				const rel = srcRelative(path)

				if (HOMES.has(rel)) return

				// Prose that names the class is not a use of it.
				if (TOUCH_RULE.test(stripSourceComments(source))) found.add(rel)
			})
		}

		const violations = [...found].filter((rel) => !(rel in EXEMPT))

		expect(
			violations,
			`files spelling a touch rule (a one-axis drag spreads \`hannou.drag\`, a two-axis drag \`hannou.grab.default\`):\n  ${violations.join('\n  ')}`,
		).toEqual([])

		const stale = Object.keys(EXEMPT).filter((rel) => !found.has(rel))

		expect(
			stale,
			`exemptions that spell no touch rule now (remove them):\n  ${stale.join('\n  ')}`,
		).toEqual([])
	})

	it('reads the intent of a press only through createAxisGate or useTouchAxis', () => {
		const found: string[] = []

		for (const root of SCAN_ROOTS) {
			walkSource(root, (path, source) => {
				if (!/\.(?:tsx?|mts|cts)$/.test(path)) return

				const rel = srcRelative(path)

				if (rel === 'primitives/touch/touch-axis-intent.ts') return

				// A surface that reads `axisIntent` writes its own press rule. The
				// name also finds an import under another name.
				if (/\baxisIntent\b/.test(stripSourceComments(source))) found.push(rel)
			})
		}

		expect(
			found,
			`files that read axisIntent (a press reads its intent through \`createAxisGate\` or \`useTouchAxis\`):\n  ${found.join('\n  ')}`,
		).toEqual([])
	})

	it('gives each one-axis press an element that holds the page during its drag', () => {
		const presses = new Set<string>()

		const holds = new Set<string>()

		for (const root of SCAN_ROOTS) {
			walkSource(root, (path, source) => {
				if (!/\.(?:tsx?|mts|cts)$/.test(path)) return

				const rel = srcRelative(path)

				if (rel.startsWith('primitives/touch/')) return

				const code = stripSourceComments(source)

				if (/\b(?:createAxisGate|useTouchAxis)\(/.test(code)) presses.add(rel)

				if (/\bholdTouchScroll\b/.test(code)) holds.add(rel)
			})
		}

		const unlisted = [...presses].filter((rel) => !(rel in PRESS_ELEMENTS || rel in HOLD_EXEMPT))

		expect(
			unlisted,
			`files with a one-axis press that are not in PRESS_ELEMENTS (list the files that render its element, which take \`holdTouchScroll\` as their ref):\n  ${unlisted.join('\n  ')}`,
		).toEqual([])

		const missing = Object.values(PRESS_ELEMENTS)
			.flat()
			.filter((rel) => !holds.has(rel))

		expect(
			missing,
			`element files that do not take \`holdTouchScroll\`:\n  ${missing.join('\n  ')}`,
		).toEqual([])

		const stale = [...Object.keys(PRESS_ELEMENTS), ...Object.keys(HOLD_EXEMPT)].filter(
			(rel) => !presses.has(rel),
		)

		expect(
			stale,
			`entries with no one-axis press now (remove them):\n  ${stale.join('\n  ')}`,
		).toEqual([])
	})

	it('keeps the pan of the other axis and the pinch zoom in hannou.drag', () => {
		expect(hannou.drag.horizontal).toEqual(['touch-pan-y', 'touch-pinch-zoom'])

		expect(hannou.drag.vertical).toEqual(['touch-pan-x', 'touch-pinch-zoom'])

		expect(hannou.drag.standing).toEqual({
			sm: [...hannou.drag.horizontal, '@sm:[touch-action:pan-x_pinch-zoom]'],
			lg: [...hannou.drag.horizontal, '@lg:[touch-action:pan-x_pinch-zoom]'],
		})
	})
})
