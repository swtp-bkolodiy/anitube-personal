import { SITE_ORIGIN, USER_AGENT } from './constants';
import {
  animeListPageUrl,
  normalizeAnimeUrl,
  parseAnimePage,
  parseCatalogResults,
  parseMaxListPage,
  parseSearchResults,
} from './parser';
import type { CatalogEntry, ParsedAnime, SearchResult } from '../db/types';

async function fetchText(url: string): Promise<string> {
  const response = await fetch(url, {
    headers: {
      'User-Agent': USER_AGENT,
      Accept: 'text/html,application/xhtml+xml',
      'Accept-Language': 'uk-UA,uk;q=0.9,en;q=0.8',
    },
  });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status} for ${url}`);
  }
  return await response.text();
}

export async function fetchAnimeMetadata(url: string): Promise<ParsedAnime> {
  const normalized = normalizeAnimeUrl(url);
  const html = await fetchText(normalized);
  return parseAnimePage(html, normalized);
}

export async function searchAnime(query: string): Promise<SearchResult[]> {
  const q = query.trim();
  if (!q) return [];
  const url = `${SITE_ORIGIN}/index.php?do=search&subaction=search&from_page=0&story=${encodeURIComponent(q)}`;
  const html = await fetchText(url);
  return parseSearchResults(html);
}

export async function fetchCatalogPage(page: number): Promise<{
  entries: CatalogEntry[];
  maxPage: number;
  html: string;
}> {
  const url = animeListPageUrl(page);
  const html = await fetchText(url);
  return {
    entries: parseCatalogResults(html),
    maxPage: parseMaxListPage(html),
    html,
  };
}