-- AlterTable
ALTER TABLE "PriceManagementOperation" ADD COLUMN     "newCompareAtPrice" DECIMAL(65,30),
ADD COLUMN     "previousCompareAtPrice" DECIMAL(65,30);
