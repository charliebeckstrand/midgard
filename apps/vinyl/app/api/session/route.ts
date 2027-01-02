import { answer, fromApp, readBody, readToken, refuse } from '@/server/routes'
import { endSession, isUnauthorized, startSession } from '@/server/session'

/** Signs a user in with a personal access token of Discogs. */
export async function POST(request: Request) {
	if (!fromApp(request)) return refuse(403, 'Only the app can do this.')

	return answer(async () => {
		const { token } = await readBody(request)

		try {
			await startSession({ token: readToken(token) })

			return undefined
		} catch (error) {
			if (isUnauthorized(error)) return refuse(422, 'Discogs did not accept this token.')

			throw error
		}
	})
}

/** Signs the user out. */
export async function DELETE(request: Request) {
	if (!fromApp(request)) return refuse(403, 'Only the app can do this.')

	return answer(endSession)
}
