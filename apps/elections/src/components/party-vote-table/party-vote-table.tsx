'use client'

import { Heading } from 'ui/heading'
import { useIntl } from 'ui/primitives/intl'
import { Flex } from 'ui/structure/flex'
import { Stack } from 'ui/structure/stack'
import { Swatch } from 'ui/swatch'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from 'ui/table'
import { COUNTRIES } from '../../countries'
import type { CountryCode } from '../../countries/types'
import type { PartyVote } from '../../types'
import { SHARE_DIGITS, percentText } from '../../utilities/race-math'
import { partyVoteRows } from '../../utilities/results'

/** Props for {@link PartyVoteTable}. */
export type PartyVoteTableProps = {
	/** The code of the country of the election, which names the regions. */
	country: CountryCode
	/** The party vote, most votes first. */
	parties: readonly PartyVote[]
}

/**
 * The party vote of a chamber whose seats come from it: the share of each party
 * that holds a seat, with its seats from the regions, from its list, and in all.
 * The parties with no seat are one row, at the end (`partyVoteRows`).
 */
export function PartyVoteTable({ country, parties }: PartyVoteTableProps) {
	const intl = useIntl()

	const { region } = COUNTRIES[country]

	return (
		<section>
			<Stack gap="sm">
				<Heading level={2}>Party vote</Heading>

				<Table size="sm" tableProps={{ 'aria-label': 'Party vote' }}>
					<TableHead>
						<TableRow>
							<TableHeader>Party</TableHeader>
							<TableHeader className="text-end">Vote</TableHeader>
							<TableHeader className="text-end">{region.label}</TableHeader>
							<TableHeader className="text-end">List</TableHeader>
							<TableHeader className="text-end">Seats</TableHeader>
						</TableRow>
					</TableHead>

					<TableBody>
						{partyVoteRows(parties).map((row) => (
							<TableRow key={row.party}>
								<TableHeader scope="row">
									<Flex as="span" gap="sm">
										<Swatch color={row.slot} />
										{row.party}
									</Flex>
								</TableHeader>
								<TableCell className="text-end tabular-nums">
									{percentText(intl.formatNumber, row.percent, SHARE_DIGITS)}
								</TableCell>
								<TableCell className="text-end tabular-nums">{row.regionSeats}</TableCell>
								<TableCell className="text-end tabular-nums">{row.listSeats}</TableCell>
								<TableCell className="text-end font-semibold tabular-nums">
									{row.regionSeats + row.listSeats}
								</TableCell>
							</TableRow>
						))}
					</TableBody>
				</Table>
			</Stack>
		</section>
	)
}
