'use client'

import { Button } from 'ui/button'
import { useImportPress } from './context'

/** The import in a collection with no record, under the search and the scanner. */
export function StartImport() {
	return (
		<Button variant="plain" {...useImportPress()}>
			Import
		</Button>
	)
}
