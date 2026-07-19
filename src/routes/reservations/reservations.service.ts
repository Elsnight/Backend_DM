import crypto from 'crypto';
import { prisma } from '../../config/database';
import { NotFoundError, BadRequestError, UnprocessableError } from '../../middleware/errors';
import { CreateReservationInput } from './reservations.schema';

export async function createReservation(userId: string, input: CreateReservationInput) {
  const branch = await prisma.branch.findUnique({ where: { id: input.branchId } });
  if (!branch) throw new NotFoundError('Branch not found');

  const offerIds = input.items.map((i) => i.foodOfferId);
  const offers = await prisma.foodOffer.findMany({
    where: { id: { in: offerIds } },
  });

  const offerMap = new Map(offers.map((o) => [o.id, o]));

  for (const item of input.items) {
    const offer = offerMap.get(item.foodOfferId);
    if (!offer) throw new NotFoundError(`FoodOffer ${item.foodOfferId} not found`);
    if (offer.branchId !== input.branchId) {
      throw new BadRequestError(`Item ${item.foodOfferId} does not belong to branch ${input.branchId}`);
    }
    if (offer.status !== 'AVAILABLE') {
      throw new UnprocessableError(`Offer ${item.foodOfferId} is not available`);
    }
    if (offer.availableStock < item.quantity) {
      throw new UnprocessableError(`Insufficient stock for offer ${item.foodOfferId}`);
    }
  }

  let totalAmount = 0;
  const itemsData = input.items.map((item) => {
    const offer = offerMap.get(item.foodOfferId)!;
    const unitPrice = Number(offer.offerPrice);
    const subtotal = unitPrice * item.quantity;
    totalAmount += subtotal;
    return {
      foodOfferId: item.foodOfferId,
      quantity: item.quantity,
      unitPrice,
      subtotal,
    };
  });

  const pickupCode = crypto.randomBytes(6).toString('hex').toUpperCase().slice(0, 8);

  const reservation = await prisma.reservation.create({
    data: {
      userId,
      branchId: input.branchId,
      totalAmount,
      pickupCode,
      notes: input.notes,
      items: { create: itemsData },
    },
    include: {
      items: {
        include: {
          foodOffer: {
            select: {
              id: true,
              offerPrice: true,
              product: { select: { name: true } },
            },
          },
        },
      },
      branch: { select: { id: true, name: true, address: true } },
    },
  });

  for (const item of input.items) {
    await prisma.foodOffer.update({
      where: { id: item.foodOfferId },
      data: { availableStock: { decrement: item.quantity } },
    });
  }

  return reservation;
}

export async function getMyReservations(userId: string) {
  /*
   * BEFORE (N+1):
   * const reservations = await prisma.reservation.findMany({ where: { userId } });
   * for (const r of reservations) {
   *   const items = await prisma.reservationItem.findMany({ where: { reservationId: r.id }, include: { foodOffer: ... } });
   * }
   * ~N+1 queries total.
   *
   * AFTER (single query):
   * One Prisma query with nested include loads everything eagerly.
   */

  const reservations = await prisma.reservation.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
    include: {
      items: {
        include: {
          foodOffer: {
            select: {
              id: true,
              offerPrice: true,
              product: { select: { name: true } },
              branch: { select: { name: true } },
            },
          },
        },
      },
      payments: {
        select: { id: true, status: true, amount: true, createdAt: true },
        orderBy: { createdAt: 'desc' },
      },
      pickup: true,
    },
  });

  return reservations;
}