import type { VinylGrade } from '../types'

/** The name of each grade of the Goldmine scale, the best one first. */
export const GRADES: Readonly<Record<VinylGrade, string>> = {
	M: 'Mint',
	NM: 'Near mint',
	'VG+': 'Very good plus',
	VG: 'Very good',
	'G+': 'Good plus',
	G: 'Good',
	F: 'Fair',
	P: 'Poor',
}
