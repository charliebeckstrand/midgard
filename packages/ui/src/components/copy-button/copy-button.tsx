'use client'

import type { LucideIcon } from 'lucide-react'
import { Check, Clipboard, X } from 'lucide-react'
import type { ComponentProps, ReactElement } from 'react'
import { useState } from 'react'
import { composeEventHandlers } from '../../core/compose-event-handlers'
import { dataAttr } from '../../core/data-attr'
import { Glyph } from '../../primitives/glyph/glyph'
import { useIntl } from '../../primitives/intl/context'
import type { ButtonVariants } from '../../recipes/kata/button'
import { Button } from '../button'
import { IconButtonSwap } from '../icon-button/icon-button-swap'
import type { TooltipProp } from '../tooltip/tooltip-prop'
import { copyButtonMessages } from './copy-button-messages'
import { useCopyButtonState } from './use-copy-button-state'

/**
 * Props for {@link CopyButton}. Inherits `<button>` attributes except
 * `children`, `type`, and `color`.
 */
export type CopyButtonProps = {
	/**
	 * Text written to the clipboard on activation. A function builds the text
	 * at each activation, for a long text that changes often.
	 */
	text: string | (() => string)
	/**
	 * Rest-state glyph.
	 * @defaultValue a Clipboard icon.
	 */
	icon?: ReactElement
	/** The density step of the button. Omit it to take the step of the nearest density scope. */
	size?: ButtonVariants['size']
	/**
	 * The fill style of the button. A `flush` button takes no room for its
	 * padding, so its icon ends at the edge of the content.
	 * @defaultValue 'bare'
	 */
	variant?: 'bare' | 'flush'
	/**
	 * Milliseconds the copied or the failed state holds before reverting to the rest glyph.
	 *
	 * The state holds for 2^31−1 ms (about 24.8 days) at most. A larger value,
	 * `Infinity` included, clamps to that limit. Each copy reads the value, so a
	 * change while the copied state holds applies to the next copy.
	 * @defaultValue 2000
	 */
	timeout?: number
	/**
	 * Fires when the copied state changes, with the new state: `true` after a
	 * copy, and `false` when the state reverts.
	 *
	 * The transitions end at unmount. A copy that resolves after the unmount does
	 * not call it, and the unmount does not call it with `false`.
	 */
	onCopiedChange?: (copied: boolean) => void
	/**
	 * Fires when the clipboard write rejects, with whatever the platform threw.
	 *
	 * A denied permission, an insecure (`http`) context, and a missing Clipboard
	 * API all land here. The button shows the failed state itself. Use it to
	 * fall back to a selectable text field, or to log the failure.
	 */
	onCopyError?: (error: unknown) => void
	/**
	 * The accessible name of the button before a copy. After a copy, the name
	 * is "Copied", and after a failed copy, "Copy failed".
	 * @defaultValue `'Copy to clipboard'`, in the language of the reader.
	 */
	'aria-label'?: string
} & TooltipProp &
	Omit<ComponentProps<'button'>, 'children' | 'type' | 'color' | 'aria-label'>

/**
 * A button that copies text to the clipboard. It has the look of
 * IconButton. Writes `text`, flips to a green check glyph, and reverts after
 * `timeout`. When the browser refuses the write, it flips to a red X glyph for
 * the same time.
 *
 * @remarks
 * It is an action, not a toggle, so it sets no `aria-pressed`. It stays
 * enabled through the success window, so it keeps the keyboard focus (WCAG
 * 2.4.3). It ignores a second copy during the write or the window. The
 * failed state takes a new copy, so the reader can try again. The accessible
 * name becomes "Copied" or "Copy failed" while flipped, otherwise the caller's
 * `aria-label` or "Copy to clipboard". The button has `data-copied` only
 * while the copied state holds, and `data-failed` only while the failed state
 * holds. Thus a style can select each state (`data-copied:` or
 * `data-failed:`). A consumer cannot override the attributes.
 *
 * `tooltip` adds a tooltip, as on `Button`. A tooltip of `true` shows the
 * accessible name, so it shows "Copied" or "Copy failed" while that state holds. Other
 * content does not change with the state.
 *
 * A consumer `onClick` runs before the copy. Its `preventDefault()` does not
 * cancel the copy, because the copy is the activation of the button.
 *
 * @see {@link useCopyButtonState} for the clipboard write and revert timing.
 * @see {@link IconButton} for the icon control that it looks like.
 */
export function CopyButton({
	text,
	icon,
	size,
	variant = 'bare',
	timeout = 2000,
	className,
	disabled,
	onClick,
	onCopiedChange,
	onCopyError,
	'aria-label': ariaLabel,
	...props
}: CopyButtonProps) {
	const intl = useIntl()

	const { copied, failed, copy } = useCopyButtonState({
		text,
		timeout,
		onCopiedChange,
		onCopyError,
	})

	// The button stays enabled and focused through the success window;
	// disabling a focused control drops keyboard focus to <body> (WCAG 2.4.3).
	// The hook drops a copy during the write and in the window. The copy is the
	// activation the button exists to perform, so a consumer's preventDefault()
	// does not cancel it (CONVENTIONS.md §3.9).
	const handleClick = composeEventHandlers(onClick, () => void copy(), {
		checkForDefaultPrevented: false,
	})

	// In the copied or the failed state, the label names the state; at rest, the
	// caller's label wins over the generic default.
	const flip = flipState(copied, failed)

	// The glyph of the last flip. It stays while the flip fades out at the
	// revert, so a red X does not turn into a check as it fades.
	// A box, because a state setter calls a function that it gets.
	const [flipGlyph, setFlipGlyph] = useState<{ icon: LucideIcon }>({ icon: Check })

	if (flip && flip.glyph !== flipGlyph.icon) setFlipGlyph({ icon: flip.glyph })

	const label = flip
		? intl.formatMessage(flip.message)
		: (ariaLabel ?? intl.formatMessage(copyButtonMessages.copy))

	return (
		<Button
			// A copy changes no value, so a locked scope, such as a submitting form,
			// leaves it live.
			lockable={false}
			data-slot="copy-button"
			{...props}
			type="button"
			variant={variant}
			color={flip?.color}
			size={size}
			data-copied={dataAttr(copied)}
			data-failed={dataAttr(failed)}
			disabled={disabled}
			onClick={handleClick}
			aria-label={label}
			className={className}
			prefix={
				<IconButtonSwap
					icon={icon ?? <Glyph icon={Clipboard} />}
					pressedIcon={<Glyph icon={flipGlyph.icon} />}
					pressed={flip !== undefined}
				/>
			}
		/>
	)
}

/**
 * The name, the color, and the glyph of the copied or the failed state, or
 * `undefined` at rest.
 *
 * @internal
 */
function flipState(copied: boolean, failed: boolean) {
	if (copied) return { message: copyButtonMessages.copied, color: 'green', glyph: Check } as const

	if (failed) return { message: copyButtonMessages.failed, color: 'red', glyph: X } as const

	return undefined
}
