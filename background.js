import { addDays, channelWindow, cumulativeViews, dateAtPacific, daysBetween, medianSeries, reportRows } from "./lib/stats.js";
import { WEB_OAUTH_CLIENT_ID } from "./config.js";
import { createAuthorizationUrl, parseAuthorizationResult } from "./lib/oauth.js";

const DATA_API = "https://youtube.googleapis.com/youtube/v3";
const ANALYTICS_API = "https://youtubeanalytics.googleapis.com/v2/reports";
const CACHE_PREFIX = "ytstats:v2:";
const WEB_SESSION_KEY = "ytstatsWebSession";

function webOAuthEnabled() {
  return /^\d+-[a-z0-9-]+\.apps\.googleusercontent\.com$/.test(WEB_OAUTH_CLIENT_ID);
}

function isConfigured() {
  return !chrome.runtime.getManifest().oauth2.client_id.startsWith("REPLACE_WITH_");
}

function reportEnd() {
  return addDays(dateAtPacific(Date.now()), -3);
}

async function cached(key, ttlMs, producer, force = false) {
  const cacheKey = CACHE_PREFIX + key;
  const stored = (await chrome.storage.local.get(cacheKey))[cacheKey];
  if (!force && stored?.expires > Date.now()) return stored.value;
  const value = await producer();
  await chrome.storage.local.set({ [cacheKey]: { value, expires: Date.now() + ttlMs } });
  return value;
}

async function token(interactive = false) {
  if (webOAuthEnabled()) {
    if (interactive) throw new Error("Hãy dùng nút Kết nối hoặc Chọn kênh khác.");
    const session = (await chrome.storage.session.get(WEB_SESSION_KEY))[WEB_SESSION_KEY];
    if (!session || session.expiresAt <= Date.now()) throw new Error("Phiên truy cập đã hết hạn. Hãy bấm Kết nối để chọn lại kênh.");
    return session.accessToken;
  }
  if (!isConfigured()) throw new Error("Chưa cấu hình OAuth Client ID. Xem README.md để kết nối kênh.");
  const result = await chrome.identity.getAuthToken({ interactive });
  if (!result?.token) throw new Error("Không lấy được quyền truy cập YouTube. Hãy bấm Kết nối kênh.");
  return result.token;
}

async function googleGet(base, params, retry = true) {
  const accessToken = await token();
  const url = new URL(base);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, String(value));
  const response = await fetch(url, { headers: { Authorization: `Bearer ${accessToken}` } });
  if (response.status === 401 && retry) {
    if (webOAuthEnabled()) {
      await chrome.storage.session.remove(WEB_SESSION_KEY);
      throw new Error("Phiên truy cập đã hết hạn. Hãy bấm Kết nối để chọn lại kênh.");
    }
    await chrome.identity.removeCachedAuthToken({ token: accessToken });
    return googleGet(base, params, false);
  }
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const reason = body.error?.message || `Google API trả về lỗi ${response.status}`;
    throw new Error(reason);
  }
  return body;
}

function dataGet(path, params) {
  return googleGet(`${DATA_API}/${path}`, params);
}

async function analyticsGet(params) {
  const channel = await myChannel();
  return googleGet(ANALYTICS_API, { ids: `channel==${channel.id}`, ...params });
}

async function myChannel() {
  return cached("channel", 30 * 60_000, async () => {
    const response = await dataGet("channels", { part: "snippet,contentDetails,statistics", mine: "true" });
    const channel = response.items?.[0];
    if (!channel) throw new Error("Tài khoản Google này chưa có kênh YouTube có thể truy cập.");
    return {
      id: channel.id,
      title: channel.snippet?.title || "Kênh của tôi",
      uploads: channel.contentDetails?.relatedPlaylists?.uploads,
      lifetimeViews: Number(channel.statistics?.viewCount || 0),
      videoCount: Number(channel.statistics?.videoCount || 0)
    };
  });
}

async function channelStats(length, force = false) {
  if (!(await isConnected())) throw new Error("Hãy bấm Kết nối kênh để bắt đầu.");
  if (![7, 28, 365].includes(length)) throw new Error("Khoảng ngày không hợp lệ.");
  const end = reportEnd();
  return cached(`channel-stats:${length}:${end}`, 30 * 60_000, async () => {
    const channel = await myChannel();
    const start = addDays(end, 1 - length * 2);
    const response = await analyticsGet({ startDate: start, endDate: end, dimensions: "day", metrics: "views,estimatedMinutesWatched,subscribersGained", sort: "day" });
    const rows = reportRows(response);
    return { channel, ...channelWindow(rows, end, length), hasRows: rows.length > 0, lastRowDay: rows.at(-1)?.day || null, multiChannelReady: webOAuthEnabled() };
  }, force);
}

async function videoInfo(videoId) {
  return cached(`video-info:${videoId}`, 24 * 60 * 60_000, async () => {
    const response = await dataGet("videos", { part: "snippet", id: videoId });
    const item = response.items?.[0];
    if (!item) throw new Error("Không tìm thấy video hoặc video không thể truy cập.");
    return { id: item.id, title: item.snippet.title, channelId: item.snippet.channelId, publishedAt: item.snippet.publishedAt };
  });
}

async function uploadedVideos(uploads, publishedAt, currentId, requiredDays) {
  if (!uploads) return [];
  const eligible = [];
  let pageToken;
  for (let page = 0; page < 4 && eligible.length < 10; page += 1) {
    const params = { part: "contentDetails", playlistId: uploads, maxResults: 50 };
    if (pageToken) params.pageToken = pageToken;
    const response = await dataGet("playlistItems", params);
    for (const item of response.items || []) {
      const detail = item.contentDetails;
      if (!detail?.videoId || !detail.videoPublishedAt || detail.videoId === currentId) continue;
      if (detail.videoPublishedAt >= publishedAt) continue;
      if (daysBetween(dateAtPacific(detail.videoPublishedAt), reportEnd()) + 1 < requiredDays) continue;
      eligible.push({ id: detail.videoId, publishedDay: dateAtPacific(detail.videoPublishedAt) });
      if (eligible.length === 10) break;
    }
    pageToken = response.nextPageToken;
    if (!pageToken) break;
  }
  return eligible;
}

async function dailyVideoViews(videoId, publishedDay, days) {
  const end = addDays(publishedDay, days - 1);
  if (end < publishedDay) return [];
  const response = await analyticsGet({
    startDate: publishedDay,
    endDate: end,
    dimensions: "day",
    metrics: "views",
    filters: `video==${videoId}`,
    sort: "day"
  });
  return reportRows(response);
}

async function videoStats(videoId, period) {
  if (!(await isConnected())) throw new Error("Mở biểu tượng extension và bấm Kết nối kênh để xem thống kê.");
  if (!/^[\w-]{11}$/.test(videoId)) throw new Error("ID video không hợp lệ.");
  if (![7, 28].includes(period)) throw new Error("Khoảng ngày video không hợp lệ.");
  const end = reportEnd();
  return cached(`video-stats:${videoId}:${period}:${end}`, 30 * 60_000, async () => {
    const [channel, video] = await Promise.all([myChannel(), videoInfo(videoId)]);
    if (video.channelId !== channel.id) return { owned: false, video, channel, end };
    const publishedDay = dateAtPacific(video.publishedAt);
    const availableDays = Math.max(0, Math.min(period, daysBetween(publishedDay, end) + 1));
    if (!availableDays) return { owned: true, video, channel, end, publishedDay, availableDays: 0, current: [0], typical: null, sampleSize: 0 };
    const [currentRows, previousVideos] = await Promise.all([
      dailyVideoViews(videoId, publishedDay, availableDays),
      uploadedVideos(channel.uploads, video.publishedAt, videoId, availableDays)
    ]);
    const comparisonRows = await Promise.all(previousVideos.map((item) => dailyVideoViews(item.id, item.publishedDay, availableDays)));
    const comparisonSeries = comparisonRows.map((rows, index) => cumulativeViews(rows, previousVideos[index].publishedDay, availableDays));
    return {
      owned: true,
      video,
      channel,
      end,
      publishedDay,
      availableDays,
      current: cumulativeViews(currentRows, publishedDay, availableDays),
      typical: medianSeries(comparisonSeries, availableDays),
      sampleSize: comparisonSeries.length
    };
  });
}

async function clearCaches() {
  const all = await chrome.storage.local.get(null);
  await chrome.storage.local.remove(Object.keys(all).filter((key) => key.startsWith("ytstats:")));
}

async function isConnected() {
  if (!(await chrome.storage.local.get("connected")).connected) return false;
  if (!webOAuthEnabled()) return true;
  const session = (await chrome.storage.session.get(WEB_SESSION_KEY))[WEB_SESSION_KEY];
  return Boolean(session?.expiresAt > Date.now());
}

async function connectWebChannel() {
  const redirectUri = chrome.identity.getRedirectURL("oauth2");
  const state = crypto.randomUUID();
  const authUrl = createAuthorizationUrl({
    clientId: WEB_OAUTH_CLIENT_ID,
    redirectUri,
    state,
    scopes: chrome.runtime.getManifest().oauth2.scopes
  });
  const resultUrl = await chrome.identity.launchWebAuthFlow({ url: authUrl, interactive: true });
  if (!resultUrl) throw new Error("Bạn đã đóng màn hình chọn kênh.");
  const { accessToken, expiresIn } = parseAuthorizationResult(resultUrl, redirectUri, state);
  const previousSession = (await chrome.storage.session.get(WEB_SESSION_KEY))[WEB_SESSION_KEY];
  await chrome.storage.session.set({ [WEB_SESSION_KEY]: { accessToken, expiresAt: Date.now() + Math.max(1, expiresIn - 60) * 1000 } });
  await clearCaches();
  try {
    const channel = await myChannel();
    await chrome.storage.local.set({ connected: true });
    return { channel, mode: "web" };
  } catch (error) {
    if (previousSession?.expiresAt > Date.now()) await chrome.storage.session.set({ [WEB_SESSION_KEY]: previousSession });
    else await chrome.storage.session.remove(WEB_SESSION_KEY);
    throw error;
  }
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  const action = async () => {
    switch (message?.type) {
      case "STATUS": return { configured: isConfigured(), connected: await isConnected(), multiChannelReady: webOAuthEnabled() };
      case "CONNECT": {
        if (webOAuthEnabled()) return connectWebChannel();
        await token(true);
        await clearCaches();
        const channel = await myChannel();
        await chrome.storage.local.set({ connected: true });
        return { channel };
      }
      case "SWITCH_CHANNEL":
        if (!webOAuthEnabled()) throw new Error("Cần cấu hình OAuth Client ID loại Web application để chọn kênh khác.");
        return connectWebChannel();
      case "DISCONNECT":
        await chrome.storage.session.remove(WEB_SESSION_KEY);
        await chrome.identity.clearAllCachedAuthTokens();
        await clearCaches();
        await chrome.storage.local.set({ connected: false });
        return { disconnected: true };
      case "CHANNEL_STATS": return channelStats(message.length, message.force);
      case "VIDEO_STATS": return videoStats(message.videoId, message.period);
      default: throw new Error("Yêu cầu không hợp lệ.");
    }
  };
  action().then((data) => sendResponse({ ok: true, data })).catch((error) => sendResponse({ ok: false, error: error.message || String(error) }));
  return true;
});
