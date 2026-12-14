-- Suivi de la période de test : remboursements, réservations de test, note interne.
ALTER TABLE "AdBooking"
  ADD COLUMN "refundedAt" TIMESTAMP(3),
  ADD COLUMN "isTest" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "adminNote" TEXT;
