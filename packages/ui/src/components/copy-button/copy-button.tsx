'use client'

import { Check, Clipboard } from 'lucide-react'
import type { ComponentProps, ReactElement, ReactNode } from 'react'
import { composeEventHandlers } from '../../core/compose-event-handlers'
import { dataAttr } from '../../core/data-attr'
import type { FloatingPlacement } from '../../hooks/use-floating-panel'
import { Glyph } from '../../primitives/glyph'
import { useIntl } from '../../primitives/intl/use-intl'
import type { ButtonVariants } from '../../recipes/kata/button'
import { Button } from '../button'
import { IconButtonSwap } from '../icon-button/icon-button-swap'
import { IconButtonTooltip } from '../icon-button/icon-button-tooltip'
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
	 * Milliseconds the copied state holds before reverting to the rest glyph.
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
	 * The button cannot report this itself. A refused write leaves `copied` false,
	 * which is also what it looks like before any copy. The rest glyph therefore
	 * means both "not copied yet" and "copy failed". A denied permission, an insecure (`http`) context, and a
	 * missing Clipboard API all land here. Use it to surface the failure (a toast, say),
	 * or to fall back to a selectable text field.
	 */
	onCopyError?: (error: unknown) => void
	/**
	 * The accessible name of the button before a copy. After a copy, the name is "Copied".
	 * @defaultValue `'Copy to clipboard'`, in the language of the reader.
	 */
	'aria-label'?: string
	/**
	 * A tooltip on hover and focus, as on {@link IconButton}. `true` shows the
	 * accessible name, so the tooltip shows "Copied" while the copied state
	 * holds. Other content does not change with the state.
	 * @defaultValue no tooltip
	 */
	tooltip?: ReactNode
	/**
	 * The side of the tooltip.
	 * @defaultValue 'top'
	 */
	tooltipPlacement?: FloatingPlacement
} & Omit<ComponentProps<'button'>, 'children' | 'type' | 'color' | 'aria-label'>

/**
 * A button that copies text to the clipboard. It has the look of
 * IconButton. Writes `text`, flips to a check glyph, and reverts after
 * `timeout`.
 *
 * @remarks
 * It is an action, not a toggle, so it sets no `aria-pressed`. It stays
 * enabled through the success window, so it keeps the keyboard focus (WCAG
 * 2.4.3). It ignores a second copy during the write or the window. The
 * accessible name becomes "Copied" while flipped, otherwise the caller's
 * `aria-label` or "Copy to clipboard". The button has a `data-copied`
 * attribute only while the copied state holds, so a style can select that
 * state (`data-copied:` or `not-data-copied:`). A consumer cannot override the
 * attribute.
 *
 * `tooltip` adds a tooltip with the rule of IconButton. A tooltip of `true`
 * shows the accessible name and gives no description, so a screen reader does
 * not read the name two times.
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
	timeout = 2000,
	className,
	disabled,
	onClick,
	onCopiedChange,
	onCopyError,
	'aria-label': ariaLabel,
	tooltip,
	tooltipPlacement,
	...props
}: CopyButtonProps) {
	const intl = useIntl()

	const { copied, copy } = useCopyButtonState({ text, timeout, onCopiedChange, onCopyError })

	// The button stays enabled and focused through the success window;
	// disabling a focused control drops keyboard focus to <body> (WCAG 2.4.3).
	// The hook drops a copy during the write and in the window. The copy is the
	// activation the button exists to perform, so a consumer's preventDefault()
	// does not cancel it (CONVENTIONS.md §3.9).
	const handleClick = composeEventHandlers(onClick, () => void copy(), {
		checkForDefaultPrevented: false,
	})

	// In the copied state, the label is always "Copied"; at rest, the caller's
	// label wins over the generic default.
	const label = copied
		? intl.formatMessage(copyButtonMessages.copied)
		: (ariaLabel ?? intl.formatMessage(copyButtonMessages.copy))

	return (
		<IconButtonTooltip tooltip={tooltip} label={label} placement={tooltipPlacement}>
			<Button
				// A copy changes no value, so a locked scope, such as a submitting form,
				// leaves it live.
				lockable={false}
				data-slot="copy-button"
				{...props}
				type="button"
				variant="bare"
				color={copied ? 'green' : undefined}
				size={size}
				data-copied={dataAttr(copied)}
				disabled={disabled}
				onClick={handleClick}
				aria-label={label}
				className={className}
				prefix={
					<IconButtonSwap
						icon={icon ?? <Glyph icon={Clipboard} />}
						pressedIcon={<Glyph icon={Check} />}
						pressed={copied}
					/>
				}
			/>
		</IconButtonTooltip>
	)
}
