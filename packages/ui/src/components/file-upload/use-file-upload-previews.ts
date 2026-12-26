'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import type { FileUploadPhoto } from './types'

/**
 * The address of each photo, by its key: the URL of a stored photo, or an
 * object URL for a new file. The hook makes the object URL of a file once, when
 * the file joins the photos, so a reorder does not load the image again. It
 * revokes the URL when the file leaves, and each URL when the component
 * unmounts. A new file has no address for the one commit before the effect
 * makes it.
 *
 * @internal
 */
export function useFileUploadPreviews(
	photos: readonly FileUploadPhoto[],
): ReadonlyMap<string, string> {
	// The object URLs that the hook holds, by file. Only the effects change it.
	const held = useRef(new Map<File, string>())

	const [fileUrls, setFileUrls] = useState<ReadonlyMap<File, string>>(() => new Map())

	useEffect(() => {
		const owned = held.current

		const files = new Set(photos.flatMap((photo) => ('file' in photo ? [photo.file] : [])))

		let changed = false

		for (const [file, url] of owned) {
			if (files.has(file)) continue

			URL.revokeObjectURL(url)

			owned.delete(file)

			changed = true
		}

		for (const file of files) {
			if (owned.has(file)) continue

			owned.set(file, URL.createObjectURL(file))

			changed = true
		}

		if (changed) setFileUrls(new Map(owned))
	}, [photos])

	useEffect(() => {
		const owned = held.current

		return () => {
			for (const url of owned.values()) URL.revokeObjectURL(url)

			owned.clear()
		}
	}, [])

	return useMemo(
		() =>
			new Map(
				photos.flatMap((photo) => {
					const url = 'file' in photo ? fileUrls.get(photo.file) : photo.url

					return url === undefined ? [] : [[photo.key, url] as const]
				}),
			),
		[photos, fileUrls],
	)
}
