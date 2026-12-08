/* Demo Data timeline for the static Growth Room preview.
   Every value here is fictional and labeled Demo Data in the UI. It is kept consistent with the
   browser demo Growth Ledger: tracking installed 2026-09-18 (no lead counts exist before it),
   listings synced 2026-10-04, and the November re-scan moving map Top-3 coverage from 4/25 to 15/25.
   Map grids only change on recorded scan dates; nothing is interpolated between scans. */

export interface MapScan {
  id: string;
  date: string;
  label: string;
  grid: number[];
}

export interface WeekPoint {
  weekOf: string;
  trackedCalls: number | null;
  trackedForms: number | null;
  mobileLcpSec: number;
  napConflicts: number;
}

export const MAP_INTERSECTIONS = [
  'N Druid Hills & Clairmont', 'Toco Hills Pkwy', 'Lawrenceville Hwy', 'Scott Blvd & N Decatur', 'N Decatur & DeKalb Ind',
  'Emory Village', 'Church St & Sycamore', 'Downtown Decatur HQ', 'Avondale Estates', 'Covington Hwy North',
  'Candler Park', 'W Ponce & Commerce', 'Agnes Scott / S Candler', 'Columbia Dr & College', 'Memorial Dr Corridor',
  'Kirkwood Village', 'Oakhurst Square', 'McDonough & W Trinity', 'Midway Woods', 'Belvedere Park',
  'East Lake Golf', '2nd Ave & Glenwood', 'Candler Rd & Glenwood', 'Snapfinger West', 'I-20 East Exit'
];

export const MAP_SCANS: MapScan[] = [
  {
    id: 'run-baseline-2026-09',
    date: '2026-09-05',
    label: 'Locked baseline',
    grid: [
      9, 7, 6, 7, 10,
      7, 5, 3, 5, 8,
      8, 2, 3, 3, 9,
      9, 6, 6, 8, 11,
      11, 8, 9, 10, 12
    ]
  },
  {
    id: 'run-rescan-2026-11',
    date: '2026-11-17',
    label: 'November re-scan',
    grid: [
      5, 4, 3, 3, 6,
      3, 2, 1, 2, 4,
      4, 1, 1, 2, 5,
      3, 3, 2, 3, 6,
      7, 3, 3, 5, 8
    ]
  }
];

export const NEXT_SCAN = '2026-12-15';

export const WEEKS: WeekPoint[] = [
  { weekOf: '2026-09-07', trackedCalls: null, trackedForms: null, mobileLcpSec: 4.8, napConflicts: 14 },
  { weekOf: '2026-09-14', trackedCalls: 3, trackedForms: 1, mobileLcpSec: 1.2, napConflicts: 14 },
  { weekOf: '2026-09-21', trackedCalls: 8, trackedForms: 4, mobileLcpSec: 1.2, napConflicts: 14 },
  { weekOf: '2026-09-28', trackedCalls: 8, trackedForms: 5, mobileLcpSec: 1.2, napConflicts: 14 },
  { weekOf: '2026-10-05', trackedCalls: 9, trackedForms: 5, mobileLcpSec: 1.2, napConflicts: 0 },
  { weekOf: '2026-10-12', trackedCalls: 9, trackedForms: 6, mobileLcpSec: 1.2, napConflicts: 0 },
  { weekOf: '2026-10-19', trackedCalls: 10, trackedForms: 6, mobileLcpSec: 1.2, napConflicts: 0 },
  { weekOf: '2026-10-26', trackedCalls: 11, trackedForms: 7, mobileLcpSec: 1.2, napConflicts: 0 },
  { weekOf: '2026-11-02', trackedCalls: 12, trackedForms: 7, mobileLcpSec: 1.2, napConflicts: 0 },
  { weekOf: '2026-11-09', trackedCalls: 12, trackedForms: 8, mobileLcpSec: 1.2, napConflicts: 0 },
  { weekOf: '2026-11-16', trackedCalls: 13, trackedForms: 8, mobileLcpSec: 1.2, napConflicts: 0 },
  { weekOf: '2026-11-23', trackedCalls: 12, trackedForms: 7, mobileLcpSec: 1.2, napConflicts: 0 },
  { weekOf: '2026-11-30', trackedCalls: 14, trackedForms: 9, mobileLcpSec: 1.2, napConflicts: 0 },
  { weekOf: '2026-12-07', trackedCalls: 13, trackedForms: 8, mobileLcpSec: 1.2, napConflicts: 0 }
];

export const scanAsOf = (isoDate: string): MapScan => {
  const end = new Date(isoDate).getTime() + 6 * 86400000;
  return [...MAP_SCANS].reverse().find((s) => new Date(s.date).getTime() <= end) ?? MAP_SCANS[0];
};

export const top3 = (grid: number[]) => grid.filter((r) => Number.isFinite(r) && r <= 3).length;
