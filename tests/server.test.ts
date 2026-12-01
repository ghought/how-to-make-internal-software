import { describe, expect, it } from 'vitest';
import { BUILDER_SCHEMA, builderResponse } from '../server/handlers';
import { operationListSchema } from '../src/engine/operations';

describe('builder response parsing', () => {
  it('parses operations sent as a JSON string and validates them', () => {
    const r = builderResponse.parse({
      kind: 'operations',
      operations_json: '[{"op":"set_duplicate_policy","policy":"ignore"},{"op":"set_change_policy","policy":"review"}]',
    });
    if (r.kind !== 'operations') throw new Error('wrong kind');
    expect(operationListSchema.safeParse(r.operations_json).success).toBe(true);
  });

  it('rejects operations_json that is not JSON, so the server retries', () => {
    expect(builderResponse.safeParse({ kind: 'operations', operations_json: 'set it to review' }).success).toBe(false);
  });

  it('rejects empty operation objects (what an untyped item schema produced)', () => {
    const r = builderResponse.parse({ kind: 'operations', operations_json: '[{}]' });
    if (r.kind !== 'operations') throw new Error('wrong kind');
    expect(operationListSchema.safeParse(r.operations_json).success).toBe(false);
  });

  it('never asks the provider for an untyped array of objects', () => {
    const props = BUILDER_SCHEMA.properties as Record<string, { type: string; items?: { type?: string; properties?: unknown } }>;
    for (const p of Object.values(props)) {
      if (p.type === 'array' && p.items?.type === 'object') expect(p.items.properties).toBeDefined();
    }
    expect(props.operations_json.type).toBe('string');
  });
});
