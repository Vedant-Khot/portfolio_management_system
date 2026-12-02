/**
 * ============================================================================
 * ProjectGate AI — Department.gs
 * Curricular Themes, Department Statistics & 31 Cohort Seed Data
 * Department of CSE(AI) - KLE Technological University, Hubballi
 * ============================================================================
 */

function projectIdFromTeamId_(teamId) {
  var clean = String(teamId || "").toUpperCase().replace(/\s+/g, "");
  return "PROJ-" + clean.replace(/[^A-Z0-9-]/g, "");
}

function loadCohortProjectsFromSheet_() {
  var teams = batchReadTable_("Teams");
  if (!teams.length) return [];

  var members = batchReadTable_("TeamMembers");
  var byTeam = {};
  for (var m = 0; m < members.length; m++) {
    var mem = members[m];
    var mtid = String(mem.team_id || "").toUpperCase();
    if (!mtid) continue;
    if (!byTeam[mtid]) byTeam[mtid] = [];
    byTeam[mtid].push(mem);
  }

  var out = [];
  for (var i = 0; i < teams.length; i++) {
    var t = teams[i];
    var tid = String(t.team_id || "").trim();
    if (!tid) continue;
    var tidKey = tid.toUpperCase();
    var mems = byTeam[tidKey] || [];
    out.push({
      project_id: projectIdFromTeamId_(tid),
      owner_id: tid,
      project_title: t.project_title || ("Team " + tid),
      theme_no: Number(t.theme_no) || 1,
      theme_name: t.theme_name || "",
      status: t.status || "Active",
      gate_status: t.gate_status || "",
      team: {
        team_id: tid,
        team_name: "Team " + tid,
        department: t.department || CONFIG.DEPARTMENT_CODE,
        academic_year: t.academic_year || CONFIG.ACADEMIC_YEAR,
        status: String(t.status || "active").toLowerCase()
      },
      faculty: {
        faculty_id: t.faculty_id || "",
        full_name: t.faculty_name || "",
        name: t.faculty_name || "",
        email: t.faculty_email || ""
      },
      members: mems.map(function (row) {
        return {
          usn: String(row.usn || "").toUpperCase(),
          full_name: row.full_name || row.usn || "",
          name: row.full_name || row.usn || "",
          role: row.role || "Team Member",
          email: row.email || ""
        };
      })
    });
  }
  return out;
}

function getCohortProjects_() {
  var sheetRows = loadCohortProjectsFromSheet_();
  var seed = getPreseededProjects_();
  if (!sheetRows.length) return seed;

  var seedByTeam = {};
  for (var s = 0; s < seed.length; s++) {
    var sp = seed[s];
    var stid = String((sp.team && sp.team.team_id) || sp.owner_id || "").toUpperCase();
    if (stid) seedByTeam[stid] = sp;
  }

  return sheetRows.map(function (row) {
    var rtid = String((row.team && row.team.team_id) || row.owner_id || "").toUpperCase();
    var base = seedByTeam[rtid];
    if (!base) return row;

    return {
      project_id: row.project_id || base.project_id,
      owner_id: row.owner_id || base.owner_id,
      project_title: row.project_title || base.project_title,
      theme_no: row.theme_no || base.theme_no,
      theme_name: row.theme_name || base.theme_name,
      abstract: base.abstract,
      problem_statement: base.problem_statement,
      objectives: base.objectives,
      technologies: base.technologies,
      github_url: base.github_url,
      demo_url: base.demo_url,
      status: row.status || base.status,
      gate_status: row.gate_status || base.gate_status,
      created_at: base.created_at,
      team: Object.assign({}, base.team || {}, row.team || {}),
      faculty: row.faculty && row.faculty.full_name ? row.faculty : base.faculty,
      members: row.members && row.members.length ? row.members : base.members,
      stages: base.stages
    };
  });
}

function getThemesMetadata_() {
  return [
    { id: 1, name: "Data Storage and Retrieval Systems", count: 4, desc: "Specialized systems for indexing, caching, storage engines, and persistent query retrieval." },
    { id: 2, name: "Edge Computing & Distributed Systems", count: 6, desc: "Decentralized consensus, microservices, edge intelligence, and distributed streaming." },
    { id: 3, name: "Autonomous & Intelligent Agents", count: 6, desc: "Multi-agent systems, decision engines, autonomous pipelines, and cognitive workflows." },
    { id: 4, name: "High-Throughput Stream Processing", count: 5, desc: "Telemetry ingestion, event routers, low-latency queues, and metric transformation." },
    { id: 5, name: "Applied AI & Computer Vision", count: 5, desc: "Perception pipelines, edge vision inference, multimodal analysis, and spatial diagnostics." },
    { id: 6, name: "Secure & Trustworthy Computing", count: 5, desc: "Zero-trust architectures, tamper-evident ledgers, privacy-preserving systems, and audit engines." }
  ];
}

/**
 * Project list for the browser without stage contents (only number, status, score).
 * The full stage contents come with each team's portfolio when it is opened
 * (getTeamPortfolio), which replaces these anyway; sending them made this response ~0.9 MB.
 */
function lightProjects_(projects) {
  return projects.map(function (p) {
    var copy = {};
    for (var k in p) copy[k] = p[k];
    if (Array.isArray(p.stages)) {
      copy.stages = p.stages.map(function (st) {
        return { stage_number: st.stage_number, status: st.status, score: st.score };
      });
    }
    return copy;
  });
}

function getDepartmentOverview_() {
  var teams = lightProjects_(getCohortProjects_());
  var themes = getThemesMetadata_();
  var master = null;
  try {
    master = getMasterSpreadsheet_();
  } catch (e) {
    master = null;
  }

  return {
    totalTeams: teams.length,
    themes: themes,
    projects: teams,
    department: CONFIG.DEPARTMENT_NAME,
    institution: CONFIG.INSTITUTION_NAME,
    hod: CONFIG.HOD_NAME,
    spreadsheet_id: master ? master.getId() : "",
    spreadsheet_url: master ? master.getUrl() : "",
    data_source: loadCohortProjectsFromSheet_().length ? "sheet" : "seed"
  };
}

function seedDemoData_() {
  return withLock_(function () {
    var ss = getMasterSpreadsheet_();
    if (!ss) throw new Error("Database not connected.");
    initializeMasterDatabase_(ss.getId());

    var teamsSheet = ss.getSheetByName("Teams");
    var membersSheet = ss.getSheetByName("TeamMembers");
    var facultySheet = ss.getSheetByName("Faculty");

    var projects = getPreseededProjects_();
    var now = new Date().toISOString();

    if (teamsSheet.getLastRow() > 1) {
      return { success: true, message: "Database already contains " + (teamsSheet.getLastRow() - 1) + " teams.", totalTeams: teamsSheet.getLastRow() - 1 };
    }

    var teamRows = [];
    var memberRows = [];
    var facultyMap = {};

    for (var i = 0; i < projects.length; i++) {
      var p = projects[i];
      var tid = (p.team && p.team.team_id) || p.owner_id || p.id || ("TEAM-" + (i + 1));
      var fac = p.faculty || {};
      
      teamRows.push([
        tid,
        p.project_title || p.title || "Project",
        p.theme_no || 1,
        p.theme_name || "",
        "CSE(AI)",
        fac.faculty_id || "FAC-01",
        fac.full_name || fac.name || "Faculty Guide",
        fac.email || "faculty@kletech.ac.in",
        p.status || "Active",
        p.gate_status || "Stage 0 Complete",
        "2026–27",
        now
      ]);

      if (fac.email && !facultyMap[fac.email]) {
        facultyMap[fac.email] = [fac.faculty_id || ("FAC-" + (i + 1)), fac.full_name || fac.name || "Faculty", fac.email, "CSE(AI)", "Guide"];
      }

      var mems = p.members || [];
      for (var j = 0; j < mems.length; j++) {
        var m = mems[j];
        memberRows.push([
          Utilities.getUuid(),
          tid,
          m.usn || ("01FE24BCI" + (100 + j)),
          m.full_name || m.name || "Student",
          m.role || (j === 0 ? "Team Lead" : "Team Member"),
          (m.usn ? m.usn.toLowerCase() + "@kletech.ac.in" : "student@kletech.ac.in")
        ]);
      }
    }

    if (teamRows.length > 0) {
      teamsSheet.getRange(2, 1, teamRows.length, teamRows[0].length).setValues(teamRows);
    }
    if (memberRows.length > 0) {
      membersSheet.getRange(2, 1, memberRows.length, memberRows[0].length).setValues(memberRows);
    }
    var facRows = Object.values(facultyMap);
    if (facRows.length > 0) {
      facultySheet.getRange(2, 1, facRows.length, facRows[0].length).setValues(facRows);
    }

    return {
      success: true,
      message: "Successfully seeded " + projects.length + " cohort teams across 6 themes.",
      totalTeams: projects.length
    };
  });
}

/** Cohort projects for the browser (action getCohortSeedProjects). */
function getCohortSeedProjects_() {
  return lightProjects_(getCohortProjects_());
}

var SEED_PROJECTS_MEMO_ = null;

/**
 * Built-in cohort seed (33 projects). Stored as JSON in seed_data.html so it is read only by
 * requests that need it, instead of being loaded as server code on every request.
 */
function getPreseededProjects_() {
  if (!SEED_PROJECTS_MEMO_) {
    SEED_PROJECTS_MEMO_ = JSON.parse(readEncodedFile_("seed_data"));
  }
  return SEED_PROJECTS_MEMO_;
}
