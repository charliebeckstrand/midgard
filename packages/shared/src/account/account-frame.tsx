import { ArrowLeft } from 'lucide-react'
import type { ReactNode } from 'react'
import { Button } from 'ui/button'
import { Icon } from 'ui/icon'
import { Container } from 'ui/structure/container'
import { SecondStepDialog } from '../auth'

/** Props for {@link AccountFrame}. */
export type AccountFrameProps = {
	/** The name of the app, on the link that goes back to its home page. */
	app: string
	children: ReactNode
}

/**
 * The frame of the account page in an app with no chrome of its own around its
 * pages: the link back to the app, and the column of the page. It also mounts
 * the `SecondStepDialog`, which asks for the second step when a change needs it.
 *
 * @remarks
 * The root layout of an app can stop the page scroll, so the frame scrolls on
 * its own. The column grows with its content, so the space below the last card
 * scrolls into view.
 */
export function AccountFrame({ app, children }: AccountFrameProps) {
	return (
		<div className="h-full overflow-y-auto">
			<Container width="md" padding="md" className="h-auto py-4 pb-8 lg:pb-12">
				<Button href="/" variant="flush" color="inherit" className="mt-0 mb-4">
					<Icon icon={<ArrowLeft />} />
					{app}
				</Button>

				<main>{children}</main>
			</Container>

			<SecondStepDialog />
		</div>
	)
}
