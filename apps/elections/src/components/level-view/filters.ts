import { fromIsoDay, toIsoDay } from 'ui/core'
import type { DatePickerRelativePreset, DatePickerRelativeValue } from 'ui/date-picker'
import type { ListedElection } from '../../utilities/levels'

export type Filter = {
	country: string | null
	date: DatePickerRelativeValue[] | null
	status: string | null
}

export const emptyFilter: Filter = { country: null, date: null, status: null }

/** Include future elections through the last day of each period. */
export const presets: DatePickerRelativePreset[] = [
	{
		id: 'this-week',
		label: 'This week',
		resolve(now) {
			const sunday = now.getDate() - now.getDay()
			return {
				from: new Date(now.getFullYear(), now.getMonth(), sunday),
				to: new Date(now.getFullYear(), now.getMonth(), sunday + 6),
			}
		},
	},
	{
		id: 'this-month',
		label: 'This month',
		resolve: (now) => month(now.getFullYear(), now.getMonth()),
	},
	{
		id: 'last-month',
		label: 'Last month',
		resolve: (now) => month(now.getFullYear(), now.getMonth() - 1),
	},
	{ id: 'this-year', label: 'This year', resolve: (now) => year(now.getFullYear()) },
	{ id: 'last-year', label: 'Last year', resolve: (now) => year(now.getFullYear() - 1) },
]

function month(y: number, m: number) {
	return { from: new Date(y, m, 1), to: new Date(y, m + 1, 0) }
}

function year(y: number) {
	return { from: new Date(y, 0, 1), to: new Date(y, 11, 31) }
}

/** An exact day takes precedence over the year of an old link. */
function readDate(params: URLSearchParams) {
	const date = params.get('date')
	const legacy = params.get('year')
	if (!date) return legacy && /^[1-9]\d{3}$/.test(legacy) ? [year(Number(legacy))] : null
	try {
		const from = fromIsoDay(date)
		const to = fromIsoDay(params.get('through') ?? date)
		return from <= to ? [{ from, to }] : null
	} catch {
		return null
	}
}

export function readFilter(params: URLSearchParams): Filter {
	return { country: params.get('country'), date: readDate(params), status: params.get('status') }
}

export function filterCount(filter: Filter) {
	return Number(!!filter.country) + Number(!!filter.date?.length) + Number(!!filter.status)
}

export function filterParams({ country, date, status }: Filter) {
	const span = date?.[0]
	const first = span ? toIsoDay(span.from) : null
	const last = span ? toIsoDay(span.to) : null
	return { country, date: first, through: last === first ? null : last, status }
}

export function matchingElections(elections: readonly ListedElection[], filter: Filter) {
	const { country, date, through, status } = filterParams(filter)
	return elections.filter((election) => {
		if (country && country !== election.country) return false
		if (status && status !== election.status) return false
		return !date || (date <= election.date && election.date <= (through ?? date))
	})
}
