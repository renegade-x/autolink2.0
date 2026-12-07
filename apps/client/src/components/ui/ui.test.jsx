import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useRef, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { renderWithApp } from '../../test/render.jsx';
import { Button, Input, Modal, Pagination, pageWindow, Popover, Tabs } from './index.js';

describe('Button', () => {
  it('while loading: disabled, busy, shows a spinner and ignores clicks', async () => {
    const onClick = vi.fn();
    render(
      <Button loading onClick={onClick} data-testid="save">
        Save
      </Button>,
    );
    const button = screen.getByTestId('save');
    expect(button).toHaveProperty('disabled', true);
    expect(button.getAttribute('aria-busy')).toBe('true');
    expect(button.querySelector('svg')).not.toBeNull();
    await userEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });

  it('defaults to type="button" so it never submits a form by accident', () => {
    render(<Button>Go</Button>);
    expect(screen.getByRole('button', { name: 'Go' }).getAttribute('type')).toBe('button');
  });

  it('renders a link when given `to`', () => {
    renderWithApp(<Button to="/signup">Sign up</Button>);
    expect(screen.getByRole('link', { name: 'Sign up' }).getAttribute('href')).toBe('/signup');
  });
});

describe('Input', () => {
  it('links the label, hint and error to the input', () => {
    const { rerender } = render(<Input label="Phone" name="phone" hint="Digits only." />);
    const input = screen.getByLabelText('Phone');
    expect(input.id).toBe('field-phone');
    expect(input.getAttribute('aria-invalid')).toBeNull();
    expect(document.getElementById(input.getAttribute('aria-describedby')).textContent).toBe(
      'Digits only.',
    );

    rerender(
      <Input label="Phone" name="phone" hint="Digits only." error="Enter 10 to 15 digits." />,
    );
    expect(input.getAttribute('aria-invalid')).toBe('true');
    const described = input
      .getAttribute('aria-describedby')
      .split(' ')
      .map((id) => document.getElementById(id)?.textContent);
    expect(described).toEqual(['Enter 10 to 15 digits.']);
  });

  it('passes id, name and data-testid through', () => {
    render(<Input label="Email" id="login-email" name="email" data-testid="login-email" />);
    const input = screen.getByTestId('login-email');
    expect(input.id).toBe('login-email');
    expect(input.getAttribute('name')).toBe('email');
  });
});

function TabsHarness() {
  const [value, setValue] = useState('upcoming');
  return (
    <Tabs
      label="Bookings"
      value={value}
      onChange={setValue}
      tabs={[
        { id: 'upcoming', label: 'Upcoming' },
        { id: 'active', label: 'Active' },
        { id: 'past', label: 'Past' },
      ]}
    >
      <p>{value} panel</p>
    </Tabs>
  );
}

describe('Tabs', () => {
  it('only the selected tab is in the tab order', () => {
    render(<TabsHarness />);
    const tabs = screen.getAllByRole('tab');
    expect(tabs.map((t) => t.tabIndex)).toEqual([0, -1, -1]);
  });

  it('arrow keys move focus and selection, wrapping at the ends; Home and End jump', async () => {
    const user = userEvent.setup();
    render(<TabsHarness />);
    await user.tab();
    expect(document.activeElement.textContent).toBe('Upcoming');

    await user.keyboard('{ArrowRight}');
    expect(document.activeElement.textContent).toBe('Active');
    expect(screen.getByRole('tab', { name: 'Active' }).getAttribute('aria-selected')).toBe('true');
    expect(screen.getByRole('tabpanel').textContent).toBe('active panel');

    await user.keyboard('{ArrowRight}{ArrowRight}');
    expect(document.activeElement.textContent).toBe('Upcoming');
    await user.keyboard('{ArrowLeft}');
    expect(document.activeElement.textContent).toBe('Past');
    await user.keyboard('{Home}');
    expect(document.activeElement.textContent).toBe('Upcoming');
    await user.keyboard('{End}');
    expect(document.activeElement.textContent).toBe('Past');
  });
});

function ModalHarness() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Open
      </button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Decline request"
        footer={<button type="button">Confirm</button>}
      >
        <input aria-label="Reason" />
      </Modal>
    </>
  );
}

describe('Modal', () => {
  it('moves focus in, traps Tab both ways, closes on Escape and returns focus', async () => {
    const user = userEvent.setup();
    render(<ModalHarness />);
    const opener = screen.getByRole('button', { name: 'Open' });
    await user.click(opener);

    const dialog = screen.getByRole('dialog', { name: 'Decline request' });
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    const close = screen.getByRole('button', { name: 'Close' });
    expect(document.activeElement).toBe(close);

    await user.tab();
    expect(document.activeElement).toBe(screen.getByLabelText('Reason'));
    await user.tab();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Confirm' }));
    await user.tab();
    expect(document.activeElement).toBe(close);
    await user.tab({ shift: true });
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Confirm' }));

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(opener);
  });

  it('locks page scroll while open', async () => {
    render(<ModalHarness />);
    await userEvent.click(screen.getByRole('button', { name: 'Open' }));
    expect(document.body.style.overflow).toBe('hidden');
    await userEvent.keyboard('{Escape}');
    expect(document.body.style.overflow).toBe('');
  });
});

describe('Pagination', () => {
  it.each([
    [1, 1, [1]],
    [1, 3, [1, 2, 3]],
    [5, 10, [1, null, 4, 5, 6, null, 10]],
    [2, 10, [1, 2, 3, null, 10]],
    [10, 10, [1, null, 9, 10]],
  ])('pageWindow(%i, %i)', (page, count, expected) => {
    expect(pageWindow(page, count)).toEqual(expected);
  });

  it('marks the current page and disables prev on page 1', () => {
    render(<Pagination page={1} pageCount={4} onChange={() => {}} />);
    expect(screen.getByRole('button', { name: 'Page 1' }).getAttribute('aria-current')).toBe(
      'page',
    );
    expect(screen.getByRole('button', { name: 'Previous page' })).toHaveProperty('disabled', true);
  });
});

/** A popover whose parent re-renders while it is open, with a new inline onClose. */
function BusyPopover() {
  const [open, setOpen] = useState(false);
  const [count, setCount] = useState(0);
  const anchorRef = useRef(null);
  return (
    <>
      <button ref={anchorRef} type="button" onClick={() => setOpen(true)} data-testid="anchor">
        Open
      </button>
      <Popover open={open} onClose={() => setOpen(false)} anchorRef={anchorRef} title="Busy">
        <button type="button" data-testid="first">
          First
        </button>
        <button type="button" onClick={() => setCount(count + 1)} data-testid="bump">
          Bumped {count}
        </button>
      </Popover>
    </>
  );
}

describe('Popover', () => {
  // The floating panel is the wide-screen variant; phones get a Sheet (Dialog).
  beforeEach(() => {
    const real = window.matchMedia;
    vi.spyOn(window, 'matchMedia').mockImplementation((query) => ({
      ...real(query),
      matches: true,
    }));
  });
  afterEach(() => vi.restoreAllMocks());

  it('moves focus in on open and keeps it when the parent re-renders', async () => {
    render(<BusyPopover />);
    await userEvent.click(screen.getByTestId('anchor'));
    expect(document.activeElement).toBe(screen.getByTestId('first'));
    await userEvent.click(screen.getByTestId('bump'));
    expect(screen.getByTestId('bump').textContent).toBe('Bumped 1');
    expect(document.activeElement).toBe(screen.getByTestId('bump'));
  });

  it('closes on Escape and returns focus to the anchor', async () => {
    render(<BusyPopover />);
    await userEvent.click(screen.getByTestId('anchor'));
    await userEvent.click(screen.getByTestId('bump'));
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByTestId('bump')).toBeNull();
    expect(document.activeElement).toBe(screen.getByTestId('anchor'));
  });
});
