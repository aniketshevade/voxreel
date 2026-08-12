export interface SearchResult {
  url: string;
  attribution: string;
}

export async function search(query: string): Promise<SearchResult[]> {
  const params = new URLSearchParams({ query, limit: "5" });
  const res = await fetch(`https://api.iconify.design/search?${params}`);
  if (!res.ok) throw new Error(`Iconify: ${res.status} ${res.statusText}`);

  const data = await res.json() as { icons?: string[] };
  if (!data.icons?.length) return [];

  return data.icons.slice(0, 5).map((icon) => {
    const [prefix, name] = icon.split(":");
    return {
      url: `https://api.iconify.design/${prefix}/${name}.svg`,
      attribution: `${prefix}:${name} via Iconify`,
    };
  });
}
