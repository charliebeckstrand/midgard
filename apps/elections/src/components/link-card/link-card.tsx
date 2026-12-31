import type { ReactNode } from 'react'
import { inPlaceClick } from 'shared/in-place-click'
import { Card } from 'ui/card'
import { Link } from 'ui/link'

/** Props for {@link LinkCard}. */
export type LinkCardProps = {
	/** The address of the card, for a plain click without `onPick`, a new tab, or a copied link. */
	href: string
	/**
	 * Moves the Drawer on a plain click, in place of the navigation. Omit it for
	 * a link to a page.
	 */
	onPick?: () => void
	/** Starts the map preload when a pointer enters or presses the card, or the card gets focus. */
	onIntent?: () => void
	children: ReactNode
}

/**
 * A card that is one link, such as a race card or the card of an
 * election. With
 * `onPick`, a plain click moves the Drawer in place (`inPlaceClick`), so the
 * card takes no router link and no route prefetch. Without it, the card is a router
 * link to a page.
 *
 * The card fills the height of its cell, so the cards of a row line up. A
 * keyboard focus shows a ring inside the edge of the card. A ring outside the
 * edge would be clipped where the card fills the width of a box that scrolls,
 * such as the body of the Drawer.
 */
export function LinkCard({ href, onPick, onIntent, children }: LinkCardProps) {
	const link =
		onPick === undefined ? { render: <Link href={href} /> } : { onClick: inPlaceClick(onPick) }

	return (
		<Card
			href={href}
			{...link}
			onPointerEnter={onIntent}
			onPointerDown={onIntent}
			onFocus={onIntent}
			className="h-full transition-shadow hover:shadow-md focus-visible:-outline-offset-2"
		>
			{children}
		</Card>
	)
}
