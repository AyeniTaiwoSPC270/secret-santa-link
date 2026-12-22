// Fixed texts: names of people and groups never go into a share address.
export const JOIN_TEXT = "Secret Santa time! Open the link and add your name. We'll draw when everyone's in:";
export const DRAWN_TEXT = 'Names are drawn! Open the link to see who you are buying a gift for:';

const enc = encodeURIComponent;
export const whatsappUrl = (text: string, url: string): string => `https://wa.me/?text=${enc(`${text} ${url}`)}`;
export const telegramUrl = (text: string, url: string): string => `https://t.me/share/url?url=${enc(url)}&text=${enc(text)}`;
export const xUrl = (text: string, url: string): string => `https://twitter.com/intent/tweet?text=${enc(text)}&url=${enc(url)}`;

export const canShare = (): boolean => typeof navigator !== 'undefined' && typeof navigator.share === 'function';
export async function shareNative(text: string, url: string): Promise<void> {
  try { await navigator.share({ title: 'Secret Santa Link', text, url }); } catch { /* closed the share sheet */ }
}

export async function copyText(s: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(s);
    return true;
  } catch {
    return false;
  }
}
