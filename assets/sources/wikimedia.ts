export interface SearchResult {
  url: string;
  attribution: string;
}

export async function search(query: string): Promise<SearchResult[]> {
  const params = new URLSearchParams({
    action: "query",
    generator: "search",
    gsrsearch: `${query} filetype:bitmap`,
    gsrnamespace: "6",
    gsrlimit: "5",
    prop: "imageinfo",
    iiprop: "url|extmetadata",
    iiurlwidth: "1080",
    format: "json",
    origin: "*",
  });

  const res = await fetch(`https://commons.wikimedia.org/w/api.php?${params}`);
  if (!res.ok) throw new Error(`Wikimedia: ${res.status} ${res.statusText}`);

  const data = await res.json() as {
    query?: {
      pages?: Record<string, {
        imageinfo?: Array<{
          thumburl?: string;
          url: string;
          extmetadata?: { Artist?: { value: string }; LicenseShortName?: { value: string } };
        }>;
      }>;
    };
  };

  const pages = data.query?.pages;
  if (!pages) return [];

  return Object.values(pages)
    .filter((p) => p.imageinfo?.[0])
    .map((p) => {
      const info = p.imageinfo![0];
      const artist = info.extmetadata?.Artist?.value?.replace(/<[^>]+>/g, "") ?? "Unknown";
      const license = info.extmetadata?.LicenseShortName?.value ?? "Public domain";
      return {
        url: info.thumburl ?? info.url,
        attribution: `${artist} (${license}) via Wikimedia Commons`,
      };
    });
}
