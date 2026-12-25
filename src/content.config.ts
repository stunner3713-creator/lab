import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const topics = defineCollection({
  loader: glob({ pattern: '**/*.mdx', base: './src/content/topics' }),
  schema: z.object({
    title: z.string(),
    /** Tier 1: broad field of science, e.g. Physics. */
    field: z.string(),
    /** Tier 2: category inside the field, e.g. Quantum Mechanics. */
    category: z.string(),
    tags: z.array(z.string()),
    summary: z.string(),
    related: z.array(z.string()).default([]),
    status: z.enum(['available', 'coming-soon']).default('coming-soon'),
    difficulty: z.enum(['introductory', 'intermediate', 'advanced']).default('introductory'),
    order: z.number().default(0),
    estimatedMinutes: z.number().int().min(1).max(180).default(5),
  }),
});

export const collections = { topics };
