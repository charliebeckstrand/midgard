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

			<AccordionPanel>{children}</AccordionPanel>
		</AccordionItem>
	)
}

/**
 * Where the data of the app comes from. The notice that the terms of Discogs ask
 * for, word for word, is first, with no press to show it, and its first word
 * "Discogs" is the link to the collection. The Accordion has the details, and
 * opens with each section closed.
 */
export function DiscogsDialog({ open, onOpenChange, path }: DiscogsDialogProps) {
	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogPanel width="sm" footer={false}>
				<DialogHeader closable>
					<DialogTitle>Data provided by Discogs</DialogTitle>
				</DialogHeader>

				<DialogBody>
					<Stack gap="lg">
						<Text>
							This application uses{' '}
							<Link href={`https://www.discogs.com/${path}`} target="_blank" className="underline">
								Discogs
							</Link>
							’ API but is not affiliated with, sponsored or endorsed by Discogs. ‘Discogs’ is a
							trademark of Zink Media, LLC.
						</Text>

						<Accordion>
							<Part heading="API">
								<Stack gap="sm">
									<p>Records, folders, ratings, conditions and notes. Edits save to Discogs.</p>

									<p>
										<Link href="https://api.discogs.com" target="_blank" className="underline">
											api.discogs.com
										</Link>
									</p>
								</Stack>
							</Part>

							<Part heading="Covers">Uploaded by Discogs members.</Part>

							<Part heading="Updates">
								Every 30 minutes. Visitors can see a change 5 minutes later.
							</Part>

							<Part heading="Privacy">Set on Discogs. Visitors never see conditions or notes.</Part>
						</Accordion>
					</Stack>
				</DialogBody>
			</DialogPanel>
		</Dialog>
	)
}
