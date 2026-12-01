import { describe, expect, it } from 'vitest'
import { isSourceFile, stripSourceComments, walkSource } from '../../../scripts/source/walk'
import { srcDir, srcRelative } from '../helpers/walk-source'

// Resting-fade boundary (CONVENTIONS §5.14).
//
// An element that rests in view does not fade its opacity. WebKit draws an
// element on a layer of its own while its opacity transitions, and it can snap
// that layer to a different device pixel. Thus the element moves during the
// fade and moves back at its end. A state change on a resting element takes
// effect at once. A part that eases in or out can fade.
//
// The scan finds each opacity transition in the source of `ui`:
// `transition-opacity`, `transition-all`, a `transition-[…]` list that names
// `opacity`, and a read of `ugoki.css.opacity`. A file with one is the home of
// the fragment, or a file in EASES. The scan cannot tell a resting part from a
// part that eases in or out, so each file in EASES gives the part that fades
// and why it is not at rest. A resting part eases its color with
// `ugoki.css.color`, or changes at once.
//
// The bare `transition` utility also moves the opacity. The scan does not read
// it, because the word is also the name of a prop and of a binding.

const OPACITY_TRANSITION =
	/(?<![\w-])(?:[^\s'"`]*:)?transition-(?:all|opacity|\[[^\]\s]*\bopacity\b[^\]\s]*\])(?![\w-])|\bcss\.opacity\b/

/** The home of the `ugoki.css.opacity` fragment. */
const HOME = 'recipes/kiso/ugoki/css.ts'

/** The files whose opacity transition is on a part that eases in or out. */
const EASES: Record<string, string> = {
	'modules/chart/engine/chart-header.tsx':
		'the header veil is hidden at rest and shows on a hover or a focus of the chart',
	'recipes/kata/dashboard.ts':
		'the bar of a resize edge is hidden at rest and shows on a hover, a focus, or a drag',
	'recipes/kata/icon-button.ts':
		'the two icons of a state swap: one comes in as the other goes out, with a scale',
	'recipes/kata/query-builder.ts':
		'the AND/OR separator leaves at once on a drag and comes in again on the drop',
	'docs/app/index-rail/rail-bubble.tsx':
		'the rail bubble is hidden at rest and shows with a scale on a hover',
}

describe('resting-fade boundary', () => {
	const fading = new Set<string>()

	walkSource(
		srcDir,
		(path, source) => {
			if (OPACITY_TRANSITION.test(stripSourceComments(source))) fading.add(srcRelative(path))
		},
		undefined,
		isSourceFile,
	)

	it('fades the opacity only on a part that eases in or out', () => {
		const unlisted = [...fading].filter((file) => file !== HOME && !(file in EASES))

		expect(
			unlisted,
			`files with an opacity transition that no list gives (change the state at once, or add the file to EASES with the part that eases in or out):\n  ${unlisted.join('\n  ')}`,
		).toEqual([])
	})

	it('lists no file that has no opacity transition', () => {
		const stale = [HOME, ...Object.keys(EASES)].filter((file) => !fading.has(file))

		expect(
			stale,
			`listed files with no opacity transition (remove the entry):\n  ${stale.join('\n  ')}`,
		).toEqual([])
	})
})
