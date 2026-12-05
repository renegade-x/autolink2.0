import { describe, expect, it } from 'vitest';

import { LIMITS } from '../src/constants.js';
import {
  dealershipSchema,
  loginSchema,
  passwordChangeSchema,
  profileUpdateSchema,
  signupSchema,
} from '../src/schemas/index.js';
import { expectInvalidAt, expectValid, itChecksTextLength } from './helpers.js';

const signup = {
  fullName: 'Ayesha Malik',
  email: 'ayesha@example.com',
  password: 'weekend2026',
  role: 'customer',
};

describe('signupSchema', () => {
  it('accepts a customer and a dealer', () => {
    expectValid(signupSchema, signup);
    expectValid(signupSchema, { ...signup, role: 'dealer' });
  });

  it('refuses admin sign-up', () => {
    expectInvalidAt(signupSchema, { ...signup, role: 'admin' }, 'role');
  });

  describe('full name', () => {
    itChecksTextLength(signupSchema, signup, 'fullName', LIMITS.FULL_NAME);

    it('is stored trimmed', () => {
      expect(expectValid(signupSchema, { ...signup, fullName: '  Ayesha Malik ' }).fullName).toBe(
        'Ayesha Malik',
      );
    });
  });

  describe('email', () => {
    it('is trimmed and lower-cased (unique case-insensitively)', () => {
      expect(expectValid(signupSchema, { ...signup, email: ' Ayesha@Example.COM ' }).email).toBe(
        'ayesha@example.com',
      );
    });

    it.each(['ayesha', 'ayesha@', '@example.com', 'a b@example.com', ''])(
      'rejects "%s"',
      (email) => {
        expectInvalidAt(signupSchema, { ...signup, email }, 'email');
      },
    );

    it('rejects addresses over 254 characters', () => {
      const email = `${'a'.repeat(243)}@example.com`;
      expectInvalidAt(signupSchema, { ...signup, email }, 'email');
    });
  });

  describe('password', () => {
    it.each([
      ['abcdefg1', true, '8 characters'],
      ['abcdef1', false, '7 characters'],
      [`${'a'.repeat(63)}1`, true, '64 characters'],
      [`${'a'.repeat(64)}1`, false, '65 characters'],
      ['abcdefgh', false, 'no number'],
      ['12345678', false, 'no letter'],
      [' abcdef1 ', true, 'spaces count and are kept'],
    ])('"%s" → valid: %s (%s)', (password, valid) => {
      expect(signupSchema.safeParse({ ...signup, password }).success).toBe(valid);
    });

    it('explains what is missing', () => {
      expect(expectInvalidAt(signupSchema, { ...signup, password: 'abcdefgh' }, 'password')).toBe(
        'Password must include at least one number.',
      );
    });
  });

  describe('phone (optional for customers)', () => {
    it.each([
      ['+92 300-1234567', '+923001234567'],
      ['0300 1234567', '03001234567'],
      ['0300-123-4567', '03001234567'],
      ['123456789012345', '123456789012345'],
    ])('"%s" is stored as "%s"', (phone, stored) => {
      expect(expectValid(signupSchema, { ...signup, phone }).phone).toBe(stored);
    });

    it.each(['300123456', '1234567890123456', 'call me', '+92 (300) 1234567', '92+3001234567'])(
      'rejects "%s"',
      (phone) => {
        expectInvalidAt(signupSchema, { ...signup, phone }, 'phone');
      },
    );

    it('may be left out or empty', () => {
      expect(expectValid(signupSchema, signup).phone).toBeUndefined();
      expect(expectValid(signupSchema, { ...signup, phone: '' }).phone).toBeNull();
    });
  });
});

describe('loginSchema', () => {
  it('defaults remember to false', () => {
    expect(expectValid(loginSchema, { email: 'a@example.com', password: 'x' }).remember).toBe(
      false,
    );
  });

  it('only checks the password is present (no rule hints on login)', () => {
    expectValid(loginSchema, { email: 'a@example.com', password: 'short' });
    expectInvalidAt(loginSchema, { email: 'a@example.com', password: '' }, 'password');
  });
});

describe('profileUpdateSchema and passwordChangeSchema', () => {
  it('can clear the phone with null or an empty string', () => {
    expect(expectValid(profileUpdateSchema, { fullName: 'Hamza', phone: null }).phone).toBeNull();
    expect(expectValid(profileUpdateSchema, { fullName: 'Hamza', phone: '' }).phone).toBeNull();
  });

  it('requires the current password and a valid new one', () => {
    expectValid(passwordChangeSchema, { currentPassword: 'old', newPassword: 'newpass123' });
    expectInvalidAt(
      passwordChangeSchema,
      { currentPassword: '', newPassword: 'newpass123' },
      'currentPassword',
    );
    expectInvalidAt(
      passwordChangeSchema,
      { currentPassword: 'old', newPassword: 'short1' },
      'newPassword',
    );
  });
});

const dealership = {
  businessName: 'Prestige Rentals',
  addressLine: '12-B Main Boulevard',
  area: 'Gulberg III',
  city: 'Lahore',
  phone: '+92 42 3571 0000',
  openingHours: 'Mon-Sat 9:00-19:00',
};

describe('dealershipSchema', () => {
  it('accepts a complete profile without "about"', () => {
    expect(expectValid(dealershipSchema, dealership).about).toBeUndefined();
  });

  describe('business name', () =>
    itChecksTextLength(dealershipSchema, dealership, 'businessName', LIMITS.BUSINESS_NAME));
  describe('address', () =>
    itChecksTextLength(dealershipSchema, dealership, 'addressLine', LIMITS.ADDRESS_LINE));
  describe('area', () => itChecksTextLength(dealershipSchema, dealership, 'area', LIMITS.AREA));

  it('requires a phone for dealerships', () => {
    const { phone: _phone, ...withoutPhone } = dealership;
    expectInvalidAt(dealershipSchema, withoutPhone, 'phone');
    expectInvalidAt(dealershipSchema, { ...dealership, phone: '' }, 'phone');
  });

  it.each(['Lahore', 'Karachi', 'Islamabad', 'Rawalpindi', 'Faisalabad', 'Multan', 'Peshawar'])(
    'accepts supported city %s',
    (city) => {
      expectValid(dealershipSchema, { ...dealership, city });
    },
  );

  it.each(['Quetta', 'lahore', ''])('rejects city "%s"', (city) => {
    expectInvalidAt(dealershipSchema, { ...dealership, city }, 'city');
  });

  it('limits "about" to 1,000 characters', () => {
    expectValid(dealershipSchema, { ...dealership, about: 'a'.repeat(LIMITS.ABOUT_MAX) });
    expectInvalidAt(
      dealershipSchema,
      { ...dealership, about: 'a'.repeat(LIMITS.ABOUT_MAX + 1) },
      'about',
    );
  });
});
