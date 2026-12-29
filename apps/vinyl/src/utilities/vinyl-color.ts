/** The words for the color of vinyl. `clear` and the like name vinyl with no color of its own. */
const COLORS = [
	'black',
	'white',
	'ivory',
	'cream',
	'bone',
	'beige',
	'tan',
	'sand',
	'brown',
	'bronze',
	'copper',
	'gold',
	'golden',
	'mustard',
	'yellow',
	'lemon',
	'amber',
	'orange',
	'peach',
	'coral',
	'salmon',
	'red',
	'ruby',
	'crimson',
	'burgundy',
	'maroon',
	'oxblood',
	'rose',
	'pink',
	'magenta',
	'purple',
	'violet',
	'lilac',
	'lavender',
	'indigo',
	'navy',
	'blue',
	'cobalt',
	'cyan',
	'aqua',
	'turquoise',
	'teal',
	'mint',
	'green',
	'emerald',
	'lime',
	'olive',
	'silver',
	'grey',
	'gray',
	'rainbow',
	'clear',
	'transparent',
	'translucent',
	String.raw`see[\s-]?through`,
]

const COLOR = new RegExp(String.raw`\b(?:${COLORS.join('|')})\b`)

/** The names that have a color word: a day of record sales, and a jazz label. */
const NAMES = /\bblack friday\b|\bblue note\b/g

/** The other parts of a release that have a color, so a clause about one tells nothing of the vinyl. */
const OTHER_PART =
	/\b(?:labels?|sleeves?|covers?|jackets?|text|letter\w*|fonts?|stickers?|obi|inserts?|stamp\w*|print\w*|logos?|ink|box\w*|slipcase|slipmat|posters?|foil|spine|barcode|book\w*|cds?|cassettes?)\b/

/** What ends a clause of a note. */
const CLAUSE_END = /[,;()[\]+]|\b(?:in|on|with)\b|\bw\//

/**
 * Whether the note of a pressing names a color of the vinyl, as `transparent
 * red, orange/black splatter` does. The catalog has no field for the color, so
 * a person writes it in the note, beside notes about other things.
 */
export function namesVinylColor(note = ''): boolean {
	return note
		.toLowerCase()
		.replace(NAMES, '')
		.split(CLAUSE_END)
		.some((clause) => COLOR.test(clause) && !OTHER_PART.test(clause))
}
