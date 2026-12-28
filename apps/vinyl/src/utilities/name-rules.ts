/** The form rules of the two fields that each record needs. */
export const NAME_RULES = {
	title: (title: string) => (title.trim() === '' ? 'Fill in this field.' : undefined),
	artist: (artist: string) => (artist.trim() === '' ? 'Fill in this field.' : undefined),
}
