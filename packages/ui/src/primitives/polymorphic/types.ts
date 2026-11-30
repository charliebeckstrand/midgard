import type { ComponentProps, ElementType, ReactNode, Ref } from 'react'
import type { DensityStep } from '../../core/density/steps'
import type { LinkProps } from '../link/context'

/**
 * The render props that `PolymorphicStatic` takes and `Polymorphic` forwards to
 * it: the `as` fallback and the optional `href`. It also carries the forwarded `ref` /
 * `data-slot` / `className` / `children`, and the remaining props of whichever
 * arm applies.
 *
 * @internal
 */
export type PolymorphicRenderProps<Fallback extends ElementType> = {
	/** The element to render with no `href`: a tag, such as `'div'`, or a component. */
	as: Fallback
	/** The URL of the link. With it, the element is a link, and `as` has no effect. */
	href?: string
	/** The ref of the element that renders. */
	ref?: Ref<Element>
	/** The name of the part, which the element writes as `data-slot`. */
	'data-slot': string
	className: string
	children: ReactNode
	/**
	 * The density step. Omit it to take the step of the nearest density scope.
	 * A step makes the element a density scope: it writes `data-density` and
	 * opens the density context around the children.
	 */
	density?: DensityStep
} & (
	| Omit<ComponentProps<Fallback>, 'href' | 'ref' | 'className' | 'children'>
	| Omit<LinkProps, 'href' | 'ref' | 'className' | 'children'>
)
