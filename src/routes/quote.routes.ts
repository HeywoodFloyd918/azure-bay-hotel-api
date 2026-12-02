import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { createQuote } from '../services/quote.service.js';

const router = Router();

function isValidDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const date = new Date(`${value}T00:00:00.000Z`);

  return (
    Number.isFinite(date.getTime()) &&
    date.toISOString().slice(0, 10) === value
  );
}

const quoteQuerySchema = z
  .object({
    checkIn: z.string().refine(
      isValidDate,
      'checkIn must be a valid date in YYYY-MM-DD format'
    ),

    checkOut: z.string().refine(
      isValidDate,
      'checkOut must be a valid date in YYYY-MM-DD format'
    ),

    guests: z.coerce.number().int().min(1).max(10).default(1),

    roomType: z.string().trim().toUpperCase().min(1).optional()
  })
  .refine(
    (data) => data.checkOut > data.checkIn,
    {
      message: 'checkOut must be later than checkIn',
      path: ['checkOut']
    }
  );

// GET /api/rooms/quote
router.get('/quote', (req: Request, res: Response) => {
  const validation = quoteQuerySchema.safeParse(req.query);

  if (!validation.success) {
    return res.status(400).json({
      success: false,
      error: 'INVALID_QUERY_PARAMETERS',
      details: validation.error.issues.map((issue) => ({
        field: issue.path.join('.'),
        message: issue.message
      }))
    });
  }

  const { checkIn, checkOut, guests, roomType } = validation.data;

  const quotes = createQuote(
    checkIn,
    checkOut,
    guests,
    roomType
  );

  return res.status(200).json({
    success: true,

    searchCriteria: {
      checkIn,
      checkOut,
      guests,
      roomType: roomType ?? null
    },

    count: quotes.length,
    quotes,

    disclaimer:
      'Demonstration quote only. Prices and availability are not guaranteed and no reservation has been made.'
  });
});

export default router;