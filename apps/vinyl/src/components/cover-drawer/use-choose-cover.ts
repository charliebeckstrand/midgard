import { useMutation } from '@tanstack/react-query'
import { usePhotoUploads } from 'shared/photos'
import { useSaveRecord } from '../../queries/records-queries'
import type { CatalogCover, RecordDraft } from '../../types'

/** What the user chooses: a cover of the archive, a picture of their own, or no cover. */
export type CoverChoice = CatalogCover | File | null

/** The cover as a save writes it. */
type CoverDraft = RecordDraft['cover']

/** Saves the choice of a cover for the record `id`. A picture of the user uploads first. */
export function useChooseCover(id: string) {
	const { upload } = usePhotoUploads()

	// The choice reports the error of its save.
	const save = useSaveRecord({ inlineError: true })

	const readCover = async (choice: CoverChoice): Promise<CoverDraft> => {
		if (!(choice instanceof File)) return choice ?? undefined

		const [key] = await upload([{ key: 'cover', file: choice }])

		return key === undefined ? undefined : { kind: 'photo', key }
	}

	return useMutation({
		mutationFn: async (choice: CoverChoice) =>
			save.mutateAsync({ id, change: { cover: await readCover(choice) } }),
	})
}
