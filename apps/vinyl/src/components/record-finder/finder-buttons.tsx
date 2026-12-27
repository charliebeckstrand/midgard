'use client'

import { ScanBarcode, Search } from 'lucide-react'
import { Button } from 'ui/button'
import { Icon } from 'ui/icon'
import { IconButton } from 'ui/icon-button'
import { Flex } from 'ui/structure/flex'
import { useFinderPress } from './context'

/** The scanner and the search in the header. */
export function HeaderFinder() {
	return (
		<>
			<IconButton icon={ScanBarcode} aria-label="Scan" {...useFinderPress('openScan')} />

			<IconButton icon={Search} aria-label="Search" {...useFinderPress('openSearch')} />
		</>
	)
}

/** The search and the scanner in a collection with no record. */
export function StartFinder() {
	return (
		<Flex gap="sm">
			<Button variant="outline" {...useFinderPress('openSearch')}>
				<Icon icon={<Search />} />
				Search
			</Button>

			<Button color="blue" {...useFinderPress('openScan')}>
				<Icon icon={<ScanBarcode />} />
				Scan
			</Button>
		</Flex>
	)
}
