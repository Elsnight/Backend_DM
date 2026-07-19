import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcrypt';

const prisma = new PrismaClient();

async function main() {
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

  await prisma.category.upsert({
    where: { id: 1 },
    update: { name: 'Bakery' },
    create: { id: 1, name: 'Bakery' },
  });

  await prisma.category.upsert({
    where: { id: 2 },
    update: { name: 'Prepared Meals' },
    create: { id: 2, name: 'Prepared Meals' },
  });

  await prisma.category.upsert({
    where: { id: 3 },
    update: { name: 'Groceries' },
    create: { id: 3, name: 'Groceries' },
  });

  const passwordHash = await bcrypt.hash('password1', 12);

  const merchantUser = await prisma.user.upsert({
    where: { email: 'merchant@example.com' },
    update: {},
    create: {
      email: 'merchant@example.com',
      passwordHash,
      name: 'Demo Baker',
      roleId: merchantRole.id,
    },
  });

  const consumerUser = await prisma.user.upsert({
    where: { email: 'consumer@example.com' },
    update: {},
    create: {
      email: 'consumer@example.com',
      passwordHash,
      name: 'Demo Consumer',
      roleId: consumerRole.id,
    },
  });

  const adminUser = await prisma.user.upsert({
    where: { email: 'admin@example.com' },
    update: {},
    create: {
      email: 'admin@example.com',
      passwordHash,
      name: 'Demo Admin',
      roleId: adminRole.id,
    },
  });

  const business = await prisma.business.upsert({
    where: { ownerId: merchantUser.id },
    update: {},
    create: {
      name: "Fresh Corner Bakery",
      slug: 'fresh-corner-bakery',
      address: '123 Main St, Downtown',
      phone: '+1-555-0100',
      isActive: true,
      isApproved: true,
      ownerId: merchantUser.id,
    },
  });

  const branch = await prisma.branch.upsert({
    where: { id: '00000000-0000-0000-0000-000000000001' },
    update: {},
    create: {
      id: '00000000-0000-0000-0000-000000000001',
      name: 'Downtown Branch',
      address: '123 Main St, Downtown',
      phone: '+1-555-0101',
      latitude: 40.7128,
      longitude: -74.006,
      businessId: business.id,
    },
  });

  const bakeryCategory = await prisma.category.findFirst({ where: { name: 'Bakery' } })!;
  const mealsCategory = await prisma.category.findFirst({ where: { name: 'Prepared Meals' } })!;

  const product1 = await prisma.product.upsert({
    where: { id: '00000000-0000-0000-0000-000000000010' },
    update: {},
    create: {
      id: '00000000-0000-0000-0000-000000000010',
      name: 'Croissant',
      description: 'Fresh butter croissant',
      categoryId: 1,
    },
  });

  const product2 = await prisma.product.upsert({
    where: { id: '00000000-0000-0000-0000-000000000011' },
    update: {},
    create: {
      id: '00000000-0000-0000-0000-000000000011',
      name: 'Sourdough Bread',
      description: 'Artisan sourdough loaf',
      categoryId: 1,
    },
  });

  const product3 = await prisma.product.upsert({
    where: { id: '00000000-0000-0000-0000-000000000012' },
    update: {},
    create: {
      id: '00000000-0000-0000-0000-000000000012',
      name: 'Pasta Salad',
      description: 'Fresh pasta salad bowl',
      categoryId: 2,
    },
  });

  const now = new Date();
  const pickupStart1 = new Date(now.getTime() + 60 * 60 * 1000);
  const pickupEnd1 = new Date(now.getTime() + 4 * 60 * 60 * 1000);
  const expiresAt1 = new Date(now.getTime() + 6 * 60 * 60 * 1000);

  const pickupStart2 = new Date(now.getTime() + 2 * 60 * 60 * 1000);
  const pickupEnd2 = new Date(now.getTime() + 5 * 60 * 60 * 1000);
  const expiresAt2 = new Date(now.getTime() + 7 * 60 * 60 * 1000);

  const pickupStart3 = new Date(now.getTime() + 60 * 60 * 1000);
  const pickupEnd3 = new Date(now.getTime() + 3 * 60 * 60 * 1000);
  const expiresAt3 = new Date(now.getTime() + 5 * 60 * 60 * 1000);

  await prisma.foodOffer.upsert({
    where: { id: '00000000-0000-0000-0000-000000000020' },
    update: {},
    create: {
      id: '00000000-0000-0000-0000-000000000020',
      productId: product1.id,
      branchId: branch.id,
      offerPrice: 1.50,
      originalPrice: 4.50,
      initialStock: 10,
      availableStock: 8,
      description: 'Day-old butter croissants, still delicious!',
      pickupStart: pickupStart1,
      pickupEnd: pickupEnd1,
      expiresAt: expiresAt1,
      status: 'AVAILABLE',
    },
  });

  await prisma.foodOffer.upsert({
    where: { id: '00000000-0000-0000-0000-000000000021' },
    update: {},
    create: {
      id: '00000000-0000-0000-0000-000000000021',
      productId: product2.id,
      branchId: branch.id,
      offerPrice: 2.00,
      originalPrice: 6.00,
      initialStock: 5,
      availableStock: 3,
      description: 'Yesterday sourdough, perfect for toast!',
      pickupStart: pickupStart2,
      pickupEnd: pickupEnd2,
      expiresAt: expiresAt2,
      status: 'AVAILABLE',
    },
  });

  await prisma.foodOffer.upsert({
    where: { id: '00000000-0000-0000-0000-000000000022' },
    update: {},
    create: {
      id: '00000000-0000-0000-0000-000000000022',
      productId: product3.id,
      branchId: branch.id,
      offerPrice: 3.00,
      originalPrice: 8.00,
      initialStock: 8,
      availableStock: 4,
      description: 'Today pasta salad, fresh and ready!',
      pickupStart: pickupStart3,
      pickupEnd: pickupEnd3,
      expiresAt: expiresAt3,
      status: 'AVAILABLE',
    },
  });

  console.log('Seed completed successfully');
  console.log('');
  console.log('Demo accounts (password: password1):');
  console.log('  CONSUMER: consumer@example.com');
  console.log('  MERCHANT: merchant@example.com');
  console.log('  ADMIN:    admin@example.com');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());