import { useCallback, useRef, useState } from 'react';
import type { CheckResult, FieldUiSpec } from '@a2i/contracts';
import type { ServerGateway } from '../../../gateway/ServerGateway.js';

export interface RemoteCheckState {
  pending: Record<string, boolean>;
  /** Normalized values reported by checks (e.g. phone in E.164), shown as hints. */
  hints: Record<string, string>;
  /** Runs the field's remote check. Resolves to an error message, or null when valid/skipped. */
  run(field: FieldUiSpec, getValue: (name: string) => unknown, context: Record<string, unknown>): Promise<string | null>;
}

/**
 * Tier 2 from the client: calls the field's app-only check tool on blur.
 * - results are cached per argument set (RHF re-validates often)
 * - a response that arrives after a newer request for the same field is dropped
 */
export function useRemoteCheck(gateway: ServerGateway): RemoteCheckState {
  const cache = useRef(new Map<string, CheckResult>());
  const sequence = useRef(new Map<string, number>());
  const [pending, setPending] = useState<Record<string, boolean>>({});
  const [hints, setHints] = useState<Record<string, string>>({});

  const run = useCallback<RemoteCheckState['run']>(
    async (field, getValue, context) => {
      const ref = field.remoteCheck;
      if (!ref) return null;

      const args: Record<string, unknown> = {};
      for (const [arg, source] of Object.entries(ref.args)) {
        args[arg] = source.startsWith('=') ? context[source.slice(1)] : getValue(source);
      }
      if (Object.values(args).some((v) => v === undefined || v === '')) return null;

      const key = `${ref.tool}:${JSON.stringify(args)}`;
      let result = cache.current.get(key);
      if (!result) {
        const seq = (sequence.current.get(field.name) ?? 0) + 1;
        sequence.current.set(field.name, seq);
        setPending((p) => ({ ...p, [field.name]: true }));
        try {
          const outcome = await gateway.call<CheckResult>(ref.tool, args);
          if (sequence.current.get(field.name) !== seq) return null; // stale
          result = outcome.data ?? { valid: true };
          cache.current.set(key, result);
        } catch (err) {
          console.warn(`Remote check ${ref.tool} failed; the server re-checks on submit`, err);
          return null;
        } finally {
          if (sequence.current.get(field.name) === seq) setPending((p) => ({ ...p, [field.name]: false }));
        }
      }

      setHints((h) => {
        const next = { ...h };
        if (result.valid && result.normalized) next[field.name] = result.normalized;
        else delete next[field.name];
        return next;
      });
      return result.valid ? null : result.message ?? 'Invalid value';
    },
    [gateway],
  );

  return { pending, hints, run };
}
