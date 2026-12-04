import { Asset } from 'expo-asset';
import * as FileSystem from 'expo-file-system/legacy';
import {
  getCatalogMeta,
  importCatalogEntries,
  listAllCatalogEntries,
} from '../db/catalog';
import { getSetting, setSetting } from '../db/database';
import { buildWikiFiles, parseCatalogJsonl } from './wikiExport';

const BUNDLED_VERSION_SETTING = 'bundled_catalog_version';

async function readBundledCatalogJsonl(): Promise<{ text: string; version: string } | null> {
  try {
    // Optional until PC crawl fills assets/catalog.jsonl
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('../../assets/catalog.jsonl');
    const asset = Asset.fromModule(mod);
    await asset.downloadAsync();
    if (!asset.localUri) return null;
    const text = await FileSystem.readAsStringAsync(asset.localUri);
    if (!text.trim()) return null;
    const version = asset.hash ?? String(text.length);
    return { text, version };
  } catch {
    return null;
  }
}

/**
 * Import bundled assets/catalog.jsonl once when DB catalog is empty
 * or when the bundled asset version changes.
 */
export async function ensureBundledCatalogImported(): Promise<{
  imported: boolean;
  count: number;
  reason: string;
}> {
  const meta = await getCatalogMeta();
  const bundled = await readBundledCatalogJsonl();
  if (!bundled) {
    return {
      imported: false,
      count: meta.entry_count,
      reason: 'Немає assets/catalog.jsonl — запустіть node scripts/crawl-catalog.mjs',
    };
  }

  const prevVersion = await getSetting(BUNDLED_VERSION_SETTING);
  if (meta.entry_count > 0 && prevVersion === bundled.version) {
    return { imported: false, count: meta.entry_count, reason: 'Каталог уже імпортовано' };
  }

  const entries = parseCatalogJsonl(bundled.text);
  if (!entries.length) {
    return { imported: false, count: meta.entry_count, reason: 'Порожній catalog.jsonl' };
  }

  const count = await importCatalogEntries(entries, bundled.version);
  await setSetting(BUNDLED_VERSION_SETTING, bundled.version);
  return { imported: true, count, reason: `Імпортовано ${count} тайтлів` };
}

/** Write facet wiki Markdown into documentDirectory/wiki. */
export async function exportWikiToDocuments(): Promise<{
  dir: string;
  files: number;
}> {
  const entries = await listAllCatalogEntries();
  const files = buildWikiFiles(entries);
  const base = FileSystem.documentDirectory;
  if (!base) throw new Error('documentDirectory unavailable');
  const dir = `${base}wiki/`;
  await FileSystem.makeDirectoryAsync(dir, { intermediates: true });

  let n = 0;
  for (const [rel, content] of Object.entries(files)) {
    const path = `${dir}${rel}`;
    const parent = path.slice(0, path.lastIndexOf('/') + 1);
    await FileSystem.makeDirectoryAsync(parent, { intermediates: true });
    await FileSystem.writeAsStringAsync(path, content);
    n += 1;
  }
  return { dir, files: n };
}
