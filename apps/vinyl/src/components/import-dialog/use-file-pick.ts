'use client'

import { useState } from 'react'
import { useHeldRecords } from '../../queries/records-queries'
import type { VinylRecord } from '../../types'
import type { FileRecord } from '../../utilities/collection-file'
import { readCollectionFile } from '../../utilities/collection-file'

/** A collection that the user picked. */
export type PickedFile = {
	/** A new one for each pick, because the user can pick the same file twice. */
	id: string
	name: string
	/** Its vinyl records. */
	records: FileRecord[]
	/** How many of its records are not on vinyl. */
	others: number
	/** The collection at the time of the pick. The records that an import adds do not change the preview. */
	held: readonly VinylRecord[]
}

/** The props of an upload that takes one collection file. The upload goes when it has one, and a new one takes its place. */
export function useFilePick(onPick: (file: PickedFile) => void) {
	const [refused, setRefused] = useState(false)

	const held = useHeldRecords() ?? []

	const pick = async (file: File) => {
		// The browser cannot read a file that is gone, and then there is no collection too.
		const collection = readCollectionFile(await file.text().catch(() => ''))

		if (collection === undefined || collection.records.length + collection.others === 0) {
			setRefused(true)

			return
		}

		onPick({ id: crypto.randomUUID(), name: file.name, held, ...collection })
	}

	return {
		accept: '.csv,text/csv',
		value: null,
		invalid: refused,
		onAccept: ([file]: File[]) => {
			if (file) void pick(file)
		},
		onReject: () => setRefused(true),
		// One text for a file of another type and for a CSV file with another content.
		invalidMessage: null,
	}
}
