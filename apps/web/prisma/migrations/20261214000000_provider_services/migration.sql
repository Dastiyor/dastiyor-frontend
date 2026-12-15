-- CreateTable
CREATE TABLE "ProviderService" (
    "id" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "subcategory" TEXT NOT NULL DEFAULT '',
    "title" TEXT NOT NULL,
    "priceFrom" INTEGER,
    "description" TEXT,
    "images" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "userId" TEXT NOT NULL,

    CONSTRAINT "ProviderService_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ProviderService_status_category_idx" ON "ProviderService"("status", "category");

-- CreateIndex
CREATE INDEX "ProviderService_category_subcategory_idx" ON "ProviderService"("category", "subcategory");

-- CreateIndex
CREATE UNIQUE INDEX "ProviderService_userId_category_subcategory_key" ON "ProviderService"("userId", "category", "subcategory");

-- AddForeignKey
ALTER TABLE "ProviderService" ADD CONSTRAINT "ProviderService_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

