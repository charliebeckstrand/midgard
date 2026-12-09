import type { ComponentProps } from 'react'
import type { PolymorphicProps } from '../../primitives/polymorphic'
import type { ButtonProps } from '../button'
import { Button } from '../button'
import type { ButtonBaseProps } from '../button/button-utilities'
import type { TooltipProp } from '../tooltip/tooltip-prop'

/**
 * The props of the Previous and Next controls: {@link ButtonProps}, with
 * `plain` as the default `variant`. The type omits the `variant` of the Button,
 * so the docs read one default.
 *
 * @typeParam Omitted - The keys that a control declares again with its own default.
 * @internal
 */
export type PaginationNavProps<Omitted extends PropertyKey = never> = {
	/** The fill style of the button. @defaultValue 'plain' */
	variant?: ButtonProps['variant']
} & TooltipProp &
	Omit<ButtonBaseProps, 'variant' | Omitted> &
	PolymorphicProps<'button', 'prefix' | Omitted>

/**
 * Plain-variant {@link Button} backing the Previous/Next controls.
 *
 * @remarks Static leaf: renders in React Server Components.
 *
 * Previous/Next sit beside {@link PaginationList} as direct children of the
 * pagination `<nav>`, not inside its `<ol>`.
 *
 * @internal
 */
export function PaginationNavButton({
	slot,
	type,
	children,
	...props
}: { slot: string } & ButtonProps) {
	return (
		<Button
			// A page change writes no field, so a locked scope, such as a submitting
			// form, leaves it live.
			lockable={false}
			data-slot={slot}
			variant="plain"
			{...props}
			// After the spread: the control does not submit a form unless the
			// caller asks for it. The anchor arm of the union widens `type` to a
			// MIME string, and Button reads it only on its `<button>` arm.
			type={(type ?? 'button') as ComponentProps<'button'>['type']}
		>
			{children}
		</Button>
	)
}
