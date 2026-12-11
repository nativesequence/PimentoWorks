// Print one blank observation sheet. Keep historical runs under .local-runs/.
const questions = [
  'What does a 30-day local marketing sprint cost for an Atlanta service business?',
  'What does the Pimento Works Foundation Sprint cover?',
  'Why does my HVAC business show up near my shop on Google Maps but disappear a few miles away?'
];
const engines = ['ChatGPT Search', 'Google AI Overviews'];
const date = new Date().toISOString().slice(0, 10);
console.log('date_utc,engine,query,trial,outcome,exact_cited_url,notes');
for (const engine of engines) {
  for (const question of questions) {
    for (let trial = 1; trial <= 3; trial++) {
      console.log([date, engine, question, trial, '', '', ''].join(','));
    }
  }
}
