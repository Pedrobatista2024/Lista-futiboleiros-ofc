(function () {
  "use strict";
  const config = window.FUTEBOLEROS_CONFIG || window.MAISHORAS_CONFIG || {};
  const state = { client: null, data: null };
  const el = {
    loginView: document.querySelector("#login-view"), dashboard: document.querySelector("#dashboard-view"),
    loginForm: document.querySelector("#login-form"), alert: document.querySelector("#admin-alert"),
    dialog: document.querySelector("#confirm-dialog")
  };
  const normalize = (value) => value.trim().replace(/\s+/g, " ");
  const formatTime = (value) => new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }).format(new Date(value));
  function showAlert(message, type = "error") { el.alert.textContent = message; el.alert.className = `alert ${type}`; el.alert.hidden = false; el.alert.focus(); }
  function clearAlert() { el.alert.hidden = true; }
  async function rpc(name, params = {}) {
    const { data, error } = await state.client.rpc(name, params);
    if (error) { console.error(`Erro em ${name}:`, error); throw error; } return data;
  }
  async function confirmAction(title, message) {
    document.querySelector("#dialog-title").textContent = title; document.querySelector("#dialog-message").textContent = message;
    el.dialog.showModal(); return new Promise((resolve) => el.dialog.addEventListener("close", () => resolve(el.dialog.returnValue === "confirm"), { once: true }));
  }
  function miniButton(text, action, id, className = "") {
    const button = document.createElement("button"); button.type = "button"; button.className = `mini-button ${className}`; button.textContent = text;
    button.dataset.action = action; button.dataset.id = id; return button;
  }
  function renderKeepers() {
    const list = document.querySelector("#admin-keepers"); list.replaceChildren();
    const keepers = state.data.goleiros || []; const limit = state.data.racha.numero_times;
    document.querySelector("#admin-keeper-count").textContent = `${keepers.length}/${limit}`;
    document.querySelector("#keeper-limit-label").textContent = `Máximo de ${limit}`;
    document.querySelector("#keeper-form button").disabled = keepers.length >= limit;
    if (!keepers.length) { const li = document.createElement("li"); li.className = "empty-admin"; li.textContent = "Nenhum goleiro adicionado."; list.append(li); return; }
    keepers.forEach((keeper) => {
      const li = document.createElement("li"); const info = document.createElement("div"); info.className = "management-name"; info.textContent = keeper.nome;
      const actions = document.createElement("div"); actions.className = "mini-actions";
      actions.append(miniButton("Editar", "edit-keeper", keeper.id), miniButton("Remover", "remove-keeper", keeper.id, "remove")); li.append(info, actions); list.append(li);
    });
  }
  function renderPlayers() {
    const root = document.querySelector("#admin-players"); root.replaceChildren();
    [["Titulares", "titulares"], ["Reservas", "reservas"], ["Lista de espera", "espera"]].forEach(([label, key]) => {
      const players = state.data.listas[key] || []; const section = document.createElement("section"); section.className = "admin-group";
      const title = document.createElement("h3"); title.innerHTML = `<span>${label}</span><span>${players.length}</span>`; section.append(title);
      if (!players.length) { const empty = document.createElement("p"); empty.className = "empty-admin"; empty.textContent = "Nenhum jogador."; section.append(empty); }
      players.forEach((player) => {
        const row = document.createElement("div"); row.className = "admin-player";
        const info = document.createElement("div"); info.className = "admin-player-info";
        const pos = document.createElement("span"); pos.className = "admin-position"; pos.textContent = player.posicao;
        const copy = document.createElement("div"); copy.className = "management-name"; copy.textContent = player.nome;
        const meta = document.createElement("small"); meta.className = "management-meta"; meta.textContent = `Pagamento: ${player.pagamento === "pago" ? "pago" : "pendente"} · Ordem ${player.ordem} · ${formatTime(player.created_at)}`; copy.append(meta); info.append(pos, copy);
        const actions = document.createElement("div"); actions.className = "mini-actions";
        actions.append(miniButton(player.pagamento === "pago" ? "Marcar pendente" : "Marcar pago", "toggle-payment", player.id, player.pagamento === "pago" ? "paid" : "pending"));
        actions.append(miniButton("Remover", "remove-player", player.id, "remove"));
        row.append(info, actions); section.append(row);
      }); root.append(section);
    });
  }
  function render() {
    const racha = state.data.racha; document.querySelector("#admin-racha-name").textContent = racha.nome;
    document.querySelector("#admin-racha-status").textContent = racha.status === "aberto" ? "Inscrições abertas" : "Inscrições encerradas";
    document.querySelector("#toggle-racha").textContent = racha.status === "aberto" ? "Fechar inscrições" : "Abrir inscrições";
    document.querySelector("#current-racha-teams").value = racha.numero_times;
    renderKeepers(); renderPlayers();
  }
  async function loadDashboard() {
    try { state.data = await rpc("obter_painel_admin"); render(); clearAlert(); }
    catch { showAlert("Não foi possível carregar o painel. Confirme se este usuário está cadastrado como administrador."); }
  }
  async function showSession(session) {
    if (!session) { el.loginView.hidden = false; el.dashboard.hidden = true; return; }
    el.loginView.hidden = true; el.dashboard.hidden = false; document.querySelector("#admin-email").textContent = session.user.email; await loadDashboard();
  }
  el.loginForm.addEventListener("submit", async (event) => {
    event.preventDefault(); clearAlert(); const button = document.querySelector("#login-button"); button.disabled = true; button.textContent = "Entrando...";
    const { data, error } = await state.client.auth.signInWithPassword({ email: event.target.email.value.trim(), password: event.target.password.value });
    button.disabled = false; button.textContent = "Entrar";
    if (error) { console.error(error); showAlert("E-mail ou senha inválidos."); return; } await showSession(data.session);
  });
  document.querySelector("#logout-button").addEventListener("click", async () => { await state.client.auth.signOut(); state.data = null; await showSession(null); });
  document.querySelector("#toggle-racha").addEventListener("click", async () => {
    const opening = state.data.racha.status !== "aberto"; if (!await confirmAction(opening ? "Abrir inscrições?" : "Fechar inscrições?", opening ? "Novos jogadores poderão se inscrever imediatamente." : "Novas inscrições serão bloqueadas pelo banco.")) return;
    try { await rpc("admin_alterar_status_racha", { p_racha_id: state.data.racha.id, p_status: opening ? "aberto" : "fechado" }); await loadDashboard(); }
    catch { showAlert("Não foi possível alterar o status."); }
  });
  document.querySelector("#new-racha-button").addEventListener("click", () => { const form = document.querySelector("#new-racha-form"); form.hidden = !form.hidden; if (!form.hidden) document.querySelector("#new-racha-name").focus(); });
  document.querySelector("#new-racha-form").addEventListener("submit", async (event) => {
    event.preventDefault(); const name = normalize(document.querySelector("#new-racha-name").value); if (name.length < 2) return;
    const teams = Number.parseInt(document.querySelector("#new-racha-teams").value, 10);
    if (!Number.isInteger(teams) || teams < 2 || teams > 20) { showAlert("Informe um número de times entre 2 e 20."); return; }
    if (!await confirmAction("Criar nova edição?", `A edição atual será fechada. A nova edição terá ${teams} times e começará com a lista vazia.`)) return;
    try { await rpc("admin_criar_racha", { p_nome: name, p_numero_times: teams }); event.target.reset(); document.querySelector("#new-racha-teams").value = 4; event.target.hidden = true; await loadDashboard(); }
    catch { showAlert("Não foi possível criar a nova edição."); }
  });
  document.querySelector("#teams-form").addEventListener("submit", async (event) => {
    event.preventDefault(); const teams = Number.parseInt(document.querySelector("#current-racha-teams").value, 10);
    if (!Number.isInteger(teams) || teams < 2 || teams > 20) { showAlert("Informe um número de times entre 2 e 20."); return; }
    if (teams === state.data.racha.numero_times) return;
    if (!await confirmAction("Alterar número de times?", `A lista será recalculada para ${teams} times, preservando a ordem de todos os jogadores.`)) return;
    try { await rpc("admin_alterar_numero_times", { p_racha_id: state.data.racha.id, p_numero_times: teams }); await loadDashboard(); }
    catch (error) { showAlert(error.message?.includes("REMOVA_GOLEIROS_EXCEDENTES") ? `Remova os goleiros excedentes antes de reduzir para ${teams} times.` : "Não foi possível alterar o número de times."); }
  });
  document.querySelector("#keeper-form").addEventListener("submit", async (event) => {
    event.preventDefault(); const input = document.querySelector("#keeper-name"); const name = normalize(input.value); if (name.length < 2) return;
    try { await rpc("admin_adicionar_goleiro", { p_nome: name }); input.value = ""; await loadDashboard(); }
    catch (error) { showAlert(error.message?.includes("LIMITE_GOLEIROS") ? `O limite de ${state.data.racha.numero_times} goleiros foi atingido.` : "Não foi possível adicionar o goleiro."); }
  });
  document.querySelector("#player-form").addEventListener("submit", async (event) => {
    event.preventDefault(); const input = document.querySelector("#admin-player-name"); const name = normalize(input.value);
    if (name.length < 2) { showAlert("Digite um nome com pelo menos 2 caracteres."); input.focus(); return; }
    const button = event.target.querySelector("button"); button.disabled = true; button.textContent = "Adicionando...";
    try { await rpc("admin_adicionar_inscricao", { p_nome: name }); input.value = ""; await loadDashboard(); }
    catch { showAlert("Não foi possível adicionar o jogador."); }
    finally { button.disabled = false; button.textContent = "Adicionar"; }
  });
  document.querySelector("#admin-keepers").addEventListener("click", async (event) => {
    const button = event.target.closest("[data-action]"); if (!button) return; const keeper = state.data.goleiros.find((item) => item.id === button.dataset.id); if (!keeper) return;
    if (button.dataset.action === "edit-keeper") {
      const name = prompt("Novo nome do goleiro:", keeper.nome); if (name === null || normalize(name).length < 2) return;
      try { await rpc("admin_editar_goleiro", { p_goleiro_id: keeper.id, p_nome: normalize(name) }); await loadDashboard(); } catch { showAlert("Não foi possível editar o goleiro."); }
    } else if (await confirmAction("Remover goleiro?", `${keeper.nome} deixará de aparecer na lista.`)) {
      try { await rpc("admin_remover_goleiro", { p_goleiro_id: keeper.id }); await loadDashboard(); } catch { showAlert("Não foi possível remover o goleiro."); }
    }
  });
  document.querySelector("#admin-players").addEventListener("click", async (event) => {
    const button = event.target.closest('[data-action]'); if (!button) return;
    const all = [...state.data.listas.titulares, ...state.data.listas.reservas, ...state.data.listas.espera]; const player = all.find((item) => item.id === button.dataset.id); if (!player) return;
    if (button.dataset.action === "toggle-payment") {
      const nextStatus = player.pagamento === "pago" ? "pendente" : "pago";
      try { await rpc("admin_alterar_pagamento", { p_inscricao_id: player.id, p_pagamento: nextStatus }); await loadDashboard(); }
      catch { showAlert("Não foi possível alterar o pagamento."); }
      return;
    }
    if (button.dataset.action !== "remove-player") return;
    if (!await confirmAction("Remover jogador?", `${player.nome} será removido. Os jogadores seguintes serão promovidos automaticamente, preservando a ordem original.`)) return;
    try { await rpc("admin_remover_inscricao", { p_inscricao_id: player.id }); await loadDashboard(); } catch { showAlert("Não foi possível remover o jogador."); }
  });
  document.querySelector("#admin-refresh").addEventListener("click", loadDashboard);
  function formatShareTime(value) {
    return new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false }).format(new Date(value)).replace(",", " às");
  }
  function buildShareText(data) {
    const lists = data.listas || { goleiros: [], titulares: [], reservas: [], espera: [] };
    const teams = data.racha?.numero_times || 4;
    const section = (icon, title, items, max) => {
      const count = max ? `${items.length}/${max}` : items.length;
      const names = items.length
        ? items.map((player, index) => `${index + 1}. ${player.nome}${player.pagamento ? `\u00a0—\u00a0${player.pagamento === "pago" ? "PAGO" : "PENDENTE"}` : ""}`).join("\n")
        : "— Nenhum nome —";
      return `${icon} ${title} — ${count}\n\n${names}`;
    };
    return [
      "FUTEBOLEROS OFC ⚽", data.racha?.nome || "Lista do racha",
      section("🧤", "GOLEIROS", lists.goleiros, teams),
      section("⚽", "TITULARES", lists.titulares, teams * 5),
      section("🟡", "RESERVAS", lists.reservas, teams),
      section("⏳", "LISTA DE ESPERA", lists.espera),
      `Lista atualizada em:\n${formatShareTime(data.consultado_em)}`,
      `Inscreva-se em:\n${new URL("./", window.location.href).href}`
    ].join("\n\n");
  }
  async function getFreshShareText() { return buildShareText(await rpc("obter_lista_publica")); }
  async function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
    const area = document.createElement("textarea"); area.value = text; area.style.position = "fixed"; area.style.opacity = "0";
    document.body.append(area); area.select(); document.execCommand("copy"); area.remove();
  }
  const shareFeedback = document.querySelector("#admin-share-feedback");
  document.querySelector("#admin-copy-button").addEventListener("click", async () => {
    shareFeedback.textContent = "Atualizando lista...";
    try { await copyText(await getFreshShareText()); shareFeedback.textContent = "Lista copiada!"; }
    catch (error) { console.error(error); shareFeedback.textContent = "Não foi possível copiar a lista."; }
  });
  document.querySelector("#admin-share-button").addEventListener("click", async () => {
    shareFeedback.textContent = "Atualizando lista...";
    try {
      const text = await getFreshShareText();
      if (navigator.share) { await navigator.share({ title: "Futeboleiros OFC", text }); shareFeedback.textContent = "Lista compartilhada."; }
      else { await copyText(text); shareFeedback.textContent = "Lista copiada para a área de transferência."; }
    } catch (error) {
      if (error?.name === "AbortError") shareFeedback.textContent = "";
      else { console.error(error); shareFeedback.textContent = "Não foi possível compartilhar a lista."; }
    }
  });
  async function init() {
    if (!config.SUPABASE_URL || !config.SUPABASE_PUBLISHABLE_KEY) { showAlert("Configuração do Supabase ausente."); return; }
    state.client = window.supabase.createClient(config.SUPABASE_URL, config.SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
    const { data } = await state.client.auth.getSession(); await showSession(data.session);
    state.client.auth.onAuthStateChange((_event, session) => { if (!session) showSession(null); });
  }
  init();
})();
