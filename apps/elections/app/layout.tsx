import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import { appTitle } from 'shared/pages'
import { AppProviders } from 'shared/providers'
import { ELECTIONS } from '@/elections/registry'
import { listPreview } from '@/server/preview'
import { APP_DESCRIPTION, APP_NAME } from '@/utilities/trail'

import './globals.css'

export const metadata: Metadata = {
	// A link preview needs the full address of its picture.
	metadataBase: new URL('https://elections.ivoryimage.dev'),
	title: appTitle(APP_NAME),
	description: APP_DESCRIPTION,
	openGraph: listPreview(APP_NAME, ELECTIONS),
}

export default function RootLayout({ children }: { children: ReactNode }) {
	return (
		// The server writes the stored settings of the reader on `<html>`
		// (`rootMarks`), so its classes differ from the markup of React.
		<html lang="en" suppressHydrationWarning>
			{/* `--surface-fill` names the page ground, so the sticky grid header and the
			    chart strokes paint the same color as the page. The page scrolls
			    (`PageColumn`). */}
			<body className="min-h-dvh bg-white text-zinc-950 antialiased [--surface-fill:var(--color-white)] dark:bg-zinc-900 dark:text-white dark:[--surface-fill:var(--color-zinc-900)]">
				<AppProviders>{children}</AppProviders>
			</body>
		</html>
	)
}
