import { Link } from 'ui/link'
import { Container } from 'ui/structure/container'
import { Flex } from 'ui/structure/flex'
import { Text } from 'ui/text'
import { COUNTRIES } from '../../countries'
import type { CountryCode, Source } from '../../countries/types'
import type { FooterStatusProps } from './footer-status'
import { FooterStatus } from './footer-status'

/** Props for {@link ElectionsFooter}: the status of the count, and the country of its sources. */
export type ElectionsFooterProps = FooterStatusProps & {
	/** The code of the country of the results, which gives the sources. */
	country: CountryCode
}

/** The credit of one source, such as `Maps from the IBGE.`, with a link that opens in a new tab. */
function SourceCredit({ label, source }: { label: string; source: Source }) {
	return (
		<span className="block">
			{label} from {source.article ? 'the ' : null}
			<Link href={source.href} target="_blank" underline className="underline-offset-2">
				{source.name}
			</Link>
			.
		</span>
	)
}

/**
 * The footer of each page with results. It holds the status of the count, so
 * no page has a status line. On the left are the age of the newest update and,
 * while votes are counted, an amber dot that pulses, as on a race that is not
 * called ({@link FooterStatus}). On the right are the sources, and each link
 * to a source opens in a new tab. Under 640px the two sides stack.
 */
export function ElectionsFooter({ country, counting, updated }: ElectionsFooterProps) {
	const { maps, results } = COUNTRIES[country]

	return (
		<footer className="mt-auto border-t border-zinc-950/10 dark:border-white/10">
			<Container width="lg" padding="lg" className="py-4">
				<Text as="div" tone="muted" className="text-xs/5">
					<Flex
						direction={{ initial: 'col', sm: 'row' }}
						align={{ initial: 'start', sm: 'center' }}
						justify="between"
						gap={{ initial: 'sm', sm: 'xl' }}
					>
						<FooterStatus counting={counting} updated={updated} />

						<span className="sm:text-end">
							<SourceCredit label="Results" source={results} />

							<SourceCredit label="Maps" source={maps} />
						</span>
					</Flex>
				</Text>
			</Container>
		</footer>
	)
}
