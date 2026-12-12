import { emptyDesk, minute, hour } from './desk.js';

export function sample(now) {
  const desk = emptyDesk('Peachtree Heating & Air');
  const people = [
    ['Olivia Bennett', 'AC repair', 'Google Ads', 107, 'Marcus', 2],
    ['James Walker', 'Thermostat install', 'Google Maps', 72, 'Jess', 1],
    ['Nina Patel', 'Furnace repair', 'Website', 49, '', 1],
    ['Robert Hayes', 'Heat pump service', 'Google Ads', 23, 'Marcus', 2],
    ['Avery Brooks', 'AC tune-up', 'Local Services Ads', 13, '', 1],
    ['Amelia Chen', 'Duct cleaning', 'Google Maps', 7, 'Jess', 1],
    ['Sam Davis', 'Heating repair', 'Website', 4, '', 1],
    ['Julian Parker', 'AC repair', 'Google Ads', 3, '', 1],
    ['Maya Lee', 'System install', 'Google Maps', 55, '', 2],
    ['Will Travis', 'No heat', 'Google Ads', 184, '', 1],
    ['Allison Price', 'AC repair', 'Website', 220, '', 1],
    ['Drew Collins', 'Thermostat', 'Website', 420, '', 1],
    ['Robin Dean', 'AC repair', 'Google Ads', 1260, '', 2],
    ['Claire Bell', 'No heat', 'Website', 2460, '', 1],
    ['Anthony Carter', 'AC tune-up', 'Google Ads', 2620, '', 2],
    ['Jessie Lane', 'Heat pump', 'Google Maps', 3100, '', 1],
    ['Marvin Evans', 'AC tune-up', 'Website', 3130, '', 1],
    ['Lucy Gomez', 'AC repair', 'Website', 3420, '', 2],
    ['Jamie West', 'Heat pump', 'Google Maps', 5020, '', 1],
    ['Olive Dixon', 'Thermostat', 'Website', 6030, '', 1],
    ['Sasha Lin', 'Furnace repair', 'Google Maps', 7190, '', 1],
    ['Tyler Stuart', 'Heating repair', 'Google Ads', 7430, '', 1],
    ['Terry McKay', 'AC repair', 'Website', 8100, '', 1],
    ['Jenny Miller', 'AC repair', 'Website', 9010, '', 1]
  ];
  for (const [i, [name, service, source, age, owner, count]] of people.entries()) {
    const phone = ['404', '678', '770'][i % 3] + '55501' + String(42 + i);
    const at = now - age * minute;
    const id = phone + ':' + at;
    for (let j = 0; j < count; j++) {
      const t = at + j * 6 * minute;
      desk.calls.push({ name, phone, at: t, source, service, status: 'missed', id: phone + ':' + t });
    }
    if (owner)
      desk.edits.push({
        id,
        owner,
        at: at + 9 * minute,
        history: [
          {
            action: 'Assigned to ' + owner,
            at: at + 9 * minute,
            owner,
            notes: i === 0 ? 'Upstairs unit is blowing warm air. Available this afternoon.' : ''
          }
        ]
      });
    if (i === 9)
      desk.calls.push({
        name,
        phone,
        at: at + hour,
        service,
        source,
        status: 'answered',
        id: phone + ':' + (at + hour)
      });
    if (i === 8 || i >= 10) {
      const status = i === 11 ? 'uncertain' : i === 14 ? 'canceled' : i >= 15 ? 'completed' : 'booked';
      desk.jobs.push({
        id: 'PW-' + (8701 + i),
        name: i === 8 ? 'Jordan Lee' : name,
        phone,
        at: at + 20 * minute,
        service,
        status,
        raw: status === 'uncertain' ? 'Pending' : status
      });
    }
  }
  desk.calls.sort((a, b) => a.at - b.at);
  desk.imports.push({
    at: now - 2 * minute,
    through: now - 2 * minute,
    newCalls: desk.calls.length,
    newJobs: desk.jobs.length,
    calls: 'sample-calls.csv',
    jobs: 'sample-dispatch.csv'
  });
  return desk;
}
