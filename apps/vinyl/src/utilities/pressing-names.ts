import type { Pressing } from '../types'
import { pressingLines } from './pressing-text'

/** How a pressing shows in the list of its album, and on the line of the choice. */
export type PressingName = {
	/** The first line of `pressingLines`. Other pressings can have the same one. */
	name: string
	/**
	 * The one fact that shows on the line of the choice: the last of `marks`, or `name` with no mark.
	 * No earlier mark tells the pressing apart alone. A pressing with another name or another earlier
	 * mark can have the same fact. The number of owners is only in the list.
	 */
	fact: string
	/** What tells it from the pressings with the same name, the most useful fact first. It is empty for a name that no other pressing has. */
	marks: string[]
	/** The marks that the other lines of the pressing do not give. */
	newMarks: string[]
	/** The other lines. */
	lines: string[]
}

type Row = PressingName & { pressing: Pressing }

const COUNT = new Intl.NumberFormat('en')

function formatOwners(owners: number | undefined): string | undefined {
	return owners === undefined
		? undefined
		: `${COUNT.format(owners)} ${owners === 1 ? 'owner' : 'owners'}`
}

/** The edition of each row, without the words that all the rows have. */
function readEditions(rows: readonly Row[]): (string | undefined)[] {
	const editions = rows.map(({ pressing }) => pressing.edition ?? [])

	return editions.map(
		(edition) =>
			edition.filter((word) => !editions.every((other) => other.includes(word))).join(', ') ||
			undefined,
	)
}

type Fact = {
	/** Whether the other lines of the pressing do not give the fact. */
	isNew: boolean
	/** Whether only the list gives the fact. */
	listOnly?: boolean
	/** Gives the fact of each row. */
	read: (rows: readonly Row[]) => (string | undefined)[]
}

/** The facts that can tell apart the rows with one name, in the order of use. */
const FACTS: readonly Fact[] = [
	{ isNew: true, read: readEditions },
	{ isNew: false, read: (rows) => rows.map(({ lines }) => lines[0]) },
	{ isNew: false, read: (rows) => rows.map(({ lines }) => lines[1]) },
	{
		isNew: true,
		listOnly: true,
		read: (rows) => rows.map(({ pressing }) => formatOwners(pressing.owners)),
	},
]

/** The rows that still have the same name and marks, each set on its own. */
function groupAlike(rows: readonly Row[]): Row[][] {
	const groups = new Map<string, Row[]>()

	for (const row of rows) {
		const key = [row.name, ...row.marks].join('\n')

		groups.set(key, [...(groups.get(key) ?? []), row])
	}

	return [...groups.values()].filter((group) => group.length > 1)
}

/** Gives each row its fact, if the fact tells the rows apart. */
function markRows(rows: readonly Row[], { isNew, listOnly, read }: Fact): void {
	const facts = read(rows)

	if (new Set(facts).size === 1) return

	for (const [index, row] of rows.entries()) {
		const fact = facts[index]

		if (fact === undefined) continue

		row.marks.push(fact)

		if (isNew) row.newMarks.push(fact)

		if (!listOnly) row.fact = fact
	}
}

/**
 * The name of each pressing of an album, by its id. Discogs can have many pressings with one
 * country, year, and number, so a name that more than one has gets the facts that differ: the
 * edition, then the other lines, and then how many people own it.
 */
export function namePressings(pressings: readonly Pressing[]): ReadonlyMap<string, PressingName> {
	const rows = pressings.map((pressing): Row => {
		const [name = '', ...lines] = pressingLines(pressing)

		return { pressing, name, fact: name, marks: [], newMarks: [], lines }
	})

	for (const fact of FACTS) {
		for (const group of groupAlike(rows)) markRows(group, fact)
	}

	return new Map(rows.map(({ pressing, ...name }) => [pressing.id, name]))
}
