'use client'

import { Button } from 'ui/button'
import { cn } from 'ui/core'
import { Flex } from 'ui/structure/flex'
import { Text } from 'ui/text'
import { useHeldRecords, useRemoveRecords } from '../../queries/records-queries'
import { CoverArt } from '../cover-art'

/** The last record that a scan added, over the camera, with the way to take it back. It goes away with the record. */
export function AddedCard({ id }: { id: string | null }) {
	const record = useHeldRecords()?.find((one) => one.id === id)

	const remove = useRemoveRecords()

	return (
		<div
			role="status"
			// The card is the last part of the scanner, so it keeps clear of the edge of the screen.
			className={cn(
				'relative z-10 px-6',
				record && 'pb-[max(--spacing(6),env(safe-area-inset-bottom))]',
			)}
		>
			{record && (
				<Flex align="center" gap="md" className="rounded-xl bg-zinc-900 p-3 ring-1 ring-white/10">
					<CoverArt src={record.cover?.thumbnail} className="size-12" />

					<div className="min-w-0 grow">
						<Text as="div" className="truncate font-medium">
							{record.title}
						</Text>

						<Text as="div" tone="success">
							Added
						</Text>
					</div>

					<Button
						variant="plain"
						loading={remove.isPending}
						onClick={() => remove.mutate([record])}
					>
						Undo
					</Button>
				</Flex>
			)}
		</div>
	)
}
