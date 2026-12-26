import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { StudyPlanMetrics } from '../../types/study_plan';
import { StudyPlanSummaryCard } from './StudyPlanSummaryCard';

interface OpenApiPropertySchema {
  type?: string;
}

interface OpenApiMetricsSchema {
  properties?: Record<string, OpenApiPropertySchema>;
}

interface OpenApiDocument {
  components?: {
    schemas?: Record<string, OpenApiMetricsSchema>;
  };
}

function resolveOpenApiPath(): string {
  const candidates = [
    resolve(process.cwd(), 'docs/openapi.json'),
    resolve(process.cwd(), '../docs/openapi.json'),
  ];
  const match = candidates.find((candidate) => existsSync(candidate));
  if (!match) {
    throw new Error('Could not locate docs/openapi.json from the project root');
  }
  return match;
}

const TILES: ReadonlyArray<{ label: string; property: keyof StudyPlanMetrics }> = [
  { label: 'Courses', property: 'enrolled_courses_count' },
  { label: 'Pending tasks', property: 'assignments_due_count' },
  { label: 'Minutes planned', property: 'total_suggested_minutes' },
  { label: 'Overdue', property: 'overdue_count' },
];

function readMetricPropertyNames(): string[] {
  const raw = readFileSync(resolveOpenApiPath(), 'utf8');
  const parsed: unknown = JSON.parse(raw);
  if (typeof parsed !== 'object' || parsed === null) {
    throw new Error('openapi.json is not a JSON object');
  }
  const schema = (parsed as OpenApiDocument).components?.schemas?.StudyPlanMetrics;
  const properties = schema?.properties;
  if (!properties) {
    throw new Error('openapi.json is missing StudyPlanMetrics.properties');
  }
  return Object.keys(properties);
}

function buildMetrics(propertyNames: string[]): StudyPlanMetrics {
  const value = (key: keyof StudyPlanMetrics): number => {
    const index = propertyNames.indexOf(key);
    if (index === -1) {
      throw new Error(`openapi StudyPlanMetrics is missing property "${key}"`);
    }
    return index + 1;
  };
  return {
    enrolled_courses_count: value('enrolled_courses_count'),
    assignments_due_count: value('assignments_due_count'),
    overdue_count: value('overdue_count'),
    tight_count: value('tight_count'),
    total_suggested_minutes: value('total_suggested_minutes'),
    applications_count: value('applications_count'),
    open_internships_count: value('open_internships_count'),
  };
}

describe('StudyPlanSummaryCard metric keys', () => {
  it('renders each tile with the value of its backend property from openapi', () => {
    const propertyNames = readMetricPropertyNames();

    for (const tile of TILES) {
      expect(propertyNames).toContain(tile.property);
    }

    const metrics = buildMetrics(propertyNames);
    const tileValues = TILES.map((tile) => metrics[tile.property]);
    expect(new Set(tileValues).size).toBe(TILES.length);

    render(
      <StudyPlanSummaryCard
        summary={{ headline: 'Test headline', sentences: ['Test sentence.'], metrics }}
      />
    );

    for (const tile of TILES) {
      expect(screen.getByText(tile.label)).toBeInTheDocument();
      expect(screen.getByText(String(metrics[tile.property]))).toBeInTheDocument();
    }
  });
});
