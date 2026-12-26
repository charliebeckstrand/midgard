import type { SectionParams } from '@/server/params'
import { readSection } from '@/server/params'
import { officeImage, regionImage } from '@/server/preview-image'

/** The picture of the link preview of an office of an election, or of a region. */
export async function GET(_request: Request, { params }: { params: Promise<SectionParams> }) {
	const section = await readSection(params)

	return section.kind === 'office'
		? officeImage(section.election, section.contest)
		: regionImage(section.election, section.region)
}
