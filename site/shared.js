// Talks to the shared desk (server/). Without one, for example on a plain static host, everything else still works and answers come by WhatsApp.
const get = k => { try { return localStorage.getItem(k) || ''; } catch { return ''; } }, put = (k, v) => { try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k); } catch { } };
export const deskKey = { get: () => get('pp-desk'), set: v => put('pp-desk', v) };
export async function call(method, path, body, key) {
  let r; try { r = await fetch('api/' + path, { method, headers: { ...(key ? { authorization: 'Bearer ' + key } : {}) }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(8000) }); } catch { return { status: 0 }; }
  let d = {}; try { d = await r.json(); } catch { return { status: r.ok ? 0 : r.status, plain: true }; } return { status: r.status, ...d };
}
// true: there is one. false: this host has none. null: it is not answering.
export const available = () => crypto.subtle ? call('GET', 'health').then(r => r.ok === true ? true : r.status === 0 && !r.plain || r.status >= 500 ? null : false) : Promise.resolve(false);
export const sha = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map(b => b.toString(16).padStart(2, '0')).join('');
// A donor is known by phone and by email. A bare name cannot match people between rescuers, so it is mixed with the desk's key and works only for this desk.
export async function donorKeys(p, key) {
  const name = await sha(`n:${key}:${p.name.toLowerCase()}`), own = await Promise.all([...new Set([p.phone, ...(p.phones || [])])].filter(Boolean).slice(0, 4).map(v => 'p:' + v).concat([...new Set([p.email, ...(p.emails || [])])].filter(Boolean).slice(0, 4).map(v => 'e:' + v)).map(sha)); return own.length ? { donors: own, also: [name] } : { donors: [name], also: [] };
}
export const whoOf = async (p, key) => (await sha(`w:${key}:${p.id}`)).slice(0, 20); // lets this desk, and nobody else, tell whose card it was
export const freshId = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(15)))).replace(/\+/g, '-').replace(/\//g, '_');
export const sum = v => (+v).toLocaleString('en-MY', { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 });
