import { useSyncExternalStore } from 'react'
import { Field, Label } from 'ui/fieldset'
import { Listbox, ListboxLabel, ListboxOption } from 'ui/listbox'
import type { MessageDescriptor } from 'ui/primitives/intl'
import { defineMessages, useIntl } from 'ui/primitives/intl'
import { intlMessages } from '../../primitives/intl/intl-messages.ts'

// The direction of the docs: a setting that lays out the whole site left to
// right or right to left, so a reader can check each page in a right-to-left
// app. The root `LocaleProvider` of the shell (`root.tsx`) takes the choice as
// its `dir`. The provider writes it on the element that holds the shell, and
// opens a direction scope, so each portal also takes it. A `dir` on the root
// element does not work: the provider sets the direction of its locale on the
// element in it, and that direction wins.
//
// "System" is the default. It gives the provider no `dir`, so the shell takes
// the direction of the language of the page. Each language of the docs is left
// to right, so "System" is left to right.
//
// The choice is a check, not a preference, so it is not stored. It stays while
// the tab shows the docs, and a reload starts at "System".

/** The choices of the setting. */
type Direction = 'system' | 'ltr' | 'rtl'

const messages = defineMessages({
	label: {
		id: 'docs.direction.label',
		defaultMessage: 'Direction',
		description:
			'The label of the setting that lays out the docs site left to right or right to left.',
	},
	ltr: {
		id: 'docs.direction.ltr',
		defaultMessage: 'Left to right',
		description: 'The option of the direction setting that lays out the site left to right.',
	},
	rtl: {
		id: 'docs.direction.rtl',
		defaultMessage: 'Right to left',
		description: 'The option of the direction setting that lays out the site right to left.',
	},
})

// "System" shows the message of ui that each System choice of the settings shows.
const DIRECTIONS: { label: MessageDescriptor; value: Direction }[] = [
	{ label: intlMessages.system, value: 'system' },
	{ label: messages.ltr, value: 'ltr' },
	{ label: messages.rtl, value: 'rtl' },
]

// The choice, for the tab. The server render and the hydration render use
// "System", as the server does not know the choice.
let current: Direction = 'system'

const listeners = new Set<() => void>()

function subscribe(listener: () => void): () => void {
	listeners.add(listener)

	return () => listeners.delete(listener)
}

function readChoice(): Direction {
	return current
}

function readServerChoice(): Direction {
	return 'system'
}

/** Sets the choice, and tells each reader. */
function setDirection(choice: Direction): void {
	current = choice

	for (const listener of listeners) listener()
}

/** The choice of the setting. */
function useChoice(): Direction {
	return useSyncExternalStore(subscribe, readChoice, readServerChoice)
}

/**
 * The direction that the reader chooses in the settings, or `undefined` for
 * "System". Give it to the root `LocaleProvider` as its `dir`.
 */
export function useDocsDirection(): Exclude<Direction, 'system'> | undefined {
	const choice = useChoice()

	return choice === 'system' ? undefined : choice
}

/**
 * The picker of the direction in the settings. It shows the choice of the tab,
 * so it shows the choice again when the settings open again.
 */
export function DirectionListbox() {
	const intl = useIntl()

	const choice = useChoice()

	const labelFor = (value: Direction): string => {
		const option = DIRECTIONS.find((candidate) => candidate.value === value)

		return option ? intl.formatMessage(option.label) : value
	}

	return (
		<Field>
			<Label>{intl.formatMessage(messages.label)}</Label>
			<Listbox<Direction>
				value={choice}
				displayValue={labelFor}
				placement="bottom-start"
				onValueChange={(next) => {
					if (next) setDirection(next)
				}}
			>
				{DIRECTIONS.map((option) => (
					<ListboxOption key={option.value} value={option.value}>
						<ListboxLabel>{intl.formatMessage(option.label)}</ListboxLabel>
					</ListboxOption>
				))}
			</Listbox>
		</Field>
	)
}
