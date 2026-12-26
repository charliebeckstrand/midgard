'use client'

import type { ComponentProps } from 'react'
import { useLayoutEffect } from 'react'
import { cn } from '../../core/cn'
import { k } from '../../recipes/kata/fieldset'
import { useControl } from '../control/context'

/** Props for {@link Description}: the native `<p>` attributes plus `className`. */
export type DescriptionProps = ComponentProps<'p'>

/**
 * Help text for a form control, rendered as a `<p>`. While mounted it registers
 * its id with the enclosing `<Field>`/`<Control>`, which folds it into the
 * control's `aria-describedby`. Its type scale takes the step of the nearest
 * density scope.
 */
export function Description({ className, id, ...props }: DescriptionProps) {
	const control = useControl()

	// Registers while mounted; the field's aria-describedby references this id
	// only while the Description renders.
	const registerDescription = control?.registerDescription

	useLayoutEffect(() => registerDescription?.(id), [registerDescription, id])

	return (
		<p
			id={id ?? control?.descriptionId}
			className={cn(k().description, className)}
			{...props}
			data-slot="description"
		/>
	)
}
