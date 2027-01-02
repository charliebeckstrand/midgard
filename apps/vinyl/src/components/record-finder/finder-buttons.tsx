'use client'

import { ScanBarcode, Search } from 'lucide-react'
import { Button } from 'ui/button'
import { Icon } from 'ui/icon'
import { IconButton } from 'ui/icon-button'
import { Flex } from 'ui/structure/flex'
import { useFinderPress } from './context'

/** The search in the header. A button in its field opens the scanner. */
export function HeaderFinder() {
	return (
		<IconButton
			variant="flush"
			icon={Search}
			aria-label="Search"
			{...useFinderPress('openSearch')}
		/>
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
