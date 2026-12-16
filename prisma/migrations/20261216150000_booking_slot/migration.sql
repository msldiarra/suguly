-- Créneau d'un message personnel : matin, après-midi ou soir. Vide pour les réservations d'avant (soir).
ALTER TABLE "AdBooking" ADD COLUMN "slot" TEXT;
