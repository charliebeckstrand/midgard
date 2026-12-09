/**
 * Combobox mounts its options behind an `open` gate, so the closed rungs
 * measure the trigger and the query plumbing alone (what a page pays for a
 * combobox nobody has touched) and the open rungs add the rendered options.
 * The virtualized pair mounts the same open panel through `VirtualOptions`.
 * jsdom lays nothing out, so the window keeps the height that it assumes before
 * the scroller measures, and the rung prices the rows of that first window. The
 * browser is where the rows of a real window show. The selection rung times a value change on an open panel alone. Each
 * option reads its selection from a keyed store, so only the two options whose
 * state changes render again, and a regression that reaches every row shows
 * here.
 */

import { Combobox, ComboboxLabel, ComboboxOption } from '../components/combobox'
import { useComboboxDeferredQuery } from '../components/combobox/use-combobox-query'
import { VirtualOptions } from '../primitives/virtual'
import { compareBenches } from './compare'
import type { Option } from './fixtures'
import { comboboxOptions } from './fixtures'
import { mountBenches, rerenderBench } from './harness'

/** The query filter a consumer writes, reading the combobox's own deferred query. */
function useFiltered(all: Option[]): Option[] {
	const deferredQuery = useComboboxDeferredQuery()

	const query = deferredQuery.toLowerCase()

	return query ? all.filter((option) => option.label.toLowerCase().includes(query)) : all
}

function OptionsFor({ options: all }: { options: Option[] }) {
	const filtered = useFiltered(all)

	return (
		<>
			{filtered.map((option) => (
				<ComboboxOption key={option.value} value={option.value}>
					<ComboboxLabel>{option.label}</ComboboxLabel>
				</ComboboxOption>
			))}
		</>
	)
}

function VirtualOptionsFor({ options: all }: { options: Option[] }) {
	const filtered = useFiltered(all)

	return (
		<VirtualOptions items={filtered} estimateSize={36} getOptionId={(option) => option.value}>
			{(option, _index, meta) => (
				<ComboboxOption value={option.value} {...meta}>
					<ComboboxLabel>{option.label}</ComboboxLabel>
				</ComboboxOption>
			)}
		</VirtualOptions>
	)
}

compareBenches('Combobox · closed (options not rendered)', (bench) => {
	mountBenches(
		bench,
		[100, 2_000],
		(count) => `${count.toLocaleString()} options`,
		(count) => (
			<Combobox<string>>
				<OptionsFor options={comboboxOptions(count)} />
			</Combobox>
		),
	)
})

compareBenches('Combobox · open (options rendered)', (bench) => {
	mountBenches(
		bench,
		[100, 500, 2_000],
		(count) => `${count.toLocaleString()} options · open · empty query`,
		(count) => (
			<Combobox<string> open>
				<OptionsFor options={comboboxOptions(count)} />
			</Combobox>
		),
	)
})

compareBenches('Combobox · open · virtualized', (bench) => {
	mountBenches(
		bench,
		[500, 2_000],
		(count) => `${count.toLocaleString()} options · virtualized`,
		(count) => (
			<Combobox<string> open>
				<VirtualOptionsFor options={comboboxOptions(count)} />
			</Combobox>
		),
	)
})

compareBenches('Combobox · open · selection change', (bench) => {
	const options = comboboxOptions(500)

	// Built once, so a rerender reaches the options only through the context.
	const children = <OptionsFor options={options} />

	const valueAt = (iteration: number) => options[iteration % options.length]?.value

	rerenderBench(
		bench,
		'500 options · controlled value moves one row',
		() => (
			<Combobox<string> open value={valueAt(0)}>
				{children}
			</Combobox>
		),
		(rerender, iteration) =>
			rerender(
				<Combobox<string> open value={valueAt(iteration + 1)}>
					{children}
				</Combobox>,
			),
	)
})
