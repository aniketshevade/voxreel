export interface SearchResult {
  url: string;
  attribution: string;
}

export async function search(query: string, opts?: { orientation?: string }): Promise<SearchResult[]> {
  const key = process.env.PEXELS_API_KEY;
  if (!key) throw new Error("PEXELS_API_KEY not set");

  const params = new URLSearchParams({
    query,
    per_page: "5",
    orientation: opts?.orientation ?? "portrait",
  });

  const res = await fetch(`https://api.pexels.com/v1/search?${params}`, {
    headers: { Authorization: key },
  });
  if (!res.ok) throw new Error(`Pexels: ${res.status} ${res.statusText}`);

  const data = await res.json() as {
    photos: Array<{
      src: { large2x: string };
      photographer: string;
    }>;
  };

  return data.photos.map((p) => ({
    url: p.src.large2x,
    attribution: `Photo by ${p.photographer} on Pexels`,
  }));
}
