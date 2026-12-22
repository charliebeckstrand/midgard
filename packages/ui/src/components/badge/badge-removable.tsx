'use client'

import { X } from 'lucide-react'
import type { AriaRole, KeyboardEvent, MouseEventHandler, ReactNode, Ref } from 'react'
import { memo, useRef } from 'react'
import { cn } from '../../core/cn'
import { useTruncation } from '../../hooks/use-truncation'
import { useControlLock } from '../../primitives/control/context'
import { useIntl } from '../../primitives/intl/context'
import { defineMessages } from '../../primitives/intl/intl-messages'
import type { BadgeVariants } from '../../recipes/kata/badge'
import { k } from '../../recipes/kata/badge'
import { isActivationKey } from '../../utilities/keyboard-navigation'
import { hasBrowserModifier } from '../../utilities/modifier-keys'
import { IconButton } from '../icon-button'
import { Tooltip, TooltipContent, TooltipTrigger } from '../tooltip'
import { Badge } from './badge'

const messages = defineMessages<{ remove: { label: string } }>({
	remove: {
		id: 'ui.badge.remove',
		defaultMessage: 'Remove {label}',
		description:
			'The name of the button that removes a chip, such as a tag. The label is the text of the chip.',
	},
})

/**
 * Props for {@link BadgeRemovable}.
 *
 * @typeParam V - The type of `value`, which `onRemove` takes.
 */
export type BadgeRemovableProps<V = undefined> = {
	/**
	 * The text of the chip. The name of the remove button is "Remove" and the
	 * label, such as "Remove Design", in the language of the reader.
	 */
	label: string
	/**
	 * Rich content in place of `label`. The chip then shows this content, and
	 * `label` names only the remove button.
	 */
	children?: ReactNode
	/** The palette color of the chip. @defaultValue 'zinc' */
	color?: BadgeVariants['color']
	/** The ARIA role of the chip, for example `listitem`. */
	role?: AriaRole
	className?: string
	/**
	 * The value that the chip gives to `onRemove`, for example its position in a
	 * list. One `onRemove` can then serve each chip of the list, so a chip
	 * renders only when its own props change.
	 */
	value?: V
	/**
	 * Fires with `value` on a click of the remove button, and on Delete or
	 * Backspace on it. Omit it for a chip with no remove button.
	 */
	onRemove?: (value: V) => void
	/** Disables the remove button. The button stays in the chip. @defaultValue false */
	disabled?: boolean
	/** The ref of the remove button. */
	removeRef?: Ref<HTMLButtonElement>
}

/**
 * Props for {@link BadgeRemovableInternal}: the props of
 * {@link BadgeRemovable}, and more props for the remove button. TagInput and
 * QueryChips set them.
 *
 * @typeParam V - The type of `value`, which `onRemove` takes.
 * @internal
 */
export type BadgeRemovableInternalProps<V = undefined> = BadgeRemovableProps<V> & {
	/** More props for the remove button. Its `onClick` runs before `onRemove`. */
	removeProps?: {
		'data-slot'?: string
		onMouseDown?: MouseEventHandler<HTMLButtonElement>
		onClick?: MouseEventHandler<HTMLButtonElement>
	}
}

function BadgeRemovableImpl<V = undefined>({
	label,
	children,
	color,
	role,
	className,
	onRemove,
	disabled,
	removeRef,
	removeProps,
	value,
}: BadgeRemovableInternalProps<V>) {
	const intl = useIntl()

	const locked = useControlLock()

	const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
		const removes =
			(event.key === 'Delete' || event.key === 'Backspace') && !hasBrowserModifier(event)

		// A repeat of Enter fires a native click, and a repeat of Space arms one.
		// The removal can move focus here while the key is still down, so each
		// repeat is canceled.
		if (event.repeat && (removes || isActivationKey(event.key))) {
			event.preventDefault()

			return
		}

		// A disabled or locked button can hold the focus, so a removal key does
		// nothing then.
		if (!removes || disabled || locked) return

		event.preventDefault()

		onRemove?.(value as V)
	}

	// The chip triggers the reveal, so its contact, not the contact of the label, arms the measure.
	const chipRef = useRef<HTMLSpanElement>(null)

	const [labelRef, truncated] = useTruncation<HTMLSpanElement>({ armRef: chipRef })

	const chip = (
		<Badge
			role={role}
			variant="outline"
			radius="full"
			color={color}
			className={cn('max-w-full', k.removable, className)}
			suffix={
				onRemove && (
					<IconButton
						{...removeProps}
						ref={removeRef}
						aria-label={intl.formatMessage(messages.remove, { label })}
						icon={X}
						disabled={disabled}
						onClick={(event) => {
							removeProps?.onClick?.(event)

							onRemove(value as V)
						}}
						onKeyDown={handleKeyDown}
					/>
				)
			}
		>
			{children ?? (
				<span ref={labelRef} className="truncate">
					{label}
				</span>
			)}
		</Badge>
	)

	if (children !== undefined) return chip

	return (
		<Tooltip echo disabled={!truncated}>
			<TooltipTrigger ref={chipRef}>{chip}</TooltipTrigger>

			<TooltipContent>{label}</TooltipContent>
		</Tooltip>
	)
}

/**
 * The chip of {@link BadgeRemovable}, with the props for its remove button
 * ({@link BadgeRemovableInternalProps}). It is memoized as the public chip is.
 *
 * @internal
 */
export const BadgeRemovableInternal = memo(BadgeRemovableImpl) as typeof BadgeRemovableImpl

/**
 * The removable chip: an `outline`, full-radius Badge with a remove button
 * that shows an X, for a tag, a filter, or an attachment. TagInput, QueryChips,
 * and ChatPrompt use it.
 *
 * @remarks
 * The remove button is the one Tab stop of the chip. It removes the chip on a
 * click, Enter, Space, Delete, or Backspace. Delete and Backspace prevent the
 * default action of the key, so the key does nothing more after the removal.
 * With Ctrl, Meta, or Alt, the two keys go to the browser. In a locked scope,
 * such as a `Form` while a submit runs, the button removes nothing.
 * The button cancels an auto-repeat of each of these keys. So a key held down
 * removes one chip, also when the removal moves focus to the remove button of
 * the next chip.
 * The `outline` variant has the page surface as its fill, so the muted glyph
 * of the `bare` button stays above the 3:1 contrast floor for non-text. A
 * `label` truncates to the width of the chip, and the chip is no wider than
 * its container. While the label truncates, a hover of the chip and a keyboard
 * focus of the remove button show the full label in a tooltip (WCAG 1.4.10).
 * The name of the remove button holds the label, so the tooltip adds no
 * description. Rich `children` show no tooltip.
 *
 * Put a list of chips in a {@link BadgeRemovableGroup}, which keeps the hit
 * areas of two rows apart on a phone.
 * The chip does not move the focus after a removal. The owner of the list
 * moves it, for example to the next chip or to its field (WCAG 2.4.3).
 * The chip is memoized. When a list gives each chip its own `value` and one
 * `onRemove` that keeps its identity, the list renders only the chips whose
 * props change.
 *
 * @typeParam V - The type of `value`, which `onRemove` takes.
 */
export const BadgeRemovable = BadgeRemovableInternal as <V = undefined>(
	props: BadgeRemovableProps<V>,
) => ReactNode
