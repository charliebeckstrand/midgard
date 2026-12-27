import { ForgotPasswordPage } from 'shared/auth'

export { forgotPasswordMetadata as metadata } from 'shared/auth'

/**
 * Page that asks for a password reset link. The security notice of a change
 * links to it.
 *
 * @remarks
 * The page is not in the guest layout, so it also opens with a session. The root
 * layout stops the page scroll for the map, so this page scrolls on its own.
 */
export default function ForgotPassword() {
	return (
		<div className="h-full overflow-y-auto">
			<ForgotPasswordPage />
		</div>
	)
}
