-- Second prestataire de paiement : Loga (liens de paiement PI-SPI), à côté d'Orange Money.
ALTER TABLE "AdBooking" ADD COLUMN "paymentProvider" TEXT NOT NULL DEFAULT 'ORANGE';
ALTER TABLE "AdBooking" ADD COLUMN "logaLinkId" TEXT;
ALTER TABLE "AdBooking" ADD COLUMN "logaLinkUrl" TEXT;
ALTER TABLE "AdBooking" ADD COLUMN "logaPaymentReference" TEXT;
CREATE INDEX "AdBooking_logaPaymentReference_idx" ON "AdBooking"("logaPaymentReference");
