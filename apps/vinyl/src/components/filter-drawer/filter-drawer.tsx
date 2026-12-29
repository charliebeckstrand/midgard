'use client'

import { useState } from 'react'
import { Button } from 'ui/button'
import { Drawer, DrawerBody, DrawerFooter, DrawerHeader, DrawerPanel, DrawerTitle } from 'ui/drawer'
import { Field, Label } from 'ui/fieldset'
import { Listbox, ListboxLabel, ListboxOption } from 'ui/listbox'
import { FormFilters, FormFiltersClear } from 'ui/modules/form'
import type { ColumnsItemProps } from 'ui/structure/columns'
import { Columns, ColumnsItem } from 'ui/structure/columns'
import { Flex } from 'ui/structure/flex'
import { useSharedId } from '../../hooks/use-shared-id'
import type { VinylRecord } from '../../types'
import { formatRecordCount } from '../../utilities/record-count'
import type { FilterKey, RecordFilter } from '../../utilities/record-filter'
import { FILTERS, FILTER_KEYS, filterRecords, listPicks } from '../../utilities/record-filter'
import { PRIVATE_KEY } from '../../utilities/record-sort'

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

	const isShared = useSharedId() !== undefined

	const keys = FILTER_KEYS.filter((key) => !isShared || key !== PRIVATE_KEY)

	const count = filterRecords(records, draft).length

	return (
		// The form holds the footer too, because "Clear filters" reads its fields. It has no box of
		// its own, so on a low screen the body scrolls above the footer.
		<FormFilters<RecordFilter>
			aria-label="Filter"
			value={draft}
			onValueChange={setDraft}
			className="contents"
		>
			<DrawerBody>
				<Columns columns={{ initial: 2, lg: 6 }} gap="xl" align="start" className="pb-6">
					{keys.map((key) => {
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
			</DrawerBody>

			<DrawerFooter>
				<Flex gap="sm" justify="end" full>
					<FormFiltersClear variant="plain">Clear filters</FormFiltersClear>

					<Button color="blue" disabled={count === 0} onClick={() => onFilter(draft)}>
						Show {formatRecordCount(count)}
					</Button>
				</Flex>
			</DrawerFooter>
		</FormFilters>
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
