// Switching the interface language from anywhere (home, settings, incoming links).
import { setLang, hasLang } from './i18n.js';
import { store } from './store.js';
import { rerender } from './nav.js';

export async function changeLang(code) {
  if (!hasLang(code)) return;
  store.set('lang', code);
  await setLang(code);
  rerender();
}
// A first visit through a friend's link: show the interface in the language of that link.
export async function adoptLang(code) {
  if (!hasLang(code) || store.settings().lang) return;
  store.set('lang', code);
  await setLang(code);
}
