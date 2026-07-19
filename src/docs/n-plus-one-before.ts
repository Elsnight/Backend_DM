/**
 * BEFORE (N+1) — kept as reference for the video demo.
 *
 * This naive implementation would issue 1 query for the reservations
 * plus N queries for each reservation's items — a classic N+1 problem.
 *
 * ```typescript
 * async function getMyReservationsBefore(userId: string) {
 *   // 1 query
 *   const reservations = await prisma.reservation.findMany({
 *     where: { userId },
 *   });
 *
 *   // N queries (one per reservation)
 *   const result = [];
 *   for (const r of reservations) {
 *     const items = await prisma.reservationItem.findMany({
 *       where: { reservationId: r.id },
 *       include: {
 *         foodOffer: {
 *           select: { id: true, offerPrice: true, product: { select: { name: true } } },
 *         },
 *       },
 *     });
 *     result.push({ ...r, items });
 *   }
 *   return result;
 * }
 * ```
 *
 * Total queries: 1 (reservations) + N (items) = N+1
 *
 * AFTER fix (in reservations.service.ts): a single Prisma query with
 * nested `include` loads reservations, items, and foodOffers in one
 * round trip. Total queries: 1.
 */
export const N_PLUS_ONE_BEFORE = true;