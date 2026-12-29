import { Link } from 'ui/link'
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
