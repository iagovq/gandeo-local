import { z } from 'zod';

const safeColorPattern = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
const shortTextSchema = z.string().trim().min(1).max(160);
const optionalShortTextSchema = z.string().trim().min(1).max(240).optional();
const keySchema = z.string().trim().min(1).max(64).regex(/^[a-zA-Z0-9_.-]+$/);
const cellValueSchema = z.union([
  z.string().trim().max(160),
  z.number().finite(),
  z.null(),
]);

const chartSeriesSchema = z.object({
  key: keySchema,
  label: shortTextSchema,
  color: z.string().trim().regex(safeColorPattern).optional(),
}).strict();

export const gandeoBotChartVisualSchema = z.object({
  kind: z.literal('chart'),
  chartType: z.enum(['line', 'bar', 'area', 'pie']),
  title: shortTextSchema,
  subtitle: optionalShortTextSchema,
  unit: z.string().trim().max(32).optional(),
  xKey: keySchema,
  series: z.array(chartSeriesSchema).min(1).max(5),
  data: z.array(z.record(keySchema, cellValueSchema)).min(1).max(60),
  footnote: optionalShortTextSchema,
}).strict();

export const gandeoBotKpiGridVisualSchema = z.object({
  kind: z.literal('kpi_grid'),
  title: optionalShortTextSchema,
  items: z.array(
    z.object({
      label: shortTextSchema,
      value: z.string().trim().min(1).max(80),
      hint: optionalShortTextSchema,
      tone: z.enum(['neutral', 'positive', 'warning', 'danger']).optional(),
    }).strict(),
  ).min(1).max(6),
  footnote: optionalShortTextSchema,
}).strict();

export const gandeoBotTableVisualSchema = z.object({
  kind: z.literal('table'),
  title: shortTextSchema,
  subtitle: optionalShortTextSchema,
  columns: z.array(
    z.object({
      key: keySchema,
      label: shortTextSchema,
      align: z.enum(['left', 'right']).optional(),
    }).strict(),
  ).min(1).max(8),
  rows: z.array(z.record(keySchema, cellValueSchema)).min(1).max(30),
  footnote: optionalShortTextSchema,
}).strict();

export const gandeoBotVisualBlockSchema = z.discriminatedUnion('kind', [
  gandeoBotChartVisualSchema,
  gandeoBotKpiGridVisualSchema,
  gandeoBotTableVisualSchema,
]);

export const gandeoBotVisualListSchema = z.array(gandeoBotVisualBlockSchema).max(4);

export type GandeoBotChartVisual = z.infer<typeof gandeoBotChartVisualSchema>;
export type GandeoBotKpiGridVisual = z.infer<typeof gandeoBotKpiGridVisualSchema>;
export type GandeoBotTableVisual = z.infer<typeof gandeoBotTableVisualSchema>;
export type GandeoBotVisualBlock = z.infer<typeof gandeoBotVisualBlockSchema>;

export const GANDEO_VISUAL_START = '[[GANDEO_VISUAL]]';
export const GANDEO_VISUAL_END = '[[/GANDEO_VISUAL]]';

const visualBlockPattern = /\[\[GANDEO_VISUALS?\]\]([\s\S]*?)\[\[\/GANDEO_VISUALS?\]\]/g;
const unclosedVisualPattern = /\[\[GANDEO_VISUALS?\]\]([\s\S]*)$/;
const markdownPipeTableLinePattern = /^\s*\|.*\|\s*$/;
const markdownPipeTableSeparatorPattern = /^\s*\|(?:\s*:?-{2,}:?\s*\|)+\s*$/;

function splitPipeRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => cell.trim());
}

function extractOrStripMarkdownTables(
  text: string,
  promoteToVisuals: boolean,
  maxNewVisuals: number,
): { text: string; promotedTables: GandeoBotTableVisual[] } {
  const lines = text.split('\n');
  const kept: string[] = [];
  const promotedTables: GandeoBotTableVisual[] = [];
  let i = 0;

  while (i < lines.length) {
    const isTableStart =
      markdownPipeTableLinePattern.test(lines[i])
      && i + 1 < lines.length
      && markdownPipeTableSeparatorPattern.test(lines[i + 1]);

    if (isTableStart) {
      const headers = splitPipeRow(lines[i]);
      const alignments = splitPipeRow(lines[i + 1]);
      i += 2;
      const bodyRows: string[][] = [];
      while (i < lines.length && markdownPipeTableLinePattern.test(lines[i])) {
        bodyRows.push(splitPipeRow(lines[i]));
        i += 1;
      }

      if (
        promoteToVisuals
        && promotedTables.length < maxNewVisuals
        && headers.length >= 1
        && headers.length <= 8
        && bodyRows.length >= 1
      ) {
        const columns = headers.map((label, idx) => ({
          key: `col_${idx}`,
          label: label.slice(0, 160) || `Columna ${idx + 1}`,
          align: (alignments[idx]?.endsWith(':') && !alignments[idx]?.startsWith(':') ? 'right' : 'left') as 'left' | 'right',
        }));
        const rows = bodyRows.slice(0, 30).map((cells) => {
          const row: Record<string, string | null> = {};
          columns.forEach((col, idx) => {
            row[col.key] = (cells[idx] ?? '').slice(0, 160) || null;
          });
          return row;
        });
        const candidate = gandeoBotTableVisualSchema.safeParse({
          kind: 'table',
          title: headers.slice(0, 2).join(' · ').slice(0, 120) || 'Tabla de datos',
          columns,
          rows,
        });
        if (candidate.success) {
          promotedTables.push(candidate.data);
        }
      }
      continue;
    }

    kept.push(lines[i]);
    i += 1;
  }

  return { text: kept.join('\n'), promotedTables };
}

function stripOptionalCodeFence(raw: string) {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenced ? fenced[1].trim() : trimmed;
}

export function parseGandeoBotVisualBlocks(value: unknown): GandeoBotVisualBlock[] {
  if (!value) return [];
  const items = Array.isArray(value) ? value : [value];
  const valid: GandeoBotVisualBlock[] = [];
  for (const item of items) {
    if (valid.length >= 4) break;
    const parsed = gandeoBotVisualBlockSchema.safeParse(item);
    if (parsed.success) {
      valid.push(parsed.data);
    }
  }
  return valid;
}

function tryParseVisualPayload(rawJson: string, visuals: GandeoBotVisualBlock[]) {
  try {
    const cleaned = stripOptionalCodeFence(rawJson);
    const parsed = JSON.parse(cleaned) as unknown;
    const valid = parseGandeoBotVisualBlocks(parsed);
    for (const block of valid) {
      if (visuals.length < 4) {
        visuals.push(block);
      }
    }
  } catch {
    // Ignore malformed visual blocks without losing the assistant's text answer.
  }
}

export function extractGandeoBotVisuals(text: string): {
  content: string;
  visuals: GandeoBotVisualBlock[];
} {
  const visuals: GandeoBotVisualBlock[] = [];
  let stripped = text.replace(visualBlockPattern, (_match, rawJson: string) => {
    tryParseVisualPayload(rawJson, visuals);
    return '';
  });

  // Handle an unclosed [[GANDEO_VISUAL]] block at the end of a response gracefully.
  const unclosedMatch = stripped.match(unclosedVisualPattern);
  if (unclosedMatch) {
    tryParseVisualPayload(unclosedMatch[1], visuals);
    stripped = stripped.slice(0, unclosedMatch.index);
  }

  const hasTableVisual = visuals.some((block) => block.kind === 'table');
  const tablePass = extractOrStripMarkdownTables(
    stripped,
    !hasTableVisual,
    Math.max(0, 4 - visuals.length),
  );
  for (const promoted of tablePass.promotedTables) {
    if (visuals.length < 4) {
      visuals.push(promoted);
    }
  }

  // Strip any stray protocol tags defensively so users never see internal markers.
  const cleanedContent = tablePass.text
    .replace(/\[\[\/?GANDEO_VISUALS?\]\]/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return {
    content: cleanedContent,
    visuals,
  };
}
