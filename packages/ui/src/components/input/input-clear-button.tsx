'use client'

import { X } from 'lucide-react'
import type { MouseEventHandler, Ref } from 'react'
import { cn } from '../../core/cn'
import { useIntl } from '../../primitives/intl/context'
import { intlMessages } from '../../primitives/intl/intl-messages'
import { lockedProps } from '../button/button-constants'
import { IconButton } from '../icon-button'

type InputClearButtonProps = {
	/** The accessible name, such as "Clear search". */
	label: string
	onClick: MouseEventHandler<HTMLButtonElement>
	/**
	 * A text field passes `preventDefault` here, so that focus stays in the
	 * field. A trigger passes `stopPropagation`, so that the press does not open
	 * its surface.
	 */
	onMouseDown?: MouseEventHandler<HTMLButtonElement>
	disabled?: boolean
	/** Makes the button inert and keeps its focus, as {@link lockedProps} do. */
	locked?: boolean
	ref?: Ref<HTMLButtonElement>
	/** Classes that the field adds, such as the rule that hides the button while the field is empty. */
	className?: string
}

/**
 * The clear button that a field puts in its suffix: a bare button with an X
 * icon. The suffix slot turns off pointer events, and this button turns them on
 * again.
 *
 * @internal
 */
export function InputClearButton({
	label,
	onClick,
	onMouseDown,
	disabled,
	locked,
	ref,
	className,
}: InputClearButtonProps) {
	return (
		<IconButton
			ref={ref}
			className={cn('pointer-events-auto', className)}
			aria-label={label}
			icon={X}
			disabled={disabled}
			onMouseDown={onMouseDown}
			onClick={onClick}
			{...(locked && lockedProps)}
		/>
	)
}

/**
 * The clear button of a picker trigger. Its name is `label`, by default
 * "Clear selection" in the language of the reader. The press stops at the button, so it does not open the surface
 * of the trigger.
 *
 * @remarks
 * `onClear` empties the value and moves the focus. The button unmounts with the
 * value that it clears, so without a move the focus falls to the body (WCAG
 * 2.4.3).
 *
 * @internal
 */
export function SelectionClearButton({ label, onClear }: { label?: string; onClear: () => void }) {
	const intl = useIntl()

	return (
		<InputClearButton
			label={label ?? intl.formatMessage(intlMessages.clearSelection)}
			onMouseDown={(event) => event.stopPropagation()}
			onClick={(event) => {
				event.stopPropagation()

				onClear()
			}}
		/>
	)
}
