import { formatAge, SOURCE_ATTRIBUTION } from '@jaugo/core';
import Link from 'next/link';

/** Mention obligatoire de la Licence ouverte : source et date de mise à jour. */
export function Attribution({ updatedAgeHours }: { updatedAgeHours: number | null }) {
  return (
    <footer className="px-2 pb-2 pt-4 text-center text-xs leading-relaxed text-ink-3">
      Source : {SOURCE_ATTRIBUTION}
      {updatedAgeHours !== null && <> · mis à jour {formatAge(updatedAgeHours)}</>}
      <br />
      <Link href="/confidentialite/" className="underline">
        Confidentialité
      </Link>
      {' · '}Utilisez Jaugo à l’arrêt ou en passager.
    </footer>
  );
}
