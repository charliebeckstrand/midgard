/** The look of a record, as a note of the catalog tells it. */
export type VinylLook = {
	/** The names of the colors of the record, such as `red` or `light blue`, the first one first. */
	body: string[]
	/** The colors that are splattered on it. */
	drops: string[]
	/** Whether the colors of the record flow into each other. Else each one has its own part. */
	swirl: boolean
	/** Whether light goes through the colors of the record. */
	sheer: boolean
}

/** The colors that a note can name, as the vinyl shows them. */
const COLORS: Record<string, string> = {
	// Glass, so the page shows through it in each theme.
	clear: '#d4e4ec66',
	black: '#1c1c1f',
	white: '#fafafa',
	ivory: '#f6f0dc',
	cream: '#f3e7c4',
	bone: '#e8e0cc',
	beige: '#d9c7a3',
	tan: '#c8a26b',
	sand: '#d8bd8a',
	brown: '#7a4a28',
	bronze: '#a9713a',
	copper: '#b8693a',
	gold: '#d4a72c',
	golden: '#d4a72c',
	mustard: '#cf9f1b',
	yellow: '#facc15',
	lemon: '#fbe44d',
	amber: '#f59e0b',
	orange: '#f97316',
	peach: '#fdba8c',
	coral: '#fb7a63',
	salmon: '#fa9080',
	red: '#dc2626',
	ruby: '#b0123b',
	crimson: '#b91c3c',
	burgundy: '#6d1430',
	maroon: '#701a1a',
	oxblood: '#5c1418',
	rose: '#f43f5e',
	pink: '#f472b6',
	magenta: '#d61f9c',
	purple: '#7e22ce',
	violet: '#8b5cf6',
	lilac: '#c4a5ec',
	lavender: '#c7b8f5',
	indigo: '#4338ca',
	navy: '#1e2f6b',
	blue: '#2563eb',
	cobalt: '#1546c0',
	cyan: '#22c3e6',
	aqua: '#4fd6de',
	turquoise: '#2cc9b8',
	teal: '#0f8f86',
	mint: '#a3ead0',
	green: '#16a34a',
	emerald: '#0f9d6a',
	lime: '#a3e635',
	olive: '#7c7a26',
	silver: '#b9bec7',
	grey: '#85888f',
	gray: '#85888f',
}

const RAINBOW = ['red', 'orange', 'yellow', 'green', 'blue', 'purple']

const SHEER = /\b(?:clear|transparent|translucent|see[\s-]?through)\b/

const SPLATTER = /splat|spatter|splash|speckl|sprinkl/

const SWIRL = /marbl|swirl|galaxy|smok|haz[ey]|cloud|blend|nebula/

/** A swirl only beside two colors, because a note also tells of the mix of the sound. */
const MIX = /\bmix(?:ed)?\b/

/** The names that have a color word: a day of record sales, and a jazz label. */
const NAMES = /\bblack friday\b|\bblue note\b/g

/** The other parts of a release that have a color, so a clause about one tells nothing of the vinyl. */
const OTHER_PART =
	/\b(?:labels?|sleeves?|covers?|jackets?|text|letter\w*|fonts?|stickers?|obi|inserts?|stamp\w*|print\w*|logos?|ink|box\w*|slipcase|slipmat|posters?|foil|spine|barcode|book\w*|cds?|cassettes?)\b/

/** The word before the clause of a splatter, whose commas can be between its own colors. */
const WITH = /\bwith\b|\bw\//

/** A splatter, and what comes after the next `on`, as in `red splatter on white`. */
const SPLATTER_ON = new RegExp(`^(.*(?:${SPLATTER.source}).*?)\\bon\\b(.*)$`)

/** What ends a clause of a note. */
const CLAUSE_END = /[,()[\]+]|\bin\b|\bon\b/

/** Whether a word names a color, or starts the name of one, as `light` does in `light blue`. */
function isColorWord(word: string): boolean {
	return word === 'light' || word === 'dark' || Object.hasOwn(COLORS, word)
}

/** The names of the colors in a clause, such as `light blue`. */
function colorNames(clause: string): string[] {
	const words = clause.replace(/[/&]/g, ' and ').split(/[^a-z]+/)

	const names = words.flatMap((word, index) => {
		const beside = [words[index - 1] ?? '', words[index + 1] ?? '']

		// In `red/clear`, `clear` is a color. In `clear red` or `red clear`, it tells how the red is.
		if (word === 'clear') {
			return beside.includes('and') && !beside.some(isColorWord) ? word : []
		}

		if (word === 'rainbow') return word

		if (!Object.hasOwn(COLORS, word)) return []

		const [shade] = beside

		return shade === 'light' || shade === 'dark' ? `${shade} ${word}` : word
	})

	// With no color beside it, `clear` or `transparent` is the color.
	return names.length === 0 && SHEER.test(clause) ? ['clear'] : names
}

/**
 * A note with its disc before the splatter, so `red splatter on white` reads as
 * `white with red splatter`. The part after `on` is a disc only when it names a
 * color of the vinyl, which `on 180g vinyl` and `on black sleeve` do not.
 */
function putDiscFirst(note: string): string {
	const [, splatter, disc = ''] = SPLATTER_ON.exec(note) ?? []

	const [clause = ''] = disc.split(WITH)[0]?.split(CLAUSE_END) ?? []

	if (OTHER_PART.test(clause) || colorNames(clause).length === 0) return note

	return `${disc} with ${splatter}`
}

/** The clauses of a note about one disc. */
function readClauses(note: string): string[] {
	const [first = '', ...others] = putDiscFirst(note).split(WITH)

	return [
		...first.split(CLAUSE_END),
		...others.flatMap((part) => (SPLATTER.test(part) ? part : part.split(CLAUSE_END))),
	].filter((clause) => !OTHER_PART.test(clause))
}

/** Each color once, with those of a rainbow in its place. */
function spread(names: readonly string[]): string[] {
	return [...new Set(names.flatMap((name) => (name === 'rainbow' ? RAINBOW : name)))]
}

/** The look of one disc, or `undefined` when its note names no color of the vinyl. */
function readDisc(note: string): VinylLook | undefined {
	const clauses = readClauses(note)

	const splatters = clauses.filter((clause) => SPLATTER.test(clause))

	const body = clauses.filter((clause) => !SPLATTER.test(clause)).flatMap(colorNames)

	const drops: string[] = []

	for (const clause of splatters) {
		const names = colorNames(clause)

		// In `red/black splatter`, the first color is that of the disc. In `clear red
		// splatter`, the disc is clear.
		if (body.length === 0 && names.length > 1) body.push(...names.splice(0, 1))
		else if (body.length === 0 && SHEER.test(clause)) body.push('clear')

		drops.push(...names)
	}

	if (body.length + drops.length === 0) return undefined

	return {
		body: spread(body),
		drops: spread(drops),
		swirl: clauses.some(
			(clause) => SWIRL.test(clause) || (MIX.test(clause) && colorNames(clause).length > 1),
		),
		sheer: ![...body, ...drops].includes('clear') && clauses.some((clause) => SHEER.test(clause)),
	}
}

/**
 * Reads the look of a record from the note of its pressing, such as
 * `transparent red, orange/black splatter`. The catalog has no field for the
 * color, so a person writes it in the note. A note about more than one disc
 * gives the look of the first one that has a color.
 *
 * @returns The look, or `undefined` when the note names no color of the vinyl.
 */
export function readVinylLook(note = ''): VinylLook | undefined {
	const discs = note.toLowerCase().replace(NAMES, '').split(';')

	return discs.map(readDisc).find((look) => look !== undefined)
}

/** The CSS color of a name of a {@link VinylLook}. */
export function vinylPaint(name: string): string {
	const [shade, color = ''] = name.includes(' ') ? name.split(' ') : ['', name]

	const paint = COLORS[color] ?? 'transparent'

	if (shade === '') return paint

	return `color-mix(in oklab, ${paint}, ${shade === 'light' ? 'white' : 'black'} 40%)`
}
