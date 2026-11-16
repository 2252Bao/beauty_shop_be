import { z } from "zod";

export const openShiftSchema = z.object({
  openingCash: z.number().finite().nonnegative(),
});

export type OpenShiftInput = z.infer<typeof openShiftSchema>;
