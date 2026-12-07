import { describe, expect, it } from 'vitest';
import { ProcessDocumentSchema } from './process-schema';

// Tests for ADR-001, section "Verification".
// The schema checks DOCUMENT validity only (level 1, decision D2).
// The "must accept" cases protect D2: never change them to make an implementation pass.

type Json = Record<string, unknown>;

const node = (id: string, kind = 'task', label = 'Step'): Json => ({ id, kind, label });

const edge = (id: string, source: string, target: string, condition?: Json): Json =>
  condition === undefined ? { id, source, target } : { id, source, target, condition };

const doc = (process: Partial<Json> = {}, layout: Json = { nodes: {} }): Json => ({
  schemaVersion: 1,
  process: { id: 'p1', name: 'Order handling', nodes: [], edges: [], ...process },
  layout,
});

const accepts = (input: unknown) => expect(ProcessDocumentSchema.safeParse(input).success).toBe(true);
const rejects = (input: unknown) => expect(ProcessDocumentSchema.safeParse(input).success).toBe(false);

describe('ProcessDocumentSchema', () => {
  describe('must accept (level 2 problems are not schema errors)', () => {
    it('an empty process (zero nodes and edges)', () => {
      accepts(doc());
    });

    it('a process without a start node', () => {
      accepts(doc({ nodes: [node('n1', 'task'), node('n2', 'end')] }));
    });

    it('a process with an empty name', () => {
      accepts(doc({ name: '' }));
    });

    it('a node with an empty label', () => {
      accepts(doc({ nodes: [node('n1', 'task', '')] }));
    });

    it('an edge whose source or target points to no existing node', () => {
      accepts(doc({ nodes: [node('n1')], edges: [edge('e1', 'n1', 'missing'), edge('e2', 'ghost', 'n1')] }));
    });

    it('an edge whose source or target is an empty string', () => {
      accepts(doc({ nodes: [node('n1')], edges: [edge('e1', '', 'n1'), edge('e2', 'n1', '')] }));
    });

    it('a decision with one branch, and a decision edge without a condition', () => {
      accepts(
        doc({
          nodes: [node('d1', 'decision', 'Approved?'), node('n1')],
          edges: [edge('e1', 'd1', 'n1')],
        }),
      );
    });

    it('a condition on an edge leaving a task', () => {
      accepts(
        doc({
          nodes: [node('n1', 'task'), node('n2', 'task')],
          edges: [edge('e1', 'n1', 'n2', { type: 'text', label: 'yes' })],
        }),
      );
    });

    it('a self-loop (source === target)', () => {
      accepts(doc({ nodes: [node('n1')], edges: [edge('e1', 'n1', 'n1')] }));
    });

    it('two edges between the same pair of nodes', () => {
      accepts(doc({ nodes: [node('n1'), node('n2')], edges: [edge('e1', 'n1', 'n2'), edge('e2', 'n1', 'n2')] }));
    });

    it('a default condition without a label', () => {
      accepts(
        doc({
          nodes: [node('d1', 'decision'), node('n1')],
          edges: [edge('e1', 'd1', 'n1', { type: 'default' })],
        }),
      );
    });

    it('a layout with an orphaned entry', () => {
      accepts(doc({ nodes: [node('n1')] }, { nodes: { n1: { x: 0, y: 0 }, gone: { x: 10, y: 10 } } }));
    });

    it('a layout with no entry for an existing node', () => {
      accepts(doc({ nodes: [node('n1'), node('n2')] }, { nodes: { n1: { x: 0, y: 0 } } }));
    });
  });

  describe('must reject (level 1: the document cannot be read)', () => {
    it('an unsupported schemaVersion', () => {
      rejects({ ...doc(), schemaVersion: 2 });
    });

    it('an unknown node kind', () => {
      rejects(doc({ nodes: [node('n1', 'parallel')] }));
    });

    it('an unknown condition type', () => {
      rejects(
        doc({
          nodes: [node('d1', 'decision'), node('n1')],
          edges: [edge('e1', 'd1', 'n1', { type: 'expression', label: 'x > 1' })],
        }),
      );
    });

    it('a text condition without a label field', () => {
      rejects(
        doc({
          nodes: [node('d1', 'decision'), node('n1')],
          edges: [edge('e1', 'd1', 'n1', { type: 'text' })],
        }),
      );
    });

    it('an empty process id', () => {
      rejects(doc({ id: '' }));
    });

    it('an empty node id', () => {
      rejects(doc({ nodes: [node('')] }));
    });

    it('an empty edge id', () => {
      rejects(doc({ nodes: [node('n1')], edges: [edge('', 'n1', 'n1')] }));
    });

    it('a duplicate id in nodes, with a path to the second occurrence', () => {
      const result = ProcessDocumentSchema.safeParse(doc({ nodes: [node('n1'), node('n1')] }));
      expect(result.success).toBe(false);
      expect(result.error?.issues[0]?.path).toEqual(['process', 'nodes', 1, 'id']);
    });

    it('a duplicate id in edges, with a path to the second occurrence', () => {
      const result = ProcessDocumentSchema.safeParse(
        doc({ nodes: [node('n1')], edges: [edge('e1', 'n1', 'n1'), edge('e1', 'n1', 'n1')] }),
      );
      expect(result.success).toBe(false);
      expect(result.error?.issues[0]?.path).toEqual(['process', 'edges', 1, 'id']);
    });

    it('nodes that is not an array', () => {
      rejects(doc({ nodes: {} }));
    });

    it('edges that is not an array', () => {
      rejects(doc({ edges: 'e1' }));
    });
  });

  describe('identity vs reference', () => {
    it('the same id may appear once in nodes and once in edges', () => {
      // IDs are unique within their own collection, not across collections.
      accepts(doc({ nodes: [node('x1')], edges: [edge('x1', 'x1', 'x1')] }));
    });
  });
});
