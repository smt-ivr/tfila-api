// כניסה ישירה מהאזור האישי של SMT (smti.uk/my). האזור האישי חותם על אישור לדקה אחת עבור מערכת אחת,
// וכאן בודקים את החתימה עם המפתח הציבורי. מחזיר תשובה באותו מבנה של Google, או null אם זה לא אישור תקף.
const KEY = { kty: 'EC', crv: 'P-256', x: 'cS8LCPNtIqGvd9TpKCvfmXg3ez-x-iOaVzT5OICSp7s', y: 'ksaXK2gLxWAKei11jy9vH6ach5VFfkKWcp8sYiZEcE0' };
const bytes = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

export async function smtPass(credential, project, clientId) {
  const m = /^smt\.([\w-]+)\.([\w-]+)$/.exec(String(credential || ''));
  if (!m) return null;
  try {
    const key = await crypto.subtle.importKey('jwk', KEY, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
    if (!await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, bytes(m[2]), new TextEncoder().encode(m[1]))) return null;
    const p = JSON.parse(new TextDecoder().decode(bytes(m[1])));
    if (p.to !== project || !p.email || !(p.exp * 1000 > Date.now())) return null;
    return { smt: true, email: p.email, email_verified: 'true', name: p.name || '', owner: p.owner === true, aud: clientId, iss: 'accounts.google.com', exp: p.exp };
  } catch (e) { return null; }
}

// למערכת הזו יש סיסמה אחת, שנשלחת בכל בקשה. במקום הסיסמה, מי שנכנס מהאזור האישי מקבל מפתח זמני ל-30 יום
// שנחתם בעזרתה. החלפת הסיסמה מבטלת את כל המפתחות.
const enc = new TextEncoder();
const signer = (password) => crypto.subtle.importKey('raw', enc.encode(`tfila-smt-session:${password}`), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);

export async function makeSession(password) {
  const exp = Math.floor(Date.now() / 1000) + 30 * 86400;
  const sig = await crypto.subtle.sign('HMAC', await signer(password), enc.encode(String(exp)));
  return `smts.${exp}.${btoa(String.fromCharCode(...new Uint8Array(sig))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`;
}

export async function isSession(value, password) {
  const m = /^smts\.(\d+)\.([\w-]+)$/.exec(String(value || ''));
  if (!m || !password || !(Number(m[1]) * 1000 > Date.now())) return false;
  try { return await crypto.subtle.verify('HMAC', await signer(password), bytes(m[2]), enc.encode(m[1])); } catch (e) { return false; }
}
