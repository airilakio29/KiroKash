/**
 * Chain-restaurant promotion sources for the Explore deal crawler.
 *
 * Rules for adding a source:
 * - Only public promotion pages from the brand's own website.
 * - robots.txt must allow the paths (checked on every run by politeFetch).
 * - No logins, no APIs the site has not published, no delivery/aggregator apps
 *   (Grab, foodpanda, ShopeeFood, Fave forbid scraping in their terms).
 * - Sites that block bots (HTTP 403, e.g. McDonald's MY, Domino's MY,
 *   Starbucks MY as of Nov 2026) are left out on purpose.
 *
 * Each adapter returns raw deals; normalizeDeal() turns them into the shape the
 * app uses.
 */

import { htmlToText, truncate, getMetaContent, absoluteUrl, decodeEntities } from './htmlText.js';
import { parseValidity, detectDiscount } from './dealParsing.js';

const MAX_DETAIL_PAGES = 12;

export function normalizeDeal(raw, source, now = new Date()) {
  const fullText = `${raw.title}\n${raw.text || ''}`;
  const { startDate, expiryDate } = parseValidity(fullText, now);
  const { discountType, discountValue } = detectDiscount(raw.title, raw.text || '');
  return {
    id: `deal-${source.id}-${raw.externalId}`,
    source: 'crawler',
    sourceId: source.id,
    sourceName: `${source.brand} website`,
    sourceUrl: raw.url,
    brand: source.brand,
    brandKeys: source.brandKeys,
    scope: 'chain',
    title: truncate(decodeEntities(raw.title), 120),
    description: truncate(raw.description || raw.text || '', 280),
    terms: truncate(raw.text || '', 600),
    imageUrl: raw.imageUrl || null,
    discountType,
    discountValue,
    minSpend: null,
    code: null,
    startDate,
    expiryDate,
    publishedAt: raw.publishedAt || null
  };
}

/** Marrybrown publishes promotions as a WordPress custom post type. */
const marrybrown = {
  id: 'marrybrown',
  brand: 'Marrybrown',
  brandKeys: ['marrybrown', 'marry brown'],
  homepage: 'https://www.marrybrown.com/my/promotions',
  async crawl(http) {
    const api = 'https://www.marrybrown.com/wp-json/wp/v2';
    const types = await http.getJson(`${api}/promotion-type?per_page=50&_fields=id,slug`);
    const ongoingIds = (Array.isArray(types) ? types : [])
      .filter((t) => /^on-?going$/i.test(t.slug))
      .map((t) => t.id);
    if (ongoingIds.length === 0) return [];

    const fields = 'id,date,link,title,content,yoast_head_json.og_image,yoast_head_json.og_description';
    const posts = await http.getJson(
      `${api}/promotion?per_page=20&promotion-type=${ongoingIds.join(',')}&_fields=${fields}`
    );

    return (Array.isArray(posts) ? posts : []).map((post) => {
      const text = htmlToText(post.content?.rendered || '');
      return {
        externalId: String(post.id),
        url: post.link,
        title: htmlToText(post.title?.rendered || ''),
        description: htmlToText(post.yoast_head_json?.og_description || '') || text,
        text,
        imageUrl: post.yoast_head_json?.og_image?.[0]?.url || null,
        publishedAt: post.date ? `${post.date}+08:00` : null
      };
    }).filter((d) => d.title && d.url);
  }
};

/** Secret Recipe lists promotions at /promotion with one HTML page per deal. */
const secretRecipe = {
  id: 'secretrecipe',
  brand: 'Secret Recipe',
  brandKeys: ['secret recipe'],
  homepage: 'https://www.secretrecipe.com.my/promotion',
  async crawl(http) {
    const listUrl = 'https://www.secretrecipe.com.my/promotion';
    const listing = await http.get(listUrl);
    const links = new Set();
    for (const m of listing.matchAll(/href=["']([^"']*\/promotion\/[a-z0-9-]+)\/?["']/gi)) {
      const url = absoluteUrl(m[1], listUrl);
      if (url && url.startsWith('https://www.secretrecipe.com.my/promotion/')) links.add(url);
    }

    const deals = [];
    for (const url of [...links].slice(0, MAX_DETAIL_PAGES)) {
      try {
        const html = await http.get(url);
        const bodyMatch = html.match(/class=["'][^"']*promotion-detail-body[^"']*["'][^>]*>([\s\S]*?)<\/section>/i);
        const bodyHtml = bodyMatch ? bodyMatch[1] : '';
        const titleMatch = bodyHtml.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i) || html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
        const title = titleMatch ? htmlToText(titleMatch[1]) : '';
        if (!title) continue;
        const text = htmlToText(bodyHtml.replace(/<h1[\s\S]*?<\/h1>/i, ''));
        const imgMatch = html.match(/promotion-detail-top[\s\S]*?<img[^>]+src=["']([^"']+)["']/i);
        const imageUrl = imgMatch ? absoluteUrl(imgMatch[1], url) : getMetaContent(html, 'og:image');
        deals.push({
          externalId: url.split('/promotion/')[1].replace(/\/$/, ''),
          url,
          title,
          description: text,
          text,
          imageUrl
        });
      } catch (err) {
        // Skip one broken page, keep the rest of the source.
        console.warn(`[deals] secretrecipe detail failed ${url}: ${err.message}`);
      }
    }
    return deals;
  }
};

export const DEAL_SOURCES = [marrybrown, secretRecipe];

/**
 * Crawls every source. A failing source keeps its previous deals for up to
 * `keepStaleMs` so one site outage does not wipe its listings.
 */
export async function crawlAllDealSources({
  http,
  sources = DEAL_SOURCES,
  previous = null,
  now = new Date(),
  keepStaleMs = 7 * 24 * 3600 * 1000
}) {
  const deals = [];
  const report = [];
  const previousDeals = Array.isArray(previous?.deals) ? previous.deals : [];
  const previousReport = Array.isArray(previous?.sources) ? previous.sources : [];

  for (const source of sources) {
    try {
      const raw = await source.crawl(http);
      const normalized = raw.map((r) => ({ ...normalizeDeal(r, source, now), crawledAt: now.toISOString() }));
      deals.push(...normalized);
      report.push({ id: source.id, ok: true, count: normalized.length, lastSuccessAt: now.toISOString() });
    } catch (err) {
      const prior = previousReport.find((r) => r.id === source.id);
      const lastSuccessAt = prior?.lastSuccessAt || null;
      const stillFresh = lastSuccessAt && now.getTime() - Date.parse(lastSuccessAt) < keepStaleMs;
      const kept = stillFresh ? previousDeals.filter((d) => d.sourceId === source.id) : [];
      deals.push(...kept);
      report.push({
        id: source.id,
        ok: false,
        error: String(err?.message || err).slice(0, 200),
        count: kept.length,
        lastSuccessAt
      });
      console.warn(`[deals] source ${source.id} failed: ${err?.message || err}`);
    }
  }

  return { deals, sources: report };
}
