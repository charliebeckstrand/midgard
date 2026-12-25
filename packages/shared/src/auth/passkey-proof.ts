import type {
	AuthenticationResponseJSON,
	PublicKeyCredentialRequestOptionsJSON,
} from '@simplewebauthn/browser'
import { startAuthentication } from '@simplewebauthn/browser'
import type { IntlShape } from 'ui/primitives/intl'
import { authMessages } from './auth-messages'
import { bifrost } from './bifrost'
import { RequestError, unwrap } from './request-error'

/**
 * Asks the browser for a passkey of the signed-in user, as a proof for the
 * gateway. The gateway names only the passkeys of this user.
 *
 * @internal
 * @throws A `RequestError` when the gateway refuses, and the error of the
 * browser when the user cancels. {@link passkeyErrorMessage} words both.
 */
export async function askForPasskey(): Promise<{ passkey: AuthenticationResponseJSON }> {
	const options = await unwrap(bifrost.POST('/auth/session/verify/options'))

	// The gateway passes the options of the browser API through, so its spec names no fields.
	const optionsJSON = options as PublicKeyCredentialRequestOptionsJSON

	return { passkey: await startAuthentication({ optionsJSON }) }
}

/**
 * The message for an error of {@link askForPasskey}: the words of the gateway,
 * or one message in place of the technical words of the browser.
 *
 * @internal
 */
export function passkeyErrorMessage(intl: IntlShape, error: unknown): string {
	return error instanceof RequestError
		? error.message
		: intl.formatMessage(authMessages.passkeyCheckFailed)
}
