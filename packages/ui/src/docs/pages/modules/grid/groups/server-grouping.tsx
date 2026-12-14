import { useEffect, useRef, useState } from 'react'
import type { GridColumn, GridGroupHeaderRow } from 'ui/modules/grid'
import { Grid } from 'ui/modules/grid'
import { countries as countryWords } from '../../../../data/commerce.ts'
import { person } from '../../../../data/people.ts'
import { MoneyText } from '../data.tsx'

// One row shape for both kinds of row from the server. A group header has the
// `group` marker, and its sums in the fields of a row.
type Order = {
	id: string
	country: string
	customer?: string
	orders: number
	revenue: number
	group?: { key: string; count: number }
}

const countries = Object.values(countryWords)

// The data of the mock server, by country.
const customersByCountry: Record<string, Order[]> = Object.fromEntries(
	countries.map((country, countryIndex) => [
		country,
		Array.from({ length: 4 + (countryIndex % 2) }, (_, i) => ({
			id: `${country}:${i + 1}`,
			country,
			customer: person(countryIndex * 10 + i + 1).name,
			orders: ((countryIndex + 2) * (i + 3)) % 17,
			revenue: 480 * (countryIndex + 1) + 315 * i,
		})),
	]),
)

// Each request of the mock server resolves after a short time.
function respond<T>(value: T): Promise<T> {
	return new Promise((resolve) => setTimeout(() => resolve(value), 500))
}

// The group headers: one row for each country, with the count and the sums.
const fetchGroups = () =>
	respond(
		countries.map((country): Order => {
			const children = customersByCountry[country] ?? []

			return {
				id: `group:${country}`,
				country,
				orders: children.reduce((sum, row) => sum + row.orders, 0),
				revenue: children.reduce((sum, row) => sum + row.revenue, 0),
				group: { key: country, count: children.length },
			}
		}),
	)

const fetchChildren = (country: string) => respond(customersByCountry[country] ?? [])

const fetchRows = () => respond(Object.values(customersByCountry).flat())

const orderColumns: GridColumn<Order>[] = [
	// A `groupable` column has a button on its header that groups by it. It is
	// sortable too, so a sort moves the groups. Manual grouping makes the sort of
	// each other column manual, and the mock server does not sort, so those
	// columns do not sort.
	{
		id: 'country',
		title: 'Country',
		groupable: true,
		sortable: true,
		cell: (row) => row.country,
		value: (row) => row.country,
	},
	{
		id: 'customer',
		title: 'Customer',
		sortable: false,
		cell: (row) => row.customer ?? '',
		value: (row) => row.customer,
	},
	{
		id: 'orders',
		title: 'Orders',
		sortable: false,
		cell: (row) => String(row.orders),
		value: (row) => row.orders,
		aggregate: 'sum',
	},
	{
		id: 'revenue',
		title: 'Revenue',
		sortable: false,
		cell: (row) => <MoneyText amount={row.revenue} />,
		value: (row) => row.revenue,
		aggregate: 'sum',
		aggregateCell: ({ value }) => <MoneyText amount={Number(value)} />,
	},
]

// A row with the group marker is a group header. Each other row is a leaf.
const groupRow = (row: Order): GridGroupHeaderRow | null =>
	row.group ? { key: row.group.key, value: row.country, count: row.group.count } : null

export default function ServerGrouping() {
	const [rows, setRows] = useState<Order[]>([])

	const [groupedBy, setGroupedBy] = useState<string | number | null>('country')

	const [expanded, setExpanded] = useState<Set<string | number>>(new Set())

	const [loading, setLoading] = useState(true)

	// The groups whose rows arrived. A collapsed group keeps its rows.
	const loaded = useRef(new Set<string | number>())

	// Each grouping is a new epoch. A response from an earlier epoch is stale,
	// so it changes nothing.
	const epoch = useRef(0)

	useEffect(() => {
		const request = epoch.current

		fetchGroups().then((groups) => {
			if (request !== epoch.current) return

			setRows(groups)

			setLoading(false)
		})

		return () => {
			epoch.current += 1
		}
	}, [])

	const regroup = (columnId: string | number | null) => {
		epoch.current += 1

		const request = epoch.current

		setGroupedBy(columnId)

		setExpanded(new Set())

		loaded.current = new Set()

		setLoading(true)

		;(columnId === null ? fetchRows() : fetchGroups()).then((next) => {
			if (request !== epoch.current) return

			setRows(next)

			setLoading(false)
		})
	}

	// The rows of a group go after its header when they arrive.
	const loadChildren = (key: string | number) => {
		if (loaded.current.has(key)) return

		loaded.current.add(key)

		const request = epoch.current

		fetchChildren(String(key)).then((children) => {
			if (request !== epoch.current) return

			setRows((prev) => {
				const index = prev.findIndex((row) => row.group?.key === key) + 1

				return index === 0 ? prev : prev.toSpliced(index, 0, ...children)
			})
		})
	}

	// With `manual`, the server groups the rows: `rows` holds the group headers
	// and the rows of each group that opened.
	return (
		<Grid
			tableProps={{ 'aria-label': 'Orders' }}
			columns={orderColumns}
			rows={rows}
			getKey={(row) => row.id}
			loading={loading}
			groupBy={{
				manual: true,
				value: groupedBy,
				onValueChange: regroup,
				groupRow,
				groupButton: true,
				expanded,
				onExpandedChange: setExpanded,
				onGroupExpand: loadChildren,
			}}
		/>
	)
}
