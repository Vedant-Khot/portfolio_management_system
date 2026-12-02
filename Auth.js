/**
 * ============================================================================
 * ProjectGate AI — Auth.gs
 * Institutional Authentication & Server-Side RBAC Enforcement
 * Department of CSE(AI) - KLE Technological University, Hubballi
 * ============================================================================
 */

/**
 * Return official CSE(AI) faculty list
 */
function getFacultyDirectory_() {
  try {
    var sheetFac = batchReadTable_("Faculty");
    if (sheetFac && sheetFac.length) {
      return sheetFac.map(function (f) {
        return {
          faculty_id: f.faculty_id,
          name: f.full_name || f.name,
          full_name: f.full_name || f.name,
          email: f.email,
          designation: f.designation || "Guide",
          role: "Faculty"
        };
      });
    }
  } catch (e) {
    Logger.log("getFacultyDirectory sheet: " + e.message);
  }
  return DEFAULT_FACULTY_DIRECTORY_;
}

/** Curated faculty directory (canonical IDs and e-mails). */
/** Curated faculty directory. email = official institutional address; legacy_emails = old
 *  addresses still accepted at login and used to migrate sheet records. */
var DEFAULT_FACULTY_DIRECTORY_ = [
    { faculty_id: "FAC-01", name: "Ms. Jyothi Patil", full_name: "Ms. Jyothi Patil", email: "jyothi.patil@kletech.ac.in", alt_email: "", legacy_emails: ["msjyothipatil@kletech.ac.in","jyothi.p@kletech.ac.in"], designation: "Assistant Professor", role: "Faculty" },
    { faculty_id: "FAC-02", name: "Ms. Umadevi F M", full_name: "Ms. Umadevi F M", email: "uma_devi_fm@kletech.ac.in", alt_email: "", legacy_emails: ["msumadevifm@kletech.ac.in","umadevi.fm@kletech.ac.in"], designation: "Assistant Professor", role: "Faculty" },
    { faculty_id: "FAC-03", name: "Ms. Shrushti Gani", full_name: "Ms. Shrushti Gani", email: "shrushti.gani@kletech.ac.in", alt_email: "", legacy_emails: ["msshrushtigani@kletech.ac.in"], designation: "Assistant Professor", role: "Faculty" },
    { faculty_id: "FAC-04", name: "Ms. Pooja P Shettar", full_name: "Ms. Pooja P Shettar", email: "poojashettar85@kletech.ac.in", alt_email: "", legacy_emails: ["mspoorjashettar@kletech.ac.in","pooja.shettar@kletech.ac.in","mspooajpshettar@kletech.ac.in"], designation: "Assistant Professor", role: "Faculty" },
    { faculty_id: "FAC-05", name: "Ms. Sneha Varur", full_name: "Ms. Sneha Varur", email: "sneha.varur@kletech.ac.in", alt_email: "", legacy_emails: ["mssnehavarur@kletech.ac.in"], designation: "Assistant Professor", role: "Faculty" },
    { faculty_id: "FAC-06", name: "Mr. Dheerajkumar", full_name: "Mr. Dheerajkumar", email: "dheerajkumar@kletech.ac.in", alt_email: "", legacy_emails: ["mrdheerajkumar@kletech.ac.in"], designation: "Assistant Professor", role: "Faculty" },
    { faculty_id: "FAC-07", name: "Ms. N D Kulenavar", full_name: "Ms. N D Kulenavar", email: "kulenavar@kletech.ac.in", alt_email: "", legacy_emails: ["msndkulenavar@kletech.ac.in","nd.kulenavar@kletech.ac.in"], designation: "Assistant Professor", role: "Faculty" },
    { faculty_id: "FAC-08", name: "Ms. Arundati Aralimatti", full_name: "Ms. Arundati Aralimatti", email: "arundati.aralimatti@kletech.ac.in", alt_email: "", legacy_emails: ["msarundatiaralimatti@kletech.ac.in","arundati.a@kletech.ac.in"], designation: "Assistant Professor", role: "Faculty" },
    { faculty_id: "FAC-09", name: "Ms. Sadaf Anjum Savanur", full_name: "Ms. Sadaf Anjum Savanur", email: "sadaf.savanur@kletech.ac.in", alt_email: "", legacy_emails: ["mssadafanjumsavanur@kletech.ac.in","sadaf.anjum@kletech.ac.in","mssadafanjumsavanu@kletech.ac.in"], designation: "Assistant Professor", role: "Faculty" },
    { faculty_id: "FAC-10", name: "Mr. Pavankumar Saunshi", full_name: "Mr. Pavankumar Saunshi", email: "pavankumar.saunshi@kletech.ac.in", alt_email: "", legacy_emails: ["mrpavankumarsaunshi@kletech.ac.in","pavankumar.s@kletech.ac.in"], designation: "Assistant Professor", role: "Faculty" },
    { faculty_id: "FAC-11", name: "Mr. Amit Kachavimath", full_name: "Mr. Amit Kachavimath", email: "amitk@kletech.ac.in", alt_email: "", legacy_emails: ["amit.k@kletech.ac.in","mramitkachavimath@kletech.ac.in"], designation: "Assistant Professor", role: "Faculty" },
    { faculty_id: "FAC-12", name: "Mr. Mallikarjun Akki", full_name: "Mr. Mallikarjun Akki", email: "mallikarjun.akki@kletech.ac.in", alt_email: "", legacy_emails: ["mrmallikarjunakki@kletech.ac.in"], designation: "Assistant Professor", role: "Faculty" },
    { faculty_id: "FAC-13", name: "Mr. Maheshgouda Patil", full_name: "Mr. Maheshgouda Patil", email: "maheshgouda.patil@kletech.ac.in", alt_email: "", legacy_emails: ["mrmaheshgoudapatil@kletech.ac.in","maheshgouda.p@kletech.ac.in"], designation: "Assistant Professor", role: "Faculty" },
    { faculty_id: "FAC-14", name: "Ms. Soumya Patil", full_name: "Ms. Soumya Patil", email: "soumya.patil@kletech.ac.in", alt_email: "", legacy_emails: ["mssoumyapatil@kletech.ac.in"], designation: "Assistant Professor", role: "Faculty" }
];

/**
 * Official 130-Student Cohort from Mini_Project_Theme_Wise_Students_Guides_Final_Order_v3.xlsx
 * Each entry: [USN / Student ID, Full Name, Team ID, isLead (1/0), Theme No]
 */
var COHORT_STUDENTS_COMPACT = [
  ["01FE24BCI044", "Bhoomi B", "A-01", 1, 1],
  ["01FE24BCI061", "Sneha S", "A-01", 0, 1],
  ["01FE24BCI005", "Soumya P", "A-01", 0, 1],
  ["01FE24BCI083", "Shubham M", "A-01", 0, 1],
  ["01FE24BCI120", "Aditya Gavimath", "B-04", 1, 1],
  ["01FE24BCI106", "Arun Hadimani", "B-04", 0, 1],
  ["01FE24BCI107", "Kartik Hegde", "B-04", 0, 1],
  ["01FE25BCI701", "Prajwal B", "B-04", 0, 1],
  ["01FE24BCI118", "Keerthana K", "B-05", 1, 1],
  ["01FE24BCI108", "Sukanya", "B-05", 0, 1],
  ["01FE24BCI105", "Pooja", "B-05", 0, 1],
  ["01FE24BCI109", "Sakshi", "B-05", 0, 1],
  ["01FE24BCI047", "Rohan Baddur", "A-17", 1, 1],
  ["01FE24BCI063", "Adarsh Benawadi", "A-17", 0, 1],
  ["01FE24BCI048", "Sandesh Tonni", "A-17", 0, 1],
  ["01FE24BCI046", "Anupriya S", "A-08", 1, 2],
  ["01FE24BCI049", "Pavitra J", "A-08", 0, 2],
  ["01FE24BCI050", "Anushree A", "A-08", 0, 2],
  ["01FE24BCI030", "Sahana A", "A-08", 0, 2],
  ["01FE24BCI082", "Varsha K", "A-09", 1, 2],
  ["01FE24BCI068", "Gayathri Davara", "A-09", 0, 2],
  ["01FE24BCI057", "Krupa Akki", "A-09", 0, 2],
  ["01FE24BCI002", "Srushti Shetti", "A-09", 0, 2],
  ["01FE24BCI045", "Avinash B Z", "A-13", 1, 2],
  ["01FE24BCI054", "Sagar B U", "A-13", 0, 2],
  ["01FE24BCI039", "Ramesh S K", "A-13", 0, 2],
  ["01FE24BCI052", "ABHINANDAN", "A-13", 0, 2],
  ["01FE24BCI117", "Ananya Bhat", "B-10", 1, 2],
  ["01FE24BCI110", "Priya Kshirsagar", "B-10", 0, 2],
  ["01FE25BCI710", "Gurusiddeshwar N", "B-10", 0, 2],
  ["01FE24BCI090", "Amit K", "B-10", 0, 2],
  ["01FE24BCI006", "Prathamesh Eedigi", "A-10", 1, 3],
  ["01FE24BCI073", "Sunayana Kamat", "A-10", 0, 3],
  ["01FE24BCI084", "Jaideep", "A-10", 0, 3],
  ["01FE24BCI087", "Nilaksha", "A-10", 0, 3],
  ["01FE24BCI051", "Vaishnavi K", "A-02", 1, 3],
  ["01FE24BCI042", "Shreenidhi D", "A-02", 0, 3],
  ["01FE24BCI019", "Suhas K", "A-02", 0, 3],
  ["01FE24BCI037", "Sanket  Y U", "A-02", 0, 3],
  ["01FE24BCI036", "BHAVANA", "A-14", 1, 3],
  ["01FE24BCI038", "ZAKIYA", "A-14", 0, 3],
  ["01FE24BCI040", "PRADEEP", "A-14", 0, 3],
  ["01FE24BCI055", "VIKITA R", "A-14", 0, 3],
  ["01FE24BCI095", "Sankalp Patil", "B-01", 1, 3],
  ["01FE24BCI014", "Sai Jarkiholi", "B-01", 0, 3],
  ["01FE24BCI100", "Pranav Naik", "B-01", 0, 3],
  ["01FE24BCI102", "Abdul Khadar I", "B-01", 0, 3],
  ["01FE24BCI098", "Chaitanya", "B-07", 1, 3],
  ["01FE24BCI121", "Soumya", "B-07", 0, 3],
  ["01FE25BCI706", "Chaitra", "B-07", 0, 3],
  ["01FE24BCI103", "Shridevi", "B-07", 0, 3],
  ["01FE24BCI076", "Mudit J Nayak", "A-05", 1, 4],
  ["01FE24BCI009", "Anusha Hebasur", "A-05", 0, 4],
  ["01FE24BCI072", "Kartik NHM", "A-05", 0, 4],
  ["01FE24BCI059", "Aditya Patil", "A-05", 0, 4],
  ["01FE24BCI066", "Chhavi Mishra", "A-07", 1, 4],
  ["01FE24BCI043", "Hrishikesh Patil", "A-07", 0, 4],
  ["01FE24BCI074", "Vaibhav P", "A-07", 0, 4],
  ["01FE24BCI067", "M Janaki", "A-07", 0, 4],
  ["01FE24BCI008", "Vageesh Mathad", "B-11", 1, 4],
  ["01FE24BCI012", "Mehak sayed Yusuf", "B-11", 0, 4],
  ["01FE24BCI021", "Joel Biju", "B-11", 0, 4],
  ["01FE22BCI009", "Ishani", "B-11", 0, 4], // new admission, added 30 Nov (USN fixed from 007)
  ["01FE24BCI011", "Adarsh MR", "B-12", 1, 4],
  ["01FE24BCI097", "Krish Janagekar", "B-12", 0, 4],
  ["01FE25BCI704", "Vivek Raikar", "B-12", 0, 4],
  ["01FE24BCI123", "Akash", "B-12", 0, 4],
  ["01FE24BCI093", "Vineet", "B-13", 1, 4],
  ["01FE24BCI113", "Manasa", "B-13", 0, 4],
  ["01FE24BCI116", "Mahadev P", "B-13", 0, 4],
  ["01FE24BCI092", "Arihant A N", "B-13", 0, 4],
  ["01FE24BCI119", "Renuka", "B-14", 1, 4],
  ["01FE24BCI094", "Divya", "B-14", 0, 4],
  ["01FE24BCI104", "B Bhagyashree", "B-14", 0, 4],
  ["01FE24BCI024", "Akshay Bhat", "B-14", 0, 4],
  ["01FE24BCI020", "Srujana patil", "A-06", 1, 5],
  ["01FE24BCI064", "Yash Raj", "A-06", 0, 5],
  ["01FE24BCI010", "Yashwanth Reddy", "A-06", 0, 5],
  ["01FE24BCI058", "Abhinav Raj", "A-06", 0, 5],
  ["01FE24BCI085", "Sumanth Patil", "A-04", 1, 5],
  ["01FE24BCI070", "Neil Mascarenhas", "A-04", 0, 5],
  ["01FE24BCI078", "Dasari Joshua", "A-04", 0, 5],
  ["01FE24BCI081", "Akash Dani", "A-04", 0, 5],
  ["01FE24BCI096", "Ankush", "B-03", 1, 5],
  ["01FE24BCI013", "Shrikar", "B-03", 0, 5],
  ["01FE24BCI033", "P Sai sri ram", "B-03", 0, 5],
  ["01FE24BCI032", "Shreya u", "B-03", 0, 5],
  ["01FE25BCI705", "Alsaba A", "B-06", 1, 5],
  ["01FE25BCI708", "Rakshita K", "B-06", 0, 5],
  ["01FE25BCI703", "Omkar M", "B-06", 0, 5],
  ["01FE25BCI707", "Harsh H", "B-06", 0, 5],
  ["01FE24BCI028", "Vedant Khot", "A-03", 1, 6],
  ["01FE24BCI029", "Nupur Bagave", "A-03", 0, 6],
  ["01FE24BCI062", "Parth Karpe", "A-03", 0, 6],
  ["01FE24BCI003", "Sachi Aratti", "A-03", 0, 6],
  ["01FE24BCI071", "Adarsh W", "A-11", 1, 6],
  ["01FE24BCI115", "Mansi D", "A-11", 0, 6],
  ["01FE24BCI001", "Shravya A", "A-11", 0, 6],
  ["01FE24BCI007", "Tanamayee K", "A-11", 0, 6],
  ["01FE24BCI088", "Akshata Patil", "A-12", 1, 6],
  ["01FE24BCI041", "Srujana B", "A-12", 0, 6],
  ["01FE24BCI031", "Mythri Gaded", "A-12", 0, 6],
  ["01FE24BCI075", "Vandana A M", "A-12", 0, 6],
  ["01FE24BCI035", "Monika M B", "A-15", 1, 6],
  ["01FE24BCI080", "Akshatha M", "A-15", 0, 6],
  ["01FE24BCI056", "Kalavva  MANVI", "A-15", 0, 6],
  ["01FE23BCI112", "Abhishek N", "A-15", 0, 6],
  ["01FE24BCI060", "Vishal p k", "A-16", 1, 6],
  ["01FE24BCI086", "Vinayak s k", "A-16", 0, 6],
  ["01FE24BCI077", "Manoj b kamath", "A-16", 0, 6],
  ["01FE24BCI053", "Sushilendra E", "A-16", 0, 6],
  ["01FE24BCI004", "Shifa", "A-18", 1, 6],
  ["01FE24BCI079", "Bhakti", "A-18", 0, 6],
  ["01FE24BCI065", "Chinmayee", "A-18", 0, 6],
  ["01FE24BCI069", "Vinay", "A-18", 0, 6],
  ["01FE24BCI034", "Abhinandan Patil", "B-02", 1, 6],
  ["01FE24BCI018", "Preetam N G", "B-02", 0, 6],
  ["01FE24BCI027", "Chanabasappa Metgud", "B-02", 0, 6],
  ["01FE24BCI025", "Sai Aaryan Muktineni", "B-02", 0, 6],
  ["01FE24BCI089", "Chirag Salecha", "B-08", 1, 6],
  ["01FE24BCI091", "Achyuth RH", "B-08", 0, 6],
  ["01FE25BCI709", "Abhijit RH", "B-08", 0, 6],
  ["01FE25BCI712", "Sagar PM", "B-08", 0, 6],
  ["01FE24BCI022", "Jayapal Mukre", "B-09", 1, 6],
  ["01FE24BCI017", "Amogh Loni", "B-09", 0, 6],
  ["01FE24BCI101", "Sammed Patil", "B-09", 0, 6],
  ["01FE24BCI114", "Humera", "B-09", 0, 6],
  ["01FE23BCI084", "Rohit", "B-15", 1, 6],
  ["01FE23BCI046", "Suryakant", "B-15", 0, 6],
  ["01FE23BCI008", "Saif Ali", "B-15", 0, 6],
  ["01FE23BCI004", "Pranav T", "B-15", 0, 6],
];


/**
 * Authenticate a login attempt and issue a signed session token.
 * Identity, role and team come from the roster; the password must match the
 * stored hash (the default password only works until the user sets their own).
 */
function authenticateUser_(identifier, password, role) {
  var id = String(identifier || "").trim();
  if (!id) return { success: false, message: "Please provide an email or USN." };

  var throttleId = id.toLowerCase();
  try {
    assertNotThrottled_("login", throttleId, LOGIN_MAX_FAILURES_);
  } catch (lockErr) {
    logLoginFailure_(id, null, "locked_out");
    throw lockErr;
  }

  var account = resolveAccountIdentity_(id);
  if (!account || !verifyAccountPassword_(account, password)) {
    var failures = recordThrottleFailure_("login", throttleId);
    logLoginFailure_(id, account, account ? loginPasswordState_(account) : "no_account", failures);
    // Same message for unknown accounts and wrong passwords (no account enumeration).
    return { success: false, message: "Invalid credentials. Please verify your ID and password." };
  }
  clearThrottle_("login", throttleId);

  var sess = account.profile;
  sess.loginId = account.loginId;
  sess.sessionVersion = getSessionVersion_(account.loginId);
  var issued = issueSessionToken_(sess);
  sess.token = issued.token;
  sess.tokenExpiresAt = issued.expiresAt;
  try {
    logAuthAudit_(account.loginId, "login", "role=" + account.role);
  } catch (e) {}
  return { success: true, session: sess, user: sess };
}

/**
 * Why a password check failed, for the audit log (the password itself is never logged).
 *   wrong_password_own_set  - the user set their own password; the default no longer works
 *   wrong_default_password  - still on the default password, but typed something else
 */
function loginPasswordState_(account) {
  var row = null;
  try { row = findUserRowByLogin_(account.loginId); } catch (e) {}
  var ownSet = row && row.password_hash && row.password_salt && String(row.must_change_password).toUpperCase() === "FALSE";
  return ownSet ? "wrong_password_own_set" : "wrong_default_password";
}

function logLoginFailure_(typedId, account, reason, failures) {
  try {
    var who = account ? account.loginId : String(typedId || "").trim().toUpperCase();
    logAuthAudit_(who, "login_failed", reason + (failures ? " (failure " + failures + "/" + LOGIN_MAX_FAILURES_ + ")" : "") +
      (account ? "" : " typed=" + String(typedId || "").slice(0, 80)));
  } catch (e) {}
}

/**
 * HOD diagnostic: everything the server knows about why an account can or cannot log in.
 */
function adminDiagnoseLogin_(identifier) {
  var id = String(identifier || "").trim();
  if (!id) throw new Error("Enter a USN or e-mail.");
  var account = resolveAccountIdentity_(id);
  var report = {
    typed: id,
    accountFound: Boolean(account),
    verdict: ""
  };
  if (!account) {
    report.verdict = "NO ACCOUNT: this ID is not in the TeamMembers sheet, the cohort roster, the faculty directory or the HOD aliases. Check for a typo or add the student to the roster.";
    return report;
  }

  report.loginId = account.loginId;
  report.role = account.role;
  report.name = account.profile.name;
  report.teamId = account.profile.teamId || "";
  if (account.kind === "Student") {
    var inSheet = batchReadTable_("TeamMembers").some(function (m) {
      return String(m.usn || "").toUpperCase().trim() === account.loginId;
    });
    report.rosterSource = inSheet ? "TeamMembers sheet" : "built-in cohort roster (not yet in the TeamMembers sheet)";
  } else {
    report.rosterSource = account.kind;
  }

  var row = findUserRowByLogin_(account.loginId);
  var ownSet = Boolean(row && row.password_hash && row.password_salt && String(row.must_change_password).toUpperCase() === "FALSE");
  report.usersRow = row ? {
    exists: true,
    ownPasswordSet: ownSet,
    must_change_password: String(row.must_change_password),
    status: String(row.status || ""),
    created_at: cellToIso_(row.created_at),
    session_version: Number(row.session_version || 0)
  } : { exists: false, ownPasswordSet: false };
  report.defaultPasswordWorks = !ownSet;

  var failures = Number(CacheService.getScriptCache().get(throttleKey_("login", account.loginId.toLowerCase())) || 0);
  report.recentFailures = failures;
  report.lockedOut = failures >= LOGIN_MAX_FAILURES_;

  report.recentAuthEvents = batchReadTable_("AuthAudit").filter(function (r) {
    return String(r.user_id || "").toUpperCase() === String(account.loginId).toUpperCase();
  }).slice(-10).map(function (r) {
    return cellToIso_(r.timestamp) + "  " + r.action + (r.detail ? "  " + r.detail : "");
  });

  if (report.lockedOut) {
    report.verdict = "LOCKED OUT: " + failures + " failed attempts in the last 15 minutes. Wait 15 minutes, or use Reset Password to clear it now.";
  } else if (ownSet) {
    report.verdict = "OWN PASSWORD SET: the default password (" + (account.kind === "Student" ? "12345" : "cseai@123") +
      ") no longer works for this account. If they forgot it, use Reset Password.";
  } else {
    report.verdict = "DEFAULT PASSWORD ACTIVE: the account should log in with " + (account.kind === "Student" ? "12345" : "cseai@123") +
      ". If it still fails, check the exact ID typed and the recent events below.";
  }
  return report;
}
