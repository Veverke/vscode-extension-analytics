import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, createMemoryRouter, RouterProvider } from 'react-router-dom'
import Layout from '../../src/components/Layout'
import { ExtensionsContext } from '../../src/contexts/ExtensionsContext'
import fixtureExtensions from '../../fixtures/data/extensions.json'

function mockFetchSuccess(data: unknown) {
  return vi.fn().mockResolvedValue({
    ok: true,
    json: () => Promise.resolve(data),
  })
}

function renderLayout(url = '/overview') {
  return render(
    <ExtensionsContext.Provider value={fixtureExtensions}>
      <MemoryRouter initialEntries={[url]}>
        <Layout />
      </MemoryRouter>
    </ExtensionsContext.Provider>,
  )
}

describe('Layout', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', mockFetchSuccess([]))
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('renders the app title', () => {
    renderLayout()
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      'VS Code Extension Analytics',
    )
  })

  it('renders an overview-workspace link for each tracked extension', () => {
    renderLayout()
    for (const ext of fixtureExtensions) {
      const link = screen.getByRole('link', { name: ext.displayName })
      expect(link).toBeInTheDocument()
      expect(link).toHaveAttribute('href', `/extension/${ext.id}/overview`)
    }
  })

  it('shows the derived tracked-extension count', () => {
    renderLayout()
    expect(
      screen.getByText(`Your tracked extensions (${fixtureExtensions.length})`),
    ).toBeInTheDocument()
  })

  it('renders a sidebar navigation landmark', () => {
    renderLayout()
    expect(screen.getByRole('navigation', { name: 'Extension navigation' })).toBeInTheDocument()
  })

  it('renders the main content area', () => {
    renderLayout()
    expect(screen.getByRole('main')).toBeInTheDocument()
  })

  it('marks the currently active extension link', () => {
    const firstExt = fixtureExtensions[0]
    const router = createMemoryRouter(
      [
        {
          path: '/extension/:extensionId/:workspaceId',
          element: (
            <ExtensionsContext.Provider value={fixtureExtensions}>
              <Layout />
            </ExtensionsContext.Provider>
          ),
        },
      ],
      { initialEntries: [`/extension/${firstExt.id}/overview`] },
    )
    render(<RouterProvider router={router} />)
    const activeLink = screen.getByRole('link', { name: firstExt.displayName })
    expect(activeLink).toHaveClass('sidebar__link--active')
  })

  it('renders the workspace navigation on an extension route and keeps the range', () => {
    const firstExt = fixtureExtensions[0]
    renderLayout(`/extension/${firstExt.id}/growth?range=30d`)

    expect(screen.getByRole('navigation', { name: 'Workspace navigation' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Growth/ })).toHaveAttribute(
      'href',
      `/extension/${firstExt.id}/growth?range=30d`,
    )
    expect(screen.getByRole('link', { name: '← Back to portfolio' })).toHaveAttribute(
      'href',
      '/overview?range=30d',
    )
  })

  it('header title links to home (/)', () => {
    renderLayout()
    const homeLink = screen.getByRole('link', { name: 'VS Code Extension Analytics' })
    expect(homeLink).toBeInTheDocument()
    expect(homeLink).toHaveAttribute('href', '/')
  })

  it('renders collect schedule with last and next run labels', () => {
    vi.stubGlobal('fetch', mockFetchSuccess([{ ts: '2026-08-05T06:54:06.438Z' }]))
    renderLayout()

    expect(screen.getByText('Last run')).toBeInTheDocument()
    expect(screen.getByText('Next run')).toBeInTheDocument()
    expect(screen.getByText('Last run').closest('[data-tooltip]')).toHaveAttribute(
      'data-tooltip',
      'Schedule runs every 6 hours (00:00, 06:00, 12:00, 18:00 UTC)'
    )
    // The schedule is a highlighted group in the header.
    expect(screen.getByRole('group', { name: 'Data collection schedule' })).toBeInTheDocument()
  })

  it('renders a live countdown to the next run', async () => {
    vi.stubGlobal('fetch', mockFetchSuccess([{ ts: '2026-08-05T06:54:06.438Z' }]))
    const { container } = renderLayout()

    await waitFor(() => {
      expect(container.querySelector('.app__collect-schedule-countdown')).not.toBeNull()
    })

    expect(
      container.querySelector('.app__collect-schedule-countdown')?.textContent
    ).toMatch(/^(in \d|due now)/)
  })

  it('renders em dash placeholders when no data is available', async () => {
    renderLayout()

    await waitFor(() => {
      expect(screen.getAllByText('—')).toHaveLength(2)
    })
  })
})
