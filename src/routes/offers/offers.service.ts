import crypto from 'crypto';
import { prisma } from '../../config/database';
import { redis } from '../../config/redis';
import { config } from '../../config';
import { NotFoundError, ConflictError, UnprocessableError } from '../../middleware/errors';
import { BadRequestError } from '../../middleware/errors';
import { CreateOfferInput, UpdateOfferInput, ListOffersQuery } from './offers.schema';

function buildCacheKey(query: ListOffersQuery): string {
  const hash = crypto.createHash('md5').update(JSON.stringify(query)).digest('hex');
  return `offers:list:${hash}`;
}

function parseOffer(offer: Record<string, unknown>) {
  return {
    ...offer,
    offerPrice: Number((offer as any).offerPrice),
    originalPrice: Number((offer as any).originalPrice),
  };
}

export async function createOffer(input: CreateOfferInput) {
  const branch = await prisma.branch.findUnique({ where: { id: input.branchId } });
  if (!branch) throw new NotFoundError('Branch not found');

  const product = await prisma.product.findUnique({ where: { id: input.productId } });
  if (!product) throw new NotFoundError('Product not found');

  if (input.offerPrice >= input.originalPrice) {
    throw new UnprocessableError('offerPrice must be strictly less than originalPrice');
  }

  const pickupStart = new Date(input.pickupStart);
  const pickupEnd = new Date(input.pickupEnd);
  const expiresAt = new Date(input.expiresAt);

  if (pickupStart >= pickupEnd) {
    throw new UnprocessableError('pickupStart must be before pickupEnd');
  }

  if (pickupEnd > expiresAt) {
    throw new UnprocessableError('pickupEnd must be before or equal to expiresAt');
  }

  const offer = await prisma.foodOffer.create({
    data: {
      productId: input.productId,
      branchId: input.branchId,
      offerPrice: input.offerPrice,
      originalPrice: input.originalPrice,
      initialStock: input.initialStock,
      availableStock: input.initialStock,
      description: input.description,
      pickupStart,
      pickupEnd,
      expiresAt,
    },
    include: {
      product: { include: { category: true } },
      branch: { include: { business: true } },
    },
  });

  await invalidateBranchCache(input.branchId);

  return parseOffer(offer as unknown as Record<string, unknown>);
}

export async function listOffers(query: ListOffersQuery) {
  const cacheKey = buildCacheKey(query);
  const cached = await redis.get(cacheKey);

  if (cached) {
    const parsed = JSON.parse(cached);
    return { ...parsed, cache: 'HIT' as const };
  }

  const where: Record<string, unknown> = {};
  if (query.categoryId) {
    where.product = { categoryId: query.categoryId };
  }
  if (query.branchId) {
    where.branchId = query.branchId;
  }
  if (query.status) {
    where.status = query.status;
  }

  const skip = (query.page - 1) * query.limit;

  const [offers, total] = await Promise.all([
    prisma.foodOffer.findMany({
      where,
      skip,
      take: query.limit,
      orderBy: { createdAt: 'desc' },
      include: {
        product: { include: { category: true } },
        branch: { include: { business: true } },
      },
    }),
    prisma.foodOffer.count({ where }),
  ]);

  const parsed = offers.map((o) => parseOffer(o as unknown as Record<string, unknown>));

  const result = {
    data: parsed,
    meta: {
      page: query.page,
      limit: query.limit,
      total,
      cache: 'MISS' as const,
    },
  };

  await redis.setex(cacheKey, config.cache.offersTtl, JSON.stringify(result));

  return result;
}

export async function getOffer(id: string) {
  const offer = await prisma.foodOffer.findUnique({
    where: { id },
    include: {
      product: { include: { category: true } },
      branch: { include: { business: true } },
    },
  });

  if (!offer) throw new NotFoundError('Food offer not found');
  return parseOffer(offer as unknown as Record<string, unknown>);
}

export async function updateOffer(id: string, input: UpdateOfferInput) {
  const existing = await prisma.foodOffer.findUnique({
    where: { id },
    include: { reservationItems: { take: 1 } },
  });

  if (!existing) throw new NotFoundError('Food offer not found');

  if (existing.reservationItems.length > 0) {
    throw new ConflictError('Cannot update offer that already has reservations');
  }

  if (input.offerPrice !== undefined && input.originalPrice !== undefined) {
    if (input.offerPrice >= input.originalPrice) {
      throw new UnprocessableError('offerPrice must be strictly less than originalPrice');
    }
  }

  const data: Record<string, unknown> = {};
  if (input.offerPrice !== undefined) data.offerPrice = input.offerPrice;
  if (input.originalPrice !== undefined) data.originalPrice = input.originalPrice;
  if (input.initialStock !== undefined) data.initialStock = input.initialStock;
  if (input.availableStock !== undefined) data.availableStock = input.availableStock;
  if (input.description !== undefined) data.description = input.description;
  if (input.pickupStart !== undefined) data.pickupStart = new Date(input.pickupStart);
  if (input.pickupEnd !== undefined) data.pickupEnd = new Date(input.pickupEnd);
  if (input.expiresAt !== undefined) data.expiresAt = new Date(input.expiresAt);

  const offer = await prisma.foodOffer.update({
    where: { id },
    data,
    include: {
      product: { include: { category: true } },
      branch: { include: { business: true } },
    },
  });

  await invalidateBranchCache(offer.branchId);

  return parseOffer(offer as unknown as Record<string, unknown>);
}

export async function updateOfferStatus(id: string, status: string) {
  const existing = await prisma.foodOffer.findUnique({
    where: { id },
    select: { id: true, branchId: true },
  });

  if (!existing) throw new NotFoundError('Food offer not found');

  const validStatuses = ['AVAILABLE', 'SOLD_OUT', 'PAUSED', 'EXPIRED'] as const;
  if (!validStatuses.includes(status as any)) {
    throw new UnprocessableError(`Invalid status: ${status}`);
  }

  const offer = await prisma.foodOffer.update({
    where: { id },
    data: { status: status as any },
  });

  await invalidateBranchCache(existing.branchId);

  return parseOffer(offer as unknown as Record<string, unknown>);
}

export async function deleteOffer(id: string) {
  const existing = await prisma.foodOffer.findUnique({
    where: { id },
    select: { id: true, branchId: true },
  });

  if (!existing) throw new NotFoundError('Food offer not found');

  await prisma.foodOffer.update({
    where: { id },
    data: { status: 'EXPIRED' },
  });

  await invalidateBranchCache(existing.branchId);
}

async function invalidateBranchCache(branchId: string) {
  const keys = await redis.keys(`offers:list:*`);
  if (keys.length > 0) {
    await redis.del(...keys);
  }
}

export async function validateOfferExists(id: string) {
  const offer = await prisma.foodOffer.findUnique({ where: { id } });
  if (!offer) throw new NotFoundError('Food offer not found');
  return offer;
}