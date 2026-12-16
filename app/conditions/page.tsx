import type { Metadata } from 'next'
import Link from 'next/link'
import { MAX_TEXT_LENGTH } from '@/lib/ecran'
import { getSupportWhatsapp } from '@/lib/ecran-config'
import { Logo } from '@/components/ecran/Logo'

export const metadata: Metadata = {
  title: 'Conditions de diffusion',
  description: 'Conditions de diffusion, d’annulation et de remboursement du service Suguly.',
}

const ANTON = { fontFamily: "'Anton', Impact, sans-serif", fontWeight: 400 } as const

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="bg-white rounded-2xl p-[18px] flex flex-col gap-2.5">
      <h2 className="m-0 text-[22px] uppercase" style={ANTON}>
        {title}
      </h2>
      <div className="flex flex-col gap-2 text-[15px] leading-[1.5] text-[#2B2B33]">{children}</div>
    </section>
  )
}

export default function ConditionsPage() {
  const support = getSupportWhatsapp()
  const waLink = `https://wa.me/${support}`

  return (
    <div className="bg-[#F4F3EE] min-h-screen">
      <div className="w-full max-w-[480px] lg:max-w-[720px] mx-auto text-[#101014] flex flex-col font-medium">
        <header className="bg-[#101014] text-white px-5 pt-5 pb-6 flex flex-col gap-2.5">
          <Link href="/" className="self-start">
            <Logo size={26} />
          </Link>
          <h1 className="m-0 text-[36px] leading-[1.1] uppercase" style={ANTON}>
            Conditions de diffusion
          </h1>
          <p className="m-0 text-base leading-[1.45] text-[#D9D9DE]">
            Ce qu’il faut savoir avant de réserver. Suguly est un service de Nivel SARL, Bamako.
          </p>
        </header>

        <div className="px-4 pt-4 pb-6 flex flex-col gap-4">
          <Section title="Le service">
            <p className="m-0">
              Vous réservez la diffusion d’un message de 10 secondes sur un écran LED à Bamako. Votre message repasse
              régulièrement, en alternance avec ceux d’autres annonceurs, pendant toute la période réservée.
            </p>
            <p className="m-0">
              Le message personnel est diffusé pendant le créneau choisi à la réservation : le matin (7 h–12 h),
              l’après-midi (12 h–18 h), le soir (18 h–22 h) ou toute la journée (7 h–22 h). La publicité professionnelle est diffusée
              pendant les heures d’allumage de l’écran, un jour ou sept jours consécutifs selon la formule.
            </p>
            <p className="m-0">Nous ne garantissons ni un nombre de personnes touchées, ni un résultat commercial.</p>
          </Section>

          <Section title="Votre contenu">
            <p className="m-0">
              Vous envoyez une image (JPG ou PNG, 5 Mo maximum), ou vous écrivez un texte de {MAX_TEXT_LENGTH} caractères
              maximum et choisissez un style : l’aperçu affiché est l’image diffusée. Chaque contenu est vérifié avant
              diffusion.
            </p>
            <p className="m-0">Nous refusons notamment :</p>
            <ul className="m-0 pl-5 list-disc flex flex-col gap-1">
              <li>les messages politiques, électoraux ou religieux à caractère polémique ;</li>
              <li>les contenus injurieux, diffamatoires, haineux, violents ou à caractère sexuel ;</li>
              <li>les contenus trompeurs, les arnaques et les offres illégales ;</li>
              <li>l’alcool, le tabac, les jeux d’argent et les produits réglementés sans autorisation ;</li>
              <li>l’image ou le nom d’une personne sans son accord, et les contenus dont vous n’avez pas les droits ;</li>
              <li>dans la formule « message personnel », tout contenu commercial.</li>
            </ul>
            <p className="m-0">
              Vous êtes responsable du contenu que vous nous confiez et vous garantissez avoir le droit de le diffuser.
              Pour un faire-part, un anniversaire ou tout message qui nomme ou montre quelqu’un, vous garantissez avoir
              l’accord de cette personne.
            </p>
          </Section>

          <Section title="Paiement">
            <p className="m-0">
              Le paiement se fait par Orange Money, avant la diffusion. Les prix affichés sont en francs CFA, tout
              compris. La réservation est confirmée à la réception du paiement.
            </p>
          </Section>

          <Section title="Si votre contenu est refusé">
            <p className="m-0">
              Nous vous écrivons sur WhatsApp pour vous proposer de le corriger. Si aucune version ne peut être
              diffusée, nous vous remboursons intégralement.
            </p>
          </Section>

          <Section title="Annulation et report">
            <p className="m-0">
              Vous pouvez annuler ou reporter votre réservation en nous écrivant sur WhatsApp au plus tard la veille du
              premier jour de diffusion : nous vous remboursons ou déplaçons la date. Une fois la diffusion commencée,
              la réservation n’est plus remboursable.
            </p>
          </Section>

          <Section title="Si l’écran ne diffuse pas">
            <p className="m-0">
              En cas de panne, de coupure d’électricité prolongée ou de tout autre empêchement de notre côté, nous
              reprogrammons votre diffusion à une date qui vous convient. Si ce n’est pas possible, nous vous
              remboursons la partie non diffusée.
            </p>
          </Section>

          <Section title="Remboursements">
            <p className="m-0">
              Les remboursements sont faits par Orange Money, sur le numéro utilisé pour le paiement, après échange
              avec notre service client.
            </p>
          </Section>

          <Section title="Vos données">
            <p className="m-0">
              Nous conservons votre numéro de téléphone, votre contenu et les informations de paiement nécessaires au
              suivi de votre réservation. Nous les utilisons uniquement pour ce service et ne les vendons pas. Vous
              pouvez demander leur suppression auprès du service client.
            </p>
            <p className="m-0">
              Avec votre accord, nous pouvons publier la photo de votre message à l’écran pour présenter le service.
            </p>
          </Section>

          <Section title="Nous contacter">
            <p className="m-0">
              Service client sur WhatsApp :{' '}
              <a href={waLink} target="_blank" rel="noopener noreferrer" className="font-bold underline">
                +{support.slice(0, 3)} {support.slice(3).replace(/(\d{2})(?=\d)/g, '$1 ')}
              </a>
              . Indiquez votre référence de réservation.
            </p>
          </Section>

          <Link
            href="/"
            className="min-h-[56px] rounded-xl bg-[#101014] text-[#FFD500] text-xl uppercase flex items-center justify-center"
            style={ANTON}
          >
            Retour à la réservation
          </Link>
        </div>
      </div>
    </div>
  )
}
