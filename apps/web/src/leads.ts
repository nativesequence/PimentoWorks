/* Demo Data lead inbox for the static Growth Room preview.
   Every lead is fictional and labeled Demo Data in the UI. Counts match the timeline: the week of
   2026-12-07 has 13 tracked calls and 8 tracked forms. Phone numbers use the 555-01xx range, which
   is reserved for fiction. Calls come from call-tracking lines (caller ID, source, duration); nothing
   is recorded or answered by software. */
import { WEEKS } from './timeline.ts';

export type LeadKind = 'call' | 'form';
export type LeadOutcome = 'new' | 'booked' | 'quoted' | 'not_fit';

export interface Lead {
  id: string;
  kind: LeadKind;
  at: string;
  who: string;
  phone: string;
  source: string;
  service: string;
  location: string;
  /** Calls only: seconds on the line; 0 means missed. */
  durationSec?: number;
  /** Forms only: what they wrote. */
  message?: string;
  outcome: LeadOutcome;
}

const WEEK = WEEKS[WEEKS.length - 1];

const CALLS: Array<[day: number, time: string, who: string, source: string, service: string, loc: string, secs: number, outcome: LeadOutcome]> = [
  [0, '07:42', 'Caller in Decatur', 'Google Business Profile', 'AC repair', 'Decatur HQ', 214, 'booked'],
  [0, '09:15', 'Caller in Tucker', 'Website tap-to-call', 'Heat pump service', 'Tucker / Northlake', 362, 'quoted'],
  [0, '12:31', 'Caller in Avondale Estates', 'Google Ads', 'Furnace repair', 'Decatur HQ', 0, 'new'],
  [1, '08:05', 'Caller in Decatur', 'Google Business Profile', 'No heat', 'Decatur HQ', 188, 'booked'],
  [1, '10:48', 'Caller in Kirkwood', 'Website tap-to-call', 'Maintenance plan', 'Decatur HQ', 421, 'quoted'],
  [1, '17:52', 'Caller in Northlake', 'Google Business Profile', 'Thermostat', 'Tucker / Northlake', 0, 'new'],
  [2, '07:58', 'Caller in Candler Park', 'Google Ads', 'Furnace repair', 'Decatur HQ', 245, 'booked'],
  [2, '13:20', 'Caller in Tucker', 'Bing Places', 'New system quote', 'Tucker / Northlake', 610, 'quoted'],
  [3, '08:41', 'Caller in Decatur', 'Website tap-to-call', 'No heat', 'Decatur HQ', 156, 'booked'],
  [3, '15:09', 'Caller in Oakhurst', 'Google Business Profile', 'Duct cleaning', 'Decatur HQ', 97, 'not_fit'],
  [4, '09:33', 'Caller in Toco Hills', 'Google Business Profile', 'Heat pump service', 'Decatur HQ', 288, 'quoted'],
  [4, '16:47', 'Caller in Tucker', 'Yelp', 'Furnace repair', 'Tucker / Northlake', 0, 'new'],
  [5, '10:12', 'Caller in East Lake', 'Google Ads', 'No heat', 'Decatur HQ', 201, 'quoted']
];

const FORMS: Array<[day: number, time: string, who: string, source: string, service: string, loc: string, message: string, outcome: LeadOutcome]> = [
  [0, '06:18', 'Dana R.', 'Website form', 'Furnace repair', 'Decatur HQ', 'Furnace clicks on then shuts off after a minute. Home after 4pm any day.', 'booked'],
  [0, '21:40', 'Marcus T.', 'Website form', 'New system quote', 'Tucker / Northlake', 'Looking at replacing a 19-year-old unit before spring. Two-story house, about 2,200 sq ft.', 'quoted'],
  [1, '13:02', 'Priya K.', 'Google Business Profile', 'Maintenance plan', 'Decatur HQ', 'Do you have a yearly plan that covers both the furnace and AC?', 'quoted'],
  [2, '22:15', 'Glen W.', 'Website form', 'No heat', 'Decatur HQ', 'No heat upstairs, downstairs is fine. Can someone come tomorrow morning?', 'booked'],
  [3, '11:27', 'Alicia M.', 'Website form', 'Heat pump service', 'Tucker / Northlake', 'Heat pump is blowing cool air in heat mode.', 'quoted'],
  [4, '07:55', 'Sam O.', 'Google Ads', 'Thermostat', 'Decatur HQ', 'Want a smart thermostat installed. Do you supply it or do I buy it?', 'new'],
  [5, '19:36', 'Jordan P.', 'Website form', 'Duct cleaning', 'Decatur HQ', 'How much for duct cleaning in a 3 bedroom ranch?', 'new'],
  [6, '09:04', 'Evelyn H.', 'Website form', 'Furnace repair', 'Tucker / Northlake', 'Burning smell when the heat first turns on each morning.', 'new']
];

const at = (day: number, time: string) => {
  const d = new Date(`${WEEK.weekOf}T${time}:00`);
  d.setDate(d.getDate() + day);
  return d.toISOString();
};
const phone = (i: number) => `(404) 555-01${String(10 + i * 3).padStart(2, '0')}`;

export const DEMO_LEADS: Lead[] = [
  ...CALLS.map(([day, time, who, source, service, location, durationSec, outcome], i): Lead => ({
    id: `call-${i + 1}`, kind: 'call', at: at(day, time), who, phone: phone(i), source, service, location, durationSec, outcome
  })),
  ...FORMS.map(([day, time, who, source, service, location, message, outcome], i): Lead => ({
    id: `form-${i + 1}`, kind: 'form', at: at(day, time), who, phone: phone(20 + i), source, service, location, message, outcome
  }))
].sort((a, b) => b.at.localeCompare(a.at));

export const isMissed = (l: Lead) => l.kind === 'call' && l.durationSec === 0;
export const telHref = (p: string) => `tel:+1${p.replace(/\D/g, '')}`;
export const OUTCOME_LABEL: Record<LeadOutcome, string> = { new: 'Needs a reply', booked: 'Booked', quoted: 'Quoted', not_fit: 'Not a fit' };
