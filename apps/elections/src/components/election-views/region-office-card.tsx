'use client'

import { writeAddress } from '../../hooks/use-address'
import type { OfficeCardProps } from '../office-card'
import { OfficeCard } from '../office-card'

/** A plain click shows the mounted office at once. A new tab uses the same address. */
export function RegionOfficeCard(props: Pick<OfficeCardProps, 'contest' | 'entries' | 'href'>) {
	return <OfficeCard {...props} onPick={() => writeAddress(props.href, 'push')} />
}
