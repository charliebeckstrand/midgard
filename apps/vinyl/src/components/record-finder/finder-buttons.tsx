'use client'

import { ScanBarcode, Search } from 'lucide-react'
import { Button } from 'ui/button'
import { Icon } from 'ui/icon'
import { IconButton } from 'ui/icon-button'
import { Flex } from 'ui/structure/flex'
import { useSharedId } from '../../hooks/use-shared-id'
import { useFinderPress } from './context'

/** The scanner and the search in the header. A shared page adds no record, and so has no scanner. */
export function HeaderFinder() {
	const isShared = useSharedId() !== undefined

	const scanPress = useFinderPress('openScan')

	const searchPress = useFinderPress('openSearch')

	return (
		<>
			{!isShared && (
				<IconButton variant="flush" icon={ScanBarcode} aria-label="Scan" {...scanPress} />
			)}

			<IconButton variant="flush" icon={Search} aria-label="Search" {...searchPress} />
		</>
	)
}

/** The search and the scanner in a collection with no record. */
export function StartFinder() {
	return (
		<Flex gap="sm">
			<Button {...useFinderPress('openSearch')}>
				<Icon icon={<Search />} />
				Search
			</Button>

			<Button variant="soft" {...useFinderPress('openScan')}>
				<Icon icon={<ScanBarcode />} />
				Scan
			</Button>
		</Flex>
	)
}
