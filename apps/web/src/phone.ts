/* Phone kit for the Growth Room: save to the home screen, and alerts when a decision is waiting.
   Alerts use Web Push with no payload, through the studio edge Worker when one is configured
   (data-edge on <html> or ?edge=). Without an edge, the page says so and shows a sample alert only. */
import { useEffect, useRef, useState } from 'react';

type AlertState = 'off' | 'on' | 'sample' | 'blocked' | 'unsupported';
interface InstallPrompt extends Event { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }

const params = new URLSearchParams(location.search);
export const EDGE = (document.documentElement.dataset.edge || params.get('edge') || '').replace(/\/$/, '');

const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isStandalone = () => matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

const keyBytes = (b64: string) => {
  const s = atob((b64 + '='.repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
};

export function usePhoneKit({ tenantId, flash }: { tenantId: string; flash: (msg: string) => void }) {
  const promptRef = useRef<InstallPrompt | null>(null);
  const [canInstall, setCanInstall] = useState(false);
  const [installed, setInstalled] = useState(() => isStandalone());
  const [alerts, setAlerts] = useState<AlertState>(() => {
    if (!('Notification' in window) || !('serviceWorker' in navigator)) return 'unsupported';
    if (Notification.permission === 'denied') return 'blocked';
    try { return (localStorage.getItem('pw-gr-alerts') as AlertState) || 'off'; } catch { return 'off'; }
  });
  const [reg, setReg] = useState<ServiceWorkerRegistration | null>(null);

  useEffect(() => {
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
      navigator.serviceWorker.register('./sw.js').then(setReg).catch(() => { /* offline shell is optional */ });
    }
    const onPrompt = (e: Event) => { e.preventDefault(); promptRef.current = e as InstallPrompt; setCanInstall(true); };
    const onInstalled = () => { setInstalled(true); setCanInstall(false); };
    addEventListener('beforeinstallprompt', onPrompt);
    addEventListener('appinstalled', onInstalled);
    return () => { removeEventListener('beforeinstallprompt', onPrompt); removeEventListener('appinstalled', onInstalled); };
  }, []);

  const remember = (s: AlertState) => { setAlerts(s); try { localStorage.setItem('pw-gr-alerts', s); } catch { /* ignore */ } };

  const install = async () => {
    if (promptRef.current) {
      await promptRef.current.prompt();
      const { outcome } = await promptRef.current.userChoice;
      promptRef.current = null;
      setCanInstall(false);
      if (outcome === 'accepted') flash('Added. Open the Growth Room from your home screen like any app.');
      return;
    }
    flash(isIos()
      ? 'On iPhone: tap the Share button in Safari, then "Add to Home Screen".'
      : 'Use your browser menu and choose "Install app" or "Add to Home screen".');
  };

  const ready = async () => reg || (await navigator.serviceWorker.getRegistration('./')) || null;

  const turnOn = async () => {
    if (alerts === 'unsupported') { flash('This browser cannot show alerts. Try Chrome, Edge, Firefox or Safari.'); return; }
    if (isIos() && !isStandalone()) { flash('On iPhone, add the Growth Room to your home screen first, then turn alerts on from there.'); return; }
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') { setAlerts(permission === 'denied' ? 'blocked' : 'off'); flash('Alerts stay off. You can change this in your browser settings.'); return; }
    const sw = await ready();
    if (EDGE && sw) {
      try {
        const keyRes = await fetch(`${EDGE}/api/push/key`, { credentials: 'omit' });
        const { publicKey } = await keyRes.json();
        if (!keyRes.ok || !publicKey) throw new Error('not configured');
        const sub = await sw.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) });
        const res = await fetch(`${EDGE}/api/push/subscribe`, { method: 'POST', credentials: 'omit', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tenantId, subscription: sub.toJSON() }) });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        remember('on');
        flash('Alerts are on. Your phone buzzes when a decision is waiting, and only then.');
        return;
      } catch {
        flash('Alerts could not be connected right now. Nothing was saved; try again later.');
        return;
      }
    }
    remember('sample');
    sw?.showNotification('Sample alert: 2 decisions are waiting', { body: 'This is what an alert looks like. This preview is not connected, so no real alerts are sent.', tag: 'decision', icon: 'icons/icon-192.png', data: { url: './#decide' } });
    flash('Sample shown. Real alerts start once your account is connected.');
  };

  const turnOff = async () => {
    const sw = await ready();
    const sub = await sw?.pushManager.getSubscription();
    if (sub) {
      if (EDGE) fetch(`${EDGE}/api/push/unsubscribe`, { method: 'POST', credentials: 'omit', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ endpoint: sub.endpoint }) }).catch(() => {});
      await sub.unsubscribe().catch(() => {});
    }
    remember('off');
    flash('Alerts are off.');
  };

  return { canInstall, installed, ios: isIos(), install, alerts, toggleAlerts: () => (alerts === 'on' || alerts === 'sample' ? turnOff() : turnOn()) };
}
