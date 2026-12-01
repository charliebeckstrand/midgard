'use client'

import { ChevronsUpDown } from 'lucide-react'
import { noop } from '../../utilities/noop'
import { Icon } from '../icon'

/**
 * Puts a native `mousedown` listener on the toggle. The listener does nothing.
 * The suffix slot toggles the menu through React, and React listens at the
 * root and not on the element. A browser on a touch screen moves a tap to the
 * nearest element that takes a press, and it finds such an element by a
 * native listener. Without a listener on the toggle, a tap on the chevron or
 * at its start moves to the input beside it, and the menu does not toggle.
 */
function takePress(node: HTMLSpanElement) {
	node.addEventListener('mousedown', noop)

	return () => node.removeEventListener('mousedown', noop)
}

/**
 * The default chevron of the combobox suffix. It is a client part, because
 * its ref puts a native listener on the element. Its box and its `::before` give
 * it a press area of one width on each side (the `toggle` slot of the
 * combobox kata). The press goes up to the suffix slot, which toggles the menu.
 *
 * @internal
 */
export function ComboboxToggle({ className }: { className: string }) {
	return (
		<span ref={takePress} data-slot="combobox-toggle" className={className}>
			<Icon icon={ChevronsUpDown} />
		</span>
	)
}
