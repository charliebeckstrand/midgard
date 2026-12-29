'use client'

import type { RefObject } from 'react'
import { useRef } from 'react'
import { Button } from 'ui/button'
import {
	Dialog,
	DialogBody,
	DialogClose,
	DialogFooter,
	DialogHeader,
	DialogPanel,
	DialogTitle,
} from 'ui/dialog'
import { Field, Label } from 'ui/fieldset'
import { useHeldOnClose } from 'ui/hooks'
import { Input } from 'ui/input'
import { Form, FormError, FormSubmit } from 'ui/modules/form'
import { Stack } from 'ui/structure/stack'
import type { AddedFolder } from '../../queries/folders-queries'
import { useAddFolder, useHeldFolders, useRenameFolder } from '../../queries/folders-queries'
import type { VinylFolder, VinylRecord } from '../../types'

/** The most characters of the name of a folder. A longer one does not fit in a menu. */
const MAX_NAME = 100

/** What the dialog names: a folder that the user has, or a new one with the records that go into it. */
export type FolderNaming =
	| { folder: VinylFolder }
	| {
			folder?: undefined
			records: readonly VinylRecord[]
			/** Fires with the new folder. */
			onAdded: (added: AddedFolder) => void
	  }

/** Props for {@link NameDialog}. */
export type NameDialogProps = {
	/** What to name, or `undefined` to close the dialog. */
	naming?: FolderNaming
	onClose: () => void
}

/** Props for {@link NameForm}. */
type NameFormProps = {
	naming: FolderNaming
	field: RefObject<HTMLInputElement | null>
	onClose: () => void
}

/** The name of a folder, and the button that saves it. */
function NameForm({ naming, field, onClose }: NameFormProps) {
	const add = useAddFolder()

	const rename = useRenameFolder()

	// The cache of a page that still loads its folders has no list for a new one.
	const isLoaded = useHeldFolders() !== undefined

	const added = useRef<AddedFolder>(null)

	const save = async (name: string) => {
		if (naming.folder) await rename.mutateAsync({ ...naming.folder, name })
		else added.current = await add.mutateAsync({ name, records: naming.records })
	}

	return (
		<Form
			defaultValues={{ name: naming.folder?.name ?? '' }}
			onSubmit={({ name }) =>
				save(name.trim()).then(
					() => undefined,
					(error: Error) => ({ formError: error.message }),
				)
			}
			onSettled={(outcome) => {
				if (!outcome.ok) return

				onClose()

				if (!naming.folder && added.current) naming.onAdded(added.current)
			}}
		>
			<DialogBody>
				<Stack gap="lg">
					<FormError />

					<Field name="name" required>
						<Label>Name</Label>
						<Input ref={field} maxLength={MAX_NAME} autoComplete="off" />
					</Field>
				</Stack>
			</DialogBody>

			<DialogFooter>
				<DialogClose>
					<Button type="button" variant="plain">
						Cancel
					</Button>
				</DialogClose>

				{naming.folder ? (
					<FormSubmit color="blue">Save</FormSubmit>
				) : (
					<FormSubmit disabled={!isLoaded}>Create</FormSubmit>
				)}
			</DialogFooter>
		</Form>
	)
}

/** The dialog that names a new folder, or gives a folder a new name. */
export function NameDialog({ naming, onClose }: NameDialogProps) {
	const open = naming !== undefined

	// The title and the form stay while the dialog closes.
	const shown = useHeldOnClose(naming, open)

	const field = useRef<HTMLInputElement>(null)

	return (
		<Dialog open={open} onOpenChange={(next) => next || onClose()}>
			<DialogPanel width="sm" footer={false} initialFocus={field}>
				<DialogHeader closable>
					<DialogTitle>{shown?.folder ? 'Rename folder' : 'New folder'}</DialogTitle>
				</DialogHeader>

				{shown && <NameForm naming={shown} field={field} onClose={onClose} />}
			</DialogPanel>
		</Dialog>
	)
}
