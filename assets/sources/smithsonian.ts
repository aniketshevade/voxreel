export interface SearchResult {
  url: string;
  attribution: string;
}

export async function search(query: string): Promise<SearchResult[]> {
  const params = new URLSearchParams({
    q: query,
    rows: "5",
    "online_media_type": "Images",
  });

  const apiKey = process.env.SMITHSONIAN_API_KEY;
  if (apiKey) params.set("api_key", apiKey);

  const res = await fetch(`https://api.si.edu/openaccess/api/v1.0/search?${params}`);
  if (!res.ok) throw new Error(`Smithsonian: ${res.status} ${res.statusText}`);

  const data = await res.json() as {
    response?: {
      rows?: Array<{
        title?: string;
        content?: {
          descriptiveNonRepeating?: {
            online_media?: {
              media?: Array<{ content?: string; type?: string }>;
            };
          };
        };
      }>;
    };
  };

  const rows = data.response?.rows ?? [];
  const results: SearchResult[] = [];

  for (const row of rows) {
    const media = row.content?.descriptiveNonRepeating?.online_media?.media;
    const img = media?.find((m) => m.type === "Images" || m.content?.match(/\.(jpg|jpeg|png)/i));
    if (img?.content) {
      results.push({
        url: img.content,
        attribution: `${row.title ?? "Untitled"} — Smithsonian Open Access`,
      });
    }
  }

  return results;
}
