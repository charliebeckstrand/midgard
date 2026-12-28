'use client'

import { useState } from 'react'
import { useHeldRecords } from '../../queries/records-queries'
import type { FileRecord } from '../../utilities/collection-file'
import { readCollectionFile } from '../../utilities/collection-file'
import { leaveOutHeld } from '../../utilities/import-records'

/** A collection that the user picked. */
export type PickedFile = {
	/** A new one for each pick, because the user can pick the same file twice. */
	id: string
	name: string
	/** How many records the file has. */
	total: number
	/** Its records that the collection does not have. */
	records: FileRecord[]
	/** How many of its records are not on vinyl. */
	others: number
}

/** The props of an upload that takes one collection file. The upload goes when it has one, and a new one takes its place. */
export function useFilePick(onPick: (file: PickedFile) => void) {
	const [refused, setRefused] = useState(false)

	const held = useHeldRecords() ?? []

	const pick = async (file: File) => {
		const collection = readCollectionFile(await file.text())

		if (collection === undefined || collection.records.length + collection.others === 0) {
			setRefused(true)

			return
		}

		const { records, others } = collection

		onPick({
			id: crypto.randomUUID(),
			name: file.name,
			total: records.length + others,
			records: leaveOutHeld(
				records.map((record) => ({ record })),
				held,
			).map(({ record }) => record),
			others,
		})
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
