/* Native disclosure keeps the navigation usable before this script loads. */
(() => {
  const menu = document.querySelector('details.pw-menu');
  if (!menu) return;
  const close = () => { menu.open = false; };
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && menu.open) {
      close();
      menu.querySelector('summary').focus();
    }
  });
  document.addEventListener('click', (event) => {
    if (!menu.contains(event.target) || event.target.closest('a')) close();
  });
  menu.addEventListener('focusout', (event) => {
    if (event.relatedTarget && !menu.contains(event.relatedTarget)) close();
  });
  matchMedia('(min-width: 70rem)').addEventListener('change', close);
})();
