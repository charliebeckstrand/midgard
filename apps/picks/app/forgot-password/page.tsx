import { ForgotPasswordPage } from 'shared/auth'

export { forgotPasswordMetadata as metadata } from 'shared/auth'

/**
 * Page that asks for a password reset link. The security notice of a change
 * links to it.
 *
 * @remarks The page is not in the guest layout, so it also opens with a session.
 */
export default function ForgotPassword() {
	return <ForgotPasswordPage />
}
