import { describe, expect, it } from 'vitest';
import { destination } from './geo';
import { HeadingTracker } from './heading';

const start = { lat: 48.8, lon: 2.3 };

describe('HeadingTracker', () => {
  it('has no heading without movement', () => {
    const t = new HeadingTracker();
    expect(t.push({ ...start, speed: 0, timestamp: 0 }).source).toBe('none');
  });

  it('uses smoothed GPS heading above 15 km/h', () => {
    const t = new HeadingTracker();
    let s;
    for (const [i, h] of [350, 5, 10, 355, 0].entries()) {
      s = t.push({ ...start, heading: h, speed: 20, timestamp: i * 1000 });
    }
    expect(s!.source).toBe('gps');
    expect(s!.heading).toBeGreaterThanOrEqual(0);
    expect(Math.min(s!.heading!, 360 - s!.heading!)).toBeLessThan(5);
  });

  it('derives heading from positions when coords.heading is missing', () => {
    const t = new HeadingTracker();
    let p = start;
    let s;
    for (let i = 0; i < 5; i++) {
      s = t.push({ ...p, heading: null, speed: null, timestamp: i * 1000 });
      p = destination(p, 90, 0.02); // 20 m/s = 72 km/h
    }
    expect(s!.source).toBe('gps');
    expect(s!.heading).toBeCloseTo(90, 0);
  });

  it('keeps last reliable heading for 5 minutes when stopped', () => {
    const t = new HeadingTracker();
    t.push({ ...start, heading: 180, speed: 25, timestamp: 0 });
    const stopped = t.push({ ...start, heading: null, speed: 0, timestamp: 60_000 });
    expect(stopped).toMatchObject({ source: 'last', heading: 180 });
    expect(t.current(6 * 60_000).source).toBe('none');
  });

  it('ignores GPS heading below 15 km/h', () => {
    const t = new HeadingTracker();
    expect(t.push({ ...start, heading: 90, speed: 2, timestamp: 0 }).heading).toBeNull();
  });
});
