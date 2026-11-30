import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  MONTHLY_CSV_HEADERS,
  buildMonthlyCsv,
  downloadBlob,
  exportMonthlyCsv,
  exportMonthlyJson,
} from '../../src/utils/download';
import type { MonthlyRollup, ReleaseEntry } from '../../src/types/schema';

function rollup(yearMonth: string, installsGained: number): MonthlyRollup {
  return {
    yearMonth,
    installsEndOfMonth: 1000,
    installsGained,
    avgRating: 4.5,
    ratingCountEndOfMonth: 20,
    openVsxDownloadsEndOfMonth: 50,
    dataPointsInMonth: 30,
    starsEndOfMonth: 5,
    forksEndOfMonth: 1,
    contributionsEndOfMonth: 2,
  };
}

const releases: ReleaseEntry[] = [
  { version: '1.0.0', publishedAt: '2026-05-10T00:00:00.000Z', installsAtRelease: 100 },
  { version: '1.1.0', publishedAt: '2026-05-20T00:00:00.000Z', installsAtRelease: 200 },
  { version: '1.2.0', publishedAt: '2026-06-01T00:00:00.000Z', installsAtRelease: 300 },
];

describe('buildMonthlyCsv', () => {
  it('keeps the legacy column order and includes the release count', () => {
    const csv = buildMonthlyCsv([rollup('2026-05', 100), rollup('2026-06', 200)], releases);
    const lines = csv.split('\n');

    expect(MONTHLY_CSV_HEADERS).toEqual([
      'YearMonth',
      'InstallsEndOfMonth',
      'InstallsGained',
      'Releases',
      'AvgRating',
      'RatingCountEndOfMonth',
      'OpenVsxDownloadsEndOfMonth',
      'DataPointsInMonth',
    ]);
    expect(lines[0]).toBe(MONTHLY_CSV_HEADERS.join(','));
    expect(lines[1]).toBe('2026-05,1000,100,2,4.5,20,50,30');
    expect(lines[2]).toBe('2026-06,1000,200,1,4.5,20,50,30');
  });

  it('defaults the release count to zero', () => {
    const csv = buildMonthlyCsv([rollup('2026-07', 10)]);
    expect(csv.split('\n')[1]).toBe('2026-07,1000,10,0,4.5,20,50,30');
  });
});

describe('download helpers', () => {
  const createObjectURL = vi.fn(() => 'blob:mock');
  const revokeObjectURL = vi.fn();
  let clickSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    createObjectURL.mockClear();
    revokeObjectURL.mockClear();
    Object.defineProperty(URL, 'createObjectURL', {
      value: createObjectURL,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      value: revokeObjectURL,
      configurable: true,
      writable: true,
    });
    clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);
  });

  afterEach(() => {
    clickSpy.mockRestore();
  });

  it('downloads content through a temporary anchor', () => {
    downloadBlob('a,b', 'test.csv', 'text/csv');

    expect(createObjectURL).toHaveBeenCalledTimes(1);
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:mock');
    expect(document.body.querySelector('a')).toBeNull();
  });

  it('exports the monthly CSV with the extension id in the filename', () => {
    exportMonthlyCsv([rollup('2026-05', 5)], 'test.ext', releases);
    expect(createObjectURL).toHaveBeenCalledTimes(1);
    expect(clickSpy).toHaveBeenCalledTimes(1);
  });

  it('exports the monthly JSON', () => {
    exportMonthlyJson([rollup('2026-05', 5)], 'test.ext');
    expect(createObjectURL).toHaveBeenCalledTimes(1);
    expect(clickSpy).toHaveBeenCalledTimes(1);
  });
});
