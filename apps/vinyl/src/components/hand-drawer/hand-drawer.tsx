'use client'

import { useRef } from 'react'
import { Button } from 'ui/button'
import {
	Drawer,
	DrawerBody,
	DrawerClose,
	DrawerFooter,
	DrawerHeader,
	DrawerPanel,
	DrawerTitle,
} from 'ui/drawer'
import { Field, Label } from 'ui/fieldset'
import { useHeldOnClose } from 'ui/hooks'
import { Input } from 'ui/input'
import { Form, FormSubmit } from 'ui/modules/form'
import { Columns } from 'ui/structure/columns'
import { Flex } from 'ui/structure/flex'
import { useAddRecord, useHeldRecords } from '../../queries/records-queries'
import type { VinylRecord } from '../../types'

/** What the search already knows about a record that the catalog does not have. */
export type HandEntry = {
	title: string
	barcode?: string
}

/** Props for {@link HandDrawer}. */
export type HandDrawerProps = {
	/** The start of the record, or `null` to close the drawer. */
	entry: HandEntry | null
	onClose: () => void
	/** Fires with the stored record. */
	onAdded: (record: VinylRecord) => void
}

/** The two fields that tell a record apart. */
function HandForm({ entry, onAdded }: { entry: HandEntry } & Pick<HandDrawerProps, 'onAdded'>) {
	const add = useAddRecord()

	const held = useHeldRecords()

	const stored = useRef<VinylRecord>(null)

	return (
		<Form
			defaultValues={{ title: entry.title, artist: '' }}
			validate={{
				title: (title) => (title.trim() === '' ? 'Enter the title.' : undefined),
				artist: (artist) => (artist.trim() === '' ? 'Enter the artist.' : undefined),
			}}
			// A refused add shows its reason in a toast, and the form stays with its values.
			onSubmit={async ({ title, artist }) => {
				stored.current = await add.mutateAsync({
					title: title.trim(),
					artist: artist.trim(),
					barcode: entry.barcode,
					genres: [],
					tracks: [],
					photos: [],
					rating: 0,
				})
			}}
			// An add that ends after the form closed settles nothing, so it opens no
			// record over the page or over the next form.
			onSettled={(outcome) => {
				if (outcome.ok && stored.current) onAdded(stored.current)
			}}
		>
			<DrawerBody>
				<Columns columns={{ initial: 1, sm: 2 }} gap="xl" align="start" className="pb-6">
					<Field name="title" required>
						<Label>Title</Label>
						<Input />
					</Field>

					<Field name="artist" required>
						<Label>Artist</Label>
						<Input />
					</Field>
				</Columns>
			</DrawerBody>

			<DrawerFooter>
				<Flex gap="sm" justify="end" full>
					<DrawerClose>
						<Button type="button" variant="plain">
							Cancel
						</Button>
					</DrawerClose>

					{/* An add before the page has its list has no list to go into. */}
					<FormSubmit disabled={held === undefined}>Add</FormSubmit>
				</Flex>
			</DrawerFooter>
		</Form>
	)
}

/** The drawer that adds a record that the catalog does not have. */
export function HandDrawer({ entry, onClose, onAdded }: HandDrawerProps) {
	const open = entry !== null

	// The entry stays while the drawer closes.
	const shown = useHeldOnClose(entry, open)

	return (
		<Drawer open={open} onOpenChange={(next) => next || onClose()}>
			<DrawerPanel height="fit">
				<DrawerHeader closable>
					<DrawerTitle>Add by hand</DrawerTitle>
				</DrawerHeader>

				{shown && (
					<HandForm
						// A new entry over an open form, and each open, start a new form.
						key={`${open}:${shown.title}:${shown.barcode}`}
						entry={shown}
						onAdded={onAdded}
					/>
				)}
			</DrawerPanel>
		</Drawer>
	)
}
