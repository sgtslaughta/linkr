/**
 * The "Save to Linkr" bookmarklet. It runs on the visited page, reads only its address, title,
 * description, preview image and icon, and opens Linkr with them in the URL hash (never sent to a
 * server). It changes nothing on the page. Images must be http(s); title and description are capped
 * to the route's limits so the URL stays short. Linkr still treats every value as untrusted (app/route.ts).
 *
 * A blank tab opens synchronously inside the click (so pop-up blockers allow it), its opener is cut, and
 * it is pointed at Linkr once the icon resolves. If the tab was blocked or closed, the page itself navigates.
 *
 * Icon (airgap-safe): the page's icon (link rel~=icon, else /favicon.ico) is loaded with CORS, drawn to a
 * 64px canvas and sent as a PNG data: URL, so Linkr never has to fetch it. A tainted canvas, a failed load,
 * a capture over ~8 KB or a load slower than 1s sends the icon's URL instead; no http(s) icon sends none.
 */
const CODE = `(()=>{const d=document,m=n=>d.querySelector(\`meta[name="\${n}"],meta[property="\${n}"]\`)?.content||'',a=h=>{try{const v=h?new URL(h,location.href).href:'';return/^https?:/.test(v)?v:''}catch(e){return''}},h=a(d.querySelector('link[rel~="icon"]')?.getAttribute('href'))||a('/favicon.ico'),w=window.open('','_blank');let s=0;const o=i=>{if(s++)return;const p=new URLSearchParams({url:location.href,title:d.title.slice(0,300),desc:(m('description')||m('og:description')).slice(0,1000),preview:a(m('og:image')),icon:i}),u=APP+'#/add?'+p;w&&!w.closed?(w.opener=null,w.location.href=u):location.href=u};if(!h)return o('');const g=new Image;g.crossOrigin='anonymous';g.onload=()=>{try{const c=d.createElement('canvas');c.width=c.height=64;c.getContext('2d').drawImage(g,0,0,64,64);const v=c.toDataURL('image/png');o(v.length<1e4?v:h)}catch(e){o(h)}};g.onerror=()=>o(h);setTimeout(()=>o(h),1e3);g.src=h})()`

/** `javascript:` URL for `appUrl` (the app's origin + path). The URL is embedded as a JSON string. */
export function bookmarkletSource(appUrl: string): string {
  return 'javascript:' + encodeURIComponent(CODE.replace('APP', () => JSON.stringify(appUrl)))
}

/** This Linkr's own address, without search or hash. */
export const appUrl = () => location.origin + location.pathname

/** The plain "Linkr" bookmark: the app's own address (base path, no search or hash). Browsers show Linkr's favicon for it. */
export function homeUrl(): string {
  const u = new URL(import.meta.env.BASE_URL, location.href)
  u.search = u.hash = ''
  return u.href
}
