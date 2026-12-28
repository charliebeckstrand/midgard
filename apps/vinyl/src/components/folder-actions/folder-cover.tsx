import type { VinylRecord } from '../../types'
import { coverUrl } from '../../utilities/cover-url'
import { CoverArt } from '../cover-art'

/** The covers of a folder on its tile. */
const COVERS = [0, 1, 2, 3]

/** The first covers of a folder, as one tile. A place with no cover is blank. */
export function FolderCover({ records }: { records: readonly VinylRecord[] }) {
	const covers = records.flatMap(({ cover }) => cover ?? [])

	return (
		<span
			aria-hidden="true"
			className="grid size-10 shrink-0 grid-cols-2 overflow-hidden rounded-xs bg-zinc-100 dark:bg-zinc-800"
		>
			{COVERS.map((place) => {
				const cover = covers[place]

				return (
					cover && (
						<CoverArt key={place} src={coverUrl(cover, 250)} className="size-5 rounded-none" />
					)
				)
			})}
		</span>
	)
}
