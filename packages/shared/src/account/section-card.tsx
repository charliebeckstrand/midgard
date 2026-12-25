import type { ReactNode } from 'react'
import { Card, CardHeader, CardTitle } from 'ui/card'

/** Props for {@link SectionCard}. */
export type SectionCardProps = {
	/** The title of the section. */
	title: string
	children: ReactNode
}

/**
 * A section of a signed-in page: a card with its title. A page and its loading
 * state give the same cards, so the page keeps its shape when the data lands.
 *
 * @remarks
 * The title is a second-level heading, under the title of the page. It is larger
 * than the headings of the parts of a card.
 * Static: renders in React Server Components and in client pages.
 */
export function SectionCard({ title, children }: SectionCardProps) {
	return (
		<Card>
			<CardHeader>
				<CardTitle level={2} size="xl">
					{title}
				</CardTitle>
			</CardHeader>
			{children}
		</Card>
	)
}
