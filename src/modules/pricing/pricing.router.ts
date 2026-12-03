import { Router } from "express";
import { z } from "zod";
import { priceCart, type PromoRule } from "../../domain/pricing";
import { PromoKind } from "../../domain/statuses";
import { asyncHandler } from "../../lib/async-handler";
import { HttpError, money, sendData } from "../../lib/http";
import { prisma } from "../../lib/prisma";
import { validateBody } from "../../middleware/validate";

const quoteSchema = z.object({
  code: z.string().trim().optional(),
  items: z
    .array(
      z.object({
        name: z.string().min(1),
        seller: z.string().min(1),
        sellerType: z.enum(["platform", "agent"]),
        qty: z.number().int().positive(),
        unit: z.number().nonnegative(),
      }),
    )
    .min(1),
});

export const pricingRouter = Router();

pricingRouter.post(
  "/quote",
  validateBody(quoteSchema),
  asyncHandler(async (req, res) => {
    const body = req.body as z.infer<typeof quoteSchema>;
    const normalized = body.code?.trim().toUpperCase() ?? "";
    let promo: PromoRule | null = null;
    let unknownCode = false;

    if (normalized) {
      const row = await prisma.promoCode.findUnique({ where: { code: normalized } });
      if (!row || !row.active) {
        unknownCode = true;
      } else if (row.kind !== PromoKind.PLATFORM_FLAT && row.kind !== PromoKind.AGENT_PERCENT) {
        throw new HttpError(500, "Promo is misconfigured.", "PROMO_CONFIG");
      } else {
        promo = {
          code: row.code,
          kind: row.kind,
          flatAmount: row.flatAmount == null ? null : money(row.flatAmount),
          percent: row.percent == null ? null : money(row.percent),
          minMerchandise: row.minMerchandise == null ? null : money(row.minMerchandise),
          agentName: row.agentName,
          label: row.label,
        };
      }
    }

    sendData(res, priceCart(body.items, promo, unknownCode));
  }),
);
