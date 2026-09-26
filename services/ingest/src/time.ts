/**
 * Les dates du flux officiel sont en heure locale de Paris, sans fuseau
 * ("2026-09-18 09:07:28"). On les convertit en ISO UTC.
 */
export function parisLocalToIso(local: string | null | undefined): string | null {
  if (!local) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/.exec(local.trim());
  if (!m) return null;
  const [y, mo, d, h, mi, s] = m.slice(1).map((v) => Number(v ?? 0)) as [number, number, number, number, number, number];
  const asUtc = Date.UTC(y, mo - 1, d, h, mi, s);
  // Deux passes pour gérer correctement les changements d'heure.
  let ts = asUtc - parisOffsetMs(asUtc);
  ts = asUtc - parisOffsetMs(ts);
  return new Date(ts).toISOString();
}

const fmt = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/Paris',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});

function parisOffsetMs(utcTs: number): number {
  const parts = Object.fromEntries(fmt.formatToParts(new Date(utcTs)).map((p) => [p.type, p.value]));
  const local = Date.UTC(
    Number(parts.year),
    Number(parts.month) - 1,
    Number(parts.day),
    Number(parts.hour),
    Number(parts.minute),
    Number(parts.second),
  );
  return local - Math.floor(utcTs / 1000) * 1000;
}
