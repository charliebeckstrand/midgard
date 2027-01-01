'use client'

import { useRef } from 'react'
import { Button } from 'ui/button'
import { Control } from 'ui/control'
import { Description } from 'ui/fieldset'
import { Listbox, ListboxDescription, ListboxLabel, ListboxOption, ListboxText } from 'ui/listbox'
import { Flex } from 'ui/structure/flex'
import { Text } from 'ui/text'
import type { Pressing } from '../../types'
import type { PressingName } from '../../utilities/pressing-names'
import { namePressings } from '../../utilities/pressing-names'
import { CoverArt } from '../cover-art'
import { LoadingGrid } from '../loading-grid'

/** One pressing in the list: its cover, and beside it the line that tells it apart over the others. */
function PressingOption({ pressing, name }: { pressing: Pressing; name: PressingName }) {
	return (
		<ListboxOption value={pressing.id}>
			<Flex as="span" align="center" gap="md" className="min-w-0 grow">
				<CoverArt src={pressing.cover?.thumbnail} className="size-10" />

				<ListboxText>
					{/* The end of a long note can name a color, so the note takes more than one line. */}
					<ListboxLabel className="whitespace-normal">
						{[name.name, ...name.newMarks].join(' · ')}
					</ListboxLabel>

					{name.lines.map((line) => (
						<ListboxDescription key={line}>{line}</ListboxDescription>
					))}
				</ListboxText>
			</Flex>
		</ListboxOption>
	)
}

/**
 * A bare control draws no focus ring, so the value draws one. On a coarse pointer, the padding
 * of the text makes the target as high as the row, and this margin takes that back.
 */
const VALUE =
	'w-fit max-w-full rounded-md has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-focus-600 dark:has-focus-visible:outline-focus-500 has-focus-visible:focus-hue pointer-coarse:-my-2.5'

/** Props for {@link PressingField}. */
export type PressingFieldProps = {
	pressings: readonly Pressing[]
	/** The pressing that shows. */
	value: Pressing
	onValueChange: (id: string) => void
	/** Whether the pressings have one barcode, so the scan does not tell which one the reader has. */
	sameBarcode: boolean
	/** Whether the other pressings still load. The end of the list then has a loader. */
	loading: boolean
	/** Reads the other pressings again after a failure. */
	onRetry?: () => void
}

/**
 * The choice of a pressing, as a row with the look of a track. The row has only what tells the
 * pressing apart. The list has all the lines about each pressing, and its cover.
 */
export function PressingField({
	pressings,
	value,
	onValueChange,
	sameBarcode,
	loading,
	onRetry,
}: PressingFieldProps) {
	const field = useRef<HTMLButtonElement>(null)

	const names = namePressings(pressings)

	const shown = names.get(value.id)

	return (
		<div className="shrink-0 border-white/10 border-y py-2.5">
			<Control variant="bare">
				<Flex justify="between" align="center" gap="md">
					<Text as="span" tone="muted" aria-hidden="true">
						Pressing
					</Text>

					{/* The end margin puts the sign of the list in line with the lengths of the tracks. */}
					<div className="-me-1 min-w-0">
						<Listbox
							ref={field}
							aria-label="Pressing"
							value={value.id}
							onValueChange={(id) => id && onValueChange(id)}
							placement="bottom-end"
							displayValue={() => (
								<Flex as="span" className="pointer-coarse:py-2.5">
									{/* In a narrow place, the name that the others share gives its room to what differs. */}
									<span className="min-w-[3ch] shrink-[99] truncate">{shown?.name}</span>
									{shown && shown.marks.length > 0 && (
										<span className="min-w-0 truncate whitespace-pre">
											{['', ...shown.marks].join(' · ')}
										</span>
									)}
								</Flex>
							)}
							className={VALUE}
						>
							{pressings.map((pressing) => {
								const name = names.get(pressing.id)

								return name && <PressingOption key={pressing.id} pressing={pressing} name={name} />
							})}

							{loading && (
								<ListboxOption value="" disabled>
									<LoadingGrid label="Loading pressings" />
								</ListboxOption>
							)}
						</Listbox>
					</div>
				</Flex>

				{sameBarcode && <Description>More than one has this barcode.</Description>}

				{onRetry && (
					<Description role="status">
						{loading ? 'Loading more pressings…' : 'List may be incomplete. '}
						{!loading && (
							<Button
								type="button"
								variant="flush"
								onClick={() => {
									// The button goes away when the read starts.
									field.current?.focus({ preventScroll: true })

									onRetry()
								}}
							>
								Retry
							</Button>
						)}
					</Description>
				)}
			</Control>
		</div>
	)
}
