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
import { useOpenFolder } from '../../hooks/use-open-folder'
import { useAddRecord, useHeldRecords } from '../../queries/records-queries'
import type { VinylRecord } from '../../types'
import { emptyRecord } from '../../utilities/empty-record'
import { MAX_TEXT, cutText } from '../../utilities/limits'
import { NAME_RULES } from '../../utilities/name-rules'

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

	const folderId = useOpenFolder()

	const stored = useRef<VinylRecord>(null)

	return (
		<Form
			// A `maxLength` does not cut the text that a field starts with.
			defaultValues={{ title: cutText(entry.title, MAX_TEXT), artist: '' }}
			validate={NAME_RULES}
			// A refused add shows its reason in a toast, and the form stays with its values.
			onSubmit={async ({ title, artist }) => {
				stored.current = await add.mutateAsync({
					...emptyRecord(),
					title: title.trim(),
					artist: artist.trim(),
					barcode: entry.barcode,
					folderId,
				})
			}}
			// A form that another one replaced settles nothing, so its late add opens no record.
			onSettled={(outcome) => {
				if (outcome.ok && stored.current) onAdded(stored.current)
			}}
		>
			<DrawerBody>
				<Columns columns={{ initial: 1, sm: 2 }} gap="xl" align="start" className="pb-6">
					<Field name="title" required>
						<Label>Title</Label>
						<Input maxLength={MAX_TEXT} />
					</Field>

					<Field name="artist" required>
						<Label>Artist</Label>
						<Input maxLength={MAX_TEXT} />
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

/** The drawer that adds a record that the catalog does not have. Give each entry its own key, so that it starts a new form. */
export function HandDrawer({ entry, onClose, onAdded }: HandDrawerProps) {
	const open = entry !== null

	// The entry stays while the drawer closes.
	const shown = useHeldOnClose(entry, open)

	// The form stays on the page, with its add, until the drawer has slid out. An
	// add that ends after the reader closed the drawer opens no record.
	const left = useRef(false)

	const close = () => {
		left.current = true

		onClose()
	}

	const finish = (record: VinylRecord) => {
		if (!left.current) onAdded(record)
	}

	return (
		<Drawer open={open} onOpenChange={(next) => next || close()}>
			<DrawerPanel height="fit">
				<DrawerHeader closable>
					<DrawerTitle>Add by hand</DrawerTitle>
				</DrawerHeader>

				{shown && <HandForm entry={shown} onAdded={finish} />}
			</DrawerPanel>
		</Drawer>
	)
}
