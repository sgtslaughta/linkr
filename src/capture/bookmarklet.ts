/**
 * The "Save to Linkr" bookmarklet. It runs on the visited page, reads only its address, title,
 * description, preview image and icon, and opens Linkr with them in the URL hash (never sent to a
 * server). It changes nothing on the page. Images must be http(s); title and description are capped
 * to the route's limits so the URL stays short. Linkr still treats every value as untrusted (app/route.ts).
 */
const CODE = `(()=>{const d=document,m=n=>d.querySelector(\`meta[name="\${n}"],meta[property="\${n}"]\`)?.content||'',a=h=>{try{const v=h?new URL(h,location.href).href:'';return/^https?:/.test(v)?v:''}catch(e){return''}},p=new URLSearchParams({url:location.href,title:d.title.slice(0,300),desc:(m('description')||m('og:description')).slice(0,1000),preview:a(m('og:image')),icon:a(d.querySelector('link[rel~="icon"]')?.getAttribute('href'))}),u=APP+'#/add?'+p;window.open(u,'_blank')||(location.href=u)})()`

/** `javascript:` URL for `appUrl` (the app's origin + path). The URL is embedded as a JSON string. */
export function bookmarkletSource(appUrl: string): string {
  return 'javascript:' + encodeURIComponent(CODE.replace('APP', () => JSON.stringify(appUrl)))
}

/** This Linkr's own address, without search or hash. */
export const appUrl = () => location.origin + location.pathname
