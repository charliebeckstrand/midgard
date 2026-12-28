/** Tells if a change went through. The app shows the error of each one that fails. */
export function succeeds(change: Promise<unknown>): Promise<boolean> {
	return change.then(
		() => true,
		() => false,
	)
}
