-- AlterTable
ALTER TABLE "Asset" ADD COLUMN     "fileName" TEXT,
ADD COLUMN     "sizeBytes" INTEGER,
ADD COLUMN     "uploadedAt" TIMESTAMP(3);
