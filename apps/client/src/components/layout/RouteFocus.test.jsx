import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, Link, Outlet, RouterProvider } from 'react-router';
import { describe, expect, it } from 'vitest';

import { RouteFocus } from './RouteFocus.jsx';

function Shell() {
  return (
    <>
      <RouteFocus />
      <main id="main" tabIndex={-1} data-testid="main">
        <Link to="/next" data-testid="go-page">
          Next page
        </Link>
        <Link to="/?sort=price" data-testid="go-query">
          Sort
        </Link>
        <Outlet />
      </main>
    </>
  );
}

const renderShell = () =>
  render(
    <RouterProvider
      router={createMemoryRouter([
        { path: '/', element: <Shell />, children: [{ path: 'next', element: <p>Next</p> }] },
      ])}
    />,
  );

describe('RouteFocus', () => {
  it('leaves focus alone on the first load', () => {
    renderShell();
    expect(document.activeElement).toBe(document.body);
  });

  it('moves focus to main when the page changes', async () => {
    renderShell();
    await userEvent.click(screen.getByTestId('go-page'));
    expect(document.activeElement).toBe(screen.getByTestId('main'));
  });

  it('keeps focus when only the query string changes', async () => {
    renderShell();
    await userEvent.click(screen.getByTestId('go-query'));
    expect(document.activeElement).toBe(screen.getByTestId('go-query'));
  });
});
