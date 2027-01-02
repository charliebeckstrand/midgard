import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import { appTitle } from 'shared/pages'
import { AppProviders } from 'shared/providers'
import { APP_ORIGIN } from '@/utilities/app-origin'

import './globals.css'

export const metadata: Metadata = {
	// A link preview needs the full address of its picture.
	metadataBase: new URL(APP_ORIGIN),
	title: appTitle('Vinyl'),
	description: 'Your record collection.',
	// A message app has no session, so the home page sends it to the sign-in.
	// Without this title, the preview says "Sign in".
	openGraph: { title: 'Vinyl' },
}

export default function RootLayout({ children }: { children: ReactNode }) {
	return (
		// The server writes the stored settings of the reader on `<html>`
		// (`rootMarks`), so its classes differ from the markup of React.
		<html lang="en" suppressHydrationWarning>
			<body className="min-h-dvh bg-white text-zinc-950 antialiased [--surface-fill:var(--color-white)] dark:bg-zinc-900 dark:text-white dark:[--surface-fill:var(--color-zinc-900)]">
				<AppProviders>{children}</AppProviders>
			</body>
		</html>
	)
}
