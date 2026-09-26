import { formatAge, SOURCE_ATTRIBUTION } from '@jaugo/core';
import Link from 'next/link';

/** Mention obligatoire de la Licence ouverte : source et date de mise à jour. */
export function Attribution({ updatedAgeHours }: { updatedAgeHours: number | null }) {
  return (
    <footer className="pb-2 pt-6 text-center text-[12px] leading-relaxed text-ink-3">
      Source : {SOURCE_ATTRIBUTION}
      {updatedAgeHours !== null && <> · mis à jour {formatAge(updatedAgeHours)}</>}
      <br />
      <span className="inline-flex items-center gap-3">
        <span className="inline-flex items-center gap-1"><i className="size-1.5 rounded-full bg-fresh" /> ≤ 6 h</span>
        <span className="inline-flex items-center gap-1"><i className="size-1.5 rounded-full bg-recent" /> ≤ 24 h</span>
        <span className="inline-flex items-center gap-1"><i className="size-1.5 rounded-full bg-aging" /> ≤ 3 j</span>
        <span className="inline-flex items-center gap-1"><i className="size-1.5 rounded-full bg-stale" /> plus ancien</span>
      </span>
      <br />
      <Link href="/confidentialite/" className="underline">
        Confidentialité
      </Link>
      {' · '}À utiliser à l’arrêt ou en passager.
    </footer>
  );
}
