import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { LevelPage } from '@/components/level-page'
import { ELECTIONS, findElections } from '@/elections/registry'
import { listPreview } from '@/server/preview'
import { yearCrumbs } from '@/utilities/trail'

type Params = { params: Promise<{ year: string }> }

/** The years of the registry, which prerender with the build. */
export function generateStaticParams(): { year: string }[] {
	return [...new Set(ELECTIONS.map((election) => String(election.year)))].map((year) => ({ year }))
}

/** The page reads the status of its elections before it renders, so each card has its status. */
export const instant = false

export async function generateMetadata({ params }: Params): Promise<Metadata> {
	const { year } = await params

	const elections = findElections(year)

	if (elections.length === 0) notFound()

	const title = `${year} elections`

	return { title, openGraph: listPreview(title, elections) }
}

/** The elections of a year, of every country. */
export default async function YearPage({ params }: Params) {
	const { year } = await params

	const elections = findElections(year)

	if (elections.length === 0) notFound()

	return (
		<LevelPage
			scope="year"
			crumbs={yearCrumbs(year)}
			heading={`${year} elections`}
			elections={elections}
		/>
	)
}
