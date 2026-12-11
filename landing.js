/* Remember only the public entry path within this tab. Discard query strings and private links. */
(() => {
  if (navigator.globalPrivacyControl) return;
  const key = 'pimento.publicEntry';
  const canonical = document.querySelector('link[rel="canonical"]');
  if (!canonical) return;
  const path = new URL(canonical.href).pathname;
  try {
    const external = document.referrer && new URL(document.referrer).origin !== location.origin;
    if (external || !sessionStorage.getItem(key)) sessionStorage.setItem(key, path);
    window.pimentoLandingPage = sessionStorage.getItem(key);
  } catch {
    window.pimentoLandingPage = path;
  }
})();
