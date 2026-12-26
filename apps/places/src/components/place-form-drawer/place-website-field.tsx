'use client'

import { ExternalLink } from 'lucide-react'
import { Button } from 'ui/button'
import { Field, Label } from 'ui/fieldset'
import { Icon } from 'ui/icon'
import { Input } from 'ui/input'
import { useFormValue } from 'ui/modules/form'
import { isWebsite } from '../../schemas/place'
import { websiteHref } from '../../utilities/places-links'

/**
 * The website field. When the value is a website that can open, the suffix
 * holds a link that opens it in a new tab, so the reader can check the address
 * before they save it.
 *
 * The input is not `type="url"`, because the browser then calls an address with
 * no scheme invalid, and a screen reader says so. The other props keep the
 * keyboard of a URL input, which does not correct what the reader types.
 *
 * The link is an anchor, so a tap opens the address the same as a click does.
 */
export function PlaceWebsiteField() {
	const { value = '' } = useFormValue<string>('url')

	const address = value.trim()

	return (
		<Field name="url">
			<Label>Website</Label>

			<Input
				inputMode="url"
				autoCapitalize="none"
				autoCorrect="off"
				spellCheck={false}
				placeholder="example.com"
				suffix={
					isWebsite(address) ? (
						<Button
							href={websiteHref(address)}
							target="_blank"
							variant="bare"
							className="pointer-events-auto"
							aria-label="Open website"
						>
							<Icon icon={<ExternalLink />} />
						</Button>
					) : null
				}
			/>
		</Field>
	)
}
