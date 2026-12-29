import { Link } from 'ui/link'
import { Stack } from 'ui/structure/stack'
import { Text } from 'ui/text'

/** Props for {@link DiscogsCredit}. */
export type DiscogsCreditProps = {
	/** The path of the page on Discogs that has the data, such as `release/249504`. */
	path: string
}

/** The credit that the terms of Discogs ask for beside its data, as a link to the page that has the data. */
export function DiscogsCredit({ path }: DiscogsCreditProps) {
	return (
		<Text tone="muted" size="sm">
			<Link href={`https://www.discogs.com/${path}`} target="_blank" className="hover:underline">
				Data provided by Discogs.
			</Link>
		</Text>
	)
}

/** The foot of the collection: the credit, and the notice that the terms of Discogs ask each app to show. */
export function DiscogsNotice({ path }: DiscogsCreditProps) {
	return (
		<Stack gap="xs" className="mt-auto shrink-0 px-6 pt-2 pb-6">
			<DiscogsCredit path={path} />

			<Text tone="muted" size="sm">
				This application uses Discogs’ API but is not affiliated with, sponsored or endorsed by
				Discogs. ‘Discogs’ is a trademark of Zink Media, LLC.
			</Text>
		</Stack>
	)
}
