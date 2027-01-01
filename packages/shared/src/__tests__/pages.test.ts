import { createElement } from 'react'
import { describe, expect, it } from 'vitest'
import { appTitle, formatTitle } from '../pages/app-title'
import { ErrorPage } from '../pages/error-page'
import { NotFoundPage } from '../pages/not-found-page'
import { renderInEnglish } from './helpers/intl'

const errorPage = createElement(ErrorPage, { error: new Error('down'), retry: () => {} })

describe('ErrorPage', () => {
	it('shows its text in English', () => {
		const html = renderInEnglish(errorPage)

		expect(html).toContain('Something went wrong')

		expect(html).toContain('The page could not load.')

		expect(html).not.toContain('Try again soon')

		expect(html).toContain('Try again')
	})

	it('gives its title as the heading of the page', () => {
		expect(renderInEnglish(errorPage)).toMatch(/<h1[^>]*>Something went wrong<\/h1>/)
	})
})

describe('NotFoundPage', () => {
	it('gives its title as the heading of the page', () => {
		expect(renderInEnglish(createElement(NotFoundPage))).toMatch(/<h1[^>]*>404<\/h1>/)
	})

	it('shows its text in English', () => {
		expect(renderInEnglish(createElement(NotFoundPage))).toContain('This page could not be found')
	})
})

describe('appTitle', () => {
	it('shows the name of the app on the home page, and puts each other title before it', () => {
		expect(appTitle('Admin')).toEqual({ default: 'Admin', template: '%s | Admin' })

		expect(formatTitle('Users', 'Admin')).toBe('Users | Admin')
	})
})
