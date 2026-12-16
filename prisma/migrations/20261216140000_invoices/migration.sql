-- Factures pour les annonceurs professionnels.
ALTER TABLE "AdBooking"
  ADD COLUMN "invoiceCompany" TEXT,
  ADD COLUMN "invoiceNif" TEXT,
  ADD COLUMN "invoiceNumber" INTEGER,
  ADD COLUMN "paidAt" TIMESTAMP(3);

CREATE UNIQUE INDEX "AdBooking_invoiceNumber_key" ON "AdBooking"("invoiceNumber");
