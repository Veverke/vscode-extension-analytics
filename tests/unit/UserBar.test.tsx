import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import UserBar from '../../src/components/layout/UserBar'

function renderUserBar(username = 'octocat') {
  const onSwitchUser = vi.fn()
  const view = render(
    <MemoryRouter>
      <UserBar username={username} onSwitchUser={onSwitchUser} />
    </MemoryRouter>
  )
  return { ...view, onSwitchUser }
}

describe('UserBar — header session cluster', () => {
  it('shows the signed-in handle, its label and monogram', () => {
    const { container } = renderUserBar()

    expect(screen.getByText('Signed in as')).toBeInTheDocument()
    expect(screen.getByText('octocat')).toBeInTheDocument()
    expect(container.querySelector('.app__user-avatar')?.textContent).toBe('O')
    expect(
      screen.getByRole('group', { name: 'Signed in as octocat' })
    ).toBeInTheDocument()
  })

  it('links to the discovery results for the handle', () => {
    renderUserBar()

    expect(screen.getByRole('link', { name: 'Discover' })).toHaveAttribute(
      'href',
      '/discover/octocat'
    )
  })

  it('encodes unsafe handle characters in the Discover link', () => {
    renderUserBar('octo cat')

    expect(screen.getByRole('link', { name: 'Discover' })).toHaveAttribute(
      'href',
      '/discover/octo%20cat'
    )
  })

  it('switches user from the Switch user link', () => {
    const { onSwitchUser } = renderUserBar()
    const switchUser = screen.getByRole('link', { name: 'Switch user' })

    expect(switchUser).toHaveAttribute('href', '/')

    fireEvent.click(switchUser)
    expect(onSwitchUser).toHaveBeenCalledOnce()
  })

  it('falls back to a "?" monogram for a blank handle', () => {
    const { container } = renderUserBar('   ')

    expect(container.querySelector('.app__user-avatar')?.textContent).toBe('?')
  })
})
