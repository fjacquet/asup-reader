import { z } from 'zod'

export const identitySchema = z.object({
  serial: z.string().min(1),
  chassisSerial: z.string().optional(),
  serviceTag: z.string().optional(),
  model: z.string().min(1),
  ddosVersion: z.string().min(1),
  hostname: z.string().min(1),
  timeZone: z.string().optional(),
  generatedEpoch: z.number().int().positive(),
  generatedOn: z.string(),
  haEnabled: z.boolean(),
  uptime: z.string().optional(),
})
