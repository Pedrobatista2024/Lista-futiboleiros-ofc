(function () {
  "use strict";

  const config =
    window.FUTEBOLEROS_CONFIG ||
    window.MAISHORAS_CONFIG ||
    {};

  const STORAGE_PREFIX =
    "futeboleros_inscricao_";


  const state = {
    client: null,
    racha: null,
    lists: emptyLists(),
    channel: null,
    refreshTimer: null,

    pixTimer: null,
    pixBusy: false
  };


  const el = {
    form:
      document.querySelector("#signup-form"),

    name:
      document.querySelector("#player-name"),

    signup:
      document.querySelector("#signup-button"),

    alert:
      document.querySelector("#global-alert"),

    confirmation:
      document.querySelector("#confirmation"),

    already:
      document.querySelector("#already-message"),

    status:
      document.querySelector("#status-badge"),

    rachaName:
      document.querySelector("#racha-name"),

    refresh:
      document.querySelector("#refresh-button")
  };


  function emptyLists() {
    return {
      goleiros: [],
      titulares: [],
      reservas: [],
      espera: []
    };
  }


  function configured() {
    return (
      config.SUPABASE_URL &&
      config.SUPABASE_PUBLISHABLE_KEY &&
      !config.SUPABASE_URL.includes("COLE_") &&
      !config.SUPABASE_PUBLISHABLE_KEY.includes("COLE_")
    );
  }


  function normalizeName(value) {
    return value
      .trim()
      .replace(/\s+/g, " ");
  }


  function safeStorageGet(key) {
    try {
      return JSON.parse(
        localStorage.getItem(key)
      );
    } catch {
      return null;
    }
  }


  function safeStorageSet(
    key,
    value
  ) {
    try {
      localStorage.setItem(
        key,
        JSON.stringify(value)
      );
    } catch (error) {
      console.warn(
        "localStorage indisponível:",
        error
      );
    }
  }


  function storageKey(rachaId) {
    return `${STORAGE_PREFIX}${rachaId}`;
  }


  function savedSignup() {
    return state.racha
      ? safeStorageGet(
          storageKey(state.racha.id)
        )
      : null;
  }


  function formatTime(
    value,
    milliseconds = true
  ) {

    if (!value) {
      return "—";
    }


    const date =
      new Date(value);


    const base =
      new Intl.DateTimeFormat(
        "pt-BR",
        {
          timeZone:
            "America/Sao_Paulo",

          day:
            "2-digit",

          month:
            "2-digit",

          year:
            "numeric",

          hour:
            "2-digit",

          minute:
            "2-digit",

          second:
            "2-digit",

          hour12:
            false
        }
      )
        .format(date)
        .replace(
          ",",
          " às"
        );


    return milliseconds
      ? `${base}.${String(
          date.getMilliseconds()
        ).padStart(3, "0")}`
      : base;
  }


  function formatExpiration(value) {

    if (!value) {
      return "";
    }


    const date =
      new Date(value);


    if (
      Number.isNaN(
        date.getTime()
      )
    ) {
      return "";
    }


    return new Intl.DateTimeFormat(
      "pt-BR",
      {
        timeZone:
          "America/Sao_Paulo",

        day:
          "2-digit",

        month:
          "2-digit",

        year:
          "numeric",

        hour:
          "2-digit",

        minute:
          "2-digit",

        hour12:
          false
      }
    ).format(date);
  }


  function categoryLabel(category) {

    return ({
      titular:
        "Titular",

      reserva:
        "Reserva",

      espera:
        "Lista de espera"
    })[category] || category;
  }


  function showAlert(
    message,
    type = "error"
  ) {

    el.alert.textContent =
      message;

    el.alert.className =
      `alert ${type}`;

    el.alert.hidden =
      false;
  }


  function clearAlert() {
    el.alert.hidden = true;
  }


  function setSignupLoading(
    loading
  ) {

    const bloqueado =
      loading ||
      !state.racha ||
      state.racha.status !==
        "aberto" ||
      Boolean(
        savedSignup()
      );


    el.signup.disabled =
      bloqueado;


    el.name.disabled =
      bloqueado;


    el.signup
      .querySelector(
        ".button-label"
      )
      .textContent =
        loading
          ? "Inscrevendo..."
          : "Inscrever-se";


    el.signup
      .querySelector(
        ".spinner"
      )
      .hidden =
        !loading;
  }



  /*
  ==========================================
  LISTAS
  ==========================================
  */

  function renderList(
    targetId,
    items,
    emptyText
  ) {

    const list =
      document.querySelector(
        `#${targetId}`
      );


    list.replaceChildren();


    if (!items.length) {

      const item =
        document.createElement(
          "li"
        );

      item.className =
        "empty-item";

      item.textContent =
        emptyText;

      list.append(item);

      return;
    }


    items.forEach(
      (player) => {

        const item =
          document.createElement(
            "li"
          );


        const position =
          document.createElement(
            "span"
          );

        position.className =
          "player-position";

        position.textContent =
          player.posicao;


        const name =
          document.createElement(
            "span"
          );

        name.className =
          "player-name";

        name.textContent =
          player.nome;


        item.append(
          position,
          name
        );


        if (
          player.pagamento
        ) {

          const payment =
            document.createElement(
              "span"
            );


          payment.className =
            `payment-badge ${
              player.pagamento ===
              "pago"
                ? "paid"
                : "pending"
            }`;


          payment.textContent =
            player.pagamento ===
            "pago"
              ? "Pago"
              : "Pendente";


          item.append(
            payment
          );
        }


        list.append(
          item
        );
      }
    );
  }


  function render() {

    const {
      goleiros,
      titulares,
      reservas,
      espera
    } =
      state.lists;


    const teams =
      state.racha
        ?.numero_times ||
      4;


    const starterLimit =
      teams * 5;


    const counts = [
      [
        "keepers",
        goleiros.length,
        teams
      ],

      [
        "starters",
        titulares.length,
        starterLimit
      ],

      [
        "reserves",
        reservas.length,
        teams
      ]
    ];


    counts.forEach(
      ([
        name,
        count,
        max
      ]) => {

        document
          .querySelector(
            `#${name}-count`
          )
          .textContent =
            `${count}/${max}`;


        document
          .querySelector(
            `#stat-${name}`
          )
          .textContent =
            `${count}/${max}`;
      }
    );


    document
      .querySelector(
        "#waiting-count"
      )
      .textContent =
        espera.length;


    document
      .querySelector(
        "#stat-waiting"
      )
      .textContent =
        espera.length;


    const vacancies =
      Math.max(
        0,
        starterLimit -
          titulares.length
      );


    document
      .querySelector(
        "#starter-vacancies"
      )
      .textContent =
        vacancies === 1
          ? "1 vaga"
          : `${vacancies} vagas`;


    renderList(
      "keepers-list",
      goleiros,
      "Nenhum goleiro definido."
    );


    renderList(
      "starters-list",
      titulares,
      "Nenhum titular inscrito."
    );


    renderList(
      "reserves-list",
      reservas,
      "Nenhum reserva inscrito."
    );


    renderList(
      "waiting-list",
      espera,
      "A lista de espera está vazia."
    );
  }



  /*
  ==========================================
  PIX
  ==========================================
  */

  function esconderEstadosPix() {

    document
      .querySelector(
        "#pix-loading"
      )
      .hidden =
        true;


    document
      .querySelector(
        "#pix-payment-area"
      )
      .hidden =
        true;


    document
      .querySelector(
        "#pix-paid"
      )
      .hidden =
        true;


    document
      .querySelector(
        "#pix-waiting-list"
      )
      .hidden =
        true;


    document
      .querySelector(
        "#pix-error"
      )
      .hidden =
        true;
  }


  function pararConsultaPix() {

    if (
      state.pixTimer
    ) {

      clearInterval(
        state.pixTimer
      );

      state.pixTimer =
        null;
    }
  }


  function iniciarConsultaPix() {

    if (
      state.pixTimer
    ) {
      return;
    }


    state.pixTimer =
      setInterval(
        () => {

          const saved =
            savedSignup();


          if (
            saved
              ?.pagamento_token
          ) {

            carregarPix(
              saved,
              true
            );
          }

        },
        5000
      );
  }


  async function invokePix(
    pagamentoToken
  ) {

    const {
      data,
      error
    } =
      await state.client
        .functions
        .invoke(
          "pix-inscricao",
          {
            body: {
              pagamento_token:
                pagamentoToken
            }
          }
        );


    if (error) {

      let detalhe =
        error.message ||
        "Falha ao consultar o Pix.";


      try {

        const contexto =
          await error.context
            ?.json?.();


        if (
          contexto?.error
        ) {

          detalhe =
            contexto.error;
        }

      } catch {
        // mantém mensagem padrão
      }


      throw new Error(
        detalhe
      );
    }


    if (
      !data?.ok
    ) {

      throw new Error(
        data?.error ||
        "Resposta inválida."
      );
    }


    return data;
  }


  function atualizarCadastroSalvo(
    cadastro,
    pagamento
  ) {

    const atualizado = {
      ...cadastro
    };


    if (
      pagamento.categoria
    ) {

      atualizado.categoria =
        pagamento.categoria;
    }


    if (
      Number.isFinite(
        pagamento.posicao
      )
    ) {

      atualizado.posicao =
        pagamento.posicao;
    }


    safeStorageSet(
      storageKey(
        cadastro.racha_id
      ),
      atualizado
    );


    document
      .querySelector(
        "#confirmation-position"
      )
      .textContent =
        `${categoryLabel(
          atualizado.categoria
        )} — posição ${
          atualizado.posicao
        }`;


    return atualizado;
  }


  async function carregarPix(
    cadastro,
    silencioso = false
  ) {

    if (
      !cadastro
        ?.pagamento_token
    ) {

      /*
      Inscrições muito antigas, feitas antes
      da criação do pagamento_token, serão
      tratadas em uma etapa de compatibilidade.
      */

      document
        .querySelector(
          "#pix-card"
        )
        .hidden =
          true;

      pararConsultaPix();

      return;
    }


    if (
      state.pixBusy
    ) {
      return;
    }


    state.pixBusy =
      true;


    const pixCard =
      document.querySelector(
        "#pix-card"
      );


    pixCard.hidden =
      false;


    if (!silencioso) {

      esconderEstadosPix();


      document
        .querySelector(
          "#pix-loading"
        )
        .hidden =
          false;
    }


    try {

      const resultado =
        await invokePix(
          cadastro
            .pagamento_token
        );


      const pagamento =
        resultado.pagamento;


      atualizarCadastroSalvo(
        cadastro,
        pagamento
      );


      esconderEstadosPix();



      /*
      ------------------------------------------
      JÁ PAGO
      ------------------------------------------
      */

      if (
        pagamento.status ===
        "pago"
      ) {

        document
          .querySelector(
            "#pix-paid"
          )
          .hidden =
            false;


        pararConsultaPix();

        return;
      }



      /*
      ------------------------------------------
      LISTA DE ESPERA
      ------------------------------------------
      */

      if (
        pagamento.status ===
        "aguardando_vaga"
      ) {

        document
          .querySelector(
            "#pix-waiting-list"
          )
          .hidden =
            false;


        pararConsultaPix();

        return;
      }



      /*
      ------------------------------------------
      PIX PENDENTE
      ------------------------------------------
      */

      if (
        pagamento.status ===
        "pendente"
      ) {

        const area =
          document.querySelector(
            "#pix-payment-area"
          );


        const qr =
          document.querySelector(
            "#pix-qr-image"
          );


        const codigo =
          document.querySelector(
            "#pix-code"
          );


        const status =
          document.querySelector(
            "#pix-payment-status"
          );


        const expiracao =
          document.querySelector(
            "#pix-expiration"
          );


        qr.src =
          `data:image/png;base64,${
            pagamento
              .qr_code_base64
          }`;


        codigo.value =
          pagamento
            .qr_code ||
          "";


        status.textContent =
          "Aguardando pagamento...";


        const dataExpiracao =
          formatExpiration(
            pagamento
              .expires_at
          );


        expiracao.textContent =
          dataExpiracao
            ? `Este Pix é válido até ${dataExpiracao}.`
            : "";


        area.hidden =
          false;


        iniciarConsultaPix();

        return;
      }



      throw new Error(
        "STATUS_PIX_DESCONHECIDO"
      );


    } catch (error) {

      console.error(
        "Erro ao carregar Pix:",
        error
      );


      esconderEstadosPix();


      document
        .querySelector(
          "#pix-error"
        )
        .hidden =
          false;


    } finally {

      state.pixBusy =
        false;
    }
  }


  function copyTextFallback(
    text
  ) {

    const field =
      document.createElement(
        "textarea"
      );


    field.value =
      text;


    field.setAttribute(
      "readonly",
      ""
    );


    field.style.position =
      "fixed";


    field.style.opacity =
      "0";


    field.style.pointerEvents =
      "none";


    document.body.append(
      field
    );


    field.select();


    field.setSelectionRange(
      0,
      field.value.length
    );


    const copied =
      document.execCommand(
        "copy"
      );


    field.remove();


    return copied;
  }


  async function copyPixCode() {

    const codigo =
      document
        .querySelector(
          "#pix-code"
        )
        .value
        .trim();


    const feedback =
      document.querySelector(
        "#copy-pix-feedback"
      );


    if (!codigo) {
      return;
    }


    let copied =
      false;


    try {

      if (
        navigator.clipboard &&
        window.isSecureContext
      ) {

        await navigator
          .clipboard
          .writeText(
            codigo
          );


        copied =
          true;

      } else {

        copied =
          copyTextFallback(
            codigo
          );
      }

    } catch (error) {

      console.warn(
        "API de cópia indisponível:",
        error
      );


      copied =
        copyTextFallback(
          codigo
        );
    }


    feedback.textContent =
      copied
        ? "Pix Copia e Cola copiado!"
        : "Toque e segure o código acima para copiá-lo.";
  }



  /*
  ==========================================
  CONFIRMAÇÃO DA INSCRIÇÃO
  ==========================================
  */

  function showConfirmation(
    data,
    restored = false
  ) {

    document
      .querySelector(
        "#confirmation-name"
      )
      .textContent =
        data.nome;


    document
      .querySelector(
        "#confirmation-position"
      )
      .textContent =
        `${categoryLabel(
          data.categoria
        )} — posição ${
          data.posicao
        }`;


    const time =
      document.querySelector(
        "#confirmation-time"
      );


    time.textContent =
      formatTime(
        data.created_at
      );


    time.dateTime =
      data.created_at;


    el.confirmation.hidden =
      false;


    el.already.hidden =
      !restored;


    /*
    O próprio backend decide se:
    - é titular/reserva;
    - está na espera;
    - já está pago.
    */

    carregarPix(
      data
    );


    if (!restored) {

      el.confirmation.focus({
        preventScroll:
          true
      });
    }
  }



  /*
  ==========================================
  RACHA / REALTIME
  ==========================================
  */

  function renderRacha() {

    if (!state.racha) {

      el.rachaName.textContent =
        "Nenhuma edição disponível";


      el.status.className =
        "status-badge closed";


      el.status.innerHTML =
        "<span></span> Indisponível";


      setSignupLoading(
        false
      );


      return;
    }


    el.rachaName.textContent =
      state.racha.nome;


    const open =
      state.racha.status ===
      "aberto";


    el.status.className =
      `status-badge ${
        open
          ? "open"
          : "closed"
      }`;


    el.status.innerHTML =
      `<span></span> ${
        open
          ? "Inscrições abertas"
          : "Inscrições encerradas"
      }`;


    if (!open) {

      showAlert(
        "As inscrições estão encerradas. A lista continua disponível para consulta.",
        "info"
      );

    } else if (
      el.alert.classList
        .contains("info")
    ) {

      clearAlert();
    }


    const saved =
      savedSignup();


    if (saved) {

      showConfirmation(
        saved,
        true
      );
    }


    setSignupLoading(
      false
    );
  }


  async function loadList({
    quiet = false
  } = {}) {

    if (!quiet) {

      el.refresh.classList.add(
        "rotating"
      );
    }


    const {
      data,
      error
    } =
      await state.client
        .rpc(
          "obter_lista_publica"
        );


    el.refresh.classList.remove(
      "rotating"
    );


    if (error) {

      console.error(
        "Erro ao carregar lista:",
        error
      );


      showAlert(
        "Não foi possível atualizar a lista. Tente novamente."
      );


      return false;
    }


    state.racha =
      data?.racha ||
      null;


    state.lists =
      data?.listas ||
      emptyLists();


    renderRacha();

    render();


    document
      .querySelector(
        "#last-sync"
      )
      .textContent =
        `Atualizada em ${
          formatTime(
            data?.consultado_em,
            false
          )
        }`;


    return true;
  }


  function scheduleRefresh() {

    clearTimeout(
      state.refreshTimer
    );


    state.refreshTimer =
      setTimeout(
        () => {
          loadList({
            quiet: true
          });
        },
        180
      );
  }


  function subscribeRealtime() {

    if (
      state.channel
    ) {

      state.client
        .removeChannel(
          state.channel
        );
    }


    state.channel =
      state.client
        .channel(
          "lista-publica"
        )
        .on(
          "postgres_changes",
          {
            event:
              "INSERT",

            schema:
              "public",

            table:
              "lista_eventos"
          },

          scheduleRefresh
        )
        .subscribe(
          (status) => {

            if (
              status ===
              "CHANNEL_ERROR"
            ) {

              console.error(
                "Falha na conexão Realtime."
              );
            }
          }
        );
  }



  /*
  ==========================================
  INSCRIÇÃO
  ==========================================
  */

  el.form.addEventListener(
    "submit",
    async (event) => {

      event.preventDefault();

      clearAlert();


      const name =
        normalizeName(
          el.name.value
        );


      const errorEl =
        document.querySelector(
          "#name-error"
        );


      errorEl.textContent =
        "";


      if (
        name.length < 2
      ) {

        errorEl.textContent =
          "Digite um nome com pelo menos 2 caracteres.";

        el.name.focus();

        return;
      }


      if (
        name.length > 80
      ) {

        errorEl.textContent =
          "O nome deve ter no máximo 80 caracteres.";

        el.name.focus();

        return;
      }


      if (
        savedSignup()
      ) {

        showAlert(
          "Você já realizou uma inscrição neste dispositivo.",
          "info"
        );

        return;
      }


      await loadList({
        quiet: true
      });


      if (
        !state.racha ||
        state.racha.status !==
          "aberto"
      ) {

        showAlert(
          "As inscrições estão encerradas.",
          "info"
        );

        return;
      }


      setSignupLoading(
        true
      );


      try {

        const {
          data,
          error
        } =
          await state.client
            .rpc(
              "realizar_inscricao",
              {
                p_nome:
                  name
              }
            );


        if (error) {
          throw error;
        }


        /*
        Aqui também fica salvo
        o pagamento_token.
        */

        safeStorageSet(
          storageKey(
            data.racha_id
          ),
          data
        );


        showConfirmation(
          data
        );


        el.already.hidden =
          false;


        el.name.value =
          "";


        await loadList({
          quiet: true
        });


      } catch (error) {

        console.error(
          "Erro técnico na inscrição:",
          error
        );


        const closed =
          error?.message
            ?.includes(
              "INSCRICOES_ENCERRADAS"
            ) ||
          error?.message
            ?.includes(
              "RACHA_INDISPONIVEL"
            );


        showAlert(
          closed
            ? "As inscrições estão encerradas."
            : "Não foi possível realizar sua inscrição. Tente novamente."
        );


      } finally {

        setSignupLoading(
          false
        );
      }
    }
  );



  /*
  ==========================================
  BOTÕES
  ==========================================
  */

  el.refresh.addEventListener(
    "click",
    () => {
      loadList();
    }
  );


  document
    .querySelector(
      "#copy-pix-button"
    )
    .addEventListener(
      "click",
      copyPixCode
    );



  /*
  ==========================================
  SAÍDA DA PÁGINA
  ==========================================
  */

  window.addEventListener(
    "beforeunload",
    () => {

      pararConsultaPix();


      if (
        state.channel
      ) {

        state.client
          .removeChannel(
            state.channel
          );
      }
    }
  );



  /*
  ==========================================
  INICIALIZAÇÃO
  ==========================================
  */

  async function init() {

    if (
      !configured() ||
      !window.supabase
    ) {

      showAlert(
        "O sistema ainda não foi conectado ao banco de dados."
      );

      return;
    }


    state.client =
      window.supabase
        .createClient(
          config.SUPABASE_URL,
          config.SUPABASE_PUBLISHABLE_KEY,
          {
            auth: {
              persistSession:
                true,

              autoRefreshToken:
                true,

              detectSessionInUrl:
                true
            }
          }
        );


    await loadList();

    subscribeRealtime();
  }


  init();

})();