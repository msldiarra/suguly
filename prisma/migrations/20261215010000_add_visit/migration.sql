-- Parcours des visiteurs : une ligne par visiteur et par jour, avec l'étape la plus avancée atteinte.
CREATE TABLE "Visit" (
    "id" SERIAL NOT NULL,
    "visitorId" TEXT NOT NULL,
    "day" TEXT NOT NULL,
    "source" TEXT NOT NULL DEFAULT 'direct',
    "device" TEXT NOT NULL DEFAULT 'mobile',
    "maxStep" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Visit_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "Visit_visitorId_day_key" ON "Visit"("visitorId", "day");
CREATE INDEX "Visit_createdAt_idx" ON "Visit"("createdAt");
