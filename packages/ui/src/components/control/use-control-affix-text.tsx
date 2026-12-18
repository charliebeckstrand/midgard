'use client'

import type { ReactNode } from 'react'
import { useId } from 'react'
import { ariaAttr } from '../../core/aria-attr'
import { useAriaIds } from '../../hooks/use-aria-ids'
import { hasContent } from '../../utilities/children'

/**
 * Plain text in one affix slot of a framed control, such as a unit, a domain,
 * a currency symbol, or a card brand. The control is the element that takes
 * the focus: the input of an Input or a Combobox, or the button of a Listbox
 * or a picker. Focus mode does not read text in an affix, so the text also
 * describes the control. An element, such as an icon, stays as it is: its
 * caller names it.
 *
 * A disabled control dims its frame, the text included. The text then takes
 * `aria-disabled`, so AT reads it as part of an inactive control. WCAG 1.4.3
 * exempts that text from the contrast minimum, and axe reads the state from
 * it. The caller passes the state that it resolved for the control, so a
 * disabled `Control` or `Fieldset` counts.
 *
 * @param affix - The content of the slot. A string or a number that
 * {@link hasContent} accepts is text.
 * @param describedBy - The `aria-describedby` of the caller.
 * @param disabled - The resolved disabled state of the control.
 * @returns The `node` for the slot, and the `describedBy` that adds the id of
 * the text while the slot holds text.
 * @internal
 */
export function useControlAffixText(
	affix: ReactNode,
	describedBy: string | undefined,
	disabled: boolean | undefined,
) {
	const id = useId()

	const text = (typeof affix === 'string' || typeof affix === 'number') && hasContent(affix)

	return {
		node: text ? (
			<span id={id} aria-disabled={ariaAttr(disabled)}>
				{affix}
			</span>
		) : (
			affix
		),
		describedBy: useAriaIds(text && id, describedBy),
	}
}
