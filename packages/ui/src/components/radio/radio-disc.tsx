'use client'

import { Mark, MarkScope } from '../../primitives/mark'
import { useRadioGroup } from './context'

/** Props for {@link RadioDisc}. @internal */
export type RadioDiscProps = {
	/** Whether the radio is checked. Only a checked radio paints the disc. */
	checked: boolean
	/** The classes of the disc, from the `disc` slot of the Radio kata. */
	className: string
}

/**
 * The disc of a checked radio: a `Mark`, so it travels from the radio that a
 * press or a key clears to the radio that it checks. The {@link RadioGroup}
 * is the scope of the marks of its radios. A radio outside a group opens a
 * scope of its own, so its disc never travels from a mark of a different
 * group.
 *
 * @internal
 */
export function RadioDisc({ checked, className }: RadioDiscProps) {
	const { scoped } = useRadioGroup()

	const disc = checked && <Mark data-slot="radio-disc" aria-hidden="true" className={className} />

	return scoped ? disc : <MarkScope>{disc}</MarkScope>
}
