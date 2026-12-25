import type { ReactNode } from 'react'
import { Card, CardDescription, CardHeader, CardTitle } from 'ui/card'

/** Props for {@link SectionCard}. */
export type SectionCardProps = {
	/** The title of the section. */
	title: string
	/** A line under the title. */
	description?: ReactNode
	/** The main control of the card. It shows across from the title. */
	action?: ReactNode
	children?: ReactNode
}

/**
 * A section of a signed-in page: a card with its title. A page and its loading
 * state give the same cards, so the page keeps its shape when the data lands.
 *
 * @remarks
 * The title is a second-level heading, under the title of the page. It is larger
 * than the headings of the parts of a card.
 * With an `action`, the title and the description keep to the column at its
 * start, so neither goes below the action. Without one, they fill the card.
 * Static: renders in React Server Components and in client pages.
 */
export function SectionCard({ title, description, action, children }: SectionCardProps) {
	return (
		<Card>
			<CardHeader>
				<div
					className={
						action ? 'grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4' : undefined
					}
				>
					<CardTitle level={2} size="xl">
						{title}
					</CardTitle>
					{action}
					{description && <CardDescription className="text-pretty">{description}</CardDescription>}
				</div>
			</CardHeader>
			{children}
		</Card>
	)
}
