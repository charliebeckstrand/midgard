'use client'

import { useComposedRefs } from 'motion/react'
import type { ReactNode } from 'react'
import { useId, useRef } from 'react'
import { cn } from '../../core/cn'
import { dataAttr } from '../../core/data-attr'
import { k } from '../../recipes/kata/radio'
import { k as card } from '../../recipes/kata/radio-card'
import type { RadioProps } from './radio'
import { RadioDisc } from './radio-disc'
import { useRadioChecked } from './use-radio-checked'
import { useRadioInput } from './use-radio-input'

/**
 * Props for {@link RadioCard}: a `title`, an optional `description` and extra `children`, plus the props of
 * {@link Radio}. `ref` and the native attributes go to the radio, and `className` goes to the card.
 */
export type RadioCardProps = Omit<RadioProps, 'title' | 'children'> & {
	/** The heading of the card. It names the radio (`aria-labelledby`). */
	title: ReactNode
	/** A sentence under the title that tells what the option means. It describes the radio (`aria-describedby`). */
	description?: ReactNode
	/** The other content of the card, under the description, such as a badge or the reason that it is disabled. */
	children?: ReactNode
}

/** Joins the ids of an ARIA reference list, or gives `undefined` when none is set. */
const joinIds = (...ids: (string | undefined)[]) => ids.filter(Boolean).join(' ') || undefined

/**
 * A radio as a card that the user can select: the card is the `<label>` of the radio, so a click anywhere on it
 * selects it, and the checked card has the accent color. Use it for an option that needs a sentence to tell what it
 * means, such as a role or a plan.
 *
 * @remarks
 * Like {@link Radio}, the card is a native radio that binds no Form field. It follows the value of a {@link RadioGroup} that holds
 * one, or else its own `checked`/`defaultChecked` and a shared `name`. It resolves its id, its states, and its
 * description from the RadioGroup and the Control as Radio does. A read-only card keeps its state. Group cards in a
 * {@link RadioGroup} with a value, or with one `name`. The browser then gives single selection and arrow-key movement:
 * an arrow key moves and selects, and Space selects the focused card. The `variant` of the group
 * joins the cards into one stack (`outline`) or puts a gap between them (`separated`). The title names the radio and the description
 * describes it, so neither the badges nor any other `children` join its accessible name. `disabled`, or an enclosing
 * disabled `Fieldset`, dims the card and refuses the pointer; put the reason in `children` so it shows on the card.
 * Renders `data-slot="radio-card"` with `data-disabled`. Style the checked card with `has-checked`.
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
	readOnly,
	required,
	invalid,
	ref,
	name,
	value,
	checked,
	defaultChecked,
	onChange,
	'aria-labelledby': ariaLabelledBy,
	'aria-describedby': ariaDescribedBy,
	...props
}: RadioCardProps) {
	const titleId = useId()

	const descriptionId = useId()

	const {
		disabled: resolvedDisabled,
		checked: resolvedChecked,
		defaultChecked: resolvedDefaultChecked,
		resetRef,
		inputProps,
	} = useRadioInput({
		id,
		name,
		value,
		checked,
		defaultChecked,
		disabled,
		readOnly,
		required,
		invalid,
		onChange,
		'aria-labelledby': ariaLabelledBy,
		'aria-describedby': ariaDescribedBy,
	})

	const inputRef = useRef<HTMLInputElement>(null)

	const setRef = useComposedRefs(ref, inputRef, resetRef)

	const on = useRadioChecked(inputRef, resolvedChecked, resolvedDefaultChecked)

	const slots = k({ color })

	return (
		<label
			data-slot="radio-card"
			data-disabled={dataAttr(resolvedDisabled)}
			className={cn(card.root, className)}
		>
			<span data-slot="control" data-density={size} className={cn(slots.base, card.control)}>
				<input
					{...props}
					type="radio"
					data-slot="radio"
					ref={setRef}
					checked={resolvedChecked}
					defaultChecked={resolvedDefaultChecked}
					{...inputProps}
					aria-labelledby={joinIds(titleId, inputProps['aria-labelledby'])}
					aria-describedby={joinIds(
						description ? descriptionId : undefined,
						inputProps['aria-describedby'],
					)}
					className={slots.input}
				/>
				<RadioDisc checked={on} className={slots.disc} />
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
