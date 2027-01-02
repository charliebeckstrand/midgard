import { readAnswer } from './read-answer'

/** Signs the user in with a personal access token of Discogs. */
export function signInWithToken(token: string): Promise<void> {
	return readAnswer('/api/session', {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify({ token }),
	})
}

/** Ends the session of the user in the app. */
export function signOut(): Promise<void> {
	return readAnswer('/api/session', { method: 'DELETE' })
}
