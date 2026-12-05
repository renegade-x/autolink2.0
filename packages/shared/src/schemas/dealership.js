import { z } from 'zod';

import { CITIES, LIMITS } from '../constants.js';
import { optionalText, requiredText } from './common.js';
import { phoneSchema } from './user.js';

export const citySchema = z.enum(CITIES, `Choose a city: ${CITIES.join(', ')}.`);
export const areaSchema = requiredText('Area', LIMITS.AREA);

/** PUT /dealer/dealership. Every field but "about" is needed before cars can be published. */
export const dealershipSchema = z.object({
  businessName: requiredText('Business name', LIMITS.BUSINESS_NAME),
  addressLine: requiredText('Address', LIMITS.ADDRESS_LINE),
  area: areaSchema,
  city: citySchema,
  phone: phoneSchema,
  openingHours: requiredText('Opening hours', LIMITS.OPENING_HOURS),
  about: optionalText('About', LIMITS.ABOUT_MAX),
});

/** @typedef {z.infer<typeof dealershipSchema>} DealershipInput */
