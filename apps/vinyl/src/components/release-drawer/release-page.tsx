'use client'

import { SearchReturnContext } from '../album-panel'
import type { ReleasePanelProps } from './release-panel'
import { ReleasePanel } from './release-panel'

/** Props for {@link ReleasePage}. */
export type ReleasePageProps = Pick<ReleasePanelProps, 'album' | 'onOpenRecord' | 'onLeave'> & {
	/** Goes back to the results. */
	onReturn: () => void
}

/** An album of the catalog in the search, which adds a pressing of it to the collection. */
export function ReleasePage({ onReturn, ...props }: ReleasePageProps) {
	return (
		<SearchReturnContext value={onReturn}>
			<ReleasePanel {...props} />
		</SearchReturnContext>
	)
}
