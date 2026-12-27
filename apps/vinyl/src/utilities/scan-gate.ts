/** How many reads in a row have no barcode before the last one counts as new again. */
const READS_AWAY = 10

/** Takes each read, with `null` for a read with no barcode, and gives a barcode that is new, else `null`. */
export type ScanGate = (barcode: string | null) => string | null

/**
 * Makes a gate that lets a barcode through once while the camera sees it. The
 * camera reads the same sleeve many times each second. A reader who closes the
 * record that a scan opened often still holds the sleeve in the view, and the
 * record must not open again. The gate counts reads and not time, because the
 * camera reads nothing while the record is open.
 */
export function createScanGate(): ScanGate {
	let last: string | null = null

	let away = 0

	return (barcode) => {
		if (barcode === null) {
			away += 1

			if (away >= READS_AWAY) last = null

			return null
		}

		away = 0

		if (barcode === last) return null

		last = barcode

		return barcode
	}
}
