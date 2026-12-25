import type { ReactNode } from 'react'
import { Card, CardDescription, CardHeader, CardTitle } from 'ui/card'
import { Flex } from 'ui/structure/flex'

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
 * The title and the description share a column beside the action, so the
 * description wraps before the action at each width.
 * Static: renders in React Server Components and in client pages.
 */
export function SectionCard({ title, description, action, children }: SectionCardProps) {
	return (
		<Card>
			<CardHeader>
				<Flex align="baseline" justify="between" gap="md">
					<div className="min-w-0">
						<CardTitle level={2} size="xl">
							{title}
						</CardTitle>
						{description && (
							<CardDescription className="text-pretty">{description}</CardDescription>
						)}
					</div>
					{action}
				</Flex>
			</CardHeader>
			{children}
		</Card>
	)
}
