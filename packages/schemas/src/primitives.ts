import { z } from 'zod';

export const EpistemicStatusSchema = z.enum([
  'demo',
  'observed',
  'modeled',
  'verified',
  'unavailable'
]);
export type EpistemicStatus = z.infer<typeof EpistemicStatusSchema>;

export const PillarIdSchema = z.enum([
  'maps',
  'reviews',
  'web',
  'nap',
  'geo',
  'social'
]);
export type PillarId = z.infer<typeof PillarIdSchema>;
