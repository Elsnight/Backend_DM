import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import { config } from '../../config';
import { prisma } from '../../config/database';
import { ConflictError, UnauthorizedError } from '../../middleware/errors';
import { JwtPayload } from '../../middleware/auth';
import { RegisterInput, LoginInput } from './auth.schema';
import { logger } from '../../config/logger';

function generateTokenPair(payload: Omit<JwtPayload, 'iat' | 'exp'>) {
  const accessToken = jwt.sign(payload, config.jwt.accessSecret, {
    expiresIn: '15m',
  } as jwt.SignOptions);
  const refreshToken = jwt.sign(
    { sub: payload.sub, familyId: crypto.randomUUID() },
    config.jwt.refreshSecret,
    { expiresIn: '7d' } as jwt.SignOptions,
  );
  return { accessToken, refreshToken };
}

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export async function register(input: RegisterInput) {
  const existing = await prisma.user.findUnique({ where: { email: input.email } });
  if (existing) {
    throw new ConflictError('Email is already registered');
  }

  const passwordHash = await bcrypt.hash(input.password, config.bcrypt.saltRounds);
  const defaultRoleId = input.roleId || 3;

  const user = await prisma.user.create({
    data: {
      email: input.email,
      passwordHash,
      name: input.name,
      phone: input.phone,
      roleId: defaultRoleId,
    },
    select: { id: true, email: true, name: true, role: { select: { name: true } } },
  });

  const payload: Omit<JwtPayload, 'iat' | 'exp'> = {
    sub: user.id,
    role: user.role.name,
  };

  const tokens = generateTokenPair(payload);
  const tokenHash = hashToken(tokens.refreshToken);
  const familyId = crypto.randomUUID();

  await prisma.refreshToken.create({
    data: {
      tokenHash,
      userId: user.id,
      familyId,
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    },
  });

  return {
    user: { id: user.id, email: user.email, name: user.name, role: user.role.name },
    ...tokens,
  };
}

export async function login(input: LoginInput) {
  const user = await prisma.user.findUnique({
    where: { email: input.email },
    select: { id: true, email: true, name: true, passwordHash: true, status: true, role: { select: { name: true } } },
  });

  if (!user) {
    throw new UnauthorizedError('INVALID_CREDENTIALS', 'Invalid email or password');
  }

  if (user.status !== 'ACTIVE') {
    throw new UnauthorizedError('INVALID_CREDENTIALS', 'Invalid email or password');
  }

  const valid = await bcrypt.compare(input.password, user.passwordHash);
  if (!valid) {
    throw new UnauthorizedError('INVALID_CREDENTIALS', 'Invalid email or password');
  }

  const business = await prisma.business.findUnique({
    where: { ownerId: user.id },
    select: { id: true },
  });

  const payload: Omit<JwtPayload, 'iat' | 'exp'> = {
    sub: user.id,
    role: user.role.name,
    ...(business && { businessId: business.id }),
  };

  const tokens = generateTokenPair(payload);
  const tokenHash = hashToken(tokens.refreshToken);
  const familyId = crypto.randomUUID();

  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  await prisma.refreshToken.create({
    data: { tokenHash, userId: user.id, familyId, expiresAt },
  });

  return {
    user: { id: user.id, email: user.email, name: user.name, role: user.role.name },
    ...tokens,
  };
}

export async function refresh(refreshToken: string) {
  let decoded: { sub: string; familyId: string };
  try {
    decoded = jwt.verify(refreshToken, config.jwt.refreshSecret) as { sub: string; familyId: string };
  } catch {
    throw new UnauthorizedError('TOKEN_INVALID', 'Invalid or expired refresh token');
  }

  const tokenHash = hashToken(refreshToken);
  const stored = await prisma.refreshToken.findFirst({
    where: { tokenHash, isRevoked: false },
  });

  if (!stored) {
    const revokedFamily = await prisma.refreshToken.findFirst({
      where: { tokenHash, isRevoked: true },
    });

    if (revokedFamily) {
      await prisma.refreshToken.updateMany({
        where: { familyId: revokedFamily.familyId, isRevoked: false },
        data: { isRevoked: true },
      });
      logger.warn({ userId: revokedFamily.userId, familyId: revokedFamily.familyId }, 'Refresh token reuse detected — family revoked');
    }

    throw new UnauthorizedError('TOKEN_INVALID', 'Invalid or expired refresh token');
  }

  await prisma.refreshToken.update({
    where: { id: stored.id },
    data: { isRevoked: true },
  });

  const user = await prisma.user.findUnique({
    where: { id: stored.userId },
    select: { id: true, email: true, name: true, status: true, role: { select: { name: true } } },
  });

  if (!user || user.status !== 'ACTIVE') {
    throw new UnauthorizedError('TOKEN_INVALID', 'Invalid or expired refresh token');
  }

  const business = await prisma.business.findUnique({
    where: { ownerId: user.id },
    select: { id: true },
  });

  const payload: Omit<JwtPayload, 'iat' | 'exp'> = {
    sub: user.id,
    role: user.role.name,
    ...(business && { businessId: business.id }),
  };

  const tokens = generateTokenPair(payload);
  const newTokenHash = hashToken(tokens.refreshToken);
  const newFamilyId = crypto.randomUUID();

  await prisma.refreshToken.create({
    data: {
      tokenHash: newTokenHash,
      userId: user.id,
      familyId: newFamilyId,
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    },
  });

  return {
    user: { id: user.id, email: user.email, name: user.name, role: user.role.name },
    ...tokens,
  };
}

export async function logout(userId: string, refreshToken?: string) {
  if (refreshToken) {
    const tokenHash = hashToken(refreshToken);
    await prisma.refreshToken.updateMany({
      where: { tokenHash, userId, isRevoked: false },
      data: { isRevoked: true },
    });
  }
}