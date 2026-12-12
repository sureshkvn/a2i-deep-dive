import { z } from 'zod';
import { FORM_ERROR_KEY, TOOLS, type CustomerProfileValues } from '@a2i/contracts';
import { defineForm, messagesFor, type FieldUiMeta } from './defineForm.js';
import { US_STATES, US_STATE_CODES, zipMatchesState } from '../validation/usStates.js';
import { normalizePhone } from '../validation/phone.js';

/**
 * Customer Profile form: the single source of truth.
 *
 * - Tier 1 (declarative): the zod schema below. Its JSON Schema goes to the client.
 * - Tier 2 (remote): `remoteChecks`. Only their tool names go to the client.
 * - Tier 3 (server-only): `serverRules`. Never sent anywhere.
 *
 * Patterns are written in the A2UI regex dialect (ASCII classes, no \p{..}, no \d)
 * so the basic-catalog variant can reuse them as `regex` checks unchanged.
 */

const ui = (meta: FieldUiMeta) => ({ ui: meta });

const nameMsg = messagesFor('Full name', { pattern: 'Use letters, spaces, apostrophes and hyphens' });
const emailMsg = messagesFor('Email', { format: 'Enter a valid email address', pattern: 'Enter a valid email address' });
const phoneMsg = messagesFor('Phone', { pattern: 'Use digits, spaces, ( ) and -, optionally starting with +' });
const line1Msg = messagesFor('Address line 1', { minLength: 'Address line 1 is required' });
const line2Msg = messagesFor('Address line 2');
const cityMsg = messagesFor('City', { minLength: 'City is required' });
const stateMsg = messagesFor('State');
const zipMsg = messagesFor('Postal code', { pattern: 'Use a 5-digit ZIP or ZIP+4 (12345-6789)' });

export const customerProfileSchema = z.object({
  fullName: z
    .string({ error: nameMsg.required })
    .min(2, nameMsg.minLength)
    .max(80, nameMsg.maxLength)
    .regex(/^[A-Za-z][A-Za-z .'-]*$/, nameMsg.pattern)
    .meta(ui({ label: 'Full name', widget: 'text', messages: nameMsg })),
  email: z
    .email({ error: emailMsg.format })
    .max(254, emailMsg.maxLength)
    .meta(ui({ label: 'Email', widget: 'email', remoteCheck: TOOLS.checkEmail, messages: emailMsg })),
  phone: z
    .string({ error: phoneMsg.required })
    .regex(/^[+]?[0-9 ()-]{8,20}$/, phoneMsg.pattern)
    .meta(ui({ label: 'Phone', widget: 'tel', placeholder: '+1 732 555 0142', remoteCheck: TOOLS.checkPhone, messages: phoneMsg })),
  address: z.object({
    line1: z
      .string({ error: line1Msg.required })
      .min(1, line1Msg.required)
      .max(100, line1Msg.maxLength)
      .meta(ui({ label: 'Address line 1', widget: 'text', group: 'address', messages: line1Msg })),
    line2: z
      .string()
      .max(100, line2Msg.maxLength)
      .optional()
      .meta(ui({ label: 'Address line 2 (optional)', widget: 'text', group: 'address', messages: line2Msg })),
    city: z
      .string({ error: cityMsg.required })
      .min(1, cityMsg.required)
      .max(60, cityMsg.maxLength)
      .meta(ui({ label: 'City', widget: 'text', group: 'address', messages: cityMsg })),
    state: z
      .enum(US_STATE_CODES, { error: stateMsg.enum })
      .meta(
        ui({
          label: 'State',
          widget: 'select',
          group: 'address',
          options: US_STATES.map((s) => ({ label: `${s.code} - ${s.name}`, value: s.code })),
          messages: stateMsg,
        }),
      ),
    postalCode: z
      .string({ error: zipMsg.required })
      .regex(/^[0-9]{5}(-[0-9]{4})?$/, zipMsg.pattern)
      .meta(ui({ label: 'Postal code', widget: 'text', group: 'address', remoteCheck: TOOLS.checkPostalCode, messages: zipMsg })),
  }),
});

export type CustomerProfileFormValues = z.infer<typeof customerProfileSchema>;

/** Kept private on purpose: revealing it would help people work around it. */
const DISPOSABLE_DOMAINS = new Set(['mailinator.com', 'tempmail.dev', '10minutemail.com', 'guerrillamail.com']);
const MAX_EMAIL_CHANGES_PER_DAY = 2;

export const customerProfileForm = defineForm({
  id: 'customer-profile',
  title: 'Edit profile',
  schema: customerProfileSchema,
  submitTool: TOOLS.updateProfile,

  remoteChecks: [
    {
      name: TOOLS.checkEmail,
      description: 'Checks that no other customer already uses this email address.',
      inputShape: { email: z.string(), customerId: z.string() },
      field: '/email',
      clientArgs: { email: 'email', customerId: '=customerId' },
      argsFromValues: (v, meta) => ({ email: v.email, customerId: meta.customerId }),
      async run(args, ctx) {
        const owner = await ctx.customers.findByEmail(String(args.email));
        return owner && owner.id !== args.customerId
          ? { valid: false, message: 'This email is already used by another customer' }
          : { valid: true };
      },
    },
    {
      name: TOOLS.checkPhone,
      description: 'Normalizes a phone number to E.164 and checks that it is plausible.',
      inputShape: { phone: z.string() },
      field: '/phone',
      clientArgs: { phone: 'phone' },
      argsFromValues: (v) => ({ phone: v.phone }),
      async run(args) {
        const r = normalizePhone(String(args.phone));
        return r.ok ? { valid: true, normalized: r.e164 } : { valid: false, message: r.reason };
      },
    },
    {
      name: TOOLS.checkPostalCode,
      description: 'Checks that the ZIP code belongs to the selected state.',
      inputShape: { postalCode: z.string(), state: z.string() },
      field: '/address/postalCode',
      clientArgs: { postalCode: 'address.postalCode', state: 'address.state' },
      argsFromValues: (v) => ({ postalCode: v.address.postalCode, state: v.address.state }),
      async run(args) {
        const match = zipMatchesState(String(args.postalCode), String(args.state));
        return match === false
          ? { valid: false, message: `This ZIP code is not in ${String(args.state)}` }
          : { valid: true };
      },
    },
  ],

  serverRules: [
    {
      name: 'caller-owns-profile',
      async run(_v, meta, ctx) {
        return meta.customerId === ctx.callerId ? null : { [FORM_ERROR_KEY]: 'You can only edit your own profile' };
      },
    },
    {
      name: 'record-not-stale',
      async run(_v, meta, ctx) {
        const current = await ctx.customers.get(meta.customerId);
        if (!current) return { [FORM_ERROR_KEY]: 'Customer not found' };
        return current.version === meta.version
          ? null
          : { [FORM_ERROR_KEY]: 'This profile changed elsewhere. Cancel and reopen it to see the latest version.' };
      },
    },
    {
      name: 'no-disposable-email',
      async run(v) {
        const domain = v.email.split('@')[1]?.toLowerCase() ?? '';
        return DISPOSABLE_DOMAINS.has(domain) ? { '/email': 'Use a permanent email address' } : null;
      },
    },
    {
      name: 'email-change-limit',
      async run(v, meta, ctx) {
        const current = await ctx.customers.get(meta.customerId);
        if (!current || current.email.toLowerCase() === v.email.toLowerCase()) return null;
        const since = new Date(ctx.now.getTime() - 24 * 60 * 60 * 1000);
        return ctx.emailChanges.countSince(meta.customerId, since) >= MAX_EMAIL_CHANGES_PER_DAY
          ? { '/email': `Email can be changed at most ${MAX_EMAIL_CHANGES_PER_DAY} times per day` }
          : null;
      },
    },
  ],

  async persist(values, meta, ctx) {
    const before = await ctx.customers.get(meta.customerId);
    const phone = normalizePhone(values.phone);
    const clean: CustomerProfileValues = {
      ...values,
      fullName: values.fullName.trim(),
      phone: phone.ok ? phone.e164 : values.phone,
      address: { ...values.address, line2: values.address.line2?.trim() || undefined },
    };
    const outcome = await ctx.customers.update(meta.customerId, clean, meta.version);
    if (outcome.kind === 'not-found') return { ok: false, fieldErrors: { [FORM_ERROR_KEY]: 'Customer not found' } };
    if (outcome.kind === 'version-conflict') {
      return { ok: false, fieldErrors: { [FORM_ERROR_KEY]: 'This profile changed elsewhere. Cancel and reopen it.' } };
    }
    if (before && before.email.toLowerCase() !== clean.email.toLowerCase()) {
      ctx.emailChanges.record(meta.customerId, ctx.now);
    }
    return { ok: true, value: outcome.customer };
  },

  async load(customerId, ctx) {
    const c = await ctx.customers.get(customerId);
    if (!c) return undefined;
    const values: CustomerProfileFormValues = {
      fullName: c.fullName,
      email: c.email,
      phone: c.phone,
      address: { ...c.address, state: c.address.state as CustomerProfileFormValues['address']['state'] },
    };
    return { values, version: c.version };
  },
});
