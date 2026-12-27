import { ResetPasswordPage } from 'shared/auth'

export { resetPasswordMetadata as metadata } from 'shared/auth'

/**
 * Page that an emailed link opens, to set a new password. The link gives the
 * token in `?token=`.
 *
 * @remarks
 * The page is not in the guest layout, so it also opens with a session. The root
 * layout stops the page scroll for the map, so this page scrolls on its own.
 */
export default function ResetPassword() {
	return (
		<div className="h-full overflow-y-auto">
			<ResetPasswordPage />
		</div>
	)
}
