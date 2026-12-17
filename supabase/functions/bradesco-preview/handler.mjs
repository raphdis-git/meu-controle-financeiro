import { parseBradesco, InputError } from './bradesco.mjs';
const respond = (status, body) => new Response(JSON.stringify(body), {
  status, headers: {'Content-Type':'application/json; charset=utf-8', 'Cache-Control':'no-store'},
});
const normalizeSender = s => s.trim().normalize('NFC').toLowerCase();
async function equal(a, b) {
  const enc = new TextEncoder();
  const [x,y] = await Promise.all([a,b].map(s => crypto.subtle.digest('SHA-256', enc.encode(s))));
  const u = new Uint8Array(x), v = new Uint8Array(y);
  let diff = 0;
  for (let i=0;i<u.length;i++) diff |= u[i]^v[i];
  return diff === 0;
}
export function previewHandler(config) {
  return async (req) => {
    if (req.method !== 'POST') return respond(405, {error:'method_not_allowed'});
    if (typeof config.token !== 'string' || config.token.length < 32 ||
        !config.sender?.trim() || !/^\d{4}$/.test(config.cardLast4 ?? ''))
      return respond(503, {error:'preview_not_configured'});
    const supplied = req.headers.get('x-integration-token') ?? '';
    if (!supplied || supplied.length > 256 || !(await equal(supplied, config.token)))
      return respond(401, {error:'unauthorized'});
    if (!req.headers.get('content-type')?.toLowerCase().startsWith('application/json'))
      return respond(415, {error:'json_required'});
    let data;
    try {
      const reader = req.body?.getReader();
      if (!reader) return respond(400, {error:'invalid_json'});
      let size=0; const chunks=[];
      while (true) {
        const {done,value} = await reader.read();
        if (done) break;
        size += value.length;
        if (size > 8192) { await reader.cancel(); return respond(413,{error:'body_too_large'}); }
        chunks.push(value);
      }
      const all = new Uint8Array(size); let offset=0;
      for (const c of chunks){ all.set(c,offset); offset+=c.length; }
      data = JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(all));
    } catch { return respond(400,{error:'invalid_json'}); }
    if (!data || typeof data !== 'object' || Array.isArray(data) ||
        typeof data.sender !== 'string' || typeof data.eventId !== 'string' ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(data.eventId))
      return respond(400,{error:'invalid_event'});
    if (normalizeSender(data.sender) !== normalizeSender(config.sender))
      return respond(403,{error:'sender_not_allowed'});
    let purchase;
    try { purchase=parseBradesco(data.message); }
    catch(e){ if(e instanceof InputError) return respond(422,{error:e.message}); throw e; }
    if (purchase.cardLast4 !== config.cardLast4) return respond(403,{error:'card_not_allowed'});
    // This is a dry run: the event key is returned, never persisted.
    // Production must enforce uniqueness in the same transaction as the financial write.
    return respond(200,{mode:'preview', persisted:false, eventId:data.eventId, purchase});
  };
}
