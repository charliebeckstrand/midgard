import { Link } from 'ui/link'
import { Container } from 'ui/structure/container'
import { Flex } from 'ui/structure/flex'
import { COUNTRIES } from '../../countries'
import type { CountryCode } from '../../countries/types'
import type { FooterStatusProps } from './footer-status'
import { FooterStatus } from './footer-status'

/** Props for {@link ElectionsFooter}: the status of the count, and the country of its maps. */
export type ElectionsFooterProps = FooterStatusProps & {
	/** The code of the country of the results, which gives the source of the maps. */
	country: CountryCode
}

/**
 * The footer of each page with results. It holds the status of the count, so
 * no page has a status line. On the left are the age of the newest update and,
 * while votes are counted, an amber dot that pulses, as on a race that is not
 * called ({@link FooterStatus}). On the right are the sources, and each link
 * to a source opens in a new tab. Under 640px the two sides stack.
 */
export function ElectionsFooter({ country, counting, updated }: ElectionsFooterProps) {
	const { maps } = COUNTRIES[country]

	return (
		<footer className="mt-auto border-t border-zinc-950/10 dark:border-white/10">
			<Container
				width="lg"
				padding="lg"
				className="py-4 text-xs/5 text-zinc-500 dark:text-zinc-400"
			>
				<Flex
					direction={{ initial: 'col', sm: 'row' }}
					align={{ initial: 'start', sm: 'center' }}
					justify="between"
					gap={{ initial: 'sm', sm: 'xl' }}
				>
					<FooterStatus counting={counting} updated={updated} />

					<span className="sm:text-end">
						<span className="block">
							Results from{' '}
							<Link
								href="https://civicapi.org"
								target="_blank"
								underline
								className="underline-offset-2"
							>
								civicAPI
							</Link>
							.
						</span>

						<span className="block">
							Maps from the{' '}
							<Link href={maps.href} target="_blank" underline className="underline-offset-2">
								{maps.name}
							</Link>
							.
						</span>
					</span>
				</Flex>
			</Container>
		</footer>
	)
}
