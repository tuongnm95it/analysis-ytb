import { percentChange } from "./lib/stats.js";

const $ = (selector) => document.querySelector(selector);
const number = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 1 });
let requestId = 0;

function send(type, payload = {}) {
  return chrome.runtime.sendMessage({ type, ...payload }).then((response) => {
    if (!response?.ok) throw new Error(response?.error || "Không nhận được phản hồi từ extension.");
    return response.data;
  });
}

function notice(message, error = false) {
  $("#notice").textContent = message;
  $("#notice").classList.toggle("error", error);
  $("#notice").hidden = !message;
}

function sparkline(element, values) {
  const maximum = Math.max(1, ...values);
  const points = values.map((value, index) => {
    const x = values.length === 1 ? 0 : (index / (values.length - 1)) * 260;
    const y = 34 - (value / maximum) * 30;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  element.innerHTML = `<path d="M ${points.join(" L ")}" />`;
}

function setTrend(element, current, previous) {
  const change = percentChange(current, previous);
  element.className = "metric-trend";
  if (change === null) {
    element.textContent = "Chưa có kỳ trước để so sánh";
    return;
  }
  element.textContent = `${change > 0 ? "+" : ""}${change}% so với kỳ trước`;
  element.classList.add(change >= 0 ? "up" : "down");
}

function render(data) {
  $("#channel-name").textContent = data.channel.title;
  if (!data.hasRows) {
    $("#cards").hidden = true;
    $("#connection").hidden = true;
    $("#disconnect").hidden = false;
    $("#switch-channel").hidden = !data.multiChannelReady;
    const channelHint = data.multiChannelReady
      ? "Nếu đây không phải kênh cần xem, bấm Chọn kênh khác và cấp quyền cho kênh đó."
      : "Nếu đây không phải kênh cần xem, hãy cấu hình Web OAuth theo README.md để chọn kênh riêng.";
    notice(`YouTube Analytics chưa trả dữ liệu đến ${data.end} cho kênh ${data.channel.title} (${data.channel.id}). YouTube Data API ghi nhận ${number.format(data.channel.lifetimeViews)} lượt xem trọn đời và ${number.format(data.channel.videoCount)} video. ${channelHint} Nếu đúng kênh và Studio có số liệu trước ngày này, hãy gửi thông tin trên để kiểm tra tiếp.`, true);
    return;
  }
  $("#watch-value").textContent = `${number.format(data.current.estimatedMinutesWatched / 60)} giờ`;
  $("#views-value").textContent = number.format(data.current.views);
  $("#subs-value").textContent = number.format(data.current.subscribersGained);
  setTrend($("#watch-trend"), data.current.estimatedMinutesWatched, data.previous.estimatedMinutesWatched);
  setTrend($("#views-trend"), data.current.views, data.previous.views);
  setTrend($("#subs-trend"), data.current.subscribersGained, data.previous.subscribersGained);
  sparkline($("#watch-chart"), data.daily.map((day) => day.estimatedMinutesWatched));
  sparkline($("#views-chart"), data.daily.map((day) => day.views));
  sparkline($("#subs-chart"), data.daily.map((day) => day.subscribersGained));
  $("#cards").hidden = false;
  $("#connection").hidden = true;
  $("#disconnect").hidden = false;
  $("#switch-channel").hidden = !data.multiChannelReady;
  notice(`Kỳ báo cáo: ${data.start} → ${data.end}. Ngày gần nhất có số liệu: ${data.lastRowDay || "chưa có"}.`);
}

async function load(force = false) {
  const id = ++requestId;
  notice("Đang tải số liệu…");
  try {
    const data = await send("CHANNEL_STATS", { length: Number($("#period").value), force });
    if (id === requestId) render(data);
  } catch (error) {
    if (id !== requestId) return;
    $("#cards").hidden = true;
    $("#connection").hidden = false;
    $("#disconnect").hidden = true;
    $("#switch-channel").hidden = true;
    notice(error.message, true);
  }
}

$("#period").addEventListener("change", () => load());
$("#refresh").addEventListener("click", () => load(true));
$("#connect").addEventListener("click", async () => {
  $("#connect").disabled = true;
  notice("Đang kết nối kênh…");
  try {
    await send("CONNECT");
    await load();
  } catch (error) {
    notice(error.message, true);
  } finally {
    $("#connect").disabled = false;
  }
});
$("#switch-channel").addEventListener("click", async () => {
  $("#switch-channel").disabled = true;
  notice("Đang mở màn hình chọn kênh…");
  try {
    await send("SWITCH_CHANNEL");
    await load(true);
  } catch (error) {
    notice(error.message, true);
  } finally {
    $("#switch-channel").disabled = false;
  }
});
$("#disconnect").addEventListener("click", async () => {
  try {
    await send("DISCONNECT");
    $("#cards").hidden = true;
    $("#connection").hidden = false;
    $("#disconnect").hidden = true;
    $("#switch-channel").hidden = true;
    $("#channel-name").textContent = "Kênh của bạn";
    notice("Đã ngắt kết nối. Bấm Kết nối kênh để cấp quyền lại.");
  } catch (error) {
    notice(error.message, true);
  }
});

load();
