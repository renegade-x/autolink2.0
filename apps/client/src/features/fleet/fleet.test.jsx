import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { DataTable } from '../../components/ui/index.js';
import { routes } from '../../router.jsx';
import { renderWithApp } from '../../test/render.jsx';
import { DealershipForm } from '../dealership/DealershipForm.jsx';
import { statusActions } from './FleetRowActions.jsx';
import { PricingStep } from './steps/PricingStep.jsx';

const dealer = { id: 'u1', fullName: 'Bilal Ahmed', email: 'b@mail.test', role: 'dealer' };

const completeDealership = {
  id: 'd1',
  businessName: 'Lahore Motors',
  addressLine: '12 Main Boulevard',
  area: 'Gulberg III',
  city: 'Lahore',
  phone: '03001234567',
  openingHours: 'Mon-Sat 9:00-20:00',
  about: '',
  logoUrl: null,
  isComplete: true,
  defaults: { terms: {}, rules: [] },
};

const json = (status, body) => new Response(JSON.stringify(body), { status });

/**
 * Answers fetch by "METHOD /path" so background refetches do not use up replies.
 * @param {Record<string, () => Response>} handlers
 */
function mockApi(handlers) {
  const fn = vi.fn(async (url, init = {}) => {
    const key = `${init.method ?? 'GET'} ${new URL(url, 'http://test').pathname.replace(/^\/api/, '')}`;
    const handler = handlers[key];
    return handler ? handler(init) : json(404, { error: 'Not found', code: 'NOT_FOUND' });
  });
  vi.stubGlobal('fetch', fn);
  return fn;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('fleet status actions', () => {
  it.each([
    ['draft', []],
    ['active', ['paused', 'archived']],
    ['paused', ['active', 'archived']],
    ['archived', ['paused']],
    ['removed', []],
  ])('%s offers %o', (status, targets) => {
    expect(statusActions(status).map((action) => action.to)).toEqual(targets);
  });

  it('unarchives to paused, so nothing goes live by surprise', () => {
    expect(statusActions('archived')[0].label).toBe('Unarchive');
  });
});

describe('DealershipForm', () => {
  it('puts server validation errors on their fields', async () => {
    mockApi({
      'PUT /dealer/dealership': () =>
        json(422, {
          error: 'Check the highlighted fields.',
          code: 'VALIDATION_ERROR',
          details: [{ path: 'phone', message: 'Enter a Pakistani mobile number.' }],
        }),
    });
    renderWithApp(<DealershipForm dealership={completeDealership} submitLabel="Save" />, {
      user: dealer,
    });
    await userEvent.click(screen.getByTestId('dealership-submit'));
    expect(await screen.findByText('Enter a Pakistani mobile number.')).toBeTruthy();
    expect(screen.getByTestId('dealership-phone').getAttribute('aria-invalid')).toBe('true');
    expect(screen.queryByTestId('dealership-error')).toBeNull();
  });
});

describe('onboarding guard', () => {
  it('sends a dealer with an incomplete profile to onboarding', async () => {
    mockApi({
      'GET /dealer/dealership': () =>
        json(200, { dealership: { ...completeDealership, businessName: null, isComplete: false } }),
    });
    const { router } = renderWithApp(routes, { path: '/dealer/fleet', user: dealer });
    expect(await screen.findByTestId('onboarding-page')).toBeTruthy();
    expect(router.state.location.pathname).toBe('/dealer/onboarding');
  });

  it('goes to the fleet after onboarding is saved', async () => {
    let stored = { ...completeDealership, businessName: null, isComplete: false };
    mockApi({
      'GET /dealer/dealership': () => json(200, { dealership: stored }),
      'PUT /dealer/dealership': () => {
        stored = completeDealership;
        return json(200, { dealership: stored });
      },
      'GET /dealer/vehicles': () => json(200, { items: [], page: 1, pageSize: 12, total: 0 }),
    });
    const { router } = renderWithApp(routes, { path: '/dealer/onboarding', user: dealer });
    await userEvent.type(await screen.findByTestId('dealership-business-name'), 'Lahore Motors');
    await userEvent.click(screen.getByTestId('dealership-submit'));
    expect(await screen.findByTestId('fleet-empty')).toBeTruthy();
    expect(router.state.location.pathname).toBe('/dealer/fleet');
  });

  it('opens the fleet once the profile is complete', async () => {
    mockApi({
      'GET /dealer/dealership': () => json(200, { dealership: completeDealership }),
      'GET /dealer/vehicles': () => json(200, { items: [], page: 1, pageSize: 12, total: 0 }),
    });
    renderWithApp(routes, { path: '/dealer/fleet', user: dealer });
    expect(await screen.findByTestId('fleet-empty')).toBeTruthy();
    expect(screen.getByTestId('dealer-shell-name').textContent).toBe('Lahore Motors');
  });
});

describe('PricingStep', () => {
  const draft = {
    id: 'v1',
    status: 'draft',
    pricePerDay: 9000,
    driverOption: 'self',
    driverFeePerDay: null,
    weeklyDiscountPct: 0,
    monthlyDiscountPct: 0,
    depositAmount: 20000,
    kmPerDay: 200,
    extraKmFee: 25,
    instantBook: false,
  };

  it('asks for a driver fee when the car comes with a driver', async () => {
    const update = vi.fn();
    renderWithApp(<PricingStep vehicle={draft} update={update} onSaved={vi.fn()} />, {
      user: dealer,
    });
    expect(screen.queryByTestId('vehicle-driver-fee')).toBeNull();
    const rentalType = screen.getByTestId('vehicle-driver-option');
    await userEvent.click(within(rentalType).getByRole('button', { name: 'With driver' }));
    await userEvent.click(screen.getByTestId('vehicle-step-next'));
    expect(
      await screen.findByText('Enter a driver fee per day for cars offered with a driver.'),
    ).toBeTruthy();
    expect(update).not.toHaveBeenCalled();
  });

  it('sends only the changed fields', async () => {
    const update = vi.fn().mockResolvedValue({ vehicle: { ...draft, pricePerDay: 9500 } });
    const onSaved = vi.fn();
    renderWithApp(<PricingStep vehicle={draft} update={update} onSaved={onSaved} />, {
      user: dealer,
    });
    const price = screen.getByTestId('vehicle-price');
    await userEvent.clear(price);
    await userEvent.type(price, '9500');
    await userEvent.click(screen.getByTestId('vehicle-step-next'));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(update).toHaveBeenCalledWith({ pricePerDay: 9500 });
  });
});

describe('DataTable', () => {
  const rows = [
    { id: 'a', name: 'Civic', price: 12000 },
    { id: 'b', name: 'Alto', price: 4000 },
    { id: 'c', name: 'Fortuner', price: 25000 },
  ];
  const columns = [
    { key: 'name', header: 'Car', cell: (row) => row.name, sortValue: (row) => row.name },
    { key: 'price', header: 'Price', cell: (row) => row.price, sortValue: (row) => row.price },
  ];
  const names = () =>
    screen
      .getAllByTestId(/^table-row-/)
      .map((row) => within(row).getAllByRole('cell')[0].textContent);

  it('sorts ascending, then descending, then back to the original order', async () => {
    renderWithApp(
      <DataTable
        columns={columns}
        rows={rows}
        rowKey={(row) => row.id}
        testId="table"
        caption="Cars"
      />,
    );
    const sort = screen.getByTestId('table-sort-price');
    await userEvent.click(sort);
    expect(names()).toEqual(['Alto', 'Civic', 'Fortuner']);
    await userEvent.click(sort);
    expect(names()).toEqual(['Fortuner', 'Civic', 'Alto']);
    await userEvent.click(sort);
    expect(names()).toEqual(['Civic', 'Alto', 'Fortuner']);
  });
});
