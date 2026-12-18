(() => {
  const PANEL_ID = "ytsfm-panel";
  const format = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 1 });
  let activeVideoId = null;
  let period = 28;
  let sequence = 0;
  let mountTimer;

  function send(type, payload) {
    return chrome.runtime.sendMessage({ type, ...payload }).then((response) => {
      if (!response?.ok) throw new Error(response?.error || "Không nhận được phản hồi.");
      return response.data;
    });
  }

  function videoIdFromUrl() {
    if (location.pathname !== "/watch") return null;
    const id = new URLSearchParams(location.search).get("v");
    return /^[\w-]{11}$/.test(id || "") ? id : null;
  }

  function chartSvg(current, typical) {
    const max = Math.max(1, ...current, ...(typical || []));
    const width = 600;
    const height = 226;
    const left = 33;
    const right = 20;
    const top = 10;
    const bottom = 28;
    const chartWidth = width - left - right;
    const chartHeight = height - top - bottom;
    const x = (index, length) => left + (index / Math.max(1, length - 1)) * chartWidth;
    const y = (value) => top + chartHeight - (value / max) * chartHeight;
    const path = (values) => values.map((value, index) => `${index ? "L" : "M"}${x(index, values.length).toFixed(1)} ${y(value).toFixed(1)}`).join(" ");
    const currentPath = path(current);
    const area = `${currentPath} L${x(current.length - 1, current.length).toFixed(1)} ${top + chartHeight} L${left} ${top + chartHeight} Z`;
    const grid = [0, 1, 2, 3].map((step) => {
      const value = max * step / 3;
      const rowY = y(value);
      return `<line class="ytsfm-grid" x1="${left}" x2="${width - right}" y1="${rowY}" y2="${rowY}"/><text class="ytsfm-axis" x="${width - right + 4}" y="${rowY + 3}">${format.format(value)}</text>`;
    }).join("");
    const xLabels = [0, Math.floor((current.length - 1) / 2), current.length - 1].map((index) => `<text class="ytsfm-axis" x="${x(index, current.length)}" y="${height - 4}" text-anchor="middle">${index}D</text>`).join("");
    return `<svg class="ytsfm-chart" viewBox="0 0 ${width + 32} ${height}" role="img" aria-label="Biểu đồ lượt xem cộng dồn theo ngày">${grid}<path class="ytsfm-area" d="${area}"/>${typical ? `<path class="ytsfm-typical" d="${path(typical)}"/>` : ""}<path class="ytsfm-line" d="${currentPath}"/>${xLabels}</svg>`;
  }

  function showMessage(message) {
    const content = document.querySelector(`#${PANEL_ID} .ytsfm-content`);
    if (!content) return;
    content.replaceChildren();
    const box = document.createElement("div");
    box.className = "ytsfm-empty";
    box.textContent = message;
    content.append(box);
  }

  function render(data) {
    const panel = document.getElementById(PANEL_ID);
    if (!panel) return;
    panel.querySelector(".ytsfm-subtitle").textContent = data.video.title;
    if (!data.owned) {
      showMessage("Biểu đồ theo ngày và thời gian xem chỉ có cho video thuộc kênh bạn đã kết nối. Với video của kênh khác, cần thu thập lịch sử riêng từ khi bắt đầu theo dõi.");
      return;
    }
    if (!data.availableDays) {
      showMessage("Video này chưa có ngày nào được YouTube Analytics xử lý. Hãy quay lại sau 48–72 giờ.");
      return;
    }
    const current = data.current.at(-1) || 0;
    const baseline = data.typical?.at(-1);
    const ratio = baseline > 0 ? current / baseline : null;
    const content = panel.querySelector(".ytsfm-content");
    content.innerHTML = `<div class="ytsfm-summary"><div><div class="ytsfm-total">${format.format(current)}</div><div class="ytsfm-label">Lượt xem đã xử lý · ${data.availableDays} ngày lịch từ ngày đăng</div></div><div class="ytsfm-rate">${ratio === null ? "" : `${format.format(ratio)}× mức thông thường`}</div></div><div class="ytsfm-chart-box"><div class="ytsfm-legend"><span><i class="ytsfm-dot"></i> Video này</span>${data.typical ? `<span><i class="ytsfm-dot gray"></i> Thông thường</span>` : ""}</div>${chartSvg(data.current, data.typical)}</div><p class="ytsfm-note">Báo cáo đến ${data.end} (giờ Pacific). ${data.sampleSize ? `“Thông thường” là trung vị của ${data.sampleSize} video trước trên kênh, so ở cùng số ngày lịch từ ngày đăng.` : "Chưa có đủ video trước để tính mức thông thường."} Dữ liệu YouTube Analytics thường trễ 48–72 giờ.</p>`;
  }

  async function load() {
    const id = ++sequence;
    showMessage("Đang tải thống kê video…");
    try {
      const data = await send("VIDEO_STATS", { videoId: activeVideoId, period });
      if (id === sequence && activeVideoId === data.video.id) render(data);
    } catch (error) {
      if (id === sequence) showMessage(error.message);
    }
  }

  function makePanel() {
    const panel = document.createElement("section");
    panel.id = PANEL_ID;
    panel.innerHTML = `<div class="ytsfm-shell"><div class="ytsfm-header"><div class="ytsfm-heading"><span class="ytsfm-mark">Y</span><div><h2>Hiệu suất video</h2><div class="ytsfm-subtitle">Đang tải…</div></div></div><div class="ytsfm-tabs" role="tablist" aria-label="Khoảng ngày"><button class="ytsfm-tab" data-days="7" role="tab" aria-selected="false">7 ngày</button><button class="ytsfm-tab" data-days="28" role="tab" aria-selected="true">28 ngày</button></div></div><div class="ytsfm-content"></div></div>`;
    panel.addEventListener("click", (event) => {
      const button = event.target.closest(".ytsfm-tab");
      if (!button) return;
      period = Number(button.dataset.days);
      panel.querySelectorAll(".ytsfm-tab").forEach((tab) => tab.setAttribute("aria-selected", String(tab === button)));
      load();
    });
    return panel;
  }

  function tryMount(expectedId, attempt = 0) {
    if (expectedId !== videoIdFromUrl()) return;
    const target = document.querySelector("#secondary-inner, #secondary");
    if (!target) {
      if (attempt < 25) mountTimer = setTimeout(() => tryMount(expectedId, attempt + 1), 400);
      return;
    }
    let panel = document.getElementById(PANEL_ID);
    if (!panel) {
      panel = makePanel();
      target.prepend(panel);
    } else if (panel.parentElement !== target) {
      target.prepend(panel);
    }
    if (activeVideoId !== expectedId) {
      activeVideoId = expectedId;
      load();
    }
  }

  function sync() {
    clearTimeout(mountTimer);
    const id = videoIdFromUrl();
    if (!id) {
      sequence += 1;
      activeVideoId = null;
      document.getElementById(PANEL_ID)?.remove();
      return;
    }
    if (id !== activeVideoId) document.getElementById(PANEL_ID)?.remove();
    tryMount(id);
  }

  document.addEventListener("yt-navigate-finish", sync);
  window.addEventListener("popstate", sync);
  sync();
})();
