# Réservation d'écran LED (`/ecran`)

Première version (MVP) de la réservation d'espaces publicitaires sur écran LED.
La boutique existante n'est pas modifiée.

## Parcours

1. `/ecran` : le client choisit une formule, une date, envoie une image (JPG/PNG, 5 Mo max)
   ou écrit un texte, puis donne son numéro WhatsApp.
2. `POST /api/ecran/reservations` crée la réservation (table `AdBooking`) et le paiement
   Orange Money, puis renvoie l'adresse de paiement.
3. Orange redirige le client vers `/ecran/confirmation/<référence>` et notifie
   `/api/payments/orangemoney/notify` (même adresse que pour la boutique).
4. Si la notification tarde, la page de confirmation interroge Orange
   (`transactionstatus`) pour mettre à jour le paiement.
5. `/admin/ecran` (compte ADMIN) liste les réservations payées, donne accès au visuel
   et permet de valider, refuser ou marquer « diffusé ».

## Règles

Tarifs, durées et limites sont dans `lib/ecran.ts` (tests : `__tests__/lib/ecran.test.ts`).
Les prix sont toujours recalculés côté serveur.

## Configuration

Voir `.env.example`. Les variables `ECRAN_*` renseignent la fiche de l'écran
(nom, repère, horaires, lien carte, photo) sans toucher au code.

## Hors périmètre de cette version

- Vidéo, calendrier de disponibilité (nombre de places par jour), suivi client détaillé.
- Remboursements et demandes particulières : traités par le service client WhatsApp.
- Envoi automatique de messages WhatsApp au client.
- Limitation du nombre de requêtes sur le formulaire.

## Non testé contre Orange

L'appel `transactionstatus` (chemin dérivé de `OM_WEBPAY_PATH`) et la réception de la
notification n'ont pas pu être essayés hors production. À vérifier au premier paiement réel.
