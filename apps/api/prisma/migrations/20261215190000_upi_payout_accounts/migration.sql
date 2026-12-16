-- AlterTable
ALTER TABLE "seller_bank_accounts"
ADD COLUMN "payoutMethod" TEXT NOT NULL DEFAULT 'BANK',
ALTER COLUMN "accountNumberLast4" DROP NOT NULL,
ALTER COLUMN "accountNumberEnc" DROP NOT NULL,
ALTER COLUMN "ifscCode" DROP NOT NULL,
ALTER COLUMN "bankName" DROP NOT NULL;
