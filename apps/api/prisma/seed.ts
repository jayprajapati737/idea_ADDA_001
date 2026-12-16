import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PrismaClient, UserStatus } from '@prisma/client';
import bcrypt from 'bcryptjs';
import {
  DEFAULT_COMMISSION_BPS,
  PERMISSIONS,
  PREMIUM_DISCOVERY_PRICE_PAISE,
  ROLES,
} from '@syi/shared';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../.env') });

const prisma = new PrismaClient();

const ROLE_DEFINITIONS = [
  {
    code: ROLES.USER,
    name: 'Marketplace Member',
    description: 'Standard buyer and seller account',
    permissions: [] as string[],
  },
  {
    code: ROLES.MODERATOR,
    name: 'Content Moderator',
    description: 'Moderates submitted idea listings and user reports',
    permissions: [
      PERMISSIONS.USERS_READ,
      PERMISSIONS.IDEAS_MODERATE,
      PERMISSIONS.CATEGORIES_MANAGE,
      PERMISSIONS.REPORTS_READ,
    ],
  },
  {
    code: ROLES.FINANCE_ADMIN,
    name: 'Finance Administrator',
    description: 'Manages transactions, payouts, and refunds',
    permissions: [
      PERMISSIONS.USERS_READ,
      PERMISSIONS.FINANCE_READ,
      PERMISSIONS.PAYOUTS_MANAGE,
      PERMISSIONS.REFUNDS_MANAGE,
      PERMISSIONS.REPORTS_READ,
    ],
  },
  {
    code: ROLES.SUPER_ADMIN,
    name: 'Super Administrator',
    description: 'Full operational administration except owner-only overrides',
    permissions: [
      PERMISSIONS.USERS_READ,
      PERMISSIONS.USERS_MANAGE,
      PERMISSIONS.IDEAS_MODERATE,
      PERMISSIONS.CATEGORIES_MANAGE,
      PERMISSIONS.FINANCE_READ,
      PERMISSIONS.PAYOUTS_MANAGE,
      PERMISSIONS.REFUNDS_MANAGE,
      PERMISSIONS.SETTINGS_MANAGE,
      PERMISSIONS.AUDIT_READ,
      PERMISSIONS.REPORTS_READ,
    ],
  },
  {
    code: ROLES.OWNER,
    name: 'Platform Owner',
    description: 'Unrestricted marketplace owner with commission and employee governance',
    permissions: Object.values(PERMISSIONS),
  },
];

const CATEGORIES = [
  {
    name: 'Home Decoration',
    slug: 'home-decoration',
    description: 'Interior concepts, modular decor, lighting layouts, and spatial styling.',
    iconName: 'Lamp',
    sortOrder: 1,
  },
  {
    name: 'House Construction',
    slug: 'house-construction',
    description: 'Architectural floor plans, sustainable housing designs, and space-saving builds.',
    iconName: 'Home',
    sortOrder: 2,
  },
  {
    name: 'Business & Startups',
    slug: 'business-startups',
    description: 'Original venture blueprints, D2C concepts, B2B models, and market-gap plays.',
    iconName: 'Briefcase',
    sortOrder: 3,
  },
  {
    name: 'Money-Making Ideas',
    slug: 'money-making',
    description: 'Lean cash-flow models, micro-franchise systems, and local monetization concepts.',
    iconName: 'IndianRupee',
    sortOrder: 4,
  },
  {
    name: 'Technology Innovations',
    slug: 'technology-innovations',
    description: 'Software product concepts, IoT workflows, AI tools, and hardware blueprints.',
    iconName: 'Cpu',
    sortOrder: 5,
  },
  {
    name: 'Agriculture Concepts',
    slug: 'agriculture',
    description: 'Precision farming, hydroponics, agri-processing, and rural supply-chain concepts.',
    iconName: 'Sprout',
    sortOrder: 6,
  },
  {
    name: 'Educational Concepts',
    slug: 'education',
    description: 'Curriculum formats, interactive learning kits, and ed-tech pedagogy models.',
    iconName: 'GraduationCap',
    sortOrder: 7,
  },
  {
    name: 'Fashion & Clothing',
    slug: 'fashion-clothing',
    description: 'Apparel line concepts, adaptive clothing, sustainable textiles, and accessories.',
    iconName: 'Shirt',
    sortOrder: 8,
  },
  {
    name: 'Food Business',
    slug: 'food-business',
    description: 'Cloud kitchen concepts, packaged snack innovations, and beverage formulations.',
    iconName: 'Utensils',
    sortOrder: 9,
  },
  {
    name: 'Marketing Strategies',
    slug: 'marketing-strategies',
    description: 'Campaign playbooks, community growth loops, and experiential brand activations.',
    iconName: 'Megaphone',
    sortOrder: 10,
  },
  {
    name: 'Product Concepts',
    slug: 'product-concepts',
    description: 'Consumer hardware, everyday utility inventions, and packaging breakthroughs.',
    iconName: 'Package',
    sortOrder: 11,
  },
  {
    name: 'Other Creative Ideas',
    slug: 'creative-other',
    description: 'Cross-disciplinary concepts, events, wellness formats, and original IP.',
    iconName: 'Sparkles',
    sortOrder: 12,
  },
];

async function main() {
  console.log('Seeding permissions and roles...');
  for (const code of Object.values(PERMISSIONS)) {
    await prisma.permission.upsert({
      where: { code },
      update: {},
      create: { code, description: code },
    });
  }

  for (const roleDef of ROLE_DEFINITIONS) {
    const perms = await prisma.permission.findMany({
      where: { code: { in: roleDef.permissions } },
    });
    await prisma.role.upsert({
      where: { code: roleDef.code },
      update: {
        name: roleDef.name,
        description: roleDef.description,
        permissions: { set: perms.map((p) => ({ id: p.id })) },
      },
      create: {
        code: roleDef.code,
        name: roleDef.name,
        description: roleDef.description,
        permissions: { connect: perms.map((p) => ({ id: p.id })) },
      },
    });
  }

  console.log('Seeding platform settings...');
  await prisma.platformSetting.upsert({
    where: { id: 'default' },
    update: {},
    create: {
      id: 'default',
      defaultCommissionBps: DEFAULT_COMMISSION_BPS,
      premiumUnlockPricePaise: PREMIUM_DISCOVERY_PRICE_PAISE,
      maintenanceMode: false,
      announcementBanner:
        'Welcome to Sell Your Idea — Original ideas marketplace with instant automatic delivery.',
      featuredIdeaIds: [],
      homepageConfig: {
        heroTitle: "Have an Idea? There's a Market for It.",
        heroSubtitle:
          'Discover creative ideas, explore new possibilities and turn your imagination into opportunity.',
      },
    },
  });

  console.log('Seeding categories...');
  for (const cat of CATEGORIES) {
    await prisma.category.upsert({
      where: { slug: cat.slug },
      update: {
        name: cat.name,
        description: cat.description,
        iconName: cat.iconName,
        sortOrder: cat.sortOrder,
      },
      create: cat,
    });
  }

  console.log('Ensuring platform owner credential exists...');
  const userRole = await prisma.role.findUniqueOrThrow({ where: { code: ROLES.USER } });
  const ownerRole = await prisma.role.findUniqueOrThrow({ where: { code: ROLES.OWNER } });

  const ownerEmail = (process.env.SEED_OWNER_EMAIL || 'owner@sellyouridea.local').toLowerCase();
  const ownerPasswordHash = await bcrypt.hash(
    process.env.SEED_OWNER_PASSWORD || 'OwnerPass123!',
    12
  );

  const owner = await prisma.user.upsert({
    where: { email: ownerEmail },
    update: {},
    create: {
      email: ownerEmail,
      passwordHash: ownerPasswordHash,
      emailVerifiedAt: new Date(),
      status: UserStatus.ACTIVE,
      profile: {
        create: {
          fullName: 'Platform Owner',
          username: 'platform_owner',
          bio: 'Marketplace Owner & Administrator.',
          country: 'India',
        },
      },
      sellerBalance: { create: {} },
    },
  });

  await prisma.userRole.createMany({
    data: [
      { userId: owner.id, roleId: userRole.id },
      { userId: owner.id, roleId: ownerRole.id },
    ],
    skipDuplicates: true,
  });

  console.log(`Seed completed. Owner credential ready (${ownerEmail}). No demo users or demo ideas seeded.`);
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
