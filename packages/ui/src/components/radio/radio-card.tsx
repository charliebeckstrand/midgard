'use client'

import { type ComponentProps, type ReactNode, useId } from 'react'
import { cn } from '../../core/cn'
import { dataAttr } from '../../core/data-attr'
import { k, type RadioVariants } from '../../recipes/kata/radio'
import { k as card } from '../../recipes/kata/radio-card'
import { useControlProps } from '../control/use-control-props'

/**
 * Props for {@link RadioCard}: a `title`, an optional `description` and extra `children`, the recipe `color` and
 * the `size` step of the radio, plus native `<input>` attributes (less `type`/`size`/`title`/`children`). `ref`
 * and the native attributes go to the radio, and `className` goes to the card.
 */
export type RadioCardProps = RadioVariants & {
	/** The heading of the card. It names the radio (`aria-labelledby`). */
	title: ReactNode
	/** A sentence under the title that tells what the option means. It describes the radio (`aria-describedby`). */
	description?: ReactNode
	/** The other content of the card, under the description, such as a badge or the reason that it is disabled. */
	children?: ReactNode
} & Omit<ComponentProps<'input'>, 'type' | 'size' | 'title' | 'children'>

/**
 * A radio as a card that the user can select: the card is the `<label>` of the radio, so a click anywhere on it
 * selects it, and the checked card has the accent color. Use it for an option that needs a sentence to tell what it
 * means, such as a role or a plan.
 *
 * @remarks
 * Like {@link Radio}, a native radio controlled by `checked`/`defaultChecked` and a shared `name`; it binds no Form
 * field. Group cards in a {@link RadioGroup} with one `name`: the browser then gives single selection and arrow-key
 * movement (an arrow key moves and selects, and Space selects the focused card). The title names the radio and the description
 * describes it, so neither the badges nor any other `children` join its accessible name. `disabled`, or an enclosing
 * disabled `Fieldset`, dims the card and refuses the pointer; put the reason in `children` so it shows on the card.
 * Renders `data-slot="radio-card"` with `data-checked` and `data-disabled` for styling hooks.
 */
export function RadioCard({
	title,
	description,
	children,
	className,
	color,
	size,
	id,
	disabled,
	required,
	checked,
	ref,
	'aria-describedby': ariaDescribedBy,
	...props
}: RadioCardProps) {
	const titleId = useId()
	const descriptionId = useId()

	const {
		id: resolvedId,
		disabled: resolvedDisabled,
		required: resolvedRequired,
		validation,
		'aria-describedby': resolvedDescribedBy,
	} = useControlProps({ id, disabled, required, 'aria-describedby': ariaDescribedBy })

	const slots = k({ color })

	const describedBy =
		[description ? descriptionId : undefined, resolvedDescribedBy].filter(Boolean).join(' ') ||
		undefined

	return (
		<label
			data-slot="radio-card"
			data-checked={dataAttr(checked)}
			data-disabled={dataAttr(resolvedDisabled)}
			className={cn(card.root, className)}
		>
			<span data-slot="control" data-density={size} className={cn(slots.base, card.control)}>
				<input
					{...props}
					type="radio"
					data-slot="radio"
					ref={ref}
					id={resolvedId}
					checked={checked}
					disabled={resolvedDisabled}
					required={resolvedRequired}
					aria-labelledby={titleId}
					aria-describedby={describedBy}
					{...validation}
					className={slots.input}
				/>
				<span data-slot="radio-indicator" aria-hidden="true" className={slots.indicator} />
			</span>
			<span data-slot="radio-card-content" className={cn(card.content)}>
				<span id={titleId} data-slot="radio-card-title" className={cn(card.title)}>
					{title}
				</span>
				{description ? (
					<span
						id={descriptionId}
						data-slot="radio-card-description"
						className={cn(card.description)}
					>
						{description}
					</span>
				) : null}
				{children}
			</span>
		</label>
	)
}
