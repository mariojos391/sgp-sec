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
    overview:"Visão geral", students:"Estudantes", classes:"Turmas",
    enrollments:"Matrículas", attendance:"Assiduidade", payments:"Pagamentos", reports:"Relatórios"
  };
  let supabase = null;

  function configReady() {
    return cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY &&
      !cfg.SUPABASE_URL.includes("COLOCA_AQUI") &&
      !cfg.SUPABASE_ANON_KEY.includes("COLOCA_AQUI");
  }
  function showLogin(message="") {
    loginScreen.hidden = false; appScreen.hidden = true;
    loginMessage.textContent = message;
  }
  function showApp(user) {
    loginScreen.hidden = true; appScreen.hidden = false;
    userEmail.textContent = user?.email || "Utilizador";
    renderPage("overview");
  }
  function renderPage(page) {
    pageTitle.textContent = labels[page] || "Visão geral";
    document.querySelectorAll("[data-page]").forEach(el => el.classList.toggle("active", el.dataset.page === page));
    if (page === "overview") {
      pageContent.innerHTML = `
        <div class="welcome-panel"><div><p class="eyebrow light">PAINEL DE CONTROLO</p><h1>Bem-vindo ao SGP-SEC</h1><p>Gestão pedagógica do Super English Center.</p></div><div class="welcome-icon">SEC</div></div>
        <div class="section-heading"><div><h3>Áreas do sistema</h3><p class="muted">Acede aos módulos de gestão.</p></div></div>
        <div class="module-grid">
          ${Object.entries(labels).filter(([k])=>k!=="overview").map(([k,v])=>`<button class="module-card" data-page="${k}"><span class="module-icon">${({students:"♙",classes:"▤",enrollments:"＋",attendance:"✓",payments:"◇",reports:"▥"})[k]}</span><strong>${v}</strong><small>${({students:"Cadastro e consulta",classes:"Níveis e turnos",enrollments:"Inscrições e reconfirmações",attendance:"Presenças e faltas",payments:"Mensalidades e recibos",reports:"Consulta de informação"})[k]}</small></button>`).join("")}
        </div>
        <div class="notice"><strong>Estado da aplicação</strong><p>A sessão está autenticada. Os módulos serão ligados às tabelas e funções já existentes no Supabase, com testes antes da utilização de dados reais.</p></div>`;
    } else {
      pageContent.innerHTML = `<div class="empty-page"><h3>${labels[page]}</h3><p>A área visual está preparada. A operação deste módulo ainda precisa de ser ligada às tabelas e funções correspondentes do projecto Supabase. Não introduzas dados reais nesta versão inicial.</p><p>O próximo passo de desenvolvimento é ligar este ecrã à estrutura já existente, sem recriar tabelas.</p></div>`;
    }
  }
  pageContent.addEventListener("click", (event) => {
    const card = event.target.closest("[data-page]");
    if (!card || !pageContent.contains(card)) return;

    renderPage(card.dataset.page);
    document.getElementById("sidebar").classList.remove("open");
  });
  if (!window.supabase || !configReady()) {
    showLogin("Configuração do Supabase em falta. Consulta o ficheiro LEIA-ME antes de iniciar sessão.");
    loginForm.addEventListener("submit", e => { e.preventDefault(); showLogin("Primeiro configura a URL e a chave pública no ficheiro config.js."); });
    return;
  }

  supabase = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
  loginForm.addEventListener("submit", async e => {
    e.preventDefault();
    const button = loginForm.querySelector("button");
    button.disabled = true; button.textContent = "A entrar...";
    loginMessage.textContent = "";
    const {data, error} = await supabase.auth.signInWithPassword({
      email: document.getElementById("email").value.trim(),
      password: document.getElementById("password").value
    });
    button.disabled = false; button.textContent = "Iniciar sessão";
    if (error) { loginMessage.textContent = "Não foi possível iniciar sessão. Verifica os dados e tenta novamente."; return; }
    showApp(data.user);
  });
  document.getElementById("logout-btn").addEventListener("click", async () => {
    await supabase.auth.signOut(); showLogin("Sessão terminada.");
  });
  document.querySelectorAll("[data-page]").forEach(el => el.addEventListener("click", () => {
    renderPage(el.dataset.page);
    document.getElementById("sidebar").classList.remove("open");
  }));
  document.getElementById("menu-toggle").addEventListener("click", () => document.getElementById("sidebar").classList.toggle("open"));
  supabase.auth.getSession().then(({data}) => {
    if (data.session) showApp(data.session.user); else showLogin();
  });
  supabase.auth.onAuthStateChange((_event, session) => {
    if (session) showApp(session.user);
    else { loginScreen.hidden = false; appScreen.hidden = true; }
  });
})();
