import { describe, expect, it } from 'vitest'
import { isSourceFile, stripSourceComments, walkSource } from '../../../scripts/source/walk'
import { srcDir, srcRelative } from '../helpers/walk-source'

// Roving-root boundary.
//
// A roving container carries one mark, `ROVING_ROOT` in
// `hooks/a11y/roving-root.ts`. Two rules read it: a roving container leaves
// the keys of a nearer one to it, and the focus ring travels only for a move
// in one roving container (`rovesBetween`). `useA11yRoving` puts the mark on
// its container, and a part that moves the focus with keys of its own spreads
// `rovingRootProps`.
//
// So no other source file spells the attribute. A part that wrote it by hand
// would drift from the two rules if the mark changed.

/** The one file that owns the mark. */
const HOME = 'hooks/a11y/roving-root.ts'

/** Every source file, the docs site included, that spells the mark in code. */
function markFiles(): string[] {
	const files: string[] = []

	walkSource(
		srcDir,
		(path, source) => {
			const rel = srcRelative(path)

			if (rel === HOME) return

			// Prose that names the mark is not a use of it.
			if (stripSourceComments(source).includes('data-roving-root')) files.push(rel)
		},
		undefined,
		isSourceFile,
	)

	return files
}

describe('roving-root boundary', () => {
	it('spells the mark of a roving container in its home only', () => {
		const files = markFiles()

		expect(
			files,
			`files that spell \`data-roving-root\` (use \`useA11yRoving\` or spread \`rovingRootProps\` from \`${HOME}\`):\n  ${files.join('\n  ')}`,
		).toEqual([])
	})
})
