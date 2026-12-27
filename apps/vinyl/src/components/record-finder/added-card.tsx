'use client'

import { Button } from 'ui/button'
import { Flex } from 'ui/structure/flex'
import { Text } from 'ui/text'
import { useHeldRecords, useRemoveRecords } from '../../queries/records-queries'
import { coverUrl } from '../../utilities/cover-url'
import { CoverArt } from '../cover-art'

/** The last record that a scan added, over the camera, with the way to take it back. It goes away with the record. */
export function AddedCard({ id }: { id: string | null }) {
	const record = useHeldRecords()?.find((one) => one.id === id)

	const remove = useRemoveRecords()

	return (
		<div role="status" className="relative z-10 px-6">
			{record && (
				<Flex align="center" gap="md" className="rounded-xl bg-zinc-900 p-3 ring-1 ring-white/10">
					<CoverArt src={record.cover && coverUrl(record.cover, 250)} className="size-12" />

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
						onClick={() => remove.mutate([record.id])}
					>
						Undo
					</Button>
				</Flex>
			)}
		</div>
	)
}
