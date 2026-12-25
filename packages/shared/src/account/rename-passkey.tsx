'use client'

import { Pencil } from 'lucide-react'
import { useState } from 'react'
import { Button } from 'ui/button'
import { Dialog, DialogPanel, DialogTrigger } from 'ui/dialog'
import { Field, Label } from 'ui/fieldset'
import { Icon } from 'ui/icon'
import { Input } from 'ui/input'
import type { Passkey } from './account-api'
import { useRenamePasskey } from './account-queries'
import { DialogForm } from './dialog-form'

type RenamePasskeyProps = {
	passkey: Passkey
	/** The name that the list shows, for the accessible name of the button. */
	label: string
}

/** Button that opens a dialog with the name of a passkey. */
export function RenamePasskey({ passkey, label }: RenamePasskeyProps) {
	const rename = useRenamePasskey()
	const [open, setOpen] = useState(false)

	return (
		<Dialog open={open} onOpenChange={setOpen}>
			<DialogTrigger>
				<Button variant="plain" color="blue" size="sm" aria-label={`Rename ${label}`}>
					<Icon icon={<Pencil />} />
				</Button>
			</DialogTrigger>

			<DialogPanel>
				<DialogForm<{ name: string }>
					title="Rename this passkey"
					defaultValues={{ name: passkey.name ?? '' }}
					save={async ({ name }) => {
						await rename.mutateAsync({ id: passkey.id, name: name.trim() })

						setOpen(false)
					}}
					submitLabel="Save"
				>
					<Field name="name" required>
						<Label>Name</Label>
						<Input maxLength={64} placeholder="My iPhone" autoComplete="off" />
					</Field>
				</DialogForm>
			</DialogPanel>
		</Dialog>
	)
}
