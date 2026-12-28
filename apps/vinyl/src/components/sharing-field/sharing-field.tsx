'use client'

import { Field, Label } from 'ui/fieldset'
import { Listbox, ListboxDescription, ListboxLabel, ListboxOption } from 'ui/listbox'
import { useSharedId } from '../../hooks/use-shared-id'
import { useHeldSharing, useSaveSharing } from '../../queries/sharing-queries'

type Visibility = 'public' | 'private'

/** The name of each choice, and who then sees the collection. */
const CHOICES: Readonly<Record<Visibility, { label: string; readers: string }>> = {
	public: { label: 'Public', readers: 'Anyone with the link' },
	private: { label: 'Private', readers: 'Only you' },
}

/** The setting of who sees the collection. A shared page has none, because it can be that of another user. */
export function SharingField() {
	const isShared = useSharedId() !== undefined

	const sharing = useHeldSharing()

	const save = useSaveSharing()

	if (isShared || sharing === undefined) return null

	const isPublic = save.isPending ? save.variables : sharing.isPublic

	return (
		<Field>
			<Label>Visibility</Label>

			<Listbox<Visibility>
				value={isPublic ? 'public' : 'private'}
				onValueChange={(next) => next && save.mutate(next === 'public')}
				displayValue={(choice) => CHOICES[choice].label}
			>
				{(Object.keys(CHOICES) as Visibility[]).map((choice) => (
					<ListboxOption key={choice} value={choice}>
						<ListboxLabel>{CHOICES[choice].label}</ListboxLabel>
						<ListboxDescription>{CHOICES[choice].readers}</ListboxDescription>
					</ListboxOption>
				))}
			</Listbox>
		</Field>
	)
}
