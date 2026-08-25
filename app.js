(function () {
  "use strict";

  const config = window.FUTEBOLEROS_CONFIG || window.MAISHORAS_CONFIG || {};
  const STORAGE_PREFIX = "futeboleros_inscricao_";
  const state = { client: null, racha: null, lists: emptyLists(), channel: null, refreshTimer: null };

  const el = {
    form: document.querySelector("#signup-form"), name: document.querySelector("#player-name"),
    signup: document.querySelector("#signup-button"), alert: document.querySelector("#global-alert"),
    confirmation: document.querySelector("#confirmation"), already: document.querySelector("#already-message"),
    status: document.querySelector("#status-badge"), rachaName: document.querySelector("#racha-name"),
    refresh: document.querySelector("#refresh-button"), share: document.querySelector("#share-button"),
    copy: document.querySelector("#copy-button"), feedback: document.querySelector("#share-feedback")
  };

  function emptyLists() { return { goleiros: [], titulares: [], reservas: [], espera: [] }; }
  function configured() {
    return config.SUPABASE_URL && config.SUPABASE_PUBLISHABLE_KEY &&
      !config.SUPABASE_URL.includes("COLE_") && !config.SUPABASE_PUBLISHABLE_KEY.includes("COLE_");
  }
  function normalizeName(value) { return value.trim().replace(/\s+/g, " "); }
  function safeStorageGet(key) { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } }
  function safeStorageSet(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch (error) { console.warn("localStorage indisponível:", error); } }
  function storageKey(rachaId) { return `${STORAGE_PREFIX}${rachaId}`; }
  function formatTime(value, milliseconds = true) {
    if (!value) return "—";
    const date = new Date(value);
    const base = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false }).format(date).replace(",", " às");
    return milliseconds ? `${base}.${String(date.getMilliseconds()).padStart(3, "0")}` : base;
  }
  function categoryLabel(category) { return ({ titular: "Titular", reserva: "Reserva", espera: "Lista de espera" })[category] || category; }

  function showAlert(message, type = "error") {
    el.alert.textContent = message; el.alert.className = `alert ${type}`; el.alert.hidden = false;
  }
  function clearAlert() { el.alert.hidden = true; }
  function setSignupLoading(loading) {
    el.signup.disabled = loading || !state.racha || state.racha.status !== "aberto" || Boolean(savedSignup());
    el.name.disabled = loading || !state.racha || state.racha.status !== "aberto" || Boolean(savedSignup());
    el.signup.querySelector(".button-label").textContent = loading ? "Inscrevendo..." : "Inscrever-se";
    el.signup.querySelector(".spinner").hidden = !loading;
  }
  function savedSignup() { return state.racha ? safeStorageGet(storageKey(state.racha.id)) : null; }

  function renderList(targetId, items, emptyText) {
    const list = document.querySelector(`#${targetId}`); list.replaceChildren();
    if (!items.length) {
      const item = document.createElement("li"); item.className = "empty-item"; item.textContent = emptyText; list.append(item); return;
    }
    items.forEach((player) => {
      const item = document.createElement("li");
      const position = document.createElement("span"); position.className = "player-position"; position.textContent = player.posicao;
      const name = document.createElement("span"); name.className = "player-name"; name.textContent = player.nome;
      item.append(position, name);
      if (player.pagamento) {
        const payment = document.createElement("span"); payment.className = `payment-badge ${player.pagamento === "pago" ? "paid" : "pending"}`;
        payment.textContent = player.pagamento === "pago" ? "Pago" : "Pendente"; item.append(payment);
      }
      list.append(item);
    });
  }

  function render() {
    const { goleiros, titulares, reservas, espera } = state.lists;
    const counts = [["keepers", goleiros.length, 4], ["starters", titulares.length, 20], ["reserves", reservas.length, 4]];
    counts.forEach(([name, count, max]) => {
      document.querySelector(`#${name}-count`).textContent = `${count}/${max}`;
      document.querySelector(`#stat-${name}`).textContent = `${count}/${max}`;
    });
    document.querySelector("#waiting-count").textContent = espera.length;
    document.querySelector("#stat-waiting").textContent = espera.length;
    const vacancies = Math.max(0, 20 - titulares.length);
    document.querySelector("#starter-vacancies").textContent = vacancies === 1 ? "1 vaga" : `${vacancies} vagas`;
    renderList("keepers-list", goleiros, "Nenhum goleiro definido.");
    renderList("starters-list", titulares, "Nenhum titular inscrito.");
    renderList("reserves-list", reservas, "Nenhum reserva inscrito.");
    renderList("waiting-list", espera, "A lista de espera está vazia.");
  }

  function renderRacha() {
    if (!state.racha) {
      el.rachaName.textContent = "Nenhuma edição disponível"; el.status.className = "status-badge closed";
      el.status.innerHTML = "<span></span> Indisponível"; setSignupLoading(false); return;
    }
    el.rachaName.textContent = state.racha.nome;
    const open = state.racha.status === "aberto";
    el.status.className = `status-badge ${open ? "open" : "closed"}`;
    el.status.innerHTML = `<span></span> ${open ? "Inscrições abertas" : "Inscrições encerradas"}`;
    if (!open) showAlert("As inscrições estão encerradas. A lista continua disponível para consulta.", "info");
    else if (el.alert.classList.contains("info")) clearAlert();
    const saved = savedSignup();
    if (saved) showConfirmation(saved, true);
    setSignupLoading(false);
  }

  function showConfirmation(data, restored = false) {
    document.querySelector("#confirmation-name").textContent = data.nome;
    document.querySelector("#confirmation-position").textContent = `${categoryLabel(data.categoria)} — posição ${data.posicao}`;
    const time = document.querySelector("#confirmation-time"); time.textContent = formatTime(data.created_at); time.dateTime = data.created_at;
    el.confirmation.hidden = false; el.already.hidden = !restored;
    if (!restored) el.confirmation.focus({ preventScroll: true });
  }

  async function loadList({ quiet = false } = {}) {
    if (!quiet) el.refresh.classList.add("rotating");
    const { data, error } = await state.client.rpc("obter_lista_publica");
    el.refresh.classList.remove("rotating");
    if (error) { console.error("Erro ao carregar lista:", error); showAlert("Não foi possível atualizar a lista. Tente novamente."); return false; }
    state.racha = data?.racha || null; state.lists = data?.listas || emptyLists();
    renderRacha(); render();
    document.querySelector("#last-sync").textContent = `Atualizada em ${formatTime(data?.consultado_em, false)}`;
    return true;
  }

  function scheduleRefresh() {
    clearTimeout(state.refreshTimer);
    state.refreshTimer = setTimeout(() => loadList({ quiet: true }), 180);
  }
  function subscribeRealtime() {
    if (state.channel) state.client.removeChannel(state.channel);
    state.channel = state.client.channel("lista-publica")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "lista_eventos" }, scheduleRefresh)
      .subscribe((status) => { if (status === "CHANNEL_ERROR") console.error("Falha na conexão Realtime."); });
  }

  el.form.addEventListener("submit", async (event) => {
    event.preventDefault(); clearAlert();
    const name = normalizeName(el.name.value); const errorEl = document.querySelector("#name-error"); errorEl.textContent = "";
    if (name.length < 2) { errorEl.textContent = "Digite um nome com pelo menos 2 caracteres."; el.name.focus(); return; }
    if (name.length > 80) { errorEl.textContent = "O nome deve ter no máximo 80 caracteres."; el.name.focus(); return; }
    if (savedSignup()) { showAlert("Você já realizou uma inscrição neste dispositivo.", "info"); return; }
    await loadList({ quiet: true });
    if (!state.racha || state.racha.status !== "aberto") { showAlert("As inscrições estão encerradas.", "info"); return; }
    setSignupLoading(true);
    try {
      const { data, error } = await state.client.rpc("realizar_inscricao", { p_nome: name });
      if (error) throw error;
      safeStorageSet(storageKey(data.racha_id), data); showConfirmation(data); el.already.hidden = false; el.name.value = "";
      await loadList({ quiet: true });
    } catch (error) {
      console.error("Erro técnico na inscrição:", error);
      const closed = error?.message?.includes("INSCRICOES_ENCERRADAS") || error?.message?.includes("RACHA_INDISPONIVEL");
      showAlert(closed ? "As inscrições estão encerradas." : "Não foi possível realizar sua inscrição. Tente novamente.");
    } finally { setSignupLoading(false); }
  });

  function buildShareText(data) {
    const lists = data.listas || emptyLists();
    const section = (icon, title, items, max) => {
      const count = max ? `${items.length}/${max}` : items.length;
      const names = items.length ? items.map((p, i) => `${i + 1}. ${p.nome}${p.pagamento ? ` — ${p.pagamento === "pago" ? "PAGO" : "PENDENTE"}` : ""}`).join("\n") : "— Nenhum nome —";
      return `${icon} ${title} — ${count}\n\n${names}`;
    };
    return [`FUTEBOLEROS OFC ⚽`, data.racha?.nome || "Lista do racha", section("🧤", "GOLEIROS", lists.goleiros, 4), section("⚽", "TITULARES", lists.titulares, 20), section("🟡", "RESERVAS", lists.reservas, 4), section("⏳", "LISTA DE ESPERA", lists.espera), `Lista atualizada em:\n${formatTime(data.consultado_em, false)}`].join("\n\n");
  }
  async function freshShareText() {
    const { data, error } = await state.client.rpc("obter_lista_publica");
    if (error) throw error; return buildShareText(data);
  }
  async function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
    const area = document.createElement("textarea"); area.value = text; area.style.position = "fixed"; area.style.opacity = "0";
    document.body.append(area); area.select(); document.execCommand("copy"); area.remove();
  }
  el.copy.addEventListener("click", async () => {
    el.feedback.textContent = "Atualizando lista...";
    try { await copyText(await freshShareText()); el.feedback.textContent = "Lista copiada!"; }
    catch (error) { console.error(error); el.feedback.textContent = "Não foi possível copiar a lista."; }
  });
  el.share.addEventListener("click", async () => {
    el.feedback.textContent = "Atualizando lista...";
    try {
      const text = await freshShareText();
      if (navigator.share) { await navigator.share({ title: "Futeboleiros OFC", text }); el.feedback.textContent = "Lista compartilhada."; }
      else { await copyText(text); el.feedback.textContent = "Lista copiada para a área de transferência."; }
    } catch (error) { if (error?.name !== "AbortError") { console.error(error); el.feedback.textContent = "Não foi possível compartilhar a lista."; } else el.feedback.textContent = ""; }
  });
  el.refresh.addEventListener("click", () => loadList());
  window.addEventListener("beforeunload", () => { if (state.channel) state.client.removeChannel(state.channel); });

  async function init() {
    if (!configured() || !window.supabase) { showAlert("O sistema ainda não foi conectado ao banco de dados."); return; }
    state.client = window.supabase.createClient(config.SUPABASE_URL, config.SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
    await loadList(); subscribeRealtime();
  }
  init();
})();
