'use client'

import type { ReactNode } from 'react'
import { useId } from 'react'
import { ariaAttr } from '../../core/aria-attr'
import { useAriaIds } from '../../hooks/use-aria-ids'
import { useControlProps } from '../control/use-control-props'

/**
 * The text that a field puts in one affix slot to tell about its value, such
 * as a currency symbol or a card brand. Focus mode does not read text in an
 * affix, so the text also describes the input.
 *
 * A disabled input dims its frame, the text included. The text then takes
 * `aria-disabled`, so AT reads it as part of an inactive control. WCAG 1.4.3
 * exempts that text from the contrast minimum, and axe reads the state from
 * it. The state resolves as the input resolves it, so a disabled `Control` or
 * `Fieldset` counts.
 *
 * @param text - The text to show. `undefined` shows nothing.
 * @param slot - The affix that the caller gives for the same slot. Any value
 * other than `undefined`, `null` included, replaces the text.
 * @param describedBy - The `aria-describedby` of the caller.
 * @param disabled - The `disabled` prop of the input.
 * @returns The `node` for the slot, and the `describedBy` that adds the id of
 * the text while the text shows.
 * @internal
 */
export function useInputAffixText(
	text: string | undefined,
	slot: ReactNode,
	describedBy: string | undefined,
	disabled: boolean | undefined,
) {
	const id = useId()

	const inactive = useControlProps({ disabled }).disabled

	const shows = slot === undefined && text !== undefined

	return {
		node: shows ? (
			<span id={id} aria-disabled={ariaAttr(inactive)}>
				{text}
			</span>
		) : (
			slot
		),
		describedBy: useAriaIds(shows && id, describedBy),
	}
}
