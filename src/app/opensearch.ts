const ESC: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }

/** OpenSearch description so browsers offer Linkr as a search engine (`<site>?go=<terms>`). */
export function opensearchXml(siteUrl: string): string {
  const site = siteUrl.replace(/[&<>"']/g, (c) => ESC[c])
  return `<?xml version="1.0" encoding="UTF-8"?>
<OpenSearchDescription xmlns="http://a9.com/-/spec/opensearch/1.1/">
  <ShortName>Linkr</ShortName>
  <Description>Open a Linkr go-link</Description>
  <InputEncoding>UTF-8</InputEncoding>
  <Url type="text/html" method="get" template="${site}?go={searchTerms}"/>
</OpenSearchDescription>
`
}
