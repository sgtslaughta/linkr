/**
 * The "Save to Linkr" bookmarklet. It runs on the visited page, reads only its address, title,
 * description, preview image and icon, and opens Linkr with them in the URL hash (never sent to a
 * server). It changes nothing on the page. Linkr treats every value as untrusted (see app/route.ts).
 */
const CODE = `(()=>{const d=document,m=n=>d.querySelector(\`meta[name="\${n}"],meta[property="\${n}"]\`)?.content||'',a=h=>{try{return h?new URL(h,location.href).href:''}catch(e){return''}},p=new URLSearchParams({url:location.href,title:d.title,desc:m('description')||m('og:description'),preview:a(m('og:image')),icon:a(d.querySelector('link[rel~="icon"]')?.getAttribute('href'))}),u=APP+'#/add?'+p;window.open(u,'_blank')||(location.href=u)})()`

/** `javascript:` URL for `appUrl` (the app's origin + path). The URL is embedded as a JSON string. */
export function bookmarkletSource(appUrl: string): string {
  return 'javascript:' + encodeURIComponent(CODE.replace('APP', () => JSON.stringify(appUrl)))
}

/** This Linkr's own address, without search or hash. */
export const appUrl = () => location.origin + location.pathname
