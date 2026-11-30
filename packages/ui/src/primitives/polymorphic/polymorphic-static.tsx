import type { ComponentProps, ElementType, ReactElement, Ref, RefCallback } from 'react'
import { Density } from '../density'
import type { LinkProps } from '../link/context'
import { resolveLinkRel } from '../link/link-rel'
import { mergePolymorphicRenderProps } from './polymorphic-render-props'
import type { PolymorphicRenderProps } from './types'

/** Props for `PolymorphicStatic`; the fallback arm excludes `href` and `render`. */
export type PolymorphicStaticProps<
	Fallback extends ElementType,
	Omitted extends PropertyKey = never,
> =
	| ({ href?: never; render?: never } & Omit<ComponentProps<Fallback>, 'className' | Omitted>)
	| ({
			/** The URL of the link. With `href`, the element is the `render` link, or a plain `<a>` without one. */
			href: string
			/** The router link to render for `href`, such as `<Link />` from `next/link`. It takes the resolved props of the link. */
			render?: ReactElement<LinkProps>
	  } & Omit<LinkProps, 'className' | 'href' | Omitted>)

// The joined callbacks, keyed by the two refs. Each render with the same refs
// then gets the same callback, so React does not detach and attach the refs
// again. The weak keys let a ref and its callback go with the owner.
const joined = new WeakMap<object, WeakMap<object, RefCallback<never>>>()

/**
 * Joins two refs into one callback ref. It returns the one ref when the other is
 * absent. For the same two refs, it returns the same callback on each render,
 * so the refs keep one attachment. The callback returns a cleanup that clears
 * both refs.
 *
 * It is not a hook, because PolymorphicStatic renders in React Server
 * Components.
 */
function joinRefs<T>(a: Ref<T> | undefined, b: Ref<T> | undefined): Ref<T> | undefined {
	if (!a || !b) return a ?? b

	let byB = joined.get(a)

	if (!byB) {
		byB = new WeakMap()

		joined.set(a, byB)
	}

	const cached = byB.get(b) as RefCallback<T> | undefined

	if (cached) return cached

	const callback: RefCallback<T> = (node) => {
		const cleanups = [a, b].map((ref) => {
			if (typeof ref === 'function') return ref(node)

			ref.current = node

			return undefined
		})

		return () => {
			for (const [index, ref] of [a, b].entries()) {
				const cleanup = cleanups[index]

				if (cleanup) cleanup()
				else if (typeof ref === 'function') ref(null)
				else ref.current = null
			}
		}
	}

	byB.set(b, callback as RefCallback<never>)

	return callback
}

/**
 * Renders an `href`-driven element switch. With `href`, it clones `render` (the
 * call-site router link) with the resolved anchor props, or falls back to a
 * plain `<a>`. Without `href`, it renders the `as` element. Forwards `ref`,
 * `data-slot`, `className`, and remaining props to the chosen element.
 *
 * @typeParam Fallback - Element type rendered when no `href` is given; its
 *   props type constrains the fallback arm.
 * @remarks
 * Server-safe counterpart of {@link Polymorphic}: it reads no LinkContext, so
 * the router link must be supplied per call site via `render`, such as
 * `render={<Link />}` with `next/link`. Static leaf components (Badge, Box,
 * BreadcrumbLink) use it, so they can render in React Server Components.
 *
 * The props of the `render` element merge with the resolved props. The
 * classes join, both event handlers run, and a resolved value wins on each
 * other key. The call-site `ref` and the `ref` of the `render` element both
 * get the node, so a wrapper that supplies a `ref`, such as a tooltip
 * trigger, keeps the `ref` of the `render` element. A link with
 * `target="_blank"` and no `rel` gets `rel="noopener noreferrer"`.
 *
 * A `density` step makes the element a density scope. It writes
 * `data-density` and opens the density context around the children. Static
 * and client descendants then take the same step.
 *
 * It is also the one render path of {@link Polymorphic}, which passes the
 * registered link as `render`.
 *
 * @see {@link Polymorphic}
 */
export function PolymorphicStatic<Fallback extends ElementType>({
	as,
	href,
	render,
	ref,
	'data-slot': slot,
	className,
	density,
	children: content,
	...rest
}: PolymorphicRenderProps<Fallback> & {
	/** The router link to render for `href`, such as `<Link />` from `next/link`. It takes the resolved props of the link. */
	render?: ReactElement<LinkProps>
}) {
	// Only a scope renders the client context, so an element with no step adds
	// no client boundary to a server tree.
	const children = density ? <Density step={density}>{content}</Density> : content

	if (href !== undefined) {
		const linkProps = {
			'data-slot': slot,
			'data-density': density,
			href,
			className,
			...(rest as Omit<LinkProps, 'href' | 'className'>),
		}

		if (render) {
			// The clone renders the link's type through JSX, not through
			// `cloneElement`, and keeps each ref out of the merge call. The React
			// Compiler rejects a ref passed to a function during render.
			const Link = render.type

			const { ref: renderRef, ...renderProps } = render.props as LinkProps

			const merged = mergePolymorphicRenderProps(renderProps, linkProps) as LinkProps

			return (
				<Link
					key={render.key}
					{...merged}
					ref={joinRefs(ref as Ref<HTMLAnchorElement> | undefined, renderRef)}
					rel={resolveLinkRel(merged.target, merged.rel)}
				>
					{children}
				</Link>
			)
		}

		return (
			<a
				{...linkProps}
				ref={ref as Ref<HTMLAnchorElement> | undefined}
				rel={resolveLinkRel(linkProps.target, linkProps.rel)}
			>
				{children}
			</a>
		)
	}

	// `as as ElementType` widens a union of string tags to `ElementType`; the
	// narrow union collapses `{...rest}` to the `never` intersection of every
	// branch. Unrelated to the generic.
	const Element = as as ElementType

	const { type, ...props } = rest as ComponentProps<Fallback> & { type?: string }

	return (
		<Element
			ref={ref}
			data-slot={slot}
			data-density={density}
			className={className}
			{...props}
			// After the spread: a consumer `type` wins, and a stray `undefined`
			// does not turn a `<button>` into a form submit.
			type={type ?? (as === 'button' ? 'button' : undefined)}
		>
			{children}
		</Element>
	)
}
