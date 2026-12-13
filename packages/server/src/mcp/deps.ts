import { createHash } from 'node:crypto';
import type { CallToolResult } from '@modelcontextprotocol/server';
import { A2UI_MIME_TYPE, type A2uiMessage } from '@a2i/contracts';
import type { FormContext } from '../forms/defineForm.js';
import type { FormService } from '../forms/FormService.js';
import type { ProfileSurface } from '../a2ui/profileSurface.js';
import type { CustomerRepository, EmailChangeLog } from '../domain/CustomerRepository.js';
import type { OrderRepository } from '../domain/OrderRepository.js';
import type { OrdersSurface } from '../a2ui/ordersSurface.js';
import type { customerProfileSchema } from '../forms/customerProfile.form.js';

export const APP_RESOURCE_URI = 'ui://customer-profile/app';

/**
 * The URI the app bundle is published under: APP_RESOURCE_URI plus a hash of its
 * contents. Claude caches ui:// resources by URI and does not re-read them, so a
 * rebuilt bundle must get a new URI or the host keeps rendering the old one.
 */
export function appResourceUri(html: string | undefined): string {
  if (html === undefined) return `${APP_RESOURCE_URI}/unbuilt`;
  return `${APP_RESOURCE_URI}/${createHash('sha256').update(html).digest('hex').slice(0, 12)}`;
}

/** Everything the tool handlers need. Built once by the composition root. */
export interface ServerDeps {
  customers: CustomerRepository;
  emailChanges: EmailChangeLog;
  form: FormService<typeof customerProfileSchema>;
  surface: ProfileSurface<typeof customerProfileSchema>;
  orders: OrderRepository;
  /** Second surface (`order-history`) in the same app instance as the profile. */
  ordersSurface: OrdersSurface;
  /** Simulated caller identity (no OAuth in the spike). */
  callerId: string;
  /** Returns the built single-file app, or undefined if `pnpm build` has not run. */
  loadAppHtml(): string | undefined;
  now(): Date;
}

export function formContext(deps: ServerDeps): FormContext {
  return { callerId: deps.callerId, now: deps.now(), customers: deps.customers, emailChanges: deps.emailChanges };
}

/**
 * Standard tool result: a text block (what non-UI hosts and the model read),
 * an optional A2UI payload as an embedded resource, and optional structuredContent.
 */
export function toolResult(opts: {
  text: string;
  a2ui?: A2uiMessage[];
  structured?: Record<string, unknown>;
  isError?: boolean;
}): CallToolResult {
  const content: CallToolResult['content'] = [{ type: 'text', text: opts.text }];
  if (opts.a2ui?.length) {
    content.push({
      type: 'resource',
      resource: {
        uri: 'a2ui://customer-profile/messages',
        mimeType: A2UI_MIME_TYPE,
        text: JSON.stringify(opts.a2ui),
      },
    });
  }
  // Claude passes the app only text and structuredContent (embedded resources are
  // dropped), so the A2UI payload also rides in structuredContent.a2ui. The resource
  // block stays for A2UI-aware clients that read content.
  const structured = opts.a2ui?.length ? { ...opts.structured, a2ui: opts.a2ui } : opts.structured;
  return {
    content,
    ...(structured ? { structuredContent: structured } : {}),
    ...(opts.isError ? { isError: true } : {}),
  };
}
