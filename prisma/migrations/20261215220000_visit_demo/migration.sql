-- Note si le visiteur a utilisé le champ d'essai de l'accueil.
ALTER TABLE "Visit" ADD COLUMN "triedDemo" BOOLEAN NOT NULL DEFAULT false;
