export interface SearchResult {
  url: string;
  attribution: string;
}

export async function search(query: string, opts?: { orientation?: string }): Promise<SearchResult[]> {
  const key = process.env.UNSPLASH_ACCESS_KEY;
  if (!key) throw new Error("UNSPLASH_ACCESS_KEY not set");

  const params = new URLSearchParams({
    query,
    per_page: "5",
    orientation: opts?.orientation ?? "portrait",
  });

  const res = await fetch(`https://api.unsplash.com/search/photos?${params}`, {
    headers: { Authorization: `Client-ID ${key}` },
  });
  if (!res.ok) throw new Error(`Unsplash: ${res.status} ${res.statusText}`);

  const data = await res.json() as {
    results: Array<{
      urls: { regular: string };
      user: { name: string; links: { html: string } };
    }>;
  };

  return data.results.map((r) => ({
    url: r.urls.regular,
    attribution: `Photo by ${r.user.name} on Unsplash`,
  }));
}
