// @vitest-environment node
import { basename, join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { isSourceFile, stripSourceComments, walkSource } from '../../../scripts/source/walk'
import { srcDir, srcRelative } from '../helpers/walk-source'

// An example shows one case, and holds no control whose only job is to drive
// the demo (CONVENTIONS.md §13.15). The frame of the example gives the one such
// control that a reader needs: "Reset" or "Replay" in the header of the frame,
// from the `remount` option of the frame (`docs/kit/example/`). The button is
// thus not in the code that "Show code" shows, and each such button looks the
// same.
//
// A "Reset" that is a control of the pattern stays. This list is the one record
// of each such label:
//
//   - The "Reset" item of the zoom menu in the `Keep open` example of `Menu`.
//   - The "Reset" button of the `Build and save` example of `Dashboard`, which
//     puts the board back to its first template and clears the saved board.

const LABELS: Record<string, number> = {
	'docs/pages/components/menu/keep-open.tsx': 1,
	'docs/pages/modules/dashboard/build-and-save.tsx': 1,
}

// The pages and the examples of the docs app.
const PAGES = join(srcDir, 'docs', 'pages')

// A "Reset" or a "Replay" label: JSX text, or a string literal such as a
// `children` value.
const LABEL = />\s*(?:Reset|Replay)\s*<|(['"`])(?:Reset|Replay)\1/g

// An import of the frames of the kit: a module of `kit/example/`, such as
// `kit/example/example.tsx`, or the barrel `kit/index.ts`, which re-exports them.
const FRAME_IMPORT = /from '(?:\.\.\/)+kit\/(?:example\/|index\.ts')/

// The import of a written Animated example, and the frame that shows it.
const ANIMATED_IMPORT = /^import (\w+) from '\.\/animated\.tsx'$/m

/** A page or a tab module, which lists examples in frames. Each other file in `pages` is an example or its data. */
function isPage(file: string): boolean {
	return basename(file) === 'index.tsx'
}

describe('demo remount boundary', () => {
	it('leaves each reset and replay button of an example to its frame', () => {
		const found: Record<string, number> = {}

		walkSource(PAGES, (file, content) => {
			if (!isSourceFile(file) || isPage(file)) return

			const count = stripSourceComments(content).match(LABEL)?.length ?? 0

			if (count > 0) found[srcRelative(file)] = count
		})

		expect(
			found,
			'remove the Reset or Replay control from the example, and give its frame `remount` (CONVENTIONS §13.15). A control of the pattern goes in LABELS with its reason',
		).toEqual(LABELS)
	})

	it('imports no frame of the kit into an example', () => {
		const found: string[] = []

		walkSource(PAGES, (file, content) => {
			if (isSourceFile(file) && !isPage(file) && FRAME_IMPORT.test(content)) {
				found.push(srcRelative(file))
			}
		})

		expect(
			found,
			'an example imports no frame of the kit. Let the page put the example in its frame',
		).toEqual([])
	})

	// An Animated example plays its animation when it mounts, so its frame
	// gives Replay. `ExampleState` with `state="animate"` gives Replay itself.
	it('shows each written Animated example in a replay frame', () => {
		const found: string[] = []

		walkSource(PAGES, (file, content) => {
			if (!isPage(file)) return

			const name = ANIMATED_IMPORT.exec(content)?.[1]

			if (name === undefined) return

			const frame = new RegExp(`<Example\\b[^>]*\\bof=\\{${name}\\}[^>]*>`).exec(content)?.[0]

			if (!frame?.includes('remount="replay"')) found.push(srcRelative(file))
		})

		expect(found, 'show each written Animated example in a frame with remount="replay"').toEqual([])
	})
})
