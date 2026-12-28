'use client'

import { Field, Label } from 'ui/fieldset'
import { Listbox, ListboxLabel, ListboxOption } from 'ui/listbox'
import { useSharedId } from '../../hooks/use-shared-id'
import { useHeldSharing, useSaveSharing } from '../../queries/sharing-queries'

type Visibility = 'public' | 'private'

/** The name of each choice. Anyone with the link sees a public collection, and only its owner sees a private one. */
const CHOICES: Readonly<Record<Visibility, string>> = { public: 'Public', private: 'Private' }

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
				displayValue={(choice) => CHOICES[choice]}
			>
				{(Object.keys(CHOICES) as Visibility[]).map((choice) => (
					<ListboxOption key={choice} value={choice}>
						<ListboxLabel>{CHOICES[choice]}</ListboxLabel>
					</ListboxOption>
				))}
			</Listbox>
		</Field>
	)
}
