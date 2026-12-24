# Suguly

Réservation d'espaces publicitaires sur écran LED à Bamako, avec paiement Orange Money.
Un service de Nivel SARL.

L'ancienne boutique en ligne est archivée sur la branche `archive/boutique`.

## Parcours

1. `/` : une présentation montre l'écran avec un exemple de message, puis un parcours en
   quatre étapes : le message (texte ou image JPG/PNG, avec aperçu sur l'écran), la date,
   le numéro WhatsApp, puis le récapitulatif et le paiement.
2. `POST /api/reservations` crée la réservation (table `AdBooking`) et le paiement
   Orange Money, puis renvoie l'adresse de paiement.
3. Orange redirige le client vers `/confirmation/<référence>` et notifie
   `/api/payments/orangemoney/notify`.
4. Si la notification tarde, la page de confirmation interroge Orange
   (`transactionstatus`) pour mettre à jour le paiement.
5. `/admin` liste les réservations payées, donne accès au visuel et permet de valider,
   refuser ou marquer « diffusé ». Connexion par mot de passe sur `/admin/connexion`.

6. À chaque paiement confirmé, une alerte part vers l'exploitant (Telegram et/ou e-mail,
   selon les variables définies).
7. `/conditions` présente les conditions de diffusion, d'annulation et de remboursement.

## Paiement par Loga

Loga est un second moyen de paiement, facultatif, pour les clients qui paient avec un alias
PI-SPI (banque ou autre portefeuille). Il est actif quand les variables `LOGA_*` sont renseignées.

1. `POST /api/reservations` reçoit `provider=LOGA`, crée un lien de paiement Loga et envoie le
   client sur `/confirmation/<référence>`.
2. Cette page affiche le bouton « Payer », qui ouvre la page de Loga, et se recharge toute seule
   en interrogeant Loga jusqu'à l'arrivée du paiement. Loga envoie aussi le lien par SMS.
3. Loga notifie `/api/payments/loga/notify`. La signature `X-Signature` est vérifiée avec
   `LOGA_SECRET_KEY`. Cette adresse doit être configurée par Loga sur la souscription.

Sans `LOGA_PUBLIC=1`, le choix n'apparaît que par le lien d'essai `/?paiement=loga`.

## Messages écrits

Un message écrit est dessiné dans le navigateur, dans l'un des quatre modèles, en image
PNG de 1152 × 640 (deux fois la résolution de l'écran, 576 × 320). Cette image sert d'aperçu et est envoyée avec la réservation : c'est
le fichier à diffuser, sans mise en forme manuelle. La résolution de l'écran est définie
dans `lib/ecran.ts` (`SCREEN_WIDTH`, `SCREEN_HEIGHT`).

## Protections

- Limite d'envois du formulaire par adresse IP (10 par 10 minutes, 60 par jour) et champ piège.
- Limite d'essais sur la connexion administrateur (8 par quart d'heure).
- Les images des réservations jamais payées sont effacées après 24 heures.
- Les compteurs sont en mémoire : ils repartent à zéro à chaque redémarrage.

## Mesure

Le parcours envoie des événements Google Analytics : `start_booking`, `booking_step` (avec le numéro d'étape), `begin_checkout`,
`payment_redirect`, `payment_cancelled`, `purchase`, `payment_failed`. La page `/admin`
affiche aussi le nombre de réservations commencées, payées et le montant encaissé.

## Organisation du code

| Fichier | Rôle |
| --- | --- |
| `lib/ecran.ts` | Formules, tarifs, dates, numéros : règles pures, testées |
| `lib/ecran-db.ts` | Réservations en base et suivi du paiement |
| `lib/orange-money-webpay.ts` | Appels à l'API Orange Money Web Payment |
| `lib/loga-pay.ts` | Appels à l'API Loga (liens de paiement PI-SPI) et vérification du webhook |
| `lib/admin-auth.ts` | Mot de passe administrateur et cookie de session signé |
| `lib/ecran-config.ts` | Fiche de l'écran et numéro du service client |
| `lib/message-styles.ts`, `lib/render-message.ts` | Modèles de message et dessin de l'image diffusée |
| `lib/notify.ts` | Alerte à l'exploitant quand une réservation est payée |
| `lib/rate-limit.ts` | Limite d'envois par adresse IP |
| `lib/track.ts` | Événements de mesure du parcours |
| `components/ecran/BookingWizard.tsx` | Parcours de réservation en quatre étapes |
| `components/ecran/ScreenPreview.tsx` | Aperçu du message sur l'écran |

Les prix sont toujours recalculés côté serveur.

## Configuration

Voir `.env.example`. En production il faut au minimum : `DATABASE_URL`,
`NEXT_PUBLIC_SITE_URL`, les variables `OM_*`, `ADMIN_PASSWORD` et `SESSION_SECRET`.

## Commandes

```bash
npm run dev      # développement
npm test         # tests
npm run build    # compilation
```

Le déploiement Railway (`railway.json`) applique les migrations avant de démarrer.

## Base de données

Le schéma garde les tables de l'ancienne boutique, inutilisées, pour qu'aucune migration
ne supprime leurs données. Seule la table `AdBooking` est utilisée.

## Hors périmètre de cette version

- Vidéo, limite de places par jour, reprise d'un paiement interrompu.
- Remboursements et demandes particulières : traités par le service client WhatsApp.
- Envoi automatique de messages WhatsApp au client.
- Les images sont stockées en base : suffisant pour un test, pas pour du volume.

## Non testé contre Orange

L'appel `transactionstatus` (chemin dérivé de `OM_WEBPAY_PATH`) et la réception de la
notification n'ont pas pu être essayés hors production. À vérifier au premier paiement réel.
