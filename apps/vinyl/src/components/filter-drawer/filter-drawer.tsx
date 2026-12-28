'use client'

import { useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { Button } from 'ui/button'
import { Drawer, DrawerBody, DrawerFooter, DrawerHeader, DrawerPanel, DrawerTitle } from 'ui/drawer'
import { Field, Label } from 'ui/fieldset'
import { Listbox, ListboxLabel, ListboxOption } from 'ui/listbox'
import { FormFilters } from 'ui/modules/form'
import type { ColumnsItemProps } from 'ui/structure/columns'
import { Columns, ColumnsItem } from 'ui/structure/columns'
import { Flex } from 'ui/structure/flex'
import type { VinylRecord } from '../../types'
import { formatRecordCount } from '../../utilities/record-count'
import type { FilterKey, RecordFilter } from '../../utilities/record-filter'
import {
	FILTERS,
	FILTER_KEYS,
	filterRecords,
	hasPicks,
	listPicks,
} from '../../utilities/record-filter'

/** Props for {@link FilterDrawer}. */
export type FilterDrawerProps = {
	open: boolean
	onClose: () => void
	/** The records to filter, which give the picks of each field. */
	records: readonly VinylRecord[]
	/** The present filter of the records. */
	filter: RecordFilter
	/** Fires with the filter that the user made. */
	onFilter: (filter: RecordFilter) => void
}

/** The fields that are wider than the others, so that the five fill two columns on a phone and six on a wide screen. */
const SPANS: Partial<Record<FilterKey, ColumnsItemProps['span']>> = {
	decade: { initial: 2, lg: 1 },
	genre: { initial: 1, lg: 2 },
}

/** The fields, and the button that tells how many records they leave. The records change only on its press. */
function FilterForm({ records, filter, onFilter }: Omit<FilterDrawerProps, 'open' | 'onClose'>) {
	const [draft, setDraft] = useState(filter)

	const count = filterRecords(records, draft).length

	const canClear = hasPicks(draft)

	const showButton = useRef<HTMLButtonElement>(null)

	return (
		<>
			<DrawerBody>
				<FormFilters<RecordFilter> aria-label="Filter" value={draft} onValueChange={setDraft}>
					<Columns columns={{ initial: 2, lg: 6 }} gap="xl" align="start" className="pb-6">
						{FILTER_KEYS.map((key) => {
							const { label, toText } = FILTERS[key]

							// The filter and not the draft, so that a pick stays in its list after the user removes it.
							const picks = listPicks(key, records, filter)

							return (
								<ColumnsItem key={key} span={SPANS[key] ?? 1}>
									<Field name={key} disabled={picks.length === 0}>
										<Label>{label}</Label>

										<Listbox<string> multiple placeholder="Any" displayValue={toText}>
											{picks.map((pick) => (
												<ListboxOption key={pick} value={pick}>
													<ListboxLabel>{toText(pick)}</ListboxLabel>
												</ListboxOption>
											))}
										</Listbox>
									</Field>
								</ColumnsItem>
							)
						})}
					</Columns>
				</FormFilters>
			</DrawerBody>

			<DrawerFooter>
				<Flex gap="sm" justify="end" full>
					{canClear && (
						<Button
							variant="plain"
							onClick={() => {
								flushSync(() => setDraft({}))

								// This button goes with the picks, so the focus goes to the one that stays.
								showButton.current?.focus()
							}}
						>
							Clear filters
						</Button>
					)}

					<Button
						ref={showButton}
						color="blue"
						disabled={canClear && count === 0}
						onClick={() => onFilter(draft)}
					>
						Show {formatRecordCount(count)}
					</Button>
				</Flex>
			</DrawerFooter>
		</>
	)
}

/** The drawer that filters the collection. A close with no press of its button changes nothing. */
export function FilterDrawer({ open, onClose, ...form }: FilterDrawerProps) {
	return (
		<Drawer open={open} onOpenChange={(next) => next || onClose()}>
			<DrawerPanel height="fit">
				<DrawerHeader closable>
					<DrawerTitle>Filter</DrawerTitle>
				</DrawerHeader>

				<FilterForm {...form} />
			</DrawerPanel>
		</Drawer>
	)
}
