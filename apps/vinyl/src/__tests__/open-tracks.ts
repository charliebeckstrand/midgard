import { fireEvent, screen } from '@testing-library/react'

/** Presses the only record of the album that is open, which shows its tracks. */
export function openTracks() {
	fireEvent.click(screen.getByRole('button', { name: 'Tracks' }))
}
