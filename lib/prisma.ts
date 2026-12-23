// 1. Import the Prisma Client from your custom output path, plus the PostgreSQL adapter and native pg driver
import { PrismaClient } from "@/app/generated/prisma/client";
import { PrismaPg } from '@prisma/adapter-pg'
import pg from 'pg'

// 2. Create a connection pool using your database URL from environment variables
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL })
// 3. Initialize the Prisma PostgreSQL adapter with that connection pool
const adapter = new PrismaPg(pool)

// 4. Declare a global variable type for Prisma to prevent multiple instances in development mode
const globalForPrisma = globalThis as unknown as { prisma: PrismaClient }

// 5. Export a single shared Prisma instance (or create a new one using the adapter if it doesn't exist yet)
export const prisma = globalForPrisma.prisma ?? new PrismaClient({ adapter })

// 6. In development, cache the Prisma instance globally to prevent exhausting database connections during hot reloads
if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma