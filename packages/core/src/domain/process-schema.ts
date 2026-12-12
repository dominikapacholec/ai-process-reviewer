import { z } from 'zod';

// Level 1 (document validity) only — see ADR-001, decision D2.
// Process rules (labels, references, start nodes, branches) belong to validation rules, not here.

export const SUPPORTED_SCHEMA_VERSION = 1;

export const NODE_KINDS = ['start', 'end', 'task', 'decision'] as const;

// Identity: an element's own id must be non-empty (unique within its collection is checked below).
const NodeIdSchema = z.string().min(1).brand<'NodeId'>();
const EdgeIdSchema = z.string().min(1).brand<'EdgeId'>();

// Reference: any string, which may point to no element (reported by a rule, level 2).
const NodeRefSchema = z.string().brand<'NodeId'>();
const EdgeRefSchema = z.string().brand<'EdgeId'>();

export const NodeKindSchema = z.enum(NODE_KINDS);

export const ProcessNodeSchema = z.object({
  id: NodeIdSchema,
  kind: NodeKindSchema,
  label: z.string(),
  description: z.string().optional(),
});

export const EdgeConditionSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('text'), label: z.string() }),
  z.object({ type: z.literal('default'), label: z.string().optional() }),
]);

export const ProcessEdgeSchema = z.object({
  id: EdgeIdSchema,
  source: NodeRefSchema,
  target: NodeRefSchema,
  condition: EdgeConditionSchema.optional(),
});

// Reports every repeated id at the path of its later occurrence, e.g. ['process', 'nodes', 1, 'id'].
function withUniqueIds<T extends z.ZodType<{ id: string }>>(item: T) {
  return z.array(item).superRefine((items, ctx) => {
    const seen = new Set<string>();
    items.forEach((element, index) => {
      if (seen.has(element.id)) {
        ctx.addIssue({ code: 'custom', message: `Duplicate id "${element.id}"`, path: [index, 'id'] });
      }
      seen.add(element.id);
    });
  });
}

export const ProcessSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  description: z.string().optional(),
  nodes: withUniqueIds(ProcessNodeSchema),
  edges: withUniqueIds(ProcessEdgeSchema),
});

const PointSchema = z.object({ x: z.number(), y: z.number() });

// Orphaned entries and missing entries are both allowed (ADR-001, D1).
export const DiagramLayoutSchema = z.object({
  nodes: z.record(NodeRefSchema, PointSchema),
  // EdgeLayout shape is decided after the diagram library spike; kept opaque so it is not stripped.
  edges: z.record(EdgeRefSchema, z.unknown()).optional(),
});

export const ProcessDocumentSchema = z.object({
  schemaVersion: z.literal(SUPPORTED_SCHEMA_VERSION),
  process: ProcessSchema,
  layout: DiagramLayoutSchema,
});

export type NodeKind = z.infer<typeof NodeKindSchema>;
export type NodeId = z.infer<typeof NodeIdSchema>;
export type EdgeId = z.infer<typeof EdgeIdSchema>;
export type ProcessNode = z.infer<typeof ProcessNodeSchema>;
export type EdgeCondition = z.infer<typeof EdgeConditionSchema>;
export type ProcessEdge = z.infer<typeof ProcessEdgeSchema>;
export type Process = z.infer<typeof ProcessSchema>;
export type DiagramLayout = z.infer<typeof DiagramLayoutSchema>;
export type ProcessDocument = z.infer<typeof ProcessDocumentSchema>;
