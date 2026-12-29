/** A number of records in words, such as `1 record`. */
export function formatRecordCount(count: number): string {
	return count === 1 ? '1 record' : `${count} records`
}
