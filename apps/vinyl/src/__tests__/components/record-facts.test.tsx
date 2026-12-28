// @vitest-environment jsdom

import { render, screen } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { expect, it } from 'vitest'
import { RecordFacts } from '../../components/record-view'

it.each<[string, ComponentProps<typeof RecordFacts>['record'], string[]]>([
	['before', { color: 'Red', label: 'XL' }, ['Color', 'Label']],
	['after', { catalogNumber: 'XLLP324', format: '12-inch' }, ['Number', 'Format']],
])(
	'shows each fact on a phone, with no toggle, for a record that has only facts %s the stars',
	(_, record, terms) => {
		render(<RecordFacts record={record} />)

		expect(screen.getAllByRole('term').map(({ textContent }) => textContent)).toEqual(terms)

		expect(screen.queryByRole('button')).toBeNull()
	},
)
