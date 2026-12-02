
import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { searchRooms } from '../services/rooms.service.js';

const router = Router();

const searchQuerySchema = z.object({
  guests: z.coerce.number().int().min(1).max(10).default(1),
  roomType: z.string().trim().toUpperCase().min(1).optional()
});

router.get('/search', (req: Request, res: Response) => {
  const validation = searchQuerySchema.safeParse(req.query);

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

  const { guests, roomType } = validation.data;

  const rooms = searchRooms(guests, roomType);

  return res.status(200).json({
    success: true,
    searchCriteria: {
      guests,
      roomType: roomType ?? null
    },
    count: rooms.length,
    rooms,
    disclaimer: 'Demonstration inventory and prices. No date-specific availability has been confirmed.'
  });
});

export default router;
