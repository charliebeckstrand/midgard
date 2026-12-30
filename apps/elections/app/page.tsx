import { LevelPage } from '@/components/level-page'
import { ELECTIONS } from '@/elections/registry'
import { homeCrumbs } from '@/utilities/trail'

/** The page reads the status of its elections before it renders, so the first frame has the groups. */
export const instant = false

/** Every election of the registry. */
export default function Page() {
	return <LevelPage crumbs={homeCrumbs()} heading="Elections" elections={ELECTIONS} />
}
