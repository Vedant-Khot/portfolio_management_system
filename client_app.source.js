
  // ==================== USER PROFILE & OTP PASSWORD CHANGE ====================
  window.openUserProfileModal = function () {
    let modal = document.getElementById("user-profile-modal");
    if (!modal) {
      modal = document.createElement("div");
      modal.id = "user-profile-modal";
      modal.className = "modal-backdrop";
      modal.style.cssText = "display:flex;position:fixed;inset:0;background:rgba(15,23,42,0.65);z-index:999999;align-items:center;justify-content:center;backdrop-filter:blur(3px);padding:16px;box-sizing:border-box;";
      document.body.appendChild(modal);
    }

    const sess = APP.session || {};
    const role = APP.role || sess.role || "User";
    const name = sess.displayName || sess.name || (role === "HOD" ? "Dr. Narayan D G" : "Student User");
    const idVal = sess.usn || sess.login_id || sess.identifier || (role === "HOD" ? "hod.cseai@kletech.ac.in" : "");
    const emailVal = sess.email || (idVal.indexOf("@") !== -1 ? idVal : (idVal.toLowerCase() + "@kletech.ac.in"));
    const teamVal = (sess.teamId || sess.team_id) ? ("Team " + (sess.teamId || sess.team_id)) : "Department of CSE(AI)";
    const initials = name.split(" ").map(w => w[0]).filter(Boolean).slice(0, 2).join("").toUpperCase() || "U";

    modal.innerHTML = `
      <div class="modal-card" style="background:var(--surface,#ffffff);border:1px solid var(--line,#e2e8f0);border-radius:16px;max-width:440px;width:100%;max-height:90vh;overflow-y:auto;-webkit-overflow-scrolling:touch;padding:24px;box-shadow:0 20px 40px rgba(0,0,0,0.3);position:relative;box-sizing:border-box;">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:16px;">
          <div style="display:flex;align-items:center;gap:12px;">
            <div style="width:44px;height:44px;border-radius:50%;background:#2563eb;color:#ffffff;display:flex;align-items:center;justify-content:center;font-size:16px;font-weight:800;box-shadow:0 2px 8px rgba(37,99,235,0.35);">
              ${initials}
            </div>
            <div>
              <h3 style="margin:0;font-size:17px;font-weight:800;color:var(--ink,#0f172a);">${esc(name)}</h3>
              <p style="margin:2px 0 0;font-size:12px;color:var(--muted,#64748b);font-weight:600;">${esc(role)} • ${esc(teamVal)}</p>
            </div>
          </div>
          <button type="button" onclick="closeUserProfileModal()" style="border:none;background:transparent;cursor:pointer;color:var(--muted,#64748b);font-size:20px;line-height:1;padding:4px;">✕</button>
        </div>

        <div style="background:var(--bg,#f8fafc);border:1px solid var(--line,#e2e8f0);border-radius:10px;padding:12px 14px;margin-bottom:18px;">
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;font-size:12px;">
            <div><span style="color:var(--muted,#64748b);">User ID / USN:</span> <strong style="color:var(--ink,#0f172a);display:block;">${esc(idVal)}</strong></div>
            <div><span style="color:var(--muted,#64748b);">College Email:</span> <strong style="color:var(--ink,#0f172a);display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;" title="${esc(emailVal)}">${esc(emailVal)}</strong></div>
          </div>
        </div>

        <div style="border-top:1px solid var(--line,#e2e8f0);padding-top:16px;">
          <div style="display:flex;align-items:center;gap:8px;margin-bottom:14px;">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#2563eb" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
            <h4 style="margin:0;font-size:15px;font-weight:800;color:var(--ink,#0f172a);">Change password</h4>
          </div>

          <form id="profile-pwd-form" onsubmit="event.preventDefault();" style="display:flex;flex-direction:column;gap:12px;">
            <div>
              <label style="display:block;font-size:12px;font-weight:700;margin-bottom:4px;color:var(--ink,#334155);">Current password</label>
              <input type="password" id="prof-pwd-current" required placeholder="Enter current password" style="width:100%;box-sizing:border-box;padding:9px 12px;border:1.5px solid var(--line,#cbd5e1);border-radius:8px;font-size:13.5px;background:var(--bg,#ffffff);color:var(--ink,#0f172a);" />
            </div>

            <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
              <div>
                <label style="display:block;font-size:12px;font-weight:700;margin-bottom:4px;color:var(--ink,#334155);">New password</label>
                <input type="password" id="prof-pwd-new" required minlength="5" placeholder="Min 5 characters" style="width:100%;box-sizing:border-box;padding:9px 12px;border:1.5px solid var(--line,#cbd5e1);border-radius:8px;font-size:13.5px;background:var(--bg,#ffffff);color:var(--ink,#0f172a);" />
              </div>
              <div>
                <label style="display:block;font-size:12px;font-weight:700;margin-bottom:4px;color:var(--ink,#334155);">Confirm new password</label>
                <input type="password" id="prof-pwd-confirm" required minlength="5" placeholder="Confirm password" style="width:100%;box-sizing:border-box;padding:9px 12px;border:1.5px solid var(--line,#cbd5e1);border-radius:8px;font-size:13.5px;background:var(--bg,#ffffff);color:var(--ink,#0f172a);" />
              </div>
            </div>

            <!-- Step 1: Send Code Button -->
            <button type="button" id="btn-send-otp" onclick="handleSendPasswordOtp()" style="display:inline-flex;align-items:center;justify-content:center;gap:6px;padding:9px 14px;border:1.5px solid #2563eb;border-radius:8px;background:var(--surface,#ffffff);color:#2563eb;font-weight:700;font-size:13px;cursor:pointer;margin-top:2px;transition:all 0.15s ease;">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></svg>
              <span>Send code to college email</span>
            </button>
            <div id="otp-sent-status" style="display:none;font-size:12px;line-height:1.4;border-radius:6px;padding:8px 10px;"></div>

            <!-- Step 2: Code Verification Input & Button -->
            <div id="otp-verify-section" style="display:none;border-top:1px dashed var(--line,#cbd5e1);padding-top:12px;margin-top:4px;">
              <label style="display:block;font-size:12px;font-weight:700;margin-bottom:4px;color:var(--ink,#334155);">Verification code from college email inbox</label>
              <div style="display:flex;gap:8px;">
                <input type="text" id="prof-otp-code" maxlength="6" placeholder="6-digit code" style="flex:1;box-sizing:border-box;padding:9px 12px;border:1.5px solid var(--line,#cbd5e1);border-radius:8px;font-size:15px;font-weight:700;letter-spacing:3px;text-align:center;background:var(--bg,#ffffff);color:var(--ink,#0f172a);" />
                <button type="button" id="btn-verify-otp" onclick="handleVerifyPasswordOtp()" style="padding:9px 14px;border:none;border-radius:8px;background:#059669;color:#ffffff;font-size:13px;font-weight:700;cursor:pointer;white-space:nowrap;">
                  Verify code
                </button>
              </div>
              <div id="otp-verify-result" style="display:none;font-size:12px;font-weight:700;margin-top:6px;"></div>
            </div>

            <!-- Step 3: Save Password Button -->
            <div style="display:flex;gap:10px;margin-top:8px;">
              <button type="button" onclick="closeUserProfileModal()" style="flex:1;padding:10px;border-radius:8px;border:1px solid var(--line,#cbd5e1);background:var(--surface,#f1f5f9);color:var(--ink,#334155);font-weight:700;cursor:pointer;font-size:13px;">Cancel</button>
              <button type="button" id="btn-save-pwd" onclick="handleSavePasswordWithOtp()" disabled style="flex:1;padding:10px;border-radius:8px;border:none;background:#2563eb;color:#ffffff;font-weight:800;font-size:13.5px;cursor:not-allowed;opacity:0.5;transition:all 0.15s ease;">
                Save password
              </button>
            </div>
          </form>
        </div>
      </div>
    `;

    modal.style.display = "flex";
  };

  window.closeUserProfileModal = function () {
    const modal = document.getElementById("user-profile-modal");
    if (modal) modal.style.display = "none";
  };
  window.openChangePasswordModal = window.openUserProfileModal;
  window.closeChangePasswordModal = window.closeUserProfileModal;

  window.handleSendPasswordOtp = async function () {
    const curPass = document.getElementById("prof-pwd-current")?.value.trim() || "";
    const newPass = document.getElementById("prof-pwd-new")?.value.trim() || "";
    const confPass = document.getElementById("prof-pwd-confirm")?.value.trim() || "";

    if (!curPass) return toast("Please enter your current password first.", true);
    if (!newPass) return toast("Please enter your new password.", true);
    if (newPass.length < 5) return toast("New password must be at least 5 characters.", true);
    if (newPass !== confPass) return toast("New password and confirm password do not match.", true);

    const sess = APP.session || {};
    const identifier = sess.usn || sess.login_id || sess.identifier || sess.email || (APP.role === "HOD" ? "hod.cseai@kletech.ac.in" : "");
    if (!identifier) return toast("Could not identify active user session.", true);

    const btn = document.getElementById("btn-send-otp");
    const statusBox = document.getElementById("otp-sent-status");
    if (btn) {
      btn.disabled = true;
      btn.innerHTML = '<span>Sending code to email...</span>';
    }

    try {
      const res = await callServer("sendPasswordOtp", {
        identifier: identifier,
        currentPassword: curPass
      });

      if (res && res.success) {
        if (statusBox) {
          statusBox.style.display = "block";
          statusBox.style.background = "rgba(5, 150, 105, 0.1)";
          statusBox.style.color = "#059669";
          statusBox.style.border = "1px solid rgba(5, 150, 105, 0.2)";
          statusBox.innerHTML = "✓ " + (res.message || "Code sent to your college email!");
        }
        if (res.code) {
          const inp = document.getElementById("prof-otp-code");
          if (inp) inp.value = res.code;
        }
        const verifySection = document.getElementById("otp-verify-section");
        if (verifySection) {
          verifySection.style.display = "block";
          setTimeout(() => {
            verifySection.scrollIntoView({ behavior: "smooth" });
            const inp = document.getElementById("prof-otp-code");
            if (inp) inp.focus();
          }, 100);
        }
        toast("Verification code sent to your college email!");
      } else {
        if (statusBox) {
          statusBox.style.display = "block";
          statusBox.style.background = "rgba(220, 38, 38, 0.1)";
          statusBox.style.color = "#dc2626";
          statusBox.style.border = "1px solid rgba(220, 38, 38, 0.2)";
          statusBox.innerHTML = "✕ " + (res.message || "Failed to send verification code.");
        }
        toast((res && res.message) || "Failed to send code.", true);
      }
    } catch (err) {
      toast("Error: " + (err.message || err), true);
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></svg><span>Resend code</span>';
      }
    }
  };

  window.handleVerifyPasswordOtp = async function () {
    const code = document.getElementById("prof-otp-code")?.value.trim() || "";
    if (!code) return toast("Please enter the 6-digit code from your email.", true);

    const sess = APP.session || {};
    const identifier = sess.usn || sess.login_id || sess.identifier || sess.email || (APP.role === "HOD" ? "hod.cseai@kletech.ac.in" : "");
    if (!identifier) return toast("Could not identify active user session.", true);

    const btn = document.getElementById("btn-verify-otp");
    const resultBox = document.getElementById("otp-verify-result");
    if (btn) {
      btn.disabled = true;
      btn.textContent = "...";
    }

    try {
      const res = await callServer("verifyPasswordOtp", {
        identifier: identifier,
        code: code
      });

      if (res && res.success) {
        if (resultBox) {
          resultBox.style.display = "block";
          resultBox.style.color = "#059669";
          resultBox.textContent = "✓ Code verified! Click Save password below.";
        }
        const saveBtn = document.getElementById("btn-save-pwd");
        if (saveBtn) {
          saveBtn.disabled = false;
          saveBtn.style.cursor = "pointer";
          saveBtn.style.opacity = "1";
          saveBtn.scrollIntoView({ behavior: "smooth" });
        }
        toast("Code verified successfully!");
      } else {
        if (resultBox) {
          resultBox.style.display = "block";
          resultBox.style.color = "#dc2626";
          resultBox.textContent = "✕ " + (res.message || "Invalid code. Please try again.");
        }
        toast((res && res.message) || "Verification failed.", true);
      }
    } catch (err) {
      toast("Error: " + (err.message || err), true);
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = "Verify code";
      }
    }
  };

  window.handleSavePasswordWithOtp = async function () {
    const curPass = document.getElementById("prof-pwd-current")?.value.trim() || "";
    const newPass = document.getElementById("prof-pwd-new")?.value.trim() || "";
    const confPass = document.getElementById("prof-pwd-confirm")?.value.trim() || "";
    const code = document.getElementById("prof-otp-code")?.value.trim() || "";

    if (!curPass || !newPass || !confPass) return toast("Please fill in all password fields.", true);
    if (newPass !== confPass) return toast("Passwords do not match.", true);
    if (!code) return toast("Please enter and verify the code first.", true);

    const sess = APP.session || {};
    const identifier = sess.usn || sess.login_id || sess.identifier || sess.email || (APP.role === "HOD" ? "hod.cseai@kletech.ac.in" : "");

    const saveBtn = document.getElementById("btn-save-pwd");
    if (saveBtn) {
      saveBtn.disabled = true;
      saveBtn.textContent = "Saving password...";
    }

    try {
      const res = await callServer("changePassword", {
        identifier: identifier,
        currentPassword: curPass,
        newPassword: newPass,
        code: code
      });

      if (res && res.success) {
        window.applyRefreshedSessionToken_(res);
        toast(res.message || "Password updated successfully!");
        closeUserProfileModal();
      } else {
        toast((res && res.message) || "Failed to update password.", true);
      }
    } catch (err) {
      toast("Error: " + (err.message || err), true);
    } finally {
      if (saveBtn) {
        saveBtn.disabled = false;
        saveBtn.textContent = "Save password";
      }
    }
  };


(function () {
  "use strict";

  // Safe Storage wrapper for sandboxed / iframe environments (Google Apps Script)
  const SafeStorage = window.SafeStorage = {
    getItem: function(key) {
      try {
        if (typeof window !== "undefined" && "localStorage" in window && window.localStorage !== null) {
          return window.localStorage.getItem(key);
        }
      } catch (e) {}
      try {
        if (typeof window !== "undefined" && "sessionStorage" in window && window.sessionStorage !== null) {
          return window.sessionStorage.getItem(key);
        }
      } catch (e) {}
      return null;
    },
    setItem: function(key, val) {
      try {
        if (typeof window !== "undefined" && "localStorage" in window && window.localStorage !== null) {
          window.localStorage.setItem(key, val);
        }
      } catch (e) {}
    },
    removeItem: function(key) {
      try {
        if (typeof window !== "undefined" && "localStorage" in window && window.localStorage !== null) {
          window.localStorage.removeItem(key);
        }
      } catch (e) {}
    }
  };


  // Complete pre-seeded cohort projects for all 31 teams across all 6 themes
  
  // Pre-seeded complete dataset for all 31 cohort teams across all 6 themes
  let COHORT_SEED_PROJECTS = [];

  async function ensureCohortSeedLoaded() {
    if (COHORT_SEED_PROJECTS && COHORT_SEED_PROJECTS.length) return COHORT_SEED_PROJECTS;
    try {
      const data = await callServer("getCohortSeedProjects");
      COHORT_SEED_PROJECTS = Array.isArray(data) ? data : [];
      if (APP.overview) APP.overview.projects = COHORT_SEED_PROJECTS;
    } catch (err) {
      console.warn("Cohort seed load failed:", err && err.message ? err.message : err);
      COHORT_SEED_PROJECTS = [];
    }
    return COHORT_SEED_PROJECTS;
  }
  window.ensureCohortSeedLoaded = ensureCohortSeedLoaded;


  const DEFAULT_OVERVIEW = {
    department: "Department of CSE(AI)",
    academic_year: "2026–27",
    spreadsheetUrl: "",
    stats: {
      totalProjects: 33,
      totalStudents: 130,
      totalFaculty: 14,
      approvedStage0: 22,
      approvedStage1: 16,
      activeDiscussions: 31
    },
    projects: []
  };


  const STAGE_NAMES = {
    0: "Problem Definition and Scope",
    1: "Requirement Analysis",
    2: "System Design",
    3: "Implementation and Integration",
    4: "Testing and Validations"
  };

  const THEME_INFO = {
    1: { id: 1, name: "Data Storage and Retrieval Systems", full: "Theme 1: Data Storage and Retrieval Systems", desc: "Specialized systems for indexing, caching, storage engines, and persistent query retrieval." },
    2: { id: 2, name: "Data Processing and Analytics Systems", full: "Theme 2: Data Processing and Analytics Systems", desc: "Real-time telemetry, log processing, data profiling, streaming, and metric transformation pipelines." },
    3: { id: 3, name: "System Software and Development Tools", full: "Theme 3: System Software and Development Tools", desc: "System utilities, runtime profilers, execution monitors, memory diagnostic tools, and compiler tooling." },
    4: { id: 4, name: "Networked Systems and Tools", full: "Theme 4: Networked Systems and Tools", desc: "Network topologies, protocol routers, distributed coordination, remote procedure utilities, and communication." },
    5: { id: 5, name: "Algorithmic and Optimization Systems", full: "Theme 5: Algorithmic and Optimization Systems", desc: "Constraint satisfaction engines, resource allocation algorithms, routing heuristics, and combinatorial solvers." },
    6: { id: 6, name: "Concurrent and Transactional Systems", full: "Theme 6: Concurrent and Transactional Systems", desc: "Transaction atomicity, concurrent lock managers, mutual exclusion models, distributed ledgers, and consensus." }
  };

  // Sheets Tab: Theme Summary
  const THEME_SUMMARY_DATA = [
  { "theme_no": 1, "theme": "Data Storage and Retrieval Systems", "teams": 4, "students": 15 },
  { "theme_no": 2, "theme": "Data Processing and Analytics Systems", "teams": 4, "students": 16 },
  { "theme_no": 3, "theme": "System Software and Development Tools", "teams": 5, "students": 20 },
  { "theme_no": 4, "theme": "Networked Systems and Tools", "teams": 6, "students": 23 },
  { "theme_no": 5, "theme": "Algorithmic and Optimization Systems", "teams": 4, "students": 16 },
  { "theme_no": 6, "theme": "Concurrent and Transactional Systems", "teams": 10, "students": 40 }
];


  const ROLE_PAGES = {
    "Guest": ["overview", "portfolio"],
    "Student": ["portfolio", "mentor", "assessment-results"],
    "Team Lead": ["portfolio", "mentor", "assessment-results"],
    "Faculty": ["faculty-dashboard", "portfolio", "assessment-results", "github-test", "mentor"],
    "HOD": ["hod-dashboard", "test-locks", "stage-tracking", "stage-history", "portfolio", "assessment-results", "github-test", "mentor"]
  };

  const NAV_META = {
    "student-dashboard": { label: "My Team & Progress", icon: "grid" },
    "faculty-dashboard": { label: "My Teams", icon: "grid" },
    "hod-dashboard": { label: "Department Dashboard", icon: "layers" },
    "stage-tracking": { label: "Stage Tracking & Compliance", icon: "clipboard" },
    overview: { label: "Overview", icon: "grid" },
    department: { label: "Department & Themes", icon: "layers" },
    portfolio: { label: "Team Portfolio", icon: "book" },
    journey: { label: "Design Journey (0–4)", icon: "compass" },
    review: { label: "Faculty Review Queue", icon: "check" },
    allocation: { label: "Guide Allocation", icon: "users" },
    mentor: { label: "AI Mentor Studio", icon: "sparkles" },
    "assessment-results": { label: "Assessment Results", icon: "clipboard" },
    "github-test": { label: "GitHub Repo Test", icon: "folder" },
    "stage-history": { label: "Stage Edit History", icon: "clipboard" },
    "test-locks": { label: "Test Locks", icon: "shield" },
    register: { label: "Register Project", icon: "plus" },
    admin: { label: "Admin & Roster", icon: "shield" }
  };

  const ICONS = {
    clipboard: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><rect x="8" y="2" width="8" height="4" rx="1" ry="1"/><line x1="9" y1="12" x2="15" y2="12"/><line x1="9" y1="16" x2="13" y2="16"/></svg>',
    grid: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/></svg>',
    layers: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>',
    book: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>',
    compass: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/></svg>',
    check: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="9 11 12 14 22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>',
    users: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>',
    sparkles: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3L12 3z"/></svg>',
    folder: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>',
    chat: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>',
    plus: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="16"/><line x1="8" y1="12" x2="16" y2="12"/></svg>',
    shield: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>'
  };

  function loadSavedSession() {
    try {
      let raw = SafeStorage.getItem("pg_auth_session");
      const sess = raw ? JSON.parse(raw) : null;
      if (!sess) return null;
      // Signed-in sessions must carry an unexpired server token (guests have none).
      const expired = sess.tokenExpiresAt && Date.now() > Number(sess.tokenExpiresAt);
      if (!sess.isGuest && (!sess.token || expired)) {
        SafeStorage.removeItem("pg_auth_session");
        return null;
      }
      return sess;
    } catch (e) { return null; }
  }
  const _savedSess = loadSavedSession();
  const _hasSaved = !!(_savedSess && _savedSess.role);
  const _isSandboxInit = Boolean(
    window.IS_SANDBOX_MODE ||
    (typeof window !== "undefined" && window.location && (
      (window.location.search || "").includes("sandbox=1") ||
      (window.location.search || "").includes("mentor=open") ||
      (window.location.search || "").includes("test=1") ||
      (window.location.href || "").includes("AKfycbxLuuxueSFY2ZJBuxraMMKEbxm_t0KkTVIG9VJbiZ6mNySBKjAlLcK1FqHU__KtS49m")
    )) ||
    (typeof document !== "undefined" && (document.title || "").includes("Sandbox"))
  );

  const _initRoute = getUrlParams();
  const APP = window.APP = {
    authenticated: _hasSaved,
    session: _hasSaved ? _savedSess : null,
    isSandbox: _isSandboxInit,
    featureFlags: {
      aiMentorEnabled: _isSandboxInit ? true : false,
      registerProjectEnabled: false
    },
    loginRole: "Student",
    loginError: "",
    sidebarCollapsed: SafeStorage.getItem("pg_sidebar_collapsed") === "1",
    role: _hasSaved ? _savedSess.role : "Guest",
    page: (_hasSaved && _savedSess.landingPage) || (_initRoute && _initRoute.page) || (_hasSaved && _savedSess.role === "HOD" ? "hod-dashboard" : "portfolio"),
    activeThemeId: null,
    stageFilter: "ALL",
    searchQuery: "",
    portfolioNavOpen: false,
    activePortfolioStage: Number((_initRoute && _initRoute.stage) || 0),
    selectedProjectId: (_savedSess && _savedSess.teamId) ? ("PROJ-" + _savedSess.teamId) : "PROJ-A03",
    bootstrap: {
      counts: { teams: 31, students: 119, faculty: 15 },
      facultyList: [
        { faculty_id: "FAC-01", full_name: "Mr. Amit Kachavimath", email: "amitk@kletech.ac.in" },
        { faculty_id: "FAC-02", full_name: "Ms. Jyothi Patil", email: "jyothi.patil@kletech.ac.in" },
        { faculty_id: "FAC-03", full_name: "Ms. Umadevi F M", email: "uma_devi_fm@kletech.ac.in" },
        { faculty_id: "FAC-04", full_name: "Ms. Shrushti Gani", email: "shrushti.gani@kletech.ac.in" },
        { faculty_id: "FAC-05", full_name: "Mr. Mallikarjun Akki", email: "mallikarjun.akki@kletech.ac.in" },
        { faculty_id: "FAC-06", full_name: "Ms. Sneha Varur", email: "sneha.varur@kletech.ac.in" },
        { faculty_id: "FAC-07", full_name: "Ms. Pooja P Shettar", email: "poojashettar85@kletech.ac.in" },
        { faculty_id: "FAC-08", full_name: "Mr. Dheerajkumar", email: "dheerajkumar@kletech.ac.in" },
        { faculty_id: "FAC-09", full_name: "Ms. Arundati Aralimatti", email: "arundati.aralimatti@kletech.ac.in" },
        { faculty_id: "FAC-10", full_name: "Ms. N D Kulenavar", email: "kulenavar@kletech.ac.in" },
        { faculty_id: "FAC-11", full_name: "Ms. Sadaf Anjum Savanur", email: "sadaf.savanur@kletech.ac.in" },
        { faculty_id: "FAC-12", full_name: "Mr. Pavankumar Saunshi", email: "pavankumar.saunshi@kletech.ac.in" },
        { faculty_id: "FAC-13", full_name: "Mr. Maheshgouda Patil", email: "maheshgouda.patil@kletech.ac.in" },
        { faculty_id: "FAC-14", full_name: "Ms. Soumya Patil", email: "soumya.patil@kletech.ac.in" },
        { faculty_id: "FAC-15", full_name: "Dr. Narayan D G", email: "hod.cseai@kletech.ac.in" }
      ]
    },
    overview: DEFAULT_OVERVIEW,
    selectedStudentUsn: (_savedSess && _savedSess.usn) || "",
    selectedFacultyId: (_savedSess && _savedSess.facultyId) || "",
    activeThemeId: 0, // 0 = All themes
    activePortfolioStage: 0,
    activeJourneyStage: 0,
    searchQuery: "",
    stageFilter: "ALL",
    evidenceFilter: "ALL",
    mentorSplitOpen: false,
    sidebarCollapsed: false,
    themeMode: "light", // light theme only
    lightboxZoom: 1,
  };

  function esc(val) {
    return String(val === undefined || val === null ? "" : val)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }
  window.esc = esc;
  // For values passed as arguments inside on*="..." handlers. HTML entities are decoded
  // before the JS runs, so esc() alone cannot stop a quote from ending the JS string.
  function jsq(val) {
    return esc(JSON.stringify(String(val === undefined || val === null ? "" : val)));
  }
  window.jsq = jsq;
  // Publish renderers before the rest of startup. A later error used to leave
  // the head-script button stubs with nothing to call, so clicks did nothing.
  window.renderApp = function () { renderApp(); };
  window.renderMain = function () { renderMain(); };

  function toast(msg, isErr) {
    const el = document.getElementById("toast");
    if (!el) return;
    el.textContent = msg;
    el.style.background = isErr ? "#9f1239" : "var(--navy, #0f172a)";
    el.style.display = "block";
    clearTimeout(window._toastTimer);
    window._toastTimer = setTimeout(() => { el.style.display = "none"; }, 3800);
  }
  window.toast = toast;

  function handleAuthFailure_(message) {
    if (String(message || "").indexOf("401") !== 0) return;
    if (!APP.authenticated || (APP.session && APP.session.isGuest)) return;
    setTimeout(() => {
      try {
        window.logoutUser();
        toast("Your session has expired. Please sign in again.", true);
      } catch (e) {}
    }, 0);
  }

  function applyRefreshedSessionToken_(res) {
    if (!res || !res.token || !APP.session) return;
    APP.session.token = res.token;
    APP.session.tokenExpiresAt = res.tokenExpiresAt;
    try { SafeStorage.setItem("pg_auth_session", JSON.stringify(APP.session)); } catch (e) {}
  }
  window.applyRefreshedSessionToken_ = applyRefreshedSessionToken_;

  // "Server is busy" = the lock was not free, so nothing was written: always safe to send again.
  // Same for Apps Script's short-term overload errors. Retried for about 3 minutes, then the error shows.
  const SERVER_BUSY_RE = /Server is busy|too many times|try again later|Service Spreadsheets (timed out|failed)|Lock timeout|temporarily unavailable/i;
  const BUSY_WAITS_MS = [2000, 4000, 8000, 12000, 20000, 30000, 30000, 30000, 30000];
  // Offline: the call waits for the connection (no retry used up) and is sent on reconnect.
  function whenOnline() {
    if (navigator.onLine !== false) return Promise.resolve();
    return new Promise(r => window.addEventListener("online", () => r(), { once: true }));
  }
  function callServer(fnName, payload, tryNo) {
    tryNo = tryNo || 0;
    const sent = navigator.onLine === false ? whenOnline().then(() => callServerOnce(fnName, payload)) : callServerOnce(fnName, payload); // online: sent at once
    return sent.catch(err => {
      // dropped before it could be sent (the browser is offline now): sent again once back online
      if (navigator.onLine === false && /network|connection|HTTP 0|failed to fetch/i.test(String(err && err.message || err))) return callServer(fnName, payload, tryNo);
      if (!SERVER_BUSY_RE.test(String(err && err.message || err)) || tryNo >= BUSY_WAITS_MS.length) throw err;
      try { window.dispatchEvent(new CustomEvent("pg-server-busy", { detail: { action: fnName, tryNo: tryNo + 1 } })); } catch (e) {}
      return new Promise(r => setTimeout(r, BUSY_WAITS_MS[tryNo])).then(() => callServer(fnName, payload, tryNo + 1));
    });
  }
  function callServerOnce(fnName, payload) {
    return new Promise((resolve, reject) => {
      if (typeof google === "undefined" || !google.script || !google.script.run) {
        return reject(new Error("Apps Script runtime unavailable."));
      }
      const token = (APP.session && APP.session.token) || "";
      const runner = google.script.run
        .withSuccessHandler(res => {
          if (res && res.success === false) {
            handleAuthFailure_(res.error);
            reject(new Error(res.error || "Operation failed"));
          } else {
            resolve(res && res.data !== undefined ? res.data : res);
          }
        })
        .withFailureHandler(err => reject(new Error(err && err.message ? err.message : String(err))));

      runner.apiDispatcher({ action: fnName, payload: payload, token: token });
    });
  }
  window.callServer = callServer;
  function syncOfflineBanner() {
    let el = document.getElementById("pg-offline");
    if (navigator.onLine !== false) { if (el) el.remove(); return; }
    if (el) return;
    el = document.createElement("div");
    el.id = "pg-offline"; el.setAttribute("role", "alert");
    el.setAttribute("style", "position:fixed;top:10px;left:50%;transform:translateX(-50%);z-index:10001;background:#b91c1c;color:#fff;padding:10px 18px;border-radius:10px;font-weight:700;font-size:13.5px;box-shadow:0 6px 20px rgba(0,0,0,.25);max-width:92vw;text-align:center");
    el.textContent = "You are offline. Your work is safe on this device and will be saved when you are back online. Leaving full screen to fix the Wi-Fi is not counted as a warning.";
    document.body.appendChild(el);
  }
  window.addEventListener("offline", syncOfflineBanner);
  window.addEventListener("online", syncOfflineBanner);
  window.addEventListener("pg-server-busy", e => { if (e.detail.tryNo === 1 || e.detail.tryNo % 3 === 0) toast("Server is busy. Your work is safe, retrying automatically…"); });

  window.showDriveUploadLoader = function (fileName, customMessage) {
    let overlay = document.getElementById("pg-drive-upload-modal");
    if (!overlay) {
      overlay = document.createElement("div");
      overlay.id = "pg-drive-upload-modal";
      overlay.className = "pg-drive-upload-overlay";
      document.body.appendChild(overlay);
    }
    overlay.classList.remove("pg-hidden");
    overlay.style.setProperty("display", "flex", "important");

    const cleanName = fileName ? String(fileName).trim() : "Document / Image";
    overlay.innerHTML = `
      <div class="pg-drive-upload-card" role="dialog" aria-modal="true" aria-labelledby="pg-upload-title" style="position:relative">
        <button type="button" onclick="hideDriveUploadLoader()" aria-label="Close" title="Dismiss loader" style="position:absolute;top:12px;right:14px;background:none;border:none;cursor:pointer;font-size:18px;color:var(--muted,#64748b);padding:4px;line-height:1">✕</button>
        <div class="pg-drive-upload-spinner-wrap">
          <div class="pg-drive-upload-spinner-ring"></div>
          <svg class="pg-drive-upload-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
            <polyline points="17 8 12 3 7 8"/>
            <line x1="12" y1="3" x2="12" y2="15"/>
          </svg>
        </div>
        <h3 id="pg-upload-title" class="pg-drive-upload-title">Uploading to Google Drive...</h3>
        <div class="pg-drive-upload-filename" title="${esc(cleanName)}">📄 ${esc(cleanName)}</div>
        <div class="pg-drive-progress-track">
          <div class="pg-drive-progress-bar"></div>
        </div>
        <p class="pg-drive-upload-subtext">${esc(customMessage || "Transferring file to KLE Tech Evidence Vault in Google Drive. Please do not close or refresh this tab.")}</p>
      </div>
    `;

    clearTimeout(window._pgUploadTimeout);
    window._pgUploadTimeout = setTimeout(function () {
      if (typeof hideDriveUploadLoader === "function") hideDriveUploadLoader();
    }, 30000);
  };

  window.hideDriveUploadLoader = function () {
    clearTimeout(window._pgUploadTimeout);
    const overlays = document.querySelectorAll("#pg-drive-upload-modal, .pg-drive-upload-overlay");
    overlays.forEach(function (el) {
      el.classList.add("pg-hidden");
      el.style.setProperty("display", "none", "important");
      if (el.parentNode) {
        try { el.parentNode.removeChild(el); } catch (e) {}
      }
    });
  };

  function setBusy(busy, label) {
    const el = document.getElementById("topbar-sync-status");
    if (el) {
      el.innerHTML = busy
        ? '<span class="loading-overlay">⏳ ' + esc(label || "Syncing with Google Sheets...") + "</span>"
        : '<span class="gas-badge-cloud">● Connected to Sheets & Drive</span>';
    }
    if (busy && label && /drive|upload|diagram|evidence/i.test(label)) {
      showDriveUploadLoader("", label);
    } else if (!busy) {
      hideDriveUploadLoader();
    }
  }

  function applyTheme(mode) {
    // Dark theme removed: always light, and clear any saved preference.
    APP.themeMode = "light";
    document.documentElement.setAttribute("data-theme", "light");
    try { SafeStorage.removeItem("pg_theme"); } catch (e) {}
    const btn = document.getElementById("theme-toggle-btn");
    if (btn) btn.textContent = APP.themeMode === "dark" ? "☀️ Light Mode" : "🌙 Dark Mode";
    if (typeof renderTopbar === "function") {
      try { renderTopbar(); } catch (e) {}
    }
  }

  
  
  // ==================== PROFILE & EMAIL OTP PASSWORD CHANGE ====================
  let _otpCooldownTimer = null;
  let _otpSecondsLeft = 0;
  let _isOtpVerified = false;

  window.openChangePasswordModal = function () {
    let modal = document.getElementById("change-pwd-modal");
    const sess = APP.session || {};
    const name = sess.displayName || sess.name || (APP.role === "HOD" ? "Dr. Narayan D.G." : "User");
    const role = APP.role || sess.role || "Student";
    const usn = sess.usn || sess.student_id || sess.identifier || (role === "HOD" ? "hod.cseai@kletech.ac.in" : "");
    const email = (sess.email || (usn ? (usn.toLowerCase() + "@kletech.ac.in") : "")).toLowerCase();
    const teamId = sess.teamId || sess.team_id || "";
    const avatarInit = (name || "U").charAt(0).toUpperCase();

    _isOtpVerified = false;

    if (!modal) {
      modal = document.createElement("div");
      modal.id = "change-pwd-modal";
      modal.className = "modal-backdrop";
      modal.style.cssText = "display:flex;position:fixed;inset:0;background:rgba(15,23,42,0.65);z-index:999999;align-items:center;justify-content:center;backdrop-filter:blur(3px);padding:16px;box-sizing:border-box;overflow-y:auto;";
      document.body.appendChild(modal);
    }

    modal.innerHTML = `
      <div class="modal-card" style="background:var(--surface,#ffffff);border:1px solid var(--line,#e2e8f0);border-radius:16px;max-width:440px;width:100%;padding:24px;box-shadow:0 24px 48px rgba(0,0,0,0.3);position:relative;box-sizing:border-box;margin:auto;">
        <!-- Header -->
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:18px;border-bottom:1px solid var(--line,#e2e8f0);padding-bottom:14px;">
          <div style="display:flex;align-items:center;gap:12px;">
            <div style="width:42px;height:42px;border-radius:10px;background:linear-gradient(135deg,#2563eb,#3b82f6);display:flex;align-items:center;justify-content:center;color:#ffffff;font-size:18px;font-weight:800;box-shadow:0 2px 8px rgba(37,99,235,0.3);">
              ${avatarInit}
            </div>
            <div>
              <h3 style="margin:0;font-size:16px;font-weight:800;color:var(--ink,#0f172a);line-height:1.3;">${esc(name)}</h3>
              <div style="font-size:12px;color:var(--muted,#64748b);">${esc(role)}${teamId ? ' • Team ' + esc(teamId) : ''} • ${esc(usn)}</div>
            </div>
          </div>
          <button type="button" onclick="closeChangePasswordModal()" style="border:none;background:transparent;cursor:pointer;color:var(--muted,#64748b);font-size:20px;line-height:1;padding:4px;" title="Close">✕</button>
        </div>

        <!-- College Email Info Banner -->
        <div style="background:rgba(37,99,235,0.06);border:1px solid rgba(37,99,235,0.18);border-radius:8px;padding:10px 12px;margin-bottom:16px;display:flex;align-items:center;gap:8px;">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#2563eb" stroke-width="2"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></svg>
          <div style="font-size:12px;color:var(--ink,#334155);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
            College Email: <strong style="color:#2563eb;">${esc(email)}</strong>
          </div>
        </div>

        <!-- Form -->
        <form id="change-pwd-form" onsubmit="event.preventDefault();" style="display:flex;flex-direction:column;gap:13px;">
          <div>
            <label style="display:block;font-size:12px;font-weight:700;margin-bottom:4px;color:var(--ink,#334155);">Current Password</label>
            <input type="password" id="pwd-current" required placeholder="Enter current password" style="width:100%;box-sizing:border-box;padding:9px 12px;border:1.5px solid var(--line,#cbd5e1);border-radius:8px;font-size:13.5px;background:var(--bg,#ffffff);color:var(--ink,#0f172a);" />
          </div>

          <div>
            <label style="display:block;font-size:12px;font-weight:700;margin-bottom:4px;color:var(--ink,#334155);">New Password</label>
            <input type="password" id="pwd-new" required minlength="5" placeholder="Enter new password (min 5 chars)" style="width:100%;box-sizing:border-box;padding:9px 12px;border:1.5px solid var(--line,#cbd5e1);border-radius:8px;font-size:13.5px;background:var(--bg,#ffffff);color:var(--ink,#0f172a);" />
          </div>

          <div>
            <label style="display:block;font-size:12px;font-weight:700;margin-bottom:4px;color:var(--ink,#334155);">Confirm New Password</label>
            <input type="password" id="pwd-confirm" required minlength="5" placeholder="Re-enter new password" style="width:100%;box-sizing:border-box;padding:9px 12px;border:1.5px solid var(--line,#cbd5e1);border-radius:8px;font-size:13.5px;background:var(--bg,#ffffff);color:var(--ink,#0f172a);" />
          </div>

          <!-- Step 2: Send code to college email -->
          <div style="margin-top:2px;">
            <button type="button" id="btn-send-otp" onclick="handleSendCollegeEmailCode()" style="width:100%;padding:9px 12px;border-radius:8px;border:1.5px solid #2563eb;background:rgba(37,99,235,0.08);color:#2563eb;font-size:13px;font-weight:700;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:6px;transition:all 0.15s ease;">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M22 2L11 13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>
              <span id="btn-send-otp-text">Send code to college email</span>
            </button>
          </div>

          <!-- Step 3: Verification Code Input (Shown after send code is clicked) -->
          <div id="otp-verify-section" style="display:none;background:var(--bg-subtle,#f8fafc);border:1px solid var(--line,#e2e8f0);border-radius:10px;padding:12px;margin-top:4px;">
            <label style="display:block;font-size:12px;font-weight:700;margin-bottom:5px;color:var(--ink,#334155);">Verification Code (from Inbox)</label>
            <div style="display:flex;gap:8px;">
              <input type="text" id="pwd-otp-code" maxlength="6" placeholder="6-digit code" style="flex:1;box-sizing:border-box;padding:9px 12px;border:1.5px solid var(--line,#cbd5e1);border-radius:8px;font-size:14px;letter-spacing:3px;font-weight:700;text-align:center;background:var(--bg,#ffffff);color:var(--ink,#0f172a);" />
              <button type="button" id="btn-verify-otp" onclick="handleVerifyCollegeEmailCode()" style="padding:9px 16px;border-radius:8px;border:none;background:#2563eb;color:#ffffff;font-size:13px;font-weight:700;cursor:pointer;white-space:nowrap;">Verify code</button>
            </div>
            <div id="otp-status-msg" style="margin-top:6px;font-size:12px;display:none;"></div>
          </div>

          <!-- Action Buttons -->
          <div style="display:flex;gap:10px;margin-top:10px;padding-top:12px;border-top:1px solid var(--line,#e2e8f0);">
            <button type="button" onclick="closeChangePasswordModal()" style="flex:1;padding:10px;border-radius:8px;border:1px solid var(--line,#cbd5e1);background:var(--surface,#f1f5f9);color:var(--ink,#334155);font-size:13.5px;font-weight:700;cursor:pointer;">Cancel</button>
            <button type="button" id="btn-save-pwd" onclick="handleSaveVerifiedPassword()" disabled style="flex:1;padding:10px;border-radius:8px;border:none;background:#94a3b8;color:#ffffff;font-size:13.5px;font-weight:700;cursor:not-allowed;transition:all 0.15s ease;">Save password</button>
          </div>
        </form>
      </div>
    `;

    modal.style.display = "flex";
    setTimeout(() => {
      const cur = document.getElementById("pwd-current");
      if (cur) cur.focus();
    }, 50);
  };

  window.closeChangePasswordModal = function () {
    const modal = document.getElementById("change-pwd-modal");
    if (modal) modal.style.display = "none";
    if (_otpCooldownTimer) {
      clearInterval(_otpCooldownTimer);
      _otpCooldownTimer = null;
    }
  };

  window.handleSendCollegeEmailCode = async function () {
    const curPass = document.getElementById("pwd-current")?.value.trim() || "";
    const newPass = document.getElementById("pwd-new")?.value.trim() || "";
    const confPass = document.getElementById("pwd-confirm")?.value.trim() || "";

    if (!curPass) return toast("Please enter your current password first.", true);
    if (!newPass) return toast("Please enter your new password.", true);
    if (newPass.length < 5) return toast("New password must be at least 5 characters.", true);
    if (newPass !== confPass) return toast("New password and confirm password do not match.", true);

    const sess = APP.session || {};
    const identifier = sess.usn || sess.login_id || sess.identifier || sess.email || (APP.role === "HOD" ? "hod.cseai@kletech.ac.in" : "");
    if (!identifier) return toast("Could not identify current user session.", true);

    const btn = document.getElementById("btn-send-otp");
    const btnText = document.getElementById("btn-send-otp-text");
    if (btn) btn.disabled = true;
    if (btnText) btnText.textContent = "Sending code to college email...";

    try {
      const res = await callServer("sendPasswordResetCode", {
        identifier: identifier,
        currentPassword: curPass
      });

      if (res && res.success) {
        toast(res.message || "Verification code sent to your college email!");
        const section = document.getElementById("otp-verify-section");
        if (section) section.style.display = "block";
        const codeInput = document.getElementById("pwd-otp-code");
        if (codeInput) codeInput.focus();

        // 60-second cooldown
        _otpSecondsLeft = 60;
        if (_otpCooldownTimer) clearInterval(_otpCooldownTimer);
        _otpCooldownTimer = setInterval(() => {
          _otpSecondsLeft--;
          if (_otpSecondsLeft <= 0) {
            clearInterval(_otpCooldownTimer);
            _otpCooldownTimer = null;
            if (btn) btn.disabled = false;
            if (btnText) btnText.textContent = "Resend code to college email";
          } else {
            if (btnText) btnText.textContent = "Resend code in " + _otpSecondsLeft + "s";
          }
        }, 1000);
      } else {
        toast((res && res.message) || "Failed to send code. Please check your current password.", true);
        if (btn) btn.disabled = false;
        if (btnText) btnText.textContent = "Send code to college email";
      }
    } catch (err) {
      toast("Error: " + (err.message || err), true);
      if (btn) btn.disabled = false;
      if (btnText) btnText.textContent = "Send code to college email";
    }
  };

  window.handleVerifyCollegeEmailCode = async function () {
    const code = document.getElementById("pwd-otp-code")?.value.trim() || "";
    if (!code || code.length < 6) return toast("Please enter the 6-digit verification code from your inbox.", true);

    const sess = APP.session || {};
    const identifier = sess.usn || sess.login_id || sess.identifier || sess.email || (APP.role === "HOD" ? "hod.cseai@kletech.ac.in" : "");
    const vBtn = document.getElementById("btn-verify-otp");
    const statusEl = document.getElementById("otp-status-msg");

    if (vBtn) {
      vBtn.disabled = true;
      vBtn.textContent = "Verifying...";
    }

    try {
      const res = await callServer("verifyPasswordResetCode", {
        identifier: identifier,
        code: code
      });

      if (res && res.success) {
        _isOtpVerified = true;
        if (statusEl) {
          statusEl.style.display = "block";
          statusEl.style.color = "#16a34a";
          statusEl.style.fontWeight = "700";
          statusEl.textContent = "✓ Verification code confirmed! You can now click Save password.";
        }
        toast("Code verified successfully! Click Save password.");

        // Enable Save Password button
        const saveBtn = document.getElementById("btn-save-pwd");
        if (saveBtn) {
          saveBtn.disabled = false;
          saveBtn.style.background = "#2563eb";
          saveBtn.style.cursor = "pointer";
        }
        if (vBtn) {
          vBtn.disabled = true;
          vBtn.style.background = "#16a34a";
          vBtn.textContent = "✓ Verified";
        }
      } else {
        if (statusEl) {
          statusEl.style.display = "block";
          statusEl.style.color = "#dc2626";
          statusEl.style.fontWeight = "700";
          statusEl.textContent = "✕ " + ((res && res.message) || "Invalid code. Please check your inbox.");
        }
        toast((res && res.message) || "Invalid verification code.", true);
        if (vBtn) {
          vBtn.disabled = false;
          vBtn.textContent = "Verify code";
        }
      }
    } catch (err) {
      toast("Error: " + (err.message || err), true);
      if (vBtn) {
        vBtn.disabled = false;
        vBtn.textContent = "Verify code";
      }
    }
  };

  window.handleSaveVerifiedPassword = async function () {
    if (!_isOtpVerified) return toast("Please verify your code first.", true);

    const curPass = document.getElementById("pwd-current")?.value.trim() || "";
    const newPass = document.getElementById("pwd-new")?.value.trim() || "";
    const confPass = document.getElementById("pwd-confirm")?.value.trim() || "";
    const code = document.getElementById("pwd-otp-code")?.value.trim() || "";

    if (!curPass) return toast("Please enter your current password.", true);
    if (!newPass) return toast("Please enter your new password.", true);
    if (newPass.length < 5) return toast("New password must be at least 5 characters.", true);
    if (newPass !== confPass) return toast("New password and confirm password do not match.", true);

    const sess = APP.session || {};
    const identifier = sess.usn || sess.login_id || sess.identifier || sess.email || (APP.role === "HOD" ? "hod.cseai@kletech.ac.in" : "");
    const saveBtn = document.getElementById("btn-save-pwd");

    if (saveBtn) {
      saveBtn.disabled = true;
      saveBtn.textContent = "Saving...";
    }

    try {
      const res = await callServer("saveNewPasswordWithVerification", {
        identifier: identifier,
        currentPassword: curPass,
        newPassword: newPass,
        code: code
      });

      if (res && res.success) {
        window.applyRefreshedSessionToken_(res);
        toast(res.message || "Password updated successfully!");
        closeChangePasswordModal();
      } else {
        toast((res && res.message) || "Failed to save password.", true);
        if (saveBtn) {
          saveBtn.disabled = false;
          saveBtn.textContent = "Save password";
        }
      }
    } catch (err) {
      toast("Error: " + (err.message || err), true);
      if (saveBtn) {
        saveBtn.disabled = false;
        saveBtn.textContent = "Save password";
      }
    }
  };

window.toggleTheme = function () {
    applyTheme("light"); // theme switching disabled
  };

  window.toggleSidebar = function (forceState) {
    var isMobile = (window.innerWidth <= 820) || (window.matchMedia && window.matchMedia("(max-width: 820px)").matches);
    var shell = document.getElementById("app-shell");
    var doc = document.documentElement;

    if (isMobile) {
      if (!shell) return;
      var willOpen = typeof forceState === "boolean" ? forceState : !shell.classList.contains("sidebar-mobile-open");
      shell.classList.toggle("sidebar-mobile-open", willOpen);
      doc.classList.toggle("sidebar-mobile-open", willOpen);
      return;
    }

    // Desktop Collapse / Expand
    var willCol = typeof forceState === "boolean" ? forceState : !APP.sidebarCollapsed;
    APP.sidebarCollapsed = willCol;
    var isCol = !!APP.sidebarCollapsed;
    doc.classList.toggle("sidebar-collapsed", isCol);
    doc.classList.remove("pg-sidebar-pre-collapsed");
    doc.setAttribute("data-sidebar-collapsed", isCol ? "true" : "false");
    if (shell) shell.classList.toggle("sidebar-collapsed", isCol);
    var sidebar = document.querySelector(".sidebar") || document.getElementById("app-sidebar");
    if (sidebar) sidebar.classList.toggle("collapsed", isCol);

    var colIcon = document.querySelector(".toggle-icon-collapse");
    var expIcon = document.querySelector(".toggle-icon-expand");
    if (colIcon) colIcon.style.display = isCol ? "none" : "block";
    if (expIcon) expIcon.style.display = isCol ? "block" : "none";

    var toggleBtn = document.querySelector(".sidebar-toggle-btn");
    if (toggleBtn) {
      toggleBtn.setAttribute("title", isCol ? "Expand sidebar" : "Collapse sidebar");
      toggleBtn.setAttribute("aria-label", isCol ? "Expand sidebar" : "Collapse sidebar");
    }

    try {
      SafeStorage.setItem("pg_sidebar_collapsed", isCol ? "1" : "0");
    } catch (e) {}
  };

    function getProjects() {
    if (APP.overview && APP.overview.projects && APP.overview.projects.length) {
      return APP.overview.projects;
    }
    return COHORT_SEED_PROJECTS;
  }
  window.getAllProjects = getProjects;

  function getProjectsForRole() {
    const all = getProjects();
    const role = APP.role || "Guest";
    const sess = APP.session || {};

    if (role === "HOD" || role === "Guest") return all;

    if (role === "Faculty") {
      // Same rules as the server's access check: e-mail, faculty id, or normalised name.
      const fid = String(sess.faculty_id || sess.facultyId || "").toUpperCase().trim();
      const emails = [sess.email, sess.altEmail, sess.login_id].map(e => String(e || "").toLowerCase().trim()).filter(Boolean);
      const normName = n => String(n || "").toLowerCase().replace(/^\s*(mr|ms|mrs|dr|prof)(\.\s*|\s+)/, "").replace(/[^a-z]/g, "");
      const myName = normName(sess.display_name || sess.displayName || sess.name);
      const matched = all.filter(p => {
        if (!p.faculty) return false;
        const pEmail = String(p.faculty.email || "").toLowerCase().trim();
        const pFid = String(p.faculty.faculty_id || "").toUpperCase().trim();
        const pName = normName(p.faculty.full_name || p.faculty.name);
        return (pEmail && emails.includes(pEmail)) || (fid && pFid && pFid === fid) || (myName && pName && pName === myName);
      });
      return matched;
    }

    if (role === "Student" || role === "Team Lead") {
      const usn = String(APP.selectedStudentUsn || sess.usn || "").toUpperCase().trim();
      const tid = String(sess.teamId || "").toUpperCase().trim();
      if (!usn && !tid) return [];
      return all.filter(p => {
        if (usn && (p.members || []).some(m => String(m.usn).toUpperCase() === usn)) return true;
        if (tid && p.team && String(p.team.team_id).toUpperCase() === tid) return true;
        if (tid && String(p.owner_id || "").toUpperCase() === tid) return true;
        return false;
      });
    }

    return all;
  }
  window.getProjectsForRole = getProjectsForRole;

  function canAccessPage(page) {
    if (page === "journey") return true;
    if (page === "theme-detail") return true;
    if (page === "department" && APP.role === "HOD") return true;
    if (page === "hod-dashboard" && APP.role === "HOD") return true;
    if (page === "stage-tracking" && APP.role === "HOD") return true;
    const allowed = ROLE_PAGES[APP.role] || ROLE_PAGES.Guest;
    if (allowed.includes(page)) return true;
    return false;
  }

  function isHodRole_() {
    return APP.role === "HOD" || Boolean(APP.session && APP.session.role === "HOD");
  }
  window.isHodRole_ = isHodRole_; // used by pages defined in other scopes

  function getCurrentProject() {
    if (isHodRole_()) {
      if (!APP.hodProjectId) return null;
      const want = String(APP.hodProjectId).toUpperCase();
      return getProjects().find(p => String(p.project_id).toUpperCase() === want) || null;
    }
    const list = (APP.role === "Student" || APP.role === "Team Lead") ? getProjectsForRole() : getProjects();
    if ((APP.role === "Student" || APP.role === "Team Lead") && list.length === 1) {
      return list[0];
    }
    if (!list.length) {
      const sess = APP.session || {};
      const all = getProjects();
      const usn = String(APP.selectedStudentUsn || sess.usn || sess.identifier || "").toUpperCase().trim();
      const tid = String(sess.teamId || sess.team_id || "A-03").toUpperCase().trim();
      const cleanTid = tid.replace(/[^A-Z0-9]/g, "");
      if (all && all.length) {
        const hit = all.find(p => {
          const pTid = String((p.team && p.team.team_id) || p.owner_id || p.project_id || "").toUpperCase().trim();
          const cleanPTid = pTid.replace(/[^A-Z0-9]/g, "");
          if (cleanTid && (cleanPTid === cleanTid || cleanPTid.endsWith(cleanTid) || cleanTid.endsWith(cleanPTid))) return true;
          if (usn && (p.members || []).some(m => String(m.usn).toUpperCase() === usn)) return true;
          return false;
        });
        if (hit) return hit;
      }
      return null;
    }
    if (APP.selectedProjectId) {
      const targetId = String(APP.selectedProjectId).trim().toUpperCase();
      const hit = list.find(p =>
        String(p.project_id).toUpperCase() === targetId ||
        (p.team && String(p.team.team_id).toUpperCase() === targetId) ||
        (p.owner_id && String(p.owner_id).toUpperCase() === targetId)
      );
      if (hit) return hit;
    }
    if ((APP.role === "Student" || APP.role === "Team Lead") && APP.selectedStudentUsn) {
      const usnUpper = String(APP.selectedStudentUsn).trim().toUpperCase();
      const hit = list.find(p => (p.members || []).some(m => String(m.usn).toUpperCase() === usnUpper));
      if (hit) return hit;
    }
    if (APP.role === "Faculty") {
      const facList = getProjectsForRole();
      if (!facList.length) return null;
      if (APP.selectedProjectId) {
        const targetId = String(APP.selectedProjectId).trim().toUpperCase();
        const hit = facList.find(p => String(p.project_id).toUpperCase() === targetId);
        if (hit) return hit;
      }
      return facList[0];
    }
    if (APP.role === "HOD" || APP.role === "Guest") {
      const a03 = list.find(p => (p.team && p.team.team_id === "A-03") || (p.owner_id === "A-03"));
      return a03 || list[0];
    }
    return list[0] || null;
  }
  window.getCurrentProject = getCurrentProject;

  function getProjectThemeId(proj) {
    if (!proj) return 1;
    if (proj.theme_no) return Number(proj.theme_no);
    if (proj.theme && proj.theme.id) return Number(proj.theme.id);
    if (proj.theme && proj.theme.theme_no) return Number(proj.theme.theme_no);
    const topic = (proj.team && proj.team.topic) || proj.technologies || proj.abstract || "";
    const m = String(topic).match(/Theme\s*(\d)/i);
    if (m) return Number(m[1]);
    const low = String(topic).toLowerCase();
    if (/storage|retrieval|rdbms|key-value|search engine|metadata/.test(low)) return 1;
    if (/processing|analytics|log|profiling|integration|event/.test(low)) return 2;
    if (/kernel|compiler|build|system software/.test(low)) return 3;
    if (/network|peer|router|socket|dns|telemetry|coordination/.test(low)) return 4;
    if (/algorithm|optimization|solver|routing|scheduler|allocation/.test(low)) return 5;
    if (/concurrent|transactional|lock|consensus|ledger|atomic/.test(low)) return 6;
    return 1;
  }

  const STAGE_PENDING_PREFIX_ = "pg_stage_pending_v2_";

  function readPendingStageSave_(tid, num) {
    try {
      const raw = SafeStorage.getItem(STAGE_PENDING_PREFIX_ + tid + "_" + num);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }

  function writePendingStageSave_(tid, num, fields, status) {
    try {
      SafeStorage.setItem(STAGE_PENDING_PREFIX_ + tid + "_" + num, JSON.stringify({ fields: fields, status: status, savedAt: Date.now() }));
    } catch (e) {}
  }

  // A Save that failed is kept in this browser and shown here as if saved; nobody else can see it.
  function unsentStageSave_(proj, num) {
    const tid = getTeamIdForProject(proj);
    const pending = tid ? readPendingStageSave_(tid, num) : null;
    if (!pending) return null;
    const s = (proj.stages || []).find(st => Number(st.stage_number) === Number(num));
    return Number(pending.savedAt || 0) > Number((s && s._serverUpdatedAt) || 0) ? pending : null;
  }

  function unsentSaveBanner_(proj, nums) {
    const list = nums.filter(n => unsentStageSave_(proj, n));
    if (!list.length) return "";
    return `<div role="alert" style="margin:0 0 14px;padding:12px 16px;border-radius:10px;background:#fffbeb;border:1px solid #f59e0b;color:#92400e;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap">
        <span><b>Not sent to the server:</b> ${list.map(n => "Stage " + n).join(", ")}. A Save did not reach the server, so these changes are only in this browser; your team and faculty cannot see them.</span>
        ${list.length === 1 ? `<button type="button" class="btn primary" style="padding:7px 16px" onclick="openPortfolioEditor(${list[0]})">Open Stage ${list[0]} and save</button>` : ""}
      </div>`;
  }

  function clearPendingStageSave_(tid, num) {
    try { SafeStorage.removeItem(STAGE_PENDING_PREFIX_ + tid + "_" + num); } catch (e) {}
  }

  // One-time cleanup of the old per-browser stage cache.
  (function purgeLegacyStageCache_() {
    try {
      const ls = window.localStorage;
      for (let i = ls.length - 1; i >= 0; i--) {
        const k = ls.key(i);
        if (k && /^pg_stage_(fields|status)_/.test(k)) ls.removeItem(k);
      }
    } catch (e) {}
  })();

  function getStageObj(proj, num) {
    let s = (proj && proj.stages ? proj.stages : []).find(st => Number(st.stage_number) === Number(num));
    if (!s) {
      s = { stage_number: num, status: num === 0 ? "Draft" : "Locked", fields: {} };
      if (proj) {
        proj.stages = proj.stages || [];
        proj.stages.push(s);
      }
    }
    const tid = getTeamIdForProject(proj);
    if (tid) {
      // A save from this browser that has not reached the server yet (e.g. network error),
      // used only while it is newer than the team's copy on the server.
      const pending = readPendingStageSave_(tid, num);
      if (pending && Number(pending.savedAt || 0) > Number(s._serverUpdatedAt || 0)) {
        s.fields = Object.assign({}, s.fields || {}, pending.fields || {});
        if (pending.status) s.status = pending.status;
      }
    }
    return s;
  }

  function getTeamIdForProject(proj) {
    if (!proj) return "";
    return String((proj.team && proj.team.team_id) || proj.owner_id || proj.teamId || "").trim();
  }

  function mergeServerPortfolioIntoProject(proj, port) {
    if (!proj || !port) return proj;
    if (port.gate_status) proj.gate_status = port.gate_status;
    if (Array.isArray(port.documents)) proj.documents = port.documents;
    if (!proj.stages) proj.stages = [];
    const serverStages = port.stages || {};
    Object.keys(serverStages).forEach(function (key) {
      const sn = Number(key);
      const ss = serverStages[key];
      let local = proj.stages.find(s => Number(s.stage_number) === sn);
      if (!local) {
        local = { stage_number: sn, status: "Draft", fields: {} };
        proj.stages.push(local);
      }
      if (ss.fields) {
        // The team's latest saved version on the server is authoritative, including fields a
        // teammate cleared. (The old merge kept stale local values.)
        local.fields = Object.assign({}, ss.fields);
      }
      local._serverUpdatedAt = Date.parse(ss.submitted_at || "") || 0;
      if (ss.status) local.status = ss.status;
      if (ss.score !== undefined && ss.score !== null) local.score = ss.score;
      if (ss.feedback || ss.faculty_feedback) {
        local.faculty_feedback = ss.feedback || ss.faculty_feedback;
      }
      if (ss.submitted_at) local.submitted_at = ss.submitted_at;
      if (ss.reviewed_at) local.reviewed_at = ss.reviewed_at;
    });
    proj._portfolioSyncedAt = port.timestamp || new Date().toISOString();
    return proj;
  }

  // The department list carries no stage contents: they arrive here. A failed load used to leave the
  // page silently empty ("data not visible"); now it retries once, then shows an error with Retry.
  async function syncPortfolioFromServer(proj) {
    if (!proj) return;
    const teamId = getTeamIdForProject(proj);
    if (!teamId) return;
    const ask = () => callServer("getTeamPortfolio", { teamId: teamId, team_id: teamId, project_id: proj.project_id });
    let lastErr = null;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const port = await ask();
        if (!port || !port.stages) throw new Error("the server sent no stage data");
        mergeServerPortfolioIntoProject(proj, port);
        delete proj._portfolioLoadError;
        await sendUnsentStageSaves_(proj);
        return;
      } catch (e) {
        lastErr = e;
        console.warn("Portfolio sync (try " + (attempt + 1) + "):", e && e.message);
        if (attempt === 0) await new Promise(r => setTimeout(r, 1500));
      }
    }
    proj._portfolioLoadError = (lastErr && lastErr.message) || "unknown error";
  }

  // A student's Save that failed earlier is still in this browser. Send it now, but only while nobody has
  // saved that stage on the server since (unsentStageSave_ compares the times). Empty values are not
  // sent as "cleared", so they never wipe the team's data. If sending fails, the warning banner stays.
  async function sendUnsentStageSaves_(proj) {
    if (APP.role !== "Student" && APP.role !== "Team Lead") return;
    if (proj._sendingUnsent) return;
    const stages = [0, 1, 2, 3, 4].filter(n => unsentStageSave_(proj, n));
    if (!stages.length) return;
    proj._sendingUnsent = true;
    const tid = getTeamIdForProject(proj);
    const sent = [];
    try {
      for (const n of stages) {
        const pending = readPendingStageSave_(tid, n);
        try {
          await callServer("saveStageSubmission", {
            usn: APP.selectedStudentUsn, project_id: proj.project_id, team_id: tid, stage_number: n,
            submit: pending.status === "Submitted", fields: pending.fields || {}, cleared: []
          });
          clearPendingStageSave_(tid, n);
          sent.push(n);
        } catch (e) {
          console.warn("Unsent stage " + n + " still not sent:", e && e.message);
        }
      }
      if (sent.length) {
        const port = await callServer("getTeamPortfolio", { teamId: tid, team_id: tid, project_id: proj.project_id }).catch(() => null);
        if (port && port.stages) mergeServerPortfolioIntoProject(proj, port);
        toast("Sent " + sent.map(n => "Stage " + n).join(", ") + ": changes that had not reached the server earlier are now saved for your team.");
      }
    } finally {
      proj._sendingUnsent = false;
    }
  }

  window.retryPortfolioLoad = async function () {
    const proj = getCurrentProject();
    if (!proj) return;
    delete proj._portfolioLoadError;
    renderApp();
    await refreshCurrentPortfolio_();
  };

  // While a team's stage data is still on its way, empty sections say "Loading data…" instead of
  // "No … documented yet" (students read the empty text as lost work). "No …" shows only once loaded.
  function portfolioLoading_(proj) {
    return !!proj && !proj._portfolioSyncedAt && !proj._portfolioLoadError;
  }
  function sectionLoadingHtml_() {
    return '<span class="pg-section-loading" role="status" style="display:inline-flex;align-items:center;gap:8px;color:var(--muted,#64748b);font-size:13px;font-weight:600"><span style="display:inline-block;width:14px;height:14px;border:2px solid var(--line,#e2e8f0);border-top-color:var(--brand,#2563eb);border-radius:50%;animation:pgSpin 0.8s linear infinite"></span>Loading data…</span>';
  }
  window.portfolioLoading_ = portfolioLoading_;
  window.sectionLoadingHtml_ = sectionLoadingHtml_;

  function portfolioLoadBanner(proj) {
    if (proj._portfolioSyncedAt && !proj._portfolioLoadError) {
      const unsent = unsentSaveBanner_(proj, [0, 1, 2, 3, 4]);
      if (unsent) return unsent;
    }
    if (proj._portfolioLoadError) {
      return `<div role="alert" style="margin:0 0 14px;padding:12px 16px;border-radius:10px;background:#fef2f2;border:1px solid #fca5a5;color:#991b1b;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap">
        <span><b>Could not load this team's stage data.</b> The sections below may look empty. (${esc(proj._portfolioLoadError)})</span>
        <button type="button" class="btn primary" style="padding:7px 16px" onclick="retryPortfolioLoad()">Retry</button>
      </div>`;
    }
    if (!proj._portfolioSyncedAt) {
      return `<div role="status" style="margin:0 0 14px;padding:10px 16px;border-radius:10px;background:#eff6ff;border:1px solid #bfdbfe;color:#1e40af;font-size:13px;font-weight:600">Loading this team's stage data…</div>`;
    }
    return "";
  }

  async function refreshCurrentPortfolio_() {
    const proj = getCurrentProject();
    if (!proj) return;
    if (APP._portfolioRefreshing === proj.project_id) return;
    APP._portfolioRefreshing = proj.project_id;
    try {
      await syncPortfolioFromServer(proj);
    } finally {
      APP._portfolioRefreshing = null;
    }
    if (APP.page === "portfolio") renderApp();
  }
  window.refreshCurrentPortfolio_ = refreshCurrentPortfolio_;

  // After an action on one team (save, review, evidence): reload only that team's portfolio
  // instead of the whole department (refreshAll).
  async function refreshProject_(pid) {
    const proj = (pid && (window.getAllProjects() || []).find(p => p.project_id === pid)) || getCurrentProject();
    if (proj) await syncPortfolioFromServer(proj);
    renderApp();
  }
  window.refreshProject_ = refreshProject_;

  async function syncPortfoliosForSelection() {
    await ensureCohortSeedLoaded();
    const list = getProjects();
  if (!list.length) return;
    const targets = [];
    const pushUnique = function (p) {
      if (!p) return;
      if (targets.some(t => String(t.project_id) === String(p.project_id))) return;
      targets.push(p);
    };
    if (APP.selectedProjectId) {
      const sid = String(APP.selectedProjectId).trim().toUpperCase();
      pushUnique(list.find(p =>
        String(p.project_id || "").toUpperCase() === sid ||
        (p.team && String(p.team.team_id).toUpperCase() === sid) ||
        String(p.owner_id || "").toUpperCase() === sid
      ));
    }
    pushUnique(getCurrentProject());
    await Promise.all(targets.map(p => syncPortfolioFromServer(p)));
  }

  function statusTagClass(status) {
    const s = String(status || "").toLowerCase();
    if (s.includes("approved") || s.includes("completed")) return "green";
    if (s.includes("submitted")) return "amber";
    if (s.includes("revision")) return "red";
    if (s.includes("locked")) return "gray";
    return "blue";
  }

  function toDirectDriveImageUrl(rawUrl) {
    if (!rawUrl) return "";
    const s = String(rawUrl).trim();
    if (s.startsWith("data:image/")) return s;
    let fileId = "";
    const m1 = s.match(/\/file\/d\/([a-zA-Z0-9_-]{20,})/);
    if (m1) fileId = m1[1];
    if (!fileId) {
      const m2 = s.match(/[?&]id=([a-zA-Z0-9_-]{20,})/);
      if (m2) fileId = m2[1];
    }
    if (!fileId) {
      const m3 = s.match(/\/d\/([a-zA-Z0-9_-]{20,})/);
      if (m3) fileId = m3[1];
    }
    if (!fileId && /^[a-zA-Z0-9_-]{25,}$/.test(s)) {
      fileId = s;
    }
    if (fileId) {
      return "https://drive.google.com/thumbnail?id=" + fileId + "&sz=w1600";
    }
    return s;
  }
  window.toDirectDriveImageUrl = toDirectDriveImageUrl;

  function resolveDiagramUrl(src, proj) {
    if (!src) return "";
    const s = String(src).trim();
    if (/^(https?:|data:)/i.test(s)) return toDirectDriveImageUrl(s);
    const base = s.split("/").pop().toLowerCase();
    if (proj && proj.documents) {
      const doc = proj.documents.find(d => String(d.file_name || "").toLowerCase() === base && (d.thumbnail_url || d.drive_url));
      if (doc) return toDirectDriveImageUrl(doc.thumbnail_url || doc.drive_url);
    }
    const assetMapJson = APP.overview && APP.overview.settings && APP.overview.settings.asset_map_json;
    if (assetMapJson) {
      try {
        const map = JSON.parse(assetMapJson);
        if (map[s]) return map[s];
        if (map[base]) return map[base];
      } catch (e) {}
    }
    return "";
  }

  function getStage2SvgDiagram(diagramType, proj) {
    const title = proj ? (proj.project_title || "Engineering System") : "System Design";
    const type = String(diagramType || "").toLowerCase();

    if (type.includes("usecase") || type.includes("use_case") || type.includes("uc")) {
      return `<svg viewBox="0 0 860 380" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg" style="max-height:420px;display:block;margin:0 auto;font-family:system-ui,-apple-system,sans-serif">
        <defs>
          <linearGradient id="gradUcBg" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#ffffff" /><stop offset="100%" stop-color="#f8fafc" />
          </linearGradient>
          <filter id="shadowUc" x="-5%" y="-5%" width="110%" height="110%">
            <feDropShadow dx="0" dy="2" stdDeviation="3" flood-opacity="0.06"/>
          </filter>
        </defs>
        <rect width="860" height="380" rx="12" fill="#ffffff" stroke="#e2e8f0" stroke-width="1.5" />
        <text x="30" y="32" font-size="13" font-weight="700" fill="#1e293b" letter-spacing="0.5">UML USE CASE DIAGRAM — SYSTEM BOUNDARY &amp; ACTORS</text>
        <text x="30" y="48" font-size="11" fill="#64748b">Primary Actors, Boundary Scope &amp; Core Functional Use Cases</text>

        <!-- ACTOR 1: Student / Team Lead -->
        <g transform="translate(45, 110)">
          <circle cx="35" cy="22" r="14" fill="#eff6ff" stroke="#2563eb" stroke-width="2.2" />
          <line x1="35" y1="36" x2="35" y2="78" stroke="#2563eb" stroke-width="2.2" />
          <line x1="10" y1="52" x2="60" y2="52" stroke="#2563eb" stroke-width="2.2" />
          <line x1="35" y1="78" x2="16" y2="114" stroke="#2563eb" stroke-width="2.2" />
          <line x1="35" y1="78" x2="54" y2="114" stroke="#2563eb" stroke-width="2.2" />
          <text x="35" y="136" font-size="11" font-weight="700" fill="#1e40af" text-anchor="middle">&lt;&lt;Primary Actor&gt;&gt;</text>
          <text x="35" y="152" font-size="12" font-weight="800" fill="#0f172a" text-anchor="middle">Student / Team Lead</text>
        </g>

        <!-- SYSTEM BOUNDARY -->
        <g transform="translate(170, 65)">
          <rect width="510" height="295" rx="10" fill="url(#gradUcBg)" stroke="#3b82f6" stroke-width="2" />
          <rect width="510" height="30" rx="10" fill="#2563eb" />
          <rect y="20" width="510" height="10" fill="#2563eb" />
          <text x="255" y="20" font-size="12" font-weight="700" fill="#ffffff" text-anchor="middle">System Boundary: ${esc(title)}</text>
          
          <g transform="translate(255, 66)" filter="url(#shadowUc)">
            <ellipse cx="0" cy="0" rx="165" ry="21" fill="#ffffff" stroke="#2563eb" stroke-width="1.8" />
            <text x="0" y="4" font-size="11" font-weight="600" fill="#1e293b" text-anchor="middle">UC01: Register &amp; Access Project Space</text>
          </g>

          <g transform="translate(255, 118)" filter="url(#shadowUc)">
            <ellipse cx="0" cy="0" rx="170" ry="21" fill="#ffffff" stroke="#2563eb" stroke-width="1.8" />
            <text x="0" y="4" font-size="11" font-weight="600" fill="#1e293b" text-anchor="middle">UC02: Submit Engineering Stage Deliverables</text>
          </g>

          <g transform="translate(255, 170)" filter="url(#shadowUc)">
            <ellipse cx="0" cy="0" rx="175" ry="21" fill="#ffffff" stroke="#2563eb" stroke-width="1.8" />
            <text x="0" y="4" font-size="11" font-weight="600" fill="#1e293b" text-anchor="middle">UC03: Execute Core Workflows &amp; Operations</text>
          </g>

          <g transform="translate(255, 222)" filter="url(#shadowUc)">
            <ellipse cx="0" cy="0" rx="170" ry="21" fill="#ffffff" stroke="#2563eb" stroke-width="1.8" />
            <text x="0" y="4" font-size="11" font-weight="600" fill="#1e293b" text-anchor="middle">UC04: Review, Grade &amp; Provide Feedback</text>
          </g>

          <g transform="translate(255, 272)" filter="url(#shadowUc)">
            <ellipse cx="0" cy="0" rx="165" ry="21" fill="#ffffff" stroke="#2563eb" stroke-width="1.8" />
            <text x="0" y="4" font-size="11" font-weight="600" fill="#1e293b" text-anchor="middle">UC05: Monitor Department Governance &amp; KPIs</text>
          </g>
        </g>

        <!-- ACTOR 2: Faculty Guide / HOD -->
        <g transform="translate(720, 110)">
          <circle cx="35" cy="22" r="14" fill="#f0fdf4" stroke="#16a34a" stroke-width="2.2" />
          <line x1="35" y1="36" x2="35" y2="78" stroke="#16a34a" stroke-width="2.2" />
          <line x1="10" y1="52" x2="60" y2="52" stroke="#16a34a" stroke-width="2.2" />
          <line x1="35" y1="78" x2="16" y2="114" stroke="#16a34a" stroke-width="2.2" />
          <line x1="35" y1="78" x2="54" y2="114" stroke="#16a34a" stroke-width="2.2" />
          <text x="35" y="136" font-size="11" font-weight="700" fill="#15803d" text-anchor="middle">&lt;&lt;Reviewer&gt;&gt;</text>
          <text x="35" y="152" font-size="12" font-weight="800" fill="#0f172a" text-anchor="middle">Faculty / Guide / HOD</text>
        </g>

        <!-- CONNECTOR LINES -->
        <line x1="115" y1="170" x2="260" y2="131" stroke="#64748b" stroke-width="1.6" />
        <line x1="115" y1="170" x2="255" y2="183" stroke="#64748b" stroke-width="1.6" />
        <line x1="115" y1="170" x2="250" y2="235" stroke="#64748b" stroke-width="1.6" />
        <line x1="740" y1="170" x2="595" y2="235" stroke="#64748b" stroke-width="1.6" />
        <line x1="740" y1="170" x2="590" y2="287" stroke="#64748b" stroke-width="1.6" />
        <line x1="740" y1="170" x2="585" y2="337" stroke="#64748b" stroke-width="1.6" />
      </svg>`;
    }

    if (type.includes("arch")) {
      return `<svg viewBox="0 0 860 300" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg" style="max-height:380px;display:block;margin:0 auto;font-family:system-ui,-apple-system,sans-serif">
        <defs>
          <linearGradient id="gradArchBg" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#f8fafc" /><stop offset="100%" stop-color="#f1f5f9" />
          </linearGradient>
          <linearGradient id="gradTier1" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="#3b82f6" /><stop offset="100%" stop-color="#1d4ed8" />
          </linearGradient>
          <linearGradient id="gradTier2" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="#6366f1" /><stop offset="100%" stop-color="#4338ca" />
          </linearGradient>
          <linearGradient id="gradTier3" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="#0284c7" /><stop offset="100%" stop-color="#0369a1" />
          </linearGradient>
          <linearGradient id="gradTier4" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="#059669" /><stop offset="100%" stop-color="#047857" />
          </linearGradient>
          <marker id="arrowArch" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="#64748b" />
          </marker>
        </defs>
        <rect width="860" height="300" rx="12" fill="url(#gradArchBg)" stroke="#e2e8f0" stroke-width="1.5" />
        <text x="30" y="32" font-size="13" font-weight="700" fill="#1e293b" letter-spacing="0.5">HIGH-LEVEL SYSTEM &amp; COMPONENT ARCHITECTURE</text>
        <text x="30" y="48" font-size="11" fill="#64748b">Tiered Service Decomposition &amp; Distributed Communication Flow</text>

        <!-- TIER 1 -->
        <g transform="translate(30, 68)">
          <rect width="180" height="205" rx="10" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.5" />
          <rect width="180" height="32" rx="10" fill="url(#gradTier1)" />
          <rect y="22" width="180" height="10" fill="url(#gradTier1)" />
          <text x="90" y="21" font-size="12" font-weight="700" fill="#ffffff" text-anchor="middle">1. Presentation Tier</text>
          <rect x="12" y="44" width="156" height="42" rx="6" fill="#eff6ff" stroke="#bfdbfe" />
          <text x="90" y="61" font-size="11" font-weight="700" fill="#1e40af" text-anchor="middle">Student / Lead Portal</text>
          <text x="90" y="76" font-size="9.5" fill="#3b82f6" text-anchor="middle">Timetable &amp; Booking UI</text>
          <rect x="12" y="96" width="156" height="42" rx="6" fill="#eff6ff" stroke="#bfdbfe" />
          <text x="90" y="113" font-size="11" font-weight="700" fill="#1e40af" text-anchor="middle">Faculty Workspace</text>
          <text x="90" y="128" font-size="9.5" fill="#3b82f6" text-anchor="middle">Evaluation &amp; Approvals</text>
          <rect x="12" y="148" width="156" height="42" rx="6" fill="#eff6ff" stroke="#bfdbfe" />
          <text x="90" y="165" font-size="11" font-weight="700" fill="#1e40af" text-anchor="middle">HOD &amp; Admin Panel</text>
          <text x="90" y="180" font-size="9.5" fill="#3b82f6" text-anchor="middle">Cohort Oversight &amp; KPI</text>
        </g>
        <path d="M 210 170 L 236 170" stroke="#64748b" stroke-width="2" marker-end="url(#arrowArch)" />
        <text x="223" y="162" font-size="8.5" fill="#64748b" text-anchor="middle" font-weight="600">HTTPS</text>

        <!-- TIER 2 -->
        <g transform="translate(240, 68)">
          <rect width="170" height="205" rx="10" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.5" />
          <rect width="170" height="32" rx="10" fill="url(#gradTier2)" />
          <rect y="22" width="170" height="10" fill="url(#gradTier2)" />
          <text x="85" y="21" font-size="12" font-weight="700" fill="#ffffff" text-anchor="middle">2. API Gateway</text>
          <rect x="10" y="44" width="150" height="42" rx="6" fill="#eef2ff" stroke="#c7d2fe" />
          <text x="85" y="61" font-size="10.5" font-weight="700" fill="#3730a3" text-anchor="middle">REST Controllers</text>
          <text x="85" y="76" font-size="9.5" fill="#6366f1" text-anchor="middle">Request Dispatching</text>
          <rect x="10" y="96" width="150" height="42" rx="6" fill="#eef2ff" stroke="#c7d2fe" />
          <text x="85" y="113" font-size="10.5" font-weight="700" fill="#3730a3" text-anchor="middle">Auth &amp; RBAC Guard</text>
          <text x="85" y="128" font-size="9.5" fill="#6366f1" text-anchor="middle">Role Validation Token</text>
          <rect x="10" y="148" width="150" height="42" rx="6" fill="#eef2ff" stroke="#c7d2fe" />
          <text x="85" y="165" font-size="10.5" font-weight="700" fill="#3730a3" text-anchor="middle">Input Validator</text>
          <text x="85" y="180" font-size="9.5" fill="#6366f1" text-anchor="middle">Schema Bounds Check</text>
        </g>
        <path d="M 410 170 L 436 170" stroke="#64748b" stroke-width="2" marker-end="url(#arrowArch)" />
        <text x="423" y="162" font-size="8.5" fill="#64748b" text-anchor="middle" font-weight="600">IPC</text>

        <!-- TIER 3 -->
        <g transform="translate(440, 68)">
          <rect width="190" height="205" rx="10" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.5" />
          <rect width="190" height="32" rx="10" fill="url(#gradTier3)" />
          <rect y="22" width="190" height="10" fill="url(#gradTier3)" />
          <text x="95" y="21" font-size="12" font-weight="700" fill="#ffffff" text-anchor="middle">3. Engine Tier</text>
          <rect x="10" y="44" width="170" height="32" rx="5" fill="#f0f9ff" stroke="#bae6fd" />
          <text x="95" y="64" font-size="10" font-weight="700" fill="#0369a1" text-anchor="middle">Scheduling Coordinator (E1)</text>
          <rect x="10" y="84" width="170" height="32" rx="5" fill="#f0f9ff" stroke="#bae6fd" />
          <text x="95" y="104" font-size="10" font-weight="700" fill="#0369a1" text-anchor="middle">Conflict Detector (E2)</text>
          <rect x="10" y="124" width="170" height="32" rx="5" fill="#f0f9ff" stroke="#bae6fd" />
          <text x="95" y="144" font-size="10" font-weight="700" fill="#0369a1" text-anchor="middle">Resource Optimizer (E3)</text>
          <rect x="10" y="164" width="170" height="32" rx="5" fill="#f0f9ff" stroke="#bae6fd" />
          <text x="95" y="184" font-size="10" font-weight="700" fill="#0369a1" text-anchor="middle">Notification Dispatcher (E4)</text>
        </g>
        <path d="M 630 170 L 656 170" stroke="#64748b" stroke-width="2" marker-end="url(#arrowArch)" />
        <text x="643" y="162" font-size="8.5" fill="#64748b" text-anchor="middle" font-weight="600">SQL/Cache</text>

        <!-- TIER 4 -->
        <g transform="translate(660, 68)">
          <rect width="170" height="205" rx="10" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.5" />
          <rect width="170" height="32" rx="10" fill="url(#gradTier4)" />
          <rect y="22" width="170" height="10" fill="url(#gradTier4)" />
          <text x="85" y="21" font-size="12" font-weight="700" fill="#ffffff" text-anchor="middle">4. Persistence Tier</text>
          <rect x="10" y="44" width="150" height="42" rx="6" fill="#ecfdf5" stroke="#a7f3d0" />
          <text x="85" y="61" font-size="10.5" font-weight="700" fill="#065f46" text-anchor="middle">Relational Database</text>
          <text x="85" y="76" font-size="9.5" fill="#059669" text-anchor="middle">PostgreSQL / Supabase</text>
          <rect x="10" y="96" width="150" height="42" rx="6" fill="#ecfdf5" stroke="#a7f3d0" />
          <text x="85" y="113" font-size="10.5" font-weight="700" fill="#065f46" text-anchor="middle">In-Memory Cache</text>
          <text x="85" y="128" font-size="9.5" fill="#059669" text-anchor="middle">Redis / Session State</text>
          <rect x="10" y="148" width="150" height="42" rx="6" fill="#ecfdf5" stroke="#a7f3d0" />
          <text x="85" y="165" font-size="10.5" font-weight="700" fill="#065f46" text-anchor="middle">Immutable Audit Log</text>
          <text x="85" y="180" font-size="9.5" fill="#059669" text-anchor="middle">Append-Only Transactions</text>
        </g>
      </svg>`;
    }

    if (type.includes("data")) {
      return `<svg viewBox="0 0 860 320" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg" style="max-height:380px;display:block;margin:0 auto;font-family:system-ui,-apple-system,sans-serif">
        <defs>
          <linearGradient id="gradDataBg" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#f8fafc" /><stop offset="100%" stop-color="#f1f5f9" />
          </linearGradient>
          <linearGradient id="gradHeaderData" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stop-color="#0f172a" /><stop offset="100%" stop-color="#1e293b" />
          </linearGradient>
          <marker id="arrowData" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="#475569" />
          </marker>
        </defs>
        <rect width="860" height="320" rx="12" fill="url(#gradDataBg)" stroke="#e2e8f0" stroke-width="1.5" />
        <text x="30" y="30" font-size="13" font-weight="700" fill="#1e293b" letter-spacing="0.5">RELATIONAL SCHEMA &amp; ENTITY-RELATIONSHIP DATA DESIGN</text>
        <text x="30" y="46" font-size="11" fill="#64748b">Normalized Relational Model, Primary / Foreign Keys &amp; Transactional References</text>

        <!-- Entity 1: ACADEMIC_DIVISIONS -->
        <g transform="translate(30, 64)">
          <rect width="180" height="105" rx="8" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.5" />
          <rect width="180" height="26" rx="8" fill="url(#gradHeaderData)" />
          <rect y="16" width="180" height="10" fill="url(#gradHeaderData)" />
          <text x="90" y="17" font-size="11" font-weight="700" fill="#ffffff" text-anchor="middle">ACADEMIC_DIVISIONS</text>
          <text x="12" y="44" font-size="10" font-weight="700" fill="#2563eb">🔑 division_id : VARCHAR(16)</text>
          <text x="12" y="60" font-size="9.5" fill="#475569">department : VARCHAR(32)</text>
          <text x="12" y="76" font-size="9.5" fill="#475569">academic_year : VARCHAR(10)</text>
          <text x="12" y="92" font-size="9.5" fill="#475569">cohort_size : INT</text>
        </g>

        <!-- Entity 2: USERS / STUDENTS -->
        <g transform="translate(30, 185)">
          <rect width="180" height="110" rx="8" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.5" />
          <rect width="180" height="26" rx="8" fill="url(#gradHeaderData)" />
          <rect y="16" width="180" height="10" fill="url(#gradHeaderData)" />
          <text x="90" y="17" font-size="11" font-weight="700" fill="#ffffff" text-anchor="middle">USERS / STUDENTS</text>
          <text x="12" y="44" font-size="10" font-weight="700" fill="#2563eb">🔑 usn : VARCHAR(16)</text>
          <text x="12" y="60" font-size="9.5" fill="#475569">full_name : VARCHAR(64)</text>
          <text x="12" y="76" font-size="9.5" fill="#475569">role : VARCHAR(20)</text>
          <text x="12" y="92" font-size="9.5" fill="#d97706">🔗 division_id : VARCHAR(16)</text>
        </g>

        <!-- Entity 3: SHARED_RESOURCES -->
        <g transform="translate(245, 64)">
          <rect width="185" height="105" rx="8" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.5" />
          <rect width="185" height="26" rx="8" fill="url(#gradHeaderData)" />
          <rect y="16" width="185" height="10" fill="url(#gradHeaderData)" />
          <text x="92" y="17" font-size="11" font-weight="700" fill="#ffffff" text-anchor="middle">SHARED_RESOURCES</text>
          <text x="12" y="44" font-size="10" font-weight="700" fill="#2563eb">🔑 resource_id : VARCHAR(16)</text>
          <text x="12" y="60" font-size="9.5" fill="#475569">name : VARCHAR(64)</text>
          <text x="12" y="76" font-size="9.5" fill="#475569">resource_type : LAB | ROOM</text>
          <text x="12" y="92" font-size="9.5" fill="#475569">capacity : INT</text>
        </g>

        <!-- Entity 4: BOOKING_REQUESTS -->
        <g transform="translate(245, 185)">
          <rect width="185" height="110" rx="8" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.5" />
          <rect width="185" height="26" rx="8" fill="url(#gradHeaderData)" />
          <rect y="16" width="185" height="10" fill="url(#gradHeaderData)" />
          <text x="92" y="17" font-size="11" font-weight="700" fill="#ffffff" text-anchor="middle">BOOKING_REQUESTS</text>
          <text x="12" y="44" font-size="10" font-weight="700" fill="#2563eb">🔑 request_id : VARCHAR(32)</text>
          <text x="12" y="60" font-size="9.5" fill="#d97706">🔗 user_usn : VARCHAR(16)</text>
          <text x="12" y="76" font-size="9.5" fill="#d97706">🔗 resource_id : VARCHAR(16)</text>
          <text x="12" y="92" font-size="9.5" fill="#475569">start_time / end_time : TS</text>
          <text x="12" y="106" font-size="9" fill="#059669">status : PENDING|APPROVED</text>
        </g>

        <!-- Entity 5: ALLOCATIONS -->
        <g transform="translate(465, 120)">
          <rect width="175" height="115" rx="8" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.5" />
          <rect width="175" height="26" rx="8" fill="url(#gradHeaderData)" />
          <rect y="16" width="175" height="10" fill="url(#gradHeaderData)" />
          <text x="87" y="17" font-size="11" font-weight="700" fill="#ffffff" text-anchor="middle">ALLOCATIONS</text>
          <text x="12" y="44" font-size="10" font-weight="700" fill="#2563eb">🔑 allocation_id : VARCHAR(32)</text>
          <text x="12" y="60" font-size="9.5" fill="#d97706">🔗 request_id : VARCHAR(32)</text>
          <text x="12" y="76" font-size="9.5" fill="#d97706">🔗 resource_id : VARCHAR(16)</text>
          <text x="12" y="92" font-size="9.5" fill="#475569">allocated_slot : VARCHAR(24)</text>
          <text x="12" y="108" font-size="9.5" fill="#059669">verified : BOOLEAN</text>
        </g>

        <!-- Entity 6: AUDIT_LOGS -->
        <g transform="translate(670, 120)">
          <rect width="165" height="115" rx="8" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.5" />
          <rect width="165" height="26" rx="8" fill="url(#gradHeaderData)" />
          <rect y="16" width="165" height="10" fill="url(#gradHeaderData)" />
          <text x="82" y="17" font-size="11" font-weight="700" fill="#ffffff" text-anchor="middle">AUDIT_LOGS</text>
          <text x="12" y="44" font-size="10" font-weight="700" fill="#2563eb">🔑 log_id : VARCHAR(32)</text>
          <text x="12" y="60" font-size="9.5" fill="#d97706">🔗 allocation_id : VARCHAR</text>
          <text x="12" y="76" font-size="9.5" fill="#475569">action : VARCHAR(32)</text>
          <text x="12" y="92" font-size="9.5" fill="#475569">actor_usn : VARCHAR(16)</text>
          <text x="12" y="108" font-size="9" fill="#64748b">timestamp : TIMESTAMP</text>
        </g>

        <!-- Relationship Connectors -->
        <path d="M 120 169 L 120 185" stroke="#475569" stroke-width="1.5" marker-end="url(#arrowData)" />
        <path d="M 210 240 L 245 240" stroke="#475569" stroke-width="1.5" marker-end="url(#arrowData)" />
        <path d="M 337 169 L 337 185" stroke="#475569" stroke-width="1.5" marker-end="url(#arrowData)" />
        <path d="M 430 220 L 465 190" stroke="#475569" stroke-width="1.5" marker-end="url(#arrowData)" />
        <path d="M 640 175 L 670 175" stroke="#475569" stroke-width="1.5" marker-end="url(#arrowData)" />
      </svg>`;
    }

    if (type.includes("algo")) {
      return `<svg viewBox="0 0 860 300" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg" style="max-height:380px;display:block;margin:0 auto;font-family:system-ui,-apple-system,sans-serif">
        <defs>
          <linearGradient id="gradAlgoBg" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#f8fafc" /><stop offset="100%" stop-color="#f1f5f9" />
          </linearGradient>
          <marker id="arrowAlgo" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="#475569" />
          </marker>
        </defs>
        <rect width="860" height="300" rx="12" fill="url(#gradAlgoBg)" stroke="#e2e8f0" stroke-width="1.5" />
        <text x="30" y="32" font-size="13" font-weight="700" fill="#1e293b" letter-spacing="0.5">ALGORITHMIC PROCESSING PIPELINE &amp; CONTROL FLOW LOGIC</text>
        <text x="30" y="48" font-size="11" fill="#64748b">Interval-Tree Conflict Resolution, Sweep-Line Capacity Pruning &amp; Constraint Solver</text>

        <!-- STEP 1: Ingestion -->
        <g transform="translate(30, 75)">
          <rect width="135" height="160" rx="8" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.5" />
          <rect width="135" height="28" rx="8" fill="#1e293b" />
          <rect y="18" width="135" height="10" fill="#1e293b" />
          <text x="67" y="18" font-size="10.5" font-weight="700" fill="#ffffff" text-anchor="middle">Step 1: Ingestion</text>
          <text x="67" y="55" font-size="10" font-weight="700" fill="#1e40af" text-anchor="middle">Parameter Check</text>
          <text x="10" y="80" font-size="9" fill="#475569">• Slot timestamp</text>
          <text x="10" y="98" font-size="9" fill="#475569">• Resource bounds</text>
          <text x="10" y="116" font-size="9" fill="#475569">• User eligibility</text>
          <text x="10" y="134" font-size="9" fill="#059669">✓ Schema validated</text>
        </g>
        <path d="M 165 155 L 188 155" stroke="#475569" stroke-width="2" marker-end="url(#arrowAlgo)" />

        <!-- STEP 2: Interval Tree -->
        <g transform="translate(190, 75)">
          <rect width="145" height="160" rx="8" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.5" />
          <rect width="145" height="28" rx="8" fill="#0284c7" />
          <rect y="18" width="145" height="10" fill="#0284c7" />
          <text x="72" y="18" font-size="10.5" font-weight="700" fill="#ffffff" text-anchor="middle">Step 2: Interval Tree</text>
          <text x="72" y="55" font-size="10" font-weight="700" fill="#0369a1" text-anchor="middle">Overlap Query</text>
          <text x="10" y="80" font-size="9" fill="#475569">• Query: [T_start, T_end]</text>
          <text x="10" y="98" font-size="9" fill="#475569">• Augmented search</text>
          <text x="10" y="116" font-size="9" fill="#475569">• O(log N + K) cost</text>
          <text x="10" y="134" font-size="9" fill="#0284c7">→ Returns clash list</text>
        </g>
        <path d="M 335 155 L 358 155" stroke="#475569" stroke-width="2" marker-end="url(#arrowAlgo)" />

        <!-- STEP 3: Sweep-Line -->
        <g transform="translate(360, 75)">
          <rect width="145" height="160" rx="8" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.5" />
          <rect width="145" height="28" rx="8" fill="#6366f1" />
          <rect y="18" width="145" height="10" fill="#6366f1" />
          <text x="72" y="18" font-size="10.5" font-weight="700" fill="#ffffff" text-anchor="middle">Step 3: Sweep-Line</text>
          <text x="72" y="55" font-size="10" font-weight="700" fill="#4338ca" text-anchor="middle">Capacity Pruning</text>
          <text x="10" y="80" font-size="9" fill="#475569">• Event point sorting</text>
          <text x="10" y="98" font-size="9" fill="#475569">• Concurrent count</text>
          <text x="10" y="116" font-size="9" fill="#475569">• Max capacity test</text>
          <text x="10" y="134" font-size="9" fill="#6366f1">→ Load envelope</text>
        </g>
        <path d="M 505 155 L 530 155" stroke="#475569" stroke-width="2" marker-end="url(#arrowAlgo)" />

        <!-- STEP 4: Decision Solver (Diamond) -->
        <g transform="translate(535, 115)">
          <polygon points="65,0 130,40 65,80 0,40" fill="#eff6ff" stroke="#3b82f6" stroke-width="2" />
          <text x="65" y="38" font-size="10" font-weight="700" fill="#1e40af" text-anchor="middle">Conflict Free &amp;</text>
          <text x="65" y="50" font-size="9.5" font-weight="700" fill="#1e40af" text-anchor="middle">Capacity OK?</text>
        </g>

        <!-- Branch YES -->
        <path d="M 665 140 L 705 110" stroke="#059669" stroke-width="2" marker-end="url(#arrowAlgo)" />
        <text x="675" y="118" font-size="9" font-weight="700" fill="#059669">YES</text>
        <g transform="translate(710, 68)">
          <rect width="130" height="72" rx="8" fill="#ecfdf5" stroke="#059669" stroke-width="1.5" />
          <text x="65" y="24" font-size="10" font-weight="700" fill="#065f46" text-anchor="middle">COMMIT ALLOCATION</text>
          <text x="65" y="42" font-size="8.5" fill="#047857" text-anchor="middle">• Write to PostgreSQL</text>
          <text x="65" y="58" font-size="8.5" fill="#047857" text-anchor="middle">• Emit Notification</text>
        </g>

        <!-- Branch NO -->
        <path d="M 665 170 L 705 200" stroke="#dc2626" stroke-width="2" marker-end="url(#arrowAlgo)" />
        <text x="678" y="202" font-size="9" font-weight="700" fill="#dc2626">NO</text>
        <g transform="translate(710, 160)">
          <rect width="130" height="72" rx="8" fill="#fef2f2" stroke="#dc2626" stroke-width="1.5" />
          <text x="65" y="24" font-size="10" font-weight="700" fill="#991b1b" text-anchor="middle">FALLBACK RESOLVER</text>
          <text x="65" y="42" font-size="8.5" fill="#b91c1c" text-anchor="middle">• Suggest Nearest Slot</text>
          <text x="65" y="58" font-size="8.5" fill="#b91c1c" text-anchor="middle">• Queue for Waitlist</text>
        </g>
      </svg>`;
    }

    // Default: Security Design
    return `<svg viewBox="0 0 860 300" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg" style="max-height:380px;display:block;margin:0 auto;font-family:system-ui,-apple-system,sans-serif">
      <defs>
        <linearGradient id="gradSecBg" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#f8fafc" /><stop offset="100%" stop-color="#f1f5f9" />
        </linearGradient>
        <marker id="arrowSec" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="#64748b" />
        </marker>
      </defs>
      <rect width="860" height="300" rx="12" fill="url(#gradSecBg)" stroke="#e2e8f0" stroke-width="1.5" />
      <text x="30" y="32" font-size="13" font-weight="700" fill="#1e293b" letter-spacing="0.5">SECURITY ARCHITECTURE, RBAC &amp; TRUST BOUNDARIES</text>
      <text x="30" y="48" font-size="11" fill="#64748b">Defense-in-Depth: Perimeter Shield, Identity Gate, Logic Shield &amp; Storage Isolation</text>

      <!-- ZONE 1: PERIMETER -->
      <g transform="translate(30, 68)">
        <rect width="180" height="205" rx="10" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.5" />
        <rect width="180" height="32" rx="10" fill="#0284c7" />
        <rect y="22" width="180" height="10" fill="#0284c7" />
        <text x="90" y="21" font-size="11.5" font-weight="700" fill="#ffffff" text-anchor="middle">1. Perimeter Shield</text>
        <rect x="12" y="44" width="156" height="42" rx="6" fill="#f0f9ff" stroke="#bae6fd" />
        <text x="90" y="61" font-size="10.5" font-weight="700" fill="#0369a1" text-anchor="middle">HTTPS TLS 1.3 Transport</text>
        <text x="90" y="76" font-size="9" fill="#0284c7" text-anchor="middle">End-to-End Cryptography</text>
        <rect x="12" y="96" width="156" height="42" rx="6" fill="#f0f9ff" stroke="#bae6fd" />
        <text x="90" y="113" font-size="10.5" font-weight="700" fill="#0369a1" text-anchor="middle">Rate Limiting Filter</text>
        <text x="90" y="128" font-size="9" fill="#0284c7" text-anchor="middle">Token Bucket Throttling</text>
        <rect x="12" y="148" width="156" height="42" rx="6" fill="#f0f9ff" stroke="#bae6fd" />
        <text x="90" y="165" font-size="10.5" font-weight="700" fill="#0369a1" text-anchor="middle">CORS &amp; CSRF Defense</text>
        <text x="90" y="180" font-size="9" fill="#0284c7" text-anchor="middle">Origin Validation Tokens</text>
      </g>
      <path d="M 210 170 L 236 170" stroke="#64748b" stroke-width="2" marker-end="url(#arrowSec)" />

      <!-- ZONE 2: AUTH & ACCESS -->
      <g transform="translate(240, 68)">
        <rect width="180" height="205" rx="10" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.5" />
        <rect width="180" height="32" rx="10" fill="#4f46e5" />
        <rect y="22" width="180" height="10" fill="#4f46e5" />
        <text x="90" y="21" font-size="11.5" font-weight="700" fill="#ffffff" text-anchor="middle">2. IAM &amp; RBAC Gate</text>
        <rect x="12" y="44" width="156" height="42" rx="6" fill="#eef2ff" stroke="#c7d2fe" />
        <text x="90" y="61" font-size="10.5" font-weight="700" fill="#3730a3" text-anchor="middle">Identity Verification</text>
        <text x="90" y="76" font-size="9" fill="#4f46e5" text-anchor="middle">USN / Institutional Email</text>
        <rect x="12" y="96" width="156" height="42" rx="6" fill="#eef2ff" stroke="#c7d2fe" />
        <text x="90" y="113" font-size="10.5" font-weight="700" fill="#3730a3" text-anchor="middle">Role-Based Guard</text>
        <text x="90" y="128" font-size="9" fill="#4f46e5" text-anchor="middle">Student / Faculty / HOD</text>
        <rect x="12" y="148" width="156" height="42" rx="6" fill="#eef2ff" stroke="#c7d2fe" />
        <text x="90" y="165" font-size="10.5" font-weight="700" fill="#3730a3" text-anchor="middle">Session Integrity</text>
        <text x="90" y="180" font-size="9" fill="#4f46e5" text-anchor="middle">Tamper-Proof Signatures</text>
      </g>
      <path d="M 420 170 L 446 170" stroke="#64748b" stroke-width="2" marker-end="url(#arrowSec)" />

      <!-- ZONE 3: LOGIC & ISOLATION -->
      <g transform="translate(450, 68)">
        <rect width="180" height="205" rx="10" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.5" />
        <rect width="180" height="32" rx="10" fill="#d97706" />
        <rect y="22" width="180" height="10" fill="#d97706" />
        <text x="90" y="21" font-size="11.5" font-weight="700" fill="#ffffff" text-anchor="middle">3. Application Shield</text>
        <rect x="12" y="44" width="156" height="42" rx="6" fill="#fffbeb" stroke="#fde68a" />
        <text x="90" y="61" font-size="10.5" font-weight="700" fill="#92400e" text-anchor="middle">SQL Parameterization</text>
        <text x="90" y="76" font-size="9" fill="#b45309" text-anchor="middle">Injection Prevention</text>
        <rect x="12" y="96" width="156" height="42" rx="6" fill="#fffbeb" stroke="#fde68a" />
        <text x="90" y="113" font-size="10.5" font-weight="700" fill="#92400e" text-anchor="middle">Concurrency Locks</text>
        <text x="90" y="128" font-size="9" fill="#b45309" text-anchor="middle">Mutex / Slot Isolation</text>
        <rect x="12" y="148" width="156" height="42" rx="6" fill="#fffbeb" stroke="#fde68a" />
        <text x="90" y="165" font-size="10.5" font-weight="700" fill="#92400e" text-anchor="middle">Input Sanitizer</text>
        <text x="90" y="180" font-size="9" fill="#b45309" text-anchor="middle">XSS &amp; HTML Escaping</text>
      </g>
      <path d="M 630 170 L 656 170" stroke="#64748b" stroke-width="2" marker-end="url(#arrowSec)" />

      <!-- ZONE 4: STORAGE & AUDIT -->
      <g transform="translate(660, 68)">
        <rect width="170" height="205" rx="10" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.5" />
        <rect width="170" height="32" rx="10" fill="#059669" />
        <rect y="22" width="170" height="10" fill="#059669" />
        <text x="85" y="21" font-size="11.5" font-weight="700" fill="#ffffff" text-anchor="middle">4. Storage &amp; Audit</text>
        <rect x="10" y="44" width="150" height="42" rx="6" fill="#ecfdf5" stroke="#a7f3d0" />
        <text x="85" y="61" font-size="10.5" font-weight="700" fill="#065f46" text-anchor="middle">Data At Rest Crypto</text>
        <text x="85" y="76" font-size="9" fill="#059669" text-anchor="middle">AES-256 Storage</text>
        <rect x="10" y="96" width="150" height="42" rx="6" fill="#ecfdf5" stroke="#a7f3d0" />
        <text x="85" y="113" font-size="10.5" font-weight="700" fill="#065f46" text-anchor="middle">Immutable Audit Log</text>
        <text x="85" y="128" font-size="9" fill="#059669" text-anchor="middle">Append-Only Records</text>
        <rect x="10" y="148" width="150" height="42" rx="6" fill="#ecfdf5" stroke="#a7f3d0" />
        <text x="85" y="165" font-size="10.5" font-weight="700" fill="#065f46" text-anchor="middle">Disaster Recovery</text>
        <text x="85" y="180" font-size="9" fill="#059669" text-anchor="middle">Point-in-Time Restore</text>
      </g>
    </svg>`;
  }
  window.getStage2SvgDiagram = getStage2SvgDiagram;

  function renderDiagramBox(rawSrc, caption, proj, diagramType) {
    const url = resolveDiagramUrl(rawSrc, proj);
    if (!url && window.portfolioLoading_(proj)) {
      return `<div class="diagram-frame" style="margin-top:14px;background:var(--surface);border:1px dashed var(--line);border-radius:12px;padding:28px;text-align:center">${window.sectionLoadingHtml_()}</div>`;
    }
    if (url) {
      return `
        <div class="diagram-frame" style="margin-top:14px;background:var(--surface);border:1px solid var(--line);border-radius:12px;padding:16px;text-align:center">
          <img src="${esc(toDirectDriveImageUrl(url))}" alt="${esc(caption || "Diagram")}"
            style="max-width:100%;max-height:430px;height:auto;border-radius:8px;display:block;margin:0 auto;cursor:zoom-in"
            onerror="if(!this.dataset.tried){this.dataset.tried='1';var fid=(this.src.match(/id=([a-zA-Z0-9_-]+)/)||[])[1];if(fid){this.src='https://lh3.googleusercontent.com/d/'+fid;}}"
            onclick="openLightbox(${jsq(toDirectDriveImageUrl(url))}, ${jsq(caption || "")})">
          ${caption ? `<p class="diagram-caption" style="margin-top:10px;font-size:12.5px;font-weight:700;color:var(--ink)">${esc(caption)}</p>` : ""}
        </div>`;
    }
    if (diagramType) {
      return `
        <div class="diagram-frame" style="margin-top:14px;background:var(--surface);border:1px solid var(--line);border-radius:12px;padding:16px;box-shadow:var(--shadow-sm);overflow-x:auto">
          ${getStage2SvgDiagram(diagramType, proj)}
          ${caption ? `<p class="diagram-caption" style="margin-top:10px;text-align:center;font-size:12.5px;font-weight:700;color:var(--ink,#1e293b)">${esc(caption)}</p>` : ""}
        </div>`;
    }
    if (!url && !rawSrc) return "";
    const fname = String(rawSrc).split("/").pop();
    return `
      <div class="diagram-frame" style="margin-top:14px;background:var(--surface-2,#f8fafc);border:1px dashed var(--line-strong,#cbd5e1);border-radius:12px;padding:18px;text-align:center">
        <div style="font-size:1.4rem;margin-bottom:6px">🖼️</div>
        <strong style="display:block;font-size:.95rem;color:var(--ink)">${esc(caption || "Architecture / Workflow Diagram")}</strong>
        <p class="muted" style="margin-top:4px;font-size:.82rem">Source: <code>${esc(fname)}</code></p>
      </div>`;
  }
  window.renderDiagramBox = renderDiagramBox;

  // Lightbox
  window.openLightbox = function (src, caption) {
    APP.lightboxZoom = 1;
    const lb = document.getElementById("diagram-lightbox");
    const img = document.getElementById("lightbox-img");
    const cap = document.getElementById("lightbox-caption");
    if (!lb || !img) return;
    img.src = toDirectDriveImageUrl(src);
    img.onerror = function() { if (!this.dataset.tried) { this.dataset.tried = '1'; var fid = (this.src.match(/id=([a-zA-Z0-9_-]+)/) || [])[1]; if (fid) this.src = 'https://lh3.googleusercontent.com/d/' + fid; } };
    img.style.transform = "scale(1)";
    if (cap) cap.textContent = caption || "";
    lb.classList.add("open");
  };
  window.closeLightbox = function () {
    const lb = document.getElementById("diagram-lightbox");
    if (lb) lb.classList.remove("open");
  };
  window.zoomLightbox = function (delta) {
    APP.lightboxZoom = delta === 0 ? 1 : Math.min(2.6, Math.max(0.6, APP.lightboxZoom + delta));
    const img = document.getElementById("lightbox-img");
    if (img) img.style.transform = "scale(" + APP.lightboxZoom + ")";
  };

  function findProjectByTeamOrId(projects, target) {
    if (!projects || !projects.length) return null;
    if (!target) return projects[0];
    const t = String(target).trim().toLowerCase();
    const digits = t.replace(/\D/g, "");

    // 1. Exact match on project_id, owner_id, or team_id
    let hit = projects.find(p =>
      String(p.project_id || "").toLowerCase() === t ||
      String(p.owner_id || "").toLowerCase() === t ||
      (p.team && String(p.team.team_id || "").toLowerCase() === t)
    );
    if (hit) return hit;

    // 2. Normalized match (without hyphens or spaces)
    const normT = t.replace(/[^a-z0-9]/g, "");
    hit = projects.find(p => {
      const normP = String(p.project_id || "").toLowerCase().replace(/[^a-z0-9]/g, "");
      const normO = String(p.owner_id || "").toLowerCase().replace(/[^a-z0-9]/g, "");
      return normP === normT || normO === normT || normP.endsWith(normT) || normO.endsWith(normT);
    });
    if (hit) return hit;

    // 3. Digit match (e.g. "03" or "3" matches "PROJ-A03" or "A-03")
    if (digits) {
      hit = projects.find(p => {
        const pDigits = String(p.project_id || "").replace(/\D/g, "");
        const oDigits = String(p.owner_id || "").replace(/\D/g, "");
        return (pDigits && parseInt(pDigits, 10) === parseInt(digits, 10)) ||
               (oDigits && parseInt(oDigits, 10) === parseInt(digits, 10));
      });
      if (hit) return hit;
    }

    return null;
  }
  window.findProjectByTeamOrId = findProjectByTeamOrId;

  function getUrlParams() {
    try {
      const server = window.SERVER_ROUTE || {};
      const search = window.location.search || "";
      const hash = window.location.hash || "";
      const params = new URLSearchParams(search);
      if (hash.includes("?")) {
        const hashQuery = hash.split("?")[1];
        const hashParams = new URLSearchParams(hashQuery);
        hashParams.forEach((val, key) => params.set(key, val));
      }
      return {
        page: server.page || params.get("page") || params.get("view") || (hash ? hash.replace(/^#\/?/, "").split("?")[0] : ""),
        team: server.team || params.get("team") || params.get("project") || "03",
        stage: server.stage || params.get("stage") || "0",
        usn: server.usn || params.get("usn") || "",
        facultyId: server.facultyId || params.get("facultyId") || params.get("fid") || "",
        theme: server.theme || params.get("theme") || ""
      };
    } catch (e) {
      return {
        page: (window.SERVER_ROUTE && window.SERVER_ROUTE.page) || "",
        team: (window.SERVER_ROUTE && window.SERVER_ROUTE.team) || "03",
        stage: "0"
      };
    }
  }

  window.INITIAL_ROUTE = getUrlParams();

  function applyInitialRoute() {
    let r = window.INITIAL_ROUTE || {};
    if (window._targetPage) r.page = window._targetPage;
    if (window._targetTeam) r.team = window._targetTeam;

    let hasExplicitUrlPage = false;
    // Check URL hash if present (#/portfolio?team=03, #/mentor, etc.)
    if (window.location.hash) {
      const raw = window.location.hash.replace(/^#\/?/, "").trim();
      const parts = raw.split("?");
      if (parts[0]) {
        r.page = parts[0];
        hasExplicitUrlPage = true;
      }
      if (parts[1]) {
        try {
          const qParams = new URLSearchParams(parts[1]);
          if (qParams.get("team")) r.team = qParams.get("team");
          if (qParams.get("project")) r.project = qParams.get("project");
        } catch (e) {}
      }
    }
    try {
      const searchParams = new URLSearchParams(window.location.search || "");
      if (searchParams.get("page") || searchParams.get("view") || window._targetPage) {
        hasExplicitUrlPage = true;
      }
    } catch (e) {}

    if (r.usn && (!APP.session || APP.role === "Guest")) {
      APP.selectedStudentUsn = String(r.usn).toUpperCase().trim();
    }
    if (r.facultyId && (!APP.session || APP.role === "Guest")) {
      APP.selectedFacultyId = String(r.facultyId);
    }
    if (r.theme) {
      APP.activeThemeId = Number(r.theme) || 0;
    }
    if (r.team || r.project) {
      const hit = findProjectByTeamOrId(getProjects(), r.team || r.project);
      if (hit) APP.selectedProjectId = hit.project_id;
    }

    if (r.page) {
      const pMap = {
        department: "department", hod: "department",
        student: "portfolio", journey: "journey",
        faculty: "faculty-dashboard", review: "review",
        portfolio: "portfolio", project: "portfolio",
        mentor: "mentor",
        admin: "admin", allocation: "allocation",
        overview: "overview",
        home: "department"
      };
      const targetPage = pMap[r.page] || r.page;
      if (APP.authenticated && APP.session) {
        if (hasExplicitUrlPage && canAccessPage(targetPage)) {
          APP.page = targetPage;
        } else if (!canAccessPage(APP.page)) {
          const allowed = ROLE_PAGES[APP.role] || ["portfolio"];
          APP.page = (APP.session.landingPage && canAccessPage(APP.session.landingPage))
            ? APP.session.landingPage
            : allowed[0];
        }
      } else {
        if (canAccessPage(targetPage)) {
          APP.page = targetPage;
        } else {
          APP.page = "portfolio";
        }
      }
    } else {
      if (!canAccessPage(APP.page)) {
        const allowed = ROLE_PAGES[APP.role] || ROLE_PAGES.Guest || ["portfolio"];
        APP.page = (APP.session && APP.session.landingPage && canAccessPage(APP.session.landingPage))
          ? APP.session.landingPage
          : allowed[0];
      }
    }
  }

  // Live hash routing for browser Back/Forward navigation
  // Native Google Apps Script Web App URL parameter listener
  if (typeof google !== "undefined" && google.script && google.script.url && google.script.url.getLocation) {
    google.script.url.getLocation(function(loc) {
      if (loc && loc.parameter) {
        let changed = false;
        if (loc.parameter.page && APP.page !== loc.parameter.page) {
          const pMap = {
            department: "department", hod: "department",
            portfolio: "portfolio", project: "portfolio",
            mentor: "mentor", review: "review",
            faculty: "faculty-dashboard", student: "portfolio", journey: "journey",
            admin: "admin", overview: "overview"
          };
          const target = pMap[String(loc.parameter.page).toLowerCase()] || loc.parameter.page;
          if (canAccessPage(target)) {
            APP.page = target;
            changed = true;
          }
        }
        if (loc.parameter.team) {
          const hit = findProjectByTeamOrId(getProjects(), loc.parameter.team);
          if (hit && APP.selectedProjectId !== hit.project_id) {
            APP.selectedProjectId = hit.project_id;
            changed = true;
          }
        }
        if (changed) renderApp();
      }
    });
  }

  window.addEventListener("hashchange", function () {
    const raw = window.location.hash.replace(/^#\/?/, "").trim();
    if (!raw) return;
    const parts = raw.split("?");
    const pName = parts[0] ? parts[0].toLowerCase() : "department";
    if (parts[1]) {
      try {
        const qParams = new URLSearchParams(parts[1]);
        const t = qParams.get("team") || qParams.get("project");
        if (t) {
          const hit = getProjects().find(p =>
            String(p.project_id).toLowerCase() === t.toLowerCase() ||
            (p.team && String(p.team.team_id).toLowerCase() === t.toLowerCase()) ||
            (p.owner_id && String(p.owner_id).toLowerCase() === t.toLowerCase())
          );
          if (hit) APP.selectedProjectId = hit.project_id;
        }
      } catch (e) {}
    }
    if (pName && APP.page !== pName) {
      APP.page = pName;
      renderApp();
    }
  });

  async function refreshAll(silent) {
    setBusy(true, "Syncing live Google Sheets data...");
    try {
      const [boot, ov] = await Promise.all([
        callServer("getAppBootstrap", { sandbox: Boolean(window.IS_SANDBOX_MODE || (window.location && (window.location.search.includes("sandbox=1") || window.location.search.includes("mentor=open") || window.location.search.includes("test=1") || window.location.href.includes("AKfycbxLuuxueSFY2ZJBuxraMMKEbxm_t0KkTVIG9VJbiZ6mNySBKjAlLcK1FqHU__KtS49m")))) }).catch(err => {
          console.warn("Bootstrap call notice:", err);
          return null;
        }),
        callServer("getDepartmentOverview").catch(err => {
          console.warn("Overview call notice:", err);
          return null;
        })
      ]);
      if (boot) {
        APP.bootstrap = boot;
        const isSandboxDetected = Boolean(boot.isSandbox || window.IS_SANDBOX_MODE || (window.location && (window.location.search.includes("sandbox=1") || window.location.search.includes("mentor=open") || window.location.search.includes("test=1") || window.location.href.includes("AKfycbxLuuxueSFY2ZJBuxraMMKEbxm_t0KkTVIG9VJbiZ6mNySBKjAlLcK1FqHU__KtS49m"))));
        if (isSandboxDetected) APP.isSandbox = true;
        if (boot.featureFlags) {
          APP.featureFlags = {
            aiMentorEnabled: (APP.isSandbox || isSandboxDetected) ? true : Boolean(boot.featureFlags.aiMentorEnabled),
            registerProjectEnabled: Boolean(boot.featureFlags.registerProjectEnabled),
            stageLocks: boot.featureFlags.stageLocks || null, // HOD's per-stage open/lock (was dropped, so the defaults always showed)
            stage3Real: Boolean(boot.featureFlags.stage3Real), stage3Mock: Boolean(boot.featureFlags.stage3Mock),
            divisionLocks: boot.featureFlags.divisionLocks || {}
          };
        }
      }
      if (ov) {
        APP.overview = ov;
        const list = ov.projects || [];
        if (list.length) {
          APP.overview.projects = list;
          COHORT_SEED_PROJECTS = list;
        }
        if (ov.spreadsheet_url && APP.bootstrap) {
          APP.bootstrap.spreadsheetUrl = ov.spreadsheet_url;
          APP.bootstrap.masterSheetUrl = ov.spreadsheet_url;
        }
      }

      if (!APP.selectedStudentUsn && boot && boot.studentsList && boot.studentsList.length) {
        const t3 = boot.studentsList.find(s => String(s.usn).includes("01FE24BCI029"));
        APP.selectedStudentUsn = t3 ? t3.usn : boot.studentsList[0].usn;
      }
      if (!APP.selectedFacultyId && boot && boot.facultyList && boot.facultyList.length) {
        APP.selectedFacultyId = boot.facultyList[0].faculty_id;
      }
      if (!APP.selectedProjectId && ov && ov.projects && ov.projects.length) {
        if (APP.role === "Student" || APP.role === "Team Lead") {
          const scoped = getProjectsForRole();
          if (scoped.length) APP.selectedProjectId = scoped[0].project_id;
        } else if (APP.role === "Faculty") {
          const scoped = getProjectsForRole();
          if (scoped.length) APP.selectedProjectId = scoped[0].project_id;
        } else {
          const a03 = ov.projects.find(p => p.team && p.team.team_id === "A-03");
          APP.selectedProjectId = a03 ? a03.project_id : ov.projects[0].project_id;
        }
      }
      await syncPortfoliosForSelection();
      if (!silent) applyInitialRoute();
      if (APP.authenticated && !canAccessPage(APP.page)) {
        const allowed = ROLE_PAGES[APP.role] || ["portfolio"];
        APP.page = (APP.session && APP.session.landingPage && canAccessPage(APP.session.landingPage)) 
          ? APP.session.landingPage 
          : allowed[0];
      }
    } catch (e) {
      console.warn("Sync warning:", e.message);
    } finally {
      setBusy(false);
      renderApp();
    }
  }
  window.refreshAll = window._realRefreshAll = refreshAll;


  
  const INSTITUTIONAL_USERS = [
    {
      id: "usr_hod_01",
      identifier: "emp_hod_01",
      email: "hod.cseai@kletech.ac.in",
      displayName: "Dr. Narayan D G",
      role: "HOD",
      department: "Department of CSE(AI)",
      landingPage: "hod-dashboard"
    },
    {
      id: "usr_fac_01",
      identifier: "emp_fac_01",
      email: "amitk@kletech.ac.in",
      displayName: "Mr. Amit Kachavimath",
      role: "Faculty",
      facultyId: "FAC-01",
      department: "Department of CSE(AI)",
      landingPage: "faculty-dashboard"
    },
    {
      id: "usr_fac_02",
      identifier: "emp_fac_02",
      email: "jyothi.patil@kletech.ac.in",
      altEmail: "jyothi.patil@kletech.ac.in",
      displayName: "Ms. Jyothi Patil",
      role: "Faculty",
      facultyId: "FAC-02",
      department: "Department of CSE(AI)",
      landingPage: "faculty-dashboard"
    },
    {
      id: "usr_stu_01",
      identifier: "01FE24BCI028",
      email: "vedant.k@kletech.ac.in",
      displayName: "Vedant Khot",
      role: "Student",
      teamId: "A-03",
      usn: "01FE24BCI028",
      department: "Department of CSE(AI)",
      landingPage: "portfolio"
    },
    {
      id: "usr_stu_02",
      identifier: "01FE24BCI044",
      email: "bhoomi.b@kletech.ac.in",
      displayName: "Bhoomi Bankapur",
      role: "Student",
      teamId: "A-01",
      usn: "01FE24BCI044",
      department: "Department of CSE(AI)",
      landingPage: "portfolio"
    },
    {
      id: "usr_stu_03",
      identifier: "01FE24BCI029",
      email: "nupur.b@kletech.ac.in",
      displayName: "Nupur Bagave",
      role: "Team Lead",
      member_role: "Team Lead",
      teamId: "A-03",
      usn: "01FE24BCI029",
      department: "Department of CSE(AI)",
      landingPage: "portfolio"
    }
  ];


  function showAuthenticatedShell_(isAuthenticated) {
    const loginEl = document.getElementById("login-screen");
    const shellEl = document.getElementById("app-shell");
    if (isAuthenticated) {
      try { document.documentElement.classList.remove("pg-unauthenticated"); } catch (e) {}
      if (loginEl) {
        loginEl.style.display = "none";
        // Signed in: drop the form (and the typed password) so the next sign-out starts empty.
        loginEl.innerHTML = "";
        loginEl.dataset.renderedFor = "";
      }
      if (shellEl) shellEl.style.display = "";
    } else {
      try { document.documentElement.classList.add("pg-unauthenticated"); } catch (e) {}
      if (shellEl) shellEl.style.display = "none";
      if (loginEl) loginEl.style.display = "flex";
    }
  }

  function renderLoginScreen() {
    const loginEl = document.getElementById("login-screen");
    if (!loginEl) return;

    const role = APP.loginRole || "Student";

    // renderApp() redraws this screen 2–3 times while the app is still loading (browser code,
    // team list, first sync). A redraw replaced the form and wiped what the user had typed, so
    // redraw only when the role or the error message changes, and keep the typed ID on an error.
    const signature = role + "|" + (APP.loginError || "");
    const idInput = document.getElementById("login-identifier");
    if (idInput && loginEl.dataset.renderedFor === signature) return;
    const keepId = idInput && String(loginEl.dataset.renderedFor || "").split("|")[0] === role ? idInput.value : "";

    // SIGN IN SCREEN (Matching exact clean card style, no dark hero column)
    let idLabel = "University Seat Number (USN)";
    let idPlaceholder = "Enter USN";
    let idDefault = "";

    if (role === "Faculty") {
      idLabel = "College Email or Faculty ID";
      idPlaceholder = "Enter Faculty Email or ID";
      idDefault = "";
    } else if (role === "HOD") {
      idLabel = "Official HOD Email";
      idPlaceholder = "Enter Official HOD Email";
      idDefault = "";
    }

    loginEl.innerHTML = `
      <div class="login-shell" style="max-width:480px;margin:32px auto;background:var(--surface,#ffffff);border:1px solid var(--line,#e2e8f0);border-radius:18px;box-shadow:0 16px 40px -8px rgba(15,23,42,0.1);padding:28px 30px">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:16px">
          <div>
            <div style="font-size:12.5px;font-weight:800;color:var(--brand,#2563eb);letter-spacing:.01em;margin-bottom:4px">CSE(AI) Mini Project Portfolio Management</div>
            <h2 style="margin:0;font-size:1.45rem;font-weight:800;color:var(--ink,#0f172a)">Sign In to Workspace</h2>
          </div>
        </div>

        <div style="display:grid;grid-template-columns:repeat(3, 1fr);gap:8px;margin-bottom:20px">
          <button type="button" class="btn ${role === 'Student' ? 'login-role-btn-active' : 'login-role-btn-inactive'}" style="${role === 'Student' ? 'background:var(--blue-light,#dbeafe);color:var(--blue,#1d4ed8);border:1.5px solid #bfdbfe;font-weight:700' : 'background:var(--surface,#ffffff);color:var(--ink,#2563eb);border:1.5px solid var(--line,#2563eb);font-weight:700'};padding:8px 10px;border-radius:8px;font-size:12px;justify-content:center" onclick="setLoginRole('Student')">Student</button>
          <button type="button" class="btn ${role === 'Faculty' ? 'login-role-btn-active' : 'login-role-btn-inactive'}" style="${role === 'Faculty' ? 'background:var(--blue-light,#dbeafe);color:var(--blue,#1d4ed8);border:1.5px solid #bfdbfe;font-weight:700' : 'background:var(--surface,#ffffff);color:var(--ink,#2563eb);border:1.5px solid var(--line,#2563eb);font-weight:700'};padding:8px 10px;border-radius:8px;font-size:12px;justify-content:center" onclick="setLoginRole('Faculty')">Faculty</button>
          <button type="button" class="btn ${role === 'HOD' ? 'login-role-btn-active' : 'login-role-btn-inactive'}" style="${role === 'HOD' ? 'background:var(--blue-light,#dbeafe);color:var(--blue,#1d4ed8);border:1.5px solid #bfdbfe;font-weight:700' : 'background:var(--surface,#ffffff);color:var(--ink,#2563eb);border:1.5px solid var(--line,#2563eb);font-weight:700'};padding:8px 10px;border-radius:8px;font-size:12px;justify-content:center" onclick="setLoginRole('HOD')">HOD</button>
        </div>

        ${APP.loginError ? `<div class="login-error-banner" style="background:#fee2e2;border:1px solid #ef4444;color:#991b1b;padding:10px 14px;border-radius:8px;font-size:13px;font-weight:600;margin-bottom:14px">${esc(APP.loginError)}</div>` : ""}

        <form onsubmit="event.preventDefault();submitLoginForm()" style="display:flex;flex-direction:column;gap:14px">
          <div class="field">
            <label for="login-identifier" style="font-weight:700;font-size:13px;color:var(--ink,#0f172a);margin-bottom:6px;display:block">${idLabel}</label>
            <input id="login-identifier" type="text" placeholder="${idPlaceholder}" value="${esc(idDefault)}" style="width:100%;box-sizing:border-box;padding:10px 12px;border:1.5px solid var(--line,#cbd5e1);border-radius:8px;font-size:14px;background:var(--surface,#ffffff);color:var(--ink,#0f172a)">
          </div>

          <div class="field">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
              <label for="login-passcode" style="font-weight:700;font-size:13px;color:var(--ink,#0f172a);display:block;margin:0">Password</label>
              ${role === 'Faculty' || role === 'HOD' ? '' : `<button type="button" onclick="openChangePasswordModal()" style="background:none;border:none;padding:0;font-size:12.5px;color:#2563eb;font-weight:700;cursor:pointer">Change Password?</button>`}
            </div>
            <input id="login-passcode" type="password" placeholder="Enter password" value="" style="width:100%;box-sizing:border-box;padding:10px 12px;border:1.5px solid var(--line,#cbd5e1);border-radius:8px;font-size:14px;background:var(--surface,#ffffff);color:var(--ink,#0f172a)">
          </div>

          <div style="margin-top:6px">
            <button type="submit" id="login-submit-btn" class="btn" style="width:100%;justify-content:center;padding:12px;background:#2563eb;color:#ffffff;border:none;font-weight:800;border-radius:8px;font-size:14px;cursor:pointer">Sign In as ${esc(role)} →</button>
          </div>


        </form>
      </div>`;
    loginEl.dataset.renderedFor = signature;
    if (keepId) {
      const fresh = document.getElementById("login-identifier");
      if (fresh) fresh.value = keepId;
    }
  }

  window.setLoginRole = function (role) {
    APP.loginRole = role;
    APP.loginError = "";
    renderLoginScreen();
    const pwEl = document.getElementById("login-passcode");
    if (pwEl) pwEl.value = "";
  };

  window.quickFillLogin = function (role, identifier, passcode) {
    APP.loginRole = role;
    APP.loginError = "";
    const idEl = document.getElementById("login-identifier");
    const pwEl = document.getElementById("login-passcode");
    if (idEl) idEl.value = identifier;
    if (pwEl && passcode) pwEl.value = passcode;


    // Immediately log in!
    window.submitLoginForm();
  };

  function activateSession(sess) {
    APP.authenticated = true;
    APP.session = sess;
    APP.loginError = "";
    APP.role = sess.role || "Guest";
    if (sess.member_role && String(sess.member_role).toLowerCase().indexOf("lead") !== -1) {
      APP.role = "Team Lead";
    }
    if (sess.usn) {
      APP.selectedStudentUsn = sess.usn;
      const hit = getProjects().find(p => (p.members || []).some(m => String(m.usn).toUpperCase() === String(sess.usn).toUpperCase()));
      if (hit) APP.selectedProjectId = hit.project_id;
    }
    if (sess.teamId) {
      const hit = getProjects().find(p => (p.team && String(p.team.team_id).toUpperCase() === String(sess.teamId).toUpperCase()) || (p.owner_id && String(p.owner_id).toUpperCase() === String(sess.teamId).toUpperCase()));
      if (hit) APP.selectedProjectId = hit.project_id;
    }
    setTimeout(() => { if (window.prefetchMentorStatus_) window.prefetchMentorStatus_(); }, 0); // card states load while the student is still on the dashboard
    const fid = sess.faculty_id || sess.facultyId;
    if (fid) {
      APP.selectedFacultyId = fid;
      const hit = getProjects().find(p => p.faculty && (String(p.faculty.faculty_id) === String(sess.facultyId) || String(p.faculty.email).toLowerCase() === String(sess.email || '').toLowerCase()));
      if (hit) APP.selectedProjectId = hit.project_id;
    }
    APP.page = sess.landingPage || (ROLE_PAGES[APP.role] ? ROLE_PAGES[APP.role][0] : "portfolio");

    try {
      SafeStorage.setItem("pg_auth_session", JSON.stringify(sess));
    } catch (e) {}
    if (typeof updateSidebarUserProfile === "function") {
      updateSidebarUserProfile();
    }
    showAuthenticatedShell_(true);
    renderApp();
    // Signed in after a logout in this tab: the cleared data is loaded again for this user.
    if (!APP.bootstrap) setTimeout(() => { refreshAll(true).catch(() => {}); }, 0);
  }

  async function submitLoginForm() {
    return window.submitLoginForm();
  }
  window.submitLoginForm = async function () {
    const btn = document.getElementById("login-submit-btn");
    const identifier = (document.getElementById("login-identifier")?.value || "").trim();
    const passcode = (document.getElementById("login-passcode")?.value || "").trim();
    const role = APP.loginRole || "Student";
    APP.loginError = "";

    if (!identifier) {
      APP.loginError = APP.loginRole === "Faculty" || APP.loginRole === "HOD" ? "Please enter your email." : "Please enter your USN.";
      renderLoginScreen();
      return;
    }

    if (btn) { btn.disabled = true; btn.textContent = "Authenticating..."; }

    // Credentials are verified only on the server, which issues the session token.
    try {
      const res = await callServer("authenticateUser", {
        role: role,
        identifier: identifier,
        passcode: passcode
      });
      const sess = res && (res.session || res.user);
      if (res && res.success && sess) {
        toast("Welcome, " + (sess.displayName || sess.name) + " (" + sess.role + ")");
        activateSession(sess);
      } else {
        throw new Error((res && res.message) || "No account found for \"" + identifier + "\" as " + role + ".");
      }
    } catch (e) {
      APP.loginError = e.message;
      renderLoginScreen();
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = "Sign In as " + role + " →"; }
    }
  };

  window.loginAsGuest = function () {
    activateSession({
      role: "Guest",
      isGuest: true,
      displayName: "Guest Visitor",
      teamId: "",
      landingPage: "portfolio"
    });
    toast("Viewing portfolio showcase in read-only Guest mode.");
  };

  // Logout clears what this browser kept for the last user: stored data and the pages' loaded data, so the next
  // person on this computer starts clean. Kept: a running viva's unsent answers and its "left the test" mark
  // (pg_viva_*), so logging out neither loses answers nor clears a proctoring warning.
  function clearAppCache_() {
    [window.localStorage, window.sessionStorage].forEach(store => {
      try {
        const keys = [];
        for (let i = 0; i < store.length; i++) keys.push(store.key(i));
        keys.forEach(k => { if (k && k.indexOf("pg_viva_") !== 0) store.removeItem(k); });
      } catch (e) {}
    });
    try { if (window.caches && caches.keys) caches.keys().then(ks => ks.forEach(k => caches.delete(k))); } catch (e) {}
    Object.keys(ASSESSMENT_RESULTS_STATE).forEach(k => { delete ASSESSMENT_RESULTS_STATE[k]; });
    Object.assign(ASSESSMENT_RESULTS_STATE, { loading: false, loaded: false, data: null, filterStage: "all", filterDivision: "all",
      filterPersona: "all", filterStatus: "all", searchQuery: "", selectedResult: null });
    try { Object.assign(STAGE_TRACKING_STATE, { loading: false, loaded: false, data: null, filterTheme: "all", filterFaculty: "all", filterStatus: "all", searchQuery: "" }); } catch (e) {}
    resetMentorForProjectChange_();
    const rs = window.RAG_STATE;
    if (rs) Object.assign(rs, { geminiKey: "", codingStatus: null, coding: null, activePersona: null });
    APP.bootstrap = null;
    APP.selectedProjectId = null;
  }
  window.clearAppCache_ = clearAppCache_;

  window.logoutUser = function () {
    clearAppCache_();
    APP.hodProjectId = null;
    APP.authenticated = false;
    APP.session = null;
    APP.mentorSplitOpen = false;
    APP.loginError = "";
    APP.role = "Guest";
    APP.loginRole = "Student";
    APP.isProjectorMode = false;
    try {
      SafeStorage.removeItem("pg_auth_session");
      window.localStorage.clear(); // signing out leaves nothing on a shared lab machine (unsent answers included)
    } catch (e) {}
    if (typeof updateSidebarUserProfile === "function") {
      updateSidebarUserProfile();
    }
    showAuthenticatedShell_(false);
    renderLoginScreen();
    try {
      window.scrollTo(0, 0);
    } catch (e) {}
    toast("Signed out. Sign in again to continue.");
  };
  window._realLogoutUser = window.logoutUser;
  window.logout = window.logoutUser;
  window._realLogout = window.logoutUser;

  const PORTFOLIO_NAV_TREE = [
    {
      stage: 0,
      title: 'Stage 0: Problem Definition & Scope',
      stageElId: 'stage-0',
      items: [
        { id: 'sec-problem', label: '1. Problem Statement' },
        { id: 'sec-objectives', label: '2. Project Objectives' },
        { id: 'sec-courses', label: '3. Foundation Course Integration' },
        { id: 'sec-workflow-concept', label: '4. Conceptual Workflow' },
        { id: 'sec-scope', label: '5. Project Scope (In-Scope & Out-Of-Scope)' },
        { id: 'sec-feasibility', label: '6. Feasibility & Constraints' }
      ]
    },
    {
      stage: 1,
      title: 'Stage 1: Requirement Analysis',
      stageElId: 'stage-1',
      items: [
        { id: 'sec-fr', label: '1. Functional Requirements' },
        { id: 'sec-nfr', label: '2. Non-Functional Requirements' },
        { id: 'sec-usecase', label: '3. Use Cases' },
        { id: 'sec-acceptance', label: '4. Acceptance Criteria' }
      ]
    },
    {
      stage: 2,
      title: 'Stage 2: System Design',
      stageElId: 'stage-2',
      items: [
        { id: 'sec-arch', label: '1. Architecture' },
        { id: 'sec-data-design', label: '2. Data Design' },
        { id: 'sec-algo-design', label: '3. Algorithm Design' },
        { id: 'sec-sec-design', label: '4. Security Design' }
      ]
    },
    {
      stage: 3,
      title: 'Stage 3: Implementation & Integration',
      stageElId: 'stage-3',
      items: [
        { id: 'sec-impl', label: '1. Implementation' },
        { id: 'sec-modules', label: '2. Modules & Repository' }
      ]
    },
    {
      stage: 4,
      title: 'Stage 4: Testing & Validations',
      stageElId: 'stage-4',
      items: [
        { id: 'sec-testing', label: '1. Test Strategy' },
        { id: 'sec-results', label: '2. Metrics & Evaluation' }
      ]
    }
  ];

  function renderSidebar() {
    const nav = document.getElementById("sidebar-nav");
    const identityBox = document.getElementById("sidebar-identity");
    if (!nav) return;

    const allowed = ROLE_PAGES[APP.role] || ["portfolio", "journey", "mentor", "overview"];
    const canEditPortfolio = (APP.role !== "HOD" && (APP.session ? APP.session.role !== "HOD" : true) && (APP.role === "Student" || APP.role === "Team Lead" || APP.role === "Faculty" || (APP.session && (APP.session.role === "Student" || APP.session.role === "Team Lead" || APP.session.role === "Faculty"))));
    const isPortfolioPage = APP.page === "portfolio";
    const hodNeedsProject = isHodRole_() && !APP.hodProjectId;
    const isPortfolioOpen = isPortfolioPage && (APP.portfolioNavOpen !== false) && !hodNeedsProject;

    nav.innerHTML = allowed.map(pid => {
      const m = NAV_META[pid] || { label: pid, icon: "grid" };
      const isPrivileged = APP.role === "Faculty" || APP.role === "HOD" || (APP.session && (APP.session.role === "Faculty" || APP.session.role === "HOD"));
      const isMentorOpen = Boolean(APP.isSandbox || (APP.featureFlags && APP.featureFlags.aiMentorEnabled));
      const hodMentorWaiting = pid === "mentor" && hodNeedsProject;
      const isLocked = ((pid === "mentor" && !isMentorOpen) || (pid === "assessment-results" && !isMentorOpen && !isPrivileged)) ||
                       (pid === "register" && !APP.featureFlags.registerProjectEnabled && APP.role !== "HOD") || hodMentorWaiting;
      const active = APP.page === pid ? "active" : "";
      const isPortfolio = pid === "portfolio";

      let subnavHtml = "";
      if (isPortfolio && isPortfolioOpen) {
        const activeStageNum = Number(APP.activePortfolioStage !== undefined ? APP.activePortfolioStage : 0);
        const activeSubsection = APP.activePortfolioSubsection || "";

        subnavHtml = `
          <div class="subnav" style="margin-left:6px;padding-left:8px;border-left:1.5px solid rgba(255,255,255,0.12);margin-top:4px;margin-bottom:8px;display:flex;flex-direction:column;gap:3px">
            ${PORTFOLIO_NAV_TREE.map(group => {
              const isStageActive = isPortfolioPage && activeStageNum === group.stage;
              const isGroupExpanded = isStageActive && (!APP.collapsedStages || !APP.collapsedStages[group.stage]);

              return `
                <div class="stage-nav-group" style="margin-bottom:3px;width:100%">
                  <button type="button" class="stage-row-btn ${isStageActive ? 'active-stage' : ''}" onclick="window.jumpToPortfolioSection('${group.stageElId}', ${group.stage})" style="display:flex;align-items:center;justify-content:space-between;width:100%;gap:8px;border-radius:8px;padding:7px 10px;cursor:pointer;border:${isStageActive ? '1px solid rgba(96,165,250,0.45)' : '1px solid transparent'};background:${isStageActive ? 'rgba(37,99,235,0.28)' : 'transparent'};color:${isStageActive ? '#ffffff' : 'rgba(255,255,255,0.78)'};transition:all 0.15s ease;box-sizing:border-box;" title="${esc(group.title)}">
                    <span style="display:flex;align-items:center;gap:8px;min-width:0;flex:1;overflow:hidden">
                      <span style="font-size:10px;color:${isStageActive ? '#60a5fa' : 'rgba(255,255,255,0.45)'};flex-shrink:0">${isStageActive ? '●' : '○'}</span>
                      <span class="stage-title-text" style="font-size:13.5px;font-weight:${isStageActive ? '700' : '600'};color:inherit;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;line-height:1.3">${esc(group.title)}</span>
                    </span>
                    <span style="font-size:11px;color:rgba(255,255,255,0.55);flex-shrink:0;margin-left:4px">${isGroupExpanded ? '▾' : '▸'}</span>
                  </button>
                  ${isGroupExpanded ? `
                    <div class="stage-subtopics-list" style="margin-left:14px;padding-left:10px;border-left:1.5px solid rgba(96,165,250,0.3);margin-top:4px;margin-bottom:6px;display:flex;flex-direction:column;gap:2px">
                      ${group.items.map(it => {
                        const isCurrent = activeSubsection === it.id;
                        return `
                          <button type="button" class="stage-subtopic-btn ${isCurrent ? 'selected' : ''}" onclick="window.jumpToPortfolioSection('${it.id}', ${group.stage})" style="display:flex;align-items:center;gap:7px;text-align:left;font-size:12px;padding:5px 8px;border-radius:5px;color:${isCurrent ? '#93c5fd' : 'rgba(255,255,255,0.7)'};background:${isCurrent ? 'rgba(37,99,235,0.22)' : 'transparent'};border:none;cursor:pointer;width:100%;transition:all 0.12s ease;box-sizing:border-box" title="${esc(it.label)}">
                            <span style="font-size:8px;color:${isCurrent ? '#60a5fa' : 'rgba(255,255,255,0.35)'};flex-shrink:0">•</span>
                            <span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;flex:1">${esc(it.label)}</span>
                          </button>
                        `;
                      }).join("")}
                    </div>
                  ` : ""}
                </div>
              `;
            }).join("")}
            ${canEditPortfolio ? `<button type="button" class="btn primary" onclick="openPortfolioEditor(APP.activePortfolioStage || 0)" style="width:100%;margin-top:8px;padding:7px 10px;font-size:12px;font-weight:700;justify-content:center;gap:6px;border-radius:6px;cursor:pointer;background:#2563eb;color:#fff">✏️ Edit / Insert Data</button>` : ""}
          </div>
        `;
      }

      return `
        <div class="nav-item-wrap">
          <button class="navbtn ${active} ${isLocked ? 'navbtn-locked' : ''}" data-tip="${esc(m.label)}${hodMentorWaiting ? ' (open a project from Themes first)' : (isLocked ? ' (Locked by HOD)' : '')}" onclick="${isPortfolio ? 'handlePortfolioNavClick()' : "switchPage('" + pid + "')" }">
            ${ICONS[m.icon] || ""}
            <span class="navbtn-label">${esc(m.label)}</span>
            ${isLocked ? `<span class="nav-lock-badge" title="${hodMentorWaiting ? 'Open a project from Themes first' : 'Locked by HOD'}">🔒</span>` : ''}
            ${isPortfolio ? `<span class="navbtn-chevron">${isPortfolioOpen ? '▾' : '▸'}</span>` : ''}
          </button>
          ${subnavHtml}
        </div>`;
    }).join("");

    if (identityBox) {
      identityBox.innerHTML = "";
      identityBox.style.display = "none";
    }
    updateSidebarUserProfile();
  }

  window.openPortfolioEditor = function (stageNum) {
    if (APP.role === "HOD" || (APP.session && APP.session.role === "HOD")) {
      toast("HOD has view-only access to portfolios.", true);
      return;
    }
    if (stageNum !== undefined) {
      APP.activeJourneyStage = Number(stageNum);
      APP.activePortfolioStage = Number(stageNum);
    }
    switchPage("journey");
  };

  window.toggleDepartmentFeature = async function (featureKey) {
    if (APP.role !== "HOD" && (APP.session ? APP.session.role !== "HOD" : true)) {
      toast("Only the Head of Department (HOD) can modify department feature access.", true);
      return;
    }
    const currentVal = featureKey === "aiMentor" ? Boolean(APP.featureFlags.aiMentorEnabled) : Boolean(APP.featureFlags.registerProjectEnabled);
    const newVal = !currentVal;
    const label = featureKey === "aiMentor" ? "AI Mentor Studio" : "Project Registration";
    setBusy(true, "Updating department feature access for " + label + "...");
    try {
      const res = await callServer("updateDepartmentFeatureFlag", { feature: featureKey, enabled: newVal });
      if (res && res.success) {
        APP.featureFlags.aiMentorEnabled = Boolean(res.aiMentorEnabled);
        APP.featureFlags.registerProjectEnabled = Boolean(res.registerProjectEnabled);
        toast(newVal ? (label + " is now OPEN to the department cohort.") : (label + " is now LOCKED by HOD."));
      } else {
        toast((res && res.message) || "Failed to update feature access.", true);
      }
    } catch (err) {
      toast("Error updating feature gate: " + (err.message || err), true);
    } finally {
      setBusy(false);
      renderApp();
    }
  };


  // HOD (Test Locks page): one lock for all divisions (div "") or one division's own value.
  // key: "stage_<n>", "stage3Real" or "stage3Mock".
  function lockValue_(key, div) {
    const f = APP.featureFlags || {}, own = div && (f.divisionLocks || {})[div];
    if (own && own[key] !== undefined) return own[key] === true;
    if (key === "stage3Real" || key === "stage3Mock") return Boolean(f[key]);
    const n = key.slice(6);
    return ((f.stageLocks || {})[n]) !== false && (f.stageLocks ? true : Number(n) < 3);
  }
  const LOCK_NAMES_ = { stage3Real: "Stage 3 real GitHub test", stage3Mock: "Stage 3 mock test" };
  window.toggleTestLock = async function (key, div) {
    if (!isHodRole_()) { toast("Only the HOD can change this.", true); return; }
    const on = lockValue_(key, div), label = (LOCK_NAMES_[key] || "Stage " + key.slice(6)) + (div ? " for Division " + div : " for all divisions");
    if (!div && !window.confirm((label + " → " + (on ? "LOCKED" : "OPEN") + ".\n\nThis replaces every division's own setting for it."))) return;
    setBusy(true, (on ? "Locking " : "Opening ") + label + "…");
    try {
      const res = await callServer("updateDepartmentFeatureFlag", { feature: key.indexOf("stage_") === 0 ? "stageLock_" + key.slice(6) : key, enabled: !on, division: div || "" });
      if (res) Object.assign(APP.featureFlags, { stageLocks: res.stageLocks, stage3Real: res.stage3Real, stage3Mock: res.stage3Mock, divisionLocks: res.divisionLocks || {} });
      toast(label + " is now " + (on ? "LOCKED." : "OPEN."));
    } catch (err) {
      toast("Could not change " + label + ": " + (err.message || err), true);
    } finally {
      setBusy(false);
      renderApp();
    }
  };

  function renderTestLocksPage() {
    const divOf = id => String(id || "").toUpperCase().replace(/^(PROJ|TEAM)[-_\s]?/, "").charAt(0);
    const divs = Array.from(new Set(getProjects().map(p => divOf((p.team && p.team.team_id) || p.owner_id || p.teamId)).filter(d => /^[A-Z]$/.test(d)).concat(Object.keys((APP.featureFlags || {}).divisionLocks || {})))).sort();
    const keys = [0, 1, 2, 3, 4].map(n => ["stage_" + n, "Stage " + n]).concat([["stage3Real", "Stage 3 real test"], ["stage3Mock", "Stage 3 mock test"]]);
    const cell = (key, div) => {
      const on = lockValue_(key, div), own = div && ((APP.featureFlags.divisionLocks || {})[div] || {})[key] !== undefined;
      return `<td style="padding:8px;text-align:center"><button type="button" onclick="window.toggleTestLock('${key}','${div}')" aria-pressed="${on}" title="${on ? "Open: click to lock" : "Locked: click to open"}${div && !own ? " (same as all divisions)" : ""}" style="min-width:92px;border-radius:999px;padding:6px 12px;font-size:12.5px;font-weight:700;cursor:pointer;border:1.5px ${div && !own ? "dashed" : "solid"} ${on ? "#16a34a" : "#dc2626"};background:${on ? "#dcfce7" : "#fee2e2"};color:${on ? "#15803d" : "#b91c1c"}">${on ? "🔓 Open" : "🔒 Locked"}</button></td>`;
    };
    const row = (div, name) => `<tr style="border-top:1px solid #e2e8f0${div ? "" : ";background:#f8fafc"}"><th scope="row" style="padding:8px 12px;text-align:left;white-space:nowrap;font-weight:800;color:#0b1f3a">${esc(name)}</th>${keys.map(k => cell(k[0], div)).join("")}</tr>`;
    return `<div style="max-width:1100px;margin:0 auto;padding:8px 4px">
      <h2 style="margin:0 0 6px;font-size:22px;font-weight:800;color:#0b1f3a">Test Locks</h2>
      <p style="margin:0 0 16px;color:#64748b;font-size:13.5px">Click to open or lock. <b>All divisions</b> sets the value for everyone and clears each division's own. A division's button changes only that division. Dashed = same as all divisions. The Stage 3 tests also need Stage 3 open. A test already started can still be finished.</p>
      <div style="overflow:auto;background:#fff;border:1px solid #e2e8f0;border-radius:16px">
        <table style="border-collapse:collapse;width:100%;font-size:13.5px">
          <thead><tr><th scope="col" style="padding:10px 12px;text-align:left">Division</th>${keys.map(k => `<th scope="col" style="padding:10px 8px;font-weight:800;color:#334155">${k[1]}</th>`).join("")}</tr></thead>
          <tbody>${row("", "All divisions")}${divs.map(d => row(d, "Division " + d)).join("")}</tbody>
        </table>
      </div>
    </div>`;
  }

  function updateSidebarUserProfile() {
    const profileAvatar = document.getElementById("sidebar-profile-avatar-el");
    const profileName = document.getElementById("sidebar-profile-name-el");
    const profileSub = document.getElementById("sidebar-profile-sub-el");
    if (!profileAvatar || !profileName || !profileSub) return;

    if (!APP.authenticated || !APP.session) {
      profileAvatar.textContent = "U";
      profileName.textContent = "User Profile";
      profileSub.textContent = "CSE(AI)";
      return;
    }

    const sess = APP.session || {};
    const role = APP.role || sess.role || "User";
    let name = sess.displayName || sess.full_name || sess.name;
    if (!name) {
      if (role === "HOD") name = "Dr. Narayan D G";
      else if (role === "Faculty") name = "Faculty Guide";
      else name = sess.usn || sess.identifier || "Student User";
    }

    const initials = name.split(/[\s._-]+/).map(w => w[0]).filter(Boolean).slice(0, 2).join("").toUpperCase() || "U";
    profileAvatar.textContent = initials;
    profileName.textContent = name;

    let subText = role;
    if (role === "Student" || role === "Team Lead") {
      subText = sess.usn || sess.login_id || sess.identifier || role;
    } else if (role === "Faculty") {
      subText = sess.faculty_id || sess.facultyId || "Faculty";
    } else if (role === "HOD") {
      subText = "Head of Department";
    }
    profileSub.textContent = subText;
  }
  window.updateSidebarUserProfile = updateSidebarUserProfile;
  updateSidebarUserProfile();

  window.renderSidebar = renderSidebar;
  window.handlePortfolioNavClick = function () {
    if (APP.page !== "portfolio") {
      APP.portfolioNavOpen = true;
      switchPage("portfolio");
    } else {
      APP.portfolioNavOpen = (APP.portfolioNavOpen === undefined) ? false : !APP.portfolioNavOpen;
      renderSidebar();
    }
  };

  window.jumpToPortfolioSection = function (elId, stage) {
    const s = Number(stage !== undefined ? stage : 0);
    APP.activePortfolioStage = s;
    APP.activePortfolioSubsection = elId;
    APP.portfolioNavOpen = true;

    // Single-stage accordion: ensure active stage is expanded
    if (!APP.collapsedStages) APP.collapsedStages = {};
    APP.collapsedStages[s] = false;

    if (APP.page !== "portfolio") {
      APP.page = "portfolio";
      renderApp();
    } else {
      if (typeof window.switchPortfolioStage === "function") {
        window.switchPortfolioStage(s);
      } else {
        renderApp();
      }
      renderSidebar();
    }

    setTimeout(() => {
      const el = document.getElementById(elId);
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "start" });
        el.classList.add("rag-target-pulse");
        setTimeout(() => el.classList.remove("rag-target-pulse"), 2200);
      }
    }, 120);
  };

  window.switchPage = function (page) {
    if (!page) return;
    // During a running quiz only Team Portfolio (and the way back to the quiz) can be opened.
    if (window.isVivaTestInProgress_ && window.isVivaTestInProgress_() && page !== "portfolio" && page !== "mentor") {
      toast("During the quiz you can open only Team Portfolio. Submit your quiz to open other pages.", true);
      return;
    }
    if (window.innerWidth <= 820) {
      var sh = document.getElementById("app-shell");
      if (sh) sh.classList.remove("sidebar-mobile-open");
      document.documentElement.classList.remove("sidebar-mobile-open");
    }
    page = String(page).trim();
    if (page === "department" && APP.role === "HOD") page = "hod-dashboard";
    if (page === "overview" && APP.role === "HOD") page = "hod-dashboard";
    if (page === "hod-dashboard" && APP.role === "HOD") page = "hod-dashboard";
    if (!canAccessPage(page)) {
      toast("You do not have access to that page.", true);
      const fallback = (ROLE_PAGES[APP.role] || ["overview"])[0];
      APP.page = fallback;
      renderApp();
      return;
    }
    if (window.isHodRole_ && window.isHodRole_() && page !== "portfolio" && page !== "mentor" && APP.hodProjectId) {
      // A new visit to Team Portfolio starts from the Themes chooser again.
      APP.hodProjectId = null;
      if (typeof window.resetMentorForProjectChange_ === "function") window.resetMentorForProjectChange_();
    }
    APP.page = page;
    if (page === "assessment-results") {
      ASSESSMENT_RESULTS_STATE.loaded = false;
    }
    if (page === "stage-history") HISTORY_STATE.data = null; // fresh on every visit
    if (page === "github-test") { // fresh data on every visit
      ASSESSMENT_RESULTS_STATE.coding = null;
      ASSESSMENT_RESULTS_STATE.repoQ = null;
    }
    if (page === "portfolio") {
      APP.portfolioNavOpen = true;
      setTimeout(refreshCurrentPortfolio_, 0);
    } else {
      APP.portfolioNavOpen = false;
      APP.mentorSplitOpen = false;
    }
    renderApp();
    try { window.scrollTo({ top: 0, behavior: "smooth" }); } catch (e) {}
  };

  // AI Mentor keeps per-project state; clear it when the HOD switches to another project.
  function resetMentorForProjectChange_() {
    const st = window.RAG_STATE;
    if (!st) return;
    st.sessionActive = false;
    st.currentAllocation = null;
    st.assessment = { mcqs: [], descriptives: [] };
    st.currentStep = "mcq";
  }
  window.resetMentorForProjectChange_ = resetMentorForProjectChange_;

  window.openMentorSplit = function(id) { window.openTeamMentor(id); };
  window.openTeamMentor = function(teamIdOrProjId) {
    const target = String(teamIdOrProjId).trim().toUpperCase();
    const hit = getProjects().find(p =>
      String(p.project_id).toUpperCase() === target ||
      (p.team && String(p.team.team_id).toUpperCase() === target) ||
      (p.owner_id && String(p.owner_id).toUpperCase() === target)
    );
    if (hit) APP.selectedProjectId = hit.project_id;
    if (isHodRole_()) {
      // HOD reaches AI Mentor only from an opened portfolio, and always for that project.
      if (!APP.hodProjectId) {
        APP.page = "mentor";
        renderApp();
        return;
      }
      if (hit && hit.project_id !== APP.hodProjectId) {
        resetMentorForProjectChange_();
        APP.hodProjectId = hit.project_id;
      }
    }
    APP.page = "mentor";
    renderApp();
    try { window.scrollTo({ top: 0, behavior: "smooth" }); } catch (e) {}
  };

  window.openTeamPortfolio = function (projectIdOrTeamId) {
    const target = String(projectIdOrTeamId).trim().toUpperCase();
    const pool = (APP.role === "Student" || APP.role === "Team Lead") ? getProjectsForRole() : getProjects();
    const hit = pool.find(p =>
      String(p.project_id).toUpperCase() === target ||
      (p.team && String(p.team.team_id).toUpperCase() === target) ||
      (p.owner_id && String(p.owner_id).toUpperCase() === target)
    );
    if (!hit && (APP.role === "Student" || APP.role === "Team Lead")) {
      toast("You can only open your own team portfolio.", true);
      return;
    }
    if (hit) APP.selectedProjectId = hit.project_id;
    if (hit && isHodRole_()) {
      if (APP.hodProjectId !== hit.project_id) resetMentorForProjectChange_();
      APP.hodProjectId = hit.project_id;
    }
    APP.page = "portfolio";
    APP.portfolioNavOpen = true;
    APP.activePortfolioStage = 0;
    renderApp();
    setTimeout(refreshCurrentPortfolio_, 0);
    try { window.scrollTo({ top: 0, behavior: "smooth" }); } catch (e) {}
  };

  function renderTopbar() {
    const rightEl = document.getElementById("topbar-right-actions");
    if (!rightEl) return;

    const sess = APP.session || {};
    const role = APP.role || sess.role || "Guest";
    let identityLabel = "";
    let iconSvg = "";

    if (role === "HOD") {
      identityLabel = "HOD: Dr. Narayan D G";
      iconSvg = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><line x1="15" y1="8" x2="17" y2="8"/><line x1="15" y1="12" x2="17" y2="12"/><line x1="7" y1="16" x2="17" y2="16"/></svg>`;
    } else if (role === "Faculty") {
      const facName = sess.displayName || sess.name || "Faculty Guide";
      identityLabel = "Faculty: " + facName;
      iconSvg = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>`;
    } else if (role === "Student" || role === "Team Lead") {
      const stuName = sess.displayName || sess.full_name || sess.name || sess.usn || sess.identifier || "Student User";
      const proj = getCurrentProject();
      const tid = (proj && proj.team && proj.team.team_id) || sess.teamId || "A-03";
      identityLabel = "Student: " + stuName + " (" + tid + ")";
      iconSvg = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>`;
    } else {
      identityLabel = "Guest Mode";
      iconSvg = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/></svg>`;
    }

    const isDark = APP.themeMode === "dark";
    const themeIconSvg = isDark
      ? '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="color:#fbbf24;flex-shrink:0"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>'
      : '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="color:var(--ink);flex-shrink:0"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>';
    const themeTitle = isDark ? "Switch to Light Mode" : "Switch to Dark Mode";

    if (!sess.role || document.documentElement.classList.contains("pg-unauthenticated")) {
      rightEl.innerHTML = `
      `;
      return;
    }

    rightEl.innerHTML = `
      ${APP.isSandbox ? `<div class="topbar-sandbox-pill" title="AI Mentor Testing Sandbox (Unlocked)" style="display:inline-flex;align-items:center;gap:6px;padding:5px 12px;background:rgba(245,158,11,0.14);border:1.5px solid #f59e0b;border-radius:20px;font-size:12px;font-weight:800;color:#d97706;white-space:nowrap;box-shadow:0 1px 2px rgba(245,158,11,0.1)"><span>🧪</span><span>AI Mentor Sandbox</span></div>` : ""}
      <button type="button" class="topbar-signout-btn" onclick="logout()" style="display:inline-flex;align-items:center;gap:6px;padding:6px 14px;border:1.5px solid #2563eb;border-radius:8px;font-size:13px;font-weight:700;color:var(--blue);background:var(--surface);cursor:pointer;white-space:nowrap;transition:all 0.15s ease">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>
        <span>Sign Out</span>
      </button>
    `;
  }
  // ==================== VIEWS ====================

  // ---------- Shared helpers for the Faculty and HOD dashboards ----------
  function dashNormTeam(id) {
    return String(id || "").toUpperCase().replace(/^(PROJ|TEAM)[-_\s]?/, "").replace(/[^A-Z0-9]/g, "");
  }
  function dashTeamId(p) {
    return (p && p.team && p.team.team_id) || (p && p.owner_id) || "";
  }
  function dashPrettyName(n) {
    return String(n || "").replace(/^\s*(Mr|Ms|Mrs|Dr|Prof)\.(?=\S)/i, "$1. ").trim();
  }
  function dashNormName(n) {
    return String(n || "").toLowerCase().replace(/^\s*(mr|ms|mrs|dr|prof)(\.\s*|\s+)/, "").replace(/[^a-z]/g, "");
  }

  // Viva results for the dashboards (loads them once; null while loading).
  function dashResults() {
    const st = ASSESSMENT_RESULTS_STATE;
    if (!st.loaded && !st.loading && Date.now() - (st.lastAutoLoad || 0) > 30000) {
      st.lastAutoLoad = Date.now();
      setTimeout(window.refreshAssessmentResults, 10);
    }
    return st.loaded && st.data ? (st.data.results || []) : null;
  }

  function dashSummary(rows) {
    if (!rows) return null;
    const done = rows.filter(r => r.isCompleted === true || r.status === "Completed");
    const avg = done.length ? Math.round(done.reduce((s, r) => s + Number(r.percentage || 0), 0) / done.length) : null;
    let flagged = 0;
    rows.forEach(r => { flagged += Number(r.flaggedCount || 0); });
    return {
      tests: rows.length,
      completed: done.length,
      avg: avg,
      students: new Set(rows.map(r => r.studentUsn)).size,
      flagged: flagged
    };
  }

  function dashTile(label, value, sub, color) {
    return `
      <div style="background:var(--surface,#fff);border:1px solid var(--line,#e2e8f0);border-radius:12px;padding:16px 18px">
        <div style="font-size:12.5px;color:#64748b;font-weight:700">${esc(label)}</div>
        <div style="font-size:1.7rem;font-weight:800;color:${color || "var(--ink,#0f172a)"};margin-top:2px">${value}</div>
        ${sub ? `<div style="font-size:12px;color:#94a3b8;margin-top:2px">${sub}</div>` : ""}
      </div>`;
  }

  // Five small stage chips: green = approved, amber = waiting for review, red = needs changes,
  // blue = in progress, grey = not started.
  function dashStageChips(p) {
    const colors = { green: ["#dcfce7", "#166534"], amber: ["#fef3c7", "#92400e"], red: ["#fee2e2", "#991b1b"], blue: ["#dbeafe", "#1e40af"], gray: ["#f1f5f9", "#94a3b8"] };
    return [0, 1, 2, 3, 4].map(n => {
      const status = getStageObj(p, n).status || "";
      const c = colors[statusTagClass(status)] || colors.gray;
      return `<span title="Stage ${n}: ${esc(status)}" style="display:inline-block;min-width:26px;text-align:center;padding:2px 6px;margin-right:3px;border-radius:6px;font-size:11.5px;font-weight:800;background:${c[0]};color:${c[1]}">S${n}</span>`;
    }).join("");
  }

  const DASH_STAGE_LEGEND = `
    <div style="display:flex;gap:14px;flex-wrap:wrap;font-size:12px;color:#64748b;margin-top:10px">
      <span><b style="color:#166534">■</b> Approved</span>
      <span><b style="color:#92400e">■</b> Waiting for review</span>
      <span><b style="color:#991b1b">■</b> Needs changes</span>
      <span><b style="color:#1e40af">■</b> In progress</span>
      <span><b style="color:#94a3b8">■</b> Not started</span>
    </div>`;

  function dashVivaCell(rows) {
    if (!rows) return `<span class="muted">Loading…</span>`;
    if (!rows.length) return `<span class="muted">No tests yet</span>`;
    const s = dashSummary(rows);
    return `<b>${s.completed}</b> of ${s.tests} completed${s.avg !== null ? ` · avg <b>${s.avg}%</b>` : ""}`;
  }

  window.openResultsFor = function (query) {
    ASSESSMENT_RESULTS_STATE.teamFilter = null;
    ASSESSMENT_RESULTS_STATE.filterStage = "all";
    ASSESSMENT_RESULTS_STATE.filterDivision = "all";
    ASSESSMENT_RESULTS_STATE.filterPersona = "all";
    ASSESSMENT_RESULTS_STATE.filterStatus = "all";
    ASSESSMENT_RESULTS_STATE.searchQuery = String(query || "").trim().toLowerCase();
    switchPage("assessment-results");
  };

  // Results of one guide's students: filter by that guide's team list.
  window.openResultsForGuide = function (label, teamKeys) {
    window.openResultsFor("");
    ASSESSMENT_RESULTS_STATE.teamFilter = { label: String(label || ""), teams: (teamKeys || []).map(dashNormTeam) };
    renderApp();
  };

  window.clearResultsTeamFilter = function () {
    ASSESSMENT_RESULTS_STATE.teamFilter = null;
    renderApp();
  };

  // ---------- Faculty dashboard ----------
  function renderFacultyDashboard() {
    const sess = APP.session || {};
    const facName = sess.displayName || sess.name || "Faculty Guide";
    const teams = getProjectsForRole();
    const teamKeys = new Set(teams.map(p => dashNormTeam(dashTeamId(p))));
    const allRows = dashResults();
    const myRows = allRows ? allRows.filter(r => teamKeys.has(dashNormTeam(r.teamId))) : null;
    const sum = dashSummary(myRows);
    const studentCount = teams.reduce((n, p) => n + (p.members || []).length, 0);

    const waiting = [];
    teams.forEach(p => [0, 1, 2, 3, 4].forEach(n => {
      if (/submitted/i.test(getStageObj(p, n).status || "")) waiting.push({ p: p, n: n });
    }));

    const attention = [];
    waiting.forEach(w => attention.push(`
      <li style="display:flex;justify-content:space-between;align-items:center;gap:10px;padding:10px 0;border-bottom:1px solid var(--line,#e2e8f0)">
        <span>📝 <b>Team ${esc(dashTeamId(w.p))}</b> submitted <b>Stage ${w.n}</b>. It is waiting for your review.</span>
        <button class="btn secondary" style="padding:6px 12px;font-size:12.5px" onclick="openTeamPortfolio(${jsq(w.p.project_id)})">Review</button>
      </li>`));
    if (sum && sum.flagged) attention.push(`
      <li style="display:flex;justify-content:space-between;align-items:center;gap:10px;padding:10px 0;border-bottom:1px solid var(--line,#e2e8f0)">
        <span>⚠️ <b>${sum.flagged}</b> descriptive answer(s) should be checked (same answer reused, or marked without AI).</span>
        <button class="btn secondary" style="padding:6px 12px;font-size:12.5px" onclick="openResultsFor('')">Check results</button>
      </li>`);

    return `
      <div class="card" style="margin-bottom:16px;padding:20px 24px;border-radius:12px">
        <h1 style="margin:0;font-size:1.45rem;font-weight:800;color:var(--ink,#0f172a)">Welcome, ${esc(facName)}</h1>
        <p class="muted" style="margin:4px 0 0">Your teams, their progress and their AI viva results in one place.</p>
      </div>

      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px;margin-bottom:16px">
        ${dashTile("My teams", teams.length)}
        ${dashTile("My students", studentCount)}
        ${dashTile("Viva tests completed", sum ? sum.completed : "…", sum ? `of ${sum.tests} started` : "loading")}
        ${dashTile("Average viva score", sum && sum.avg !== null ? sum.avg + "%" : "–", "completed tests only", "#2563eb")}
      </div>

      <div class="card" style="margin-bottom:16px;padding:18px 24px;border-radius:12px">
        <h3 style="margin:0 0 6px;font-size:1.05rem;font-weight:800">Needs your attention</h3>
        ${attention.length
          ? `<ul style="list-style:none;margin:0;padding:0">${attention.join("")}</ul>`
          : `<p class="muted" style="margin:6px 0 0">✓ Nothing needs your attention right now.</p>`}
      </div>

      <div class="card" style="padding:18px 24px;border-radius:12px">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:12px">
          <h3 style="margin:0;font-size:1.05rem;font-weight:800">My teams</h3>
          <button class="btn secondary" style="padding:6px 14px;font-size:12.5px" onclick="openResultsFor('')">All my students' results →</button>
        </div>
        ${teams.length === 0 ? `<p class="muted">No teams are assigned to you yet. Please contact the HOD.</p>` : `
          <div class="tablewrap" style="overflow-x:auto">
            <table style="width:100%;border-collapse:collapse;font-size:13.5px">
              <thead>
                <tr style="text-align:left;color:#64748b;font-size:12px;border-bottom:1.5px solid var(--line,#e2e8f0)">
                  <th style="padding:8px 10px">Team</th>
                  <th style="padding:8px 10px">Project</th>
                  <th style="padding:8px 10px">Stages</th>
                  <th style="padding:8px 10px">AI viva</th>
                  <th style="padding:8px 10px;text-align:right">Open</th>
                </tr>
              </thead>
              <tbody>
                ${teams.map(p => {
                  const tid = dashTeamId(p);
                  const rows = myRows ? myRows.filter(r => dashNormTeam(r.teamId) === dashNormTeam(tid)) : null;
                  return `
                    <tr style="border-bottom:1px solid var(--line,#e2e8f0)">
                      <td style="padding:10px;font-weight:800;color:#2563eb;white-space:nowrap">${esc(tid)}</td>
                      <td style="padding:10px">
                        <div style="font-weight:700">${esc(p.project_title || "")}</div>
                        <div class="muted" style="font-size:12px">${(p.members || []).length} students</div>
                      </td>
                      <td style="padding:10px;white-space:nowrap">${dashStageChips(p)}</td>
                      <td style="padding:10px">${dashVivaCell(rows)}</td>
                      <td style="padding:10px;text-align:right;white-space:nowrap">
                        <button class="btn secondary" style="padding:6px 12px;font-size:12.5px" onclick="openTeamPortfolio(${jsq(p.project_id)})">Portfolio</button>
                        <button class="btn primary" style="padding:6px 12px;font-size:12.5px" onclick="openTeamAssessmentResults(${jsq(tid)})">Results &amp; marks</button>
                      </td>
                    </tr>`;
                }).join("")}
              </tbody>
            </table>
          </div>
          ${DASH_STAGE_LEGEND}
          <p class="muted" style="font-size:12.5px;margin:12px 0 0">
            To view a student's answers or change a descriptive mark: <b>Results &amp; marks</b> → <b>Inspect</b> on the student → <b>Edit mark</b>.
          </p>
        `}
      </div>`;
  }

  window.openTeamAssessmentResults = function(teamId) {
    ASSESSMENT_RESULTS_STATE.teamFilter = null;
    APP.selectedProjectId = teamId;
    ASSESSMENT_RESULTS_STATE.filterStage = "all";
    ASSESSMENT_RESULTS_STATE.filterDivision = "all";
    ASSESSMENT_RESULTS_STATE.filterPersona = "all";
    ASSESSMENT_RESULTS_STATE.filterStatus = "all";
    ASSESSMENT_RESULTS_STATE.searchQuery = String(teamId || "").trim().toLowerCase();
    switchPage("assessment-results");
  };

  // ---------- HOD dashboard ----------
  function renderHodDashboard() {
    const projects = getProjects();
    const rows = dashResults();
    const sum = dashSummary(rows);
    const studentCount = projects.reduce((n, p) => n + (p.members || []).length, 0);
    const flags = APP.featureFlags || {};

    let waitingReviews = 0;
    projects.forEach(p => [0, 1, 2, 3, 4].forEach(n => {
      if (/submitted/i.test(getStageObj(p, n).status || "")) waitingReviews++;
    }));

    // Group teams by guide
    const guides = {};
    projects.forEach(p => {
      const f = p.faculty || {};
      const name = f.full_name || f.name || "Unassigned";
      const key = dashNormName(name) || "unassigned";
      const g = guides[key] || (guides[key] = { name: name, teams: [], students: 0 });
      g.teams.push(dashNormTeam(dashTeamId(p)));
      g.students += (p.members || []).length;
    });
    const guideList = Object.keys(guides).map(k => guides[k]).sort((a, b) => a.name.localeCompare(b.name));

    const themeCounts = {};
    projects.forEach(p => { const t = getProjectThemeId(p); themeCounts[t] = (themeCounts[t] || 0) + 1; });

    const toggleRow = (iconBg, iconColor, iconSvg, title, isOn, onText, offText, key, isLast) => `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:14px;padding:14px 0;${isLast ? "" : "border-bottom:1px solid #e2e8f0;"}">
        <div style="display:flex;align-items:center;gap:14px;min-width:0">
          <div style="width:42px;height:42px;border-radius:11px;background:${iconBg};color:${iconColor};display:flex;align-items:center;justify-content:center;flex-shrink:0">
            ${iconSvg}
          </div>
          <div style="min-width:0">
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
              <span style="font-weight:800;font-size:14.5px;color:#0b1f3a">${title}</span>
              <span style="font-size:11px;font-weight:800;padding:2px 10px;border-radius:999px;letter-spacing:0.3px;background:${isOn ? "#dcfce7" : "#fee2e2"};color:${isOn ? "#15803d" : "#dc2626"}">${isOn ? "OPEN" : "CLOSED"}</span>
            </div>
            <div style="font-size:12.5px;color:#64748b;margin-top:3px">${isOn ? onText : offText}</div>
          </div>
        </div>
        <button type="button" onclick="window.toggleDepartmentFeature('${key}')" style="border-radius:999px;padding:7px 22px;font-size:13px;font-weight:700;cursor:pointer;white-space:nowrap;transition:all 0.15s ease;${isOn ? "background:#ffffff;color:#0f172a;border:1.5px solid #cbd5e1" : "background:#2563eb;color:#ffffff;border:1.5px solid #2563eb"}">${isOn ? "Close" : "Open"}</button>
      </div>`;

    const kpiCard = (iconBg, iconColor, iconSvg, label, value) => `
      <div style="background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;padding:18px 22px;display:flex;align-items:center;gap:16px;box-shadow:0 2px 10px rgba(15,23,42,0.035)">
        <div style="width:50px;height:50px;border-radius:50%;background:${iconBg};color:${iconColor};display:flex;align-items:center;justify-content:center;flex-shrink:0">
          ${iconSvg}
        </div>
        <div>
          <div style="font-size:13px;font-weight:600;color:#64748b;margin-bottom:2px">${label}</div>
          <div style="font-size:28px;font-weight:800;color:#0b1f3a;line-height:1.1">${value}</div>
        </div>
      </div>`;

    const deptIcon = '<svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2L2 7v2h20V7L12 2zm-7 9v7H3v2h18v-2h-2v-7h-3v7h-2.5v-7h-3v7H8v-7H5z"/></svg>';
    const teamsIcon = '<svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><path d="M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5c-1.66 0-3 1.34-3 3s1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5C6.34 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z"/></svg>';
    const capIcon = '<svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><path d="M12 3L1 9l11 6 9-4.91V17h2V9L12 3zm-7 9.18V16l7 3.82L19 16v-3.82l-7 3.82-7-3.82z"/></svg>';
    const docIcon = '<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="M14 2H6c-1.1 0-2 .9-2 2v16c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V8l-6-6zm2 16H8v-2h8v2zm0-4H8v-2h8v2zm-3-5V3.5L18.5 9H13z"/></svg>';
    const linkIcon = '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="#2563eb" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>';
    const shieldIcon = '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="#2563eb" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="M12 2v20c-4.5-2.2-8-6-8-10V5l8-3z" fill="#2563eb" stroke="none"/></svg>';
    const sparkleIcon = '<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M11 2l2.2 6.8L20 11l-6.8 2.2L11 20l-2.2-6.8L2 11l6.8-2.2L11 2zm8.5 13l1.1 3.4L24 19.5l-3.4 1.1L19.5 24l-1.1-3.4L15 19.5l3.4-1.1L19.5 15z"/></svg>';
    const editDocIcon = '<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h7.5l-1.3-3H8v-2h5.2l4.8-4.8V8l-4-6zm-1 7V3.5L17.5 8H13zm8.7 5.3l-1-1a1 1 0 0 0-1.4 0l-1 1 2.4 2.4 1-1a1 1 0 0 0 0-1.4zM13 19.6V22h2.4l6.2-6.2-2.4-2.4L13 19.6z"/></svg>';
    const chevIcon = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#475569" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>';

    return `
      <div style="background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;padding:20px 24px;margin-bottom:18px;display:flex;align-items:center;gap:18px;box-shadow:0 2px 10px rgba(15,23,42,0.035)">
        <div style="width:46px;height:46px;border-radius:12px;background:#eff6ff;color:#2563eb;display:flex;align-items:center;justify-content:center;flex-shrink:0">
          ${deptIcon}
        </div>
        <div style="width:1px;height:40px;background:#e2e8f0;flex-shrink:0"></div>
        <div>
          <h1 style="margin:0;font-size:22px;font-weight:800;color:#0b1f3a;letter-spacing:-0.015em;line-height:1.25">Department Dashboard</h1>
          <p style="margin:3px 0 0;font-size:13.5px;color:#64748b;font-weight:500">${esc((APP.bootstrap && APP.bootstrap.config && APP.bootstrap.config.department) || "Department of CSE(AI)")} · ${esc((APP.bootstrap && APP.bootstrap.config && APP.bootstrap.config.academicYear) || "2026–27")} · Mini-project overview</p>
        </div>
      </div>

      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:16px;margin-bottom:18px">
        ${kpiCard("#e0edff", "#2563eb", teamsIcon, "Teams", projects.length)}
        ${kpiCard("#f3e8ff", "#7c3aed", capIcon, "Students", studentCount)}
        ${kpiCard("#d1fae5", "#10b981", docIcon, "Faculty guides", guideList.filter(g => g.name !== "Unassigned").length)}
      </div>

      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(340px,1fr));gap:16px;margin-bottom:16px">
        <div style="background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;padding:20px 24px;box-shadow:0 2px 10px rgba(15,23,42,0.035)">
          <div style="display:flex;align-items:center;gap:10px;margin-bottom:14px">
            ${linkIcon}
            <h3 style="margin:0;font-size:16.5px;font-weight:800;color:#0b1f3a">Quick links</h3>
          </div>
          <div style="display:flex;flex-direction:column;gap:10px">
            <button type="button" onclick="switchPage('stage-tracking')" style="display:flex;align-items:center;justify-content:space-between;gap:12px;width:100%;text-align:left;padding:12px 16px;border:1px solid #e2e8f0;border-radius:12px;background:#ffffff;cursor:pointer;box-sizing:border-box">
              <span style="display:flex;align-items:center;gap:14px">
                <span style="width:38px;height:38px;border-radius:10px;background:#eff6ff;color:#2563eb;display:flex;align-items:center;justify-content:center;flex-shrink:0">${docIcon}</span>
                <span style="font-size:14.5px;font-weight:700;color:#0f172a">Stage progress of all teams</span>
              </span>
              ${chevIcon}
            </button>
            <button type="button" onclick="openResultsFor('')" style="display:flex;align-items:center;justify-content:space-between;gap:12px;width:100%;text-align:left;padding:12px 16px;border:1px solid #e2e8f0;border-radius:12px;background:#ffffff;cursor:pointer;box-sizing:border-box">
              <span style="display:flex;align-items:center;gap:14px">
                <span style="width:38px;height:38px;border-radius:10px;background:#eff6ff;color:#2563eb;display:flex;align-items:center;justify-content:center;flex-shrink:0">${capIcon}</span>
                <span style="font-size:14.5px;font-weight:700;color:#0f172a">AI viva results of all students</span>
              </span>
              ${chevIcon}
            </button>
          </div>
        </div>

        <div style="background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;padding:20px 24px;box-shadow:0 2px 10px rgba(15,23,42,0.035)">
          <div style="display:flex;align-items:center;gap:10px;margin-bottom:8px">
            ${shieldIcon}
            <h3 style="margin:0;font-size:16.5px;font-weight:800;color:#0b1f3a">Department controls</h3>
          </div>
          ${toggleRow("#eff6ff", "#2563eb", sparkleIcon, "AI Mentor (viva tests)", Boolean(flags.aiMentorEnabled), "Students can take AI viva tests.", "Students cannot take AI viva tests.", "aiMentor", false)}
          <div style="padding:14px 0;border-bottom:1px solid #e2e8f0;display:flex;align-items:center;justify-content:space-between;gap:12px">
            <div><div style="font-weight:800;font-size:14.5px;color:#0b1f3a">Stage tests</div><div style="font-size:12.5px;color:#64748b;margin-top:3px">Open or lock Stages 0–4 and the Stage 3 GitHub test, per division.</div></div>
            <button type="button" class="btn secondary" onclick="switchPage('test-locks')">🔒 Test Locks</button>
          </div>
          ${toggleRow("#fff1e6", "#f97316", editDocIcon, "Project registration", Boolean(flags.registerProjectEnabled), "Students can register new projects.", "New project registration is closed.", "registerProject", true)}
          ${sum && sum.flagged ? `<p style="margin:10px 0 0;font-size:12.5px;color:#92400e">⚠️ ${sum.flagged} descriptive answer(s) are flagged for checking (reused answer or marked without AI).</p>` : ""}
        </div>
      </div>

      <div style="background:#ffffff;border:1px solid #60a5fa;border-radius:16px;padding:20px 24px;box-shadow:0 2px 10px rgba(15,23,42,0.035)">
        <h3 style="margin:0 0 16px;font-size:18px;font-weight:800;color:#0b1f3a">Project Themes</h3>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:14px">
          ${[1, 2, 3, 4, 5, 6].map(t => `
            <button type="button" onclick="openThemeDetailPage(${t})" style="display:flex;align-items:center;justify-content:space-between;gap:12px;text-align:left;width:100%;box-sizing:border-box;padding:16px 18px;min-height:76px;background:#ffffff;border:1.5px solid #2563eb;border-radius:14px;cursor:pointer;box-shadow:0 2px 6px rgba(37,99,235,0.06);transition:all 0.15s ease" onmouseover="this.style.background='#f8faff';this.style.boxShadow='0 4px 12px rgba(37,99,235,0.12)'" onmouseout="this.style.background='#ffffff';this.style.boxShadow='0 2px 6px rgba(37,99,235,0.06)'">
              <span style="display:flex;align-items:center;gap:14px;min-width:0">
                <span style="width:32px;height:32px;border-radius:50%;border:1.5px solid #cbd5e1;background:#ffffff;color:#0b1f3a;font-size:14px;font-weight:800;display:flex;align-items:center;justify-content:center;flex-shrink:0">${t}</span>
                <span style="font-size:14.5px;font-weight:700;color:#0b1f3a;line-height:1.3">${esc((THEME_INFO[t] || {}).name || ("Theme " + t))}</span>
              </span>
              <span style="padding:4px 12px;border-radius:999px;background:#eff6ff;border:1.5px solid #2563eb;color:#0b1f3a;font-size:12px;font-weight:700;white-space:nowrap;flex-shrink:0">${themeCounts[t] || 0} projects</span>
            </button>`).join("")}
        </div>
      </div>`;
  }

  function renderOverviewPage() {
    const ov = APP.overview || DEFAULT_OVERVIEW;
    if (!APP.overview) APP.overview = DEFAULT_OVERVIEW;
    const st = ov.stats || {};
    const proj = getCurrentProject();
    const recent = (ov.activities || []).slice(0, 8);
    return `
      <div class="hero card" style="padding:22px 24px;margin-bottom:18px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:16px">
        <div>
          <span class="tag blue">${esc(ov.department)} • ${esc(ov.academicYear || "2026-27")}</span>
          <h1 style="margin:8px 0 4px">CSE(AI) Mini Project Portfolio Management</h1>
          <p class="muted" style="margin:0">Google Sites + Apps Script + Google Sheets + Drive • Live 31-Team Cohort Tracking</p>
        </div>
        <div style="display:flex;gap:10px;flex-wrap:wrap">
          <button class="btn primary" onclick="switchPage('department')">Browse 6 Themes (${st.projects || 0} Teams)</button>
          <button class="btn secondary" onclick="switchPage('portfolio')">Open Team Portfolio</button>
          ${proj && APP.role === "Team Lead" ? `<button class="btn secondary" onclick="switchPage('journey')">Edit Design Journey</button>` : ""}
        </div>
      </div>

      <div class="grid four" style="margin-bottom:18px">
        <div class="card stat"><div><div class="muted">Teams / Projects</div><div class="kpi">${st.projects || 0}</div></div></div>
        <div class="card stat"><div><div class="muted">Students Enrolled</div><div class="kpi">${st.students || 0}</div></div></div>
        <div class="card stat"><div><div class="muted">Faculty Mentors</div><div class="kpi">${st.faculty || 0}</div></div></div>
        <div class="card stat"><div><div class="muted">Pending Reviews</div><div class="kpi" style="color:var(--amber,#d97706)">${st.pendingReviews || 0}</div></div></div>
      </div>

      <div class="grid two">
        <div class="card">
          <h3>Active Project Snapshot</h3>
          ${proj ? `
            <p style="font-weight:700;font-size:1.05rem;margin:6px 0">${esc(proj.project_title)}</p>
            <p class="muted" style="margin:0 0 10px">Team <b>${esc(proj.team ? proj.team.team_id : proj.owner_id)}</b> • Mentor: <b>${esc(proj.faculty ? proj.faculty.full_name : "Unassigned")}</b></p>
            <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px">
              ${[0,1,2,3,4].map(n => {
                const s = getStageObj(proj, n);
                return `<span class="tag ${statusTagClass(s.status)}">S${n}: ${esc(s.status)}</span>`;
              }).join("")}
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              <button class="btn primary" onclick="openTeamPortfolio(${jsq(proj.project_id)})">View Portfolio</button>
              <button class="btn secondary" onclick="openMentorSplit(${jsq(proj.project_id)})">${(!APP.isSandbox) ? "🔒 AI Mentor (Locked)" : "Launch AI Mentor Studio"}</button>
            </div>
          ` : '<p class="muted">Select a project from the top bar.</p>'}
        </div>

        <div class="card">
          <h3>Recent Cohort Activity</h3>
          ${recent.length ? `
            <ul style="list-style:none;padding:0;margin:8px 0 0;display:flex;flex-direction:column;gap:8px">
              ${recent.map(a => `<li style="font-size:.86rem;border-bottom:1px solid var(--line);padding-bottom:6px">
                <b>${esc(a.actor)}</b> ${esc(a.action)}
                <span class="muted" style="display:block;font-size:.76rem">${esc(String(a.created_at || "").slice(0, 16).replace("T", " "))}</span>
              </li>`).join("")}
            </ul>` : '<p class="muted">Actions saved to Google Sheets appear here.</p>'}
        </div>
      </div>`;
  }

  window.openThemeDetailPage = function (themeId) {
    if (window.isHodRole_ && window.isHodRole_() && APP.hodProjectId) {
      APP.hodProjectId = null;
      if (typeof window.resetMentorForProjectChange_ === "function") window.resetMentorForProjectChange_();
    }
    APP.activeThemeDetailId = Number(themeId || 1);
    APP.page = "theme-detail";
    renderApp();
    try { window.scrollTo({ top: 0, behavior: "smooth" }); } catch (e) {}
  };

  function renderThemeDetailPage(themeId) {
    const tid = Number(themeId || APP.activeThemeDetailId || 1);
    const tInfo = THEME_INFO[tid] || THEME_INFO[1];
    const allProjects = getProjects();
    const themeProjects = allProjects.filter(p => getProjectThemeId(p) === tid);

    return `
      <div class="theme-page-container" style="font-family:'Segoe UI',system-ui,-apple-system,sans-serif;max-width:1300px;margin:0 auto;padding:10px 0 30px">
        
        <!-- Outer Light Blue Hero Card -->
        <div style="background:#eaf1f8;border-radius:16px;padding:26px 32px 30px;box-shadow:0 1px 4px rgba(15,23,42,0.03)">
          
          <!-- Back Button -->
          <div style="margin-bottom:16px">
            <a href="javascript:void(0)" onclick="switchPage('hod-dashboard')" style="font-size:15px;font-weight:700;color:var(--ink);text-decoration:none;cursor:pointer;display:inline-flex;align-items:center;gap:4px">
              Back
            </a>
          </div>

          <!-- Heading Row with Theme Title and Projects Count -->
          <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;margin-bottom:24px">
            <h1 style="margin:0;font-size:34px;font-weight:800;color:var(--ink);letter-spacing:-0.02em;font-family:'Segoe UI',system-ui,-apple-system,sans-serif">
              Theme ${tid} : ${esc(tInfo.name)}
            </h1>
            <div style="border:1.5px solid #3b82f6;border-radius:9999px;padding:6px 18px;color:var(--ink);font-size:14.5px;font-weight:700;background:var(--surface);white-space:nowrap">
              ${themeProjects.length} projects
            </div>
          </div>

          <!-- Theme Projects Table Card -->
          <div style="border:2px solid #1e3a5f;border-radius:14px;overflow:hidden;background:var(--surface);box-shadow:var(--shadow-sm)">
            <table class="hod-theme-table" style="width:100%;border-collapse:collapse;background:var(--surface);margin:0;table-layout:fixed">
              <thead>
                <tr style="background:#eaf1f8">
                  <th style="width:34%;padding:14px 18px;font-size:13.5px;font-weight:800;color:var(--ink);text-transform:uppercase;letter-spacing:0.5px;border-bottom:1.5px solid var(--line);border-right:1px solid var(--line);text-align:left">
                    PROJECT TITLE
                  </th>
                  <th style="width:20%;padding:14px 18px;font-size:13.5px;font-weight:800;color:var(--ink);text-transform:uppercase;letter-spacing:0.5px;border-bottom:1.5px solid var(--line);border-right:1px solid var(--line);text-align:left">
                    FACULTY MENTOR
                  </th>
                  <th style="width:31%;padding:14px 18px;font-size:13.5px;font-weight:800;color:var(--ink);text-transform:uppercase;letter-spacing:0.5px;border-bottom:1.5px solid var(--line);border-right:1px solid var(--line);text-align:left">
                    TEAM MEMBERS
                  </th>
                  <th style="width:15%;padding:14px 18px;font-size:13.5px;font-weight:800;color:var(--ink);text-transform:uppercase;letter-spacing:0.5px;border-bottom:1.5px solid var(--line);text-align:center">
                    PROJECT PORTFOLIO
                  </th>
                </tr>
              </thead>
              <tbody>
                ${themeProjects.map((p, idx) => {
                  const isLast = idx === themeProjects.length - 1;
                  const rowBorder = isLast ? "" : "border-bottom:1px solid #cbd5e1;";
                  const guideName = p.faculty_guide || (p.faculty && p.faculty.full_name) || "Faculty Mentor";
                  
                  const memList = (p.members || []).map(m => m.full_name || m.name || "").filter(Boolean);
                  let memHtml = "";
                  if (memList.length >= 4) {
                    memHtml = esc(memList[0]) + ", " + esc(memList[1]) + "<br>" + esc(memList[2]) + ", " + esc(memList[3]);
                  } else if (memList.length === 3) {
                    memHtml = esc(memList[0]) + ", " + esc(memList[1]) + "<br>" + esc(memList[2]);
                  } else if (memList.length > 0) {
                    memHtml = memList.map(esc).join(", ");
                  } else {
                    memHtml = "—";
                  }

                  return `
                    <tr style="${rowBorder}">
                      <td style="padding:18px 18px;vertical-align:middle;border-right:1px solid #cbd5e1">
                        <strong style="color:var(--ink);font-size:16px;font-weight:800;line-height:1.45;display:block">
                          ${esc(p.project_title)}
                        </strong>
                      </td>
                      <td style="padding:18px 18px;vertical-align:middle;border-right:1px solid #cbd5e1">
                        <strong style="color:var(--ink);font-size:15.5px;font-weight:800;display:block">
                          ${esc(guideName)}
                        </strong>
                      </td>
                      <td style="padding:18px 18px;vertical-align:middle;border-right:1px solid #cbd5e1">
                        <div style="color:var(--ink);font-size:15px;font-weight:700;line-height:1.55">
                          ${memHtml}
                        </div>
                      </td>
                      <td style="padding:18px 18px;vertical-align:middle;text-align:center">
                        <button type="button" onclick="openTeamPortfolio(${jsq(p.project_id)})" style="background:#ebf2fa;border:1.5px solid #93c5fd;color:#1e40af;border-radius:10px;padding:10px 18px;font-weight:700;font-size:15px;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;width:100%;transition:all 0.2s ease" onmouseover="this.style.background='#dbeafe';this.style.borderColor='#2563eb';this.style.color='#1d4ed8'" onmouseout="this.style.background='#ebf2fa';this.style.borderColor='#93c5fd';this.style.color='#1e40af'">
                          View Portfolio
                        </button>
                      </td>
                    </tr>
                  `;
                }).join("")}
              </tbody>
            </table>
          </div>

        </div>

      </div>
    `;
  }

  function renderHodProjectChooser(forMentor) {
    const themeIcons = {
      1: '<svg width="21" height="21" viewBox="0 0 24 24" fill="currentColor"><ellipse cx="12" cy="5.5" rx="8" ry="3"/><path d="M4 8.2v3.6c0 1.66 3.58 3 8 3s8-1.34 8-3V8.2c-1.72 1.15-4.68 1.8-8 1.8s-6.28-.65-8-1.8z"/><path d="M4 13.8v3.7c0 1.66 3.58 3 8 3s8-1.34 8-3v-3.7c-1.72 1.15-4.68 1.8-8 1.8s-6.28-.65-8-1.8z"/></svg>',
      2: '<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h16"/><rect x="5" y="13" width="3" height="5" fill="currentColor" stroke="none" rx="0.5"/><rect x="10.5" y="10" width="3" height="8" fill="currentColor" stroke="none" rx="0.5"/><rect x="16" y="7" width="3" height="11" fill="currentColor" stroke="none" rx="0.5"/><polyline points="4 10 10 5.5 14 7.5 20 3"/><polyline points="16.5 3 20 3 20 6.5"/></svg>',
      3: '<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="12" rx="2" fill="currentColor" fill-opacity="0.14"/><path d="M2 19h20"/><polyline points="9.5 8 7.5 10 9.5 12"/><polyline points="14.5 8 16.5 10 14.5 12"/><line x1="12.7" y1="7.5" x2="11.3" y2="12.5"/></svg>',
      4: '<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="6.5" x2="6.5" y2="16.5"/><line x1="12" y1="6.5" x2="17.5" y2="16.5"/><line x1="7.5" y1="17" x2="16.5" y2="17"/><circle cx="12" cy="5.5" r="2.5" fill="currentColor" stroke="none"/><circle cx="6" cy="17" r="2.5" fill="currentColor" stroke="none"/><circle cx="18" cy="17" r="2.5" fill="currentColor" stroke="none"/></svg>',
      5: '<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor" fill-opacity="0.15"/><rect x="9.5" y="9.5" width="5" height="5" rx="0.8" fill="currentColor" stroke="none"/><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4"/></svg>',
      6: '<svg width="21" height="21" viewBox="0 0 24 24" fill="currentColor"><path d="M11.6 7.4L9.2 9.8a1.8 1.8 0 0 0 2.5 2.5l2.1-2.1 4.1 4.1-1.3 1.3a1 1 0 0 1-1.4 0l-.5-.5-.9.9.5.5a1 1 0 0 1-1.4 1.4l-.6-.6-.8.8.4.4a1 1 0 0 1-1.4 1.4l-4.2-4.2 1.8-1.8a3.2 3.2 0 0 1-1.1-4.1l3.6-3.6a2.5 2.5 0 0 1 3.5 0l.7.7-2.2 2.2zm7.9 4.2l-3.4-3.4a2.5 2.5 0 0 0-3.5 0l-1.9 1.9a.8.8 0 0 1-1.1-1.1l2.3-2.3 1.4-1.4 5.7 5.7-1.5 1.6zm-15-.2l3.3-3.3L6 6.3 2.5 9.8l2 1.6z"/></svg>'
    };
    const chevSvg = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#0b1f3a" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0"><polyline points="9 18 15 12 9 6"/></svg>';

    return `
      <div style="padding:26px 28px;margin:24px auto;max-width:980px;border:1px solid #e2e8f0;border-radius:18px;background:#ffffff;box-shadow:0 4px 18px rgba(15,23,42,0.06)">
        <h3 style="margin:0 0 6px;color:#0b1f3a;font-size:22px;font-weight:800;letter-spacing:-0.015em">${forMentor ? "Open a project to use AI Mentor" : "Select a project"}</h3>
        <p style="margin:0 0 20px;font-size:13.5px;color:#475569;font-weight:500">
          ${forMentor
            ? "AI Mentor works on one project at a time. Choose a theme, open a project's portfolio, then launch AI Mentor from there."
            : "Choose a theme, then open the project whose portfolio you want to see."}
        </p>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:14px">
          ${[1, 2, 3, 4, 5, 6].map(t => `
            <button type="button" onclick="openThemeDetailPage(${t})" style="display:flex;justify-content:space-between;align-items:center;gap:12px;text-align:left;width:100%;box-sizing:border-box;padding:14px 16px;min-height:74px;border:1px solid #e2e8f0;border-radius:14px;background:#ffffff;cursor:pointer;box-shadow:0 4px 12px rgba(15,23,42,0.07);transition:all 0.16s ease" onmouseover="this.style.transform='translateY(-2px)';this.style.boxShadow='0 8px 20px rgba(37,99,235,0.14)';this.style.borderColor='#bfdbfe'" onmouseout="this.style.transform='none';this.style.boxShadow='0 4px 12px rgba(15,23,42,0.07)';this.style.borderColor='#e2e8f0'">
              <span style="display:flex;align-items:center;gap:14px;min-width:0">
                <span style="width:42px;height:42px;border-radius:11px;background:#e8f0fe;color:#1d4ed8;display:flex;align-items:center;justify-content:center;flex-shrink:0">${themeIcons[t] || ""}</span>
                <span style="font-size:14px;font-weight:700;color:#0b1f3a;line-height:1.3">${t}. ${esc((THEME_INFO[t] || {}).name || "Theme " + t)}</span>
              </span>
              ${chevSvg}
            </button>`).join("")}
        </div>
      </div>`;
  }

  window.renderHodProjectChooser = renderHodProjectChooser;

  function renderPortfolioPage() {
    if (isHodRole_() && !APP.hodProjectId) return renderHodProjectChooser(false);
    const proj = getCurrentProject();
    if (!proj) {
      if (typeof window.ensureCohortSeedLoaded === "function" && (!COHORT_SEED_PROJECTS || !COHORT_SEED_PROJECTS.length)) {
        setTimeout(async () => {
          await window.ensureCohortSeedLoaded();
          if (typeof renderApp === "function") renderApp();
        }, 80);
      }
      return `
        <div class="card" style="padding:48px 24px;text-align:center;margin:32px auto;max-width:680px;border:1.5px solid var(--line,#e2e8f0);border-radius:16px;background:var(--surface,#ffffff)">
          <div style="display:inline-block;width:32px;height:32px;border:3px solid var(--line,#e2e8f0);border-top-color:var(--brand,#2563eb);border-radius:50%;animation:pgSpin 0.8s linear infinite;margin-bottom:14px"></div>
          <h3 style="margin:0 0 6px;color:var(--ink,#0f172a);font-size:1.2rem;font-weight:700">Loading Team Portfolio...</h3>
          <p class="muted" style="margin:0;font-size:13px">Retrieving project deliverables and stage data from database...</p>
        </div>
      `;
    }

    const st0 = getStageObj(proj, 0).fields || {};
    const st1 = getStageObj(proj, 1).fields || {};
    const st2 = getStageObj(proj, 2).fields || {};
    const st3 = getStageObj(proj, 3).fields || {};
    const st4 = getStageObj(proj, 4).fields || {};

    const s0Status = getStageObj(proj, 0).status;
    const s1Status = getStageObj(proj, 1).status;
    const s2Status = getStageObj(proj, 2).status;
    const s3Status = getStageObj(proj, 3).status;
    const s4Status = getStageObj(proj, 4).status;

    const themeId = getProjectThemeId(proj);
    const themeName = THEME_INFO[themeId] ? THEME_INFO[themeId].full : "Engineering System";
    const tid = proj.team ? proj.team.team_id : proj.owner_id;
    const guide = proj.faculty ? proj.faculty.full_name : "Unassigned";

    const objectivesList = Array.isArray(st0.objectives)
      ? st0.objectives
      : String(st0.objectives || proj.objectives || "").split(/\r?\n/).filter(Boolean);

    const problemText = st0.problem || proj.problem_statement || "";
    const canEditPortfolio = (APP.role !== "HOD" && (APP.session ? APP.session.role !== "HOD" : true) && (APP.role === "Student" || APP.role === "Team Lead" || APP.role === "Faculty" || (APP.session && (APP.session.role === "Student" || APP.session.role === "Team Lead" || APP.session.role === "Faculty"))));
    const activeTab = Number(APP.activePortfolioStage || 0);
    const stickyBarHtml = '';
    const pfLoading = window.portfolioLoading_(proj);
    const none = (html) => pfLoading ? window.sectionLoadingHtml_() : html; // empty-section text, or "Loading data…"

    return `
      <div class="portfolio-container">
        ${portfolioLoadBanner(proj)}
        ${stickyBarHtml}

<header class="portfolio-hero-banner">
          <div>
            ${(APP.role === "HOD" || APP.role === "Admin" || (APP.session && (APP.session.role === "HOD" || APP.session.role === "Admin"))) ? `
            <div class="portfolio-breadcrumb-nav">
              <a href="javascript:void(0)" onclick="openThemeDetailPage(${themeId})">Back to Theme ${themeId}</a>
              <span>|</span>
              <a href="javascript:void(0)" onclick="switchPage('hod-dashboard')">Home</a>
            </div>
            ` : ((APP.role === "Faculty" || (APP.session && APP.session.role === "Faculty")) ? `
            <div class="portfolio-breadcrumb-nav">
              <a href="javascript:void(0)" onclick="switchPage('faculty-dashboard')">← Back to My Teams</a>
            </div>
            ` : '')}
            <span class="portfolio-theme-pill">${esc(themeName)}</span>
            <h1 class="portfolio-hero-title">${esc(st0.abstractTitle || proj.project_title)}</h1>
            <div class="portfolio-hero-meta">
              <span>Team: <strong>${esc(tid)}</strong></span>
              <span>Faculty Mentor: <strong>${esc(guide)}</strong></span>
              <span>Academic Year: <strong>2026–27</strong></span>
            </div>
          </div>
          <div class="portfolio-members-grid">
            ${(proj.members || []).map(m => `
              <article class="portfolio-member-card" style="padding:12px 14px">
                <strong style="display:block;font-size:14px;color:var(--ink)">${esc(m.full_name)}</strong>
                <div style="margin-top:4px;font-size:12.5px;color:var(--muted)">
                  <b>USN:</b> ${esc(m.usn)}
                </div>
              </article>`).join("")}
          </div>
        </header>

        <div class="portfolio-layout">
          <main class="portfolio-content">
            <div class="portfolio-stage-tabs" id="portfolio-stage-tabs">
              ${[0,1,2,3,4].map(n => `
                <button type="button" class="portfolio-stage-tab ${activeTab === n ? "active" : ""}"
                  onclick="switchPortfolioStage(${n})">
                  Stage ${n} – ${esc(STAGE_NAMES[n])}
                </button>`).join("")}
            </div>

            <!-- STAGE 0 -->
            <section class="portfolio-section" id="stage-0" style="${activeTab === 0 ? "" : "display:none"}">
              <div class="portfolio-section-title" style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px">
                <h2>Stage 0 – Problem Definition and Scope</h2>
                ${canEditPortfolio ? `<button type="button" class="btn primary" onclick="openPortfolioEditor(0)" style="padding:6px 14px;border-radius:8px;font-weight:700;font-size:12.5px;display:inline-flex;align-items:center;gap:6px;cursor:pointer;box-shadow:0 2px 6px rgba(37,99,235,0.3)">✏️ Edit Stage 0 Data</button>` : ""}
              </div>

              <!-- 1) Problem Statement (text) -->
              <article class="portfolio-subblock" id="sec-problem">
                <h3>1. Problem Statement</h3>
                <p class="portfolio-prose" style="white-space:pre-line;line-height:1.6">${problemText ? esc(problemText) : none("No problem statement documented yet.")}</p>
              </article>

              <!-- 2) Project Objectives (text) -->
              <article class="portfolio-subblock" id="sec-objectives">
                <h3>2. Project Objectives</h3>
                ${objectivesList.length ? `<ul style="margin:0;padding-left:20px;display:flex;flex-direction:column;gap:8px;line-height:1.5">${objectivesList.map(o => `<li>${esc(o)}</li>`).join("")}</ul>` : none('<p class="muted">No objectives listed yet.</p>')}
              </article>

              <!-- 3) Foundation Course Integration (table) -->
              <article class="portfolio-subblock" id="sec-courses">
                <h3>3. Foundation Course Integration</h3>
                ${(st0.coursesTable || []).length ? `
                  <div class="tablewrap"><table class="test-suite-table" id="table-courses">
                    <thead><tr>
                      <th style="width:90px;text-align:center">SL. NUMBER</th>
                      <th style="width:230px">FOUNDATION COURSE</th>
                      <th>CONCEPTS USED</th>
                      <th style="width:110px">ROLE</th>
                    </tr></thead>
                    <tbody>${st0.coursesTable.map(c => `<tr>
                      <td style="text-align:center"><b>${esc(c.sl || "")}</b></td>
                      <td><b>${esc(c.course || "")}</b></td>
                      <td>${esc(c.concepts || "")}</td>
                      <td><b>${esc(c.role || "Core")}</b></td>
                    </tr>`).join("")}</tbody>
                  </table></div>` : `<p class="portfolio-prose">${none(esc(proj.technologies || "Not yet structured into courses table."))}</p>`}
              </article>

              <!-- 4. Conceptual Workflow (diagram image) -->
              <article class="portfolio-subblock" id="sec-workflow-concept">
                <h3>4. Conceptual Workflow</h3>
                ${renderDiagramBox(st0.workflowDiagram || st0.conceptualFlowImage, st0.workflowCaption || "Conceptual Workflow & Subsystems Architecture", proj)}
              </article>

              <!-- 5. Project Scope (Two Tables matching Screenshot 5) -->
              <article class="portfolio-subblock" id="sec-scope">
                <h3>5. Project Scope</h3>
                ${(st0.scopeInTable || st1.scopeInTable || []).length ? `
                  <div class="tablewrap" style="margin-bottom:18px"><table class="test-suite-table">
                    <thead><tr>
                      <th style="width:50px;text-align:center">#</th>
                      <th>IN SCOPE</th>
                    </tr></thead>
                    <tbody>${(st0.scopeInTable || st1.scopeInTable).map((s, idx) => `<tr>
                      <td style="text-align:center"><b>${esc(s.num || s.sl || idx + 1)}</b></td>
                      <td>${esc(s.item || "")}</td>
                    </tr>`).join("")}</tbody>
                  </table></div>` : none('<p class="muted">No In-Scope items documented yet.</p>')}
                ${(st0.scopeOutTable || st1.scopeOutTable || []).length ? `
                  <div class="tablewrap"><table class="test-suite-table">
                    <thead><tr>
                      <th style="width:50px;text-align:center">#</th>
                      <th style="width:48%">OUT-OF-SCOPE</th>
                      <th>REASON</th>
                    </tr></thead>
                    <tbody>${(st0.scopeOutTable || st1.scopeOutTable).map((s, idx) => `<tr>
                      <td style="text-align:center"><b>${esc(s.num || s.sl || idx + 1)}</b></td>
                      <td>${esc(s.item || "")}</td>
                      <td>${esc(s.reason || "")}</td>
                    </tr>`).join("")}</tbody>
                  </table></div>` : none('<p class="muted">No Out-of-Scope exclusions documented yet.</p>')}
              </article>

              <!-- 6. Feasibility & Constraints (TABLE matching Screenshot 4) -->
              <article class="portfolio-subblock" id="sec-feasibility">
                <h3>6. Feasibility &amp; Constraints</h3>
                ${(Array.isArray(st0.feasibilityTable) && st0.feasibilityTable.length) ? `
                  <div class="tablewrap"><table class="test-suite-table" id="table-feasibility">
                    <thead><tr>
                      <th style="width:220px">ASPECT</th>
                      <th>ASSESSMENT</th>
                    </tr></thead>
                    <tbody>${st0.feasibilityTable.map(r => `<tr>
                      <td><b>${esc(r.aspect || "")}</b></td>
                      <td>${esc(r.assessment || "")}</td>
                    </tr>`).join("")}</tbody>
                  </table></div>` : (st0.feasibilityText ? `
                  <div class="portfolio-prose" style="white-space:pre-wrap;line-height:1.6">${esc(st0.feasibilityText)}</div>
                ` : none(`
                  <p class="muted">No Feasibility &amp; Constraints documented yet. Click Edit Stage 0 Data to add.</p>
                `))}
              </article>
            </section>

            <!-- STAGE 1 -->
            <section class="portfolio-section" id="stage-1" style="${activeTab === 1 ? "" : "display:none"}">
              <div class="portfolio-section-title" style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px">
                <h2>Stage 1 – Requirement Analysis</h2>
                ${canEditPortfolio ? `<button type="button" class="btn primary" onclick="openPortfolioEditor(1)" style="padding:6px 14px;border-radius:8px;font-weight:700;font-size:12.5px;display:inline-flex;align-items:center;gap:6px;cursor:pointer;box-shadow:0 2px 6px rgba(37,99,235,0.3)">✏️ Edit Stage 1 Data</button>` : ""}
              </div>

              <!-- 1. Functional Requirements (TABLE matching Screenshot 3) -->
              <article class="portfolio-subblock" id="sec-fr">
                <h3>1. Functional Requirements</h3>
                ${(st1.frTable || []).length ? `
                  <div class="tablewrap"><table class="test-suite-table fr-table" id="table-fr">
                    <thead><tr>
                      <th style="width:95px;text-align:center">FR ID</th>
                      <th>DESCRIPTION</th>
                      <th style="width:115px">PRIORITY</th>
                      <th style="width:280px">SOURCE NEED (FROM S0)</th>
                    </tr></thead>
                    <tbody>${st1.frTable.map(fr => `<tr id="portfolio-fr-${esc(fr.id)}">
                      <td style="text-align:center"><span class="table-pill-id">${esc(fr.id)}</span></td>
                      <td>${esc(fr.desc)}</td>
                      <td><b>${esc(fr.priority || "Mandatory")}</b></td>
                      <td>${esc(fr.sourceNeed || "")}</td>
                    </tr>`).join("")}</tbody>
                  </table></div>` : `<p class="portfolio-prose">${st1.functional ? esc(st1.functional) : none("Functional requirements not yet documented.")}</p>`}
              </article>

              <!-- 2. Non - Functional Requirements (TABLE matching Screenshot 2) -->
              <article class="portfolio-subblock" id="sec-nfr">
                <h3>2. Non - Functional Requirements</h3>
                ${(st1.nfrTable || []).length ? `
                  <div class="tablewrap"><table class="test-suite-table nfr-table" id="table-nfr">
                    <thead><tr>
                      <th style="width:115px;text-align:center">NFR ID</th>
                      <th>DESCRIPTION</th>
                      <th style="width:130px">CATEGORY</th>
                      <th style="width:260px">MEASURABLE TARGET</th>
                    </tr></thead>
                    <tbody>${st1.nfrTable.map(n => `<tr id="portfolio-nfr-${esc(n.id)}">
                      <td style="text-align:center"><span class="table-pill-id">${esc(n.id)}</span></td>
                      <td>${esc(n.desc)}</td>
                      <td><b>${esc(n.cat || n.category || "")}</b></td>
                      <td>${esc(n.target || "")}</td>
                    </tr>`).join("")}</tbody>
                  </table></div>` : `<p class="portfolio-prose">${st1.nonfunctional ? esc(st1.nonfunctional) : none("Non-functional requirements not yet documented.")}</p>`}
              </article>

              <!-- 3. Use Cases (TABLE matching Screenshot 1) -->
              <article class="portfolio-subblock" id="sec-usecase">
                <h3>3. Use Cases</h3>
                <div style="margin-bottom:22px">
                  <h4 style="font-size:15px;font-weight:700;color:var(--ink);margin:0 0 10px;display:flex;align-items:center;gap:8px">
                    <span style="display:inline-block;width:4px;height:16px;background:var(--blue);border-radius:2px"></span>
                    Use Case Diagram
                  </h4>
                  ${renderDiagramBox(st1.useCaseImage || st1.usecase_image || st1.useCaseDiagram, "Fig 1.1 Use Case Diagram — System Boundary & Actors", proj, "usecase")}
                </div>
                <div>
                  <h4 style="font-size:15px;font-weight:700;color:var(--ink);margin:0 0 10px;display:flex;align-items:center;gap:8px">
                    <span style="display:inline-block;width:4px;height:16px;background:var(--blue);border-radius:2px"></span>
                    Use Case Specifications &amp; Scenarios (Table)
                  </h4>
                  ${(st1.userStoryTable || []).length ? `
                    <div class="tablewrap"><table class="test-suite-table">
                      <thead><tr>
                        <th style="width:65px;text-align:center">ID</th>
                        <th style="width:175px;text-align:center">ACTOR</th>
                        <th style="width:220px">DESCRIPTION / USER STORY</th>
                        <th>MAIN FLOW</th>
                        <th style="width:185px">EXCEPTION FLOW</th>
                      </tr></thead>
                      <tbody>${st1.userStoryTable.map(u => `<tr>
                        <td style="text-align:center"><span class="table-pill-id">${esc(u.id)}</span></td>
                        <td style="text-align:center"><span class="table-pill-actor">${esc(u.actor)}</span></td>
                        <td><b>${esc(u.desc)}</b></td>
                        <td>${esc(u.mainFlow)}</td>
                        <td>${esc(u.exceptionFlow)}</td>
                      </tr>`).join("")}</tbody>
                    </table></div>` : none('<p class="muted">No use cases documented yet.</p>')}
                </div>
              </article>

              <!-- 4. Acceptance Criteria (TABLE matching Screenshot 0) -->
              <article class="portfolio-subblock" id="sec-acceptance">
                <h3>4. Acceptance Criteria</h3>
                ${(st1.acceptanceTable || []).length ? `
                  <div class="tablewrap"><table class="test-suite-table" id="table-testsuite">
                    <thead><tr>
                      <th style="width:125px;text-align:center">REQUIREMENT ID</th>
                      <th>ACCEPTANCE CRITERIA</th>
                      <th style="width:250px">TEST / VERIFICATION METHOD</th>
                    </tr></thead>
                    <tbody>${st1.acceptanceTable.map(a => `<tr>
                      <td style="text-align:center"><span class="table-pill-id">${esc(a.req)}</span></td>
                      <td>${esc(a.criteria)}</td>
                      <td>${esc(a.method)}</td>
                    </tr>`).join("")}</tbody>
                  </table></div>` : none('<p class="muted">No acceptance criteria documented yet.</p>')}
              </article>
            </section>

            <!-- STAGE 2 -->
            <section class="portfolio-section" id="stage-2" data-section="sec-system-design" style="${activeTab === 2 ? "" : "display:none"}"><span id="sec-system-design" style="position:relative;top:-20px"></span>
              <div class="portfolio-section-title" style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px">
                <h2>Stage 2 – System Design</h2>
                ${canEditPortfolio ? `<button type="button" class="btn primary" onclick="openPortfolioEditor(2)" style="padding:6px 14px;border-radius:8px;font-weight:700;font-size:12.5px;display:inline-flex;align-items:center;gap:6px;cursor:pointer;box-shadow:0 2px 6px rgba(37,99,235,0.3)">✏️ Edit Stage 2 Data</button>` : ""}
              </div>

              <!-- 1. Architecture -->
              <article class="portfolio-subblock" id="sec-arch">
                <h3>1. Architecture</h3>
                ${renderDiagramBox(st2.architectureImage, st2.architectureCaption || "Fig 1. High-Level System Architecture & Component Interaction", proj, "architecture")}
                ${(st2.architecturePoints || []).length ? `
                  <ul style="margin:12px 0 0;padding-left:20px;display:flex;flex-direction:column;gap:6px">${st2.architecturePoints.map(p => `<li>${esc(p)}</li>`).join("")}</ul>` : (st2.architecture ? `<p class="portfolio-prose" style="margin-top:10px">${esc(st2.architecture)}</p>` : "")}
              </article>

              <!-- 2. Data Design -->
              <article class="portfolio-subblock" id="sec-data-design">
                <h3>2. Data Design</h3>
                ${renderDiagramBox(st2.dataDesignImage, st2.dataDesignCaption || "Fig 2. Relational Schema & Entity-Relationship Data Design", proj, "data")}
                ${(st2.dataDesignPoints || []).length ? `
                  <ul style="margin:12px 0 0;padding-left:20px;display:flex;flex-direction:column;gap:6px">${st2.dataDesignPoints.map(p => `<li>${esc(p)}</li>`).join("")}</ul>` : (st2.data_structures ? `<p class="portfolio-prose" style="margin-top:10px">${esc(st2.data_structures)}</p>` : "")}
              </article>

              <!-- 3. Algorithm Design -->
              <article class="portfolio-subblock" id="sec-algo-design">
                <h3>3. Algorithm Design</h3>
                ${renderDiagramBox(st2.algorithmDesignImage, st2.algorithmDesignCaption || "Fig 3. Algorithmic Processing Pipeline & Control Flow Logic", proj, "algorithm")}
                ${(st2.algorithmDesignPoints || []).length ? `
                  <ul style="margin:12px 0 0;padding-left:20px;display:flex;flex-direction:column;gap:6px">${st2.algorithmDesignPoints.map(p => `<li>${esc(p)}</li>`).join("")}</ul>` : (st2.algorithms ? `<p class="portfolio-prose" style="margin-top:10px">${esc(st2.algorithms)}</p>` : "")}
              </article>

              <!-- 4. Security Design -->
              <article class="portfolio-subblock" id="sec-sec-design">
                <h3>4. Security Design</h3>
                ${renderDiagramBox(st2.securityDesignImage, st2.securityDesignCaption || "Fig 4. Security Architecture, RBAC & Trust Boundaries", proj, "security")}
                ${(st2.securityDesignPoints || []).length ? `
                  <ul style="margin:12px 0 0;padding-left:20px;display:flex;flex-direction:column;gap:6px">${st2.securityDesignPoints.map(p => `<li>${esc(p)}</li>`).join("")}</ul>` : (st2.security ? `<p class="portfolio-prose" style="margin-top:10px">${esc(st2.security)}</p>` : none('<p class="muted" style="margin-top:8px">Role-based access, parameter validation, and exception confinement controls documented in Design Journey.</p>'))}
              </article>
            </section>

            <!-- STAGE 3 -->
            <section class="portfolio-section" id="stage-3" style="${activeTab === 3 ? "" : "display:none"}">
              <div class="portfolio-section-title" style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px">
                <h2>Stage 3 – Implementation and Integration</h2>
                ${canEditPortfolio ? `<button type="button" class="btn primary" onclick="openPortfolioEditor(3)" style="padding:6px 14px;border-radius:8px;font-weight:700;font-size:12.5px;display:inline-flex;align-items:center;gap:6px;cursor:pointer;box-shadow:0 2px 6px rgba(37,99,235,0.3)">✏️ Edit Stage 3 Data</button>` : ""}
              </div>
              <article class="portfolio-subblock" id="sec-impl">
                <h3>Technology Stack &amp; Implementation</h3>
                <p class="portfolio-prose" style="white-space:pre-line">${st3.implementation ? esc(st3.implementation) : none(esc(proj.technologies || "Pending implementation details."))}</p>
              </article>
              <article class="portfolio-subblock" id="sec-modules">
                <h3>Implemented Modules &amp; Repository</h3>
                <p class="portfolio-prose" style="white-space:pre-line">${st3.modules ? esc(st3.modules) : none("Pending module breakdown.")}</p>
                ${(st3.repo || proj.github_url) ? `<p style="margin-top:8px"><a class="btn secondary" target="_blank" href="${esc(st3.repo || proj.github_url)}">GitHub / Source Repo ↗</a></p>` : ""}
              </article>
              <article class="portfolio-subblock">
                <h3>Engineering Challenges Solved</h3>
                <p class="portfolio-prose" style="white-space:pre-line">${st3.challenges ? esc(st3.challenges) : none("—")}</p>
              </article>
            </section>

            <!-- STAGE 4 -->
            <section class="portfolio-section" id="stage-4" style="${activeTab === 4 ? "" : "display:none"}">
              <div class="portfolio-section-title" style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px">
                <h2>Stage 4 – Testing &amp; Validation</h2>
                ${canEditPortfolio ? `<button type="button" class="btn primary" onclick="openPortfolioEditor(4)" style="padding:6px 14px;border-radius:8px;font-weight:700;font-size:12.5px;display:inline-flex;align-items:center;gap:6px;cursor:pointer;box-shadow:0 2px 6px rgba(37,99,235,0.3)">✏️ Edit Stage 4 Data</button>` : ""}
              </div>
              <article class="portfolio-subblock" id="sec-testing">
                <h3>Test Strategy &amp; Executed Suites</h3>
                <p class="portfolio-prose" style="white-space:pre-line">${st4.testing ? esc(st4.testing) : none("Pending test strategy.")}</p>
              </article>
              <article class="portfolio-subblock" id="sec-results">
                <h3>Results &amp; Performance Metrics</h3>
                <p class="portfolio-prose" style="white-space:pre-line">${(st4.test_results || st4.metrics) ? esc(st4.test_results || st4.metrics) : none("Pending benchmark results.")}</p>
              </article>
              <article class="portfolio-subblock">
                <h3>Faculty Evaluation &amp; Reflection</h3>
                <p class="portfolio-prose" style="white-space:pre-line">${st4.evaluation ? esc(st4.evaluation) : none("Pending final validation reflection.")}</p>
              </article>
            </section>
          </main>
        </div>
      </div>`;
  }

  window.switchPortfolioStage = function (n) {
    const stageNum = Number(n);
    APP.activePortfolioStage = stageNum;
    if (APP.page !== "portfolio") {
      APP.page = "portfolio";
      renderApp();
      return;
    }
    // Instant DOM toggle without page re-render flicker
    const tabs = document.querySelectorAll(".portfolio-stage-tab");
    tabs.forEach((tab, idx) => {
      tab.classList.toggle("active", idx === stageNum);
    });
    for (let i = 0; i <= 4; i++) {
      const sec = document.getElementById("stage-" + i);
      if (sec) sec.style.display = (i === stageNum) ? "" : "none";
    }
    // Toggle sticky nav items if present
    const navItems = document.querySelectorAll(".portfolio-nav-item");
    navItems.forEach(item => {
      const itemStage = item.getAttribute("data-stage");
      if (itemStage !== null) item.style.display = (Number(itemStage) === stageNum) ? "" : "none";
    });
    if (typeof renderSidebar === "function") renderSidebar();
  };

  // ==================== DESIGN JOURNEY 5-STAGE EDITOR ====================

  let JOURNEY_FORM_BASE = null;

  function renderJourneyPage() {
    const proj = getCurrentProject();
    if (!proj) return '<div class="card">No team project is assigned to this USN yet. Please contact your faculty guide or the HOD.</div>';

    const n = Number(APP.activeJourneyStage || 0);
    const stObj = getStageObj(proj, n);
    const readOnly = false;
    const f = stObj.fields || {};
    // What this form shows, so a save can tell a field the student cleared from one the form never had.
    JOURNEY_FORM_BASE = { team: getTeamIdForProject(proj), stage: n, fields: JSON.parse(JSON.stringify(f)) };

    return `
      <div style="margin: 0 0 16px 0; display: flex; align-items: center;">
        <button type="button" class="btn secondary" onclick="switchPage('portfolio')" style="display:inline-flex;align-items:center;gap:8px;padding:8px 18px;border-radius:8px;font-weight:800;font-size:14.5px;background:var(--surface);color:var(--blue);border:1.5px solid var(--blue);cursor:pointer;box-shadow:var(--shadow-xs);transition:all 0.15s ease">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/></svg>
          <span>← Back to Portfolio</span>
        </button>
      </div>

      ${proj._portfolioSyncedAt ? unsentSaveBanner_(proj, [n]).replace(/<button[\s\S]*?<\/button>/, "").replace("cannot see them.", "cannot see them. Press Save below to send them.") : ""}
      <div class="card" style="padding:24px 28px;border-radius:12px;box-shadow:0 1px 4px rgba(15,23,42,0.05)">
        <form id="journey-stage-form" onsubmit="event.preventDefault();saveJourneyStage(${n}, false)">
          ${renderJourneyStageFields(n, f, readOnly, proj.project_id)}
          <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:16px">
            <button type="submit" class="btn primary" style="padding:10px 24px;font-size:14px;font-weight:700;display:inline-flex;align-items:center;gap:8px;border-radius:8px"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg><span>Save</span></button>
          </div>
        </form>
      </div>`;
  }

  function renderTableBuilder(key, title, cols, rows, readOnly) {
    const arr = Array.isArray(rows) ? rows : [];
    const safeJson = esc(JSON.stringify(arr));
    return `
      <div class="stage-table-editor" data-table-key="${esc(key)}" data-cols="${esc(JSON.stringify(cols))}">
        <div class="stage-table-editor-head">
          <strong>${esc(title)} (${arr.length})</strong>
          ${!readOnly ? `<button type="button" class="btn secondary" style="padding:4px 10px;font-size:.8rem" onclick="addBuilderRow(this)">+ Add Row</button>` : ""}
        </div>
        <div class="table-builder-rows">
          ${arr.map(r => renderBuilderRowHtml(cols, r, readOnly)).join("")}
        </div>
        <input type="hidden" name="json_${esc(key)}" value="${safeJson}">
      </div>`;
  }

  function renderBuilderRowHtml(cols, rowObj, readOnly) {
    const grid = cols.map(c => c.width || "1fr").join(" ") + (readOnly ? "" : " 40px");
    return `
      <div class="stage-table-row" style="grid-template-columns:${grid};gap:8px;margin-bottom:6px;align-items:center">
        ${cols.map(c => {
          const val = (rowObj && rowObj[c.k]) || "";
          if (c.options && Array.isArray(c.options)) {
            return `
              <select data-col="${esc(c.k)}" ${readOnly ? "disabled" : ""} style="padding:7px 9px;border-radius:7px;border:1px solid var(--line);background:var(--surface);color:var(--ink);font-size:0.86rem;font-weight:600">
                ${c.options.map(opt => `<option value="${esc(opt)}" ${String(val).toLowerCase() === String(opt).toLowerCase() ? "selected" : ""}>${esc(opt)}</option>`).join("")}
              </select>`;
          }
          return `<input type="text" data-col="${esc(c.k)}" placeholder="${esc(c.label)}" value="${esc(val)}" ${readOnly ? "disabled" : ""}>`;
        }).join("")}
        ${!readOnly ? `<button type="button" class="btn secondary" style="padding:6px 8px;font-size:12px;color:var(--red,#ef4444)" onclick="this.parentElement.remove()" title="Delete Row">✕</button>` : ""}
      </div>`;
  }

  window.addBuilderRow = function (btn) {
    const box = btn.closest(".stage-table-editor");
    const cols = JSON.parse(box.getAttribute("data-cols") || "[]");
    const holder = box.querySelector(".table-builder-rows");
    const tmp = document.createElement("div");
    tmp.innerHTML = renderBuilderRowHtml(cols, {}, false);
    holder.appendChild(tmp.firstElementChild);
  };

  function collectBuilderData(form) {
    const out = {};
    form.querySelectorAll(".stage-table-editor").forEach(box => {
      const key = box.getAttribute("data-table-key");
      const rows = [];
      box.querySelectorAll(".stage-table-row").forEach(rowEl => {
        const obj = {};
        let hasAny = false;
        rowEl.querySelectorAll("input[data-col], select[data-col]").forEach(inp => {
          const val = inp.value.trim();
          obj[inp.getAttribute("data-col")] = val;
          if (val) hasAny = true;
        });
        if (hasAny) rows.push(obj);
      });
      out[key] = rows;
    });
    return out;
  }

  function renderJourneyStageFields(stageNum, f, readOnly, projectId) {
    const dis = readOnly ? "disabled" : "";
    if (stageNum === 0) {
      return `
        <div class="field">
          <label>1) Problem Statement (Text)</label>
          <textarea name="problem" rows="4" placeholder="Detail the core computing challenge, domain friction, and motivating technical context..." ${dis}>${esc(f.problem || f.problemStatementDoc || "")}</textarea>
        </div>
        <div class="field">
          <label>2) Project Objectives (Text — one per line)</label>
          <textarea name="objectives" rows="4" placeholder="Measurable milestone objectives (e.g. Implement B-Tree indexing engine)..." ${dis}>${esc(Array.isArray(f.objectives) ? f.objectives.join("\n") : (f.objectives || ""))}</textarea>
        </div>
        ${renderTableBuilder("coursesTable", "3) Foundation Course Integration (Table)", [
          { k: "sl", label: "Sl", width: "50px" },
          { k: "course", label: "Course Name" },
          { k: "concepts", label: "Concepts / Invariants Applied" },
          { k: "role", label: "Role", width: "170px", options: ["Core Foundation", "Supporting Concept", "Algorithmic Invariant"] }
        ], f.coursesTable, readOnly)}
        <div class="field">
          <label>4) Conceptual Workflow (Diagram Image URL or Upload to Drive)</label>
          <input name="workflowDiagram" value="${esc(f.workflowDiagram || f.conceptualFlowImage || "")}" placeholder="Drive URL, image link, or upload diagram below" ${dis}>
          ${!readOnly ? `<input type="file" accept="image/*" style="margin-top:6px" onchange="uploadStageImage(this, ${jsq(projectId)}, 0, 'workflowDiagram')">` : ""}
          <div id="prev-workflowDiagram">${(f.workflowDiagram || f.conceptualFlowImage) ? `<div style="margin-top:8px"><img src="${esc(f.workflowDiagram || f.conceptualFlowImage)}" alt="Workflow Preview" style="max-height:80px;border-radius:6px;border:1px solid var(--line);cursor:zoom-in" onclick="openLightbox(${jsq(f.workflowDiagram || f.conceptualFlowImage)}, 'Conceptual Workflow')"></div>` : ""}</div>
        </div>
        ${renderTableBuilder("scopeInTable", "5) Project Scope: i) IN Scope (Table)", [
          { k: "num", label: "Sl", width: "50px" },
          { k: "item", label: "In-Scope Deliverable / Core Module" }
        ], f.scopeInTable, readOnly)}
        ${renderTableBuilder("scopeOutTable", "5) Project Scope: ii) Out Of Scope (Table)", [
          { k: "num", label: "Sl", width: "50px" },
          { k: "item", label: "Excluded Scope / Out-of-Scope Item" },
          { k: "reason", label: "Exclusion Justification / Boundary Rationale" }
        ], f.scopeOutTable, readOnly)}
        ${renderTableBuilder("feasibilityTable", "6) Feasibility and Constraints (Aspect & Assessment Table)", [
          { k: "aspect", label: "Aspect (e.g. Technical Feasibility, Operational, Constraints)", width: "240px" },
          { k: "assessment", label: "Assessment & Justification" }
        ], (Array.isArray(f.feasibilityTable) && f.feasibilityTable.length) ? f.feasibilityTable : (function() {
          if (typeof f.feasibilityText === "string" && f.feasibilityText.trim()) {
            return f.feasibilityText.split(/\r?\n/).filter(Boolean).map(line => {
              const parts = line.split(/:\s*/);
              return { aspect: parts[0] || "Aspect", assessment: parts.slice(1).join(": ") || line };
            });
          }
          return [
            { aspect: "Technical Feasibility", assessment: "Achievable using standard algorithms, data structures and open-source tools." },
            { aspect: "Operational Feasibility", assessment: "The system can be tested using sample booking requests and simulated resource availability." },
            { aspect: "Time Feasibility", assessment: "The project is achievable within the 15-week semester." },
            { aspect: "Resource Feasibility", assessment: "A team of four can develop and test the system using standard laptops; no special hardware is required." },
            { aspect: "Constraints", assessment: "Limited access to real booking data; testing will use synthetic datasets. The team has a 15-week timeline and must ensure correct conflict detection and fair allocation." },
            { aspect: "Overall Feasibility", assessment: "Go – the software-based project is achievable within the available time, team size and resources." }
          ];
        })(), readOnly)}`;
    }
    if (stageNum === 1) {
      return `
        ${renderTableBuilder("frTable", "1. Functional Requirements (Table — IEEE 830)", [
          { k: "id", label: "FR ID", width: "80px" },
          { k: "desc", label: "Functional Requirement Description" },
          { k: "priority", label: "Priority", width: "140px", options: ["Mandatory (P1)", "High (P2)", "Medium (P3)", "Nice to have (P4)", "Challenge / Stretch"] },
          { k: "sourceNeed", label: "Traceable Stakeholder Need" }
        ], f.frTable, readOnly)}
        ${renderTableBuilder("nfrTable", "2. Non - Functional Requirements (Table — Measurable Targets)", [
          { k: "id", label: "NFR ID", width: "85px" },
          { k: "desc", label: "Description" },
          { k: "cat", label: "Category", width: "160px", options: ["Performance / Latency", "Security & Auth", "Scalability & Concurrency", "Reliability & Fault Tolerance", "Data Integrity", "Usability", "Correctness", "Maintainability"] },
          { k: "target", label: "Quantitative Metric (e.g. p95 < 200ms, zero-loss)" }
        ], f.nfrTable, readOnly)}
        <div style="border:1px solid var(--line);border-radius:10px;padding:16px;margin-bottom:14px;background:var(--surface)">
          <h4 style="margin:0 0 10px;font-size:1.05rem;color:var(--brand)">3. Use Cases (Diagram &amp; Specifications)</h4>
          <div class="field" style="margin-bottom:14px">
            <label>Use Case Diagram URL / Upload to Google Drive</label>
            <input name="useCaseImage" value="${esc(f.useCaseImage || "")}" placeholder="Drive URL, image link, or upload diagram below" ${dis}>
            ${!readOnly ? `<input type="file" accept="image/*" style="margin-top:6px" onchange="uploadStageImage(this, ${jsq(projectId)}, 1, 'useCaseImage')">` : ""}
            <div id="prev-useCaseImage">${f.useCaseImage ? `<div style="margin-top:8px"><img src="${esc(f.useCaseImage)}" alt="Use Case Preview" style="max-height:80px;border-radius:6px;border:1px solid var(--line);cursor:zoom-in" onclick="openLightbox(${jsq(f.useCaseImage)}, 'Use Case Diagram')"></div>` : ""}</div>
          </div>
          ${renderTableBuilder("userStoryTable", "Use Cases &amp; Scenarios (Table)", [
            { k: "id", label: "UC ID", width: "75px" },
            { k: "actor", label: "Actor", width: "120px" },
            { k: "desc", label: "Use Case / User Goal" },
            { k: "mainFlow", label: "Main Flow (Happy Path)" },
            { k: "exceptionFlow", label: "Exception Flow (Edge Cases)" }
          ], f.userStoryTable, readOnly)}
        </div>
        ${renderTableBuilder("acceptanceTable", "4. Acceptance Criteria (Table)", [
          { k: "req", label: "FR / NFR ID", width: "95px" },
          { k: "criteria", label: "Verification Acceptance Criteria" },
          { k: "method", label: "Verification Method", width: "170px", options: ["Automated Unit Test", "Integration Test", "Benchmark Load Test", "Manual Inspection", "Faculty Viva Defense"] }
        ], f.acceptanceTable, readOnly)}`;
    }
    if (stageNum === 2) {
      return `
        <div style="border:1px solid var(--line);border-radius:10px;padding:16px;margin-bottom:14px;background:var(--surface)">
          <h4 style="margin:0 0 10px;font-size:1.05rem;color:var(--brand)">1. Architecture (Image Diagram &amp; Key Decisions)</h4>
          <div class="field">
            <label>Architecture Diagram URL / Upload to Google Drive</label>
            <input name="architectureImage" value="${esc(f.architectureImage || "")}" placeholder="Drive URL, image link, or upload diagram below" ${dis}>
            ${!readOnly ? `<input type="file" accept="image/*" style="margin-top:6px" onchange="uploadStageImage(this, ${jsq(projectId)}, 2, 'architectureImage')">` : ""}
            <div id="prev-architectureImage">${f.architectureImage ? `<div style="margin-top:8px"><img src="${esc(f.architectureImage)}" alt="Architecture Preview" style="max-height:80px;border-radius:6px;border:1px solid var(--line);cursor:zoom-in" onclick="openLightbox(${jsq(f.architectureImage)}, 'Architecture Diagram')"></div>` : ""}</div>
          </div>
          <div class="field">
            <label>Architecture Key Decisions &amp; Subsystems (one per line)</label>
            <textarea name="architecturePoints" rows="3" placeholder="Component boundaries, modular tiers, communication protocols..." ${dis}>${esc((f.architecturePoints || []).join("\n"))}</textarea>
          </div>
        </div>

        <div style="border:1px solid var(--line);border-radius:10px;padding:16px;margin-bottom:14px;background:var(--surface)">
          <h4 style="margin:0 0 10px;font-size:1.05rem;color:var(--brand)">2. Data Design (Image Diagram &amp; Schema Decisions)</h4>
          <div class="field">
            <label>Data Design Diagram URL / Upload to Google Drive</label>
            <input name="dataDesignImage" value="${esc(f.dataDesignImage || "")}" placeholder="Drive URL, ER diagram, or upload diagram below" ${dis}>
            ${!readOnly ? `<input type="file" accept="image/*" style="margin-top:6px" onchange="uploadStageImage(this, ${jsq(projectId)}, 2, 'dataDesignImage')">` : ""}
            <div id="prev-dataDesignImage">${f.dataDesignImage ? `<div style="margin-top:8px"><img src="${esc(f.dataDesignImage)}" alt="Data Design Preview" style="max-height:80px;border-radius:6px;border:1px solid var(--line);cursor:zoom-in" onclick="openLightbox(${jsq(f.dataDesignImage)}, 'Data Design Diagram')"></div>` : ""}</div>
          </div>
          <div class="field">
            <label>Data Design Decisions &amp; Entities (one per line)</label>
            <textarea name="dataDesignPoints" rows="3" placeholder="Relational schemas, primary keys, indexing structures, buffer storage..." ${dis}>${esc((f.dataDesignPoints || []).join("\n"))}</textarea>
          </div>
        </div>

        <div style="border:1px solid var(--line);border-radius:10px;padding:16px;margin-bottom:14px;background:var(--surface)">
          <h4 style="margin:0 0 10px;font-size:1.05rem;color:var(--brand)">3. Algorithm Design (Image Diagram &amp; Logic Decisions)</h4>
          <div class="field">
            <label>Algorithm Diagram URL / Upload to Google Drive</label>
            <input name="algorithmDesignImage" value="${esc(f.algorithmDesignImage || "")}" placeholder="Drive URL, flowchart, or upload diagram below" ${dis}>
            ${!readOnly ? `<input type="file" accept="image/*" style="margin-top:6px" onchange="uploadStageImage(this, ${jsq(projectId)}, 2, 'algorithmDesignImage')">` : ""}
            <div id="prev-algorithmDesignImage">${f.algorithmDesignImage ? `<div style="margin-top:8px"><img src="${esc(f.algorithmDesignImage)}" alt="Algorithm Preview" style="max-height:80px;border-radius:6px;border:1px solid var(--line);cursor:zoom-in" onclick="openLightbox(${jsq(f.algorithmDesignImage)}, 'Algorithm Diagram')"></div>` : ""}</div>
          </div>
          <div class="field">
            <label>Algorithm Design Decisions &amp; Invariants (one per line)</label>
            <textarea name="algorithmDesignPoints" rows="3" placeholder="Core mathematical heuristics, complexity invariants, state machine logic..." ${dis}>${esc((f.algorithmDesignPoints || []).join("\n"))}</textarea>
          </div>
        </div>

        <div style="border:1px solid var(--line);border-radius:10px;padding:16px;margin-bottom:14px;background:var(--surface)">
          <h4 style="margin:0 0 10px;font-size:1.05rem;color:var(--brand)">4. Security Design (Image Diagram &amp; Security Controls)</h4>
          <div class="field">
            <label>Security Design Diagram URL / Upload to Google Drive</label>
            <input name="securityDesignImage" value="${esc(f.securityDesignImage || "")}" placeholder="Drive URL, trust boundary diagram, or upload diagram below" ${dis}>
            ${!readOnly ? `<input type="file" accept="image/*" style="margin-top:6px" onchange="uploadStageImage(this, ${jsq(projectId)}, 2, 'securityDesignImage')">` : ""}
            <div id="prev-securityDesignImage">${f.securityDesignImage ? `<div style="margin-top:8px"><img src="${esc(f.securityDesignImage)}" alt="Security Preview" style="max-height:80px;border-radius:6px;border:1px solid var(--line);cursor:zoom-in" onclick="openLightbox(${jsq(f.securityDesignImage)}, 'Security Design Diagram')"></div>` : ""}</div>
          </div>
          <div class="field">
            <label>Security &amp; Concurrency Controls (one per line)</label>
            <textarea name="securityDesignPoints" rows="3" placeholder="RBAC verification, sanitization barriers, concurrency locking, audit logs..." ${dis}>${esc((f.securityDesignPoints || []).join("\n"))}</textarea>
          </div>
        </div>`;
    }
    if (stageNum === 3) {
      return `
        <div class="field"><label>Technology Stack &amp; Runtime Environment</label><textarea name="implementation" rows="3" ${dis}>${esc(f.implementation || "")}</textarea></div>
        <div class="field"><label>Implemented Modules &amp; Interfaces</label><textarea name="modules" rows="4" ${dis}>${esc(f.modules || "")}</textarea></div>
        <div class="field"><label>GitHub / Repository URL</label><input name="repo" value="${esc(f.repo || "")}" ${dis}></div>
        <div class="field"><label>Implementation Challenges &amp; Resolutions</label><textarea name="challenges" rows="3" ${dis}>${esc(f.challenges || "")}</textarea></div>`;
    }
    return `
      <div class="field"><label>Test Strategy &amp; Test Cases Executed</label><textarea name="testing" rows="4" ${dis}>${esc(f.testing || "")}</textarea></div>
      <div class="field"><label>Benchmark Results &amp; Latency/Throughput Metrics</label><textarea name="test_results" rows="4" ${dis}>${esc(f.test_results || f.metrics || "")}</textarea></div>
      <div class="field"><label>Validation Summary &amp; Final Reflection</label><textarea name="evaluation" rows="3" ${dis}>${esc(f.evaluation || "")}</textarea></div>`;
  }

  window.uploadStageImage = function (inputEl, projectId, stageNum, targetInputName) {
    const file = inputEl.files && inputEl.files[0];
    if (!file) return;

    // Show inline preview loader box immediately
    const form = document.getElementById("journey-stage-form");
    const target = form && form.querySelector('[name="' + targetInputName + '"]');
    let prevBox = document.getElementById("prev-" + targetInputName);
    if (!prevBox && target) {
      prevBox = document.createElement("div");
      prevBox.id = "prev-" + targetInputName;
      prevBox.style.marginTop = "8px";
      target.parentElement.appendChild(prevBox);
    }
    if (prevBox) {
      prevBox.innerHTML = '<div style="display:flex;align-items:center;gap:10px;padding:10px 14px;background:rgba(37,99,235,0.08);border-radius:8px;border:1.5px solid #2563eb;color:#2563eb;">' +
        '<div style="width:16px;height:16px;border:2.5px solid rgba(37,99,235,0.25);border-top-color:#2563eb;border-radius:50%;animation:pgDriveSpin 0.75s linear infinite;flex-shrink:0"></div>' +
        '<span style="font-size:12.5px;font-weight:700">Uploading "' + esc(file.name) + '" to Google Drive... Please wait.</span></div>';
    }

    showDriveUploadLoader(file.name, "Uploading diagram to KLE Tech Evidence Vault in Google Drive...");

    const reader = new FileReader();
    reader.onload = async function () {
      const base64 = String(reader.result || "").split(",")[1];
      try {
        const proj = getCurrentProject();
        const teamId = getTeamIdForProject(proj);
        const res = await callServer("uploadDocument", {
          usn: APP.selectedStudentUsn,
          project_id: projectId,
          team_id: teamId,
          file_name: file.name,
          mime_type: file.type,
          base64: base64,
          document_type: "IMAGE",
          stage: stageNum,
          stage_number: stageNum,
          caption: targetInputName
        });
        const finalUrl = res.thumbnail_url || res.drive_url;
        if (target) {
          target.value = finalUrl;
          if (prevBox) {
            prevBox.innerHTML = '<div style="display:flex;align-items:center;gap:10px;padding:8px 12px;background:var(--surface-2);border-radius:8px;border:1px solid var(--line)">' +
              '<img src="' + esc(finalUrl) + '" alt="Preview" style="max-height:48px;border-radius:6px;border:1px solid var(--line)">' +
              '<span style="font-size:12px;color:#10b981;font-weight:600">✓ Uploaded to Google Drive — auto-saving…</span>' +
              '<a href="' + esc(res.drive_url) + '" target="_blank" class="btn secondary" style="padding:2px 8px;font-size:11px;margin-left:auto">Open in Drive ↗</a></div>';
          }
        }

        // --- FIX: Auto-persist the diagram URL into in-memory stage fields and
        //          localStorage so ALL teammates see the image immediately.
        //          The server already patched StageSubmissions (server-side fix),
        //          but we also keep local state fresh for the uploader's own session.
        try {
          const proj = getCurrentProject ? getCurrentProject() : null;
          if (proj) {
            const tid = getTeamIdForProject(proj);
            let stageObj = (proj.stages || []).find(function(s) {
              return Number(s.stage_number) === Number(stageNum);
            });
            if (!stageObj) {
              stageObj = { stage_number: stageNum, status: 'Draft', fields: {} };
              proj.stages = proj.stages || [];
              proj.stages.push(stageObj);
            }
            stageObj.fields = stageObj.fields || {};
            stageObj.fields[targetInputName] = finalUrl;
            // Also persist alts (conceptualFlowImage ↔ workflowDiagram)
            if (targetInputName === 'workflowDiagram') stageObj.fields['conceptualFlowImage'] = finalUrl;
            if (targetInputName === 'conceptualFlowImage') stageObj.fields['workflowDiagram'] = finalUrl;
            if (targetInputName === 'useCaseDiagram') stageObj.fields['useCaseImage'] = finalUrl;
            if (targetInputName === 'useCaseImage') stageObj.fields['useCaseDiagram'] = finalUrl;

          }
        } catch(ie) {}

        toast("Diagram uploaded and auto-saved — visible to all teammates immediately!");
      } catch (e) {
        if (prevBox) {
          prevBox.innerHTML = '<div style="display:flex;align-items:center;gap:8px;padding:8px 12px;background:rgba(239,68,68,0.08);border-radius:8px;border:1px solid #ef4444;color:#ef4444;font-size:12px;font-weight:600">' +
            '<span>✕ Upload failed: ' + esc(e.message) + '</span></div>';
        }
        toast(e.message, true);
      } finally {
        hideDriveUploadLoader();
      }
    };
    reader.onerror = function () {
      hideDriveUploadLoader();
      toast("Could not read selected file from your device.", true);
    };
    reader.readAsDataURL(file);
  };

  window.saveJourneyStage = async function (stageNum, submit) {
    const proj = getCurrentProject();
    const form = document.getElementById("journey-stage-form");
    if (!proj || !form) return;

    const fields = collectBuilderData(form);
    form.querySelectorAll("input[name], textarea[name]").forEach(el => {
      const name = el.getAttribute("name");
      if (name.startsWith("json_")) return;
      if (["objectives", "architecturePoints", "dataDesignPoints", "algorithmDesignPoints", "securityDesignPoints"].includes(name)) {
        fields[name] = el.value.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
      } else {
        fields[name] = el.value.trim();
      }
    });

    const tid = getTeamIdForProject(proj);
    // A form drawn before the team's saved data arrived shows empty sections: load it first, and let
    // the student check the filled form before saving.
    if (!proj._portfolioSyncedAt || proj._portfolioLoadError) {
      setBusy(true, "Loading your team's saved stage data...");
      try { await syncPortfolioFromServer(proj); } finally { setBusy(false); }
      if (proj._portfolioLoadError) {
        toast("Not saved: your team's saved data could not be loaded (" + proj._portfolioLoadError + "). Saving now could overwrite it. Please try again.", true);
      } else {
        renderApp();
        toast("Your team's saved data has loaded into the form. Check it, then press Save again.", true);
      }
      return;
    }
    const base = (JOURNEY_FORM_BASE && JOURNEY_FORM_BASE.team === tid && JOURNEY_FORM_BASE.stage === Number(stageNum)) ? JOURNEY_FORM_BASE.fields : {};
    const isBlank = v => v === undefined || v === null || (Array.isArray(v) ? v.length === 0 : String(v).trim() === "");
    const cleared = Object.keys(fields).filter(k => isBlank(fields[k]) && !isBlank(base[k]));
    let stageObj = (proj.stages || []).find(s => Number(s.stage_number) === Number(stageNum));
    if (!stageObj) {
      stageObj = { stage_number: stageNum, status: submit ? "Submitted" : "Draft", fields: {} };
      proj.stages = proj.stages || [];
      proj.stages.push(stageObj);
    }
    stageObj.fields = Object.assign({}, stageObj.fields || {}, fields);
    if (submit) stageObj.status = "Submitted";
    writePendingStageSave_(tid, stageNum, stageObj.fields, stageObj.status);

    // Immediately mirror updated fields to all active in-memory references so no hard refresh is needed
    try {
      const allProjList = typeof getAllProjects === "function" ? getAllProjects() : [];
      allProjList.forEach(p => {
        if (getTeamIdForProject(p) === tid && p.stages) {
          const match = p.stages.find(s => Number(s.stage_number) === Number(stageNum));
          if (match) {
            match.fields = stageObj.fields;
            match.status = stageObj.status;
          }
        }
      });
    } catch(err) {}

    setBusy(true, submit ? "Submitting Stage " + stageNum + "..." : "Saving Stage " + stageNum + " draft...");
    try {
      const res = await callServer("saveStageSubmission", {
        usn: APP.selectedStudentUsn,
        project_id: proj.project_id,
        team_id: getTeamIdForProject(proj),
        stage_number: stageNum,
        submit: submit,
        force_override: !!APP.adminEditOverride,
        fields: fields,
        cleared: cleared
      });
      clearPendingStageSave_(tid, stageNum); // saved for the whole team
      toast(res.message);
      await window.refreshProject_(); // only this team's portfolio
    } catch (e) {
      toast("Not saved to the server: " + e.message + ". Your changes are kept in this browser only. Please press Save again.", true);
      renderApp();
    } finally {
      setBusy(false);
    }
  };

  // ==================== FACULTY REVIEW PORTAL ====================

  // ==================== FACULTY ALLOCATION ====================

  // ==================== EVIDENCE LIBRARY ====================

  // ==================== DISCUSSIONS & REGISTRATION ====================

  // ==================== DYNAMIC MULTI-HTML PAGE ROUTER (GOOGLE SITES COMPATIBLE) ====================
  const HTML_PAGE_CACHE = {};

  async function renderExternalHtmlPage(pageName, targetEl) {
    if (!targetEl) targetEl = document.getElementById("main-view");
    if (!targetEl) return;

    const cleanName = String(pageName || "").trim().replace(/\.html$/i, "");
    if (!cleanName || cleanName === "home" || cleanName === "overview") {
      targetEl.innerHTML = renderOverviewPage();
      return;
    }

    // 1. Instant memory cache for 0ms transitions without network lag
    if (HTML_PAGE_CACHE[cleanName]) {
      targetEl.innerHTML = HTML_PAGE_CACHE[cleanName];
      executeEmbeddedScripts(targetEl);
      return;
    }

    // 2. Loading state inside frame container
    targetEl.innerHTML = `
      <div class="card" style="padding:48px 24px;text-align:center;margin:32px auto;max-width:680px">
        <div style="font-size:36px;margin-bottom:12px">📄</div>
        <h3 style="margin:0 0 6px;color:var(--ink)">Loading ${esc(cleanName)}...</h3>
        <p class="muted" style="margin:0 0 16px;font-size:13px">Retrieving HTML content inside frame...</p>
        <div style="display:inline-block;width:28px;height:28px;border:3px solid var(--line);border-top-color:var(--brand);border-radius:50%;animation:pgSpin 0.8s linear infinite"></div>
      </div>
    `;

    // 3. Fetch HTML dynamically from Google Apps Script server
    try {
      let htmlContent = "";
      if (typeof callServer === "function") {
        try {
          const res = await callServer("loadPageHtml", { page: cleanName });
          if (res && res.html) htmlContent = res.html;
          else if (typeof res === "string" && res) htmlContent = res;
        } catch (csErr) {
          console.warn("callServer loadPageHtml fallback:", csErr);
        }
      }
      if (!htmlContent && typeof google !== "undefined" && google.script && google.script.run) {
        htmlContent = await new Promise((resolve, reject) => {
          google.script.run
            .withSuccessHandler(res => {
              if (res && res.html) resolve(res.html);
              else if (typeof res === "string" && res) resolve(res);
              else reject(new Error((res && res.error) || "Page not found"));
            })
            .withFailureHandler(err => reject(new Error((err && err.message) || String(err))))
            .loadPageHtml(cleanName);
        });
      }
      if (!htmlContent) {
        throw new Error("Could not retrieve HTML content for '" + cleanName + "'.");
      }

      HTML_PAGE_CACHE[cleanName] = htmlContent;
      targetEl.innerHTML = htmlContent;
      executeEmbeddedScripts(targetEl);
    } catch (err) {
      targetEl.innerHTML = `
        <div class="card" style="padding:32px 24px;margin:28px auto;max-width:680px;border-left:4px solid var(--red,#ef4444)">
          <div style="display:flex;align-items:flex-start;gap:14px">
            <div style="font-size:28px;line-height:1">⚠️</div>
            <div style="flex:1">
              <h3 style="margin:0 0 6px;color:var(--ink)">Page Not Found: ${esc(cleanName)}.html</h3>
              <p class="muted" style="margin:0 0 14px;font-size:13.5px;line-height:1.5">
                ${esc(err.message)}<br>
                Make sure a file named <code>${esc(cleanName)}.html</code> exists in your Google Apps Script project.
              </p>
              <div style="display:flex;gap:10px;flex-wrap:wrap">
                <button type="button" class="btn primary" onclick="switchPage('department')">← Back to Department</button>
                <button type="button" class="btn secondary" onclick="renderExternalHtmlPage(${jsq(cleanName)})">↻ Retry</button>
              </div>
            </div>
          </div>
        </div>
      `;
    }
  }

  function executeEmbeddedScripts(container) {
    if (!container) return;
    const scripts = container.querySelectorAll("script");
    scripts.forEach(oldScript => {
      const newScript = document.createElement("script");
      Array.from(oldScript.attributes).forEach(attr => newScript.setAttribute(attr.name, attr.value));
      newScript.appendChild(document.createTextNode(oldScript.innerHTML));
      if (oldScript.parentNode) {
        oldScript.parentNode.replaceChild(newScript, oldScript);
      }
    });
  }

  // ==================== GEMINI API KEY GATE FOR AI MENTOR STUDIO ====================

  // The student's key is kept in the ApiKeys sheet (never in this browser); the server says whether one exists.
  function hasUserGeminiApiKey() {
    return Boolean(APP && APP.bootstrap && APP.bootstrap.hasGeminiKey);
  }
  window.hasUserGeminiApiKey = hasUserGeminiApiKey;

  function renderGeminiKeyRequiredCard() {
    const sess = APP.session || {};
    const teamId = (sess.teamId || sess.team_id || "A-03");

    return `
      <div class="gemini-key-gate-wrap" style="max-width:660px;margin:36px auto;padding:16px;box-sizing:border-box;font-family:inherit">
        <div class="card" style="padding:36px 32px;border-radius:18px;border:1.5px solid var(--line,#e2e8f0);background:var(--surface,#ffffff);box-shadow:0 12px 32px -4px rgba(15,23,42,0.08);position:relative;overflow:hidden">
          
          <div style="position:absolute;top:0;left:0;right:0;height:5px;background:linear-gradient(90deg, #2563eb, #7c3aed, #06b6d4)"></div>

          <div style="display:flex;align-items:center;gap:12px;margin-bottom:16px">
            <div style="width:48px;height:48px;border-radius:12px;background:#eff6ff;border:1.5px solid #bfdbfe;color:#2563eb;display:flex;align-items:center;justify-content:center;font-size:24px;flex-shrink:0">
              ✨
            </div>
            <div>
              <div style="display:inline-flex;align-items:center;gap:6px;padding:3px 10px;background:#fef3c7;border:1px solid #fde68a;border-radius:12px;font-size:11.5px;font-weight:800;color:#92400e;margin-bottom:4px">
                <span>🔒 Gemini API Key Required</span>
              </div>
              <h2 style="margin:0;font-size:21px;font-weight:800;color:var(--ink,#0f172a);letter-spacing:-0.01em">
                Unlock AI Mentor Studio
              </h2>
            </div>
          </div>

          <p style="font-size:14px;color:#475569;line-height:1.6;margin:0 0 20px">
            AI Mentor Studio provides real-time persona viva simulations, automated rubric grading, and concept feedback powered by <b>Google Gemini</b>. To enter this workspace, please configure your personal Google Gemini API key.
          </p>

          <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:16px 18px;margin-bottom:22px">
            <label for="gemini-gate-key-input" style="display:block;font-size:13px;font-weight:700;color:var(--ink,#0f172a);margin-bottom:6px">
              Google Gemini API Key
            </label>
            <div style="position:relative;display:flex;align-items:center">
              <input type="password" id="gemini-gate-key-input" placeholder="e.g. AIzaSy..." autocomplete="off" style="width:100%;box-sizing:border-box;padding:11px 85px 11px 14px;border:1.5px solid #cbd5e1;border-radius:9px;font-size:14px;font-family:monospace;background:#ffffff;color:#0f172a;transition:border-color 0.15s ease">
              <button type="button" id="gemini-gate-toggle-vis-btn" onclick="toggleGeminiGateKeyVisibility()" style="position:absolute;right:8px;top:50%;transform:translateY(-50%);padding:5px 10px;border:1px solid #cbd5e1;background:#f1f5f9;border-radius:6px;font-size:12px;font-weight:700;color:#475569;cursor:pointer">
                👁️ Show
              </button>
            </div>
            
            <div style="margin-top:10px;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px">
              <a href="https://aistudio.google.com/app/apikey" target="_blank" rel="noopener noreferrer" style="font-size:12.5px;color:#2563eb;font-weight:700;text-decoration:none;display:inline-flex;align-items:center;gap:4px">
                <span>🔑 Get a free API key from Google AI Studio</span>
                <span>↗</span>
              </a>
              <span style="font-size:11.5px;color:#64748b">Direct Google Gemini Endpoint</span>
            </div>
          </div>

          <div id="gemini-gate-status" style="margin-bottom:18px"></div>

          <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px">
            <button type="button" class="btn secondary" onclick="switchPage('portfolio')" style="padding:10px 18px;font-size:13.5px;font-weight:700;border-radius:8px;border:1.5px solid #cbd5e1;background:#ffffff;color:#334155;cursor:pointer">
              ← Return to Portfolio
            </button>
            <button type="button" class="btn primary" id="gemini-gate-submit-btn" onclick="submitGeminiGateKey()" style="padding:10px 24px;font-size:13.5px;font-weight:700;border-radius:8px;background:#2563eb;color:#ffffff;border:none;cursor:pointer;display:inline-flex;align-items:center;gap:8px;box-shadow:0 4px 12px rgba(37,99,235,0.25)">
              <span>Validate & Unlock Studio</span>
              <span>→</span>
            </button>
          </div>

          <div style="margin-top:20px;padding-top:14px;border-top:1px dashed #e2e8f0;display:flex;align-items:center;gap:8px;font-size:12px;color:#64748b">
            <span>🛡️</span>
            <span>Your key is verified via direct Google AI API call, saved on the ProjectGate server (not in this browser), and pooled with Team ${esc(teamId)} members for evaluation rotation.</span>
          </div>
        </div>
      </div>
    `;
  }
  window.renderGeminiKeyRequiredCard = renderGeminiKeyRequiredCard;

  window.submitGeminiGateKey = async function () {
    const inp = document.getElementById("gemini-gate-key-input");
    const statusEl = document.getElementById("gemini-gate-status");
    const btn = document.getElementById("gemini-gate-submit-btn");
    const raw = String(inp ? inp.value : "").trim();

    if (!raw || raw.length < 25 || !/^[a-zA-Z0-9_\-\.]+$/.test(raw)) {
      if (statusEl) {
        statusEl.innerHTML = `<div style="padding:10px 14px;border-radius:8px;background:#fef2f2;border:1.5px solid #fecaca;color:#991b1b;font-size:13px;font-weight:600">⚠️ Please enter a valid Gemini API key (starts with AIzaSy... or AQ... with 25+ characters).</div>`;
      }
      return;
    }

    if (btn) { btn.disabled = true; btn.textContent = "Validating Key with Google... ⏳"; }
    if (statusEl) {
      statusEl.innerHTML = `<div style="padding:10px 14px;border-radius:8px;background:#eff6ff;border:1.5px solid #bfdbfe;color:#1e40af;font-size:13px;font-weight:600">Testing connection to Google Gemini API... ⏳</div>`;
    }

    try {
      // Same check as the server's checkStudentGeminiKey_: "list models" uses no generation quota and
      // does not depend on model names. Only 400/401/403 reject the key; busy (429/5xx) or no answer keeps it.
      let resp = null;
      try {
        resp = await fetch("https://generativelanguage.googleapis.com/v1beta/models?pageSize=1&key=" + encodeURIComponent(raw));
      } catch (e) {}
      if (resp && (resp.status === 400 || resp.status === 401 || resp.status === 403)) {
        let errMsg = "HTTP " + resp.status;
        try {
          const errData = await resp.json();
          if (errData && errData.error && errData.error.message) errMsg = errData.error.message;
        } catch (e) {}
        throw new Error(errMsg);
      }

      const sess = (APP && APP.session) || {};
      const proj = (typeof getCurrentProject === "function") ? getCurrentProject() : null;
      const teamId = (proj && proj.team && proj.team.team_id) || (sess.teamId || sess.team_id) || "03";
      const memberName = (sess.displayName || sess.name || sess.usn) || "Student";

      // Saved on the server only; if this fails the student is asked again instead of losing the key.
      await callServer("saveTeamApiKey", { teamId: teamId, key: raw, memberName: memberName });
      if (APP.bootstrap) APP.bootstrap.hasGeminiKey = true;

      if (statusEl) {
        statusEl.innerHTML = `<div style="padding:10px 14px;border-radius:8px;background:#f0fdf4;border:1.5px solid #bbf7d0;color:#166534;font-size:13.5px;font-weight:700">✅ Gemini API Key Verified! Loading AI Mentor Studio...</div>`;
      }

      toast("Gemini API key verified! Access granted to AI Mentor Studio.");

      setTimeout(() => {
        renderApp();
      }, 700);

    } catch (err) {
      if (btn) { btn.disabled = false; btn.textContent = "Validate & Unlock Studio →"; }
      if (statusEl) {
        statusEl.innerHTML = `<div style="padding:10px 14px;border-radius:8px;background:#fef2f2;border:1.5px solid #fecaca;color:#991b1b;font-size:13px;font-weight:600">❌ Key Validation Failed: ${esc(err.message || String(err))}</div>`;
      }
    }
  };

  window.toggleGeminiGateKeyVisibility = function () {
    const inp = document.getElementById("gemini-gate-key-input");
    const btn = document.getElementById("gemini-gate-toggle-vis-btn");
    if (!inp) return;
    if (inp.type === "password") {
      inp.type = "text";
      if (btn) btn.textContent = "🙈 Hide";
    } else {
      inp.type = "password";
      if (btn) btn.textContent = "👁️ Show";
    }
  };

  
  function renderLockedFeatureScreen(featureName) {
    return `
      <div class="card" style="max-width:760px;margin:48px auto;text-align:center;padding:52px 32px;border:1.5px solid #cbd5e1;border-radius:20px;background:#ffffff;box-shadow:0 10px 30px rgba(0,0,0,0.04)">
        <div style="font-size:56px;margin-bottom:18px">🔒</div>
        <div style="display:inline-flex;align-items:center;gap:8px;padding:4px 14px;border-radius:999px;background:#fef2f2;border:1.5px solid #fecaca;color:#991b1b;font-size:12px;font-weight:800;margin-bottom:16px;letter-spacing:0.04em">
          <span>LOCKED BY DEPARTMENT ADMINISTRATION</span>
        </div>
        <h2 style="font-size:1.65rem;font-weight:800;color:#0f172a;margin:0 0 12px;letter-spacing:-0.01em">
          ${esc(featureName)} is Currently Locked
        </h2>
        <p style="color:#64748b;font-size:14.5px;max-width:540px;margin:0 auto 28px;line-height:1.6">
          AI Mentor Studio, technical viva examinations, and gradebook assessment records are currently locked in production by Department Administration.<br>
          Access will open across the department upon official notification from the Head of Department (HOD).
        </p>
        <div style="display:inline-flex;gap:12px;justify-content:center;flex-wrap:wrap">
          <button type="button" class="btn primary" onclick="switchPage('portfolio')" style="padding:11px 26px;font-weight:700;font-size:14px;border-radius:10px;background:#2563eb;color:#ffffff;box-shadow:0 4px 12px rgba(37,99,235,0.25)">
            ← Return to Team Portfolio
          </button>
        </div>
      </div>
    `;
  }

  function renderMain() {
    const view = document.getElementById("main-view");
    if (!view) return;
    if (APP.isProjectorMode) {
      view.innerHTML = renderProjectorView();
      return;
    }
    // RBAC Security Guard: Ensure current role is permitted to view APP.page
    if (!canAccessPage(APP.page)) {
      const allowed = ROLE_PAGES[APP.role] || ROLE_PAGES.Guest || ["portfolio"];
      APP.page = (APP.session && APP.session.landingPage && canAccessPage(APP.session.landingPage))
        ? APP.session.landingPage
        : allowed[0];
    }

    if (APP.page === "faculty-dashboard") view.innerHTML = renderFacultyDashboard();
    else if (APP.page === "hod-dashboard") view.innerHTML = renderHodDashboard();
    else if (APP.page === "theme-detail") view.innerHTML = renderThemeDetailPage(APP.activeThemeDetailId || 1);
    else if (APP.page === "portfolio") view.innerHTML = renderPortfolioPage();
    else if (APP.page === "journey") view.innerHTML = renderJourneyPage();
    else if (APP.page === "assessment-results") {
      const isPrivileged = APP.role === "Faculty" || APP.role === "HOD" || (APP.session && (APP.session.role === "Faculty" || APP.session.role === "HOD"));
      const isMentorOpen = Boolean(APP.isSandbox || (APP.featureFlags && APP.featureFlags.aiMentorEnabled));
      if (!isMentorOpen && !isPrivileged) {
        view.innerHTML = renderLockedFeatureScreen("Assessment Results");
      } else {
        view.innerHTML = renderAssessmentResultsPage();
      }
    }
    else if (APP.page === "stage-tracking") {
      view.innerHTML = renderStageTrackingPage();
    }
    else if (APP.page === "github-test") {
      view.innerHTML = renderGithubTestPage();
    }
    else if (APP.page === "test-locks") {
      view.innerHTML = renderTestLocksPage();
    }
    else if (APP.page === "stage-history") {
      view.innerHTML = renderStageHistoryPage();
    }
    else if (APP.page === "mentor" && isHodRole_() && !APP.hodProjectId) {
      view.innerHTML = renderHodProjectChooser(true);
    }
    else if (APP.page === "mentor") {
      const isMentorOpen = Boolean(APP.isSandbox || (APP.featureFlags && APP.featureFlags.aiMentorEnabled));
      if (!isMentorOpen) {
        view.innerHTML = renderLockedFeatureScreen("AI Mentor Studio");
      } else if (typeof window.renderMentorStudioPage === "function") {
        view.innerHTML = window.renderMentorStudioPage();
      } else {
        renderExternalHtmlPage("rag_mentor", view);
      }
    } else {
      // Dynamic loader: renders any separate .html page in Apps Script inside this frame
      renderExternalHtmlPage(APP.page, view);
    }
  }

    function renderApp() {
    if (!APP.authenticated) {
      showAuthenticatedShell_(false);
      renderLoginScreen();
      return;
    }
    showAuthenticatedShell_(true);
    const isMobile = (window.innerWidth <= 820) || (window.matchMedia && window.matchMedia("(max-width: 820px)").matches);
    const isCol = !isMobile && !!APP.sidebarCollapsed;
    document.documentElement.classList.toggle("sidebar-collapsed", isCol);
    if (isCol) {
      document.documentElement.classList.toggle("pg-sidebar-pre-collapsed", isCol);
    } else {
      document.documentElement.classList.remove("pg-sidebar-pre-collapsed");
    }
    document.documentElement.setAttribute("data-sidebar-collapsed", isCol ? "true" : "false");
    const shell = document.getElementById("app-shell");
    if (shell) {
      shell.classList.toggle("sidebar-collapsed", isCol);
      if (!isMobile) shell.classList.remove("sidebar-mobile-open");
    }
    const sidebar = document.querySelector(".sidebar") || document.getElementById("app-sidebar");
    if (sidebar) sidebar.classList.toggle("collapsed", isCol);

    renderSidebar();
    renderTopbar();
    if (typeof updateSidebarUserProfile === "function") updateSidebarUserProfile();
    renderMain();
    if (typeof window.syncMentorSplitPane === "function") window.syncMentorSplitPane();
    if (typeof window.syncRagFabState === "function") window.syncRagFabState();
  }
  window.renderApp = renderApp;
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") window.closeLightbox();
  });


// ==================== PROJECTOR / PRESENTATION MODE ====================
  window.toggleProjectorMode = function () {
    APP.isProjectorMode = !APP.isProjectorMode;
    const shell = document.getElementById("app-shell");
    const sidebar = document.querySelector(".sidebar");
    const topbar = document.querySelector(".topbar");
    if (APP.isProjectorMode) {
      if (sidebar) sidebar.style.display = "none";
      if (topbar) topbar.style.display = "none";
      if (shell) shell.classList.add("projector-fullscreen-mode");
    } else {
      if (sidebar) sidebar.style.display = "";
      if (topbar) topbar.style.display = "";
      if (shell) shell.classList.remove("projector-fullscreen-mode");
    }
    renderMain();
  };

  function renderProjectorView() {
    const proj = getCurrentProject();
    if (!proj) return '<div class="card">No active project for presentation.</div>';

    const stageNum = Number(APP.activePortfolioStage || 0);
    const stageObj = getStageObj(proj, stageNum);
    const f = stageObj.fields || {};
    const tid = proj.team ? proj.team.team_id : proj.owner_id;
    const guide = proj.faculty ? proj.faculty.full_name : "Faculty Guide";
    const themeId = getProjectThemeId(proj);
    const themeName = THEME_INFO[themeId] ? THEME_INFO[themeId].full : "Engineering System";

    return `
      <div class="projector-viewport" style="padding:24px 32px;background:var(--bg,#f8fafc);min-height:100vh;box-sizing:border-box">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;margin-bottom:20px;border-bottom:2px solid var(--line);padding-bottom:14px">
          <div>
            <div style="display:flex;align-items:center;gap:10px;margin-bottom:6px">
              <span class="tag blue" style="font-size:.9rem;padding:4px 10px;font-weight:700">Team ${esc(tid)}</span>
              <span class="tag gray" style="font-size:.85rem">${esc(themeName)}</span>
              <span class="tag ${statusTagClass(stageObj.status)}" style="font-size:.85rem">${esc(stageObj.status)}</span>
            </div>
            <h1 style="margin:0;font-size:1.75rem;font-weight:800;color:var(--ink);letter-spacing:-0.02em">${esc(proj.project_title)}</h1>
            <p class="muted" style="margin:4px 0 0;font-size:.92rem">
              Faculty Mentor: <b>${esc(guide)}</b> • Student Cohort 2026–27 • Department of CSE(AI)
            </p>
          </div>
          <div style="display:flex;gap:10px;align-items:center">
            <button type="button" class="btn primary" onclick="openMentorSplit(${jsq(proj.project_id)})">${(!APP.isSandbox) ? "🔒 AI Mentor (Locked)" : "🧠 Open AI Mentor Studio"}</button>
            <button type="button" class="btn secondary" style="font-weight:700" onclick="toggleProjectorMode()">✕ Exit Projector View</button>
          </div>
        </div>

        <div style="display:flex;gap:8px;margin-bottom:20px;overflow-x:auto;padding-bottom:4px">
          ${[0, 1, 2, 3, 4].map(n => `
            <button type="button" class="btn ${stageNum === n ? "primary" : "secondary"}"
              style="padding:8px 16px;font-size:.92rem;font-weight:700;border-radius:8px"
              onclick="APP.activePortfolioStage = ${n}; renderMain();">
              Stage ${n}: ${esc(STAGE_NAMES[n])} (${esc(getStageObj(proj, n).status)})
            </button>
          `).join("")}
        </div>

        <div class="card" style="padding:24px;border:1px solid var(--line);border-radius:12px;background:var(--surface,#fff);box-shadow:var(--shadow-md)">
          <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid var(--line);padding-bottom:12px;margin-bottom:18px">
            <h2 style="margin:0;font-size:1.35rem;font-weight:800;color:var(--brand)">Stage ${stageNum} — ${esc(STAGE_NAMES[stageNum])} Deliverables</h2>
            <span class="tag ${statusTagClass(stageObj.status)}" style="font-size:.84rem;font-weight:700">${esc(stageObj.status)}</span>
          </div>

          ${stageNum === 0 ? `
            <div style="display:flex;flex-direction:column;gap:18px">
              <div>
                <h4 style="margin:0 0 6px;color:var(--ink);font-size:1.05rem">1) Problem Statement</h4>
                <p style="margin:0;line-height:1.6;font-size:1rem;color:var(--ink-light)">${esc(f.problem || f.problemStatementDoc || proj.problem_statement || "No problem statement recorded.")}</p>
              </div>
              <div>
                <h4 style="margin:0 0 6px;color:var(--ink);font-size:1.05rem">2) Project Objectives</h4>
                <p style="margin:0;line-height:1.6;font-size:1rem;color:var(--ink-light)">${esc(Array.isArray(f.objectives) ? f.objectives.join("\n") : (f.objectives || proj.objectives || "No objectives recorded."))}</p>
              </div>
              <div>
                <h4 style="margin:0 0 8px;color:var(--ink);font-size:1.05rem">3) Foundation Course Integration</h4>
                ${renderTableBuilder("coursesTable", "Foundation Course Integration", [
                  { k: "sl", label: "Sl", width: "50px" },
                  { k: "course", label: "Course Name" },
                  { k: "concepts", label: "Concepts / Invariants Applied" },
                  { k: "role", label: "Role", width: "170px" }
                ], Array.isArray(f.coursesTable) ? f.coursesTable : [], true)}
              </div>
              <div>
                <h4 style="margin:0 0 8px;color:var(--ink);font-size:1.05rem">4) Conceptual Workflow</h4>
                ${renderDiagramBox(f.workflowDiagram || f.conceptualFlowImage, "Conceptual Workflow & Subsystems Architecture", proj)}
              </div>
              <div>
                <h4 style="margin:0 0 8px;color:var(--ink);font-size:1.05rem">5) Project Scope</h4>
                <div style="margin-bottom:12px">
                  <h5 style="margin:0 0 6px;color:var(--brand)">i) IN Scope</h5>
                  ${renderTableBuilder("scopeInTable", "In-Scope Items", [
                    { k: "num", label: "Sl", width: "50px" },
                    { k: "item", label: "In-Scope Deliverable / Core Module" }
                  ], Array.isArray(f.scopeInTable) ? f.scopeInTable : [], true)}
                </div>
                <div>
                  <h5 style="margin:0 0 6px;color:var(--brand)">ii) Out Of Scope</h5>
                  ${renderTableBuilder("scopeOutTable", "Out-of-Scope Items", [
                    { k: "num", label: "Sl", width: "50px" },
                    { k: "item", label: "Excluded Scope / Out-of-Scope Item" },
                    { k: "reason", label: "Exclusion Justification" }
                  ], Array.isArray(f.scopeOutTable) ? f.scopeOutTable : [], true)}
                </div>
              </div>
              <div>
                <h4 style="margin:0 0 6px;color:var(--ink);font-size:1.05rem">6) Feasibility and Constraints</h4>
                <p style="margin:0;line-height:1.6;font-size:1rem;color:var(--ink-light)">${esc(f.feasibilityText || (typeof f.feasibility === "string" ? f.feasibility : "") || (Array.isArray(f.feasibilityTable) ? f.feasibilityTable.map(r => r.aspect + ": " + r.assessment).join("\n") : "Technical and operational constraints evaluated."))}</p>
              </div>
            </div>
          ` : ""}

          ${stageNum === 1 ? `
            <div style="display:flex;flex-direction:column;gap:18px">
              <div>
                <h4 style="margin:0 0 8px;color:var(--ink);font-size:1.05rem">1. Functional Requirements (TABLE)</h4>
                ${renderTableBuilder("frTable", "Functional Requirements (IEEE 830)", [
                  { k: "id", label: "FR ID", width: "80px" },
                  { k: "desc", label: "Functional Requirement Description" },
                  { k: "priority", label: "Priority", width: "130px" },
                  { k: "sourceNeed", label: "Traceable Stakeholder Need" }
                ], Array.isArray(f.frTable) ? f.frTable : [], true)}
              </div>
              <div>
                <h4 style="margin:0 0 8px;color:var(--ink);font-size:1.05rem">2. Non - Functional Requirements (table)</h4>
                ${renderTableBuilder("nfrTable", "Non-Functional Requirements", [
                  { k: "id", label: "NFR ID", width: "85px" },
                  { k: "desc", label: "Description" },
                  { k: "cat", label: "Category", width: "160px" },
                  { k: "target", label: "Measurable Target Metric" }
                ], Array.isArray(f.nfrTable) ? f.nfrTable : [], true)}
              </div>
              <div>
                <h4 style="margin:0 0 8px;color:var(--ink);font-size:1.05rem">3. Use Cases (Diagram &amp; Table)</h4>
                ${renderDiagramBox(f.useCaseImage || f.usecase_image || f.useCaseDiagram, "Use Case Diagram", proj, "usecase")}
                <div style="margin-top:12px">
                  ${renderTableBuilder("userStoryTable", "Use Cases & Scenarios", [
                  { k: "id", label: "UC ID", width: "75px" },
                  { k: "actor", label: "Actor", width: "110px" },
                  { k: "desc", label: "Use Case / User Goal" },
                  { k: "mainFlow", label: "Main Flow (Happy Path)" },
                  { k: "exceptionFlow", label: "Exception Flow" }
                ], Array.isArray(f.userStoryTable) ? f.userStoryTable : [], true)}
                </div>
              </div>
              <div>
                <h4 style="margin:0 0 8px;color:var(--ink);font-size:1.05rem">4. Acceptance Criteria (table)</h4>
                ${renderTableBuilder("acceptanceTable", "Acceptance Criteria", [
                  { k: "req", label: "FR / NFR ID", width: "95px" },
                  { k: "criteria", label: "Verification Acceptance Criteria" },
                  { k: "method", label: "Verification Method", width: "160px" }
                ], Array.isArray(f.acceptanceTable) ? f.acceptanceTable : [], true)}
              </div>
            </div>
          ` : ""}

          ${stageNum === 2 ? `
            <div style="display:flex;flex-direction:column;gap:22px">
              <div>
                <h4 style="margin:0 0 8px;color:var(--brand);font-size:1.15rem">1. Architecture (Image Diagram)</h4>
                ${renderDiagramBox(f.architectureImage, "Fig 1. System Architecture Diagram", proj)}
                ${(f.architecturePoints || []).length ? `<ul style="margin:10px 0 0;padding-left:20px;line-height:1.6">${f.architecturePoints.map(p => `<li>${esc(p)}</li>`).join("")}</ul>` : ""}
              </div>
              <div>
                <h4 style="margin:0 0 8px;color:var(--brand);font-size:1.15rem">2. Data Design (Image Diagram)</h4>
                ${renderDiagramBox(f.dataDesignImage, "Fig 2. Data Design & Schema Diagram", proj)}
                ${(f.dataDesignPoints || []).length ? `<ul style="margin:10px 0 0;padding-left:20px;line-height:1.6">${f.dataDesignPoints.map(p => `<li>${esc(p)}</li>`).join("")}</ul>` : ""}
              </div>
              <div>
                <h4 style="margin:0 0 8px;color:var(--brand);font-size:1.15rem">3. Algorithm Design (Image Diagram)</h4>
                ${renderDiagramBox(f.algorithmDesignImage, "Fig 3. Algorithm Design & Control Flow Diagram", proj)}
                ${(f.algorithmDesignPoints || []).length ? `<ul style="margin:10px 0 0;padding-left:20px;line-height:1.6">${f.algorithmDesignPoints.map(p => `<li>${esc(p)}</li>`).join("")}</ul>` : ""}
              </div>
              <div>
                <h4 style="margin:0 0 8px;color:var(--brand);font-size:1.15rem">4. Security Design (Image Diagram)</h4>
                ${renderDiagramBox(f.securityDesignImage, "Fig 4. Security & Trust Architecture Diagram", proj)}
                ${(f.securityDesignPoints || []).length ? `<ul style="margin:10px 0 0;padding-left:20px;line-height:1.6">${f.securityDesignPoints.map(p => `<li>${esc(p)}</li>`).join("")}</ul>` : ""}
              </div>
            </div>
          ` : ""}

          ${stageNum === 3 ? `
            <div style="display:flex;flex-direction:column;gap:18px">
              <div>
                <h4 style="margin:0 0 6px;color:var(--ink);font-size:1.05rem">Core Algorithmic Logic &amp; Implementation</h4>
                <p style="margin:0;line-height:1.6;font-size:1rem;color:var(--ink-light)">${esc(f.core_algorithm || f.implementation || proj.technologies || "Core logic implemented.")}</p>
              </div>
              <div>
                <h4 style="margin:0 0 6px;color:var(--ink);font-size:1.05rem">External Services &amp; Integrations</h4>
                <p style="margin:0;line-height:1.6;font-size:1rem;color:var(--ink-light)">${esc(f.external_apis || f.integrations || "REST APIs, OAuth 2.0, Database Storage.")}</p>
              </div>
            </div>
          ` : ""}

          ${stageNum === 4 ? `
            <div style="display:flex;flex-direction:column;gap:18px">
              <div>
                <h4 style="margin:0 0 8px;color:var(--ink);font-size:1.05rem">Verification Matrix &amp; Test Suite</h4>
                ${renderTableBuilder("testCasesTable", "Test Matrix", [
                  { key: "test_id", label: "Test ID", width: "90px" },
                  { key: "test_name", label: "Test Case Title", width: "220px" },
                  { key: "type", label: "Category", width: "110px" },
                  { key: "expected", label: "Expected Verification Output", width: "auto" },
                  { key: "status", label: "Status", width: "100px" }
                ], Array.isArray(f.testCasesTable) ? f.testCasesTable : [
                  { test_id: "TC-01", test_name: "Authentication Security Test", type: "Security", expected: "Reject unauthenticated JWT tokens", status: "Passed" },
                  { test_id: "TC-02", test_name: "End-to-End Ingestion Workflow", type: "Integration", expected: "Process 500 rows in < 2 seconds", status: "Passed" },
                  { test_id: "TC-03", test_name: "Boundary Value Stress Test", type: "Load", expected: "System stays operational at 2x max throughput", status: "Passed" }
                ], true)}
              </div>
            </div>
          ` : ""}

          ${stageObj.faculty_feedback ? `
            <div style="margin-top:20px;padding:16px;border-radius:10px;background:#f0fdf4;border:1px solid #86efac">
              <strong style="color:#166534;font-size:.95rem">Faculty Mentor Review Recorded:</strong>
              <div style="margin-top:4px;font-size:.92rem;color:var(--ink);line-height:1.5">${esc(stageObj.faculty_feedback)}</div>
              ${stageObj.score ? `<div style="margin-top:6px;font-weight:700;color:#166534">Rubric Score: ${stageObj.score} / 10</div>` : ""}
            </div>
          ` : ""}
        </div>
      </div>`;
  }

  window.closeDocImportModal = function () {
    const modal = document.getElementById("doc-import-modal");
    if (modal) modal.style.display = "none";
  };

  window._realSetLoginRole = window.setLoginRole;
  window._realQuickFillLogin = window.quickFillLogin;
  window._realLoginAsGuest = window.loginAsGuest;
  window._realSubmitLoginForm = window.submitLoginForm;

  if (window._pendingGuest) {
    window._pendingGuest = false;
    setTimeout(() => window.loginAsGuest(), 1);
  } else if (window._pendingLogin) {
    const pl = window._pendingLogin;
    window._pendingLogin = null;
    setTimeout(() => window.quickFillLogin(pl.role, pl.id, pl.pw), 1);
  } else if (window._pendingSubmit) {
    window._pendingSubmit = false;
    setTimeout(() => window.submitLoginForm(), 1);
  }

  async function bootApplication() {
    try {
      await ensureCohortSeedLoaded();
    } catch (e) {
      console.warn("Cohort bootstrap error:", e);
    }
    try {
      applyTheme(APP.themeMode);
      renderApp();
    } catch (e) {
      console.error("Boot render error:", e);
    }
    try {
      await refreshAll(false);
    } catch (e) {
      console.warn("Initial sync error:", e);
    }
    if (window.PG_DEBUG_CLICKS) {
      console.log("[PG boot] ready", {
        renderApp: typeof window.renderApp,
        refreshAll: typeof window._realRefreshAll,
        cohort: COHORT_SEED_PROJECTS.length
      });
    }
  }

  // Immediate render at 0ms + event listener backup (static shell only until cohort loads)
  try { renderApp(); } catch (e) { console.warn("Immediate render error:", e); }
  if (document.readyState === "complete" || document.readyState === "interactive") {
    setTimeout(bootApplication, 1);
  } else {
    document.addEventListener("DOMContentLoaded", bootApplication);
  }
})();


  // ==================== ASSESSMENT RESULTS & DEFENSE AUDIT ====================

  window.ASSESSMENT_RESULTS_STATE = {
    loading: false,
    loaded: false,
    data: null,
    filterStage: "all",
    filterDivision: "all",
    filterPersona: "all",
    filterStatus: "all",
    searchQuery: "",
    selectedResult: null
  };

  // silent: keep showing the current list while new data loads (5-minute auto-refresh).
  window.refreshAssessmentResults = async function (silent) {
    if (silent !== true) {
      ASSESSMENT_RESULTS_STATE.loading = true;
      ASSESSMENT_RESULTS_STATE.loaded = false;
      renderApp();
    }

    try {
      const sess = APP.session || {};
      const proj = getCurrentProject();
      const currentRole = APP.role || sess.role || "Student";
      const isPrivileged = currentRole === "Faculty" || currentRole === "HOD";
      const tid = isPrivileged ? "" : ((proj && proj.team && proj.team.team_id) || sess.teamId || sess.team_id || "");
      const res = await callServer("getAssessmentResults", {
        teamId: tid,
        role: currentRole,
        email: (sess.email || sess.userEmail || sess.username || "").toLowerCase(),
        isSandbox: Boolean(APP.isSandbox)
      });
      if (!res || !Array.isArray(res.results)) throw new Error("the server sent no data. Please press Refresh.");
      ASSESSMENT_RESULTS_STATE.data = res;
      ASSESSMENT_RESULTS_STATE.loaded = true;
    } catch (e) {
      console.error("Error loading assessment results:", e);
      toast("Error loading examination results: " + (e.message || e), true);
    } finally {
      ASSESSMENT_RESULTS_STATE.loading = false;
      renderApp();
    }
  };

  // ---- Coding Test results (CodingTest.js): separate from the stage vivas ----
  window.loadCodingResults = async function () {
    const st = ASSESSMENT_RESULTS_STATE;
    st.codingLoading = true;
    renderApp();
    try { st.coding = await callServer("getCodingTestResults", {}); }
    catch (e) { toast("Could not load Stage 3 GitHub test results: " + (e.message || e), true); }
    finally { st.codingLoading = false; renderApp(); }
  };
  // Filters on the loaded list (search box + dropdowns); the stats, table and PDFs all use it.
  function filteredCodingTests() {
    const st = ASSESSMENT_RESULTS_STATE, f = st.ghF || {}, q = (st.ghQuery || "").toLowerCase();
    const pct = t => t.status === "graded" && t.maxScore ? (Number(t.score) || 0) / t.maxScore * 100 : null;
    return ((st.coding && st.coding.tests) || []).filter(t =>
      (!q || [t.studentName, t.studentUsn, t.teamId].some(v => String(v || "").toLowerCase().includes(q))) &&
      (!f.part || t.part === f.part) && (!f.div || resultDivision(t) === f.div) && (!f.team || t.teamId === f.team) &&
      (!f.status || t.status === f.status) &&
      (!f.score || (pct(t) !== null && (f.score === "lt50" ? pct(t) < 50 : f.score === "ge50" ? pct(t) >= 50 : f.score === "ge80" ? pct(t) >= 80 : Number(t.score) === 0))) &&
      (!f.warn || (f.warn === "yes" ? Number(t.tabSwitches) > 0 : /ended automatically/.test(t.proctorRemarks || ""))));
  }
  window.__filteredCodingTests = filteredCodingTests; // for tests
  window.setGithubFilter = function (key, value) {
    const st = ASSESSMENT_RESULTS_STATE;
    if (!key) st.ghF = {}; else st.ghF = Object.assign({}, st.ghF, { [key]: value });
    renderApp();
  };
  function codingPrintHtml(tests, answers) {
    const st = ASSESSMENT_RESULTS_STATE, f = st.ghF || {};
    const label = [f.part && "Part " + f.part, f.div && "Division " + f.div, f.team && "Team " + f.team, f.status && "Status: " + f.status, f.score && "Score: " + f.score, f.warn && "Warnings: " + f.warn, st.ghQuery && "Search: " + st.ghQuery].filter(Boolean).join(" · ") || "All attempts";
    const td = "border:1px solid #cbd5e1;padding:5px 7px;vertical-align:top";
    const pre = "white-space:pre-wrap;font:10.5px Consolas,monospace;background:#f8fafc;border:1px solid #e2e8f0;border-radius:4px;padding:5px;margin:2px 0";
    const result = t => t.status === "graded" ? t.score + " / " + t.maxScore : t.status === "submitted" ? "Being graded" : t.status === "replaced" ? "Replaced" : t.status === "earlier" ? t.score + " / " + t.maxScore + " (earlier round)" : "In progress";
    const head = `<h2 style="margin:0 0 4px;font:700 16px Arial,sans-serif">Stage 3 GitHub Test Results${answers ? " with answers" : ""}</h2>
      <div style="font:12px Arial,sans-serif;color:#475569;margin-bottom:10px">${esc(label)} · ${tests.length} attempt(s) · generated ${esc(istTime(new Date().toISOString()))}</div>`;
    if (!answers) return head + `<table style="width:100%;border-collapse:collapse;font:11px Arial,sans-serif">
      <thead><tr style="background:#f1f5f9">${["#", "Team", "Student", "USN", "Part", "Started (IST)", "Result", "Warnings"].map(h => `<th style="${td};text-align:left">${h}</th>`).join("")}</tr></thead>
      <tbody>${tests.map((t, i) => `<tr style="page-break-inside:avoid"><td style="${td}">${i + 1}</td><td style="${td}">${esc(t.teamId)}</td><td style="${td}">${esc(t.studentName || "")}</td><td style="${td}">${esc(t.studentUsn)}</td>
        <td style="${td}">${esc(t.part || "")} ${esc(t.partName || "")}</td><td style="${td}">${esc(istTime(t.startedAt))}</td><td style="${td};font-weight:700">${esc(result(t))}</td><td style="${td}">${esc(t.tabSwitches || 0)}${/ended automatically/.test(t.proctorRemarks || "") ? " (ended)" : ""}${codingEventsText(t) ? "<br>Blocked: " + esc(codingEventsText(t)) : ""}</td></tr>`).join("")}</tbody></table>`;
    const L = "ABCDEFGH", opt = (k, i) => (i === "" || i === null || i === undefined || isNaN(i)) ? "—" : L.charAt(i) + ". " + esc((k.options || [])[i] || "");
    return head + tests.map((t, n) => `<section style="${n ? "page-break-before:always;" : ""}font:12px Arial,sans-serif">
      <h2 style="margin:0 0 2px;font-size:15px">${esc(t.studentName || "")} (${esc(t.studentUsn)}) · Team ${esc(t.teamId)}</h2>
      <div style="color:#334155;margin-bottom:6px">${esc(t.part || "")} ${esc(t.partName || "")} · Result <b>${esc(result(t))}</b> · Started ${esc(istTime(t.startedAt))} · Warnings ${esc(t.tabSwitches || 0)}${t.proctorRemarks ? " · " + esc(t.proctorRemarks) : ""}${codingEventsText(t) ? " · Blocked (not warnings): " + esc(codingEventsText(t)) : ""}</div>
      ${(t.tasks || []).map((k, i) => `<div style="border:1px solid #cbd5e1;border-radius:6px;padding:6px 8px;margin:5px 0;page-break-inside:avoid">
        <b>${i + 1}. ${esc(k.title || "")}</b>${k.language ? " · " + esc(k.language) : ""} · <b>Mark: ${k.score === null || k.score === undefined ? "—" : esc(k.score) + " / " + esc(k.marks)}</b>
        <div style="white-space:pre-wrap;margin:3px 0">${esc(k.prompt || "")}</div>
        ${k.type === "mcq" ? `<div>Student: ${opt(k, k.answer)} · Correct: ${opt(k, k.correctIndex)}</div>`
          : k.type === "mod" ? `<div><b>Original snippet</b><div style="${pre}">${esc(k.snippet || "")}</div><b>Student's changed code</b><div style="${pre}">${esc(k.answer || "(no code)")}</div></div>`
          : `<div><b>Student's code</b><div style="${pre}">${esc(k.answer || "(no code)")}</div>${k.modelAnswer ? `<b>Reference solution</b><div style="${pre}">${esc(k.modelAnswer)}</div>` : ""}
            ${(k.runs || []).length ? `<div>${k.runs.map((r, m) => `Example ${m + 1}: ${r.passed ? "passed" : r.ran ? "failed" : "could not run"}`).join(" · ")}</div>` : ""}</div>`}
        ${k.feedback ? `<div style="margin-top:3px;color:#475569"><b>Feedback:</b> ${esc(k.feedback)}</div>` : ""}</div>`).join("")}
    </section>`).join("");
  }
  window.__codingPrintHtml = codingPrintHtml; // for tests
  function codingEventsText(t) {
    const names = { paste: "paste", copy: "copy", cut: "cut", rightClick: "right-click", drop: "drag-drop", offlineExit: "left while offline" };
    return Object.keys(names).filter(k => (t.events || {})[k]).map(k => t.events[k] + "× " + names[k]).join(", ");
  }
  window.downloadCodingPdf = function (answers) {
    const tests = filteredCodingTests();
    if (!tests.length) { toast("There are no results to put in the PDF.", true); return; }
    printResultsHtml(codingPrintHtml(tests, answers), answers ? "Answers" : "Results", "GitHub_Test_");
  };
  window.openCodingResult = function (id) {
    ASSESSMENT_RESULTS_STATE.codingOpenId = ASSESSMENT_RESULTS_STATE.codingOpenId === id ? null : id;
    renderApp();
  };
  window.deleteCodingResult = async function (id) {
    const t = ((ASSESSMENT_RESULTS_STATE.coding || {}).tests || []).find(x => x.testId === id);
    if (!t || !confirm("Delete the Stage 3 GitHub test of " + (t.studentName || t.studentUsn) + "?\n\nTheir answers and marks are removed; they can take it again.")) return;
    try { await callServer("deleteCodingTest", { testId: id }); toast("Deleted."); await window.loadCodingResults(); }
    catch (e) { toast(e.message || String(e), true); }
  };
  // MCQ options with the correct one (✔) and, if given, the student's pick (●).
  function renderMcqOptions(options, correct, picked) {
    const p = picked === "" || picked === undefined || picked === null ? -1 : Number(picked);
    return `<ol type="A" style="margin:4px 0 0;padding-left:22px">${(options || []).map((o, j) =>
      `<li style="${j === Number(correct) ? "color:#15803d;font-weight:700" : j === p ? "color:#b91c1c" : ""}">${esc(o)}${j === Number(correct) ? " ✔" : ""}${j === p ? " ● student" : ""}</li>`).join("")}</ol>
      ${p === -1 && picked !== undefined ? `<div style="color:#64748b;font-size:12px">Not answered</div>` : ""}`;
  }
  // Per-part numbers for the results shown (search applies); a replaced 1st attempt is not counted
  function codingStatsHtml(tests) {
    const rows = ["A", "B", "C", "D", "E", "MA", "MB", "MC", "MD", "ME"].map(p => {
      // one row per student (the sheet can hold stray extra rows): graded first, then submitted, then in progress
      const best = {}, rank = { graded: 0, submitted: 1, in_progress: 2 };
      tests.filter(t => t.part === p && (t.counted !== undefined ? t.counted : t.status !== "replaced")).forEach(t => { // the attempt that counts (best)
        const k = String(t.studentUsn || "").toUpperCase(), o = best[k];
        if (!o || (rank[t.status] ?? 3) < (rank[o.status] ?? 3)) best[k] = t;
      });
      const ts = Object.values(best);
      if (!ts.length) return "";
      const sc = ts.filter(t => t.status === "graded").map(t => Number(t.score || 0)), max = (ts[0] || {}).maxScore || 0;
      const avg = sc.length ? (sc.reduce((a, b) => a + b, 0) / sc.length).toFixed(1) : "–";
      const pass = sc.filter(x => max && x >= max / 2).length;
      return `<div style="padding:12px 14px;border-radius:12px;border:1px solid ${p.length === 2 ? "#a5f3fc" : "#ddd6fe"};background:${p.length === 2 ? "#f8feff" : "#faf5ff"}">
        <div style="font-weight:800;color:${p.length === 2 ? "#155e75" : "#4c1d95"};margin-bottom:6px">${p.length === 2 ? "🧪 Mock Part " + p[1] : "📝 Part " + p}</div>
        <div style="font-size:12.5px;line-height:1.7;color:#334155">
          Attempted <b>${ts.length}</b> · Graded <b>${sc.length}</b> · Pending <b>${ts.length - sc.length}</b><br>
          Average <b>${avg}</b> / ${max} · High <b>${sc.length ? Math.max(...sc) : "–"}</b> · Low <b>${sc.length ? Math.min(...sc) : "–"}</b><br>
          50% or more: <b>${pass}</b> of ${sc.length}</div></div>`;
    }).join("");
    return rows ? `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px;margin-bottom:14px">${rows}</div>` : "";
  }
  function renderCodingResultsPanel() {
    const st = ASSESSMENT_RESULTS_STATE;
    if (st.codingLoading || !st.coding) return `<div class="card" style="padding:20px;margin-bottom:20px">Loading Stage 3 GitHub test results…</div>`;
    const all = st.coding.tests || [];
    const tests = filteredCodingTests();
    const f = st.ghF || {};
    const sel = (key, label, opts) => `<select aria-label="${label}" onchange="setGithubFilter('${key}', this.value)" style="padding:6px 10px;border-radius:999px;border:1.5px solid #cbd5e1;font-size:12.5px;width:auto;min-height:0">${opts.map(([v, t]) => `<option value="${esc(v)}"${String(f[key] || "") === v ? " selected" : ""}>${esc(t)}</option>`).join("")}</select>`;
    const uniq = fn => [...new Set(all.map(fn).filter(Boolean))].sort();
    const status = t => t.status === "graded" ? `<b>${t.score} / ${t.maxScore}</b>` : t.status === "submitted" ? "Being graded" + (t.gradeError ? ` <span title="${esc(t.gradeError)}">⚠</span>` : "") : "In progress";
    return `<div class="card" style="padding:18px 20px;border-radius:14px;border:1.5px solid #ddd6fe;background:#fff;margin-bottom:24px">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:12px">
        <h3 style="margin:0;font-size:16px;font-weight:800">💻 Stage 3 GitHub Test (A 10 MCQ · B 2 of 3 coding · C modify code · 40 marks)</h3>
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
          <button type="button" class="btn secondary" onclick="downloadCodingPdf(false)" style="border-radius:999px;font-weight:700;font-size:12.5px">⬇ PDF</button>
          <button type="button" class="btn secondary" onclick="downloadCodingPdf(true)" style="border-radius:999px;font-weight:700;font-size:12.5px">⬇ PDF with answers</button>
          <button type="button" class="btn secondary" onclick="loadCodingResults()" style="border-radius:999px;font-weight:700;font-size:12.5px">↻ Refresh</button>
        </div>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:12px">
        ${sel("part", "Part", [["", "All parts"]].concat(uniq(t => t.part).map(p => [p, (/^M/.test(p) ? "Mock " + p.slice(1) : "Part " + p)])))}
        ${sel("div", "Division", [["", "All divisions"]].concat(uniq(resultDivision).map(d => [d, "Division " + d])))}
        ${sel("team", "Team", [["", "All teams"]].concat(uniq(t => t.teamId).map(x => [x, x])))}
        ${sel("status", "Status", [["", "All statuses"], ["graded", "Graded"], ["submitted", "Being graded"], ["in_progress", "In progress"], ["replaced", "Replaced attempts"], ["earlier", "Earlier round"]])}
        ${sel("score", "Score", [["", "Any score"], ["lt50", "Below 50%"], ["ge50", "50% and above"], ["ge80", "80% and above"], ["zero", "Zero"]])}
        ${sel("warn", "Warnings", [["", "Any warnings"], ["yes", "With warnings"], ["ended", "Ended by proctoring"]])}
        ${Object.values(f).some(Boolean) ? `<button type="button" class="btn secondary" onclick="setGithubFilter()" style="border-radius:999px;font-size:12px;padding:5px 12px">Clear filters</button>` : ""}
        <span style="color:#64748b;font-size:12.5px">${tests.length} of ${all.length} attempts</span>
      </div>
      ${codingStatsHtml(tests)}
      <div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:13px">
        <thead><tr style="background:#f5f3ff;text-align:left"><th style="padding:8px">Student</th><th style="padding:8px">Part</th><th style="padding:8px">Team</th><th style="padding:8px">Started (IST)</th><th style="padding:8px">Result</th><th style="padding:8px">Warnings</th><th style="padding:8px"></th></tr></thead>
        <tbody>${tests.length ? tests.map(t => `
          <tr style="border-top:1px solid #e2e8f0">
            <td style="padding:8px"><b>${esc(t.studentName || "")}</b><br><span style="color:#64748b">${esc(t.studentUsn)}</span></td>
            <td style="padding:8px">${t.part ? "<b>" + esc(t.part) + "</b> · " : ""}${esc(t.partName || "")}${t.status === "replaced" ? "<br><span style=\"color:#64748b\">1st attempt (replaced)</span>" : t.status === "earlier" ? "<br><span style=\"color:#64748b\">Earlier round</span>" : ""}${t.counted ? "" : t.status === "graded" || t.status === "replaced" || t.status === "earlier" ? "<br><span style=\"color:#b45309\">Not counted (a better attempt counts)</span>" : ""}</td>
            <td style="padding:8px">${esc(t.teamId)}</td>
            <td style="padding:8px">${esc(istTime(t.startedAt))}</td>
            <td style="padding:8px">${status(t)}</td>
            <td style="padding:8px" title="${esc(t.proctorRemarks)}">${t.tabSwitches}${/ended automatically/.test(t.proctorRemarks) ? " (ended)" : ""}${codingEventsText(t) ? `<br><span style="font-size:11.5px;color:#92400e" title="Blocked attempts, not counted as warnings">${esc(codingEventsText(t))}</span>` : ""}</td>
            <td style="padding:8px;white-space:nowrap">
              <button type="button" class="btn secondary" style="padding:4px 10px;font-size:12px" onclick="openCodingResult('${t.testId}')">${st.codingOpenId === t.testId ? "Hide code" : "View code"}</button>
              ${window.isHodRole_() ? `<button type="button" class="btn secondary" style="padding:4px 10px;font-size:12px;color:#b91c1c" onclick="deleteCodingResult('${t.testId}')">Delete</button>` : ""}
            </td>
          </tr>
          ${st.codingOpenId === t.testId ? `<tr><td colspan="7" style="padding:8px 8px 16px">${t.tasks.map((k, i) => `
            <div style="border:1px solid #e2e8f0;border-radius:10px;padding:10px 12px;margin-bottom:10px">
              <div style="display:flex;justify-content:space-between;font-weight:800"><span>${i + 1}. ${esc(k.title)}${k.language ? " · " + esc(k.language) : ""}${k.file ? " · " + esc(k.file) : ""}</span><span>${k.score === null ? "" : k.score + " / " + k.marks}</span></div>
              <div style="white-space:pre-wrap;margin:6px 0;color:#334155">${esc(k.prompt)}</div>
              ${k.type === "mod" ? `<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:6px">
                <div><div style="font-size:11px;font-weight:800;color:#64748b">ORIGINAL SNIPPET</div><pre style="background:#f1f5f9;padding:8px;border-radius:6px;overflow:auto;font-size:12px;margin:2px 0;max-height:320px">${esc(k.snippet || "")}</pre></div>
                <div><div style="font-size:11px;font-weight:800;color:#64748b">STUDENT'S CHANGED CODE</div><pre style="background:#0f172a;color:#e2e8f0;padding:8px;border-radius:6px;overflow:auto;font-size:12px;margin:2px 0;max-height:320px">${esc(k.answer || "(no code)")}</pre></div>
                </div>${k.feedback ? `<div style="margin-top:6px">💬 ${esc(k.feedback)}</div>` : ""}` : k.type === "mcq" ? renderMcqOptions(k.options, k.correctIndex, k.answer) : `<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
                <div><div style="font-size:11px;font-weight:800;color:#64748b">STUDENT'S CODE</div><pre style="background:#0f172a;color:#e2e8f0;padding:8px;border-radius:6px;overflow:auto;font-size:12px;margin:2px 0">${esc(k.answer || "(no code)")}</pre></div>
                <div><div style="font-size:11px;font-weight:800;color:#64748b">REFERENCE SOLUTION</div><pre style="background:#f1f5f9;padding:8px;border-radius:6px;overflow:auto;font-size:12px;margin:2px 0">${esc(k.modelAnswer || "")}</pre></div>
              </div>
              ${k.runs && k.runs.length ? `<div style="margin-top:8px;font-size:12.5px"><div style="font-weight:800;color:#64748b;margin-bottom:4px">RUN LOG (examples, run at marking)</div>${k.runs.map((r, n) => `<div style="margin-bottom:6px"><b style="color:${r.passed ? "#15803d" : "#b91c1c"}">${r.passed ? "✓ Passed" : r.ran ? "✗ Failed" : "⚠ Could not run"} · Example ${n + 1}</b><pre style="margin:2px 0;white-space:pre-wrap;background:#f8fafc;padding:6px 8px;border-radius:6px;font-size:12px">${r.input ? "Input: " + esc(r.input) + "\n" : ""}Expected: ${esc(r.expected)}\nOutput: ${esc(r.output)}${r.error ? "\nError: " + esc(r.error) : ""}</pre></div>`).join("")}</div>` : ""}
              ${k.feedback ? `<div style="margin-top:6px">💬 ${esc(k.feedback)}</div>` : ""}`}
            </div>`).join("")}</td></tr>` : ""}`).join("") : `<tr><td colspan="7" style="padding:16px;text-align:center;color:#64748b">No Stage 3 GitHub tests yet.</td></tr>`}
        </tbody></table></div>
    </div>`;
  }

  // ---- Repo viva questions (RepoQuestions.js): generated in the background from each team's GitHub code ----
  window.loadRepoQuestions = async function () {
    const st = ASSESSMENT_RESULTS_STATE;
    st.repoQLoading = true;
    renderApp();
    try { st.repoQ = await callServer("getRepoQuestions", {}); }
    catch (e) { toast("Could not load repo questions: " + (e.message || e), true); }
    finally { st.repoQLoading = false; renderApp(); }
  };
  window.queueRepoQuestions = async function (teamId) {
    if (!teamId && !confirm("Make the Stage 3 GitHub test set for every team's repo?\n\nIt runs in the background, about 5 teams a minute; existing sets are replaced (tests already started keep their questions).")) return;
    try {
      const res = await callServer("queueRepoQuestions", teamId ? { teamIds: [teamId] } : {});
      toast(res.queued + " team(s) queued" + (res.noLink.length ? "; no repo link: " + res.noLink.join(", ") : "") + ". Press Refresh in a minute or two.");
      await window.loadRepoQuestions();
    } catch (e) { toast(e.message || String(e), true); }
  };
  window.openRepoQuestions = function (tid) {
    ASSESSMENT_RESULTS_STATE.repoQOpenId = ASSESSMENT_RESULTS_STATE.repoQOpenId === tid ? null : tid;
    renderApp();
  };
  function renderRepoQuestionsPanel() {
    const st = ASSESSMENT_RESULTS_STATE;
    if (st.repoQLoading || !st.repoQ) return `<div class="card" style="padding:20px;margin-bottom:20px">Loading repo questions…</div>`;
    const q = (st.ghQuery || "").toLowerCase();
    const teams = (st.repoQ.teams || []).filter(t => !q || String(t.teamId || "").toLowerCase().includes(q))
      .sort((a, b) => String(a.teamId).localeCompare(String(b.teamId)));
    const hod = window.isHodRole_();
    const qList = list => `<ol style="margin:0;padding-left:20px">${list.map(x => `
            <li style="margin-bottom:12px"><b>${esc(x.title || "")}</b> <span style="color:#64748b">(${esc(x.marks || 1)} mark${Number(x.marks) === 1 ? "" : "s"})</span>${x.file ? ` <code style="font-size:11.5px;color:#475569">${esc(x.file)}</code>` : ""}${x.ai ? ` <span style="font-size:11.5px;color:#64748b">· Written by ${esc(x.ai)}${Object.keys(x.starterAi || {}).map(l => `; ${esc(l)} template by ${esc(x.starterAi[l] || "unknown")}`).join("")}</span>` : ""}
              <div style="white-space:pre-wrap;margin-top:3px">${esc(x.prompt || x.question || "")}</div>
              ${x.type === "mcq" ? renderMcqOptions(x.options, x.correctIndex) : x.modelAnswer ? `<pre style="background:#f1f5f9;padding:8px;border-radius:6px;overflow:auto;font-size:12px;margin:4px 0">${esc(x.modelAnswer)}</pre>` : x.expectedAnswer ? `<div style="color:#334155;margin-top:3px">✔ ${esc(x.expectedAnswer)}</div>` : ""}
            </li>`).join("")}</ol>`;
    const status = t => t.status === "done" ? `<b style="color:#15803d">Ready (${t.questions.length} questions)</b>` :
      t.status === "queued" ? "Queued…" + (t.error ? ` <span title="${esc(t.error)}">⚠ retrying</span>` : "") :
      `<span style="color:#b91c1c">${esc(t.error || "error")}</span>`;
    return `<div class="card" style="padding:18px 20px;border-radius:14px;border:1.5px solid #bae6fd;background:#fff;margin-bottom:24px">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:12px">
        <h3 style="margin:0;font-size:16px;font-weight:800">🧠 Stage 3 GitHub test sets (per team: 10 MCQ, 3 coding choices, Part C modify tasks, with answers)</h3>
        <div style="display:flex;gap:8px">
          ${hod ? `<button type="button" class="btn primary" onclick="queueRepoQuestions()" style="border-radius:999px;font-weight:700;font-size:12.5px">Generate for all teams</button>` : ""}
          <button type="button" class="btn secondary" onclick="loadRepoQuestions()" style="border-radius:999px;font-weight:700;font-size:12.5px">↻ Refresh</button>
        </div>
      </div>
      <div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:13px">
        <thead><tr style="background:#f0f9ff;text-align:left"><th style="padding:8px">Team</th><th style="padding:8px">Repository</th><th style="padding:8px">Status</th><th style="padding:8px">Updated (IST)</th><th style="padding:8px"></th></tr></thead>
        <tbody>${teams.length ? teams.map(t => `
          <tr style="border-top:1px solid #e2e8f0">
            <td style="padding:8px"><b>${esc(t.teamId)}</b></td>
            <td style="padding:8px">${t.repoUrl ? `<a href="${esc(t.repoUrl)}" target="_blank" rel="noopener">${esc(String(t.repoUrl).replace(/^https?:\/\/github\.com\//, ""))}</a>` : "–"}</td>
            <td style="padding:8px">${status(t)}${(t.students || []).length ? `<div style="font-size:12px;color:#475569;margin-top:2px">Student sets: ${t.students.filter(s => s.status === "done").length} / ${t.students.length} ready</div>` : ""}</td>
            <td style="padding:8px">${esc(istTime(t.updatedAt))}</td>
            <td style="padding:8px;white-space:nowrap">
              ${t.questions.length ? `<button type="button" class="btn secondary" style="padding:4px 10px;font-size:12px" onclick="openRepoQuestions('${esc(t.teamId)}')">${st.repoQOpenId === t.teamId ? "Hide" : "View questions"}</button>` : ""}
              ${hod ? `<button type="button" class="btn secondary" style="padding:4px 10px;font-size:12px" onclick="queueRepoQuestions('${esc(t.teamId)}')">Regenerate</button>` : ""}
            </td>
          </tr>
          ${st.repoQOpenId === t.teamId ? `<tr><td colspan="5" style="padding:8px 8px 16px">
            <div style="font-weight:800;margin:4px 0 6px">Team set <span style="font-weight:600;color:#64748b">(Part C tasks; Parts A and B for a student whose own set is not made)</span></div>
            ${qList(t.questions)}
            ${(t.students || []).length ? `<div style="font-weight:800;margin:14px 0 6px">Each student's own Parts A and B</div>` + t.students.map(s => `
              <details style="border:1px solid #e2e8f0;border-radius:10px;margin-bottom:8px;padding:6px 10px">
                <summary style="cursor:pointer;font-weight:700">${esc(s.usn)} · ${status(s)} <span style="color:#64748b;font-weight:500">${esc(istTime(s.updatedAt))}</span></summary>
                ${s.questions.length ? qList(s.questions) : ""}
              </details>`).join("") : ""}
          </td></tr>` : ""}`).join("")
          : `<tr><td colspan="5" style="padding:16px;text-align:center;color:#64748b">No questions yet.${hod ? " Press “Generate for all teams”." : ""}</td></tr>`}
        </tbody></table></div>
    </div>`;
  }

  // ---- GitHub Repo Test page (HOD / Faculty): the team test sets and the students' results ----
  let ghSearchTimer = null;
  window.setGithubTab = function (tab) { ASSESSMENT_RESULTS_STATE.ghTab = tab; renderApp(); };
  window.handleGithubSearch = function (v) {
    ASSESSMENT_RESULTS_STATE.ghQuery = String(v || "");
    clearTimeout(ghSearchTimer);
    ghSearchTimer = setTimeout(() => {
      renderApp();
      const box = document.getElementById("githubSearchBox");
      if (box) { box.focus(); box.setSelectionRange(box.value.length, box.value.length); }
    }, 400);
  };
  // ---------- HOD: who changed which stage page, when, and what changed ----------
  const HISTORY_STATE = { data: null, loading: false, team: "", stage: "", from: "", to: "", open: null };
  window.loadStageHistory = async function () {
    const st = HISTORY_STATE;
    st.loading = true; renderApp();
    try { st.data = await callServer("getStageEditHistory", { teamId: st.team, stage: st.stage, from: st.from, to: st.to, limit: 500 }); }
    catch (e) { st.data = { entries: [], error: e.message || String(e) }; }
    finally { st.loading = false; renderApp(); }
  };
  window.setStageHistoryFilter = function (k, v) { v = String(v || "").trim(); HISTORY_STATE[k] = k === "team" ? v.toUpperCase() : v; HISTORY_STATE.open = null; window.loadStageHistory(); };
  // Quick ranges in IST days: 0 = today only, n = the last n days, null = everything
  window.setStageHistoryRange = function (days) {
    const istDay = ms => new Date(ms + 5.5 * 3600000).toISOString().slice(0, 10);
    Object.assign(HISTORY_STATE, days == null ? { from: "", to: "" } : { from: istDay(Date.now() - Math.max(0, days - 1) * 86400000), to: istDay(Date.now()) }, { open: null });
    window.loadStageHistory();
  };
  window.toggleStageHistoryRow = function (i) { HISTORY_STATE.open = HISTORY_STATE.open === i ? null : i; renderApp(); };
  function renderStageHistoryPage() {
    const st = HISTORY_STATE;
    if (!st.data && !st.loading) setTimeout(window.loadStageHistory, 0);
    const ist = t => { const d = new Date(t); return isNaN(d) ? esc(t) : d.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" }); };
    const rows = (st.data && st.data.entries) || [];
    return `<div style="max-width:1200px;margin:0 auto;padding:24px 20px">
      <h1 style="margin:0 0 4px;font-size:1.5rem;font-weight:800">Stage Edit History</h1>
      <p style="margin:0 0 16px;color:#475569">Every save of a team's stage pages: who saved, when, Draft or Submitted, and which fields changed since that team's previous save.</p>
      <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-bottom:14px">
        <input type="search" aria-label="Team" placeholder="Team, e.g. B-11" value="${esc(st.team)}" onchange="setStageHistoryFilter('team', this.value)" style="padding:8px 12px;border-radius:999px;border:1.5px solid #cbd5e1;font-size:13px;min-width:160px">
        <select aria-label="Stage" onchange="setStageHistoryFilter('stage', this.value)" style="padding:8px 12px;border-radius:999px;border:1.5px solid #cbd5e1;font-size:13px">
          <option value="">All stages</option>${[0, 1, 2, 3, 4].map(n => `<option value="${n}" ${st.stage === String(n) ? "selected" : ""}>Stage ${n}</option>`).join("")}
        </select>
        <label style="font-size:12.5px;color:#475569">From <input type="date" aria-label="From date" value="${esc(st.from)}" onchange="setStageHistoryFilter('from', this.value)" style="padding:6px 10px;border-radius:999px;border:1.5px solid #cbd5e1;font-size:13px"></label>
        <label style="font-size:12.5px;color:#475569">To <input type="date" aria-label="To date" value="${esc(st.to)}" onchange="setStageHistoryFilter('to', this.value)" style="padding:6px 10px;border-radius:999px;border:1.5px solid #cbd5e1;font-size:13px"></label>
        ${[["Today", 1], ["Last 3 days", 3], ["Last 7 days", 7], ["All", null]].map(([l, d]) => `<button type="button" class="btn secondary" onclick="setStageHistoryRange(${d})" style="border-radius:999px;font-weight:700;font-size:12px;padding:6px 12px">${l}</button>`).join("")}
        <button type="button" class="btn secondary" onclick="loadStageHistory()" style="border-radius:999px;font-weight:700;font-size:12.5px">↻ Refresh</button>
        ${st.data && !st.loading ? `<span style="font-size:12.5px;color:#64748b">${rows.length} of ${st.data.total || 0} saves shown (newest first)</span>` : ""}
      </div>
      ${st.loading ? `<div class="card" style="padding:20px">Loading edit history…</div>` : st.data && st.data.error ? `<div class="card" style="padding:20px;color:#b91c1c">${esc(st.data.error)}</div>` : `
      <div class="card" style="padding:0;overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:13px">
        <thead><tr style="background:#eff6ff;text-align:left"><th style="padding:9px">When (IST)</th><th style="padding:9px">Team</th><th style="padding:9px">Stage</th><th style="padding:9px">Saved by</th><th style="padding:9px">Status</th><th style="padding:9px">Size</th><th style="padding:9px">Changes</th></tr></thead>
        <tbody>${rows.length ? rows.map((e, i) => `
          <tr style="border-top:1px solid #e2e8f0;cursor:pointer" onclick="toggleStageHistoryRow(${i})">
            <td style="padding:9px;white-space:nowrap">${ist(e.at)}</td>
            <td style="padding:9px"><b>${esc(e.teamId)}</b></td>
            <td style="padding:9px">${esc(String(e.stage))}</td>
            <td style="padding:9px">${e.name ? `<b>${esc(e.name)}</b><br>` : ""}<span style="color:#64748b">${esc(e.by)}</span></td>
            <td style="padding:9px"><span style="padding:2px 10px;border-radius:999px;font-weight:700;font-size:12px;background:${e.status === "Submitted" ? "#dcfce7" : "#f1f5f9"};color:${e.status === "Submitted" ? "#166534" : "#334155"}">${esc(e.status || "-")}</span></td>
            <td style="padding:9px;white-space:nowrap">${Number(e.size || 0).toLocaleString("en-IN")}${e.sizeChange ? ` <span style="font-weight:700;color:${e.sizeChange < 0 ? "#b91c1c" : "#15803d"}">(${e.sizeChange < 0 ? "−" : "+"}${Math.abs(e.sizeChange).toLocaleString("en-IN")})</span>` : ""}</td>
            <td style="padding:9px">${e.first ? "First save" : e.changedCount ? `${e.changedCount} field(s): ${esc(e.changes.map(c => c.field).slice(0, 4).join(", "))}${e.changedCount > 4 ? "…" : ""} <span style="color:#2563eb">${st.open === i ? "▴" : "▾"}</span>` : "No change"}</td>
          </tr>
          ${st.open === i && e.changes.length ? `<tr><td colspan="7" style="padding:0 12px 14px;background:#f8fafc">${e.changes.map(c => `
            <div style="padding:8px 0;border-bottom:1px solid #e2e8f0"><div style="font-weight:800;font-size:12.5px;margin-bottom:4px">${esc(c.field)}</div>
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;font-size:12px">
                <div style="background:#fef2f2;border-radius:6px;padding:6px 8px;white-space:pre-wrap;word-break:break-word"><b>Before:</b> ${esc(c.before || "(empty)")}</div>
                <div style="background:#f0fdf4;border-radius:6px;padding:6px 8px;white-space:pre-wrap;word-break:break-word"><b>After:</b> ${esc(c.after || "(empty)")}</div>
              </div></div>`).join("")}</td></tr>` : ""}`).join("") : `<tr><td colspan="7" style="padding:16px;color:#64748b">No saves found.</td></tr>`}</tbody>
      </table></div>`}
    </div>`;
  }

  function renderGithubTestPage() {
    const st = ASSESSMENT_RESULTS_STATE;
    const tab = st.ghTab || "sets";
    if (tab === "sets" && !st.repoQ && !st.repoQLoading) setTimeout(window.loadRepoQuestions, 0);
    if (tab === "results" && !st.coding && !st.codingLoading) setTimeout(window.loadCodingResults, 0);
    const tabBtn = (id, label) => `<button type="button" role="tab" aria-selected="${tab === id}" onclick="setGithubTab('${id}')" style="padding:9px 18px;border-radius:999px;font-weight:700;font-size:13px;cursor:pointer;border:1.5px solid ${tab === id ? "#2563eb" : "#cbd5e1"};background:${tab === id ? "#2563eb" : "#fff"};color:${tab === id ? "#fff" : "#0f172a"}">${label}</button>`;
    return `<div style="max-width:1200px;margin:0 auto;padding:24px 20px">
      <h1 style="margin:0 0 4px;font-size:1.5rem;font-weight:800">GitHub Repo Test</h1>
      <p style="margin:0 0 16px;color:#475569">Stage 3 has 3 separate parts from each team's GitHub code: A 10 MCQs (10 min, 10 marks), B 3 coding questions, answer any 2 (45 min, 20 marks), C change a real snippet of their code in the test editor, checked by AI (45 min, 10 marks). Total 40.</p>
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:16px">
        <div role="tablist" style="display:flex;gap:8px">${tabBtn("sets", "🧠 Test Sets")}${tabBtn("results", "💻 Student Results")}</div>
        <input id="githubSearchBox" type="search" aria-label="Search by team, student or USN" placeholder="Search team, student or USN…" value="${esc(st.ghQuery || "")}" oninput="handleGithubSearch(this.value)" style="padding:8px 12px;border-radius:999px;border:1.5px solid #cbd5e1;min-width:260px;font-size:13px">
      </div>
      ${tab === "sets" ? renderRepoQuestionsPanel() : renderCodingResultsPanel()}
    </div>`;
  }

  window.clearAssessmentFilters = function () {
    Object.assign(ASSESSMENT_RESULTS_STATE, { filterStage: "all", filterDivision: "all", filterStatus: "all", filterPersona: "all", searchQuery: "" });
    renderApp();
  };

  window.setAssessmentStageFilter = function (stg) {
    ASSESSMENT_RESULTS_STATE.filterStage = String(stg);
    renderApp();
  };

  window.setAssessmentPersonaFilter = function (pid) {
    ASSESSMENT_RESULTS_STATE.filterPersona = String(pid);
    renderApp();
  };

  // Division = the letter of the team id (A-01 -> A, B-04 -> B).
  function resultDivision(r) {
    return String(r.teamId || "").toUpperCase().replace(/^(PROJ|TEAM)[-_\s]?/, "").charAt(0);
  }
  window.setAssessmentDivisionFilter = function (d) {
    ASSESSMENT_RESULTS_STATE.filterDivision = String(d);
    renderApp();
  };

  window.setAssessmentStatusFilter = function (st) {
    ASSESSMENT_RESULTS_STATE.filterStatus = String(st);
    renderApp();
  };

  // Filters the loaded list only; redraws once typing pauses, then puts the cursor back in the box.
  let assessmentSearchTimer = null;
  window.handleAssessmentSearch = function (q) {
    clearTimeout(assessmentSearchTimer);
    assessmentSearchTimer = setTimeout(function () {
      ASSESSMENT_RESULTS_STATE.searchQuery = String(q || "").trim().toLowerCase();
      renderApp();
      const box = document.getElementById("assessmentSearchBox");
      if (box) { box.focus(); box.setSelectionRange(box.value.length, box.value.length); }
    }, 400);
  };

  // While the results page is open (no test opened), fetch new results every 5 minutes.
  setInterval(function () {
    const st = ASSESSMENT_RESULTS_STATE;
    if (st.loaded && !st.loading && !st.selectedResult && document.getElementById("assessmentSearchBox")) {
      window.refreshAssessmentResults(true);
    }
  }, 5 * 60 * 1000);

  window.deleteVivaTest = async function (idx) {
    const r = (ASSESSMENT_RESULTS_STATE.filteredResults || [])[idx];
    if (!r || !r.allocationId) return;
    if (!confirm("Delete this test?\n\n" + (r.studentName || r.studentUsn) + " (" + r.studentUsn + "), Stage " + r.stage + ", " + (r.persona || "") +
      "\n\nAll answers and marks of this test are removed (a copy is kept in the DeletedVivaTests sheet). The student can then take it again with new questions.")) return;
    try {
      await callServer("adminDeleteVivaTest", { allocationId: r.allocationId });
      toast("Test deleted. " + (r.studentName || r.studentUsn) + " can take it again.");
      await window.refreshAssessmentResults();
    } catch (e) {
      toast("Could not delete the test: " + (e.message || e), true);
    }
  };

  // The list has light question fields only; the full answers of one test are loaded when it is opened.
  async function loadFullResult(allocationId) {
    const res = await callServer("getAssessmentResults", { allocationId: allocationId });
    return ((res && res.results) || [])[0] || null;
  }

  window.openAssessmentAuditModal = async function (idx) {
    const row = (ASSESSMENT_RESULTS_STATE.filteredResults || [])[idx];
    if (!row) return;
    ASSESSMENT_RESULTS_STATE.selectedResult = Object.assign({}, row, { _loading: true });
    renderApp();
    try {
      const full = await loadFullResult(row.allocationId);
      if (!ASSESSMENT_RESULTS_STATE.selectedResult || ASSESSMENT_RESULTS_STATE.selectedResult.allocationId !== row.allocationId) return; // closed meanwhile
      if (!full) throw new Error("this test was not found.");
      ASSESSMENT_RESULTS_STATE.selectedResult = full;
    } catch (e) {
      ASSESSMENT_RESULTS_STATE.selectedResult = null;
      toast("Could not open the answers: " + (e.message || e), true);
    }
    renderApp();
  };

  // Faculty / HOD: set the mark of one descriptive question (0, 0.5 or 1) with a reason.
  window.saveDescriptiveMark = async function (qIndex) {
    const sr = ASSESSMENT_RESULTS_STATE.selectedResult;
    const q = sr && (sr.questions || [])[qIndex];
    if (!q || !q.attemptId) return toast("This answer cannot be edited.", true);
    const score = Number(document.getElementById("ovr-score-" + qIndex)?.value);
    const reason = (document.getElementById("ovr-reason-" + qIndex)?.value || "").trim();
    if (!reason) return toast("Please enter a reason for changing the mark.", true);
    try {
      const res = await callServer("overrideFacultyDescriptiveScore", {
        attemptId: q.attemptId, newScore: score, reason: reason, studentUsn: sr.studentUsn, questionId: q.questionId
      });
      toast("Mark saved: " + score + " / 1 (was " + res.originalScore + ").");
      const allocationId = sr.allocationId;
      await window.refreshAssessmentResults();
      ASSESSMENT_RESULTS_STATE.selectedResult = await loadFullResult(allocationId);
      renderApp();
    } catch (e) {
      toast(e.message || String(e), true);
    }
  };

  // Faculty / HOD: grade a keyword-fallback answer again with the AI (one request at a time).
  window.regradeDescriptiveWithAi = async function (qIndex) {
    const sr = ASSESSMENT_RESULTS_STATE.selectedResult;
    const q = sr && (sr.questions || [])[qIndex];
    if (!q || !q.attemptId || ASSESSMENT_RESULTS_STATE.regradingId) return;
    ASSESSMENT_RESULTS_STATE.regradingId = q.attemptId;
    renderApp();
    try {
      const res = await callServer("regradeDescriptiveAttempt", { attemptId: q.attemptId });
      toast(res.message || "Re-graded.", !res.regraded);
      if (res.regraded) {
        const allocationId = sr.allocationId;
        await window.refreshAssessmentResults();
        ASSESSMENT_RESULTS_STATE.selectedResult = await loadFullResult(allocationId);
      }
    } catch (e) {
      toast(e.message || String(e), true);
    } finally {
      ASSESSMENT_RESULTS_STATE.regradingId = null;
      renderApp();
    }
  };

  window.closeAssessmentAuditModal = function () {
    ASSESSMENT_RESULTS_STATE.selectedResult = null;
    renderApp();
  };

  // Times are stored in UTC (ISO); the department reads them in IST (UTC+5:30, no daylight saving).
  function istTime(v) {
    const t = Date.parse(String(v || ""));
    if (isNaN(t)) return String(v || "").slice(0, 16).replace("T", " ");
    return new Date(t + 330 * 60000).toISOString().slice(0, 16).replace("T", " ") + " IST";
  }
  window.__istTime = istTime; // for tests

  function renderAssessmentResultsPage() {
    if (!ASSESSMENT_RESULTS_STATE.loaded && !ASSESSMENT_RESULTS_STATE.loading) {
      setTimeout(window.refreshAssessmentResults, 10);
      return `
        <div class="card" style="max-width:800px;margin:40px auto;text-align:center;padding:50px 24px;border:1.5px solid #cbd5e1;border-radius:18px;background:#ffffff">
          <div style="font-size:42px;margin-bottom:16px;animation:mentorPulse 1.5s infinite">📋</div>
          <h2 style="margin:0 0 8px;font-size:1.45rem;font-weight:800;color:#0f172a">Loading Assessment & Viva Defense Gradebook...</h2>
          <p style="color:#64748b;font-size:.9rem;margin:0 auto 20px;max-width:480px">Retrieving real-time viva scores, disjoint question allocations, and AI rubric grading records from master database...</p>
          <div style="width:240px;height:6px;background:#e2e8f0;border-radius:999px;margin:0 auto;overflow:hidden;position:relative">
            <div style="width:50%;height:100%;background:#2563eb;border-radius:999px;position:absolute;animation:indeterminate 1.4s infinite ease-in-out"></div>
          </div>
        </div>
      `;
    }

    if (ASSESSMENT_RESULTS_STATE.loading) {
      return `
        <div class="card" style="max-width:800px;margin:40px auto;text-align:center;padding:50px 24px;border:1.5px solid #cbd5e1;border-radius:18px;background:#ffffff">
          <div style="font-size:42px;margin-bottom:16px;animation:mentorPulse 1.5s infinite">⏳</div>
          <h2 style="margin:0 0 8px;font-size:1.45rem;font-weight:800;color:#0f172a">Synchronizing Assessment Records...</h2>
          <p style="color:#64748b;font-size:.9rem;margin:0 auto">Please wait while the latest student defense attempts and evaluations are compiled.</p>
        </div>
      `;
    }

    const data = ASSESSMENT_RESULTS_STATE.data || { teams: [], results: [] };
    const allResults = data.results || [];

    // Filter results
    const teamFilter = ASSESSMENT_RESULTS_STATE.teamFilter;
    const filtered = allResults.filter(r => {
      if (teamFilter && !teamFilter.teams.includes(String(r.teamId || "").toUpperCase().replace(/^(PROJ|TEAM)[-_\s]?/, "").replace(/[^A-Z0-9]/g, ""))) {
        return false;
      }
      if (ASSESSMENT_RESULTS_STATE.filterStage !== "all" && String(r.stage) !== ASSESSMENT_RESULTS_STATE.filterStage) {
        return false;
      }
      const division = ASSESSMENT_RESULTS_STATE.filterDivision || "all";
      if (division !== "all" && resultDivision(r) !== division) return false;
      if (ASSESSMENT_RESULTS_STATE.filterPersona !== "all" && String(r.personaId).toLowerCase() !== ASSESSMENT_RESULTS_STATE.filterPersona.toLowerCase()) {
        return false;
      }
      if (ASSESSMENT_RESULTS_STATE.filterStatus !== "all") {
        const done = r.isCompleted === true || r.status === "Completed";
        if ((ASSESSMENT_RESULTS_STATE.filterStatus === "completed") !== done) return false;
      }
      if (ASSESSMENT_RESULTS_STATE.searchQuery) {
        const q = ASSESSMENT_RESULTS_STATE.searchQuery;
        const matchName = String(r.studentName || "").toLowerCase().includes(q);
        const matchUsn = String(r.studentUsn || "").toLowerCase().includes(q);
        const matchTeam = String(r.teamId || "").toLowerCase().includes(q);
        const matchGuide = String(r.guideName || "").toLowerCase().includes(q);
        if (!matchName && !matchUsn && !matchTeam && !matchGuide) return false;
      }
      return true;
    });

    ASSESSMENT_RESULTS_STATE.filteredResults = filtered;

    // Aggregates
    const totalCount = allResults.length;
    const completedCount = allResults.filter(r => r.status === "Completed").length;
    const pendingCount = totalCount - completedCount;
    const totalScoreSum = allResults.filter(r => r.status === "Completed").reduce((acc, r) => acc + (Number(r.score) || 0), 0);
    const avgScore = completedCount > 0 ? (totalScoreSum / completedCount).toFixed(1) : "0.0";
    const avgPct = completedCount > 0 ? Math.round((Number(avgScore) / 10) * 100) : 0;

    const isFacultyOrHod = APP.role === "Faculty" || APP.role === "HOD" || (APP.session && (APP.session.role === "Faculty" || APP.session.role === "HOD"));
    // HOD view: only headings, labels and data (no captions, no Status column)
    const hideCaptions = window.isHodRole_();
    const roleTitle = isFacultyOrHod ? "Viva Results" : "My Viva Results";
    const roleSubtitle = isFacultyOrHod
      ? "Grounded viva defense scores, disjoint question allocations, and student defense audits for your assigned capstone teams."
      : "Live examination records, individual student scores, and question reviews for your capstone project team.";

    // Modal Markup
    let modalHtml = "";
    if (ASSESSMENT_RESULTS_STATE.selectedResult && ASSESSMENT_RESULTS_STATE.selectedResult._loading) {
      modalHtml = `<div style="position:fixed;inset:0;background:rgba(15,23,42,0.65);z-index:9999;display:flex;align-items:center;justify-content:center;padding:20px">
          <div style="background:#ffffff;border-radius:16px;padding:28px 36px;text-align:center;font-weight:700;color:#0f172a">Loading answers of ${esc(ASSESSMENT_RESULTS_STATE.selectedResult.studentName || "")}…
            <div style="margin-top:14px"><button type="button" class="btn secondary" onclick="closeAssessmentAuditModal()">Cancel</button></div>
          </div></div>`;
    } else if (ASSESSMENT_RESULTS_STATE.selectedResult) {
      const sr = ASSESSMENT_RESULTS_STATE.selectedResult;
      const questions = sr.questions || [];
      const isMastery = sr.percentage >= 80;

      modalHtml = `
        <div style="position:fixed;inset:0;background:rgba(15,23,42,0.65);backdrop-filter:blur(4px);z-index:9999;display:flex;align-items:center;justify-content:center;padding:20px;animation:fadeIn .2s ease">
          <div style="background:#ffffff;border-radius:20px;max-width:880px;width:100%;max-height:90vh;display:flex;flex-direction:column;box-shadow:0 25px 60px rgba(0,0,0,0.25);overflow:hidden">
            <!-- Modal Header -->
            <div style="padding:22px 28px;background:linear-gradient(135deg, #1e293b, #0f172a);color:#ffffff;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:14px">
              <div>
                <div style="display:flex;align-items:center;gap:8px;margin-bottom:6px">
                  <span class="tag blue" style="background:#3b82f6;color:#ffffff;font-weight:700">Team ${esc(sr.teamId)}</span>
                  <span class="tag gray" style="background:rgba(255,255,255,0.15);color:#f8fafc">Stage ${esc(sr.stage)}</span>
                  <span class="tag blue" style="background:rgba(96,165,250,0.2);color:#93c5fd">${esc(sr.personaName)}</span>
                </div>
                <h2 style="margin:0;font-size:1.35rem;font-weight:800;color:#ffffff">
                  ${esc(sr.studentName)} <span style="font-weight:500;font-size:1.05rem;color:#94a3b8">(${esc(sr.studentUsn)})</span>
                </h2>
                <div style="font-size:12.5px;color:#cbd5e1;margin-top:3px">${esc(sr.projectTitle)}</div>
                ${sr.proctorRemarks ? `<div style="margin-top:6px;font-size:12.5px;font-weight:700;color:#fca5a5">⚠ ${esc(sr.proctorRemarks)}</div>` : ""}
              </div>
              <div style="display:flex;align-items:center;gap:14px">
                <div style="text-align:right">
                  <div style="font-size:11px;text-transform:uppercase;color:#94a3b8;font-weight:700;letter-spacing:0.04em">Defense Score</div>
                  <div style="font-size:1.6rem;font-weight:800;color:${isMastery ? '#4ade80' : '#60a5fa'}">
                    ${sr.score} / ${sr.maxScore || 10} <span style="font-size:.9rem;font-weight:600">(${sr.percentage}%)</span>
                  </div>
                  <div style="font-size:12px;color:#cbd5e1;margin-top:2px">
                    MCQ ${sr.mcqScore !== undefined ? sr.mcqScore : "—"} / ${sr.mcqTotal || 5} · Descriptive ${sr.descScore !== undefined ? sr.descScore : "—"} / ${sr.descTotal || 5} · Attempted ${sr.attempted !== undefined ? sr.attempted : "—"} / ${sr.attemptedMax || 10}
                  </div>
                </div>
                <button type="button" onclick="closeAssessmentAuditModal()" style="background:rgba(255,255,255,0.12);border:none;color:#ffffff;width:36px;height:36px;border-radius:50%;display:flex;align-items:center;justify-content:center;cursor:pointer;font-size:18px;font-weight:700;transition:background 0.15s ease" onmouseover="this.style.background='rgba(255,255,255,0.25)'" onmouseout="this.style.background='rgba(255,255,255,0.12)'">✕</button>
              </div>
            </div>

            <!-- Modal Content (Question Audit) -->
            <div style="padding:24px 28px;overflow-y:auto;flex:1;display:flex;flex-direction:column;gap:18px;background:#f8fafc">
              <div style="display:flex;align-items:center;justify-content:space-between;border-bottom:1.5px solid #e2e8f0;padding-bottom:12px">
                <span style="font-size:13.5px;font-weight:800;color:#0f172a">Assigned Questions (${questions.length}) · ${esc(sr.status || "")}</span>
                <span style="font-size:12px;color:#64748b">Submitted on ${esc(sr.submittedAt || "Recent Session")}</span>
              </div>

              ${questions.length === 0 ? `
                <div style="text-align:center;padding:36px;color:#64748b">No question breakdown available for this attempt.</div>
              ` : questions.map((q, qIndex) => {
                if (q.type === "descriptive") {
                  const sc = Number(q.scoreAwarded || 0);
                  const tone = sc >= 1 ? ["#bbf7d0", "green"] : (sc > 0 ? ["#fde68a", "amber"] : ["#fecaca", "red"]);
                  return `
                    <div style="background:#ffffff;border:1.5px solid ${tone[0]};border-radius:14px;padding:18px 20px">
                      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;margin-bottom:10px">
                        <div style="font-size:14px;font-weight:700;color:#0f172a;line-height:1.45">
                          <span style="display:inline-block;padding:2px 8px;border-radius:6px;background:#f5f3ff;color:#6d28d9;font-size:11.5px;font-weight:800;margin-right:6px">D${qIndex + 1}</span>
                          ${esc(q.questionText)}
                        </div>
                        <span class="tag ${tone[1]}" style="font-weight:800;flex-shrink:0;padding:4px 10px">${q.attemptsCount ? sc + " / 1 Mark" : "Not attempted"}</span>
                      </div>
                      <div style="font-size:13px;color:#334155;line-height:1.5;margin-bottom:8px"><b>Student answer:</b> ${esc(q.answer || "—")}</div>
                      <div style="font-size:12px;color:#64748b;margin-bottom:8px">Attempts used: ${q.attemptsCount || 0} / 3${q.grader ? " · Graded by: " + (q.grader === "ai" ? "AI" : "keyword fallback (check manually)") : ""}</div>
                      ${q.needsReview ? `<div style="background:#fff7ed;border:1px solid #fdba74;padding:8px 12px;border-radius:8px;font-size:12.5px;color:#9a3412;margin-bottom:8px;font-weight:700;display:flex;align-items:center;gap:10px;flex-wrap:wrap">
                        <span>⚠ Needs faculty review: this answer was not graded by AI (keyword fallback, or the grading did not finish)${(APP.role === "Faculty" || APP.role === "HOD") ? ". Re-grade it with AI or set the mark below." : "."}</span>
                        ${(APP.role === "Faculty" || APP.role === "HOD") && q.attemptId ? `<button type="button" class="btn secondary" ${ASSESSMENT_RESULTS_STATE.regradingId ? "disabled" : ""} style="padding:4px 12px;font-size:12px;font-weight:800;margin-left:auto" onclick="regradeDescriptiveWithAi(${qIndex})">${ASSESSMENT_RESULTS_STATE.regradingId === q.attemptId ? "Re-grading… ⏳" : "Re-grade with AI ↻"}</button>` : ""}
                      </div>` : ""}
                      ${q.duplicateOf ? `<div style="background:#fef2f2;border:1px solid #fca5a5;padding:6px 10px;border-radius:8px;font-size:12.5px;color:#991b1b;margin-bottom:8px;font-weight:700">⚠ Same answer as D${q.duplicateOf}: likely a reused answer, review this mark.</div>` : ""}
                      ${q.hint && (APP.role === "Faculty" || APP.role === "HOD") ? `<div style="background:#fffbeb;padding:8px 12px;border-radius:8px;font-size:12.5px;color:#92400e;margin-bottom:8px"><b>Evaluation:</b> ${esc(q.hint)}</div>` : ""}
                      ${q.expectedAnswer ? `<div style="background:#ecfdf5;padding:8px 12px;border-radius:8px;font-size:12.5px;color:#166534"><b>Model answer:</b> ${esc(q.expectedAnswer)}</div>` : ""}
                      ${q.facultyEdited ? `<div style="margin-top:8px;font-size:12px;font-weight:800;color:#6d28d9">✎ Mark edited by faculty</div>` : ""}
                      ${(APP.role === "Faculty" || APP.role === "HOD") ? (q.attemptId ? `
                        <div style="margin-top:10px;padding:10px 12px;border:1px dashed #c4b5fd;border-radius:8px;background:#faf5ff;display:flex;gap:8px;flex-wrap:wrap;align-items:center">
                          <b style="font-size:12.5px;color:#5b21b6">Edit mark:</b>
                          <select id="ovr-score-${qIndex}" style="padding:6px 8px;border-radius:6px;border:1px solid #c4b5fd">
                            ${[0, 0.5, 1].map(v => `<option value="${v}" ${Number(q.scoreAwarded) === v ? "selected" : ""}>${v} / 1</option>`).join("")}
                          </select>
                          <input id="ovr-reason-${qIndex}" placeholder="Reason (required)" style="flex:1;min-width:180px;padding:6px 8px;border-radius:6px;border:1px solid #c4b5fd">
                          <button type="button" class="btn primary" style="padding:6px 14px;font-size:12.5px" onclick="saveDescriptiveMark(${qIndex})">Save mark</button>
                        </div>` : `<div class="muted" style="margin-top:8px;font-size:12px">Not attempted, so there is no mark to edit.</div>`) : ""}
                    </div>
                  `;
                }
                const picked = q.selectedAnswer;
                const correct = q.correctIndex;
                const isCorrect = q.isCorrect;

                return `
                  <div style="background:#ffffff;border:1.5px solid ${isCorrect ? '#bbf7d0' : '#fecaca'};border-radius:14px;padding:18px 20px;box-shadow:0 2px 8px rgba(0,0,0,0.03)">
                    <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;margin-bottom:12px">
                      <div style="font-size:14px;font-weight:700;color:#0f172a;line-height:1.45">
                        <span style="display:inline-block;padding:2px 8px;border-radius:6px;background:#eff6ff;color:#1e40af;font-size:11.5px;font-weight:800;margin-right:6px">Q${qIndex + 1}</span>
                        ${esc(q.questionText)}
                      </div>
                      <span class="tag ${isCorrect ? 'green' : 'red'}" style="font-weight:800;flex-shrink:0;padding:4px 10px">
                        ${isCorrect ? '✓ 1.0 Mark' : (q.attemptsCount === 0 ? 'Not attempted' : '✗ 0.0 Marks')}${q.attemptsCount ? ` · ${q.attemptsCount} attempt(s)` : ""}
                      </span>
                    </div>

                    <!-- Options -->
                    <div style="display:flex;flex-direction:column;gap:6px;margin-bottom:14px">
                      ${(q.options || []).map((opt, optIdx) => {
                        const isStudentChoice = (picked !== null && Number(picked) === optIdx);
                        const isTheCorrectChoice = (Number(correct) === optIdx);

                        let optBg = "#f8fafc";
                        let optBorder = "#e2e8f0";
                        let optColor = "#334155";
                        let badge = "";

                        if (isStudentChoice && isTheCorrectChoice) {
                          optBg = "#ecfdf5";
                          optBorder = "#86efac";
                          optColor = "#065f46";
                          badge = `<span style="font-size:11px;font-weight:800;color:#16a34a;margin-left:auto">✓ Student Answer (Correct)</span>`;
                        } else if (isStudentChoice && !isTheCorrectChoice) {
                          optBg = "#fef2f2";
                          optBorder = "#fca5a5";
                          optColor = "#991b1b";
                          badge = `<span style="font-size:11px;font-weight:800;color:#dc2626;margin-left:auto">✗ Student Answer (Incorrect)</span>`;
                        } else if (!isStudentChoice && isTheCorrectChoice) {
                          optBg = "#f0fdf4";
                          optBorder = "#86efac";
                          optColor = "#166534";
                          badge = `<span style="font-size:11px;font-weight:800;color:#16a34a;margin-left:auto">Correct Option</span>`;
                        }

                        return `
                          <div style="display:flex;align-items:center;padding:9px 14px;border-radius:8px;background:${optBg};border:1.5px solid ${optBorder};color:${optColor};font-size:13px;line-height:1.4">
                            <span style="font-weight:700;width:24px;flex-shrink:0">${String.fromCharCode(65 + optIdx)}.</span>
                            <span style="flex:1">${esc(opt)}</span>
                            ${badge}
                          </div>
                        `;
                      }).join("")}
                    </div>

                    <!-- Technical Rationale -->
                    <div style="background:#f1f5f9;border-left:3.5px solid #2563eb;padding:10px 14px;border-radius:0 8px 8px 0;font-size:12.5px;color:#334155;line-height:1.45">
                      <strong style="color:#0f172a;display:block;margin-bottom:3px">💡 Technical Grounding & Explanation:</strong>
                      ${esc(q.explanation || "Question synthesized from team deliverables.")}
                      ${q.sourceRef ? `<div style="font-size:11px;color:#64748b;margin-top:4px"><b>Deliverable Section:</b> ${esc(q.sourceRef)}</div>` : ""}
                    </div>
                  </div>
                `;
              }).join("")}
            </div>

            <!-- Modal Footer -->
            <div style="padding:16px 28px;background:#ffffff;border-top:1.5px solid #e2e8f0;display:flex;align-items:center;justify-content:space-between">
              <span style="font-size:12px;color:#64748b">Verified by AI Viva Assessment Engine • Evaluation stored in master sheet</span>
              <button type="button" class="btn secondary" onclick="closeAssessmentAuditModal()" style="padding:8px 20px;font-weight:700;border-radius:8px">Close Audit</button>
            </div>
          </div>
        </div>
      `;
    }

    return `
      ${modalHtml}
      <div style="padding:28px 32px;max-width:1440px;margin:0 auto">
        
        <!-- Page Header -->
        <div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:16px;margin-bottom:24px">
          <div>
            ${hideCaptions ? "" : `<div style="display:flex;align-items:center;gap:8px;margin-bottom:6px">
              <span class="tag blue" style="font-size:12px;font-weight:800;padding:4px 10px">AI Examination</span>
              <span class="tag gray" style="font-size:12px;font-weight:600;padding:4px 10px">Examination Registry</span>
            </div>`}
            <h1 style="margin:0 0 6px;font-size:1.75rem;font-weight:800;color:#0f172a;letter-spacing:-0.02em">
              ${esc(roleTitle)}
            </h1>
            ${hideCaptions ? "" : `<p style="margin:0;font-size:.92rem;color:#64748b;max-width:680px;line-height:1.5">
              ${esc(roleSubtitle)}
            </p>`}
            ${ASSESSMENT_RESULTS_STATE.teamFilter ? `
              <div style="margin-top:8px;display:inline-flex;align-items:center;gap:8px;padding:5px 12px;border-radius:999px;background:#eff6ff;border:1px solid #bfdbfe;font-size:12.5px;font-weight:700;color:#1e40af">
                Showing: students of ${esc(ASSESSMENT_RESULTS_STATE.teamFilter.label)}
                <button type="button" onclick="clearResultsTeamFilter()" style="border:none;background:none;cursor:pointer;color:#1e40af;font-weight:800">✕ Show all</button>
              </div>` : ""}
          </div>
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
            <button type="button" class="btn secondary" onclick="refreshAssessmentResults()" style="display:inline-flex;align-items:center;gap:6px;padding:9px 18px;border-radius:999px;font-weight:700;font-size:13px;border:1.5px solid #cbd5e1;background:#ffffff">
              <span>↻ Refresh</span>
            </button>
            ${window.isHodRole_() ? `<button type="button" class="btn secondary" onclick="downloadResultsPdf()" title="Save the results table below (with the current filters) as a PDF" style="display:inline-flex;align-items:center;gap:6px;padding:9px 18px;border-radius:999px;font-weight:700;font-size:13px;border:1.5px solid #cbd5e1;background:#ffffff">
              <span>⬇ Download PDF</span>
            </button>
            <button type="button" class="btn secondary" onclick="downloadResultsPdfWithAnswers()" ${ASSESSMENT_RESULTS_STATE.pdfLoading ? "disabled" : ""} title="Each filtered student's questions, answers and marks (one student per page)" style="display:inline-flex;align-items:center;gap:6px;padding:9px 18px;border-radius:999px;font-weight:700;font-size:13px;border:1.5px solid #cbd5e1;background:#ffffff">
              <span>${ASSESSMENT_RESULTS_STATE.pdfLoading ? "Loading answers " + esc(ASSESSMENT_RESULTS_STATE.pdfLoading) + "…" : "⬇ PDF with answers"}</span>
            </button>` : ""}
            <button type="button" class="btn primary" onclick="switchPage('mentor')" style="display:inline-flex;align-items:center;gap:6px;padding:9px 20px;border-radius:999px;font-weight:700;font-size:13px;background:#2563eb;color:#ffffff;box-shadow:0 4px 12px rgba(37,99,235,0.25)">
              <span>AI Mentor</span>
              <span>→</span>
            </button>
          </div>
        </div>


        <!-- Summary cards -->
        <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(200px, 1fr));gap:14px;margin-bottom:20px">
          ${[
            ["Tests started", totalCount, "#334155", "#e2e8f0", ""],
            ["Completed", completedCount, "#15803d", "#86efac", totalCount ? Math.round((completedCount / totalCount) * 100) + "% of started" : ""],
            ["In progress", pendingCount, "#c2410c", "#fdba74", ""],
            ["Average score", avgScore + " / 10", "#1d4ed8", "#93c5fd", completedCount ? "over " + completedCount + " completed" : ""]
          ].map(([label, value, color, accent, note]) => `
            <div class="card" style="margin:0;padding:16px 18px;border-radius:14px;border:1.5px solid #e2e8f0;border-top:4px solid ${accent};background:#ffffff">
              <div style="font-size:12px;font-weight:700;color:#64748b">${label}</div>
              <div style="font-size:1.75rem;font-weight:800;color:${color};margin-top:2px;line-height:1.2">${value}</div>
              ${note ? `<div style="font-size:12px;color:#64748b;margin-top:2px">${note}</div>` : ""}
            </div>`).join("")}
        </div>

        <!-- Filter & Search Controls Bar -->
        <div class="card" style="padding:16px 20px;border-radius:14px;border:1.5px solid #e2e8f0;background:#ffffff;margin-bottom:20px;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px">
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;flex:1">
            <div style="display:flex;align-items:center;gap:6px">
              <label style="font-size:12.5px;font-weight:700;color:#475569">Stage:</label>
              <select onchange="setAssessmentStageFilter(this.value)" style="padding:6px 12px;border-radius:8px;border:1.5px solid #cbd5e1;font-size:13px;font-weight:600;background:#ffffff;color:#0f172a;cursor:pointer">
                <option value="all" ${ASSESSMENT_RESULTS_STATE.filterStage === "all" ? "selected" : ""}>All Stages (0–4)</option>
                <option value="0" ${ASSESSMENT_RESULTS_STATE.filterStage === "0" ? "selected" : ""}>Stage 0</option>
                <option value="1" ${ASSESSMENT_RESULTS_STATE.filterStage === "1" ? "selected" : ""}>Stage 1</option>
                <option value="2" ${ASSESSMENT_RESULTS_STATE.filterStage === "2" ? "selected" : ""}>Stage 2</option>
                <option value="3" ${ASSESSMENT_RESULTS_STATE.filterStage === "3" ? "selected" : ""}>Stage 3</option>
                <option value="4" ${ASSESSMENT_RESULTS_STATE.filterStage === "4" ? "selected" : ""}>Stage 4</option>
              </select>
            </div>

            ${isFacultyOrHod ? `<div style="display:flex;align-items:center;gap:6px">
              <label style="font-size:12.5px;font-weight:700;color:#475569">Division:</label>
              <select onchange="setAssessmentDivisionFilter(this.value)" style="padding:6px 12px;border-radius:8px;border:1.5px solid #cbd5e1;font-size:13px;font-weight:600;background:#ffffff;color:#0f172a;cursor:pointer">
                ${[["all", "All Divisions"], ["A", "Division A"], ["B", "Division B"]].map(([v, l]) => `<option value="${v}" ${(ASSESSMENT_RESULTS_STATE.filterDivision || "all") === v ? "selected" : ""}>${l}</option>`).join("")}
              </select>
            </div>` : ""}


            <div style="display:flex;align-items:center;gap:6px">
              <label style="font-size:12.5px;font-weight:700;color:#475569">Status:</label>
              <select onchange="setAssessmentStatusFilter(this.value)" style="padding:6px 12px;border-radius:8px;border:1.5px solid #cbd5e1;font-size:13px;font-weight:600;background:#ffffff;color:#0f172a;cursor:pointer">
                <option value="all" ${ASSESSMENT_RESULTS_STATE.filterStatus === "all" ? "selected" : ""}>All Statuses</option>
                <option value="completed" ${ASSESSMENT_RESULTS_STATE.filterStatus === "completed" ? "selected" : ""}>Completed</option>
                <option value="pending" ${ASSESSMENT_RESULTS_STATE.filterStatus === "pending" ? "selected" : ""}>In progress</option>
              </select>
            </div>
          </div>

          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
            <span style="font-size:12.5px;font-weight:700;color:#64748b">Showing ${filtered.length} of ${totalCount}</span>
            ${(ASSESSMENT_RESULTS_STATE.filterStage !== "all" || (ASSESSMENT_RESULTS_STATE.filterDivision || "all") !== "all" || ASSESSMENT_RESULTS_STATE.filterStatus !== "all" || ASSESSMENT_RESULTS_STATE.searchQuery)
              ? `<button type="button" class="btn secondary" onclick="clearAssessmentFilters()" style="padding:6px 12px;font-size:12.5px;font-weight:700;border-radius:8px">✕ Clear filters</button>` : ""}
          <div style="min-width:260px">
            <input type="search" id="assessmentSearchBox" aria-label="Search by student, USN or team" placeholder="Search by student, USN or team…" value="${esc(ASSESSMENT_RESULTS_STATE.searchQuery)}" oninput="handleAssessmentSearch(this.value)" style="width:100%;padding:7px 14px;border-radius:8px;border:1.5px solid #cbd5e1;font-size:13px" />
          </div>
          </div>
        </div>

        <!-- Results Table Card -->
        <div class="card" style="padding:0;border-radius:16px;border:1.5px solid #cbd5e1;background:#ffffff;overflow:hidden;box-shadow:0 4px 18px rgba(0,0,0,0.03)">
          <div style="overflow:auto;max-height:70vh">
            <table class="table" style="width:100%;border-collapse:collapse;margin:0;font-size:13px;text-align:left">
              <thead>
                <tr style="background:#f8fafc;border-bottom:1.5px solid #cbd5e1;color:#475569;font-weight:700;font-size:12px;text-transform:uppercase;letter-spacing:0.03em;position:sticky;top:0;z-index:1">
                  <th style="padding:14px 18px">Team</th>
                  <th style="padding:14px 18px">Student</th>
                  <th style="padding:14px 18px">Stage</th>
                  <th style="padding:14px 18px">Score / 10</th>
                  ${hideCaptions ? "" : `<th style="padding:14px 18px">Status</th>`}
                  <th style="padding:14px 18px">Submission Time</th>
                  <th style="padding:14px 18px;text-align:right">Audit Details</th>
                </tr>
              </thead>
              <tbody>
                ${filtered.length === 0 ? `
                  <tr>
                    <td colspan="7" style="padding:48px 24px;text-align:center;color:#64748b">
                      <div style="font-size:32px;margin-bottom:8px">📋</div>
                      <div style="font-weight:700;font-size:15px;color:#1e293b;margin-bottom:4px">No Assessment Records Found</div>
                      <div style="font-size:13px;color:#64748b;max-width:480px;margin:0 auto">
                        ${isFacultyOrHod 
                          ? "No students have submitted AI Mentor test attempts yet. Submissions will appear here in real time as teams complete their assessments."
                          : "Your team has not completed any AI Mentor assessments yet. Launch the AI Mentor Studio to take your stage viva assessment."}
                      </div>
                    </td>
                  </tr>
                ` : filtered.map((r, idx) => {
                  const isComp = r.isCompleted === true || r.status === "Completed";
                  const hasAudit = r.hasAudit === true;
                  const pct = r.percentage || 0;
                  const isHigh = pct >= 80;

                  return `
                    <tr style="border-bottom:1px solid #f1f5f9;transition:background 0.1s ease" onmouseover="this.style.background='#f8fafc'" onmouseout="this.style.background='#ffffff'">
                      <td style="padding:14px 18px;font-weight:700">
                        <span class="tag blue" style="font-size:11.5px;font-weight:800;padding:3px 8px">Team ${esc(r.teamId)}</span>
                      </td>
                      <td style="padding:14px 18px">
                        <div style="font-weight:800;color:#0f172a;font-size:13.5px">${esc(r.studentName)}</div>
                        <div style="font-size:11.5px;color:#64748b;font-family:monospace;margin-top:2px">${esc(r.studentUsn)}</div>
                        ${r.needsReview ? `<div style="margin-top:4px;font-size:11px;font-weight:800;color:#c2410c">⚠ Needs faculty review</div>` : ""}
                        ${r.tabSwitches ? `<div title="${esc(r.proctorRemarks || "")}" style="margin-top:4px;font-size:11px;font-weight:800;color:#b91c1c">${/^Test ended/.test(r.proctorRemarks || "") ? "⛔ Test ended: left the test window" : "⚠ Warnings: " + esc(r.tabSwitches)}</div>` : ""}
                        ${/No full screen \(device\)/.test(r.proctorRemarks || "") ? `<div style="margin-top:4px;font-size:11px;font-weight:800;color:#64748b">No full screen (device)</div>` : ""}
                      </td>
                      <td style="padding:14px 18px">
                        <span class="tag gray" style="font-weight:700;font-size:11.5px">Stage ${esc(r.stage)}</span>
                      </td>
                      <td style="padding:14px 18px">
                        <div style="display:flex;align-items:center;gap:8px">
                          <strong style="font-size:14px;color:${isHigh ? '#16a34a' : pct >= 50 ? '#2563eb' : '#c2410c'}">${r.score} / ${r.maxScore || 10}</strong>
                          <span style="font-size:11.5px;color:#64748b">(${pct}%)</span>
                        </div>
                        <div aria-hidden="true" style="width:120px;height:5px;background:#e2e8f0;border-radius:999px;margin-top:4px;overflow:hidden"><div style="width:${Math.min(100, pct)}%;height:100%;background:${isHigh ? '#16a34a' : pct >= 50 ? '#2563eb' : '#f97316'}"></div></div>
                        ${r.mcqScore !== undefined ? `
                          <div style="font-size:11.5px;color:#64748b;margin-top:2px">
                            MCQ ${r.mcqScore}/${r.mcqTotal || 5} · Desc ${r.descScore}/${r.descTotal || 5}
                          </div>
                          <div style="font-size:11.5px;color:#64748b">Attempted ${r.attempted}/${r.attemptedMax || 10}</div>
                        ` : ""}
                      </td>
                      ${window.isHodRole_() ? "" : `<td style="padding:14px 18px">
                        <span class="tag ${isComp ? 'green' : 'gray'}" style="font-weight:800;font-size:11px;padding:3px 9px">
                          ${isComp ? '✓ Completed' : '⏳ ' + esc(r.status || 'In progress')}
                        </span>
                      </td>`}
                      <td style="padding:14px 18px;color:#64748b;font-size:12px">
                        ${r.submittedAt ? esc(istTime(r.submittedAt)) : "<span style='color:#cbd5e1'>Not Submitted</span>"}
                      </td>
                      <td style="padding:14px 18px;text-align:right">
                        ${window.isHodRole_() && r.allocationId ? `<button type="button" class="btn secondary" onclick="deleteVivaTest(${idx})" title="Delete this test so the student can take it again" style="padding:5px 10px;font-size:12px;font-weight:700;border-radius:6px;border:1.5px solid #dc2626;background:#fef2f2;color:#b91c1c;cursor:pointer;margin-right:6px">Delete test</button>` : ""}
                        ${hasAudit ? `
                          <button type="button" class="btn secondary" onclick="openAssessmentAuditModal(${idx})" style="padding:5px 12px;font-size:12px;font-weight:700;border-radius:6px;border:1.5px solid #2563eb;background:#eff6ff;color:#1d4ed8;cursor:pointer">
                            View answers
                          </button>
                        ` : `
                          <button type="button" class="btn secondary" disabled style="padding:5px 12px;font-size:12px;font-weight:600;border-radius:6px;opacity:0.4;cursor:not-allowed">
                            Not started
                          </button>
                        `}
                      </td>
                    </tr>
                  `;
                }).join("")}
              </tbody>
            </table>
          </div>
        </div>

      </div>
    `;
  }
  window.renderAssessmentResultsPage = renderAssessmentResultsPage;

  // Results table as a PDF: the browser's print dialog ("Save as PDF") on a print-only copy of the
  // filtered rows, so no PDF library is needed. Everything else on the page is hidden while printing.
  function resultsFilterLabel() {
    const st = ASSESSMENT_RESULTS_STATE;
    return [
      st.teamFilter ? "Students of " + st.teamFilter.label : "",
      (st.filterDivision || "all") !== "all" ? "Division " + st.filterDivision : "",
      st.filterStage !== "all" ? "Stage " + st.filterStage : "",
      st.filterPersona !== "all" ? "Persona: " + st.filterPersona : "",
      st.filterStatus !== "all" ? "Status: " + st.filterStatus : "",
      st.searchQuery ? "Search: " + st.searchQuery : ""
    ].filter(Boolean).join(" · ") || "All results";
  }
  function resultRemark(r) {
    return [
      /^Test ended/.test(r.proctorRemarks || "") ? "Test ended: left the test window" : (r.tabSwitches ? "Warnings: " + r.tabSwitches : ""),
      /No full screen \(device\)/.test(r.proctorRemarks || "") ? "No full screen (device)" : "",
      r.needsReview ? "Needs faculty review" : ""
    ].filter(Boolean).join("; ");
  }
  function resultsPrintHtml(rows) {
    const filters = resultsFilterLabel();
    const remark = resultRemark;
    const td = "border:1px solid #cbd5e1;padding:5px 7px;vertical-align:top";
    return `<h2 style="margin:0 0 4px;font:700 16px Arial,sans-serif">AI Viva Results</h2>
      <div style="font:12px Arial,sans-serif;color:#475569;margin-bottom:10px">${esc(filters)} · ${rows.length} record(s) · generated ${esc(istTime(new Date().toISOString()))}</div>
      <table style="width:100%;border-collapse:collapse;font:11px Arial,sans-serif">
        <thead><tr style="background:#f1f5f9">${["#", "Team", "Student", "USN", "Stage", "Persona", "MCQ", "Desc", "Score / 10", "%", "Submitted", "Remarks"].map(h => `<th style="${td};text-align:left">${h}</th>`).join("")}</tr></thead>
        <tbody>${rows.map((r, i) => `<tr style="page-break-inside:avoid">
          <td style="${td}">${i + 1}</td><td style="${td}">${esc(r.teamId)}</td><td style="${td}">${esc(r.studentName)}</td>
          <td style="${td}">${esc(r.studentUsn)}</td><td style="${td}">${esc(r.stage)}</td><td style="${td}">${esc(r.personaName)}</td>
          <td style="${td}">${r.mcqScore !== undefined && r.mcqScore !== null ? esc(r.mcqScore) + "/" + esc(r.mcqTotal || 5) : "-"}</td>
          <td style="${td}">${r.descScore !== undefined && r.descScore !== null ? esc(r.descScore) + "/" + esc(r.descTotal || 5) : "-"}</td>
          <td style="${td};font-weight:700">${esc(r.score)} / ${esc(r.maxScore || 10)}</td><td style="${td}">${esc(r.percentage || 0)}%</td>
          <td style="${td}">${r.submittedAt ? esc(istTime(r.submittedAt)) : "Not submitted"}</td>
          <td style="${td}">${esc(remark(r))}</td></tr>`).join("")}</tbody>
      </table>`;
  }

  // One student per page: every question with the student's answer, the mark, and the correct option / model answer.
  function resultsAnswersPrintHtml(rows) {
    const L = "ABCDEFGH";
    const box = "border:1px solid #cbd5e1;border-radius:6px;padding:6px 8px;margin:4px 0;font:11px Arial,sans-serif";
    const h3 = "margin:8px 0 2px;font-size:13px";
    const mark = q => (q.scoreAwarded === null || q.scoreAwarded === undefined) ? "not released" : esc(q.scoreAwarded) + " / 1";
    const opt = (q, i) => (i === null || i === undefined || isNaN(i) || i < 0) ? "—" : L.charAt(i) + ". " + esc((q.options || [])[i] || "");
    return `<div style="font:12px Arial,sans-serif;color:#475569;margin-bottom:8px">AI Viva Results with answers · ${esc(resultsFilterLabel())} · ${rows.length} test(s) · generated ${esc(istTime(new Date().toISOString()))}</div>` +
      rows.map((r, n) => {
        const qs = r.questions || [];
        const mcqs = qs.filter(q => q.type === "mcq"), descs = qs.filter(q => q.type === "descriptive");
        const rem = resultRemark(r);
        return `<section style="${n ? "page-break-before:always;" : ""}font:12px Arial,sans-serif">
          <h2 style="margin:0 0 2px;font-size:15px">${esc(r.studentName)} (${esc(r.studentUsn)}) · Team ${esc(r.teamId)}</h2>
          <div style="color:#334155;margin-bottom:6px">Stage ${esc(r.stage)} · ${esc(r.personaName)} · Score <b>${esc(r.score)} / ${esc(r.maxScore || 10)}</b>${r.mcqScore !== undefined && r.mcqScore !== null ? " (MCQ " + esc(r.mcqScore) + "/" + esc(r.mcqTotal || 5) + ", Desc " + esc(r.descScore) + "/" + esc(r.descTotal || 5) + ")" : ""} · ${r.submittedAt ? esc(istTime(r.submittedAt)) : "Not submitted"}${rem ? " · <b>" + esc(rem) + "</b>" : ""}</div>
          ${r._loadError ? `<div style="${box};color:#b91c1c">Answers could not be loaded: ${esc(r._loadError)}</div>` : ""}
          ${mcqs.length ? `<h3 style="${h3}">MCQ</h3>` : ""}
          ${mcqs.map((q, i) => `<div style="${box};page-break-inside:avoid"><b>M${i + 1}.</b> ${esc(q.questionText)}
            <div>Student: ${opt(q, q.selectedAnswer)} · Correct: ${opt(q, q.correctIndex)} · Mark: ${mark(q)}</div></div>`).join("")}
          ${descs.length ? `<h3 style="${h3}">Descriptive</h3>` : ""}
          ${descs.map((q, i) => `<div style="${box};page-break-inside:avoid"><b>D${i + 1}.</b> ${esc(q.questionText)} · <b>Mark: ${mark(q)}</b>${q.facultyEdited ? " (edited by faculty)" : ""}
            <div style="white-space:pre-wrap;margin-top:3px"><b>Answer:</b> ${q.answer ? esc(q.answer) : "<i>not answered</i>"}</div>
            ${q.expectedAnswer ? `<div style="margin-top:3px;color:#166534"><b>Model answer:</b> ${esc(q.expectedAnswer)}</div>` : ""}
            ${q.hint ? `<div style="margin-top:3px;color:#475569"><b>Evaluation:</b> ${esc(q.hint)}</div>` : ""}</div>`).join("")}
        </section>`;
      }).join("");
  }

  function printResultsHtml(html, label, prefix) {
    if (!document.getElementById("pg-print-style")) {
      const style = document.createElement("style");
      style.id = "pg-print-style";
      style.textContent = "#pg-print-area{display:none}" +
        "@media print{@page{size:A4 landscape;margin:10mm}body.pg-printing>*:not(#pg-print-area){display:none!important}" +
        "body.pg-printing #pg-print-area{display:block}body.pg-printing{background:#fff!important}}";
      document.head.appendChild(style);
    }
    let area = document.getElementById("pg-print-area");
    if (!area) { area = document.createElement("div"); area.id = "pg-print-area"; document.body.appendChild(area); }
    area.innerHTML = html;
    const prevTitle = document.title;
    const div = ASSESSMENT_RESULTS_STATE.filterDivision || "all";
    document.title = (prefix || "AI_Viva_") + label + "_" + (div !== "all" ? "Div" + div + "_" : "") + new Date().toISOString().slice(0, 10); // default PDF file name
    document.body.classList.add("pg-printing");
    const done = () => { document.body.classList.remove("pg-printing"); area.innerHTML = ""; document.title = prevTitle; };
    window.addEventListener("afterprint", done, { once: true });
    window.print(); // the print-only rules never affect the screen, so waiting for afterprint is safe
  }

  window.downloadResultsPdf = function () {
    const rows = ASSESSMENT_RESULTS_STATE.filteredResults || [];
    if (!rows.length) { toast("There are no results to put in the PDF.", true); return; }
    printResultsHtml(resultsPrintHtml(rows), "Results");
  };

  // The list has no answers (it would be too large), so the filtered tests are loaded in batches of 20.
  window.downloadResultsPdfWithAnswers = async function () {
    const st = ASSESSMENT_RESULTS_STATE;
    const rows = (st.filteredResults || []).slice();
    if (st.pdfLoading) return;
    if (!rows.length) { toast("There are no results to put in the PDF.", true); return; }
    if (rows.length > 20 && !confirm("Load the answers of " + rows.length + " tests for the PDF? This can take a minute. Narrow the filters (e.g. Division, Stage) for a smaller PDF.")) return;
    const full = {};
    try {
      for (let i = 0; i < rows.length; i += 20) {
        st.pdfLoading = Math.min(i + 20, rows.length) + " / " + rows.length;
        renderApp();
        const ids = rows.slice(i, i + 20).map(r => r.allocationId).filter(Boolean);
        const res = await callServer("getAssessmentResults", { allocationIds: ids });
        ((res && res.results) || []).forEach(r => { full[r.allocationId] = r; });
      }
    } catch (e) {
      toast("Could not load the answers: " + (e.message || e), true);
      return;
    } finally {
      st.pdfLoading = "";
      renderApp();
    }
    printResultsHtml(resultsAnswersPrintHtml(rows.map(r => full[r.allocationId] || Object.assign({}, r, { _loadError: "not returned by the server" }))), "Answers");
  };
  window.__resultsAnswersPrintHtml = resultsAnswersPrintHtml; // for tests
  window.__resultsPrintHtml = resultsPrintHtml; // for tests

  // ============================================================================
  // HOD COHORT STAGE TRACKING & DELIVERABLES COMPLIANCE
  // ============================================================================

  const CLIENT_STAGE_SCHEMAS = {
    0: [
      { key: "problem", label: "Problem Statement", alts: ["problemStatementDoc", "problem_statement"] },
      { key: "objectives", label: "Project Objectives" },
      { key: "coursesTable", label: "Foundation Courses Table" },
      { key: "workflowDiagram", label: "Conceptual Workflow Diagram", alts: ["conceptualFlowImage"] },
      { key: "scopeInTable", label: "In-Scope Deliverables Table" },
      { key: "scopeOutTable", label: "Out-of-Scope Items Table" },
      { key: "feasibilityTable", label: "Feasibility Assessment Table", alts: ["feasibilityText"] }
    ],
    1: [
      { key: "frTable", label: "Functional Requirements (FR) Table", alts: ["functional_requirements"] },
      { key: "nfrTable", label: "Non-Functional Requirements (NFR) Table", alts: ["non_functional_requirements"] },
      { key: "useCaseImage", label: "Use Case Diagram", alts: ["useCaseDiagram"] },
      { key: "userStoryTable", label: "Use Cases & Scenarios Table", alts: ["user_stories"] },
      { key: "acceptanceTable", label: "Acceptance Criteria Table" }
    ],
    2: [
      { key: "architecturePoints", label: "Architecture Overview / Diagram", alts: ["architectureImage", "architecture_overview"] },
      { key: "dataDesignPoints", label: "Data Design & Schema Decisions", alts: ["dataDesignImage", "data_structures"] },
      { key: "algorithmDesignPoints", label: "Algorithm Flowchart & Decisions", alts: ["algorithmDesignImage", "algorithms"] },
      { key: "securityDesignPoints", label: "Security Controls & Diagram", alts: ["securityDesignImage"] }
    ],
    3: [
      { key: "implementation", label: "Technology Stack & Environment", alts: ["tech_stack"] },
      { key: "modules", label: "Implemented Modules & Interfaces", alts: ["test_suites"] },
      { key: "repo", label: "Repository / GitHub URL", alts: ["github_url"] },
      { key: "challenges", label: "Implementation Challenges & Resolutions" }
    ],
    4: [
      { key: "testing", label: "Test Strategy & Executed Test Cases", alts: ["evidence_notes"] },
      { key: "test_results", label: "Benchmark Results & Metrics", alts: ["metrics"] },
      { key: "evaluation", label: "Validation Summary & Final Reflection" }
    ]
  };

  function isClientDeliverableFilled_(fields, def, stageDocs) {
    if (fields && typeof fields === "object") {
      if (checkClientValueFilled_(fields[def.key])) return true;
      if (def.alts && Array.isArray(def.alts)) {
        for (let a = 0; a < def.alts.length; a++) {
          if (checkClientValueFilled_(fields[def.alts[a]])) return true;
        }
      }
    }

    // Verify against uploaded evidence documents for this team and stage
    if (stageDocs && Array.isArray(stageDocs) && stageDocs.length > 0) {
      const targetKey = String(def.key || "").toLowerCase();
      const altKeys = (def.alts || []).map(k => String(k).toLowerCase());

      for (let d = 0; d < stageDocs.length; d++) {
        const doc = stageDocs[d];
        const cap = String(doc.caption || "").toLowerCase();
        const fName = String(doc.file_name || "").toLowerCase();
        const dType = String(doc.document_type || "").toLowerCase();
        const hasUrl = Boolean(doc.url || doc.thumbnail_url || doc.drive_url || doc.drive_file_id || doc.external_url);

        if (!hasUrl) continue;
        if (cap === targetKey || altKeys.includes(cap)) return true;

        const isDiagram = /diagram|image|flow|workflow|architecture|data|algorithm|security/i.test(def.key) ||
                          (def.label && /diagram|workflow|architecture|design|flowchart/i.test(def.label));

        if (isDiagram) {
          if (/workflow|conceptual/i.test(def.key) || (def.label && /workflow/i.test(def.label))) return true;
          if (/usecase|use_case/i.test(def.key) || (def.label && /use case/i.test(def.label))) return true;
          if (/arch/i.test(def.key) || (def.label && /architecture/i.test(def.label))) {
            if (/arch|system|component|overview/i.test(cap) || /arch/i.test(fName) || /arch/i.test(dType) || d === 0) return true;
          }
          if (/data/i.test(def.key) || (def.label && /data/i.test(def.label))) {
            if (/data|schema|er|relat|table/i.test(cap) || /data|schema|er/i.test(fName)) return true;
          }
          if (/algo/i.test(def.key) || (def.label && /algorithm/i.test(def.label))) {
            if (/algo|flow|pipeline|process/i.test(cap) || /algo|flow/i.test(fName)) return true;
          }
          if (/sec/i.test(def.key) || (def.label && /security/i.test(def.label))) {
            if (/sec|trust|auth|rbac/i.test(cap) || /sec|auth/i.test(fName)) return true;
          }
          if (dType.includes("image") || /\.(png|jpe?g|gif|webp|bmp|svg)$/i.test(fName)) return true;
        }
      }
    }

    return false;
  }

  function checkClientValueFilled_(val) {
    if (val === null || val === undefined) return false;
    if (typeof val === "string") {
      const trimmed = val.trim();
      if (trimmed.length <= 2) return false;
      if ((trimmed.startsWith('[') && trimmed.endsWith(']')) ||
          (trimmed.startsWith('{') && trimmed.endsWith('}'))) {
        try {
          const parsed = JSON.parse(trimmed);
          return checkClientValueFilled_(parsed);
        } catch(e) {}
      }
      return true;
    }
    if (Array.isArray(val)) {
      if (val.length === 0) return false;
      for (let i = 0; i < val.length; i++) {
        const item = val[i];
        if (typeof item === "string" && item.trim().length > 1) return true;
        if (typeof item === "object" && item !== null) {
          const keys = Object.keys(item);
          for (let k = 0; k < keys.length; k++) {
            if (keys[k] === "sl" || keys[k] === "num" || keys[k] === "id") continue;
            if (String(item[keys[k]] || "").trim().length > 1) return true;
          }
        }
      }
      return false;
    }
    if (typeof val === "object") {
      return Object.keys(val).length > 0;
    }
    return Boolean(val);
  }

  function evaluateClientStageDeliverables_(fields, stageNum, rawStatus, rawTime, stageDocs) {
    const schema = CLIENT_STAGE_SCHEMAS[stageNum] || [];
    const total = schema.length;
    let filled = 0;
    const missing = [];
    const deliverables = [];

    for (let i = 0; i < schema.length; i++) {
      const def = schema[i];
      const isFilled = isClientDeliverableFilled_(fields, def, stageDocs);
      if (isFilled) {
        filled++;
        deliverables.push({ key: def.key, label: def.label, filled: true });
      } else {
        missing.push(def.label);
        deliverables.push({ key: def.key, label: def.label, filled: false });
      }
    }

    // Strict Rule:
    const isApproved = (rawStatus && String(rawStatus).toLowerCase().includes("approved"));
    let state = "red";
    if ((filled === total && total > 0) || (isApproved && filled >= (total - 1))) {
      state = "green";
    } else if (filled > 0) {
      state = "yellow";
    } else {
      state = "red";
    }

    return {
      stage_number: stageNum,
      state: state,
      filled_count: filled,
      total_count: total,
      status: rawStatus || (state === "green" ? "Complete" : (state === "yellow" ? "In Progress" : "Not Started")),
      missing_fields: missing,
      deliverables: deliverables,
      updated_at: rawTime || ""
    };
  }

  const STAGE_TRACKING_STATE = {
    loading: false,
    loaded: false,
    data: null,
    filterTheme: "all",
    filterFaculty: "all",
    filterStatus: "all",
    searchQuery: ""
  };

  function buildClientStageTrackingData_() {
    const projects = window.getAllProjects() // getProjects is not in scope here;
    const summary = {
      0: { complete: 0, partial: 0, untouched: 0 },
      1: { complete: 0, partial: 0, untouched: 0 },
      2: { complete: 0, partial: 0, untouched: 0 },
      3: { complete: 0, partial: 0, untouched: 0 },
      4: { complete: 0, partial: 0, untouched: 0 }
    };

    const teams = projects.map(p => {
      const tid = String((p.team && p.team.team_id) || p.owner_id || p.teamId || "").toUpperCase();
      const pStages = p.stages || [];
      const stagesMap = {};
      if (Array.isArray(pStages)) {
        pStages.forEach((s, idx) => {
          const num = s.stage_number !== undefined ? s.stage_number : idx;
          stagesMap[num] = s;
        });
      } else if (typeof pStages === "object" && pStages !== null) {
        Object.assign(stagesMap, pStages);
      }

      const pDocs = (p.documents || []).concat(p._documents || []);
      const stagesEval = {};
      let completeCount = 0;

      for (let n = 0; n <= 4; n++) {
        const stObj = stagesMap[n] || {};
        const fields = Object.assign({}, stObj.fields || {});
        const rawStatus = stObj.status || "";
        const rawTime = stObj.submitted_at || "";

        const stageDocs = pDocs.filter(d => Number(d.stage !== undefined ? d.stage : (d.stage_number !== undefined ? d.stage_number : -1)) === n);
        stageDocs.forEach(doc => {
          const cap = String(doc.caption || "").trim();
          const url = doc.thumbnail_url || doc.url || doc.drive_url || "";
          if (cap && url && !fields[cap]) fields[cap] = url;
          if (n === 0 && !fields.workflowDiagram && !fields.conceptualFlowImage && url) fields.workflowDiagram = url;
          if (n === 1 && !fields.useCaseImage && !fields.useCaseDiagram && url) fields.useCaseImage = url;
          if (n === 2 && !fields.architectureImage && url) fields.architectureImage = url;
        });

        const ev = evaluateClientStageDeliverables_(fields, n, rawStatus, rawTime, stageDocs);
        stagesEval[n] = ev;

        if (ev.state === "green") {
          completeCount++;
          summary[n].complete++;
        } else if (ev.state === "yellow") {
          summary[n].partial++;
        } else {
          summary[n].untouched++;
        }
      }

      return {
        team_id: tid,
        project_id: p.project_id || ("PROJ-" + tid),
        title: p.project_title || p.title || ("Team " + tid),
        theme_no: p.theme_no || 1,
        theme_name: p.theme_name || ("Theme " + (p.theme_no || 1)),
        faculty_name: (p.faculty && (p.faculty.full_name || p.faculty.name)) || "Unassigned",
        faculty_email: (p.faculty && p.faculty.email) || "",
        members: (p.members || []).map(m => ({ name: m.full_name || m.name, usn: m.usn, role: m.role })),
        stages: stagesEval,
        complete_stages_count: completeCount,
        progress_pct: Math.round((completeCount / 5) * 100)
      };
    });

    return {
      success: true,
      total_teams: teams.length,
      summary: summary,
      teams: teams,
      generated_at: new Date().toISOString()
    };
  }

  window.loadHodStageTrackingData = async function (forceRefresh) {
    if (STAGE_TRACKING_STATE.loading) return;
    STAGE_TRACKING_STATE.loading = true;
    try {
      const res = await callServer("getHodStageTracking");
      if (res && res.success && Array.isArray(res.teams) && res.teams.length) {
        STAGE_TRACKING_STATE.data = res;
      }
    } catch (err) {
      console.warn("getHodStageTracking server sync notice:", err && err.message ? err.message : err);
    } finally {
      // Marked loaded even when the answer was empty or failed: redraws (typing in search) must not ask the
      // server again; Refresh and the 5-minute timer do.
      STAGE_TRACKING_STATE.loaded = true;
      STAGE_TRACKING_STATE.loading = false;
      if (APP.page === "stage-tracking") {
        renderApp();
      }
    }
  };

  window.refreshHodStageTracking = function () {
    toast("Syncing live stage updates from Google Sheets...");
    STAGE_TRACKING_STATE.loaded = false;
    window.loadHodStageTrackingData(true);
  };

  window.setStageTrackingThemeFilter = function (val) {
    STAGE_TRACKING_STATE.filterTheme = val;
    renderApp();
  };

  window.setStageTrackingFacultyFilter = function (val) {
    STAGE_TRACKING_STATE.filterFaculty = val;
    renderApp();
  };

  window.setStageTrackingStatusFilter = function (val) {
    STAGE_TRACKING_STATE.filterStatus = val;
    renderApp();
  };

  // Filters the loaded list only; redraws once typing pauses, then puts the cursor back in the box.
  let stageTrackingSearchTimer = null;
  window.setStageTrackingSearch = function (val) {
    STAGE_TRACKING_STATE.searchQuery = String(val || "").trim().toLowerCase();
    clearTimeout(stageTrackingSearchTimer);
    stageTrackingSearchTimer = setTimeout(() => {
      renderApp();
      const box = document.getElementById("stageTrackingSearchBox");
      if (box && box.focus) { box.focus(); if (box.setSelectionRange) box.setSelectionRange(box.value.length, box.value.length); }
    }, 400);
  };

  // While Stage Tracking is open (no stage window open), fetch new data every 5 minutes.
  setInterval(function () {
    const st = STAGE_TRACKING_STATE;
    const modal = document.getElementById("stage-audit-modal");
    if (APP.page === "stage-tracking" && st.loaded && !st.loading && !(modal && modal.style.display !== "none")) {
      window.loadHodStageTrackingData(true);
    }
  }, 5 * 60 * 1000);

  window.openStageAuditModal = function (teamId, stageNum) {
    const data = STAGE_TRACKING_STATE.data || buildClientStageTrackingData_();
    const team = (data.teams || []).find(t => String(t.team_id).toUpperCase() === String(teamId).toUpperCase());
    if (!team) return;

    const sNum = Number(stageNum || 0);
    const st = (team.stages && team.stages[sNum]) || {};
    const deliverables = st.deliverables || [];
    const missing = st.missing_fields || [];
    const isComplete = st.state === "green";
    const isPartial = st.state === "yellow";

    const stageNames = [
      "Stage 0 – Problem Definition and Scope",
      "Stage 1 – Requirement Analysis",
      "Stage 2 – System Design",
      "Stage 3 – Implementation and Integration",
      "Stage 4 – Testing and Validations"
    ];

    let modal = document.getElementById("stage-audit-modal");
    if (!modal) {
      modal = document.createElement("div");
      modal.id = "stage-audit-modal";
      modal.className = "modal-backdrop";
      modal.style.cssText = "display:flex;position:fixed;inset:0;background:rgba(15,23,42,0.65);z-index:999999;align-items:center;justify-content:center;backdrop-filter:blur(3px);padding:16px;box-sizing:border-box;";
      document.body.appendChild(modal);
    }

    const stateBadgeHtml = isComplete ? 
      `<div style="display:inline-flex;align-items:center;gap:8px;padding:6px 16px;background:#e8f5e9;border:1.5px solid #a7f3d0;border-radius:20px;color:#1e7a34;font-size:13px;font-weight:800">
        <span>✓ Completed</span> • All ${st.total_count} Deliverables Submitted &amp; Verified
      </div>` :
      (isPartial ?
        `<div style="display:inline-flex;align-items:center;gap:8px;padding:6px 16px;background:#fef3e2;border:1.5px solid #fcd34d;border-radius:20px;color:#c26d15;font-size:13px;font-weight:800">
          <span>In progress</span> • ${st.filled_count} of ${st.total_count} Deliverables Filled (${missing.length} Missing)
        </div>` :
        `<div style="display:inline-flex;align-items:center;gap:8px;padding:6px 16px;background:#f1f5f9;border:1.5px solid #cbd5e1;border-radius:20px;color:#475569;font-size:13px;font-weight:800">
          <span>Pending</span> • 0 of ${st.total_count} Deliverables Filled
        </div>`
      );

    modal.innerHTML = `
      <div class="modal-card" style="background:#ffffff;border-radius:18px;max-width:680px;width:100%;max-height:90vh;overflow-y:auto;padding:26px 30px;box-shadow:0 25px 50px rgba(0,0,0,0.3);position:relative;box-sizing:border-box;font-family:'Segoe UI',system-ui,-apple-system,sans-serif">
        <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:16px;margin-bottom:18px;border-bottom:1px solid #e2e8f0;padding-bottom:16px">
          <div>
            <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px">
              <span style="font-size:12px;font-weight:800;background:#eff6ff;color:#2563eb;padding:3px 10px;border-radius:6px;border:1px solid #bfdbfe">TEAM ${esc(team.team_id)}</span>
              <span style="font-size:12px;font-weight:700;color:#64748b">Theme ${team.theme_no}: ${esc(team.theme_name)}</span>
            </div>
            <h3 style="margin:4px 0 2px;font-size:20px;font-weight:800;color:#0f172a">${esc(stageNames[sNum] || ("Stage " + sNum))}</h3>
            <p style="margin:0;font-size:13px;color:#64748b;font-weight:600">${esc(team.title)} • Guide: <b>${esc(team.faculty_name)}</b></p>
          </div>
          <button type="button" onclick="closeStageAuditModal()" style="border:none;background:#f1f5f9;border-radius:50%;width:34px;height:34px;display:flex;align-items:center;justify-content:center;cursor:pointer;color:#64748b;font-size:18px;font-weight:700">✕</button>
        </div>

        <div style="margin-bottom:20px;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px">
          ${stateBadgeHtml}
          <div style="font-size:12px;color:#64748b;font-weight:600">
            Status: <span style="color:#0f172a;font-weight:700">${esc(st.status || "Draft")}</span>
            ${st.updated_at ? ` • Updated: <span>${esc(st.updated_at.slice(0, 16).replace("T", " "))}</span>` : ""}
          </div>
        </div>

        <div style="margin-bottom:24px">
          <h4 style="margin:0 0 10px;font-size:14px;font-weight:800;color:#0f172a;text-transform:uppercase;letter-spacing:0.5px">
            Deliverables Completion Checklist (${st.filled_count} / ${st.total_count})
          </h4>
          <div style="display:flex;flex-direction:column;gap:8px">
            ${deliverables.map((d, dIdx) => `
              <div style="display:flex;align-items:center;justify-content:space-between;padding:10px 14px;border-radius:10px;background:${d.filled ? '#f0fdf4' : '#fff1f2'};border:1px solid ${d.filled ? '#bbf7d0' : '#fecdd3'}">
                <div style="display:flex;align-items:center;gap:10px">
                  <span style="font-size:15px">${d.filled ? "✅" : "❌"}</span>
                  <strong style="font-size:13.5px;color:${d.filled ? '#166534' : '#991b1b'}">${esc(d.label)}</strong>
                </div>
                <span style="font-size:12px;font-weight:700;padding:2px 10px;border-radius:12px;background:${d.filled ? '#dcfce7' : '#fee2e2'};color:${d.filled ? '#15803d' : '#b91c1c'}">
                  ${d.filled ? "Filled & Done" : "Missing"}
                </span>
              </div>
            `).join("")}
          </div>
        </div>

        <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;border-top:1px solid #e2e8f0;padding-top:16px">
          <button type="button" class="btn secondary" onclick="closeStageAuditModal()" style="padding:9px 18px;font-weight:700;font-size:13.5px">
            Close
          </button>
          <button type="button" class="btn primary" onclick="jumpToStageFromAudit(${jsq(team.project_id)}, ${sNum})" style="padding:9px 20px;font-weight:800;font-size:13.5px;background:#2563eb;color:#ffffff;display:inline-flex;align-items:center;gap:8px;border:none;border-radius:8px;cursor:pointer">
            <span>Open Team Portfolio for Stage ${sNum}</span>
            <span>→</span>
          </button>
        </div>
      </div>
    `;
  };

  window.closeStageAuditModal = function () {
    const modal = document.getElementById("stage-audit-modal");
    if (modal) modal.remove();
  };

  window.jumpToStageFromAudit = function (projectId, stageNum) {
    window.closeStageAuditModal();
    APP.selectedProjectId = projectId;
    APP.activePortfolioStage = Number(stageNum || 0);
    switchPage('portfolio');
  };

  function renderStageTrackingPage() {
    if (!STAGE_TRACKING_STATE.loaded && !STAGE_TRACKING_STATE.loading) {
      setTimeout(() => window.loadHodStageTrackingData(), 50);
    }

    const report = STAGE_TRACKING_STATE.data || buildClientStageTrackingData_();
    const allTeams = report.teams || [];
    const summary = report.summary || {
      0: { complete: 0, partial: 0, untouched: 0 },
      1: { complete: 0, partial: 0, untouched: 0 },
      2: { complete: 0, partial: 0, untouched: 0 },
      3: { complete: 0, partial: 0, untouched: 0 },
      4: { complete: 0, partial: 0, untouched: 0 }
    };

    // Extract unique faculty list
    const facultySet = new Set();
    allTeams.forEach(t => {
      if (t.faculty_name && t.faculty_name !== "Unassigned") facultySet.add(t.faculty_name);
    });
    const facultyList = Array.from(facultySet).sort();

    // Filter teams based on HOD controls
    const filteredTeams = allTeams.filter(t => {
      // 1. Theme Filter
      if (STAGE_TRACKING_STATE.filterTheme !== "all" && String(t.theme_no) !== String(STAGE_TRACKING_STATE.filterTheme)) {
        return false;
      }
      // 2. Faculty Guide Filter
      if (STAGE_TRACKING_STATE.filterFaculty !== "all" && String(t.faculty_name).toLowerCase() !== String(STAGE_TRACKING_STATE.filterFaculty).toLowerCase()) {
        return false;
      }
      // 3. Status Filter
      if (STAGE_TRACKING_STATE.filterStatus === "incomplete") {
        // Has any yellow or red stage
        const hasInc = [0,1,2,3,4].some(n => t.stages && t.stages[n] && t.stages[n].state !== "green");
        if (!hasInc) return false;
      } else if (STAGE_TRACKING_STATE.filterStatus === "complete") {
        // All 5 stages green
        const allDone = [0,1,2,3,4].every(n => t.stages && t.stages[n] && t.stages[n].state === "green");
        if (!allDone) return false;
      } else if (STAGE_TRACKING_STATE.filterStatus.startsWith("incomplete_s")) {
        const targetS = Number(STAGE_TRACKING_STATE.filterStatus.replace("incomplete_s", ""));
        if (t.stages && t.stages[targetS] && t.stages[targetS].state === "green") return false;
      }

      // 4. Search Query (Team ID, Title, Guide, Member USNs)
      if (STAGE_TRACKING_STATE.searchQuery) {
        const q = STAGE_TRACKING_STATE.searchQuery;
        const matchTid = String(t.team_id || "").toLowerCase().includes(q);
        const matchTitle = String(t.title || "").toLowerCase().includes(q);
        const matchFaculty = String(t.faculty_name || "").toLowerCase().includes(q);
        const matchMembers = (t.members || []).some(m => 
          String(m.name || "").toLowerCase().includes(q) || 
          String(m.usn || "").toLowerCase().includes(q)
        );
        if (!matchTid && !matchTitle && !matchFaculty && !matchMembers) return false;
      }

      return true;
    });

    const stageTitles = [
      "Problem Definition and Scope",
      "Requirement Analysis",
      "System Design",
      "Implementation and Integration",
      "Testing and Validations"
    ];

    const totalTeamsCount = allTeams.length || 33;
    const stageStates = [0, 1, 2, 3, 4].map(n => {
      const sm = summary[n] || { complete: 0, partial: 0, untouched: 0 };
      const isDone = totalTeamsCount > 0 && sm.complete === totalTeamsCount;
      const isActive = !isDone && (sm.complete > 0 || sm.partial > 0);
      return {
        num: n,
        sm: sm,
        isDone: isDone,
        isActive: isActive,
        isPending: !isDone && !isActive,
        pct: Math.round((sm.complete / totalTeamsCount) * 100)
      };
    });
    const stepperCompleted = stageStates.filter(s => s.isDone).length;
    const stepperInProgress = stageStates.filter(s => s.isActive).length;
    const stepperPending = stageStates.filter(s => s.isPending).length;

    return `
      <div class="stage-tracking-container" style="font-family:'Segoe UI',system-ui,-apple-system,sans-serif;max-width:1380px;margin:0 auto;padding:10px 0 40px">
        
        <!-- Hero Header -->
        <div style="background:linear-gradient(135deg, #0b2545 0%, #134074 100%);border-radius:18px;padding:26px 34px;color:#ffffff;margin-bottom:22px;box-shadow:0 8px 24px rgba(11,37,69,0.25)">
          <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:16px">
            <div>
              <div style="display:flex;align-items:center;gap:10px;margin-bottom:6px">
                <span style="font-size:12px;font-weight:800;background:rgba(255,255,255,0.2);color:#ffffff;padding:3px 12px;border-radius:20px;letter-spacing:0.5px">
                  HOD DEPARTMENT OVERSIGHT
                </span>
                <span style="font-size:12px;font-weight:700;color:#93c5fd">
                  Academic Year 2026–27
                </span>
              </div>
              <h1 style="margin:0;font-size:32px;font-weight:800;letter-spacing:-0.02em;color:#ffffff">
                Stage Tracking and Compliance
              </h1>
            </div>
            <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
              <button type="button" onclick="refreshHodStageTracking()" class="btn" style="display:inline-flex;align-items:center;gap:8px;padding:10px 18px;border-radius:10px;font-weight:700;font-size:13.5px;background:rgba(255,255,255,0.15);color:#ffffff;border:1px solid rgba(255,255,255,0.3);cursor:pointer;backdrop-filter:blur(4px)">
                <span>🔄 Sync Live Sheets</span>
              </button>
              <button type="button" onclick="switchPage('hod-dashboard')" class="btn" style="display:inline-flex;align-items:center;gap:8px;padding:10px 18px;border-radius:10px;font-weight:700;font-size:13.5px;background:#ffffff;color:#0b2545;border:none;cursor:pointer">
                <span>← Back to Dashboard</span>
              </button>
            </div>
          </div>
        </div>

        <!-- Mini-Project Stage-wise Progress Stepper -->
        <div style="background:var(--surface,#ffffff);border:1.5px solid var(--line,#e2e8f0);border-radius:16px;padding:22px 28px;margin-bottom:20px;box-shadow:var(--shadow-sm)">
          <div style="border-bottom:1.5px solid #cbd5e1;padding-bottom:10px;margin-bottom:14px;display:flex;align-items:baseline;justify-content:space-between;flex-wrap:wrap;gap:8px">
            <h2 style="margin:0;font-size:21px;font-weight:800;color:#0b3b75;letter-spacing:-0.01em">
              Mini-Project – Stage-wise Progress
            </h2>
            <span style="font-size:11.5px;font-weight:800;letter-spacing:0.6px;color:#475569;text-transform:uppercase">
              MINI-PROJECT DEVELOPMENT
            </span>
          </div>

          <div style="overflow-x:auto;padding:8px 4px 4px">
            <div style="display:flex;align-items:flex-start;justify-content:space-between;min-width:680px">
              ${stageStates.map((st, idx) => {
                const circleStyle = st.isDone
                  ? "background:#1e7a34;border:2.5px solid #1e7a34;color:#ffffff;"
                  : (st.isActive
                    ? "background:#ffffff;border:3px solid #c26d15;color:#c26d15;"
                    : "background:#ffffff;border:2px solid #cbd5e1;color:#94a3b8;");
                const labelColor = st.isPending ? "#94a3b8" : "#0b3b75";
                const lineBg = st.isDone ? "#1e7a34" : "#e2e8f0";
                const connector = idx < stageStates.length - 1
                  ? `<div style="flex:1;height:4px;background:${lineBg};margin-top:20px;border-radius:2px"></div>`
                  : "";
                return `
                  <div style="display:flex;flex-direction:column;align-items:center;width:136px;flex-shrink:0;text-align:center">
                    <div style="width:44px;height:44px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:14px;font-weight:800;box-sizing:border-box;${circleStyle}" title="${esc(stageTitles[st.num])}: ${st.sm.complete} Completed, ${st.sm.partial} In progress, ${st.sm.untouched} Pending">
                      S${st.num}
                    </div>
                    <div style="margin-top:9px;font-size:12.5px;font-weight:600;line-height:1.3;color:${labelColor}">
                      ${esc(stageTitles[st.num])}
                    </div>
                  </div>
                  ${connector}
                `;
              }).join("")}
            </div>
          </div>

          <div style="display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:16px;margin-top:18px">
            <span style="display:inline-flex;align-items:center;gap:7px;padding:6px 20px;border-radius:999px;background:#e8f5e9;font-size:13px;font-weight:700;color:#1e7a34">
              <strong style="font-size:14px">${stepperCompleted}</strong>
              <span style="color:#0b3b75;font-weight:600">Completed</span>
            </span>
            <span style="display:inline-flex;align-items:center;gap:7px;padding:6px 20px;border-radius:999px;background:#fef3e2;font-size:13px;font-weight:700;color:#c26d15">
              <strong style="font-size:14px">${stepperInProgress}</strong>
              <span style="color:#0b3b75;font-weight:600">In progress</span>
            </span>
            <span style="display:inline-flex;align-items:center;gap:7px;padding:6px 20px;border-radius:999px;background:#f1f5f9;font-size:13px;font-weight:700;color:#64748b">
              <strong style="font-size:14px">${stepperPending}</strong>
              <span style="color:#0b3b75;font-weight:600">Pending</span>
            </span>
          </div>
        </div>

        <!-- Stage Summary Cards (0 to 4) -->
        <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(220px, 1fr));gap:14px;margin-bottom:24px">
          ${stageStates.map(st => {
            const n = st.num;
            const sm = st.sm;
            const pct = st.pct;
            const donePct = totalTeamsCount ? (sm.complete / totalTeamsCount) * 100 : 0;
            const progPct = totalTeamsCount ? (sm.partial / totalTeamsCount) * 100 : 0;
            return `
              <div style="background:var(--surface,#ffffff);border:1.5px solid var(--line,#e2e8f0);border-radius:14px;padding:18px 18px;box-shadow:var(--shadow-xs);display:flex;flex-direction:column;justify-content:space-between">
                <div>
                  <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px">
                    <span style="font-size:11.5px;font-weight:800;color:#0b3b75;background:#eff6ff;padding:3px 9px;border-radius:999px;border:1px solid #bfdbfe">
                      S${n} · STAGE ${n}
                    </span>
                    <strong style="font-size:13.5px;color:#0f172a;font-weight:800">${pct}% Done</strong>
                  </div>
                  <div style="font-size:14px;font-weight:700;color:#0b3b75;margin-bottom:12px;line-height:1.35;min-height:38px" title="${esc(stageTitles[n])}">
                    ${esc(stageTitles[n])}
                  </div>
                </div>

                <div>
                  <div style="width:100%;height:8px;background:#e2e8f0;border-radius:999px;overflow:hidden;display:flex;margin-bottom:12px" title="${sm.complete} Completed, ${sm.partial} In progress, ${sm.untouched} Pending">
                    ${donePct > 0 ? `<div style="width:${donePct}%;height:100%;background:#1e7a34;transition:width 0.4s ease"></div>` : ""}
                    ${progPct > 0 ? `<div style="width:${progPct}%;height:100%;background:#d97706;transition:width 0.4s ease"></div>` : ""}
                  </div>
                  <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;font-size:11.5px;font-weight:700">
                    <span style="display:inline-flex;align-items:center;gap:4px;padding:3px 8px;border-radius:999px;background:#e8f5e9;color:#1e7a34" title="All deliverables completed">
                      <strong>${sm.complete}</strong> <span style="color:#0b3b75;font-weight:600">Completed</span>
                    </span>
                    <span style="display:inline-flex;align-items:center;gap:4px;padding:3px 8px;border-radius:999px;background:#fef3e2;color:#c26d15" title="Partially filled deliverables">
                      <strong>${sm.partial}</strong> <span style="color:#0b3b75;font-weight:600">In progress</span>
                    </span>
                    <span style="display:inline-flex;align-items:center;gap:4px;padding:3px 8px;border-radius:999px;background:#f1f5f9;color:#64748b" title="No deliverables filled">
                      <strong>${sm.untouched}</strong> <span style="color:#0b3b75;font-weight:600">Pending</span>
                    </span>
                  </div>
                </div>
              </div>
            `;
          }).join("")}
        </div>

        <!-- Filter and Search Bar Card -->
        <div style="background:var(--surface,#ffffff);border:1.5px solid var(--line,#e2e8f0);border-radius:16px;padding:18px 22px;margin-bottom:20px;box-shadow:var(--shadow-sm)">
          <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:14px;margin-bottom:14px">
            <div style="display:flex;align-items:center;gap:10px">
              <span style="font-size:18px">🔍</span>
              <h3 style="margin:0;font-size:16px;font-weight:800;color:#0f172a">Filters &amp; Search</h3>
              <span style="font-size:12px;font-weight:700;color:#64748b;background:#f1f5f9;padding:2px 8px;border-radius:12px">
                Showing ${filteredTeams.length} of ${allTeams.length} Teams
              </span>
            </div>
            ${(STAGE_TRACKING_STATE.filterTheme !== "all" || STAGE_TRACKING_STATE.filterFaculty !== "all" || STAGE_TRACKING_STATE.filterStatus !== "all" || STAGE_TRACKING_STATE.searchQuery) ? `
              <button type="button" onclick="setStageTrackingThemeFilter('all');setStageTrackingFacultyFilter('all');setStageTrackingStatusFilter('all');setStageTrackingSearch('');" style="font-size:12.5px;font-weight:700;color:#2563eb;background:transparent;border:none;cursor:pointer;text-decoration:underline">
                Reset All Filters
              </button>
            ` : ""}
          </div>

          <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(220px, 1fr));gap:12px">
            <!-- Search Input -->
            <div>
              <label style="display:block;font-size:12px;font-weight:700;color:#475569;margin-bottom:4px">Search Teams</label>
              <input type="search" id="stageTrackingSearchBox" aria-label="Search teams" placeholder="Team ID, Project Title, USN, Guide..." value="${esc(STAGE_TRACKING_STATE.searchQuery)}" oninput="setStageTrackingSearch(this.value)" style="width:100%;box-sizing:border-box;padding:8px 12px;border:1.5px solid #cbd5e1;border-radius:8px;font-size:13px;background:var(--bg,#ffffff);color:#0f172a">
            </div>

            <!-- Theme Filter -->
            <div>
              <label style="display:block;font-size:12px;font-weight:700;color:#475569;margin-bottom:4px">Curricular Theme</label>
              <select onchange="setStageTrackingThemeFilter(this.value)" style="width:100%;box-sizing:border-box;padding:8px 12px;border:1.5px solid #cbd5e1;border-radius:8px;font-size:13px;background:var(--bg,#ffffff);color:#0f172a;font-weight:600">
                <option value="all" ${STAGE_TRACKING_STATE.filterTheme === "all" ? "selected" : ""}>All Themes (6 Themes)</option>
                <option value="1" ${STAGE_TRACKING_STATE.filterTheme === "1" ? "selected" : ""}>Theme 1: Data Storage & Retrieval</option>
                <option value="2" ${STAGE_TRACKING_STATE.filterTheme === "2" ? "selected" : ""}>Theme 2: Edge & Distributed Systems</option>
                <option value="3" ${STAGE_TRACKING_STATE.filterTheme === "3" ? "selected" : ""}>Theme 3: Intelligent Agents</option>
                <option value="4" ${STAGE_TRACKING_STATE.filterTheme === "4" ? "selected" : ""}>Theme 4: Stream Processing</option>
                <option value="5" ${STAGE_TRACKING_STATE.filterTheme === "5" ? "selected" : ""}>Theme 5: Applied AI & Vision</option>
                <option value="6" ${STAGE_TRACKING_STATE.filterTheme === "6" ? "selected" : ""}>Theme 6: Secure Computing</option>
              </select>
            </div>

            <!-- Faculty Mentor Filter -->
            <div>
              <label style="display:block;font-size:12px;font-weight:700;color:#475569;margin-bottom:4px">Faculty Mentor</label>
              <select onchange="setStageTrackingFacultyFilter(this.value)" style="width:100%;box-sizing:border-box;padding:8px 12px;border:1.5px solid #cbd5e1;border-radius:8px;font-size:13px;background:var(--bg,#ffffff);color:#0f172a;font-weight:600">
                <option value="all" ${STAGE_TRACKING_STATE.filterFaculty === "all" ? "selected" : ""}>All Faculty Mentors (${facultyList.length})</option>
                ${facultyList.map(f => `<option value="${esc(f)}" ${STAGE_TRACKING_STATE.filterFaculty.toLowerCase() === f.toLowerCase() ? "selected" : ""}>${esc(f)}</option>`).join("")}
              </select>
            </div>

            <!-- Status Filter -->
            <div>
              <label style="display:block;font-size:12px;font-weight:700;color:#475569;margin-bottom:4px">Stage Compliance Status</label>
              <select onchange="setStageTrackingStatusFilter(this.value)" style="width:100%;box-sizing:border-box;padding:8px 12px;border:1.5px solid #cbd5e1;border-radius:8px;font-size:13px;background:var(--bg,#ffffff);color:#0f172a;font-weight:600">
                <option value="all" ${STAGE_TRACKING_STATE.filterStatus === "all" ? "selected" : ""}>All Teams (${totalTeamsCount})</option>
                <option value="incomplete" ${STAGE_TRACKING_STATE.filterStatus === "incomplete" ? "selected" : ""}>Needs Attention (Any Incomplete Stage)</option>
                <option value="complete" ${STAGE_TRACKING_STATE.filterStatus === "complete" ? "selected" : ""}>Fully Completed (All 5 Stages)</option>
                <option value="incomplete_s0" ${STAGE_TRACKING_STATE.filterStatus === "incomplete_s0" ? "selected" : ""}>Stage 0 Incomplete</option>
                <option value="incomplete_s1" ${STAGE_TRACKING_STATE.filterStatus === "incomplete_s1" ? "selected" : ""}>Stage 1 Incomplete</option>
                <option value="incomplete_s2" ${STAGE_TRACKING_STATE.filterStatus === "incomplete_s2" ? "selected" : ""}>Stage 2 Incomplete</option>
                <option value="incomplete_s3" ${STAGE_TRACKING_STATE.filterStatus === "incomplete_s3" ? "selected" : ""}>Stage 3 Incomplete</option>
                <option value="incomplete_s4" ${STAGE_TRACKING_STATE.filterStatus === "incomplete_s4" ? "selected" : ""}>Stage 4 Incomplete</option>
              </select>
            </div>
          </div>
        </div>

        <!-- Cohort Stage Tracking Matrix Table -->
        <div style="background:var(--surface,#ffffff);border:1.5px solid var(--line,#e2e8f0);border-radius:16px;overflow:hidden;box-shadow:var(--shadow-sm)">
          <div style="overflow-x:auto;-webkit-overflow-scrolling:touch">
            <table style="width:100%;border-collapse:collapse;text-align:left;font-size:13.5px">
              <thead>
                <tr style="background:#f8fafc;border-bottom:2px solid #e2e8f0;color:#334155;font-weight:800;font-size:12.5px;text-transform:uppercase;letter-spacing:0.5px">
                  <th style="padding:14px 18px;width:140px">Team &amp; Theme</th>
                  <th style="padding:14px 18px;min-width:240px">Project Title &amp; Mentor</th>
                  <th style="padding:14px 14px;text-align:center;width:130px" title="${esc(stageTitles[0])}">Stage 0</th>
                  <th style="padding:14px 14px;text-align:center;width:130px" title="${esc(stageTitles[1])}">Stage 1</th>
                  <th style="padding:14px 14px;text-align:center;width:130px" title="${esc(stageTitles[2])}">Stage 2</th>
                  <th style="padding:14px 14px;text-align:center;width:130px" title="${esc(stageTitles[3])}">Stage 3</th>
                  <th style="padding:14px 14px;text-align:center;width:130px" title="${esc(stageTitles[4])}">Stage 4</th>
                  <th style="padding:14px 18px;text-align:right;width:110px">Action</th>
                </tr>
              </thead>
              <tbody>
                ${filteredTeams.length === 0 ? `
                  <tr>
                    <td colspan="8" style="text-align:center;padding:50px 20px;color:#64748b">
                      <div style="font-size:36px;margin-bottom:10px">🔍</div>
                      <h4 style="margin:0 0 6px;color:#0f172a;font-size:16px">No teams match your filter criteria</h4>
                      <p style="margin:0;font-size:13px">Try clearing the search query or adjusting your theme/mentor filters.</p>
                    </td>
                  </tr>
                ` : filteredTeams.map((t, idx) => {
                  const s0 = t.stages[0] || {};
                  const s1 = t.stages[1] || {};
                  const s2 = t.stages[2] || {};
                  const s3 = t.stages[3] || {};
                  const s4 = t.stages[4] || {};

                  function renderStagePill(st, sNum) {
                    if (st.state === "green") {
                      return `
                        <button type="button" onclick="openStageAuditModal(${jsq(t.team_id)}, ${sNum})" title="Completed: All ${st.total_count} deliverables filled. Click to inspect." style="display:inline-flex;align-items:center;justify-content:center;gap:5px;padding:6px 10px;border-radius:20px;font-size:11.5px;font-weight:700;background:#e8f5e9;color:#1e7a34;border:1.5px solid #a7f3d0;cursor:pointer;white-space:nowrap;width:100%;box-sizing:border-box;transition:transform 0.1s ease">
                          <span>✓ Completed</span>
                          <span style="font-size:11px;opacity:0.85;color:#0b3b75">(${st.filled_count}/${st.total_count})</span>
                        </button>
                      `;
                    }
                    if (st.state === "yellow") {
                      return `
                        <button type="button" onclick="openStageAuditModal(${jsq(t.team_id)}, ${sNum})" title="In progress: ${st.filled_count} of ${st.total_count} deliverables filled. Click to inspect." style="display:inline-flex;align-items:center;justify-content:center;gap:5px;padding:6px 10px;border-radius:20px;font-size:11.5px;font-weight:700;background:#fef3e2;color:#c26d15;border:1.5px solid #fcd34d;cursor:pointer;white-space:nowrap;width:100%;box-sizing:border-box;transition:transform 0.1s ease">
                          <span>In progress</span>
                          <span style="font-size:11px;opacity:0.85;color:#0b3b75">(${st.filled_count}/${st.total_count})</span>
                        </button>
                      `;
                    }
                    return `
                      <button type="button" onclick="openStageAuditModal(${jsq(t.team_id)}, ${sNum})" title="Pending: 0 of ${st.total_count} deliverables filled. Click to inspect." style="display:inline-flex;align-items:center;justify-content:center;gap:5px;padding:6px 10px;border-radius:20px;font-size:11.5px;font-weight:700;background:#f1f5f9;color:#64748b;border:1.5px solid #cbd5e1;cursor:pointer;white-space:nowrap;width:100%;box-sizing:border-box;transition:transform 0.1s ease">
                        <span>Pending</span>
                        <span style="font-size:11px;opacity:0.85;color:#0b3b75">(0/${st.total_count || 1})</span>
                      </button>
                    `;
                  }

                  return `
                    <tr style="border-bottom:1px solid #e2e8f0;background:${idx % 2 === 0 ? 'transparent' : '#fcfdfd'};transition:background 0.12s ease">
                      <!-- Team & Theme -->
                      <td style="padding:14px 18px">
                        <div style="font-weight:800;color:#2563eb;font-size:14px">Team ${esc(t.team_id)}</div>
                        <div style="font-size:11.5px;color:#64748b;font-weight:600">Theme ${t.theme_no}</div>
                      </td>

                      <!-- Title & Faculty -->
                      <td style="padding:14px 18px">
                        <div style="font-weight:700;color:#0f172a;line-height:1.35;margin-bottom:4px;word-break:break-word">
                          ${esc(t.title)}
                        </div>
                        <div style="font-size:12px;color:#64748b;display:flex;align-items:center;gap:6px">
                          <span>Mentor:</span>
                          <strong style="color:#334155">${esc(t.faculty_name)}</strong>
                        </div>
                      </td>

                      <!-- Stage 0 -->
                      <td style="padding:12px 8px;text-align:center">
                        ${renderStagePill(s0, 0)}
                      </td>

                      <!-- Stage 1 -->
                      <td style="padding:12px 8px;text-align:center">
                        ${renderStagePill(s1, 1)}
                      </td>

                      <!-- Stage 2 -->
                      <td style="padding:12px 8px;text-align:center">
                        ${renderStagePill(s2, 2)}
                      </td>

                      <!-- Stage 3 -->
                      <td style="padding:12px 8px;text-align:center">
                        ${renderStagePill(s3, 3)}
                      </td>

                      <!-- Stage 4 -->
                      <td style="padding:12px 8px;text-align:center">
                        ${renderStagePill(s4, 4)}
                      </td>

                      <!-- Action -->
                      <td style="padding:14px 18px;text-align:right">
                        <button type="button" class="btn secondary" onclick="openTeamPortfolio(${jsq(t.project_id)})" style="padding:6px 12px;font-size:12px;font-weight:700;border-radius:7px;border:1.5px solid #2563eb;background:#eff6ff;color:#1d4ed8;cursor:pointer;white-space:nowrap">
                          Inspect 🔍
                        </button>
                      </td>
                    </tr>
                  `;
                }).join("")}
              </tbody>
            </table>
          </div>
        </div>

      </div>
    `;
  }
  window.renderStageTrackingPage = renderStageTrackingPage;
