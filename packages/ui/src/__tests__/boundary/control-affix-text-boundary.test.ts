import { describe, expect, it } from 'vitest'
import { stripSourceComments, walkSource } from '../../../scripts/source/walk'
import { srcDir, srcRelative } from '../helpers/walk-source'

// Control-affix-text boundary.
//
// Focus mode does not read the frame around a control, so plain text in an
// affix slot also describes the control. The rule has one home,
// `useControlAffixText` in `components/control/use-control-affix-text.tsx`.
// Before, only Input followed it, and Combobox, Listbox, and DatePicker did
// not.
//
// So each file that renders a frame with affix slots (`InputFrame` or
// `SelectTrigger`) calls the hook. A file whose affixes take no content of a
// caller is on the list below with the reason.

/** Files that render a frame with affix slots and do not call the hook, each with the reason. */
const KEPT: Record<string, string> = {
	'components/file-upload/file-upload-input.tsx':
		'the frame has no prefix, and its suffix is the browse button of the input',
}

/** A JSX element of a frame with affix slots. */
const FRAME = /<(?:InputFrame|SelectTrigger)\b/

/** Every source file that renders a frame with affix slots and does not call the hook. */
function framesWithoutHook(): Set<string> {
	const files = new Set<string>()

	walkSource(srcDir, (path, source) => {
		if (!/\.tsx$/.test(path) || path.includes('__tests__')) return

		const code = stripSourceComments(source)

		if (FRAME.test(code) && !code.includes('useControlAffixText(')) files.add(srcRelative(path))
	})

	return files
}

describe('control-affix-text boundary', () => {
	it('describes each control by the plain text of its affixes', () => {
		const violations = [...framesWithoutHook()].filter((rel) => !(rel in KEPT))

		expect(
			violations,
			`files that render affix slots and do not describe the control by their text (call \`useControlAffixText\` from \`components/control/use-control-affix-text\`, or list the file in KEPT with the reason):\n  ${violations.join('\n  ')}`,
		).toEqual([])
	})

	it('lists only files that still render a frame without the hook', () => {
		const files = framesWithoutHook()

		const stale = Object.keys(KEPT).filter((rel) => !files.has(rel))

		expect(stale, `KEPT entries that no longer apply:\n  ${stale.join('\n  ')}`).toEqual([])
	})
})
