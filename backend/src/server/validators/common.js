import { z } from 'zod';

export const httpUrl = z.url({ protocol: /^https?$/ }).max(2048);

export function patchSchema(schema) {
  const fields = Object.entries(schema.shape).map(([name, field]) => [
    name,
    (field instanceof z.ZodDefault ? field.removeDefault() : field).optional(),
  ]);
  return z.object(Object.fromEntries(fields));
}
