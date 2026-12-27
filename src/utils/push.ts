import { api } from '../components/Connect/api';

export const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const registration = async () => (pushSupported() ? navigator.serviceWorker.getRegistration() : undefined);
export const currentPush = async () => (await registration())?.pushManager.getSubscription() ?? null;

export async function turnOnPush() {
  if ((await Notification.requestPermission()) !== 'granted') throw new Error('Notifications are blocked. Allow them for this site in your browser settings.');
  const reg = await registration();
  if (!reg) throw new Error('Notifications work after the app is installed on its website, not in development mode.');
  const { key } = await api<{ key: string }>('push/key');
  const bytes = Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  let sub: PushSubscription;
  try { sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes }); }
  catch { throw new Error('This browser could not turn on notifications. Try Chrome, Edge, Firefox or Safari.'); }
  try { await api('push', 'POST', { address: sub.endpoint }); }
  catch (e) { await sub.unsubscribe(); throw e; }
}

export async function turnOffPush() {
  const sub = await currentPush();
  if (!sub) return;
  await api('push/remove', 'POST', { address: sub.endpoint });
  await sub.unsubscribe();
}
