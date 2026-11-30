import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import Layout from '../../src/components/Layout'
import { ExtensionsContext } from '../../src/contexts/ExtensionsContext'
import { UserContext } from '../../src/contexts/UserContext'
import fixtureExtensions from '../../fixtures/data/extensions.json'

function renderLayout(options: {
  username?: string | null
  extensions?: typeof fixtureExtensions
  url?: string
} = {}) {
  const { username = null, extensions = fixtureExtensions, url = '/overview' } = options
  const clearUsername = vi.fn()
  const view = render(
    <UserContext.Provider value={{ username, setUsername: vi.fn(), clearUsername }}>
      <ExtensionsContext.Provider value={extensions}>
        <MemoryRouter initialEntries={[url]}>
          <Layout />
        </MemoryRouter>
      </ExtensionsContext.Provider>
    </UserContext.Provider>,
  )
  return { ...view, clearUsername }
}

describe('Layout — user bar and empty registry', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: () => Promise.resolve([]) }))
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('renders the user bar and clears the user', () => {
    const { clearUsername } = renderLayout({ username: 'testuser' })

    expect(screen.getByText('testuser')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Switch user' })).toHaveAttribute('href', '/')
    expect(document.querySelector('.app__user-discover')).toHaveAttribute(
      'href',
      '/discover/testuser',
    )

    fireEvent.click(screen.getByRole('link', { name: 'Switch user' }))
    expect(clearUsername).toHaveBeenCalledOnce()
  })

  it('does not render the user bar without a username', () => {
    renderLayout()
    expect(screen.queryByText('testuser')).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Switch user' })).not.toBeInTheDocument()
  })

  it('keeps a usable portfolio-only sidebar with zero tracked extensions', () => {
    renderLayout({ extensions: [] })

    expect(screen.getByRole('navigation', { name: 'Extension navigation' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Overview' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Discover' })).toBeInTheDocument()
    expect(screen.queryByText(/Your tracked extensions/)).not.toBeInTheDocument()
  })
})

describe('Layout — mobile drawer', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: () => Promise.resolve([]) }))
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('opens and closes the drawer with the header toggle', () => {
    renderLayout()
    const sidebar = screen.getByRole('navigation', { name: 'Extension navigation' })
    expect(sidebar).not.toHaveClass('sidebar--open')

    fireEvent.click(screen.getByRole('button', { name: 'Open navigation' }))
    expect(sidebar).toHaveClass('sidebar--open')
    expect(screen.getByRole('button', { name: 'Close navigation' })).toHaveAttribute(
      'aria-expanded',
      'true',
    )

    fireEvent.click(screen.getByRole('button', { name: 'Close navigation' }))
    expect(sidebar).not.toHaveClass('sidebar--open')
  })

  it('closes the drawer through the backdrop overlay', () => {
    renderLayout()
    fireEvent.click(screen.getByRole('button', { name: 'Open navigation' }))

    fireEvent.click(screen.getByRole('button', { name: 'Close navigation overlay' }))
    expect(
      screen.getByRole('navigation', { name: 'Extension navigation' }),
    ).not.toHaveClass('sidebar--open')
  })

  it('closes the drawer on Escape', () => {
    renderLayout()
    fireEvent.click(screen.getByRole('button', { name: 'Open navigation' }))

    fireEvent.keyDown(window, { key: 'Escape' })
    expect(
      screen.getByRole('navigation', { name: 'Extension navigation' }),
    ).not.toHaveClass('sidebar--open')
  })

  it('closes the drawer after navigating to an extension', () => {
    renderLayout()
    fireEvent.click(screen.getByRole('button', { name: 'Open navigation' }))

    fireEvent.click(screen.getByRole('link', { name: fixtureExtensions[0].displayName }))

    expect(
      screen.getByRole('navigation', { name: 'Extension navigation' }),
    ).not.toHaveClass('sidebar--open')
  })
})
