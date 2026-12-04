const crypto = require('node:crypto');
function createInstallSupport(env) {
  const code = env.CLASS_CODE || '';
  const token = crypto.createHmac('sha256', env.AUTH_SESSION_SECRET || code || 'no-class')
    .update('tact-install-manifest-v1:' + code).digest('hex');
  function equal(a,b) { const x=crypto.createHash('sha256').update(a).digest(); const y=crypto.createHash('sha256').update(b).digest(); return crypto.timingSafeEqual(x,y); }
  return function handle(req,res,url) {
    if (url.pathname === '/api/install/prepare' && req.method === 'POST') {
      const origin = env.PUBLIC_ORIGIN || env.RENDER_EXTERNAL_URL;
      const expected = origin ? new URL(origin).origin : 'http://' + req.headers.host;
      if (req.headers.origin !== expected || (code && !equal(String(req.headers['x-class-code'] || ''), code))) {
        res.writeHead(403, {'Content-Type':'application/json','Cache-Control':'no-store'}); res.end('{"error":"Please reopen the full classroom link."}'); return true;
      }
      const secure = env.NODE_ENV === 'production' || expected.startsWith('https:');
      res.writeHead(200, {'Content-Type':'application/json','Cache-Control':'no-store',
        'Set-Cookie':'tact_install=' + token + '; Path=/manifest.webmanifest; Max-Age=600; HttpOnly; SameSite=Strict' + (secure ? '; Secure' : '')});
      res.end('{"ready":true}'); return true;
    }
    if (url.pathname === '/manifest.webmanifest' && ['GET','HEAD'].includes(req.method)) {
      const cookie = String(req.headers.cookie || '').split(';').map(x=>x.trim()).find(x=>x.startsWith('tact_install='));
      const authorized = !code || !!cookie && equal(cookie.slice(13),token);
      // A later manifest refresh without the short-lived cookie must not replace
      // an installed app's valid launch link with an unauthorised generic URL.
      if(url.searchParams.has('prepared')&&!authorized){res.writeHead(403,{'Cache-Control':'no-store'});res.end();return true;}
      const manifest = {id:'/',name:'言宜 Tact',short_name:'言宜',lang:'zh-CN',description:'中文情境练习 · Chinese conversation practice',
        start_url:authorized && code ? '/#join=' + encodeURIComponent(code) : '/',scope:'/',display:'standalone',
        background_color:'#ffffff',theme_color:'#278675',icons:[192,512].map(size=>({src:'/assets/app/icon-'+size+'.png',sizes:size+'x'+size,type:'image/png',purpose:'any maskable'}))};
      res.writeHead(200, {'Content-Type':'application/manifest+json; charset=utf-8','Cache-Control':'private, no-store','Vary':'Cookie','X-Content-Type-Options':'nosniff'});
      res.end(req.method==='HEAD' ? '' : JSON.stringify(manifest)); return true;
    }
    return false;
  };
}
module.exports={createInstallSupport};
