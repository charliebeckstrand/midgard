import type { ComponentProps } from 'react'
import { cn } from '../../core/cn'
import { k, type PlaceholderVariant } from '../../recipes/kata/placeholder'

/** Props for {@link Placeholder}: native `<div>` attributes, including `data-*` keys, plus the element to render. */
export type PlaceholderProps = {
	/**
	 * The element to render. A `span` stands in for inline content (a badge inside a line of
	 * text, say), where a `div` would be invalid HTML: inside a `<p>`, the parser closes the
	 * paragraph at it, and a server-rendered tree then fails to hydrate.
	 * @defaultValue 'div'
	 */
	as?: 'div' | 'span'
	/**
	 * Pulses to show that content loads. Pass `false` for a still shape, such as
	 * one that stays in place of content that did not load.
	 * @defaultValue true
	 */
	pulse?: boolean
	/**
	 * The fill. `solid` is the gray fill. `aurora` shows a part of one spectrum
	 * that lies behind the viewport, so a group of placeholders reads as one
	 * field of color. `halo` is a clear fill in a thin ring of spectrum that
	 * turns. Omit it to take the fill of the nearest ancestor with a
	 * `data-skeleton` attribute, such as the fallback of a `Reveal` with
	 * `skeleton`, else `solid`.
	 */
	variant?: PlaceholderVariant
	[key: `data-${string}`]: string | number | boolean | undefined
} & ComponentProps<'div'>

/**
 * A skeleton shape that pulses while content loads. Renders a line by default;
 * pass `className` for other shapes, and `pulse={false}` for a still one.
 * `variant` selects a rainbow fill, which moves its colors in place of the pulse.
 * @remarks Static leaf: renders in React Server Components.
 * @remarks To join adjacent placeholders like grouped controls, render them
 * as the children of a `<Group>`.
 */
export function Placeholder({
	className,
	as: Element = 'div',
	pulse = true,
	variant,
	...props
}: PlaceholderProps) {
	return (
		<Element
			data-slot="placeholder"
			aria-hidden="true"
			data-skeleton={variant}
			className={cn(k({ pulse }).base, className)}
			{...props}
		/>
	)
}
