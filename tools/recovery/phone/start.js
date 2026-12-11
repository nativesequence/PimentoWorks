const mode = new URLSearchParams(location.search).get('mode');
const recovery =
  mode === 'recovery' ||
  (!mode && (location.pathname === '/' || location.hostname.endsWith('.chatgpt.site')));
const css = recovery ? ['recovery'] : ['owner', 'desk'];
for (const file of css) {
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = './' + file + '.css';
  document.head.append(link);
}
if (recovery) import('./recovery.js');
else import('./app.js');
