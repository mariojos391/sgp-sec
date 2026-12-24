
(() => {
  const cfg = window.SGP_SEC_CONFIG || {};

  const loginScreen = document.getElementById("login-screen");
  const appScreen = document.getElementById("app-screen");
  const loginForm = document.getElementById("login-form");
  const loginMessage = document.getElementById("login-message");
  const pageTitle = document.getElementById("page-title");
  const pageContent = document.getElementById("page-content");
  const userEmail = document.getElementById("user-email");

  const labels = {
    overview: "Visão geral",
    students: "Estudantes",
    classes: "Turmas",
    enrollments: "Matrículas",
    attendance: "Assiduidade",
    payments: "Pagamentos",
    reports: "Relatórios"
  };

  let supabase = null;
  let studentsCache = [];

  function configReady() {
    return cfg.SUPABASE_URL &&
      cfg.SUPABASE_ANON_KEY &&
      !cfg.SUPABASE_URL.includes("COLOCA_AQUI") &&
      !cfg.SUPABASE_ANON_KEY.includes("COLOCA_AQUI");
  }

  function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;"
    })[char]);
  }

  function showLogin(message = "") {
    loginScreen.hidden = false;
    appScreen.hidden = true;
    loginMessage.textContent = message;
  }

  function showApp(user) {
    loginScreen.hidden = true;
    appScreen.hidden = false;
    userEmail.textContent = user?.email || "Utilizador";
    renderPage("overview");
  }

  function renderPage(page) {
    pageTitle.textContent = labels[page] || "Visão geral";

    document.querySelectorAll("[data-page]").forEach(el => {
      el.classList.toggle("active", el.dataset.page === page);
    });

    if (page === "overview") {
      pageContent.innerHTML = `
        <div class="welcome-panel">
          <div>
            <p class="eyebrow light">PAINEL DE CONTROLO</p>
            <h1>Bem-vindo ao SGP-SEC</h1>
            <p>Gestão pedagógica do Super English Center.</p>
          </div>
          <div class="welcome-icon">SEC</div>
        </div>

        <div class="section-heading">
          <div>
            <h3>Áreas do sistema</h3>
            <p class="muted">Acede aos módulos de gestão.</p>
          </div>
        </div>

        <div class="module-grid">
          ${Object.entries(labels).filter(([k]) => k !== "overview")
            .map(([k, v]) => `
              <button type="button" class="module-card" data-page="${k}">
                <span class="module-icon">
                  ${({students:"♙",classes:"▤",enrollments:"＋",
                    attendance:"✓",payments:"◇",reports:"▥"})[k]}
                </span>
                <strong>${v}</strong>
                <small>${({
                  students:"Cadastro e consulta",
                  classes:"Níveis e turnos",
                  enrollments:"Inscrições e reconfirmações",
                  attendance:"Presenças e faltas",
                  payments:"Mensalidades e recibos",
                  reports:"Consulta de informação"
                })[k]}</small>
              </button>
            `).join("")}
        </div>

        <div class="notice">
          <strong>Estado da aplicação</strong>
          <p>Autenticação activa. Módulo Estudantes ligado à base de dados.</p>
        </div>`;
    } else if (page === "students") {
      renderStudents();
    } else {
      pageContent.innerHTML = `
        <div class="empty-page">
          <h3>${labels[page] || "Módulo"}</h3>
          <p>Este módulo ainda está em desenvolvimento.</p>
          <p>Será ligado às tabelas e funções existentes no Supabase.</p>
        </div>`;
    }
  }

  async function renderStudents() {
    pageContent.innerHTML = `
      <div class="section-heading">
        <div>
          <h3>Gestão de estudantes</h3>
          <p class="muted">Consulta e pesquisa dos cadastros existentes.</p>
        </div>
        <button type="button" class="btn-primary" data-action="new-student">
          + Novo estudante
        </button>
      </div>

      <div class="student-toolbar">
        <input id="student-search" type="search"
          placeholder="Pesquisar por nome, código ou BI...">
      </div>

      <div id="students-message">A carregar estudantes...</div>
      <div id="students-list"></div>`;

    const { data, error } = await supabase
      .from("students")
      .select(`
        id, student_code, full_name, bi_number,
        phone, guardian_name, guardian_phone,
        date_of_birth, gender, status, notes
      `)
      .order("full_name", { ascending: true });

    const message = document.getElementById("students-message");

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

    const search = document.getElementById("student-search");

    search.addEventListener("input", e => {
      const term = e.target.value.trim().toLowerCase();

      const filtered = studentsCache.filter(s =>
        [s.full_name, s.student_code, s.bi_number]
          .some(value => String(value || "").toLowerCase().includes(term))
      );

      displayStudents(filtered);
    });
  }

  function displayStudents(students) {
    const container = document.getElementById("students-list");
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
                  <button type="button" data-action="edit-student"
                    data-id="${escapeHTML(s.id)}">
                    Consultar / Editar
                  </button>
                </td>
              </tr>
            `).join("")}
          </tbody>
        </table>
      </div>`;
  }

  function statusLabel(status) {
    return ({
      active: "Activo",
      dropout: "Desistente",
      completed: "Concluído",
      suspended: "Suspenso"
    })[status] || status || "—";
  }

  function renderStudentForm(student = null) {
    const editing = Boolean(student);

    pageContent.innerHTML = `
      <div class="section-heading">
        <div>
          <h3>${editing ? "Ficha do estudante" : "Novo estudante"}</h3>
          <p class="muted">
            ${editing ? "Consulta ou actualiza o cadastro." :
              "Preenche os dados disponíveis."}
          </p>
        </div>
      </div>

      <form id="student-form">
        <div class="student-form-grid">
          <label>Código do estudante
            <input name="student_code"
              value="${escapeHTML(student?.student_code || "")}">
          </label>

          <label>Nome completo *
            <input name="full_name" required
              value="${escapeHTML(student?.full_name || "")}">
          </label>

          <label>Número do BI
            <input name="bi_number"
              value="${escapeHTML(student?.bi_number || "")}">
          </label>

          <label>Telefone
            <input name="phone"
              value="${escapeHTML(student?.phone || "")}">
          </label>

          <label>Nome do encarregado
            <input name="guardian_name"
              value="${escapeHTML(student?.guardian_name || "")}">
          </label>

          <label>Telefone do encarregado
            <input name="guardian_phone"
              value="${escapeHTML(student?.guardian_phone || "")}">
          </label>

          <label>Data de nascimento
            <input name="date_of_birth" type="date"
              value="${escapeHTML(student?.date_of_birth || "")}">
          </label>

          <label>Sexo
            <select name="gender">
              <option value="">Não indicado</option>
              <option value="Masculino" ${student?.gender === "Masculino" ? "selected" : ""}>Masculino</option>
              <option value="Feminino" ${student?.gender === "Feminino" ? "selected" : ""}>Feminino</option>
            </select>
          </label>

          <label>Estado
            <select name="status">
              ${["active","dropout","completed","suspended"].map(v => `
                <option value="${v}"
                  ${(student?.status || "active") === v ? "selected" : ""}>
                  ${statusLabel(v)}
                </option>
              `).join("")}
            </select>
          </label>

          <label class="student-notes">Observações
            <textarea name="notes">${escapeHTML(student?.notes || "")}</textarea>
          </label>
        </div>

        <p class="muted">* Campo obrigatório.</p>

        <div class="student-form-actions">
          <button type="submit" class="btn-primary">
            ${editing ? "Guardar alterações" : "Cadastrar estudante"}
          </button>
          <button type="button" data-action="back-students">
            Voltar à lista
          </button>
        </div>

        <p id="student-form-message"></p>
      </form>`;

    const studentForm = document.getElementById("student-form");

    if (studentForm && student) {
      studentForm.dataset.studentId = student.id;
    }
  }

  function nullable(value) {
    const v = String(value ?? "").trim();
    return v === "" ? null : v;
  }

  // Navegação e acções dos módulos
  pageContent.addEventListener("click", async event => {
    const pageButton = event.target.closest("[data-page]");

    if (pageButton && pageContent.contains(pageButton)) {
      renderPage(pageButton.dataset.page);
      document.getElementById("sidebar").classList.remove("open");
      return;
    }

    const button = event.target.closest("[data-action]");
    if (!button) return;

    const action = button.dataset.action;

    if (action === "new-student") {
      renderStudentForm();
      return;
    }

    if (action === "back-students") {
      renderStudents();
      return;
    }

    if (action === "edit-student") {
      const student = studentsCache.find(s => s.id === button.dataset.id);
      if (student) renderStudentForm(student);
    }
  });

  // Registo e actualização de estudantes
  pageContent.addEventListener("submit", async event => {
    if (event.target.id !== "student-form") return;

    event.preventDefault();

    const form = event.target;
    const submitButton = form.querySelector('[type="submit"]');
    const message = document.getElementById("student-form-message");
    const editingId = form.dataset.studentId || null;

    const formData = new FormData(form);

    const payload = {
      student_code: nullable(formData.get("student_code")),
      full_name: String(formData.get("full_name") || "").trim(),
      bi_number: nullable(formData.get("bi_number")),
      phone: nullable(formData.get("phone")),
      guardian_name: nullable(formData.get("guardian_name")),
      guardian_phone: nullable(formData.get("guardian_phone")),
      date_of_birth: nullable(formData.get("date_of_birth")),
      gender: nullable(formData.get("gender")),
      status: formData.get("status"),
      notes: nullable(formData.get("notes"))
    };

    if (!payload.full_name) {
      message.textContent = "O nome completo é obrigatório.";
      return;
    }

    submitButton.disabled = true;
    message.textContent = "A guardar...";

    let result;

    try {
      if (editingId) {
        result = await supabase
          .from("students")
          .update({
            ...payload,
            updated_at: new Date().toISOString()
          })
          .eq("id", editingId);
      } else {
        result = await supabase
          .from("students")
          .insert(payload);
      }
    } catch (error) {
      result = { error };
    }

    submitButton.disabled = false;

    if (result.error) {
      message.textContent = "Erro ao guardar: " + result.error.message;
      return;
    }

    alert(editingId
      ? "Dados do estudante actualizados."
      : "Estudante cadastrado com sucesso.");

    renderStudents();
  });

  // Verificação da configuração
  if (!window.supabase || !configReady()) {
    showLogin("Configuração do Supabase em falta. Consulta o ficheiro LEIA-ME.");

    loginForm.addEventListener("submit", e => {
      e.preventDefault();
      showLogin("Configura a URL e a chave pública no ficheiro config.js.");
    });

    return;
  }

  supabase = window.supabase.createClient(
    cfg.SUPABASE_URL,
    cfg.SUPABASE_ANON_KEY
  );

  // Autenticação
  loginForm.addEventListener("submit", async e => {
    e.preventDefault();

    const button = loginForm.querySelector("button");
    button.disabled = true;
    button.textContent = "A entrar...";
    loginMessage.textContent = "";

    const { data, error } = await supabase.auth.signInWithPassword({
      email: document.getElementById("email").value.trim(),
      password: document.getElementById("password").value
    });

    button.disabled = false;
    button.textContent = "Iniciar sessão";

    if (error) {
      loginMessage.textContent =
        "Não foi possível iniciar sessão. Verifica os dados e tenta novamente.";
      return;
    }

    showApp(data.user);
  });

  // Terminar sessão
  document.getElementById("logout-btn").addEventListener("click", async () => {
    await supabase.auth.signOut();
    showLogin("Sessão terminada.");
  });

  // Navegação do menu lateral
  document.querySelectorAll("#sidebar [data-page]").forEach(el => {
    el.addEventListener("click", () => {
      renderPage(el.dataset.page);
      document.getElementById("sidebar").classList.remove("open");
    });
  });

  // Abrir e fechar menu no telemóvel
  document.getElementById("menu-toggle").addEventListener("click", () => {
    document.getElementById("sidebar").classList.toggle("open");
  });

  // Restaurar sessão existente
  supabase.auth.getSession().then(({ data }) => {
    if (data.session) showApp(data.session.user);
    else showLogin();
  });

  supabase.auth.onAuthStateChange((_event, session) => {
    if (session) {
      showApp(session.user);
    } else {
      loginScreen.hidden = false;
      appScreen.hidden = true;
    }
  });
})();
