import { Heart } from 'lucide-react'
import { describe, it } from 'vitest'
import { IconButton } from '../../components/icon-button'

describe('IconButton', () => {
	it('takes a tooltip of `true` only with an aria-label', () => {
		void (<IconButton icon={Heart} aria-label="Like" tooltip />)

		void (<IconButton icon={Heart} aria-label="Like" tooltip={{ content: true }} />)

		void (<IconButton icon={Heart} aria-labelledby="name" tooltip="Adds the post to your list" />)

		// @ts-expect-error A name from `aria-labelledby` has no text for `true` to show.
		void (<IconButton icon={Heart} aria-labelledby="name" tooltip />)

		// @ts-expect-error The object form takes no `true` content either.
		void (<IconButton icon={Heart} aria-labelledby="name" tooltip={{ content: true }} />)
	})
})
