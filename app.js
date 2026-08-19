(function () {
  "use strict";

  const STORAGE_KEY = "maishoras_pesquisa_respondida";
  const TABLE_NAME = "respostas_pesquisa";
  const fields = [
    "etapa_graduacao", "conhecimento_horas", "canal_oportunidades",
    "maior_dificuldade", "atividade_area", "registro_presenca",
    "problema_registro", "tempo_certificado", "dificuldade_validacao", "intencao_uso"
  ];

  const config = window.MAISHORAS_CONFIG || {};
  const form = document.querySelector("#survey-form");
  const cards = [...document.querySelectorAll(".question-card")];
  const surveyContent = document.querySelector("#survey-content");
  const alreadyAnswered = document.querySelector("#already-answered");
  const successScreen = document.querySelector("#success-screen");
  const alertBox = document.querySelector("#form-alert");
  const submitButton = document.querySelector("#submit-button");

  function hasAnswered() {
    if (!config.DUPLICATE_PROTECTION_ENABLED) return false;
    try { return localStorage.getItem(STORAGE_KEY) === "true"; }
    catch (error) { console.warn("localStorage indisponível:", error); return false; }
  }

  function showOnly(screen) {
    surveyContent.hidden = screen !== surveyContent;
    alreadyAnswered.hidden = screen !== alreadyAnswered;
    successScreen.hidden = screen !== successScreen;
    window.scrollTo({ top: 0, behavior: "smooth" });
    if (screen !== surveyContent) screen.focus({ preventScroll: true });
  }

  function updateProgress() {
    const answered = fields.filter((name) => form.elements[name].value).length;
    const percent = Math.round((answered / fields.length) * 100);
    document.querySelector("#progress-label").textContent = `${answered} de ${fields.length} respondidas`;
    document.querySelector("#progress-percent").textContent = `${percent}%`;
    document.querySelector("#progress-bar").style.width = `${percent}%`;
    document.querySelector(".progress-track").setAttribute("aria-valuenow", answered);
  }

  function clearCardError(card) {
    card.classList.remove("has-error");
    card.querySelector(".field-error").textContent = "";
  }

  function validate() {
    let firstInvalid = null;
    cards.forEach((card) => {
      const name = card.querySelector("input").name;
      if (!form.elements[name].value) {
        card.classList.add("has-error");
        card.querySelector(".field-error").textContent = "Selecione uma opção para continuar.";
        firstInvalid ||= card;
      } else clearCardError(card);
    });
    return firstInvalid;
  }

  function setLoading(isLoading) {
    submitButton.disabled = isLoading;
    submitButton.setAttribute("aria-busy", String(isLoading));
    submitButton.querySelector(".button-label").textContent = isLoading ? "Enviando..." : "Enviar respostas";
    submitButton.querySelector(".spinner").hidden = !isLoading;
  }

  function showAlert(message) {
    alertBox.textContent = message;
    alertBox.hidden = false;
    alertBox.focus();
  }

  function isConfigured() {
    return config.SUPABASE_URL && config.SUPABASE_PUBLISHABLE_KEY &&
      !config.SUPABASE_URL.includes("COLE_") && !config.SUPABASE_PUBLISHABLE_KEY.includes("COLE_");
  }

  form.addEventListener("change", (event) => {
    const card = event.target.closest(".question-card");
    if (card) clearCardError(card);
    alertBox.hidden = true;
    updateProgress();
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    alertBox.hidden = true;
    const firstInvalid = validate();
    if (firstInvalid) {
      showAlert("Existem perguntas pendentes. Responda aos campos destacados antes de enviar.");
      firstInvalid.scrollIntoView({ behavior: "smooth", block: "center" });
      firstInvalid.querySelector("input").focus({ preventScroll: true });
      return;
    }
    if (!isConfigured()) {
      console.error("Configure SUPABASE_URL e SUPABASE_PUBLISHABLE_KEY em config.js.");
      showAlert("O formulário ainda não foi conectado ao banco de dados. Avise o responsável pela pesquisa.");
      return;
    }

    setLoading(true);
    const payload = Object.fromEntries(fields.map((name) => [name, form.elements[name].value]));
    try {
      const client = window.supabase.createClient(config.SUPABASE_URL, config.SUPABASE_PUBLISHABLE_KEY, {
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
      });
      const { error } = await client.from(TABLE_NAME).insert(payload);
      if (error) throw error;
      if (config.DUPLICATE_PROTECTION_ENABLED) {
        try { localStorage.setItem(STORAGE_KEY, "true"); }
        catch (error) { console.warn("Não foi possível salvar o indicador local:", error); }
      }
      form.reset();
      showOnly(successScreen);
    } catch (error) {
      console.error("Erro técnico ao enviar pesquisa:", error);
      showAlert("Não foi possível registrar sua resposta. Verifique sua conexão e tente novamente.");
      alertBox.scrollIntoView({ behavior: "smooth", block: "center" });
    } finally {
      setLoading(false);
    }
  });

  if (hasAnswered()) showOnly(alreadyAnswered);
  else updateProgress();
})();
