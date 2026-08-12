export interface SearchResult {
  url: string;
  attribution: string;
}

export async function search(query: string): Promise<SearchResult[]> {
  const key = process.env.TENOR_API_KEY;
  if (!key) throw new Error("TENOR_API_KEY not set — add a Google API key with Tenor access");

  const params = new URLSearchParams({
    q: query,
    key,
    limit: "5",
    media_filter: "gif",
  });

  const res = await fetch(`https://tenor.googleapis.com/v2/search?${params}`);
  if (!res.ok) throw new Error(`Tenor: ${res.status} ${res.statusText}`);

  const data = await res.json() as {
    results?: Array<{
      media_formats?: { gif?: { url: string } };
      content_description?: string;
    }>;
  };

  return (data.results ?? [])
    .filter((r) => r.media_formats?.gif?.url)
    .map((r) => ({
      url: r.media_formats!.gif!.url,
      attribution: `${r.content_description ?? "GIF"} via Tenor`,
    }));
}
