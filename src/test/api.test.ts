import request from 'supertest';
import { app } from '../app';
import { prisma } from '../config/database';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { config } from '../config';

let merchantToken: string;
let consumerToken: string;
let anotherMerchantToken: string;
let consumerRefreshToken: string;

beforeAll(async () => {
  await prisma.$connect();

  // Seed test roles
  const adminRole = await prisma.role.upsert({
    where: { id: 1 },
    update: { name: 'ADMIN' },
    create: { id: 1, name: 'ADMIN' },
  });
  const merchantRole = await prisma.role.upsert({
    where: { id: 2 },
    update: { name: 'MERCHANT' },
    create: { id: 2, name: 'MERCHANT' },
  });
  const consumerRole = await prisma.role.upsert({
    where: { id: 3 },
    update: { name: 'CONSUMER' },
    create: { id: 3, name: 'CONSUMER' },
  });

  const passwordHash = await bcrypt.hash('test1234', config.bcrypt.saltRounds);

  // Clean up any old test data
  await prisma.foodOffer.deleteMany({ where: { branch: { name: 'Test Branch' } } });
  await prisma.branch.deleteMany({ where: { name: 'Test Branch' } });
  await prisma.product.deleteMany({ where: { name: 'Test Croissant' } });
  await prisma.business.deleteMany({ where: { slug: 'test-bakery' } });
  await prisma.business.deleteMany({ where: { slug: 'other-bakery' } });
  await prisma.user.deleteMany({ where: { email: { in: ['test-merchant@example.com', 'test-consumer@example.com', 'other-merchant@example.com'] } } });

  const merchant = await prisma.user.create({
    data: {
      email: 'test-merchant@example.com',
      passwordHash,
      name: 'Test Merchant',
      roleId: merchantRole.id,
    },
  });

  const consumer = await prisma.user.create({
    data: {
      email: 'test-consumer@example.com',
      passwordHash,
      name: 'Test Consumer',
      roleId: consumerRole.id,
    },
  });

  const anotherMerchant = await prisma.user.create({
    data: {
      email: 'other-merchant@example.com',
      passwordHash,
      name: 'Other Merchant',
      roleId: merchantRole.id,
    },
  });

  const business = await prisma.business.create({
    data: {
      name: 'Test Bakery',
      slug: 'test-bakery',
      address: '123 Test St',
      isActive: true,
      isApproved: true,
      ownerId: merchant.id,
    },
  });

  const anotherBusiness = await prisma.business.create({
    data: {
      name: 'Other Bakery',
      slug: 'other-bakery',
      address: '456 Other St',
      isActive: true,
      isApproved: true,
      ownerId: anotherMerchant.id,
    },
  });

  const branch = await prisma.branch.create({
    data: {
      name: 'Test Branch',
      address: '123 Test St',
      businessId: business.id,
    },
  });

  const product = await prisma.product.create({
    data: {
      name: 'Test Croissant',
      categoryId: 1,
    },
  });

  await prisma.category.upsert({
    where: { id: 1 },
    update: { name: 'Test Bakery' },
    create: { id: 1, name: 'Test Bakery' },
  });

  merchantToken = jwt.sign(
    { sub: merchant.id, role: 'MERCHANT', businessId: business.id },
    config.jwt.accessSecret,
    { expiresIn: '15m' },
  );

  consumerToken = jwt.sign(
    { sub: consumer.id, role: 'CONSUMER' },
    config.jwt.accessSecret,
    { expiresIn: '15m' },
  );

  anotherMerchantToken = jwt.sign(
    { sub: anotherMerchant.id, role: 'MERCHANT', businessId: anotherBusiness.id },
    config.jwt.accessSecret,
    { expiresIn: '15m' },
  );
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('Auth endpoints', () => {
  const testEmail = `test-${Date.now()}@example.com`;

  test('Successful registration -> 201', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ email: testEmail, password: 'pass1234', name: 'Test User' });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.accessToken).toBeDefined();
    expect(res.body.data.refreshToken).toBeDefined();
    consumerRefreshToken = res.body.data.refreshToken;
  });

  test('Duplicate email registration -> 409', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ email: testEmail, password: 'pass1234', name: 'Test User' });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('CONFLICT');
  });

  test('Successful login -> 200 with both tokens', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: testEmail, password: 'pass1234' });

    expect(res.status).toBe(200);
    expect(res.body.data.accessToken).toBeDefined();
    expect(res.body.data.refreshToken).toBeDefined();
  });

  test('Wrong password -> 401, generic message', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: testEmail, password: 'wrongpass1' });

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('INVALID_CREDENTIALS');
    expect(res.body.error.message).toBe('Invalid email or password');
  });

  test('Access protected route with no token -> 401 TOKEN_MISSING', async () => {
    const res = await request(app).post('/api/auth/logout');

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('TOKEN_MISSING');
  });

  test('Access with expired token -> 401 TOKEN_EXPIRED', async () => {
    const expiredToken = jwt.sign(
      { sub: 'test', role: 'CONSUMER' },
      config.jwt.accessSecret,
      { expiresIn: '0s' },
    );

    const res = await request(app)
      .post('/api/auth/logout')
      .set('Authorization', `Bearer ${expiredToken}`);

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('TOKEN_EXPIRED');
  });

  test('CONSUMER trying to POST /api/offers -> 403 ROLE_NOT_ALLOWED', async () => {
    const branch = await prisma.branch.findFirst({ where: { name: 'Test Branch' } });
    const product = await prisma.product.findFirst({ where: { name: 'Test Croissant' } });

    const res = await request(app)
      .post('/api/offers')
      .set('Authorization', `Bearer ${consumerToken}`)
      .send({
        productId: product!.id,
        branchId: branch!.id,
        offerPrice: 2.00,
        originalPrice: 5.00,
        initialStock: 10,
        pickupStart: new Date(Date.now() + 3600000).toISOString(),
        pickupEnd: new Date(Date.now() + 14400000).toISOString(),
        expiresAt: new Date(Date.now() + 21600000).toISOString(),
      });

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('ROLE_NOT_ALLOWED');
  });

test('MERCHANT editing another merchant\'s offer -> 403 RESOURCE_NOT_OWNED', async () => {
    // First get the actual branch and product IDs from the database
    const branch = await prisma.branch.findFirst({ where: { name: 'Test Branch' } });
    const product = await prisma.product.findFirst({ where: { name: 'Test Croissant' } });

    if (!branch || !product) {
      throw new Error('Test data not found - seed may not have run');
    }

    // Create an offer as merchant
    const createRes = await request(app)
      .post('/api/offers')
      .set('Authorization', `Bearer ${merchantToken}`)
      .send({
        productId: product!.id,
        branchId: branch!.id,
        offerPrice: 2.00,
        originalPrice: 5.00,
        initialStock: 10,
        pickupStart: new Date(Date.now() + 3600000).toISOString(),
        pickupEnd: new Date(Date.now() + 14400000).toISOString(),
        expiresAt: new Date(Date.now() + 21600000).toISOString(),
      });

    const offerId = createRes.body.data.id;
    if (!offerId) {
      console.log('Offer creation failed:', createRes.status, JSON.stringify(createRes.body));
      throw new Error('Failed to create offer for test');
    }

    // Try to edit it with another merchant's token
    const res = await request(app)
      .put(`/api/offers/${offerId}`)
      .set('Authorization', `Bearer ${anotherMerchantToken}`)
      .send({ offerPrice: 2.50 });

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('RESOURCE_NOT_OWNED');
  });

  test('Create offer with offerPrice >= originalPrice -> 422', async () => {
    const branch = await prisma.branch.findFirst({ where: { name: 'Test Branch' } });
    const product = await prisma.product.findFirst({ where: { name: 'Test Croissant' } });

    const res = await request(app)
      .post('/api/offers')
      .set('Authorization', `Bearer ${merchantToken}`)
      .send({
        productId: product!.id,
        branchId: branch!.id,
        offerPrice: 10.00,
        originalPrice: 5.00,
        initialStock: 10,
        pickupStart: new Date(Date.now() + 3600000).toISOString(),
        pickupEnd: new Date(Date.now() + 14400000).toISOString(),
        expiresAt: new Date(Date.now() + 21600000).toISOString(),
      });

    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('UNPROCESSABLE_ENTITY');
  });

  test('Refresh token rotation: reusing a rotated refresh token -> 401', async () => {
    // Login to get a fresh refresh token
    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({ email: testEmail, password: 'pass1234' });

    const freshRefreshToken = loginRes.body.data.refreshToken;

    // Use it once (rotate)
    const refreshRes1 = await request(app)
      .post('/api/auth/refresh')
      .send({ refreshToken: freshRefreshToken });

    expect(refreshRes1.status).toBe(200);

    // Use it again (should fail - reuse detection)
    const refreshRes2 = await request(app)
      .post('/api/auth/refresh')
      .send({ refreshToken: freshRefreshToken });

    expect(refreshRes2.status).toBe(401);
    expect(refreshRes2.body.error.code).toBe('TOKEN_INVALID');
  });
});