import { LevelPage } from '@/components/level-page'
import { ELECTIONS } from '@/elections/registry'
import { homeCrumbs } from '@/utilities/trail'

/** The page reads the status of its elections before it renders, so each card has its status. */
export const instant = false

/** Every election of the registry. */
export default function Page() {
	return <LevelPage scope="home" crumbs={homeCrumbs()} heading="Elections" elections={ELECTIONS} />
}
