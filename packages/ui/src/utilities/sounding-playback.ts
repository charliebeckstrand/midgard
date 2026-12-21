/** A playback of `ui` that makes sound, such as an `Audio` or a speech. */
type Playback = { pause(): void }

// The playback that sounds now, or `null`.
let sounding: Playback | null = null

/**
 * Makes `playback` the one playback of `ui` that sounds on the page, and
 * pauses the playback that sounded before. Call it when a playback starts.
 *
 * @remarks Two sounds at once are not a read-along. Also, on iOS, a new sound
 * stops the sound of the other playback but not its state, so it stays
 * "playing" with no sound. The pause makes the state agree with the sound. The
 * paused playback does not play again when the new one ends.
 * @internal
 */
export function claimSound(playback: Playback): void {
	const last = sounding

	sounding = playback

	if (last && last !== playback) last.pause()
}

/**
 * Ends the claim of `playback`, when it pauses or ends.
 *
 * @internal
 */
export function releaseSound(playback: Playback): void {
	if (sounding === playback) sounding = null
}
