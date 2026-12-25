import type { SectionParams } from '@/server/params'
import { readSection } from '@/server/params'
import { officeImage, stateImage } from '@/server/preview-image'

/** The picture of the link preview of an office of an election, or of a state. */
export async function GET(_request: Request, { params }: { params: Promise<SectionParams> }) {
	const section = await readSection(params)

	return section.kind === 'office'
		? officeImage(section.contest)
		: stateImage(section.election, section.state)
}
