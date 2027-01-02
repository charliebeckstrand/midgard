import type { ReactNode } from 'react'
import { Heading } from 'ui/heading'
import { AuthLayout } from 'ui/layouts'
import { Stack } from 'ui/structure/stack'

/** Shell for the pages of the sign-in. */
export default function LoginLayout({ children }: { children: ReactNode }) {
	return (
		<AuthLayout>
			<Stack gap="xl" className="w-full p-6 sm:max-w-sm">
				<Heading className="text-center">Sign in to Vinyl</Heading>

				{children}
			</Stack>
		</AuthLayout>
	)
}
