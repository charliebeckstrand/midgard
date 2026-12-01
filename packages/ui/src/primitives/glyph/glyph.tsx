import type { LucideIcon, LucideProps } from 'lucide-react'
import type { ReactElement } from 'react'
import { GlyphSlot } from './glyph-slot'
import type { GlyphIconName } from './types'

/** Props for {@link Glyph}: the Lucide `icon` to draw, plus the props of a Lucide icon. @internal */
export type GlyphProps = LucideProps & {
	/** The Lucide icon, imported from `lucide-react` by its own name, such as `X`. */
	icon: LucideIcon
}

/**
 * Draws a Lucide icon of ui: the icon that `<UIProvider icons>` registers for
 * the name of `icon`, or `icon` itself. Each component of ui draws its icons
 * through it, so an app can replace each icon of ui (CONVENTIONS §5.13).
 *
 * @remarks
 * Static leaf: renders in React Server Components. It renders the Lucide
 * default, and a client part swaps in the registered icon. Lucide names each
 * icon by its own name, also under an alias, and that name is the key of
 * `GlyphIcons`.
 *
 * A glyph with no name is decorative: with no `aria-label`,
 * `aria-labelledby`, or `role`, it gets `aria-hidden="true"`. The rule covers
 * the Lucide default and the registered icon, so a call site does not write
 * `aria-hidden`.
 *
 * @example
 *   <Glyph icon={X} className="size-4" />
 *
 * @internal
 */
export function Glyph({ icon: Fallback, ...rest }: GlyphProps): ReactElement {
	const named = rest['aria-label'] != null || rest['aria-labelledby'] != null || rest.role != null

	const props = named ? rest : { 'aria-hidden': true as const, ...rest }

	return (
		<GlyphSlot {...props} name={Fallback.displayName as GlyphIconName}>
			<Fallback {...props} />
		</GlyphSlot>
	)
}
