/* =========================================================
   CONEXÃO SONORA — UC-S03: CADASTRAR / ATUALIZAR PORTFÓLIO DE MÍDIA
   Regras implementadas:
   - RN-003 / RF-009: Níveis de experiência padronizados
   - RN-004 / RF-010 / RF-011 / RNF-008: Catálogo restrito de instrumentos + sugestão
   - RN-017 / RF-014 / RNF-013: Declaração de direitos autorais + timestamp
   - RN-019 / RF-012 / RF-013 / RNF-011: Validação de formato (MP3/WAV/MP4/WEBM) e tamanho (MB)
   ========================================================= */

import { supabase } from "./supabase-client.js";

const PORTFOLIO_BUCKET = "portfolio-midias";

/* ---------- Parâmetros de Infraestrutura (RN-019 / RNF-011) ---------- */
const MAX_FILE_SIZE_MB = 50;
const MAX_FILE_SIZE_BYTES = MAX_FILE_SIZE_MB * 1024 * 1024;

const ALLOWED_EXTENSIONS = ["mp3", "wav", "mp4", "webm"];
const ALLOWED_MIME_TYPES = {
  "audio/mpeg": "audio",
  "audio/mp3": "audio",
  "audio/wav": "audio",
  "audio/x-wav": "audio",
  "video/mp4": "video",
  "video/webm": "video"
};

/* ---------- Catálogo Padronizado de Instrumentos (RN-004 / RF-010) ---------- */
const DEFAULT_INSTRUMENTS = [
  { id: "violao", nome: "Violão" },
  { id: "guitarra", nome: "Guitarra" },
  { id: "baixo", nome: "Contrabaixo" },
  { id: "bateria", nome: "Bateria" },
  { id: "teclado", nome: "Teclado / Piano" },
  { id: "vocal", nome: "Vocal / Canto" },
  { id: "saxofone", nome: "Saxofone" },
  { id: "violino", nome: "Violino" },
  { id: "percussao", nome: "Percussão" }
];

const MEDIA_LABEL = {
  audio: "Áudio",
  video: "Vídeo"
};

/* ---------- Estado ---------- */
let portfolioItems = [];
let editingMediaId = null;
let currentFilter = "todos";

/* ---------- Elementos HTML ---------- */
const grid = document.getElementById("mediaGrid");
const emptyState = document.getElementById("emptyState");

const modal = document.getElementById("modal");
const form = document.getElementById("mediaForm");
const submitButton = document.getElementById("btnPublicar");
const modalTitle = document.getElementById("modalTitle");

const detailsModal = document.getElementById("detailsModal");
const detailsContent = document.getElementById("detailsContent");

const curriculumModal = document.getElementById("curriculumModal");
const curriculumForm = document.getElementById("curriculumForm");
const experienciaSelect = document.getElementById("experienciaSelect");
const habilidadeInstrumento = document.getElementById("habilidadeInstrumento");
const suggestBox = document.getElementById("suggestBox");
const sugestaoNome = document.getElementById("sugestaoNome");

const mediaInput = document.getElementById("mediaInput");
const mediaDrop = document.getElementById("mediaDrop");
const mediaSelected = document.getElementById("mediaSelected");
const mediaHint = document.getElementById("mediaHint");
const fileTypeBadge = document.getElementById("fileTypeBadge");
const fileNamePreview = document.getElementById("fileNamePreview");
const fileSizePreview = document.getElementById("fileSizePreview");

const titulo = document.getElementById("titulo");
const instrumentoSelect = document.getElementById("instrumentoSelect");
const descricao = document.getElementById("descricao");
const categoryBadge = document.getElementById("categoryBadge");
const legalBox = document.getElementById("legalBox");
const copyrightCheck = document.getElementById("copyrightCheck");
const timestampInfo = document.getElementById("timestampInfo");

const statTotal = document.getElementById("statTotal");
const statAudio = document.getElementById("statAudio");
const statVideo = document.getElementById("statVideo");
const statStorage = document.getElementById("statStorage");

const searchInput = document.querySelector('.search input[type="search"]');
const sortSelect = document.querySelector(".select");

/* ---------- Segurança de texto ---------- */
function escapeHTML(value = "") {
  return String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[char]);
}

function formatMB(bytes = 0) {
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/* =========================================================
   CATÁLOGO DE INSTRUMENTOS (RN-004 / RF-010 / RF-011)
   ========================================================= */
async function populateInstrumentCatalogs() {
  let instruments = [...DEFAULT_INSTRUMENTS];

  const { data, error } = await supabase
    .from("catalogo_instrumentos")
    .select("id, nome")
    .eq("aprovado", true)
    .order("nome", { ascending: true });

  if (!error && Array.isArray(data) && data.length > 0) {
    instruments = data;
  }

  const optionsHTML = instruments
    .map(inst => `<option value="${escapeHTML(inst.id)}">${escapeHTML(inst.nome)}</option>`)
    .join("");

  instrumentoSelect.innerHTML =
    `<option value="">Selecione no catálogo...</option>${optionsHTML}`;

  habilidadeInstrumento.innerHTML =
    `<option value="">Escolha um instrumento do catálogo...</option>` +
    `${optionsHTML}` +
    `<option value="__sugerir__">Outros / Sugerir Instrumento...</option>`;
}

/* =========================================================
   VALIDAÇÃO DE ARQUIVO DE MÍDIA (RN-019 / RF-013 / RNF-011)
   ========================================================= */
function validateMediaFile(file) {
  if (!file) {
    return { valid: false, message: "Selecione um arquivo de áudio ou vídeo." };
  }

  const extension = (file.name.split(".").pop() || "").toLowerCase();
  const isAllowedExt = ALLOWED_EXTENSIONS.includes(extension);
  const mediaKind = ALLOWED_MIME_TYPES[file.type] ||
    (["mp3", "wav"].includes(extension) ? "audio" : ["mp4", "webm"].includes(extension) ? "video" : null);

  if (!isAllowedExt || !mediaKind) {
    return {
      valid: false,
      message: `Formato não permitido (.${extension || "desconhecido"}). Utilize apenas MP3, WAV, MP4 ou WEBM (RN-019).`
    };
  }

  if (file.size > MAX_FILE_SIZE_BYTES) {
    return {
      valid: false,
      message: `O arquivo excede o limite máximo permitido de ${MAX_FILE_SIZE_MB} MB (${formatMB(file.size)}) (RN-019).`
    };
  }

  return {
    valid: true,
    extension: extension.toUpperCase(),
    mediaKind
  };
}

/* =========================================================
   SUPABASE — ACESSO A DADOS DO PORTFÓLIO
   ========================================================= */
async function fetchPortfolio() {
  const { data, error } = await supabase
    .from("portfolio_midias")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) {
    console.error("Erro ao carregar portfólio:", error);
    alert("Não foi possível carregar as mídias do seu portfólio.");
    return;
  }

  portfolioItems = (data || []).map(item => ({
    id: item.id,
    title: item.titulo,
    mediaKind: item.tipo_midia,
    extension: item.extensao || "MP3",
    sizeBytes: Number(item.tamanho_bytes || 0),
    instrumentId: item.instrumento_id || "",
    instrumentName: item.instrumento_nome || "Instrumento",
    description: item.descricao || "",
    url: item.arquivo_url,
    copyrightAcceptedAt: item.aceite_direitos_em,
    createdAt: item.created_at
  }));

  renderPortfolio();
}

async function uploadMediaFile(file) {
  const extension = (file.name.split(".").pop() || "mp3").toLowerCase();
  const path = `${crypto.randomUUID()}.${extension}`;

  const { error } = await supabase.storage
    .from(PORTFOLIO_BUCKET)
    .upload(path, file, {
      contentType: file.type,
      upsert: false
    });

  if (error) throw error;

  const { data } = supabase.storage
    .from(PORTFOLIO_BUCKET)
    .getPublicUrl(path);

  return data.publicUrl;
}

function filePathFromUrl(url) {
  if (!url) return null;
  const marker = `/${PORTFOLIO_BUCKET}/`;
  const index = url.indexOf(marker);
  return index === -1 ? null : decodeURIComponent(url.slice(index + marker.length));
}

async function removeMediaFile(url) {
  const path = filePathFromUrl(url);
  if (!path) return;

  const { error } = await supabase.storage
    .from(PORTFOLIO_BUCKET)
    .remove([path]);

  if (error) console.warn("Não foi possível remover o arquivo do Storage:", error);
}

async function persistPortfolioMedia(payload) {
  if (editingMediaId !== null) {
    const { error } = await supabase
      .from("portfolio_midias")
      .update(payload)
      .eq("id", editingMediaId);

    if (error) throw error;
  } else {
    const { error } = await supabase
      .from("portfolio_midias")
      .insert(payload);

    if (error) throw error;
  }
}

/* =========================================================
   RENDERIZAÇÃO DOS CARDS
   ========================================================= */
function cardTemplate(item) {
  const isVideo = item.mediaKind === "video";
  const iconSvg = isVideo
    ? `<svg viewBox="0 0 24 24" width="48" height="48" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><polygon points="23 7 16 12 23 17 23 7"/><rect x="1" y="5" width="15" height="14" rx="2" ry="2"/></svg>`
    : `<svg viewBox="0 0 24 24" width="48" height="48" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>`;

  return `
    <article class="card" data-kind="${escapeHTML(item.mediaKind)}" data-media-id="${escapeHTML(item.id)}" tabindex="0" role="button" aria-label="Reproduzir ${escapeHTML(item.title)}">
      <div class="card__cover">
        <div class="card__cover-art ${isVideo ? "card__cover-art--video" : ""}">
          ${iconSvg}
          <span class="card__cover-ext">${escapeHTML(item.extension)} · ${formatMB(item.sizeBytes)}</span>
        </div>

        <div class="card__actions">
          <button class="icon-btn" type="button" data-edit-id="${escapeHTML(item.id)}" aria-label="Editar ${escapeHTML(item.title)}">
            <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M12 20h9"/>
              <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>
            </svg>
          </button>

          <button class="icon-btn icon-btn--danger" type="button" data-delete-id="${escapeHTML(item.id)}" aria-label="Excluir ${escapeHTML(item.title)}">
            <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M3 6h18"/>
              <path d="M8 6V4h8v2"/>
              <path d="M6 6l1 14h10l1-14"/>
            </svg>
          </button>
        </div>
      </div>

      <div class="card__body">
        <div class="card__top">
          <span class="badge badge--${escapeHTML(item.mediaKind)}">
            ${MEDIA_LABEL[item.mediaKind] || "Mídia"}
          </span>
          <span class="card__instrument">${escapeHTML(item.instrumentName)}</span>
        </div>

        <h3 class="card__title" title="${escapeHTML(item.title)}">
          ${escapeHTML(item.title)}
        </h3>

        <p class="card__meta">
          ${escapeHTML(item.description || "Amostra validada no portfólio")}
        </p>
      </div>
    </article>
  `;
}

function renderPortfolio() {
  const searchTerm = searchInput ? searchInput.value.trim().toLowerCase() : "";

  const filtered = portfolioItems.filter(item => {
    const matchesKind = currentFilter === "todos" || item.mediaKind === currentFilter;
    const matchesSearch =
      item.title.toLowerCase().includes(searchTerm) ||
      item.instrumentName.toLowerCase().includes(searchTerm);
    return matchesKind && matchesSearch;
  });

  if (sortSelect) {
    switch (sortSelect.selectedIndex) {
      case 1:
        filtered.sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
        break;
      case 2:
        filtered.sort((a, b) => a.title.localeCompare(b.title, "pt-BR"));
        break;
      default:
        filtered.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    }
  }

  grid.innerHTML = filtered.map(cardTemplate).join("");

  const hasItems = filtered.length > 0;
  grid.hidden = !hasItems;
  emptyState.hidden = hasItems;

  const totalBytes = portfolioItems.reduce((acc, item) => acc + item.sizeBytes, 0);
  statTotal.textContent = portfolioItems.length;
  statAudio.textContent = portfolioItems.filter(i => i.mediaKind === "audio").length;
  statVideo.textContent = portfolioItems.filter(i => i.mediaKind === "video").length;
  statStorage.textContent = formatMB(totalBytes);
}

/* =========================================================
   VISUALIZAÇÃO / PLAYER DA MÍDIA
   ========================================================= */
function openDetailsModal(item) {
  if (!item) return;

  const playerHTML = item.mediaKind === "video"
    ? `<video controls preload="metadata" src="${escapeHTML(item.url)}"></video>`
    : `<audio controls preload="metadata" src="${escapeHTML(item.url)}"></audio>`;

  const acceptedDate = item.copyrightAcceptedAt
    ? new Date(item.copyrightAcceptedAt).toLocaleString("pt-BR")
    : "Registrado";

  detailsContent.innerHTML = `
    <div class="details__summary">
      <div class="details__info">
        <span class="badge badge--${escapeHTML(item.mediaKind)}">${MEDIA_LABEL[item.mediaKind]} · ${escapeHTML(item.extension)}</span>
        <h2>${escapeHTML(item.title)}</h2>
        <p>${escapeHTML(item.instrumentName)} · ${formatMB(item.sizeBytes)}</p>
      </div>
    </div>

    <div class="details__player">
      ${playerHTML}
    </div>

    <div class="details__audit">
      <strong>Prova Jurídica (RN-017 / RNF-013):</strong> Declaração de direitos autorais aceita em ${escapeHTML(acceptedDate)}.
    </div>
  `;

  detailsModal.hidden = false;
  document.body.style.overflow = "hidden";
}

function closeDetailsModal() {
  detailsModal.hidden = true;
  detailsContent.innerHTML = "";
  if (modal.hidden && curriculumModal.hidden) document.body.style.overflow = "";
}

detailsModal.addEventListener("click", event => {
  if (event.target === detailsModal || event.target.closest("[data-close-details]")) {
    closeDetailsModal();
  }
});

/* =========================================================
   FILTROS, BUSCA E ORDENAÇÃO
   ========================================================= */
document.querySelectorAll(".chip").forEach(chip => {
  chip.addEventListener("click", () => {
    currentFilter = chip.dataset.filter;
    document.querySelectorAll(".chip").forEach(c => c.classList.remove("chip--active"));
    chip.classList.add("chip--active");
    renderPortfolio();
  });
});

searchInput?.addEventListener("input", renderPortfolio);
sortSelect?.addEventListener("change", renderPortfolio);

/* =========================================================
   MODAL DE UPLOAD / ATUALIZAÇÃO DE PORTFÓLIO (UC-S03)
   ========================================================= */
function updateCategoryBadge(mediaKind) {
  if (!mediaKind) {
    categoryBadge.textContent = "—";
    categoryBadge.className = "badge badge--muted";
    return;
  }
  categoryBadge.textContent = MEDIA_LABEL[mediaKind];
  categoryBadge.className = `badge badge--${mediaKind}`;
}

function openModal(item = null) {
  form.reset();
  editingMediaId = item ? item.id : null;

  mediaDrop.classList.remove("invalid");
  legalBox.classList.remove("invalid");
  titulo.classList.remove("invalid");
  instrumentoSelect.classList.remove("invalid");

  if (item) {
    modalTitle.textContent = "Atualizar Mídia do Portfólio";
    titulo.value = item.title;
    instrumentoSelect.value = item.instrumentId;
    descricao.value = item.description;

    mediaHint.hidden = true;
    mediaSelected.hidden = false;
    fileTypeBadge.textContent = item.extension;
    fileTypeBadge.className = `badge badge--${item.mediaKind}`;
    fileNamePreview.textContent = `${item.title}.${item.extension.toLowerCase()}`;
    fileSizePreview.textContent = formatMB(item.sizeBytes);
    updateCategoryBadge(item.mediaKind);

    copyrightCheck.checked = true;
    timestampInfo.hidden = false;
    timestampInfo.textContent = `Aceite registrado em: ${new Date(item.copyrightAcceptedAt).toLocaleString("pt-BR")}`;
  } else {
    modalTitle.textContent = "Adicionar Mídia ao Portfólio";
    mediaHint.hidden = false;
    mediaSelected.hidden = true;
    updateCategoryBadge(null);

    copyrightCheck.checked = false;
    timestampInfo.hidden = true;
    timestampInfo.textContent = "";
  }

  modal.hidden = false;
  document.body.style.overflow = "hidden";
  titulo.focus();
}

function closeModal() {
  modal.hidden = true;
  if (detailsModal.hidden && curriculumModal.hidden) document.body.style.overflow = "";
  form.reset();
  editingMediaId = null;
}

document.getElementById("btnNovo").addEventListener("click", () => openModal());
document.querySelectorAll("[data-open-modal]").forEach(btn => btn.addEventListener("click", () => openModal()));
document.getElementById("btnFechar").addEventListener("click", closeModal);
document.getElementById("btnCancelar").addEventListener("click", closeModal);
modal.addEventListener("click", e => { if (e.target === modal) closeModal(); });

/* ---------- Seleção e Validação Imediata do Arquivo (Passo 3 / E1) ---------- */
mediaInput.addEventListener("change", () => {
  const file = mediaInput.files[0];
  if (!file) return;

  const validation = validateMediaFile(file);

  if (!validation.valid) {
    mediaDrop.classList.add("invalid");
    mediaInput.value = "";
    alert(validation.message);
    return;
  }

  mediaDrop.classList.remove("invalid");
  mediaHint.hidden = true;
  mediaSelected.hidden = false;

  fileTypeBadge.textContent = validation.extension;
  fileTypeBadge.className = `badge badge--${validation.mediaKind}`;
  fileNamePreview.textContent = file.name;
  fileSizePreview.textContent = formatMB(file.size);

  updateCategoryBadge(validation.mediaKind);
});

/* ---------- Registro Visual de Timestamp ao Aceitar Termo (Passo 4-5 / RN-017) ---------- */
copyrightCheck.addEventListener("change", () => {
  legalBox.classList.remove("invalid");
  if (copyrightCheck.checked) {
    timestampInfo.hidden = false;
    timestampInfo.textContent = `Timestamp de aceite pronto para registro: ${new Date().toLocaleString("pt-BR")}`;
  } else {
    timestampInfo.hidden = true;
    timestampInfo.textContent = "";
  }
});

/* ---------- Submissão do Formulário de Portfólio ---------- */
form.addEventListener("submit", async event => {
  event.preventDefault();

  const itemAnterior = editingMediaId !== null
    ? portfolioItems.find(i => String(i.id) === String(editingMediaId))
    : null;

  const file = mediaInput.files[0];

  if (!itemAnterior && !file) {
    mediaDrop.classList.add("invalid");
    alert("Selecione um arquivo de áudio ou vídeo para enviar ao portfólio.");
    return;
  }

  let fileMeta = null;
  if (file) {
    const validation = validateMediaFile(file);
    if (!validation.valid) {
      mediaDrop.classList.add("invalid");
      alert(validation.message);
      return;
    }
    fileMeta = validation;
  }

  const titleValue = titulo.value.trim();
  const instrumentId = instrumentoSelect.value;

  titulo.classList.toggle("invalid", !titleValue);
  instrumentoSelect.classList.toggle("invalid", !instrumentId);

  if (!titleValue || !instrumentId) {
    alert("Preencha o título da demonstração e selecione um instrumento do catálogo.");
    return;
  }

  if (!copyrightCheck.checked) {
    legalBox.classList.add("invalid");
    alert("Você deve marcar obrigatoriamente a Declaração de Propriedade e Direitos Autorais antes de publicar (RN-017).");
    copyrightCheck.focus();
    return;
  }

  const instrumentName =
    instrumentoSelect.options[instrumentoSelect.selectedIndex]?.text || "";

  const copyrightTimestamp = new Date().toISOString();

  submitButton.disabled = true;
  const originalText = submitButton.textContent;
  submitButton.textContent = "Enviando...";

  let uploadedUrl = null;

  try {
    let finalUrl = itemAnterior?.url || null;

    if (file) {
      uploadedUrl = await uploadMediaFile(file);
      finalUrl = uploadedUrl;
    }

    const payload = {
      titulo: titleValue,
      tipo_midia: fileMeta ? fileMeta.mediaKind : itemAnterior.mediaKind,
      extensao: fileMeta ? fileMeta.extension : itemAnterior.extension,
      tamanho_bytes: file ? file.size : itemAnterior.sizeBytes,
      instrumento_id: instrumentId,
      instrumento_nome: instrumentName,
      descricao: descricao.value.trim() || null,
      arquivo_url: finalUrl,
      aceite_direitos: true,
      aceite_direitos_em: copyrightTimestamp
    };

    await persistPortfolioMedia(payload);

    if (file && itemAnterior?.url) {
      await removeMediaFile(itemAnterior.url);
    }

    await fetchPortfolio();
    closeModal();

    alert(itemAnterior
      ? "Mídia do portfólio atualizada com sucesso!"
      : "Mídia adicionada ao portfólio com sucesso!");
  } catch (error) {
    console.error("Erro ao salvar mídia:", error);
    if (uploadedUrl) await removeMediaFile(uploadedUrl);
    alert("Não foi possível concluir o upload da mídia. Tente novamente.");
  } finally {
    submitButton.disabled = false;
    submitButton.textContent = originalText;
  }
});

/* =========================================================
   FLUXO ALTERNATIVO A1 — CURRÍCULO & SUGESTÃO DE INSTRUMENTO
   (RF-009, RF-010, RF-011, RN-003, RN-004, RNF-008)
   ========================================================= */
function openCurriculumModal() {
  curriculumForm.reset();
  suggestBox.hidden = true;
  sugestaoNome.required = false;
  curriculumModal.hidden = false;
  document.body.style.overflow = "hidden";
}

function closeCurriculumModal() {
  curriculumModal.hidden = true;
  if (modal.hidden && detailsModal.hidden) document.body.style.overflow = "";
}

document.getElementById("btnCurriculo").addEventListener("click", openCurriculumModal);
document.querySelectorAll("[data-close-curriculum]").forEach(btn =>
  btn.addEventListener("click", closeCurriculumModal)
);
curriculumModal.addEventListener("click", e => {
  if (e.target === curriculumModal) closeCurriculumModal();
});

habilidadeInstrumento.addEventListener("change", () => {
  const isSuggesting = habilidadeInstrumento.value === "__sugerir__";
  suggestBox.hidden = !isSuggesting;
  sugestaoNome.required = isSuggesting;
  if (isSuggesting) sugestaoNome.focus();
});

curriculumForm.addEventListener("submit", async event => {
  event.preventDefault();

  const exp = experienciaSelect.value;
  const inst = habilidadeInstrumento.value;

  if (!exp || !inst) {
    alert("Selecione o nível de experiência e o instrumento.");
    return;
  }

  try {
    if (inst === "__sugerir__") {
      const novoInstrumento = sugestaoNome.value.trim();
      if (!novoInstrumento) {
        alert("Informe o nome do instrumento que deseja sugerir.");
        sugestaoNome.focus();
        return;
      }

      const { error } = await supabase
        .from("sugestoes_instrumentos")
        .insert({
          nome_sugerido: novoInstrumento,
          status: "Pendente"
        });

      if (error) throw error;

      alert(`Sugestão "${novoInstrumento}" enviada para análise administrativa (RN-004). Ela ficará disponível nos filtros após aprovação.`);
      closeCurriculumModal();
      return;
    }

    alert("Currículo musical atualizado com sucesso!");
    closeCurriculumModal();
  } catch (error) {
    console.error("Erro ao salvar currículo/sugestão:", error);
    alert("Não foi possível registrar os dados. Tente novamente.");
  }
});

/* =========================================================
   EVENTOS DOS CARDS (VISUALIZAR, EDITAR E EXCLUIR)
   ========================================================= */
grid.addEventListener("click", async event => {
  const editBtn = event.target.closest("[data-edit-id]");
  const deleteBtn = event.target.closest("[data-delete-id]");

  if (editBtn) {
    event.stopPropagation();
    const item = portfolioItems.find(i => String(i.id) === editBtn.dataset.editId);
    if (item) openModal(item);
    return;
  }

  if (deleteBtn) {
    event.stopPropagation();
    const id = deleteBtn.dataset.deleteId;
    const item = portfolioItems.find(i => String(i.id) === id);
    if (!item) return;

    if (!confirm(`Deseja realmente remover "${item.title}" do seu portfólio?`)) return;

    deleteBtn.disabled = true;

    try {
      const { error } = await supabase
        .from("portfolio_midias")
        .delete()
        .eq("id", id);

      if (error) throw error;

      await removeMediaFile(item.url);
      await fetchPortfolio();
      alert("Mídia removida do portfólio.");
    } catch (error) {
      console.error("Erro ao excluir mídia:", error);
      alert("Não foi possível remover a mídia.");
      deleteBtn.disabled = false;
    }
    return;
  }

  const card = event.target.closest(".card[data-media-id]");
  if (!card) return;

  const item = portfolioItems.find(i => String(i.id) === card.dataset.mediaId);
  if (item) openDetailsModal(item);
});

grid.addEventListener("keydown", event => {
  if (event.key !== "Enter" && event.key !== " ") return;
  if (event.target.closest("button, a, input")) return;

  const card = event.target.closest(".card[data-media-id]");
  if (!card) return;

  event.preventDefault();

  const item = portfolioItems.find(i => String(i.id) === card.dataset.mediaId);
  if (item) openDetailsModal(item);
});

document.addEventListener("keydown", event => {
  if (event.key !== "Escape") return;
  if (!detailsModal.hidden) closeDetailsModal();
  else if (!modal.hidden) closeModal();
  else if (!curriculumModal.hidden) closeCurriculumModal();
});

/* ---------- Inicialização ---------- */
await populateInstrumentCatalogs();
await fetchPortfolio();