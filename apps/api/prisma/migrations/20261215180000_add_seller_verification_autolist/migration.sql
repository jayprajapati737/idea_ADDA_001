-- CreateEnum
CREATE TYPE "AutoListStatus" AS ENUM ('NONE', 'ELIGIBLE', 'APPROVED', 'REVOKED');

-- AlterTable
ALTER TABLE "users"
ADD COLUMN "isVerifiedSeller" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "verifiedSellerAt" TIMESTAMP(3),
ADD COLUMN "autoListStatus" "AutoListStatus" NOT NULL DEFAULT 'NONE',
ADD COLUMN "autoListApprovedAt" TIMESTAMP(3),
ADD COLUMN "autoListReviewedById" TEXT;
