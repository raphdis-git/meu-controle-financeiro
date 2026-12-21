const respond = (status, body) => new Response(JSON.stringify(body), {
  status, headers: {'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'}
});
async function equal(a,b) {
  const enc = new TextEncoder();
  const [x,y] = await Promise.all([a,b].map(s=>crypto.subtle.digest('SHA-256',enc.encode(s))));
  const u=new Uint8Array(x),v=new Uint8Array(y);
  let diff=0; for(let i=0;i<u.length;i++) diff|=u[i]^v[i];
  return diff===0;
}
export function walletPreviewHandler(token) {
  return async req => {
    if(req.method!=='POST') return respond(405,{error:'method_not_allowed'});
    if(typeof token!=='string'||token.length<32) return respond(503,{error:'preview_not_configured'});
    const supplied=req.headers.get('x-integration-token')??'';
    if(!supplied||supplied.length>256||!(await equal(supplied,token))) return respond(401,{error:'unauthorized'});
    if(!req.headers.get('content-type')?.toLowerCase().startsWith('application/json')) return respond(415,{error:'json_required'});
    let data;
    try {
      const reader=req.body?.getReader();
      if(!reader) return respond(400,{error:'invalid_json'});
      let size=0; const chunks=[];
      while(true) {
        const {done,value}=await reader.read();
        if(done) break;
        size+=value.length;
        if(size>4096) {await reader.cancel();return respond(413,{error:'body_too_large'});}
        chunks.push(value);
      }
      const all=new Uint8Array(size); let offset=0;
      for(const c of chunks){all.set(c,offset);offset+=c.length;}
      data=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(all));
    } catch {return respond(400,{error:'invalid_json'});}
    if(!data||typeof data!=='object'||Array.isArray(data)) return respond(400,{error:'invalid_event'});
    const {merchant,amount}=data;
    if(typeof merchant!=='string'||!merchant.trim()||merchant.length>300||
      !((typeof amount==='number'&&Number.isFinite(amount)&&amount>0)||
      (typeof amount==='string'&&amount.trim()&&amount.length<=100&&/\d/.test(amount))))
      return respond(422,{error:'missing_or_invalid_wallet_fields'});
    // Capture only; amount localization, approval, installments and duplicate matching are not inferred.
    // No DB client, no purchase write, no logging of the payload.
    return respond(200,{mode:'preview',source:'apple_wallet',persisted:false,
      receivedAt:new Date().toISOString(),merchant:merchant.trim(),amount,
      status:'unverified',installmentCount:null});
  };
}
