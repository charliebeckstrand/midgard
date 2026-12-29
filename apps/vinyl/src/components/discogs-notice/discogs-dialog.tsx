import type { ReactNode } from 'react'
import { Accordion, AccordionItem, AccordionPanel, AccordionTrigger } from 'ui/accordion'
import { Dialog, DialogBody, DialogHeader, DialogPanel, DialogTitle } from 'ui/dialog'
import { Link } from 'ui/link'
import { Stack } from 'ui/structure/stack'
import { Text } from 'ui/text'

/** Props for {@link DiscogsDialog}. */
export type DiscogsDialogProps = {
	open: boolean
	onOpenChange: (open: boolean) => void
	/** The path of the collection on Discogs. */
	path: string
}

/** One section of the dialog. Its heading is also its key. */
function Part({ heading, children }: { heading: string; children: ReactNode }) {
	return (
		<AccordionItem value={heading}>
			<AccordionTrigger>{heading}</AccordionTrigger>

			<AccordionPanel>
				<Stack gap="sm">{children}</Stack>
			</AccordionPanel>
		</AccordionItem>
	)
}

/**
 * Where the data of the app comes from. The notice that the terms of Discogs ask
 * for, word for word, and the credit with its link are first, with no press to
 * show them. The Accordion has the details, and opens with each section closed.
 */
export function DiscogsDialog({ open, onOpenChange, path }: DiscogsDialogProps) {
	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogPanel width="sm" footer={false}>
				<DialogHeader closable>
					<DialogTitle>About the data</DialogTitle>
				</DialogHeader>

				<DialogBody>
					<Stack gap="lg">
						<Stack gap="sm">
							<Text>
								This application uses Discogs’ API but is not affiliated with, sponsored or endorsed
								by Discogs. ‘Discogs’ is a trademark of Zink Media, LLC.
							</Text>

							<Text>
								<Link
									href={`https://www.discogs.com/${path}`}
									target="_blank"
									className="underline"
								>
									Data provided by Discogs.
								</Link>
							</Text>
						</Stack>

						<Accordion>
							<Part heading="api.discogs.com">
								<p>
									Records, folders, ratings, conditions and notes come from api.discogs.com. An edit
									here changes the collection on Discogs.
								</p>

								<p>Vinyl has no database of its own.</p>
							</Part>

							<Part heading="Covers">
								<p>Cover images come from Discogs too. Its members upload them.</p>
							</Part>

							<Part heading="Updates">
								<p>
									An open page checks Discogs every 30 minutes. A change can take 5 minutes to reach
									visitors.
								</p>
							</Part>

							<Part heading="Privacy">
								<p>
									This page follows the privacy setting of the collection on Discogs. Visitors never
									see conditions or notes.
								</p>
							</Part>
						</Accordion>
					</Stack>
				</DialogBody>
			</DialogPanel>
		</Dialog>
	)
}
