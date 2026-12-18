// GitHub Pages Statik Stüdyo & Kart Oluşturucu (Vercel'den %100 Bağımsız)
import fs from 'node:fs/promises';
import path from 'node:path';
import { fetchUzunkopruWeather } from '../api/_lib/weather.js';
import { renderWeatherCardBuffer } from '../api/_lib/card.js';
import { fetchUzunkopruPharmacy } from '../api/_lib/pharmacy.js';
import { renderPharmacyCardBuffer } from '../api/_lib/pharmacyCard.js';
import {
  fetchUzunkopruGroupData,
  fetchMatchDetails,
  fetchUpcomingMatchDetails,
} from '../api/_lib/sport.js';
import {
  renderMatchCardBuffer,
  renderStandingsCardBuffer,
  renderUpcomingCardBuffer,
} from '../api/_lib/sportCard.js';
import { fetchUzunkopruNewsFeed } from '../api/_lib/newsFeed.js';
import { renderNewsCardBuffer } from '../api/_lib/newsCard.js';

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, '_site');
const CARDS_DIR = path.join(OUT_DIR, 'cards');
const DATA_DIR = path.join(OUT_DIR, 'data');

async function main() {
  await fs.rm(OUT_DIR, { recursive: true, force: true });
  await fs.mkdir(CARDS_DIR, { recursive: true });
  await fs.mkdir(DATA_DIR, { recursive: true });

  // public/ klasörünü ve kart tasarım görsellerini _site içine kopyala
  await fs.cp(path.join(ROOT, 'public'), OUT_DIR, { recursive: true });
  await fs.mkdir(path.join(OUT_DIR, 'assets', 'img'), { recursive: true });
  await fs.copyFile(path.join(ROOT, 'assets', 'img', 'logo-hd.jpg'), path.join(OUT_DIR, 'assets', 'img', 'logo-hd.jpg'));
  await fs.copyFile(path.join(ROOT, 'assets', 'img', 'bridge-bg.jpg'), path.join(OUT_DIR, 'assets', 'img', 'bridge-bg.jpg'));
  await fs.writeFile(path.join(OUT_DIR, '.nojekyll'), '');

  const siteData = {
    generatedAt: new Date().toISOString(),
    weather: null,
    weatherError: null,
    pharmacy: null,
    pharmacyError: null,
    sport: null,
    sportError: null,
    news: [],
    newsError: null,
  };

  // 1) Hava Durumu
  try {
    const weather = await fetchUzunkopruWeather();
    siteData.weather = weather;
    const [wPost, wStory] = await Promise.all([
      renderWeatherCardBuffer(weather, 'post'),
      renderWeatherCardBuffer(weather, 'story'),
    ]);
    await Promise.all([
      fs.writeFile(path.join(CARDS_DIR, 'weather-post.png'), wPost),
      fs.writeFile(path.join(CARDS_DIR, 'weather-story.png'), wStory),
    ]);
    console.log('✅ Hava durumu kartları üretildi.');
  } catch (err) {
    siteData.weatherError = err?.message || 'Hava durumu alınamadı.';
    console.warn('⚠️ Hava durumu hatası:', siteData.weatherError);
  }

  // 2) Nöbetçi Eczane
  try {
    const pharmacy = await fetchUzunkopruPharmacy();
    siteData.pharmacy = pharmacy;
    const [pPost, pStory] = await Promise.all([
      renderPharmacyCardBuffer(pharmacy, 'post'),
      renderPharmacyCardBuffer(pharmacy, 'story'),
    ]);
    await Promise.all([
      fs.writeFile(path.join(CARDS_DIR, 'pharmacy-post.png'), pPost),
      fs.writeFile(path.join(CARDS_DIR, 'pharmacy-story.png'), pStory),
    ]);
    console.log('✅ Nöbetçi eczane kartları üretildi.');
  } catch (err) {
    siteData.pharmacyError = err?.message || 'Nöbetçi eczane alınamadı.';
    console.warn('⚠️ Nöbetçi eczane hatası:', siteData.pharmacyError);
  }

  // 3) Uzunköprüspor
  try {
    const groupData = await fetchUzunkopruGroupData();
    const recentPlayed = (groupData.played || []).slice(0, 5);
    const [matchDetailsList, upcomingMatch] = await Promise.all([
      Promise.all(recentPlayed.map((m) => fetchMatchDetails(m).catch(() => null))),
      fetchUpcomingMatchDetails(groupData.nextMatch, groupData.standings).catch(() => null),
    ]);

    const matchesById = {};
    for (const det of matchDetailsList) {
      if (!det?.matchId) continue;
      matchesById[det.matchId] = det;
      const [mPost, mStory] = await Promise.all([
        renderMatchCardBuffer(det, 'post'),
        renderMatchCardBuffer(det, 'story'),
      ]);
      await Promise.all([
        fs.writeFile(path.join(CARDS_DIR, `match-${det.matchId}-post.png`), mPost),
        fs.writeFile(path.join(CARDS_DIR, `match-${det.matchId}-story.png`), mStory),
      ]);
    }

    const latestMatch = matchDetailsList.find(Boolean) || null;

    if (upcomingMatch) {
      const trNowIso = new Date(Date.now() + 3 * 3600 * 1000).toISOString().slice(0, 10);
      const matchIso = new Date((upcomingMatch.timestamp + 3 * 3600) * 1000).toISOString().slice(0, 10);
      const [ty, tm, td] = trNowIso.split('-').map(Number);
      const [my, mm, md] = matchIso.split('-').map(Number);
      const daysLeft = Math.round((Date.UTC(my, mm - 1, md) - Date.UTC(ty, tm - 1, td)) / 86400000);
      const [uPost, uStory] = await Promise.all([
        renderUpcomingCardBuffer(upcomingMatch, 'post', { daysLeft }),
        renderUpcomingCardBuffer(upcomingMatch, 'story', { daysLeft }),
      ]);
      await Promise.all([
        fs.writeFile(path.join(CARDS_DIR, 'upcoming-post.png'), uPost),
        fs.writeFile(path.join(CARDS_DIR, 'upcoming-story.png'), uStory),
      ]);
    }

    if (groupData.standings) {
      const [sPost, sStory] = await Promise.all([
        renderStandingsCardBuffer(groupData.standings, upcomingMatch, 'post'),
        renderStandingsCardBuffer(groupData.standings, upcomingMatch, 'story'),
      ]);
      await Promise.all([
        fs.writeFile(path.join(CARDS_DIR, 'standings-post.png'), sPost),
        fs.writeFile(path.join(CARDS_DIR, 'standings-story.png'), sStory),
      ]);
    }

    siteData.sport = {
      team: { id: groupData.teamId, name: groupData.teamName },
      latestMatch,
      nextMatch: upcomingMatch,
      playedMatches: recentPlayed.map((m) => ({
        matchId: m.matchId,
        week: m.week,
        dateShort: m.dateShort,
        label: `${m.week}. Hafta: ${m.home.name} ${m.home.score}-${m.away.score} ${m.away.name}`,
        outcome: m.outcome,
      })),
      matchesById,
      standings: groupData.standings,
    };
    console.log('✅ Uzunköprüspor kartları üretildi.');
  } catch (err) {
    siteData.sportError = err?.message || 'Spor verileri alınamadı.';
    console.warn('⚠️ Spor hatası:', siteData.sportError);
  }

  // 4) Canlı Haber Akışı + Örnek Haber Kartı Önizlemesi
  try {
    const feed = await fetchUzunkopruNewsFeed();
    siteData.news = feed.items || [];
    try {
      const rawHist = JSON.parse(await fs.readFile(path.join(ROOT, 'data', 'published-news.json'), 'utf8'));
      const allHist = Array.isArray(rawHist.published) ? rawHist.published : [];
      const reversed = [...allHist].reverse();
      siteData.newsHistory = {
        published: reversed
          .filter((x) => x.cardTitle && x.cardTitle !== 'SKIPPED')
          .slice(0, 30)
          .map((x) => ({
            title: x.title || '',
            cardTitle: x.cardTitle || '',
            source: x.source || '',
            visualMode: x.visualMode || 'custom_card',
            provider: x.provider || '',
            publishedAt: x.publishedAt || '',
          })),
        skipped: reversed
          .filter((x) => x.cardTitle === 'SKIPPED')
          .slice(0, 35)
          .map((x) => ({
            title: x.title || '',
            source: x.source || '',
            skipReason: x.skipReason || 'filtered',
            publishedAt: x.publishedAt || '',
          })),
      };
    } catch {
      siteData.newsHistory = { published: [], skipped: [] };
    }
    const sample = siteData.news[0];
    const [nPost, nStory] = await Promise.all([
      renderNewsCardBuffer({
        title: sample?.cardTitle || "Uzunköprü'de Yeni Dönem:\nTarım ve Üretim Destekleri Başlıyor",
        subtitle: sample?.cardSubtitle || 'Üreticilere yönelik yeni hibe ve mazot desteği başvuruları bu hafta itibarıyla alınacak.',
        tag: 'GÜNDEM',
        accent: 'red',
        type: 'post',
      }),
      renderNewsCardBuffer({
        title: sample?.cardTitle || "Uzunköprü'de Yeni Dönem:\nTarım ve Üretim Destekleri Başlıyor",
        subtitle: sample?.cardSubtitle || 'Üreticilere yönelik yeni hibe ve mazot desteği başvuruları bu hafta itibarıyla alınacak.',
        tag: 'GÜNDEM',
        accent: 'red',
        type: 'story',
      }),
    ]);
    await Promise.all([
      fs.writeFile(path.join(CARDS_DIR, 'news-post.png'), nPost),
      fs.writeFile(path.join(CARDS_DIR, 'news-story.png'), nStory),
    ]);
    console.log(`✅ Haber akışı (${siteData.news.length} haber) ve haber kartları üretildi.`);
  } catch (err) {
    siteData.newsError = err?.message || 'Haber akışı alınamadı.';
    console.warn('⚠️ Haber akışı hatası:', siteData.newsError);
  }

  await fs.writeFile(path.join(DATA_DIR, 'site-data.json'), JSON.stringify(siteData, null, 2), 'utf8');
  console.log('🚀 GitHub Pages paketi _site/ içinde hazır.');
}

main().catch((err) => {
  console.error('❌ build-pages hatası:', err);
  process.exit(1);
});
