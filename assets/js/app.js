const state = {
  manifest: null,
  brands: [],
  briefBrandIds: new Set(),
  view: location.hash === "#cmf-news" ? "cmf-news" : "archive",
  selectedBrand: "all",
  category: "all",
  query: "",
  scraps: new Set(JSON.parse(localStorage.getItem("cmf-scraps") || "[]")),
  compares: new Set(),
  theme: localStorage.getItem("cmf-theme"),
};

const strip = document.querySelector("#brand-strip");
const viewTabs = document.querySelector("#view-tabs");
const cmfNewsCount = document.querySelector("#cmf-news-count");
const categoryChips = document.querySelector("#category-chips");
const grid = document.querySelector("#model-grid");
const dna = document.querySelector("#dna-banner");
const searchInput = document.querySelector("#search-input");
const compareBar = document.querySelector("#compare-bar");
const compareCount = document.querySelector("#compare-count");
const compareDialog = document.querySelector("#compare-dialog");
const compareGrid = document.querySelector("#compare-grid");
const detailDialog = document.querySelector("#detail-dialog");
const detailTitle = document.querySelector("#detail-title");
const detailContent = document.querySelector("#detail-content");
const seoulDateFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: "Asia/Seoul",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

async function loadJson(path) {
  const response = await fetch(path, { cache: "no-store" });
  if (!response.ok) throw new Error(`Unable to load ${path}`);
  return response.json();
}

function escapeHtml(value = "") {
  const element = document.createElement("span");
  element.textContent = String(value);
  return element.innerHTML;
}

function allModels() {
  return state.brands.flatMap((brand) => (brand.models || []).map((model) => ({ ...model, brandName: brand.name })));
}

// CMF 뉴스: manifest에 등록된 모든 brief(data/brief/YYYY-MM.json) 항목 중
// category가 cmf인 것만 모은다. 다음 달 brief 파일이 manifest에 추가되면 자동 반영된다.
function cmfNewsModels() {
  return state.brands
    .filter((brand) => state.briefBrandIds.has(brand.id))
    .flatMap((brand) => (brand.models || [])
      .filter((model) => model.category === "cmf")
      .map((model) => ({ ...model, brandName: "CMF 뉴스" })));
}

function photoSrc(src = "") {
  return /^https?:\/\//.test(src) ? src : `./${src}`;
}

function updateTimestamp(model) {
  const raw = model.collectedAt || model.updatedAt || model.date || "";
  const timestamp = Date.parse(String(raw).replace(/\.(?=\d{2}\b)/g, "-"));
  return Number.isNaN(timestamp) ? 0 : timestamp;
}

function todayInSeoul() {
  const date = seoulDateFormatter.formatToParts(new Date()).reduce((parts, part) => {
    if (part.type !== "literal") parts[part.type] = part.value;
    return parts;
  }, {});
  return `${date.year}-${date.month}-${date.day}`;
}

function isAddedToday(model, today) {
  if (!model.collectedAt) return false;
  return model.collectedAt.slice(0, 10) === today;
}

function renderBrandStrip() {
  const models = allModels();
  const tabs = [
    { id: "all", name: "전체", count: models.length },
    ...state.manifest.brands.filter((brand) => brand.id !== "all").map((brand) => ({
      id: brand.id,
      name: brand.name,
      count: (state.brands.find((item) => item.id === brand.id)?.models || []).length,
    })),
  ];

  strip.replaceChildren(...tabs.map((tab) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `brand-tab${state.selectedBrand === tab.id ? " active" : ""}`;
    button.dataset.brand = tab.id;
    button.innerHTML = `${escapeHtml(tab.name)} <b>${tab.count}</b>`;
    button.addEventListener("click", () => {
      state.selectedBrand = tab.id;
      renderBrandStrip();
      renderDna();
      renderModels();
    });
    return button;
  }));
}

function renderDna() {
  if (state.selectedBrand === "all") {
    dna.hidden = true;
    return;
  }
  const brand = state.brands.find((item) => item.id === state.selectedBrand);
  if (!brand?.dna) {
    dna.hidden = true;
    return;
  }
  dna.hidden = false;
  dna.innerHTML = `
    <p class="dna-summary">${escapeHtml(brand.dna.summary || "")}</p>
    ${(brand.dna.pillars || []).slice(0, 3).map((pillar) => `
      <div class="dna-pillar"><strong>${escapeHtml(pillar.k)}</strong><span>${escapeHtml(pillar.v)}</span></div>
    `).join("")}
  `;
}

function matches(model) {
  if (state.view === "cmf-news") {
    if (!state.query) return true;
  } else {
    if (state.selectedBrand !== "all" && model.brandId !== state.selectedBrand) return false;
    if (state.category === "scrap" && !state.scraps.has(model.id)) return false;
    if (state.category !== "all" && state.category !== "scrap") {
      if (state.category === "ev" && !["ev", "concept"].includes(model.category)) return false;
      if (state.category !== "ev" && model.category !== state.category) return false;
    }
  }
  if (!state.query) return true;
  const searchable = [
    model.name, model.en, model.cmfShort, model.concept, model.news, model.meetingPoint,
    ...(model.tags || []), ...(model.exterior || []), ...(model.interior || []),
    ...(model.surface || []), ...(model.swatches || []).map((swatch) => swatch.name),
  ].join(" ").toLowerCase();
  return searchable.includes(state.query.toLowerCase());
}

function cardTemplate(model, today) {
  const photo = model.photos?.[0];
  const swatches = (model.swatches || []).map((swatch) =>
    `<span class="swatch" title="${escapeHtml(swatch.name)}" style="background:${escapeHtml(swatch.color)}"></span>`
  ).join("");
  const isScrapped = state.scraps.has(model.id);
  const isCompared = state.compares.has(model.id);
  const addedToday = isAddedToday(model, today);
  return `
    <article class="model-card" tabindex="0" aria-label="상세 보기: ${escapeHtml(model.name)}">
      <div class="card-photo">
        ${photo ? `<img src="${escapeHtml(photoSrc(photo.src))}" alt="${escapeHtml(photo.label || model.name)}" loading="lazy" />` : ""}
        <div class="card-actions">
          <button class="icon-button scrap" type="button" data-id="${escapeHtml(model.id)}" aria-label="스크랩">${isScrapped ? "★" : "☆"}</button>
          <button class="icon-button compare" type="button" data-id="${escapeHtml(model.id)}" aria-label="비교 담기">${isCompared ? "✓" : "+"}</button>
        </div>
        ${(model.photos?.length || 0) > 1 ? `<span class="photo-count">+${model.photos.length - 1}</span>` : ""}
      </div>
      <div class="card-body">
        <div class="card-meta"><span>${escapeHtml(model.brandName || model.brandId)}</span><span>·</span><span>${escapeHtml(model.category)}</span></div>
        <h2>${escapeHtml(model.name)}</h2>
        <div class="card-date">
          <span>${escapeHtml(model.date || model.collectedAt || "")}</span>
          ${addedToday ? '<span class="today-badge">오늘 추가</span>' : ""}
        </div>
        <p class="cmf-short">${escapeHtml(model.cmfShort || "")}</p>
        <div class="swatches">${swatches}</div>
        ${model.sourceUrl ? `<a class="card-link" href="${escapeHtml(model.sourceUrl)}" target="_blank" rel="noopener">원문 보도자료 ↗</a>` : ""}
      </div>
    </article>
  `;
}

function renderView() {
  const isCmfNews = state.view === "cmf-news";
  viewTabs.querySelectorAll(".view-tab").forEach((tab) => {
    const active = tab.dataset.view === state.view;
    tab.classList.toggle("active", active);
    tab.setAttribute("aria-pressed", String(active));
  });
  cmfNewsCount.textContent = cmfNewsModels().length || "";
  strip.hidden = isCmfNews;
  categoryChips.hidden = isCmfNews;
  if (isCmfNews) dna.hidden = true;
  else renderDna();
  renderModels();
}

function renderModels() {
  const source = state.view === "cmf-news" ? cmfNewsModels() : allModels();
  const models = source.filter(matches).sort((a, b) => updateTimestamp(b) - updateTimestamp(a));
  if (!models.length) {
    grid.innerHTML = `
      <div class="empty">
        <div><strong>아직 등록된 데이터가 없습니다</strong>
        <span>JSON 또는 이미지가 추가되면 이곳에 표시됩니다.</span></div>
      </div>`;
    return;
  }
  const today = todayInSeoul();
  grid.innerHTML = models.map((model) => cardTemplate(model, today)).join("");

  grid.querySelectorAll(".model-card").forEach((card, index) => {
    const model = models[index];
    card.addEventListener("click", (event) => {
      if (event.target.closest("button, a")) return;
      openModelDetail(model);
    });
    card.addEventListener("keydown", (event) => {
      if (event.target !== card || !["Enter", " "].includes(event.key)) return;
      event.preventDefault();
      openModelDetail(model);
    });
  });

  grid.querySelectorAll(".scrap").forEach((button) => button.addEventListener("click", () => {
    const id = button.dataset.id;
    state.scraps.has(id) ? state.scraps.delete(id) : state.scraps.add(id);
    localStorage.setItem("cmf-scraps", JSON.stringify([...state.scraps]));
    renderModels();
  }));

  grid.querySelectorAll(".compare").forEach((button) => button.addEventListener("click", () => {
    const id = button.dataset.id;
    if (state.compares.has(id)) state.compares.delete(id);
    else if (state.compares.size < 3) state.compares.add(id);
    renderModels();
    renderCompareBar();
  }));
}

function richText(value = "") {
  return escapeHtml(value)
    .replace(/&lt;strong&gt;/gi, "<strong>")
    .replace(/&lt;\/strong&gt;/gi, "</strong>");
}

function detailSection(title, content) {
  if (!content || (Array.isArray(content) && content.length === 0)) return "";
  const body = Array.isArray(content)
    ? `<ul>${content.map((item) => `<li>${richText(item)}</li>`).join("")}</ul>`
    : `<p>${richText(content)}</p>`;
  return `<section class="detail-section"><h3>${title}</h3>${body}</section>`;
}

function openModelDetail(model) {
  detailTitle.textContent = model.name;
  const photos = model.photos || [];
  detailContent.innerHTML = `
    <div class="detail-gallery">
      <div class="detail-photo-view" id="detail-photo-view">
        <img id="detail-main-image" alt="" />
        ${photos.length > 1 ? `
          <span class="detail-photo-count" id="detail-photo-count"></span>
          <button type="button" class="detail-prev" aria-label="이전 사진">‹</button>
          <button type="button" class="detail-next" aria-label="다음 사진">›</button>` : ""}
      </div>
      <p class="detail-caption" id="detail-caption"></p>
      <div class="detail-thumbnails" id="detail-thumbnails" aria-label="사진 목록"></div>
    </div>
    <div class="detail-copy">
      <div class="detail-meta">${escapeHtml(model.brandName || model.brandId || "")} · ${escapeHtml(model.badge || model.category || "")} · ${escapeHtml(model.collectedAt || model.date || "")}</div>
      ${model.en ? `<p class="detail-subtitle">${escapeHtml(model.en)}</p>` : ""}
      ${model.tags?.length ? `<div class="detail-tags">${model.tags.map((tag) => `<span>${escapeHtml(tag)}</span>`).join("")}</div>` : ""}
      ${model.swatches?.length ? `
        <section class="detail-section"><h3>컬러 팔레트</h3>
          <div class="detail-swatches">${model.swatches.map((swatch) => `
            <div class="detail-swatch"><span class="swatch" style="background:${escapeHtml(swatch.color)}"></span><span>${escapeHtml(swatch.name)}</span></div>
          `).join("")}</div>
        </section>` : ""}
      ${detailSection("디자인 콘셉트", model.concept)}
      ${detailSection("뉴스 요약", model.news)}
      ${detailSection("CMF 요약", model.cmfShort)}
      ${detailSection("외관", model.exterior)}
      ${detailSection("실내", model.interior)}
      ${detailSection("소재 · 마감", model.surface)}
      ${detailSection("미팅 포인트", model.meetingPoint)}
      ${model.sourceUrl ? `<a class="detail-source" href="${escapeHtml(model.sourceUrl)}" target="_blank" rel="noopener">원문 기사 보기 ↗</a>` : ""}
    </div>
  `;
  detailDialog.classList.remove("zoomed");
  renderDetailPhotos(photos, 0);
  if (!detailDialog.open) detailDialog.showModal();
}

function renderDetailPhotos(photos, index) {
  const image = detailContent.querySelector("#detail-main-image");
  if (!image || photos.length === 0) {
    const gallery = detailContent.querySelector(".detail-gallery");
    if (gallery) gallery.innerHTML = '<div class="detail-no-photo">사진이 등록되지 않았습니다</div>';
    return;
  }

  const photo = photos[index];
  image.src = photoSrc(photo.src);
  image.alt = photo.label || "";
  detailContent.querySelector("#detail-caption").textContent = photo.label || photo.tag || "";

  const count = detailContent.querySelector("#detail-photo-count");
  if (count) count.textContent = `${index + 1} / ${photos.length}`;

  const thumbnails = detailContent.querySelector("#detail-thumbnails");
  thumbnails.innerHTML = photos.map((item, photoIndex) => `
    <button class="detail-thumbnail${photoIndex === index ? " active" : ""}" type="button" data-photo-index="${photoIndex}" aria-label="${escapeHtml(item.tag || "사진")} ${photoIndex + 1}">
      <img src="${escapeHtml(photoSrc(item.src))}" alt="" loading="lazy" />
      <span>${escapeHtml(item.tag || `사진 ${photoIndex + 1}`)}</span>
    </button>
  `).join("");
  thumbnails.querySelectorAll(".detail-thumbnail").forEach((button) => {
    button.addEventListener("click", () => renderDetailPhotos(photos, Number(button.dataset.photoIndex)));
  });

  detailContent.querySelector(".detail-prev")?.addEventListener("click", () => {
    renderDetailPhotos(photos, (index - 1 + photos.length) % photos.length);
  });
  detailContent.querySelector(".detail-next")?.addEventListener("click", () => {
    renderDetailPhotos(photos, (index + 1) % photos.length);
  });
}

function renderCompareBar() {
  compareCount.textContent = `${state.compares.size}개 선택`;
  compareBar.hidden = state.compares.size === 0;
}

async function init() {
  applyTheme();
  try {
    state.manifest = await loadJson("./data/manifest.json");
    const brandEntries = (state.manifest.brands || []).filter((brand) => brand.file);
    state.briefBrandIds = new Set(
      brandEntries.filter((brand) => brand.file.startsWith("data/brief/")).map((brand) => brand.id)
    );
    for (const brand of brandEntries) {
      try { state.brands.push(await loadJson(`./${brand.file}`)); }
      catch (error) { console.warn(error); }
    }
  } catch (error) {
    state.manifest = { updatedAt: null, brands: [{ id: "all", name: "전체", type: "virtual" }] };
    console.warn(error);
  }
  renderBrandStrip();
  renderView();
  renderCompareBar();
}

function applyTheme() {
  if (state.theme) document.documentElement.dataset.theme = state.theme;
}

document.querySelector("#theme-toggle").addEventListener("click", () => {
  const current = document.documentElement.dataset.theme;
  state.theme = current === "dark" ? "light" : "dark";
  document.documentElement.dataset.theme = state.theme;
  localStorage.setItem("cmf-theme", state.theme);
});

viewTabs.addEventListener("click", (event) => {
  const tab = event.target.closest(".view-tab");
  if (!tab || tab.dataset.view === state.view) return;
  state.view = tab.dataset.view;
  history.replaceState(null, "", state.view === "cmf-news" ? "#cmf-news" : location.pathname);
  renderView();
});

searchInput.addEventListener("input", () => {
  state.query = searchInput.value.trim();
  renderModels();
});

document.querySelector("#category-chips").addEventListener("click", (event) => {
  const chip = event.target.closest(".chip");
  if (!chip) return;
  document.querySelectorAll(".chip").forEach((item) => item.classList.remove("active"));
  chip.classList.add("active");
  state.category = chip.dataset.category;
  renderModels();
});

document.querySelector("#compare-open").addEventListener("click", () => {
  const models = allModels().filter((model) => state.compares.has(model.id));
  compareGrid.innerHTML = models.map((model) => `
    <article class="compare-item">
      <h3>${escapeHtml(model.name)}</h3>
      <p>${escapeHtml(model.cmfShort || "")}</p>
      <p><strong>외관</strong><br>${(model.exterior || []).map(escapeHtml).join("<br>")}</p>
      <p><strong>실내</strong><br>${(model.interior || []).map(escapeHtml).join("<br>")}</p>
      <p><strong>미팅 포인트</strong><br>${escapeHtml(model.meetingPoint || "")}</p>
    </article>
  `).join("");
  compareDialog.showModal();
});

document.querySelector("#compare-close").addEventListener("click", () => compareDialog.close());
document.querySelector("#detail-close").addEventListener("click", () => detailDialog.close());
detailDialog.addEventListener("click", (event) => {
  if (event.target === detailDialog) detailDialog.close();
});
detailDialog.addEventListener("keydown", (event) => {
  if (event.key === "ArrowLeft") {
    event.preventDefault();
    detailContent.querySelector(".detail-prev")?.click();
  }
  if (event.key === "ArrowRight") {
    event.preventDefault();
    detailContent.querySelector(".detail-next")?.click();
  }
});
detailContent.addEventListener("click", (event) => {
  if (event.target.matches("#detail-main-image")) detailDialog.classList.toggle("zoomed");
});
init();
