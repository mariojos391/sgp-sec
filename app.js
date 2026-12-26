
(() => {
  "use strict";

  const cfg = window.SGP_SEC_CONFIG || {};
  const $ = id => document.getElementById(id);

  const loginScreen = $("login-screen");
  const appScreen = $("app-screen");
  const loginForm = $("login-form");
  const loginMessage = $("login-message");
  const pageTitle = $("page-title");
  const pageContent = $("page-content");
  const userEmail = $("user-email");

  const labels = {
    overview: "Visão geral",
    students: "Estudantes",
    classes: "Turmas",
    enrollments: "Matrículas",
    attendance: "Assiduidade",
    payments: "Pagamentos",
    reports: "Relatórios",
    recovery: "Recuperação de Dados",
    accounts: "Contas de utilizadores",
    profile: "Meu perfil"
  };

  const roleLabels = {
    admin: "Administrador",
    director: "Director",
    trainer: "Formador"
  };

  const redirectUrl = "https://mariojos391.github.io/sgp-sec/";
  const photoBucket = "profile-photos";

  const defaultLevels = [
    "Beginner",
    "Pre-elementary",
    "Elementary",
    "Pre-intermediate",
    "Intermediate",
    "Upper-intermediate",
    "Advanced"
  ];

  const shifts = ["Manhã", "Tarde", "Noite"];

  let supabase = null;
  let studentsCache = [];
  let isAdmin = false;
  let currentUser = null;
  let currentProfile = null;
  let appLoadToken = 0;
  let recoveryMode = false;

  let levelsCache = [];
  let classesCache = [];
  let trainersCache = [];
  let classTrainersCache = [];

  function configReady() {
    return cfg.SUPABASE_URL &&
      cfg.SUPABASE_ANON_KEY &&
      !String(cfg.SUPABASE_URL).includes("COLOCA_AQUI") &&
      !String(cfg.SUPABASE_ANON_KEY).includes("COLOCA_AQUI");
  }

  function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, c => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;"
    })[c]);
  }

  function showAuthPanel(name) {
    ["signup-panel", "forgot-panel", "reset-panel"].forEach(id => {
      const panel = $(id);
      if (panel) panel.hidden = id !== name;
    });

    if (name !== "reset-panel") recoveryMode = false;
  }

  function showLogin(message = "") {
    appLoadToken++;
    currentUser = null;
    currentProfile = null;
    isAdmin = false;

    appScreen.hidden = true;
    loginScreen.hidden = false;
    loginMessage.textContent = message;

    showAuthPanel(recoveryMode ? "reset-panel" : "");
  }

  function setIdentity(profile, user) {
    const name = profile?.full_name || user?.email || "Utilizador";
    const role = roleLabels[profile?.role] || "Utilizador";

    userEmail.textContent = name;
    $("user-role").textContent = role;
    $("sidebar-user-name").textContent = name;
    $("sidebar-user-role").textContent = role;

    const avatar = $("top-avatar");

    if (profile?.avatar_url) {
      avatar.outerHTML = `
        <img
          id="top-avatar"
          src="${escapeHTML(profile.avatar_url)}"
          alt="Fotografia de perfil"
        >
      `;
    } else if (avatar && avatar.tagName === "IMG") {
      avatar.outerHTML = `
        <span class="avatar" id="top-avatar">SEC</span>
      `;
    }

    $("accounts-nav").hidden = !isAdmin;
    $("recovery-nav").hidden = !isAdmin;
  }

  async function showApp(user) {
    if (!user) return;

    const token = ++appLoadToken;

    const { data: profile, error } = await supabase
      .from("profiles")
      .select("id,full_name,role,active,approval_status,phone,avatar_url")
      .eq("id", user.id)
      .maybeSingle();

    if (token !== appLoadToken) return;

    if (error || !profile) {
      await supabase.auth.signOut();
      showLogin(
        "Não foi possível validar o teu perfil. Contacta o administrador."
      );
      return;
    }

    if (profile.approval_status !== "approved") {
      const msg = profile.approval_status === "rejected"
        ? "O teu pedido de acesso foi rejeitado. Contacta o administrador."
        : "A tua conta ainda aguarda aprovação do administrador.";

      await supabase.auth.signOut();
      showLogin(msg);
      return;
    }

    if (profile.active !== true) {
      await supabase.auth.signOut();
      showLogin("A tua conta está desactivada. Contacta o administrador.");
      return;
    }

    currentUser = user;
    currentProfile = profile;
    isAdmin = profile.role === "admin";

    loginScreen.hidden = true;
    appScreen.hidden = false;

    setIdentity(profile, user);
    renderPage("overview");
  }

  function renderPage(page) {
    if (!labels[page]) page = "overview";

    if (page === "accounts" && !isAdmin) page = "overview";
    if (page === "recovery" && !isAdmin) page = "overview";

    pageTitle.textContent = labels[page];

    document.querySelectorAll("#sidebar [data-page]").forEach(el => {
      el.classList.toggle("active", el.dataset.page === page);
    });

    if (page === "overview") renderOverview();
    else if (page === "students") renderStudents();
    else if (page === "classes") renderClasses();
    else if (page === "recovery") renderDeletedStudents();
    else if (page === "profile") renderProfile();
    else if (page === "accounts") renderAccounts();
    else {
      pageContent.innerHTML = `
        <div class="empty-page">
          <h3>${escapeHTML(labels[page])}</h3>
          <p>Este módulo ainda está em desenvolvimento.</p>
          <p>Será ligado às tabelas e funções existentes no Supabase.</p>
        </div>
      `;
    }
  }

  function renderOverview() {
    pageContent.innerHTML = `
      <div class="welcome-panel">
        <div>
          <p class="eyebrow light">PAINEL DE CONTROLO</p>
          <h1>Bem-vindo ao SGP-SEC</h1>
          <p>Gestão pedagógica do Super English Center.</p>
        </div>

        <img
          class="welcome-logo"
          src="logo-sec.png"
          alt="Logótipo oficial do Super English Center"
        >
      </div>

      <div class="section-heading">
        <div>
          <h3>Áreas do sistema</h3>
          <p class="muted">Acede aos módulos de gestão.</p>
        </div>
      </div>

      <div class="module-grid">
        ${Object.entries(labels)
          .filter(([k]) =>
            !["overview", "recovery", "accounts", "profile"].includes(k)
          )
          .map(([k, v]) => `
            <button
              type="button"
              class="module-card"
              data-page="${k}"
            >
              <span class="module-icon">
                ${{students:"♙",classes:"▤",enrollments:"＋",attendance:"✓",payments:"◇",reports:"▥"}[k]}
              </span>
              <strong>${v}</strong>
              <small>
                ${{students:"Cadastro e consulta",classes:"Níveis e turnos",enrollments:"Inscrições e reconfirmações",attendance:"Presenças e faltas",payments:"Mensalidades e recibos",reports:"Consulta de informação"}[k]}
              </small>
            </button>
          `).join("")}
      </div>

      <div class="notice">
        <strong>Estado da aplicação</strong>
        <p>Autenticação activa. Módulos Estudantes e Turmas ligados à base de dados.</p>
      </div>
    `;
  }

  // =========================================================
  // MÓDULO TURMAS
  // =========================================================

  async function renderClasses() {
    pageContent.innerHTML = `
      <div class="section-heading">
        <div>
          <h3>Gestão de níveis e turmas</h3>
          <p class="muted">
            Organiza os níveis, turnos, turmas e formadores.
          </p>
        </div>

        ${isAdmin ? `
          <button
            type="button"
            class="btn-primary"
            data-action="new-level"
          >
            + Novo nível
          </button>
        ` : ""}
      </div>

      <div id="classes-message">A carregar níveis e turmas...</div>

      <div id="levels-area"></div>

      <div class="section-heading">
        <div>
          <h3>Turmas cadastradas</h3>
          <p class="muted">
            Consulta as turmas e os respectivos formadores.
          </p>
        </div>

        ${isAdmin ? `
          <button
            type="button"
            class="btn-primary"
            data-action="new-class"
          >
            + Nova turma
          </button>
        ` : ""}
      </div>

      <div id="classes-area"></div>
    `;

    const [
      levelsResult,
      classesResult,
      assignmentsResult
    ] = await Promise.all([
      supabase
        .from("levels")
        .select("id,name,sort_order,active,created_at")
        .order("sort_order", { ascending: true }),

      supabase
        .from("classes")
        .select("id,level_id,class_name,shift,active,created_at")
        .order("shift", { ascending: true }),

      supabase
        .from("class_trainers")
        .select("class_id,trainer_id,assigned_at")
    ]);

    if (levelsResult.error) {
      $("classes-message").textContent =
        "Erro ao carregar níveis: " + levelsResult.error.message;
      return;
    }

    if (classesResult.error) {
      $("classes-message").textContent =
        "Erro ao carregar turmas: " + classesResult.error.message;
      return;
    }

    if (assignmentsResult.error) {
      $("classes-message").textContent =
        "Erro ao carregar atribuições: " + assignmentsResult.error.message;
      return;
    }

    levelsCache = levelsResult.data || [];
    classesCache = classesResult.data || [];
    classTrainersCache = assignmentsResult.data || [];

    // Administrador e Director precisam dos nomes dos formadores.
    if (
      isAdmin ||
      currentProfile?.role === "director"
    ) {
      const trainersResult = await supabase
        .from("profiles")
        .select("id,full_name,role,active,approval_status")
        .eq("role", "trainer")
        .order("full_name", { ascending: true });

      if (trainersResult.error) {
        $("classes-message").textContent =
          "Erro ao consultar formadores: " + trainersResult.error.message;
        return;
      }

      trainersCache = trainersResult.data || [];
    } else {
      trainersCache = [];
    }

    $("classes-message").textContent =
      `Níveis: ${levelsCache.length} · Turmas: ${classesCache.length}`;

    displayLevels();
    displayClasses();
  }

  function displayLevels() {
    const container = $("levels-area");
    if (!container) return;

    if (!levelsCache.length) {
      container.innerHTML = `
        <div class="account-card">
          <p>Ainda não existem níveis cadastrados.</p>
          ${isAdmin ? `
            <button type="button" data-action="seed-levels">
              Criar os sete níveis padrão
            </button>
          ` : ""}
        </div>
      `;
      return;
    }

    container.innerHTML = `
      <div class="student-table-wrap">
        <table class="student-table">
          <thead>
            <tr>
              <th>Ordem</th>
              <th>Nível</th>
              <th>Estado</th>
              ${isAdmin ? "<th>Acções</th>" : ""}
            </tr>
          </thead>

          <tbody>
            ${levelsCache.map(level => `
              <tr>
                <td>${escapeHTML(level.sort_order)}</td>
                <td>${escapeHTML(level.name)}</td>
                <td>${level.active ? "Activo" : "Desactivado"}</td>

                ${isAdmin ? `
                  <td>
                    <button
                      type="button"
                      data-action="edit-level"
                      data-id="${escapeHTML(level.id)}"
                    >
                      Editar
                    </button>

                    <button
                      type="button"
                      data-action="toggle-level"
                      data-id="${escapeHTML(level.id)}"
                      data-active="${level.active}"
                    >
                      ${level.active ? "Desactivar" : "Activar"}
                    </button>
                  </td>
                ` : ""}
              </tr>
            `).join("")}
          </tbody>
        </table>
      </div>
    `;
  }

  function displayClasses() {
    const container = $("classes-area");
    if (!container) return;

    if (!classesCache.length) {
      container.innerHTML = `
        <div class="account-card">
          <p>Ainda não existem turmas cadastradas.</p>
        </div>
      `;
      return;
    }

    const visibleClasses = classesCache.filter(c => {
      if (isAdmin || currentProfile?.role === "director") return true;
      return classTrainersCache.some(
        a => a.class_id === c.id && a.trainer_id === currentUser.id
      );
    });

    if (!visibleClasses.length) {
      container.innerHTML = `
        <div class="account-card">
          <p>Não existem turmas disponíveis para a tua conta.</p>
        </div>
      `;
      return;
    }

    container.innerHTML = `
      <div class="student-table-wrap">
        <table class="student-table">
          <thead>
            <tr>
              <th>Nível</th>
              <th>Turma</th>
              <th>Turno</th>
              <th>Formadores</th>
              <th>Estado</th>
              ${isAdmin ? "<th>Acções</th>" : ""}
            </tr>
          </thead>

          <tbody>
            ${visibleClasses.map(c => {
              const level = levelsCache.find(l => l.id === c.level_id);

              const assigned = classTrainersCache.filter(
                a => a.class_id === c.id
              );

              const names = assigned.map(a => {
                const trainer = trainersCache.find(
                  t => t.id === a.trainer_id
                );

                return trainer?.full_name || "Nome indisponível";
              });

              return `
                <tr>
                  <td>${escapeHTML(level?.name || "Nível não encontrado")}</td>
                  <td>${escapeHTML(c.class_name)}</td>
                  <td>${escapeHTML(c.shift)}</td>
                  <td>${escapeHTML(names.join(", ") || "Sem formador")}</td>
                  <td>${c.active ? "Activa" : "Desactivada"}</td>

                  ${isAdmin ? `
                    <td>
                      <button
                        type="button"
                        data-action="edit-class"
                        data-id="${escapeHTML(c.id)}"
                      >
                        Editar
                      </button>

                      <button
                        type="button"
                        data-action="assign-trainers"
                        data-id="${escapeHTML(c.id)}"
                      >
                        Formadores
                      </button>

                      <button
                        type="button"
                        data-action="toggle-class"
                        data-id="${escapeHTML(c.id)}"
                        data-active="${c.active}"
                      >
                        ${c.active ? "Desactivar" : "Activar"}
                      </button>

                      <button
                        type="button"
                        data-action="delete-class"
                        data-id="${escapeHTML(c.id)}"
                        class="btn-danger"
                      >
                        Eliminar definitivamente
                      </button>
                    </td>
                  ` : ""}
                </tr>
              `;
            }).join("")}
          </tbody>
        </table>
      </div>
    `;
  }

  function renderLevelForm(level = null) {
    if (!isAdmin) return;

    const editing = Boolean(level);

    pageContent.innerHTML = `
      <div class="section-heading">
        <div>
          <h3>${editing ? "Editar nível" : "Novo nível"}</h3>
          <p class="muted">Define o nome e a ordem do nível.</p>
        </div>
      </div>

      <form id="level-form" class="account-card">
        <label>
          Nome do nível *
          <input
            name="name"
            required
            maxlength="80"
            value="${escapeHTML(level?.name || "")}"
          >
        </label>

        <label>
          Ordem de apresentação *
          <input
            name="sort_order"
            type="number"
            min="1"
            required
            value="${escapeHTML(level?.sort_order ?? (levelsCache.length + 1))}"
          >
        </label>

        <div class="student-form-actions">
          <button type="submit" class="btn-primary">
            ${editing ? "Guardar alterações" : "Cadastrar nível"}
          </button>

          <button type="button" data-action="cancel-classes">
            Cancelar
          </button>
        </div>

        <p id="level-form-message"></p>
      </form>
    `;

    if (level) $("level-form").dataset.levelId = level.id;
  }

  function renderClassForm(cls = null) {
    if (!isAdmin) return;

    const editing = Boolean(cls);
    const activeLevels = levelsCache.filter(l => l.active);

    if (!activeLevels.length) {
      alert("Cria ou activa pelo menos um nível antes de cadastrar turmas.");
      return renderClasses();
    }

    pageContent.innerHTML = `
      <div class="section-heading">
        <div>
          <h3>${editing ? "Editar turma" : "Nova turma"}</h3>
          <p class="muted">
            Define o nível, a designação e o turno.
          </p>
        </div>
      </div>

      <form id="class-form" class="account-card">
        <label>
          Nível *
          <select name="level_id" required>
            ${activeLevels.map(l => `
              <option
                value="${escapeHTML(l.id)}"
                ${cls?.level_id === l.id ? "selected" : ""}
              >
                ${escapeHTML(l.name)}
              </option>
            `).join("")}
          </select>
        </label>

        <label>
          Designação da turma *
          <select name="class_name" required>
            ${["A", "B", "Única"].map(name => `
              <option
                value="${name}"
                ${((cls?.class_name || "Única") === name) ? "selected" : ""}
              >
                ${name}
              </option>
            `).join("")}
          </select>
        </label>

        <label>
          Turno *
          <select name="shift" required>
            ${shifts.map(shift => `
              <option
                value="${shift}"
                ${cls?.shift === shift ? "selected" : ""}
              >
                ${shift}
              </option>
            `).join("")}
          </select>
        </label>

        <div class="student-form-actions">
          <button type="submit" class="btn-primary">
            ${editing ? "Guardar alterações" : "Cadastrar turma"}
          </button>

          <button type="button" data-action="cancel-classes">
            Cancelar
          </button>
        </div>

        <p id="class-form-message"></p>
      </form>
    `;

    if (cls) $("class-form").dataset.classId = cls.id;
  }

  function renderTrainerAssignment(classId) {
    if (!isAdmin) return;

    const cls = classesCache.find(c => c.id === classId);
    if (!cls) return;

    const level = levelsCache.find(l => l.id === cls.level_id);

    const assignedIds = classTrainersCache
      .filter(a => a.class_id === classId)
      .map(a => a.trainer_id);

    pageContent.innerHTML = `
      <div class="section-heading">
        <div>
          <h3>Formadores da turma</h3>
          <p class="muted">
            ${escapeHTML(level?.name || "")}
            · ${escapeHTML(cls.class_name)}
            · ${escapeHTML(cls.shift)}
          </p>
        </div>
      </div>

      <div class="account-card">
        <h3>Adicionar formador</h3>

        ${trainersCache.filter(t =>
          t.active === true && t.approval_status === "approved"
        ).length ? `
          <form id="assign-trainer-form">
            <input type="hidden" name="class_id" value="${escapeHTML(classId)}">

            <label>
              Seleccionar formador
              <select name="trainer_id" required>
                <option value="">Selecciona um formador</option>

                ${trainersCache
                  .filter(t =>
                    t.active === true &&
                    t.approval_status === "approved" &&
                    !assignedIds.includes(t.id)
                  )
                  .map(t => `
                    <option value="${escapeHTML(t.id)}">
                      ${escapeHTML(t.full_name)}
                    </option>
                  `).join("")}
              </select>
            </label>

            <button type="submit" class="btn-primary">
              Atribuir formador
            </button>

            <p id="assign-message"></p>
          </form>
        ` : `
          <p>Não existem formadores activos e aprovados disponíveis.</p>
        `}
      </div>

      <div class="account-card">
        <h3>Formadores atribuídos</h3>

        ${assignedIds.length ? `
          ${assignedIds.map(id => {
            const trainer = trainersCache.find(t => t.id === id);

            return `
              <div class="account-actions">
                <strong>${escapeHTML(trainer?.full_name || "Formador")}</strong>

                <button
                  type="button"
                  data-action="remove-trainer"
                  data-class-id="${escapeHTML(classId)}"
                  data-trainer-id="${escapeHTML(id)}"
                >
                  Retirar da turma
                </button>
              </div>
            `;
          }).join("")}
        ` : "<p>Esta turma ainda não tem formadores atribuídos.</p>"}
      </div>

      <button type="button" data-action="cancel-classes">
        Voltar às turmas
      </button>
    `;
  }

  async function saveLevelForm(form) {
    const fd = new FormData(form);
    const id = form.dataset.levelId || null;

    const payload = {
      name: String(fd.get("name") || "").trim(),
      sort_order: Number(fd.get("sort_order"))
    };

    const msg = $("level-form-message");

    if (!payload.name || !Number.isInteger(payload.sort_order) ||
        payload.sort_order < 1) {
      msg.textContent = "Verifica o nome e a ordem do nível.";
      return;
    }

    const button = form.querySelector('[type="submit"]');
    button.disabled = true;
    msg.textContent = "A guardar...";

    const result = id
      ? await supabase.from("levels").update(payload).eq("id", id)
      : await supabase.from("levels").insert(payload);

    button.disabled = false;

    if (result.error) {
      msg.textContent = "Erro ao guardar nível: " + result.error.message;
      return;
    }

    alert(id ? "Nível actualizado." : "Nível cadastrado.");
    renderClasses();
  }

  async function saveClassForm(form) {
    const fd = new FormData(form);
    const id = form.dataset.classId || null;

    const payload = {
      level_id: String(fd.get("level_id")),
      class_name: String(fd.get("class_name")),
      shift: String(fd.get("shift"))
    };

    const msg = $("class-form-message");

    if (!payload.level_id || !shifts.includes(payload.shift) ||
        !["A", "B", "Única"].includes(payload.class_name)) {
      msg.textContent = "Verifica os dados da turma.";
      return;
    }

    const duplicate = classesCache.some(c =>
      c.id !== id &&
      c.level_id === payload.level_id &&
      c.class_name === payload.class_name &&
      c.shift === payload.shift
    );

    if (duplicate) {
      msg.textContent =
        "Já existe uma turma com este nível, designação e turno.";
      return;
    }

    const button = form.querySelector('[type="submit"]');
    button.disabled = true;
    msg.textContent = "A guardar...";

    const result = id
      ? await supabase.from("classes").update(payload).eq("id", id)
      : await supabase.from("classes").insert(payload);

    button.disabled = false;

    if (result.error) {
      msg.textContent = "Erro ao guardar turma: " + result.error.message;
      return;
    }

    alert(id ? "Turma actualizada." : "Turma cadastrada.");
    renderClasses();
  }

  async function toggleLevel(id, active) {
    if (!isAdmin) return;

    const level = levelsCache.find(l => l.id === id);
    if (!level) return;

    const action = active ? "desactivar" : "activar";

    if (!confirm(`Pretendes ${action} o nível ${level.name}?`)) return;

    const { error } = await supabase
      .from("levels")
      .update({ active: !active })
      .eq("id", id);

    if (error) {
      alert("Não foi possível actualizar o nível: " + error.message);
      return;
    }

    renderClasses();
  }

  async function toggleClass(id, active) {
    if (!isAdmin) return;

    const cls = classesCache.find(c => c.id === id);
    if (!cls) return;

    const action = active ? "desactivar" : "activar";

    if (!confirm(`Pretendes ${action} esta turma?`)) return;

    const { error } = await supabase
      .from("classes")
      .update({ active: !active })
      .eq("id", id);

    if (error) {
      alert("Não foi possível actualizar a turma: " + error.message);
      return;
    }

    renderClasses();
  }

  async function deleteClassPermanently(id) {
    if (!isAdmin) {
      alert("Apenas o Administrador pode eliminar turmas.");
      return;
    }

    const cls = classesCache.find(c => c.id === id);
    if (!cls) return;

    const level = levelsCache.find(l => l.id === cls.level_id);
    const description =
      `${level?.name || "Nível"} · Turma ${cls.class_name} · ${cls.shift}`;

    const firstConfirmation = confirm(
      `ATENÇÃO: ELIMINAÇÃO DEFINITIVA\n\n` +
      `Turma: ${description}\n\n` +
      "Serão eliminados permanentemente os registos associados, incluindo:\n" +
      "• Matrículas e histórico das matrículas\n" +
      "• Sessões e registos de assiduidade\n" +
      "• Mensalidades e histórico financeiro\n" +
      "• Pagamentos associados\n" +
      "• Formadores atribuídos\n" +
      "• Ocorrências ligadas à turma\n\n" +
      "Os cadastros permanentes dos estudantes e as contas dos formadores serão preservados.\n\n" +
      "Esta operação NÃO pode ser desfeita.\n\n" +
      "Queres continuar?"
    );

    if (!firstConfirmation) return;

    const secondConfirmation = prompt(
      `Para confirmar a eliminação definitiva de "${description}", escreve ELIMINAR:`
    );

    if (secondConfirmation !== "ELIMINAR") {
      alert("Operação cancelada. A turma não foi eliminada.");
      return;
    }

    const button = document.querySelector(
      `[data-action="delete-class"][data-id="${CSS.escape(id)}"]`
    );

    if (button) {
      button.disabled = true;
      button.textContent = "A eliminar...";
    }

    const { error } = await supabase.rpc(
      "delete_class_permanently",
      { p_class_id: id }
    );

    if (error) {
      alert(
        "Não foi possível eliminar a turma.\n\n" +
        error.message
      );

      if (button) {
        button.disabled = false;
        button.textContent = "Eliminar definitivamente";
      }

      return;
    }

    alert(
      "Turma eliminada definitivamente.\n\n" +
      "Os cadastros permanentes dos estudantes foram preservados."
    );

    return renderClasses();
  }

  async function removeTrainer(classId, trainerId) {
    if (!isAdmin) return;

    if (!confirm("Retirar este formador da turma?")) return;

    const { error } = await supabase
      .from("class_trainers")
      .delete()
      .eq("class_id", classId)
      .eq("trainer_id", trainerId);

    if (error) {
      alert("Não foi possível retirar o formador: " + error.message);
      return;
    }

    alert("Formador retirado da turma.");
    renderClasses();
  }

  // =========================================================
  // MÓDULO ESTUDANTES
  // =========================================================

  async function renderStudents() {
    pageContent.innerHTML = `
      <div class="section-heading">
        <div>
          <h3>Gestão de estudantes</h3>
          <p class="muted">
            Consulta e pesquisa dos cadastros existentes.
          </p>
        </div>

        <div>
          <button
            type="button"
            class="btn-primary"
            data-action="new-student"
          >
            + Novo estudante
          </button>

          ${isAdmin ? `
            <button type="button" data-page="recovery">
              Recuperação de Dados
            </button>
          ` : ""}
        </div>
      </div>

      <div class="student-toolbar">
        <input
          id="student-search"
          type="search"
          placeholder="Pesquisar por nome, código ou BI..."
        >
      </div>

      <div id="students-message">A carregar estudantes...</div>
      <div id="students-list"></div>
    `;

    const { data, error } = await supabase
      .from("students")
      .select(`
        id,
        student_code,
        full_name,
        bi_number,
        phone,
        guardian_name,
        guardian_phone,
        date_of_birth,
        gender,
        status,
        notes
      `)
      .is("deleted_at", null)
      .order("full_name", { ascending: true });

    const message = $("students-message");

    if (!message) return;

    if (error) {
      message.textContent =
        "Não foi possível carregar os estudantes: " + error.message;
      return;
    }

    studentsCache = data || [];

    message.textContent =
      `Total de estudantes encontrados: ${studentsCache.length}`;

    displayStudents(studentsCache);

    $("student-search").addEventListener("input", e => {
      const term = e.target.value.trim().toLowerCase();

      displayStudents(
        studentsCache.filter(s =>
          [s.full_name, s.student_code, s.bi_number].some(v =>
            String(v || "").toLowerCase().includes(term)
          )
        )
      );
    });
  }

  function displayStudents(students) {
    const container = $("students-list");
    if (!container) return;

    if (!students.length) {
      container.innerHTML = "<p>Nenhum estudante encontrado.</p>";
      return;
    }

    container.innerHTML = `
      <div class="student-table-wrap">
        <table class="student-table">
          <thead>
            <tr>
              <th>Código</th>
              <th>Nome completo</th>
              <th>BI</th>
              <th>Telefone</th>
              <th>Estado</th>
              <th>Acção</th>
            </tr>
          </thead>

          <tbody>
            ${students.map(s => `
              <tr>
                <td>${escapeHTML(s.student_code || "—")}</td>
                <td>${escapeHTML(s.full_name)}</td>
                <td>${escapeHTML(s.bi_number || "—")}</td>
                <td>${escapeHTML(s.phone || "—")}</td>
                <td>${escapeHTML(statusLabel(s.status))}</td>
                <td>
                  <button
                    type="button"
                    data-action="edit-student"
                    data-id="${escapeHTML(s.id)}"
                  >
                    Consultar / Editar
                  </button>

                  ${isAdmin ? `
                    <button
                      type="button"
                      data-action="delete-student"
                      data-id="${escapeHTML(s.id)}"
                    >
                      Eliminar
                    </button>
                  ` : ""}
                </td>
              </tr>
            `).join("")}
          </tbody>
        </table>
      </div>
    `;
  }

  async function renderDeletedStudents() {
    if (!isAdmin) return renderPage("overview");

    pageContent.innerHTML = `
      <div class="section-heading">
        <div>
          <h3>Recuperação de Dados</h3>
          <p class="muted">
            Estudantes eliminados da lista normal.
            Podes recuperar os seus cadastros.
          </p>
        </div>

        <button type="button" data-page="students">
          Voltar aos estudantes
        </button>
      </div>

      <div id="recovery-message">
        A carregar registos eliminados...
      </div>

      <div id="deleted-students-list"></div>
    `;

    const { data, error } = await supabase.rpc("get_deleted_students");
    const message = $("recovery-message");

    if (!message) return;

    if (error) {
      message.textContent =
        "Não foi possível consultar os registos: " + error.message;
      return;
    }

    const list = data || [];

    message.textContent =
      `Total de estudantes na recuperação: ${list.length}`;

    displayDeletedStudents(list);
  }

  function displayDeletedStudents(students) {
    const container = $("deleted-students-list");
    if (!container) return;

    if (!students.length) {
      container.innerHTML =
        "<p>Não existem estudantes na área de recuperação.</p>";
      return;
    }

    container.innerHTML = `
      <div class="student-table-wrap">
        <table class="student-table">
          <thead>
            <tr>
              <th>Código</th>
              <th>Nome completo</th>
              <th>BI</th>
              <th>Data da eliminação</th>
              <th>Motivo</th>
              <th>Acção</th>
            </tr>
          </thead>

          <tbody>
            ${students.map(s => `
              <tr>
                <td>${escapeHTML(s.student_code || "—")}</td>
                <td>${escapeHTML(s.full_name)}</td>
                <td>${escapeHTML(s.bi_number || "—")}</td>
                <td>${escapeHTML(formatDate(s.deleted_at))}</td>
                <td>${escapeHTML(s.deletion_reason || "Não indicado")}</td>
                <td>
                  <button
                    type="button"
                    data-action="restore-student"
                    data-id="${escapeHTML(s.id)}"
                  >
                    Restaurar
                  </button>
                </td>
              </tr>
            `).join("")}
          </tbody>
        </table>
      </div>
    `;
  }

  function formatDate(value) {
    if (!value) return "—";

    const date = new Date(value);

    return Number.isNaN(date.getTime())
      ? "—"
      : date.toLocaleString("pt-PT");
  }

  function statusLabel(status) {
    return ({
      active: "Activo",
      dropout: "Desistente",
      completed: "Concluído",
      suspended: "Suspenso"
    })[status] || status || "—";
  }

  function nullable(value) {
    const v = String(value ?? "").trim();
    return v === "" ? null : v;
  }

  function renderStudentForm(student = null) {
    const editing = Boolean(student);

    pageContent.innerHTML = `
      <div class="section-heading">
        <div>
          <h3>${editing ? "Ficha do estudante" : "Novo estudante"}</h3>
          <p class="muted">
            ${editing
              ? "Consulta ou actualiza o cadastro."
              : "Preenche os dados disponíveis."}
          </p>
        </div>
      </div>

      <form id="student-form">
        <div class="student-form-grid">

          <label>
            Código do estudante
            <input
              name="student_code"
              value="${escapeHTML(student?.student_code || "")}"
            >
          </label>

          <label>
            Nome completo *
            <input
              name="full_name"
              required
              value="${escapeHTML(student?.full_name || "")}"
            >
          </label>

          <label>
            Número do BI
            <input
              name="bi_number"
              value="${escapeHTML(student?.bi_number || "")}"
            >
          </label>

          <label>
            Telefone
            <input
              name="phone"
              value="${escapeHTML(student?.phone || "")}"
            >
          </label>

          <label>
            Nome do encarregado
            <input
              name="guardian_name"
              value="${escapeHTML(student?.guardian_name || "")}"
            >
          </label>

          <label>
            Telefone do encarregado
            <input
              name="guardian_phone"
              value="${escapeHTML(student?.guardian_phone || "")}"
            >
          </label>

          <label>
            Data de nascimento
            <input
              name="date_of_birth"
              type="date"
              value="${escapeHTML(student?.date_of_birth || "")}"
            >
          </label>

          <label>
            Sexo
            <select name="gender">
              <option value="">Não indicado</option>
              <option value="Masculino" ${student?.gender === "Masculino" ? "selected" : ""}>
                Masculino
              </option>
              <option value="Feminino" ${student?.gender === "Feminino" ? "selected" : ""}>
                Feminino
              </option>
            </select>
          </label>

          <label>
            Estado
            <select name="status">
              ${["active", "dropout", "completed", "suspended"]
                .map(v => `
                  <option
                    value="${v}"
                    ${(student?.status || "active") === v ? "selected" : ""}
                  >
                    ${statusLabel(v)}
                  </option>
                `).join("")}
            </select>
          </label>

          <label class="student-notes">
            Observações
            <textarea name="notes">${escapeHTML(student?.notes || "")}</textarea>
          </label>

        </div>

        <p class="muted">* Campo obrigatório.</p>

        <div class="student-form-actions">
          <button type="submit" class="btn-primary">
            ${editing ? "Guardar alterações" : "Cadastrar estudante"}
          </button>

          <button type="button" data-page="students">
            Voltar à lista
          </button>
        </div>

        <p id="student-form-message"></p>
      </form>
    `;

    if (student) {
      $("student-form").dataset.studentId = student.id;
    }
  }

  // =========================================================
  // PERFIL
  // =========================================================

  async function renderProfile() {
    const p = currentProfile || {};

    pageContent.innerHTML = `
      <div class="section-heading">
        <div>
          <h3>Meu perfil</h3>
          <p class="muted">
            Actualiza os teus dados pessoais e a palavra-passe.
          </p>
        </div>
      </div>

      <div class="account-card">
        <div class="profile-layout">

          <div>
            <div id="profile-photo-preview">
              ${p.avatar_url
                ? `<img class="profile-avatar" src="${escapeHTML(p.avatar_url)}" alt="Fotografia de perfil">`
                : `<div class="profile-avatar">SEC</div>`}
            </div>

            <label for="profile-photo">
              Fotografia (JPG, PNG ou WebP; máximo 5 MB)
            </label>

            <input
              id="profile-photo"
              type="file"
              accept="image/jpeg,image/png,image/webp"
            >

            <button type="button" data-action="upload-photo">
              Carregar fotografia
            </button>

            <p id="photo-message" class="inline-message"></p>
          </div>

          <form id="profile-form">
            <div class="profile-grid">

              <label>
                Nome completo
                <input
                  name="full_name"
                  required
                  value="${escapeHTML(p.full_name || "")}"
                >
              </label>

              <label>
                Telefone
                <input
                  name="phone"
                  value="${escapeHTML(p.phone || "")}"
                  placeholder="Ex.: 9XXXXXXXX"
                >
              </label>

              <label>
                E-mail
                <input
                  value="${escapeHTML(currentUser?.email || "")}"
                  disabled
                >
              </label>

              <label>
                Função
                <input
                  value="${escapeHTML(roleLabels[p.role] || "")}"
                  disabled
                >
              </label>

            </div>

            <button class="btn-primary" type="submit">
              Guardar perfil
            </button>

            <p id="profile-message" class="inline-message"></p>
          </form>

        </div>
      </div>

      <div class="account-card">
        <h3>Alterar palavra-passe</h3>

        <form id="change-password-form">
          <div class="profile-grid">

            <label>
              Nova palavra-passe
              <input
                name="password"
                type="password"
                minlength="8"
                required
                autocomplete="new-password"
              >
            </label>

            <label>
              Confirmar palavra-passe
              <input
                name="confirm"
                type="password"
                minlength="8"
                required
                autocomplete="new-password"
              >
            </label>

          </div>

          <button class="btn-primary" type="submit">
            Actualizar palavra-passe
          </button>

          <p id="password-message" class="inline-message"></p>
        </form>
      </div>
    `;
  }

  // =========================================================
  // CONTAS DE UTILIZADORES
  // =========================================================

  async function renderAccounts() {
    if (!isAdmin) return renderPage("overview");

    pageContent.innerHTML = `
      <div class="section-heading">
        <div>
          <h3>Contas de utilizadores</h3>
          <p class="muted">
            Aprova pedidos e administra as contas de directores e formadores.
          </p>
        </div>
      </div>

      <h3>Pedidos pendentes</h3>
      <div id="pending-accounts">A carregar pedidos...</div>

      <h3>Contas existentes</h3>
      <div id="managed-accounts">A carregar contas...</div>

      <h3>Histórico de alterações</h3>
      <div id="account-history">A carregar histórico...</div>
    `;

    const [
      { data: requests, error: reqError },
      { data: profiles, error: profError }
    ] = await Promise.all([
      supabase
        .from("account_requests")
        .select("id,user_id,requested_role,status,email,created_at,review_notes")
        .eq("status", "pending")
        .order("created_at", { ascending: true }),

      supabase
        .from("profiles")
        .select("id,full_name,role,active,approval_status,phone,created_at")
        .neq("role", "admin")
        .order("full_name", { ascending: true })
    ]);

    if (reqError) {
      $("pending-accounts").textContent =
        "Erro ao carregar pedidos: " + reqError.message;
    } else if (!requests?.length) {
      $("pending-accounts").innerHTML =
        "<p>Não existem pedidos pendentes.</p>";
    } else {
      $("pending-accounts").innerHTML = requests.map(r => `
        <article class="account-card">
          <strong>${escapeHTML(r.email || "E-mail não disponível")}</strong>

          <p>
            Função solicitada:
            ${escapeHTML(roleLabels[r.requested_role] || r.requested_role)}
          </p>

          <small>Pedido: ${escapeHTML(formatDate(r.created_at))}</small>

          <div class="account-actions">
            <button
              type="button"
              data-action="approve-request"
              data-id="${escapeHTML(r.id)}"
            >
              Aprovar
            </button>

            <button
              type="button"
              data-action="reject-request"
              data-id="${escapeHTML(r.id)}"
            >
              Rejeitar
            </button>
          </div>
        </article>
      `).join("");
    }

    if (profError) {
      $("managed-accounts").textContent =
        "Erro ao carregar contas: " + profError.message;
    } else if (!profiles?.length) {
      $("managed-accounts").innerHTML =
        "<p>Ainda não existem outras contas.</p>";
    } else {
      $("managed-accounts").innerHTML = profiles.map(p => `
        <article class="account-card">
          <strong>${escapeHTML(p.full_name)}</strong>

          <p>
            ${escapeHTML(roleLabels[p.role] || p.role)}
            · ${p.active ? "Activa" : "Desactivada"}
            · ${escapeHTML(p.approval_status)}
          </p>

          <small>Criada: ${escapeHTML(formatDate(p.created_at))}</small>

          <div class="account-actions">

            <label>
              Função

              <select id="role-${escapeHTML(p.id)}">
                <option
                  value="trainer"
                  ${p.role === "trainer" ? "selected" : ""}
                >
                  Formador
                </option>

                <option
                  value="director"
                  ${p.role === "director" ? "selected" : ""}
                >
                  Director
                </option>
              </select>
            </label>

            <button
              type="button"
              data-action="save-account"
              data-id="${escapeHTML(p.id)}"
              data-active="${p.active ? "true" : "false"}"
            >
              Guardar função
            </button>

            <button
              type="button"
              data-action="toggle-account"
              data-id="${escapeHTML(p.id)}"
              data-active="${p.active ? "true" : "false"}"
            >
              ${p.active ? "Desactivar" : "Activar"}
            </button>

          </div>
        </article>
      `).join("");
    }

    const { data: history, error: histError } = await supabase
      .from("profile_change_history")
      .select(`
        id,
        profile_id,
        changed_by,
        old_role,
        new_role,
        old_active,
        new_active,
        reason,
        changed_at
      `)
      .order("changed_at", { ascending: false })
      .limit(30);

    if (histError) {
      $("account-history").textContent =
        "Erro ao carregar histórico: " + histError.message;
    } else if (!history?.length) {
      $("account-history").innerHTML =
        "<p>Ainda não existem alterações registadas.</p>";
    } else {
      const ids = [...new Set(history.map(h => h.profile_id))];

      const { data: names } = await supabase
        .from("profiles")
        .select("id,full_name")
        .in("id", ids);

      const nameMap = Object.fromEntries(
        (names || []).map(n => [n.id, n.full_name])
      );

      $("account-history").innerHTML = `
        <div class="student-table-wrap">
          <table class="student-table">
            <thead>
              <tr>
                <th>Conta</th>
                <th>Alteração</th>
                <th>Motivo</th>
                <th>Data</th>
              </tr>
            </thead>

            <tbody>
              ${history.map(h => `
                <tr>
                  <td>
                    ${escapeHTML(nameMap[h.profile_id] || h.profile_id)}
                  </td>

                  <td>
                    ${escapeHTML(roleLabels[h.old_role] || h.old_role)}
                    →
                    ${escapeHTML(roleLabels[h.new_role] || h.new_role)};
                    ${h.old_active ? "Activa" : "Desactivada"}
                    →
                    ${h.new_active ? "Activa" : "Desactivada"}
                  </td>

                  <td>${escapeHTML(h.reason || "—")}</td>
                  <td>${escapeHTML(formatDate(h.changed_at))}</td>
                </tr>
              `).join("")}
            </tbody>
          </table>
        </div>
      `;
    }
  }

  async function approveOrReject(requestId, approve) {
    const note = prompt(
      approve
        ? "Observação da aprovação (opcional):"
        : "Indica o motivo da rejeição (opcional):"
    );

    if (note === null) return;

    const { error } = await supabase.rpc(
      approve ? "approve_account_request" : "reject_account_request",
      {
        p_request_id: requestId,
        p_review_notes: nullable(note)
      }
    );

    if (error) {
      alert("Não foi possível concluir a operação: " + error.message);
      return;
    }

    alert(
      approve
        ? "Pedido aprovado. O utilizador já pode iniciar sessão."
        : "Pedido rejeitado."
    );

    renderAccounts();
  }

  async function manageAccount(profileId, role, active) {
    const reason = prompt("Motivo da alteração (opcional):");

    if (reason === null) return;

    const { error } = await supabase.rpc("manage_user_account", {
      p_profile_id: profileId,
      p_new_role: role,
      p_new_active: active,
      p_reason: nullable(reason)
    });

    if (error) {
      alert("Não foi possível actualizar a conta: " + error.message);
      return;
    }

    alert("Conta actualizada com sucesso.");
    renderAccounts();
  }

  // =========================================================
  // ACÇÕES E NAVEGAÇÃO
  // =========================================================

  pageContent.addEventListener("click", async event => {
    const pageButton = event.target.closest("[data-page]");

    if (pageButton && pageContent.contains(pageButton)) {
      renderPage(pageButton.dataset.page);
      $("sidebar").classList.remove("open");
      return;
    }

    const button = event.target.closest("[data-action]");
    if (!button) return;

    const action = button.dataset.action;

    if (action === "new-student") return renderStudentForm();

    if (action === "back-students") return renderStudents();

    if (action === "edit-student") {
      const s = studentsCache.find(x => x.id === button.dataset.id);
      if (s) renderStudentForm(s);
      return;
    }

    if (action === "open-recovery") return renderPage("recovery");

    if (action === "new-level") return renderLevelForm();

    if (action === "edit-level") {
      const level = levelsCache.find(x => x.id === button.dataset.id);
      if (level) renderLevelForm(level);
      return;
    }

    if (action === "toggle-level") {
      return toggleLevel(
        button.dataset.id,
        button.dataset.active === "true"
      );
    }

    if (action === "seed-levels") {
      if (!isAdmin) return;

      if (!confirm("Criar os sete níveis padrão?")) return;

      const payload = defaultLevels.map((name, index) => ({
        name,
        sort_order: index + 1,
        active: true
      }));

      const { error } = await supabase.from("levels").insert(payload);

      if (error) {
        alert("Não foi possível criar os níveis: " + error.message);
        return;
      }

      alert("Os sete níveis foram criados.");
      return renderClasses();
    }

    if (action === "new-class") return renderClassForm();

    if (action === "edit-class") {
      const cls = classesCache.find(x => x.id === button.dataset.id);
      if (cls) renderClassForm(cls);
      return;
    }

    if (action === "toggle-class") {
      return toggleClass(
        button.dataset.id,
        button.dataset.active === "true"
      );
    }

    if (action === "delete-class") {
      return deleteClassPermanently(button.dataset.id);
    }

    if (action === "assign-trainers") {
      return renderTrainerAssignment(button.dataset.id);
    }

    if (action === "remove-trainer") {
      return removeTrainer(
        button.dataset.classId,
        button.dataset.trainerId
      );
    }

    if (action === "cancel-classes") return renderClasses();

    if (action === "delete-student") {
      if (!isAdmin) {
        return alert("Apenas o administrador pode eliminar estudantes.");
      }

      const s = studentsCache.find(x => x.id === button.dataset.id);
      if (!s) return;

      if (!confirm(
        `Pretendes eliminar o cadastro de ${s.full_name}?\n\n` +
        "O histórico será preservado e poderás recuperar o cadastro posteriormente."
      )) return;

      const reason = prompt(
        "Indica o motivo da eliminação (opcional):"
      );

      if (reason === null) return;

      button.disabled = true;
      button.textContent = "A eliminar...";

      const { error } = await supabase.rpc("soft_delete_student", {
        p_student_id: s.id,
        p_reason: reason.trim() || null
      });

      if (error) {
        alert("Não foi possível eliminar: " + error.message);
        button.disabled = false;
        button.textContent = "Eliminar";
        return;
      }

      alert("Cadastro enviado para Recuperação de Dados.");
      return renderStudents();
    }

    if (action === "restore-student") {
      if (!isAdmin) {
        return alert("Apenas o administrador pode recuperar estudantes.");
      }

      if (!confirm("Pretendes restaurar este cadastro?")) return;

      button.disabled = true;
      button.textContent = "A restaurar...";

      const { error } = await supabase.rpc("restore_student", {
        p_student_id: button.dataset.id
      });

      if (error) {
        alert("Não foi possível restaurar: " + error.message);
        button.disabled = false;
        button.textContent = "Restaurar";
        return;
      }

      alert("Estudante restaurado com sucesso.");
      return renderDeletedStudents();
    }

    if (action === "approve-request") {
      return approveOrReject(button.dataset.id, true);
    }

    if (action === "reject-request") {
      return approveOrReject(button.dataset.id, false);
    }

    if (action === "save-account") {
      if (!isAdmin) return;

      const role =
        $("role-" + button.dataset.id)?.value || "trainer";

      return manageAccount(
        button.dataset.id,
        role,
        button.dataset.active === "true"
      );
    }

    if (action === "toggle-account") {
      if (!isAdmin) return;

      const active = button.dataset.active !== "true";
      const role =
        $("role-" + button.dataset.id)?.value || "trainer";

      return manageAccount(button.dataset.id, role, active);
    }

    if (action === "upload-photo") return uploadProfilePhoto();
  });

  // =========================================================
  // FORMULÁRIOS INTERNOS
  // =========================================================

  pageContent.addEventListener("submit", async event => {
    const form = event.target;

    if (form.id === "level-form") {
      event.preventDefault();
      if (!isAdmin) return;
      return saveLevelForm(form);
    }

    if (form.id === "class-form") {
      event.preventDefault();
      if (!isAdmin) return;
      return saveClassForm(form);
    }

    if (form.id === "assign-trainer-form") {
      event.preventDefault();
      if (!isAdmin) return;

      const fd = new FormData(form);
      const classId = String(fd.get("class_id"));
      const trainerId = String(fd.get("trainer_id"));

      const msg = $("assign-message");

      if (!classId || !trainerId) {
        msg.textContent = "Selecciona um formador.";
        return;
      }

      const submit = form.querySelector('[type="submit"]');
      submit.disabled = true;
      msg.textContent = "A atribuir...";

      const { error } = await supabase
        .from("class_trainers")
        .insert({
          class_id: classId,
          trainer_id: trainerId
        });

      submit.disabled = false;

      if (error) {
        msg.textContent =
          "Não foi possível atribuir o formador: " + error.message;
        return;
      }

      alert("Formador atribuído com sucesso.");
      return renderClasses();
    }

    if (form.id === "student-form") {
      event.preventDefault();

      const submit = form.querySelector('[type="submit"]');
      const message = $("student-form-message");
      const id = form.dataset.studentId || null;
      const fd = new FormData(form);

      const payload = {
        student_code: nullable(fd.get("student_code")),
        full_name: String(fd.get("full_name") || "").trim(),
        bi_number: nullable(fd.get("bi_number")),
        phone: nullable(fd.get("phone")),
        guardian_name: nullable(fd.get("guardian_name")),
        guardian_phone: nullable(fd.get("guardian_phone")),
        date_of_birth: nullable(fd.get("date_of_birth")),
        gender: nullable(fd.get("gender")),
        status: fd.get("status"),
        notes: nullable(fd.get("notes"))
      };

      if (!payload.full_name) {
        message.textContent = "O nome completo é obrigatório.";
        return;
      }

      submit.disabled = true;
      message.textContent = "A guardar...";

      const result = id
        ? await supabase
            .from("students")
            .update({
              ...payload,
              updated_at: new Date().toISOString()
            })
            .eq("id", id)
        : await supabase
            .from("students")
            .insert(payload);

      submit.disabled = false;

      if (result.error) {
        message.textContent =
          "Erro ao guardar: " + result.error.message;
        return;
      }

      alert(id
        ? "Dados actualizados."
        : "Estudante cadastrado com sucesso."
      );

      return renderStudents();
    }

    if (form.id === "profile-form") {
      event.preventDefault();

      const fd = new FormData(form);

      const payload = {
        full_name: String(fd.get("full_name") || "").trim(),
        phone: nullable(fd.get("phone"))
      };

      const msg = $("profile-message");

      if (!payload.full_name) {
        msg.textContent = "O nome é obrigatório.";
        return;
      }

      const { data, error } = await supabase
        .from("profiles")
        .update(payload)
        .eq("id", currentUser.id)
        .select(`
          id,
          full_name,
          role,
          active,
          approval_status,
          phone,
          avatar_url
        `)
        .single();

      if (error) {
        msg.textContent =
          "Não foi possível guardar: " + error.message;
        return;
      }

      currentProfile = data;
      setIdentity(data, currentUser);
      msg.textContent = "Perfil actualizado.";
    }

    if (form.id === "change-password-form") {
      event.preventDefault();

      const fd = new FormData(form);
      const a = String(fd.get("password") || "");
      const b = String(fd.get("confirm") || "");
      const msg = $("password-message");

      if (a.length < 8) {
        msg.textContent =
          "A palavra-passe deve ter pelo menos 8 caracteres.";
        return;
      }

      if (a !== b) {
        msg.textContent = "As palavras-passe não coincidem.";
        return;
      }

      const { error } = await supabase.auth.updateUser({
        password: a
      });

      msg.textContent = error
        ? "Erro: " + error.message
        : "Palavra-passe actualizada com sucesso.";

      if (!error) form.reset();
    }
  });

  // =========================================================
  // FOTOGRAFIA DO PERFIL
  // =========================================================

  async function uploadProfilePhoto() {
    const input = $("profile-photo");
    const msg = $("photo-message");
    const file = input?.files?.[0];

    if (!file) {
      msg.textContent = "Selecciona primeiro uma fotografia.";
      return;
    }

    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) {
      msg.textContent =
        "Formato não permitido. Usa JPG, PNG ou WebP.";
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      msg.textContent =
        "A fotografia não pode ultrapassar 5 MB.";
      return;
    }

    msg.textContent = "A carregar fotografia...";

    const ext =
      file.type === "image/png"
        ? "png"
        : file.type === "image/webp"
          ? "webp"
          : "jpg";

    const path =
      `${currentUser.id}/profile-${Date.now()}.${ext}`;

    const { error: uploadError } = await supabase
      .storage
      .from(photoBucket)
      .upload(path, file, {
        upsert: true,
        contentType: file.type
      });

    if (uploadError) {
      msg.textContent =
        "Erro ao carregar: " + uploadError.message;
      return;
    }

    const { data: urlData } = supabase
      .storage
      .from(photoBucket)
      .getPublicUrl(path);

    const { data, error } = await supabase
      .from("profiles")
      .update({ avatar_url: urlData.publicUrl })
      .eq("id", currentUser.id)
      .select(`
        id,
        full_name,
        role,
        active,
        approval_status,
        phone,
        avatar_url
      `)
      .single();

    if (error) {
      msg.textContent =
        "Fotografia carregada, mas não foi possível actualizar o perfil: " +
        error.message;
      return;
    }

    currentProfile = data;
    setIdentity(data, currentUser);

    $("profile-photo-preview").innerHTML = `
      <img
        class="profile-avatar"
        src="${escapeHTML(data.avatar_url)}"
        alt="Fotografia de perfil"
      >
    `;

    msg.textContent = "Fotografia actualizada.";
  }

  // =========================================================
  // AUTENTICAÇÃO
  // =========================================================

  document.querySelectorAll("[data-auth-view]").forEach(btn => {
    btn.addEventListener("click", () => {
      showAuthPanel(
        btn.dataset.authView === "signup"
          ? "signup-panel"
          : "forgot-panel"
      );
    });
  });

  loginForm.addEventListener("submit", async e => {
    e.preventDefault();

    const button = loginForm.querySelector('[type="submit"]');

    button.disabled = true;
    button.textContent = "A entrar...";
    loginMessage.textContent = "";

    const { data, error } = await supabase.auth.signInWithPassword({
      email: $("email").value.trim(),
      password: $("password").value
    });

    button.disabled = false;
    button.textContent = "Iniciar sessão";

    if (error) {
      loginMessage.textContent =
        "Não foi possível iniciar sessão. Verifica os dados e tenta novamente.";
      return;
    }

    await showApp(data.user);
  });

  $("signup-form").addEventListener("submit", async e => {
    e.preventDefault();

    const form = e.currentTarget;
    const button = form.querySelector('[type="submit"]');

    const name = $("signup-name").value.trim();
    const email = $("signup-email").value.trim();
    const role = $("signup-role").value;
    const password = $("signup-password").value;
    const confirm = $("signup-confirm").value;
    const msg = $("signup-message");

    if (password.length < 8) {
      msg.textContent =
        "A palavra-passe deve ter pelo menos 8 caracteres.";
      return;
    }

    if (password !== confirm) {
      msg.textContent = "As palavras-passe não coincidem.";
      return;
    }

    button.disabled = true;
    button.textContent = "A enviar pedido...";
    msg.textContent = "";

    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          full_name: name,
          requested_role: role
        },
        emailRedirectTo: redirectUrl
      }
    });

    button.disabled = false;
    button.textContent = "Enviar pedido";

    if (error) {
      msg.textContent =
        "Não foi possível criar o pedido: " + error.message;
      return;
    }

    form.reset();

    if (data.session) {
      await supabase.auth.signOut();
      showAuthPanel("signup-panel");
    }

    msg.textContent = data.session
      ? "Pedido enviado. Aguarda a aprovação do administrador antes de iniciar sessão."
      : "Registo recebido. Verifica o teu e-mail para confirmar a conta; depois aguarda a aprovação do administrador.";
  });

  $("forgot-form").addEventListener("submit", async e => {
    e.preventDefault();

    const msg = $("forgot-message");
    const button = e.currentTarget.querySelector('[type="submit"]');

    button.disabled = true;
    msg.textContent = "A enviar...";

    const { error } = await supabase.auth.resetPasswordForEmail(
      $("forgot-email").value.trim(),
      { redirectTo: redirectUrl }
    );

    button.disabled = false;

    msg.textContent = error
      ? "Não foi possível enviar a ligação: " + error.message
      : "Se o endereço estiver registado, receberás uma ligação para redefinir a palavra-passe. Verifica também o spam.";
  });

  $("reset-form").addEventListener("submit", async e => {
    e.preventDefault();

    const a = $("reset-password").value;
    const b = $("reset-confirm").value;
    const msg = $("reset-message");

    if (a.length < 8) {
      msg.textContent =
        "A palavra-passe deve ter pelo menos 8 caracteres.";
      return;
    }

    if (a !== b) {
      msg.textContent = "As palavras-passe não coincidem.";
      return;
    }

    const button = e.currentTarget.querySelector('[type="submit"]');

    button.disabled = true;
    msg.textContent = "A actualizar...";

    const { error } = await supabase.auth.updateUser({
      password: a
    });

    button.disabled = false;

    if (error) {
      msg.textContent =
        "Não foi possível actualizar: " + error.message;
      return;
    }

    msg.textContent =
      "Palavra-passe alterada. Já podes iniciar sessão.";

    await supabase.auth.signOut();
    recoveryMode = false;
    showLogin("Palavra-passe alterada com sucesso.");
  });

  // =========================================================
  // CONFIGURAÇÃO E CLIENTE SUPABASE
  // =========================================================

  if (!window.supabase || !configReady()) {
    showLogin(
      "Configuração do Supabase em falta. Consulta o ficheiro config.js."
    );

    loginForm.addEventListener("submit", e => {
      e.preventDefault();
      showLogin(
        "Configura a URL e a chave pública no ficheiro config.js."
      );
    });

    return;
  }

  supabase = window.supabase.createClient(
    cfg.SUPABASE_URL,
    cfg.SUPABASE_ANON_KEY
  );

  $("logout-btn").addEventListener("click", async () => {
    await supabase.auth.signOut();
    recoveryMode = false;
    showLogin("Sessão terminada.");
  });

  document.querySelectorAll("#sidebar [data-page]").forEach(el => {
    el.addEventListener("click", () => {
      renderPage(el.dataset.page);
      $("sidebar").classList.remove("open");
    });
  });

  $("menu-toggle").addEventListener("click", () => {
    $("sidebar").classList.toggle("open");
  });

  supabase.auth.onAuthStateChange((event, session) => {
    if (event === "PASSWORD_RECOVERY") {
      recoveryMode = true;
      loginScreen.hidden = false;
      appScreen.hidden = true;
      showAuthPanel("reset-panel");
    } else if (event === "SIGNED_OUT" && !recoveryMode) {
      showLogin("Sessão terminada.");
    }
  });

  supabase.auth.getSession().then(async ({ data, error }) => {
    if (error) {
      showLogin("Não foi possível restaurar a sessão.");
      return;
    }

    if (data.session && !recoveryMode) {
      await showApp(data.session.user);
    } else if (!recoveryMode) {
      showLogin();
    }
  });

})();
