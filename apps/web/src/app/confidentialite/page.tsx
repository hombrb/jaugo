import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'Confidentialité — Jaugo',
  description: 'Politique de confidentialité de Jaugo : aucune donnée personnelle collectée, pas de compte, pas de cookie.',
};

export default function Confidentialite() {
  return (
    <main className="mx-auto min-h-full max-w-2xl px-5 py-10 text-[16px] leading-relaxed">
      <Link href="/" className="inline-flex min-h-[48px] items-center text-accent">
        ← Retour à Jaugo
      </Link>
      <h1 className="mt-4 text-3xl font-bold">Politique de confidentialité</h1>
      <p className="mt-1 text-sm text-ink-3">Dernière mise à jour : 26 septembre 2026</p>

      <Section title="En bref">
        Jaugo ne collecte aucune donnée personnelle. Il n’y a ni compte, ni cookie publicitaire, ni revente de données.
      </Section>

      <Section title="Votre position">
        Pour trouver les stations devant vous, l’application lit votre position sur votre appareil. Avant d’être
        envoyée à notre serveur, elle est arrondie à environ 100 mètres. Le serveur l’utilise uniquement pour calculer
        la réponse, puis l’oublie : elle n’est ni enregistrée, ni journalisée, ni associée à un identifiant. Votre cap
        et votre vitesse sont transmis arrondis pour orienter la recherche, dans les mêmes conditions.
      </Section>

      <Section title="Vos préférences">
        Le carburant, le rayon, le mode de recherche, l’application de navigation choisie et les derniers résultats
        (pour le mode hors ligne) sont conservés uniquement dans le stockage local de votre navigateur. Vous pouvez les
        effacer à tout moment en supprimant les données du site.
      </Section>

      <Section title="Mesure d’audience">
        Si une mesure d’audience est activée, elle est anonyme et sans cookie (par exemple Plausible ou PostHog
        configurés sans identifiant persistant). Aucune donnée ne permet de vous identifier.
      </Section>

      <Section title="Hébergement et prestataires">
        Le site et l’API sont hébergés par Cloudflare. Les fonds de carte proviennent d’OpenFreeMap (données
        OpenStreetMap) : votre navigateur télécharge les tuiles de la zone affichée, ce qui transmet votre adresse IP à
        ce service, comme pour toute page web.
      </Section>

      <Section title="Données de prix">
        Les prix proviennent du flux officiel « Prix des carburants en France » publié par le ministère de l’Économie
        (prix-carburants.gouv.fr) sous Licence ouverte Etalab.
      </Section>

      <Section title="Vos droits">
        Aucune donnée personnelle n’étant conservée, il n’y a rien à consulter, rectifier ou supprimer côté serveur.
        Pour toute question, écrivez-nous à l’adresse indiquée sur le site. Vous pouvez aussi saisir la CNIL.
      </Section>

      <Section title="Sécurité routière">
        Jaugo s’utilise à l’arrêt ou par un passager. Ne manipulez jamais votre téléphone en conduisant.
      </Section>
    </main>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-6">
      <h2 className="text-xl font-semibold">{title}</h2>
      <p className="mt-2 text-ink-2">{children}</p>
    </section>
  );
}
