import type { RegionOfficeParams } from '@/server/params'
import { readRegionOffice } from '@/server/params'
import { regionOfficeImage } from '@/server/preview-image'

/** The picture of the link preview of an office in a region. */
export async function GET(_request: Request, { params }: { params: Promise<RegionOfficeParams> }) {
	const { election, region, contest } = await readRegionOffice(params)

	return regionOfficeImage(election, contest, region)
}
