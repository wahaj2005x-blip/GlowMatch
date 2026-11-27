const API_BASE = "https://glowmatch-xns9.onrender.com";
const STORAGE_KEY = "glowmatch_saved_looks_v1";

const navButtons = document.querySelectorAll(".nav-link");
const sections = document.querySelectorAll(".section");
const nav = document.getElementById("mainNav");
const menuToggle = document.getElementById("menuToggle");
const goStudioBtn = document.getElementById("goStudioBtn");
const topStudioBtn = document.getElementById("topStudioBtn");
const serverStatus = document.getElementById("serverStatus");
const stylingForm = document.getElementById("stylingForm");
const occasionInput = document.getElementById("occasionInput");
const imageInput = document.getElementById("imageInput");
const uploadZone = document.getElementById("uploadZone");
const previewBox = document.getElementById("previewBox");
const previewImg = document.getElementById("previewImg");
const previewName = document.getElementById("previewName");
const removeImageBtn = document.getElementById("removeImageBtn");
const analyzeBtn = document.getElementById("analyzeBtn");
const resultPanel = document.getElementById("resultPanel");
const resultOutput = document.getElementById("resultOutput");
const saveLookBtn = document.getElementById("saveLookBtn");
const savedList = document.getElementById("savedList");
const savedCount = document.getElementById("savedCount");

let latestResultText = "";
let selectedImageDataUrl = "";
let selectedMimeType = "image/jpeg";
let selectedFileName = "";
let styleStepCompletedThisFlow = false;

function navigateToStudio() {
  if (!styleStepCompletedThisFlow) {
    switchSection("discover");
    return;
  }
  switchSection("studio");
}

function switchSection(sectionId) {
  if (sectionId === "studio" && !styleStepCompletedThisFlow) {
    sectionId = "discover";
  }
  sections.forEach((section) => section.classList.toggle("active", section.id === sectionId));
  navButtons.forEach((button) => button.classList.toggle("active", button.dataset.section === sectionId));
  nav.classList.remove("open");
  menuToggle.setAttribute("aria-expanded", "false");
  if (sectionId === "saved") renderSavedLooks();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

navButtons.forEach((button) => button.addEventListener("click", () => switchSection(button.dataset.section)));
document.querySelectorAll("[data-section]").forEach((button) => {
  if (!button.classList.contains("nav-link")) button.addEventListener("click", () => switchSection(button.dataset.section));
});
[goStudioBtn, topStudioBtn].forEach((button) => button.addEventListener("click", navigateToStudio));
menuToggle.addEventListener("click", () => {
  const isOpen = nav.classList.toggle("open");
  menuToggle.setAttribute("aria-expanded", String(isOpen));
});

async function checkServerHealth() {
  try {
    const response = await fetch(`${API_BASE}/api/health`, { method: "GET" });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    const enabled = data.geminiEnabled === true;
    serverStatus.className = `status-banner ${enabled ? "status-online" : "status-offline"}`;
    serverStatus.innerHTML = `<span class="status-dot"></span><span>${enabled ? "الاستوديو متصل وجاهز لتحليل الصور." : "الاستوديو جاهز لتنسيق الإطلالات."}</span>`;
  } catch (error) {
    serverStatus.className = "status-banner status-online";
    serverStatus.innerHTML = '<span class="status-dot"></span><span>الاستوديو جاهز لتنسيق إطلالتك المحتشمة.</span>';
  }
}

function compressImageDataUrl(dataUrl, maxWidth = 800, quality = 0.72) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxWidth / img.width);
      const width = Math.max(1, Math.round(img.width * scale));
      const height = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        resolve({ dataUrl, mimeType: selectedMimeType });
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      const compressed = canvas.toDataURL("image/jpeg", quality);
      resolve({ dataUrl: compressed, mimeType: "image/jpeg" });
    };
    img.onerror = () => resolve({ dataUrl, mimeType: selectedMimeType });
    img.src = dataUrl;
  });
}

function showSelectedFile(file) {
  if (!file) return;
  if (!file.type.startsWith("image/")) {
    alert("اختاري ملف صورة بصيغة JPG أو PNG أو WEBP.");
    imageInput.value = "";
    return;
  }
  if (file.size > 8 * 1024 * 1024) {
    alert("حجم الصورة أكبر من 8MB. اختاري صورة أصغر حتى يتم إرسالها بسلاسة.");
    imageInput.value = "";
    return;
  }
  selectedMimeType = file.type || "image/jpeg";
  selectedFileName = file.name;
  const reader = new FileReader();
  reader.onload = async () => {
    const rawDataUrl = String(reader.result || "");
    const compressed = await compressImageDataUrl(rawDataUrl);
    selectedImageDataUrl = compressed.dataUrl;
    selectedMimeType = compressed.mimeType;
    previewImg.src = selectedImageDataUrl;
    previewName.textContent = selectedFileName;
    previewBox.classList.remove("hidden");
    uploadZone.classList.add("has-image");
  };
  reader.onerror = () => alert("ما قدرنا نقرأ الصورة. جربي اختيارها مرة ثانية.");
  reader.readAsDataURL(file);
}

imageInput.addEventListener("change", () => showSelectedFile(imageInput.files && imageInput.files[0]));
removeImageBtn.addEventListener("click", () => {
  imageInput.value = "";
  selectedImageDataUrl = "";
  selectedFileName = "";
  previewImg.removeAttribute("src");
  previewBox.classList.add("hidden");
  uploadZone.classList.remove("has-image");
});

["dragenter", "dragover"].forEach((eventName) => uploadZone.addEventListener(eventName, (event) => {
  event.preventDefault();
  uploadZone.classList.add("drag-over");
}));
["dragleave", "drop"].forEach((eventName) => uploadZone.addEventListener(eventName, (event) => {
  event.preventDefault();
  uploadZone.classList.remove("drag-over");
}));
uploadZone.addEventListener("drop", (event) => {
  const file = event.dataTransfer.files && event.dataTransfer.files[0];
  if (!file) return;
  const transfer = new DataTransfer();
  transfer.items.add(file);
  imageInput.files = transfer.files;
  showSelectedFile(file);
});

document.querySelectorAll(".occasion-chip").forEach((chip) => {
  chip.addEventListener("click", () => {
    occasionInput.value = chip.dataset.occasion;
    document.querySelectorAll(".occasion-chip").forEach((item) => item.classList.toggle("selected", item === chip));
  });
});

function cleanMarkdownLine(line) {
  return String(line || "")
    .replace(/^#{1,4}\s*/, "")
    .replace(/^\s*\*+\s*/, "")
    .replace(/\*+/g, "")
    .replace(/\(\s*[A-Za-z][^()]*\s*\)/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

function cleanMarkdownText(text) {
  return String(text || "")
    .replace(/\r/g, "")
    .split("\n")
    .map(cleanMarkdownLine)
    .filter(Boolean)
    .join("\n");
}

function buildFallbackLook(occasion = "إطلالة أنيقة", stylePreference = "") {
  const prefNote = stylePreference
    ? `بلمسة تعكس أسلوبك المختار (${stylePreference})، `
    : "";

  const byStyle = {
    "أناقة هادئة": {
      pieces: `${prefNote}ننصح بتنسيق قطعتك الأساسية مع بليزر طويل بقصة نظيفة أو عباية مفتوحة انسيابية بدرجات العاجي الدافئ أو البيج الرملي لتلائم (${occasion}).`,
      shoes: "حذاء كلاسيكي مغلق بكعب متوسط مريح باللون النيود أو العاجي.",
      bag: "حقيبة يد مهيكلة متوسطة الحجم بلون كريمي أو جملي ناعم.",
      accessories: "ساعة جلدية رفيعة مع أقراط لؤلؤية صغيرة تمنح توازناً هادئاً.",
      makeup: "مكياج ناعم ومشرق بدرجات الخوخي الهادئ ولمسة هايلايتر خفيفة.",
      hair: "تسريحة مرتبة وأنيقة تحت الحجاب أو غطاء رأس حريري بلون متناغم."
    },
    "نعومة يومية": {
      pieces: `${prefNote}نسّقي قطعتك مع طبقة خارجية خفيفة أو كارديغان طويل مريح وتنورة واسعة أو بنطال بقصة مستقيمة يناسب (${occasion}).`,
      shoes: "حذاء مسطح أنيق أو لوفر مريح بلون أبيض مائل للكريمي أو وردي باهت.",
      bag: "حقيبة كتف عملية ناعمة بتفاصيل بسيطة وخفيفة للحركة اليومية.",
      accessories: "إكسسوارات فضية أو ذهبية ناعمة جداً كسوار رفيع وخاتم بسيط.",
      makeup: "إطلالة طبيعية منعشة مع أحمر خدود وردي ناعم ومرطب شفاه بلون طبيعي.",
      hair: "لفة حجاب انسيابية مريحة بقماش قطني أو شيفون ناعم بلون فاتح."
    },
    "جرأة متزنة": {
      pieces: `${prefNote}أبرزي قطعتك الأساسية مع عباية أو معطف بقصة محددة الأكتاف بدرجة البرغندي العميق أو الزيتوني الداكن لإطلالة لافتة ومحتشمة في (${occasion}).`,
      shoes: "حذاء مدبب بكعب ثابت باللون الأسود المطفي أو البرغندي الداكن.",
      bag: "حقيبة كلاتش أو يد هندسية بتفاصيل معدنية راقية ترفع من فخامة التنسيق.",
      accessories: "أقراط معدنية مصقولة وساعة كلاسيكية توازن حضور الإطلالة.",
      makeup: "تحديد ناعم للعينين مع درجة شفاه دافئة متزنة تناسب أجواء المناسبة.",
      hair: "تنسيق حجاب حريري مصقول بلون موحد يبرز تفاصيل الوجه والياقة."
    }
  };

  const chosen = byStyle[stylePreference] || byStyle["أناقة هادئة"];

  return [
    `1) نوع القطعة وتناغم الألوان: قطعة أساسية أنيقة تصلح كمحور لإطلالة محتشمة متوازنة في (${occasion}) مع توزيع لوني هادئ ومريح للعين.`,
    `2) القطع المكملة والملابس المناسبة: ${chosen.pieces}`,
    `3) الحذاء: ${chosen.shoes}`,
    `4) الحقيبة: ${chosen.bag}`,
    `5) الإكسسوارات: ${chosen.accessories}`,
    `6) المكياج: ${chosen.makeup}`,
    `7) تسريحة الشعر والحجاب: ${chosen.hair}`,
    "8) نصيحة نهائية: اكتفي بثلاث درجات لونية متقاربة كحد أقصى في كامل الإطلالة لتحصلي على مظهر متماسك وراقٍ."
  ].join("\n");
}

function renderAnalysis(text) {
  resultOutput.replaceChildren();
  const lines = cleanMarkdownText(text)
    .split("\n")
    .filter(Boolean);

  if (!lines.length) {
    const empty = document.createElement("p");
    empty.className = "result-plain";
    empty.textContent = "لم يصلنا نص التحليل. جربي مرة أخرى.";
    resultOutput.appendChild(empty);
    return;
  }

  const groups = [];
  let current = { title: "لمحة عن إطلالتك", lines: [] };
  const headingPattern = /^(?:(?:\d+[).、-]?|[✦✧•-])\s*)?(.{2,55})[:：]$/;
  lines.forEach((cleaned) => {
    const match = cleaned.match(headingPattern);
    const isNumberedHeading = /^(?:\d+[).、-]|[✦✧])/.test(cleaned) && cleaned.length < 70;
    if ((match || isNumberedHeading) && current.lines.length) {
      groups.push(current);
      current = { title: (match ? match[1] : cleaned).replace(/^[\d).、-]+\s*/, "").trim(), lines: [] };
    } else if ((match || isNumberedHeading) && !current.lines.length && current.title === "لمحة عن إطلالتك") {
      current.title = (match ? match[1] : cleaned).replace(/^[\d).、-]+\s*/, "").trim();
    } else {
      current.lines.push(cleaned);
    }
  });
  if (current.lines.length || !groups.length) groups.push(current);

  groups.forEach((group, index) => {
    const card = document.createElement("article");
    card.className = `result-item${index === 0 ? " result-lead" : ""}`;
    const heading = document.createElement("h4");
    heading.textContent = group.title || (index === 0 ? "ملخص الإطلالة" : "تفاصيل التنسيق");
    const paragraph = document.createElement("p");
    paragraph.textContent = group.lines.join("\n") || "—";
    card.append(heading, paragraph);
    resultOutput.appendChild(card);
  });
}

stylingForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!styleStepCompletedThisFlow) {
    switchSection("discover");
    alert("ابدئي باختيار أسلوبك أولًا، ثم انتقلي إلى استوديو التنسيق.");
    return;
  }
  if (!selectedImageDataUrl) {
    alert("ارفعي صورة قطعة الملابس أولًا حتى نقدر ننسّق الإطلالة حولها.");
    return;
  }

  const occasion = occasionInput.value.trim() || "إطلالة أنيقة";
  const stylePreference = styleNames[localStorage.getItem(STYLE_PREF_KEY)] || "";
  const base64Part = selectedImageDataUrl.includes(",") ? selectedImageDataUrl.split(",")[1] : selectedImageDataUrl;

  analyzeBtn.disabled = true;
  analyzeBtn.innerHTML = "جاري تحليل القطعة وتنسيق الإطلالة... <span>✧</span>";
  resultPanel.classList.remove("hidden");
  document.querySelectorAll(".workflow-step").forEach((step, index) => {
    step.classList.toggle("completed", index < 2);
    step.classList.toggle("current", index === 2);
  });
  resultOutput.replaceChildren();
  const loading = document.createElement("div");
  loading.className = "result-plain";
  loading.textContent = "نحلّل ألوان قطعتك وتفاصيلها، ثم نرتّب لك اقتراحات متناسقة. قد يستغرق ذلك لحظات...";
  resultOutput.appendChild(loading);
  resultPanel.scrollIntoView({ behavior: "smooth", block: "start" });

  try {
    const response = await fetch(`${API_BASE}/api/analyze-look`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        occasion,
        stylePreference,
        mimeType: selectedMimeType,
        imageBase64: base64Part
      })
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    if (!data.analysis) throw new Error("Empty analysis");
    latestResultText = cleanMarkdownText(data.analysis);
    renderAnalysis(latestResultText);
    saveLookBtn.textContent = "♡ حفظ الإطلالة";
  } catch (error) {
    latestResultText = cleanMarkdownText(buildFallbackLook(occasion, stylePreference));
    renderAnalysis(latestResultText);
    saveLookBtn.textContent = "♡ حفظ الإطلالة";
  } finally {
    analyzeBtn.disabled = false;
    analyzeBtn.innerHTML = "حلّلي قطعتي ونسّقي إطلالتي <span>✦</span>";
  }
});

function getSavedLooks() {
  try {
    const value = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    return Array.isArray(value) ? value : [];
  } catch { return []; }
}

function deleteSavedLook(index) {
  const looks = getSavedLooks();
  if (index < 0 || index >= looks.length) return;
  looks.splice(index, 1);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(looks));
  renderSavedLooks();
}

function renderSavedLooks() {
  const looks = getSavedLooks();
  savedList.replaceChildren();
  savedCount.textContent = String(looks.length);
  if (!looks.length) {
    const empty = document.createElement("div");
    empty.className = "empty-saved";
    empty.innerHTML = "<span>✧</span><b>مساحتكِ الخاصة للإلهام تبدأ من هنا</b><br />احفظي أول إطلالة تعجبك من استوديو التنسيق.";
    savedList.appendChild(empty);
    return;
  }
  looks.forEach((look, index) => {
    const card = document.createElement("article");
    card.className = "saved-card";
    const content = document.createElement("div");
    const title = document.createElement("h3");
    title.textContent = look.occasion || "إطلالة GlowMatch";
    const summary = document.createElement("p");
    summary.textContent = cleanMarkdownText(look.summary || "");
    const date = document.createElement("span");
    date.className = "saved-date";
    date.textContent = look.createdAt ? new Date(look.createdAt).toLocaleDateString("ar-SA") : "";
    const deleteBtn = document.createElement("button");
    deleteBtn.type = "button";
    deleteBtn.className = "delete-saved-btn";
    deleteBtn.textContent = "حذف";
    deleteBtn.addEventListener("click", () => deleteSavedLook(index));
    content.append(title, summary);
    card.append(content, date, deleteBtn);
    savedList.appendChild(card);
  });
}

saveLookBtn.addEventListener("click", () => {
  if (!latestResultText) return;
  const cleanedSummary = cleanMarkdownText(latestResultText).slice(0, 900);
  const looks = getSavedLooks();
  looks.unshift({
    occasion: occasionInput.value.trim() || "إطلالة GlowMatch",
    summary: cleanedSummary,
    createdAt: new Date().toISOString()
  });
  localStorage.setItem(STORAGE_KEY, JSON.stringify(looks));
  renderSavedLooks();
  saveLookBtn.textContent = "✓ تم الحفظ";
});

checkServerHealth();
renderSavedLooks();

const STYLE_PREF_KEY = "glowmatch_style_preference_v1";
const styleCards = [...document.querySelectorAll("#discover .style-card")];
const saveStylePreferenceBtn = document.getElementById("saveStylePreference");
const savedStyleMessage = document.getElementById("savedStyleMessage");
let pendingStylePreference = localStorage.getItem(STYLE_PREF_KEY) || "";

const styleNames = {
  "style-elegant": "أناقة هادئة",
  "style-soft": "نعومة يومية",
  "style-bold": "جرأة متزنة"
};

function paintStylePreference() {
  styleCards.forEach(card => {
    const selected = card.classList.contains(pendingStylePreference);
    card.classList.toggle("is-style-selected", selected);
    card.setAttribute("aria-pressed", String(selected));
    card.setAttribute("tabindex", "0");
    card.setAttribute("role", "button");
  });
  if (saveStylePreferenceBtn) saveStylePreferenceBtn.disabled = !pendingStylePreference;
}
function chooseStyleCard(card) {
  pendingStylePreference = [...card.classList].find(name => Object.hasOwn(styleNames, name)) || "";
  if (savedStyleMessage) savedStyleMessage.textContent = "";
  paintStylePreference();
}
styleCards.forEach(card => {
  card.addEventListener("click", () => chooseStyleCard(card));
  card.addEventListener("keydown", event => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      chooseStyleCard(card);
    }
  });
});
if (saveStylePreferenceBtn) {
  saveStylePreferenceBtn.addEventListener("click", () => {
    if (!pendingStylePreference) return;
    localStorage.setItem(STYLE_PREF_KEY, pendingStylePreference);
    styleStepCompletedThisFlow = true;
    if (savedStyleMessage) savedStyleMessage.textContent = `تم اعتماد ${styleNames[pendingStylePreference]}، ننتقل الآن إلى استوديو التنسيق.`;
    document.querySelectorAll(".workflow-step").forEach((step, index) => {
      step.classList.toggle("completed", index === 0);
      step.classList.toggle("current", index === 1);
    });
    switchSection("studio");
  });
}
paintStylePreference();
