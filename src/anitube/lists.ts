import { SITE_ORIGIN } from './constants';
import { parseSearchResults } from './parser';
import type { SearchResult, TitleStatus } from '../db/types';

/** AniTube mylists path segment → app status */
export const LIST_DEFS = [
  { path: 'watch', status: 'watching' as TitleStatus, label: 'Переглядаю' },
  { path: 'will', status: 'planned' as TitleStatus, label: 'Заплановано' },
  { path: 'seen', status: 'completed' as TitleStatus, label: 'Переглянуто' },
  { path: 'poned', status: 'on_hold' as TitleStatus, label: 'Відкладено' },
  { path: 'aband', status: 'dropped' as TitleStatus, label: 'Покинуто' },
] as const;

export const STATUS_LABELS: Record<TitleStatus, string> = {
  watching: 'Переглядаю',
  planned: 'Заплановано',
  completed: 'Переглянуто',
  on_hold: 'Відкладено',
  dropped: 'Покинуто',
  // legacy
  ongoing: 'Переглядаю',
  finished: 'Переглянуто',
};

export function listPageUrl(username: string, path: string, page: number): string {
  const user = encodeURIComponent(username.trim());
  if (path === 'favorites') {
    return page <= 1
      ? `${SITE_ORIGIN}/favorites/`
      : `${SITE_ORIGIN}/favorites/page/${page}/`;
  }
  return page <= 1
    ? `${SITE_ORIGIN}/mylists/${user}/${path}/`
    : `${SITE_ORIGIN}/mylists/${user}/${path}/page/${page}/`;
}

export function parseListPage(html: string): SearchResult[] {
  return parseSearchResults(html);
}

export function hasNextListPage(html: string, currentPage: number): boolean {
  if (/navigation/i.test(html) && new RegExp(`page/${currentPage + 1}`, 'i').test(html)) {
    return true;
  }
  // Ukrainian/Russian next markers often link to next page
  return /class="navigation"[\s\S]{0,800}page\/\d+/i.test(html)
    && new RegExp(`/${currentPage + 1}(/|"|\\?)`).test(html);
}

/** MyLists cookie/JS payload: "123/3|456/2" */
export function parseMyListsPayload(raw: string): Array<{ newsId: string; status: TitleStatus }> {
  const mapStatus = (code: string): TitleStatus | null => {
    switch (code) {
      case '2':
        return 'planned';
      case '3':
        return 'watching';
      case '4':
        return 'completed';
      case '5':
        return 'on_hold';
      case '6':
        return 'dropped';
      default:
        return null;
    }
  };

  const out: Array<{ newsId: string; status: TitleStatus }> = [];
  for (const item of raw.split('|')) {
    if (!item.trim()) continue;
    const [id, code] = item.split('/');
    const status = mapStatus(code);
    if (id && status) out.push({ newsId: id, status });
  }
  return out;
}

export function extractUsernameFromHtml(html: string): string | null {
  const profile = html.match(/href="https?:\/\/anitube\.in\.ua\/user\/([^"/]+)\/?"/i)
    ?? html.match(/href="\/user\/([^"/]+)\/?"/i);
  if (profile?.[1] && profile[1] !== '1') return decodeURIComponent(profile[1]);

  const alt = html.match(/class="log_links"[\s\S]{0,400}<a[^>]+href="[^"]*\/user\/([^"/]+)/i);
  if (alt?.[1]) return decodeURIComponent(alt[1]);

  return null;
}

export function isLoggedInHtml(html: string): boolean {
  return /logout|вийти|action=logout|do=logout/i.test(html)
    || /\/user\/[^"']+/i.test(html) && !/Авторизація на сайті/i.test(html);
}