import type { ReactNode } from 'react'
import { Stack } from 'ui/structure/stack'

/** The election type above the name of a race. */
export function RaceOverline({
	label,
	decorative,
}: {
	label?: string | null
	/** The accessible title already includes the election type. */
	decorative?: boolean
}) {
	if (!label) return null

	return (
		<span
			aria-hidden={decorative}
			className="text-[0.6875rem]/4 font-semibold tracking-[0.078125rem] text-zinc-600 uppercase dark:text-zinc-400"
		>
			{label}
		</span>
	)
}

/** Keep the race type 8 px above its title. */
export function RaceHeading({
	overline,
	children,
	as,
}: {
	overline: string | null | undefined
	children: ReactNode
	as?: 'div' | 'span'
}) {
	if (!overline) return children

	return (
		<Stack as={as} gap="sm" className="min-w-0">
			<RaceOverline label={overline} />
			{children}
		</Stack>
	)
}
