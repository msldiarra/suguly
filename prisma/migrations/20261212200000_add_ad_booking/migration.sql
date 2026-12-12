-- CreateTable
CREATE TABLE "AdBooking" (
    "id" SERIAL NOT NULL,
    "reference" TEXT NOT NULL,
    "formula" TEXT NOT NULL,
    "startDate" TIMESTAMP(3) NOT NULL,
    "endDate" TIMESTAMP(3) NOT NULL,
    "amount" INTEGER NOT NULL,
    "whatsapp" TEXT NOT NULL,
    "omPhone" TEXT,
    "contentType" TEXT NOT NULL,
    "messageText" TEXT,
    "imageData" BYTEA,
    "imageMime" TEXT,
    "imageName" TEXT,
    "paymentStatus" TEXT NOT NULL DEFAULT 'PENDING',
    "contentStatus" TEXT NOT NULL DEFAULT 'PENDING',
    "omTransactionId" TEXT,
    "omPayToken" TEXT,
    "omNotifToken" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AdBooking_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "AdBooking_reference_key" ON "AdBooking"("reference");

-- CreateIndex
CREATE INDEX "AdBooking_omNotifToken_idx" ON "AdBooking"("omNotifToken");

-- CreateIndex
CREATE INDEX "AdBooking_paymentStatus_startDate_idx" ON "AdBooking"("paymentStatus", "startDate");
