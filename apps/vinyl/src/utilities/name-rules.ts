/** The form rules of the two fields that each record needs. */
export const NAME_RULES = {
	title: (title: string) => (title.trim() === '' ? 'Enter the title.' : undefined),
	artist: (artist: string) => (artist.trim() === '' ? 'Enter the artist.' : undefined),
}
