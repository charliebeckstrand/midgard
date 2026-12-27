import { getFactors, getPendingSession } from 'auth'
import { LoginPage } from 'shared/auth'

export { loginMetadata as metadata } from 'shared/auth'

/**
 * The page reads the session to select the sign-in or the second step. The
 * route blocks, so that the sign-in does not show before the second step.
 */
export const instant = false

/**
 * Page of the sign-in, and of the second step of a session that waits for it.
 * The layout sends each other session to `/`.
 */
export default async function Login() {
	const session = await getPendingSession()

	return <LoginPage factors={session && (await getFactors())} />
}
