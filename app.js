// 1. Firebase setup
// Replace this config with your own from the Firebase console
const firebaseConfig = {
  apiKey: "AIzaSyCr6UMJhYGIWGWZ7P7vte1mfXzswtK1-ns",
  authDomain: "track-my-scholarships-ed85a.firebaseapp.com",
  projectId: "track-my-scholarships-ed85a",
  storageBucket: "track-my-scholarships-ed85a.firebasestorage.app",
  messagingSenderId: "358012270532",
  appId: "1:358012270532:web:42eb4a78a76c0640329691"
};

firebase.initializeApp(firebaseConfig);
const auth = firebase.auth();
const db = firebase.firestore();

// 2. DOM elements
const loginScreen = document.getElementById("login-screen");
const appShell = document.getElementById("app-shell");
const googleSignInBtn = document.getElementById("google-signin");
const logoutBtn = document.getElementById("logout-btn");

const navLinks = document.querySelectorAll(".nav-link");
const views = document.querySelectorAll(".view");

const scholarshipForm = document.getElementById("scholarship-form");
const tableBody = document.querySelector("#scholarship-table tbody");

const calendarTitle = document.getElementById("calendar-title");
const calendarGrid = document.getElementById("calendar-grid");
const prevMonthBtn = document.getElementById("prev-month");
const nextMonthBtn = document.getElementById("next-month");

let currentUser = null;
let scholarships = [];
let currentMonth = new Date().getMonth();
let currentYear = new Date().getFullYear();

// 3. Auth state listener
auth.onAuthStateChanged(user => {
  if (user) {
    currentUser = user;
    loginScreen.classList.add("hidden");
    appShell.classList.remove("hidden");
    loadScholarships();
  } else {
    currentUser = null;
    appShell.classList.add("hidden");
    loginScreen.classList.remove("hidden");
  }
});

// 4. Google Sign-In
googleSignInBtn.addEventListener("click", () => {
  const provider = new firebase.auth.GoogleAuthProvider();
  auth.signInWithPopup(provider).catch(err => {
    alert("Error signing in: " + err.message);
  });
});

// 5. Logout
logoutBtn.addEventListener("click", () => {
  auth.signOut();
});

// 6. Navigation between views
navLinks.forEach(btn => {
  btn.addEventListener("click", () => {
    const viewId = btn.getAttribute("data-view");
    if (!viewId) return;

    navLinks.forEach(b => b.classList.remove("active"));
    btn.classList.add("active");

    views.forEach(v => v.classList.remove("active-view"));
    document.getElementById(viewId).classList.add("active-view");
  });
});

// 7. Add scholarship
scholarshipForm.addEventListener("submit", async e => {
  e.preventDefault();
  if (!currentUser) return;

  const name = document.getElementById("name").value.trim();
  const deadline = document.getElementById("deadline").value;
  const amount = document.getElementById("amount").value.trim();
  const teacherRec = document.getElementById("teacherRec").value;
  const essayRequired = document.getElementById("essayRequired").value;
  const website = document.getElementById("website").value.trim();

  if (!name || !deadline) {
    alert("Please fill in at least name and deadline.");
    return;
  }

  try {
    await db.collection("scholarships").add({
      userId: currentUser.uid,
      name,
      deadline, // stored as YYYY-MM-DD
      amount,
      teacherRec,
      essayRequired,
      website,
      createdAt: firebase.firestore.FieldValue.serverTimestamp()
    });

    scholarshipForm.reset();
    // Switch to list view
    document.querySelector('[data-view="list-view"]').click();
    loadScholarships();
  } catch (err) {
    alert("Error saving scholarship: " + err.message);
  }
});

// 8. Load scholarships for current user
async function loadScholarships() {
  if (!currentUser) return;

  const snapshot = await db
    .collection("scholarships")
    .where("userId", "==", currentUser.uid)
    .orderBy("deadline")
    .get();

  scholarships = snapshot.docs.map(doc => ({
    id: doc.id,
    ...doc.data()
  }));

  renderTable();
  renderCalendar();
}

// 9. Render table
function renderTable() {
  tableBody.innerHTML = "";

  const today = new Date();

  scholarships.forEach(s => {
    const tr = document.createElement("tr");

    const deadlineDate = s.deadline ? new Date(s.deadline + "T00:00:00") : null;
    let deadlineDisplay = s.deadline || "";
    let statusCellContent = "";

    if (deadlineDate) {
      const diff = deadlineDate - today;
      const days = Math.ceil(diff / (1000 * 60 * 60 * 24));

      if (days < 0) {
        statusCellContent = `<span class="badge-danger">Overdue</span>`;
      } else if (days <= 7) {
        statusCellContent = `<span class="badge-upcoming">Due in ${days} day${days === 1 ? "" : "s"}</span>`;
      }
    }

    tr.innerHTML = `
      <td>${escapeHtml(s.name)}</td>
      <td>
        ${deadlineDisplay}
        ${statusCellContent ? "<br>" + statusCellContent : ""}
      </td>
      <td>${escapeHtml(s.amount || "")}</td>
      <td>${s.teacherRec === "yes" ? "Yes" : "No"}</td>
      <td>${s.essayRequired === "yes" ? "Yes" : "No"}</td>
      <td>
        ${
          s.website
            ? `<a href="${escapeAttr(s.website)}" target="_blank" class="link">Open</a>`
            : ""
        }
      </td>
      <td><button class="btn-small" data-edit="${s.id}">Edit</button></td>
      <td><button class="btn-small" data-delete="${s.id}">Delete</button></td>
    `;

    tableBody.appendChild(tr);
  });

  // Attach edit/delete handlers
  tableBody.querySelectorAll("[data-delete]").forEach(btn => {
    btn.addEventListener("click", () => {
      const id = btn.getAttribute("data-delete");
      deleteScholarship(id);
    });
  });

  tableBody.querySelectorAll("[data-edit]").forEach(btn => {
    btn.addEventListener("click", () => {
      const id = btn.getAttribute("data-edit");
      startEditScholarship(id);
    });
  });
}

// 10. Delete scholarship
async function deleteScholarship(id) {
  if (!confirm("Delete this scholarship?")) return;
  try {
    await db.collection("scholarships").doc(id).delete();
    loadScholarships();
  } catch (err) {
    alert("Error deleting: " + err.message);
  }
}

// 11. Edit scholarship (simple: load into form and delete original)
function startEditScholarship(id) {
  const s = scholarships.find(x => x.id === id);
  if (!s) return;

  document.getElementById("name").value = s.name || "";
  document.getElementById("deadline").value = s.deadline || "";
  document.getElementById("amount").value = s.amount || "";
  document.getElementById("teacherRec").value = s.teacherRec || "no";
  document.getElementById("essayRequired").value = s.essayRequired || "no";
  document.getElementById("website").value = s.website || "";

  // Delete original; saving will create updated one
  db.collection("scholarships").doc(id).delete();

  // Switch to add view
  document.querySelector('[data-view="add-view"]').click();
}

// 12. Calendar rendering
function renderCalendar() {
  calendarGrid.innerHTML = "";

  const firstDay = new Date(currentYear, currentMonth, 1);
  const startDay = firstDay.getDay(); // 0-6
  const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();

  const monthName = firstDay.toLocaleString("default", { month: "long" });
  calendarTitle.textContent = `${monthName} ${currentYear}`;

  // Weekday header
  const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  weekdays.forEach(d => {
    const cell = document.createElement("div");
    cell.className = "calendar-weekday";
    cell.textContent = d;
    calendarGrid.appendChild(cell);
  });

  // Empty cells before first day
  for (let i = 0; i < startDay; i++) {
    const cell = document.createElement("div");
    cell.className = "calendar-cell";
    calendarGrid.appendChild(cell);
  }

  // Map deadlines by date
  const deadlinesByDay = {};
  scholarships.forEach(s => {
    if (!s.deadline) return;
    const d = new Date(s.deadline + "T00:00:00");
    if (d.getMonth() === currentMonth && d.getFullYear() === currentYear) {
      const day = d.getDate();
      if (!deadlinesByDay[day]) deadlinesByDay[day] = [];
      deadlinesByDay[day].push(s);
    }
  });

  // Day cells
  for (let day = 1; day <= daysInMonth; day++) {
    const cell = document.createElement("div");
    cell.className = "calendar-cell";

    const dateLabel = document.createElement("div");
    dateLabel.className = "calendar-date";
    dateLabel.textContent = day;
    cell.appendChild(dateLabel);

    const items = deadlinesByDay[day] || [];
    items.forEach(s => {
      const badge = document.createElement("div");
      badge.className = "calendar-deadline";
      badge.textContent = s.name;
      cell.appendChild(badge);
    });

    calendarGrid.appendChild(cell);
  }
}

// 13. Calendar navigation
prevMonthBtn.addEventListener("click", () => {
  currentMonth--;
  if (currentMonth < 0) {
    currentMonth = 11;
    currentYear--;
  }
  renderCalendar();
});

nextMonthBtn.addEventListener("click", () => {
  currentMonth++;
  if (currentMonth > 11) {
    currentMonth = 0;
    currentYear++;
  }
  renderCalendar();
});

// 14. Helpers to avoid HTML injection
function escapeHtml(str) {
  if (!str) return "";
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function escapeAttr(str) {
  if (!str) return "";
  return str.replace(/"/g, "&quot;");
}
