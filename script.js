"use strict";

/* =====================================================
   1. FIREBASE CONFIGURATION
   ===================================================== */
const firebaseConfig = {
  apiKey: "AIzaSyCTmiuLpeeCERg-4n6KlxsK5GxNOqR98Cw",
  authDomain: "parking-fee-calculator-614a4.firebaseapp.com",
  projectId: "parking-fee-calculator-614a4",
  storageBucket: "parking-fee-calculator-614a4.firebasestorage.app",
  messagingSenderId: "314571661343",
  appId: "1:314571661343:web:483ca3585676dd09e6752a"
};

firebase.initializeApp(firebaseConfig);
const auth = firebase.auth();
const db = firebase.firestore();

/* =====================================================
   2. PARKING RULES & CAPACITY
   ===================================================== */
const RULES = {
  currency: "₱",
  perFullHour: 10,
  maxDays: 30,
  capacity: {
    large: 50,
    small: 50
  },
  sizes: {
    large: { groupLabel: "Large vehicles", label: "Large vehicle", startFee: 50 },
    small: { groupLabel: "Small vehicles", label: "Small vehicle", startFee: 20 }
  },
  vehicles: {
    sedan:      { label: "Sedan",        size: "large" },
    suv:        { label: "SUV",          size: "large" },
    pickup:     { label: "Pickup truck", size: "large" },
    van:        { label: "Van",          size: "large" },
    truck:      { label: "Truck",        size: "large" },
    motorcycle: { label: "Motorcycle",   size: "small" },
    tricycle:   { label: "Tricycle",     size: "small" },
    sportsbike: { label: "Sports bike",  size: "small" },
    scooter:    { label: "Scooter",      size: "small" }
  }
};

const MINUTES_PER_DAY = 24 * 60;
const AUTH_DOMAIN = "@parkingcalc.app";
const DEMO_ACTIVE_KEY = "parkingFeeDemoActive";
const DEMO_LOG_KEY = "parkingFeeDemoLog";
const DEMO_SLOTS_KEY = "parkingFeeDemoSlots";

/* ---------- Page elements ---------- */
const $ = (id) => document.getElementById(id);

$("load-warning").hidden = true;

// Auth & Navigation elements
const logoLink = document.querySelector(".logo");
const mainNav = $("main-nav");
const userBadge = $("user-badge");
const logoutBtn = $("logout-btn");
const authScreen = $("auth-screen");
const calculatorMain = $("calculator");

const tabLogin = $("tab-login");
const tabRegister = $("tab-register");
const authTitle = $("auth-title");
const authSubtitle = $("auth-subtitle");
const authForm = $("auth-form");
const nameField = $("name-field");
const authNameInput = $("auth-name");
const authUsernameInput = $("auth-username");
const authPasswordInput = $("auth-password");
const authError = $("auth-error");
const authSubmitBtn = $("auth-submit");
const demoBtn = $("demo-btn");

// Floating Movable & Resizable Popup Elements
const slotPopover = $("slot-popover");
const popoverDragHandle = $("popover-drag-handle");
const popoverResizeHandle = $("popover-resize-handle");
const closePopoverBtn = $("close-popover-btn");
const modePill = $("mode-pill");
const entryTitle = $("entry-title");
const panelGuide = $("panel-guide");

const slotPickerBox = $("slot-picker-box");
const selectedSlotDisplay = $("selected-slot-display");

const form = $("fee-form");
const vehicleSelect = $("category");
const vehicleDetailInput = $("vehicle-detail");
const plateInput = $("plate");
const entryInput = $("entry");
const nowInButton = $("now-in-btn");
const exitField = $("exit-field");
const exitInput = $("exit");
const nowButton = $("now-btn");
const errorBox = $("error");
const checkinNotice = $("checkin-notice");

const checkinActions = $("checkin-actions");
const parkSubmitBtn = $("park-submit-btn");
const resetCheckinBtn = $("reset-checkin-btn");
const checkoutActions = $("checkout-actions");
const calcCheckoutBtn = $("calc-checkout-btn");

// Ticket & Payment inside Popup
const popoverTicket = $("popover-ticket");
const feeAmount = $("fee-amount");
const feeNote = $("fee-note");
const resultBox = $("result");
const factsList = $("facts");
const breakdownList = $("breakdown");
const saveButton = $("save-btn");
const printTicketBtn = $("print-ticket-btn");

// Parking Map & Space Looker
const mapStatsBox = $("map-stats");
const lotFullBanner = $("lot-full-banner");
const slotSearchInput = $("slot-search");
const clearSearchBtn = $("clear-search-btn");

const largeZoneCount = $("large-zone-count");
const smallZoneCount = $("small-zone-count");
const lotBaysRow = $("lot-bays-row");
const resetMapBtn = $("reset-map-btn");

// Rules & Saved log
const statsBox = $("stats");
const ratesBody = $("rates-body");

const revenueStatsBox = $("revenue-stats");
const logSummary = $("log-summary");
const exportCsvBtn = $("export-csv-btn");
const logEmpty = $("log-empty");
const logTable = $("log-table");
const logBody = $("log-body");
const clearLogButton = $("clear-log");

// Print Receipt Container
const printReceiptArea = $("print-receipt-area");

let authMode = "login";
let currentUser = null;
let lastResult = null;
let log = [];
let occupiedSlots = {};

let workflowMode = "checkin";
let selectedVacantSlot = null;
let checkoutSlotId = null;

let isRegistering = false;
let isInitialAuthCheck = true;
let isSavingSession = false;
let isParkingVehicle = false;
let activeAuthUid = null;

/* ---------- Small helpers ---------- */
function money(amount) {
  return RULES.currency + amount.toLocaleString("en-PH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

function wholeMoney(amount) {
  return RULES.currency + amount;
}

function plural(count, word) {
  return count + " " + word + (count === 1 ? "" : "s");
}

function formatDuration(totalMinutes) {
  const days = Math.floor(totalMinutes / MINUTES_PER_DAY);
  const hours = Math.floor((totalMinutes % MINUTES_PER_DAY) / 60);
  const minutes = totalMinutes % 60;
  const parts = [];

  if (days) parts.push(plural(days, "day"));
  if (hours) parts.push(plural(hours, "hour"));
  if (minutes || parts.length === 0) parts.push(plural(minutes, "minute"));

  return parts.join(" ");
}

function formatDateTime(date) {
  return date.toLocaleString("en-PH", { dateStyle: "medium", timeStyle: "short" });
}

function formatHourRange(hour24) {
  const formatSingleHour = (h) => {
    const period = h >= 12 ? "PM" : "AM";
    const h12 = h % 12 === 0 ? 12 : h % 12;
    return h12 + ":00 " + period;
  };
  return formatSingleHour(hour24) + " – " + formatSingleHour((hour24 + 1) % 24);
}

function toInputValue(date) {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 16);
}

function makeElement(tag, text, className) {
  const element = document.createElement(tag);
  if (text !== undefined) element.textContent = text;
  if (className) element.className = className;
  return element;
}

function showNoticeWithPrint(text, printLabel, onPrint) {
  checkinNotice.textContent = "";
  checkinNotice.appendChild(makeElement("span", text));

  if (printLabel && typeof onPrint === "function") {
    const btn = makeElement("button", printLabel, "btn-xs notice-print-btn");
    btn.type = "button";
    btn.addEventListener("click", onPrint);
    checkinNotice.appendChild(btn);
  }

  checkinNotice.hidden = false;
}

function hideNotice() {
  checkinNotice.hidden = true;
  checkinNotice.textContent = "";
}

function animateLogoTransition(firstRect) {
  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!logoLink || !firstRect || firstRect.width === 0 || prefersReducedMotion) return;

  const lastRect = logoLink.getBoundingClientRect();
  const deltaX = firstRect.left - lastRect.left;
  const deltaY = firstRect.top - lastRect.top;

  if (Math.abs(deltaX) < 1 && Math.abs(deltaY) < 1) return;

  logoLink.style.transition = "none";
  logoLink.style.transform = "translate(" + deltaX + "px, " + deltaY + "px)";

  void logoLink.offsetWidth;

  logoLink.style.transition = "transform 0.65s cubic-bezier(0.22, 1, 0.36, 1)";
  logoLink.style.transform = "translate(0, 0)";

  logoLink.addEventListener("transitionend", function cleanup() {
    logoLink.style.transition = "";
    logoLink.style.transform = "";
    logoLink.removeEventListener("transitionend", cleanup);
  });
}

/* =====================================================
   MOVABLE & RESIZABLE POPUP BEHAVIOR
   ===================================================== */
let isDraggingPopover = false;
let dragOffsetX = 0;
let dragOffsetY = 0;

let isResizingPopover = false;
let resizeStartX = 0;
let resizeStartY = 0;
let resizeStartWidth = 0;
let resizeStartHeight = 0;

function resetPopoverToNarrowDefault() {
  if (!slotPopover) return;
  slotPopover.style.width = "";
  slotPopover.style.height = "";
}

function positionPopoverForOpen() {
  if (!slotPopover) return;
  const rect = slotPopover.getBoundingClientRect();

  if (!slotPopover.classList.contains("is-dragged")) {
    const left = Math.max(12, Math.round((window.innerWidth - rect.width) / 2));
    const top = window.innerWidth <= 600
      ? Math.max(12, Math.round((window.innerHeight - rect.height) / 2))
      : Math.max(16, Math.min(110, Math.round((window.innerHeight - rect.height) / 3)));
    slotPopover.style.left = left + "px";
    slotPopover.style.top = top + "px";
    slotPopover.classList.add("is-dragged");
  } else {
    const currentLeft = parseFloat(slotPopover.style.left) || 12;
    const currentTop = parseFloat(slotPopover.style.top) || 16;
    const maxLeft = Math.max(12, window.innerWidth - rect.width - 12);
    const maxTop = Math.max(12, window.innerHeight - Math.min(rect.height, window.innerHeight - 24) - 12);
    slotPopover.style.left = Math.min(maxLeft, Math.max(12, currentLeft)) + "px";
    slotPopover.style.top = Math.min(maxTop, Math.max(12, currentTop)) + "px";
  }
}

function closeSlotPopover() {
  if (!slotPopover || slotPopover.hidden) return;
  slotPopover.hidden = true;
  slotPopover.classList.remove("is-checkout-mode");
  resetPopoverToNarrowDefault();
  selectedVacantSlot = null;
  checkoutSlotId = null;
  clearError();
  clearResult();
  renderParkingMap();
}

popoverDragHandle.addEventListener("pointerdown", function (event) {
  if (event.target.closest("button")) return;

  const rect = slotPopover.getBoundingClientRect();
  slotPopover.style.left = rect.left + "px";
  slotPopover.style.top = rect.top + "px";
  slotPopover.classList.add("is-dragged");

  isDraggingPopover = true;
  dragOffsetX = event.clientX - rect.left;
  dragOffsetY = event.clientY - rect.top;
  popoverDragHandle.setPointerCapture(event.pointerId);
});

popoverDragHandle.addEventListener("pointermove", function (event) {
  if (!isDraggingPopover) return;
  const rect = slotPopover.getBoundingClientRect();
  const maxLeft = Math.max(8, window.innerWidth - rect.width - 8);
  const maxTop = Math.max(8, window.innerHeight - 52);

  const nextLeft = Math.min(maxLeft, Math.max(8, event.clientX - dragOffsetX));
  const nextTop = Math.min(maxTop, Math.max(8, event.clientY - dragOffsetY));

  slotPopover.style.left = nextLeft + "px";
  slotPopover.style.top = nextTop + "px";
});

popoverDragHandle.addEventListener("pointerup", function (event) {
  if (!isDraggingPopover) return;
  isDraggingPopover = false;
  if (popoverDragHandle.hasPointerCapture(event.pointerId)) {
    popoverDragHandle.releasePointerCapture(event.pointerId);
  }
});

// Corner Resize Handle (supports mouse & touch)
popoverResizeHandle.addEventListener("pointerdown", function (event) {
  event.stopPropagation();

  const rect = slotPopover.getBoundingClientRect();
  slotPopover.style.left = rect.left + "px";
  slotPopover.style.top = rect.top + "px";
  slotPopover.style.width = rect.width + "px";
  slotPopover.style.height = rect.height + "px";
  slotPopover.classList.add("is-dragged");

  isResizingPopover = true;
  resizeStartX = event.clientX;
  resizeStartY = event.clientY;
  resizeStartWidth = rect.width;
  resizeStartHeight = rect.height;
  popoverResizeHandle.setPointerCapture(event.pointerId);
});

popoverResizeHandle.addEventListener("pointermove", function (event) {
  if (!isResizingPopover) return;
  const rect = slotPopover.getBoundingClientRect();
  const minW = Math.min(290, window.innerWidth - 24);
  const maxWidth = Math.min(960, window.innerWidth - rect.left - 12);
  const maxHeight = window.innerHeight - rect.top - 12;

  const nextWidth = Math.min(Math.max(minW, maxWidth), Math.max(minW, resizeStartWidth + (event.clientX - resizeStartX)));
  const nextHeight = Math.min(Math.max(240, maxHeight), Math.max(240, resizeStartHeight + (event.clientY - resizeStartY)));

  slotPopover.style.width = nextWidth + "px";
  slotPopover.style.height = nextHeight + "px";
});

popoverResizeHandle.addEventListener("pointerup", function (event) {
  if (!isResizingPopover) return;
  isResizingPopover = false;
  if (popoverResizeHandle.hasPointerCapture(event.pointerId)) {
    popoverResizeHandle.releasePointerCapture(event.pointerId);
  }
});

closePopoverBtn.addEventListener("click", closeSlotPopover);

// Close popup when clicking outside (unless clicking another slot on the map)
document.addEventListener("pointerdown", function (event) {
  if (!slotPopover || slotPopover.hidden) return;
  if (slotPopover.contains(event.target)) return;
  if (event.target.closest(".slot-btn")) return;
  closeSlotPopover();
});

document.addEventListener("keydown", function (event) {
  if (event.key === "Escape" && slotPopover && !slotPopover.hidden) {
    closeSlotPopover();
  }
});

/* =====================================================
   THERMAL PARKING RECEIPT PRINTER
   ===================================================== */
function printReceipt(receiptData, receiptType) {
  printReceiptArea.textContent = "";

  const header = makeElement("div", undefined, "receipt-header");
  header.appendChild(makeElement("div", "P", "receipt-logo"));
  header.appendChild(makeElement("h2", "Parking Fee Calculator"));
  header.appendChild(makeElement("p", receiptType === "checkin" ? "PARKING ENTRY STUB" : "OFFICIAL PARKING RECEIPT"));
  header.appendChild(makeElement("p", "Issued: " + formatDateTime(new Date())));
  printReceiptArea.appendChild(header);

  const slotBox = makeElement("div", "BAY SLOT: " + (receiptData.slotId || "—"), "receipt-slot-box");
  printReceiptArea.appendChild(slotBox);

  const addReceiptRow = (label, value) => {
    const row = makeElement("div", undefined, "receipt-row");
    row.appendChild(makeElement("span", label + ":"));
    row.appendChild(makeElement("span", value));
    printReceiptArea.appendChild(row);
  };

  addReceiptRow("Vehicle", receiptData.label);
  if (receiptData.detail) {
    addReceiptRow("Detail", receiptData.detail);
  }
  addReceiptRow("Plate No.", receiptData.plate || "No plate");
  addReceiptRow("Time In", formatDateTime(new Date(receiptData.entry || receiptData.timeIn)));

  if (receiptType === "paid") {
    addReceiptRow("Time Out", formatDateTime(new Date(receiptData.exit)));
    addReceiptRow("Duration", formatDuration(receiptData.minutes));

    printReceiptArea.appendChild(makeElement("hr", undefined, "receipt-divider"));

    const vehicleObj = receiptData.vehicleKey ? RULES.vehicles[receiptData.vehicleKey] : null;
    const sizeKey = vehicleObj ? vehicleObj.size : (String(receiptData.slotId).startsWith("S-") ? "small" : "large");
    const sizeRule = RULES.sizes[sizeKey];
    const hours = Math.floor(receiptData.minutes / 60);

    addReceiptRow("Base Fee (" + sizeRule.label + ")", money(sizeRule.startFee));
    if (hours > 0) {
      addReceiptRow(plural(hours, "Full Hr") + " × " + money(RULES.perFullHour), money(hours * RULES.perFullHour));
    }

    printReceiptArea.appendChild(makeElement("hr", undefined, "receipt-divider"));

    const totalRow = makeElement("div", undefined, "receipt-total");
    totalRow.appendChild(makeElement("span", "TOTAL PAID:"));
    totalRow.appendChild(makeElement("span", money(receiptData.fee)));
    printReceiptArea.appendChild(totalRow);
  } else {
    printReceiptArea.appendChild(makeElement("hr", undefined, "receipt-divider"));
    const sizeKey = String(receiptData.slotId).startsWith("S-") ? "small" : "large";
    const sizeRule = RULES.sizes[sizeKey];
    addReceiptRow("Starting Rate", money(sizeRule.startFee));
    addReceiptRow("Hourly Rate", money(RULES.perFullHour) + " / full hr");
  }

  const footer = makeElement("div", undefined, "receipt-footer");
  footer.appendChild(makeElement("p", "Attendant: " + (currentUser ? currentUser.name : "Staff")));
  footer.appendChild(makeElement("p", receiptType === "checkin"
    ? "Present this stub upon exit."
    : "Thank you for parking with us!"));
  printReceiptArea.appendChild(footer);

  window.print();
}

/* =====================================================
   DEMO STORAGE HELPERS
   ===================================================== */
function loadDemoLog() {
  try {
    const raw = sessionStorage.getItem(DEMO_LOG_KEY);
    const data = raw ? JSON.parse(raw) : [];
    return Array.isArray(data) ? data : [];
  } catch (e) {
    return [];
  }
}

function saveDemoLog() {
  try {
    sessionStorage.setItem(DEMO_LOG_KEY, JSON.stringify(log));
  } catch (e) {}
}

function loadDemoSlots() {
  try {
    const raw = sessionStorage.getItem(DEMO_SLOTS_KEY);
    const data = raw ? JSON.parse(raw) : {};
    return data && typeof data === "object" ? data : {};
  } catch (e) {
    return {};
  }
}

function saveDemoSlots() {
  try {
    sessionStorage.setItem(DEMO_SLOTS_KEY, JSON.stringify(occupiedSlots));
  } catch (e) {}
}

function clearDemoStorage() {
  try {
    sessionStorage.removeItem(DEMO_ACTIVE_KEY);
    sessionStorage.removeItem(DEMO_LOG_KEY);
    sessionStorage.removeItem(DEMO_SLOTS_KEY);
  } catch (e) {}
}

/* =====================================================
   AUTHENTICATION
   ===================================================== */
function setAuthLoading(loading) {
  authSubmitBtn.disabled = loading;
  demoBtn.disabled = loading;
  if (loading) {
    authSubmitBtn.textContent = authMode === "register" ? "Creating..." : "Signing in...";
  } else {
    authSubmitBtn.textContent = authMode === "register" ? "Create account" : "Log in";
  }
}

function friendlyAuthError(error) {
  switch (error.code) {
    case "auth/email-already-in-use":
      return "That username is already taken. Choose another.";
    case "auth/user-not-found":
    case "auth/wrong-password":
    case "auth/invalid-credential":
      return "Invalid username or password.";
    case "auth/weak-password":
      return "Password must be at least 6 characters.";
    case "auth/too-many-requests":
      return "Too many attempts. Wait a moment and try again.";
    case "auth/network-request-failed":
      return "Network error. Check your internet connection.";
    default:
      return error.message || "Authentication failed. Please try again.";
  }
}

function setAuthMode(mode) {
  authMode = mode;
  const isRegister = mode === "register";

  tabLogin.classList.toggle("is-active", !isRegister);
  tabLogin.setAttribute("aria-selected", String(!isRegister));
  tabRegister.classList.toggle("is-active", isRegister);
  tabRegister.setAttribute("aria-selected", String(isRegister));

  nameField.hidden = !isRegister;
  authTitle.textContent = isRegister ? "Create an account" : "Attendant sign in";
  authSubtitle.textContent = isRegister
    ? "Register to keep your own private parking map and session records."
    : "Sign in to access the parking map, fee calculator, and session log.";
  authSubmitBtn.textContent = isRegister ? "Create account" : "Log in";
  authPasswordInput.setAttribute("autocomplete", isRegister ? "new-password" : "current-password");

  clearAuthError();
}

function showAuthError(message, field) {
  authError.textContent = message;
  authError.hidden = false;
  if (field) field.focus();
}

function clearAuthError() {
  authError.hidden = true;
  authError.textContent = "";
}

async function enterApp(userObj, animate = true) {
  const uidKey = userObj.isDemo ? "demo" : userObj.uid;
  if (activeAuthUid === uidKey && currentUser && currentUser.uid === uidKey) {
    return;
  }
  activeAuthUid = uidKey;

  const firstRect = animate && logoLink ? logoLink.getBoundingClientRect() : null;

  if (userObj.isDemo) {
    currentUser = {
      uid: "demo",
      username: "demo",
      name: "Demo Attendant",
      isDemo: true
    };
    log = loadDemoLog();
    occupiedSlots = loadDemoSlots();
  } else {
    const username = (userObj.email || "").replace(AUTH_DOMAIN, "") || "user";
    const displayName = userObj.displayName || username;
    currentUser = {
      uid: userObj.uid,
      username: username,
      name: displayName,
      isDemo: false
    };
    await loadCloudData();
  }

  userBadge.textContent = "@" + currentUser.username;
  userBadge.title = currentUser.name;
  authScreen.hidden = true;
  mainNav.hidden = false;
  calculatorMain.hidden = false;

  document.body.classList.add("is-logged-in");
  document.body.classList.toggle("animate-header", animate);

  if (animate) {
    animateLogoTransition(firstRect);
  }

  closeSlotPopover();
  renderParkingMap();
  renderLog();
}

async function logoutUser() {
  const firstRect = logoLink ? logoLink.getBoundingClientRect() : null;
  const wasDemo = currentUser && currentUser.isDemo;

  activeAuthUid = null;
  clearDemoStorage();
  if (!wasDemo && auth.currentUser) {
    await auth.signOut();
  }

  closeSlotPopover();
  currentUser = null;
  log = [];
  occupiedSlots = {};
  hideNotice();

  authForm.reset();
  setAuthMode("login");
  mainNav.hidden = true;
  calculatorMain.hidden = true;
  authScreen.hidden = false;

  document.body.classList.remove("is-logged-in", "animate-header");
  animateLogoTransition(firstRect);
}

tabLogin.addEventListener("click", () => setAuthMode("login"));
tabRegister.addEventListener("click", () => setAuthMode("register"));
authForm.addEventListener("input", clearAuthError);
logoutBtn.addEventListener("click", logoutUser);

authForm.addEventListener("submit", async function (event) {
  event.preventDefault();
  clearAuthError();

  const username = authUsernameInput.value.trim().toLowerCase();
  const password = authPasswordInput.value;
  const displayName = authNameInput.value.trim();

  if (!/^[a-z0-9_]{3,20}$/.test(username)) {
    showAuthError("Username must be 3–20 characters (letters, numbers, or underscores).", authUsernameInput);
    return;
  }
  if (username === "demo") {
    showAuthError("Username 'demo' is reserved. Use the Try Demo Account button.", authUsernameInput);
    return;
  }
  if (password.length < 6) {
    showAuthError("Password must be at least 6 characters.", authPasswordInput);
    return;
  }

  const email = username + AUTH_DOMAIN;
  setAuthLoading(true);
  clearDemoStorage();

  try {
    if (authMode === "register") {
      if (!displayName) {
        setAuthLoading(false);
        showAuthError("Enter your full name.", authNameInput);
        return;
      }

      isRegistering = true;
      const cred = await auth.createUserWithEmailAndPassword(email, password);
      await cred.user.updateProfile({ displayName: displayName });
      await db.collection("users").doc(cred.user.uid).set({
        username: username,
        name: displayName,
        occupiedSlots: {},
        createdAt: firebase.firestore.FieldValue.serverTimestamp()
      });
      isRegistering = false;
      await enterApp(cred.user, true);
    } else {
      await auth.signInWithEmailAndPassword(email, password);
    }
  } catch (error) {
    isRegistering = false;
    showAuthError(friendlyAuthError(error), authPasswordInput);
  } finally {
    setAuthLoading(false);
  }
});

demoBtn.addEventListener("click", async function () {
  clearAuthError();

  if (auth.currentUser) {
    await auth.signOut();
  }

  activeAuthUid = null;
  try {
    sessionStorage.setItem(DEMO_ACTIVE_KEY, "true");
    sessionStorage.setItem(DEMO_LOG_KEY, "[]");
    sessionStorage.setItem(DEMO_SLOTS_KEY, "{}");
  } catch (e) {}

  await enterApp({ isDemo: true }, true);
});

/* =====================================================
   CHECK-IN & CHECK-OUT POPUP WORKFLOW
   ===================================================== */
function populateVehicleOptionsForSize(sizeKey) {
  const prevValue = vehicleSelect.value;
  vehicleSelect.textContent = "";

  const size = RULES.sizes[sizeKey];
  const keys = vehiclesOfSize(sizeKey);

  keys.forEach(function (key) {
    const option = makeElement("option", RULES.vehicles[key].label + " (" + wholeMoney(size.startFee) + " start)");
    option.value = key;
    vehicleSelect.appendChild(option);
  });

  if (keys.includes(prevValue)) {
    vehicleSelect.value = prevValue;
  }
}

function openCheckinPopover(slotId) {
  const slotSize = slotId.startsWith("L-") ? "large" : "small";
  workflowMode = "checkin";
  checkoutSlotId = null;
  selectedVacantSlot = slotId;

  resetPopoverToNarrowDefault();
  slotPopover.classList.remove("is-checkout-mode");
  modePill.textContent = "Check-In";
  modePill.className = "mode-pill is-checkin";
  entryTitle.textContent = "Park in " + slotId;
  panelGuide.textContent = "Enter vehicle details and Time in to assign this bay.";

  slotPickerBox.classList.remove("has-taken-slot");
  slotPickerBox.classList.add("has-vacant-slot");
  selectedSlotDisplay.textContent = slotId + " (" + (slotSize === "large" ? "Big Vehicle" : "Small Vehicle") + ")";

  populateVehicleOptionsForSize(slotSize);
  vehicleSelect.disabled = false;
  vehicleDetailInput.disabled = false;
  plateInput.disabled = false;
  entryInput.disabled = false;
  nowInButton.hidden = false;

  form.reset();
  populateVehicleOptionsForSize(slotSize);

  exitField.hidden = true;
  exitInput.value = "";
  checkinActions.hidden = false;
  checkoutActions.hidden = true;
  popoverTicket.hidden = true;

  clearError();
  clearResult();

  slotPopover.hidden = false;
  positionPopoverForOpen();
  renderParkingMap();
}

function openCheckoutPopover(slotId) {
  const occupant = occupiedSlots[slotId];
  if (!occupant) return;

  const slotSize = slotId.startsWith("L-") ? "large" : "small";
  workflowMode = "checkout";
  checkoutSlotId = slotId;
  selectedVacantSlot = null;

  resetPopoverToNarrowDefault();
  slotPopover.classList.add("is-checkout-mode");
  modePill.textContent = "Check-Out";
  modePill.className = "mode-pill is-checkout";
  entryTitle.textContent = "Check out " + slotId;
  panelGuide.textContent = "Set Time out to calculate fee, then click Paid Now.";

  slotPickerBox.classList.remove("has-vacant-slot");
  slotPickerBox.classList.add("has-taken-slot");
  selectedSlotDisplay.textContent = slotId + " (Taken)";

  populateVehicleOptionsForSize(slotSize);
  vehicleSelect.value = occupant.vehicleKey;
  vehicleDetailInput.value = occupant.detail || "";
  plateInput.value = occupant.plate || "";
  entryInput.value = toInputValue(new Date(occupant.timeIn));

  vehicleSelect.disabled = true;
  vehicleDetailInput.disabled = true;
  plateInput.disabled = true;
  entryInput.disabled = true;
  nowInButton.hidden = true;

  exitField.hidden = false;
  exitInput.value = "";
  checkinActions.hidden = true;
  checkoutActions.hidden = false;
  popoverTicket.hidden = false;

  clearError();
  clearResult();
  feeNote.textContent = "Set Time out for " + slotId + " to see the total fee.";

  slotPopover.hidden = false;
  positionPopoverForOpen();
  renderParkingMap();
}

resetCheckinBtn.addEventListener("click", function () {
  if (selectedVacantSlot) {
    openCheckinPopover(selectedVacantSlot);
  }
});

nowInButton.addEventListener("click", function () {
  entryInput.value = toInputValue(new Date());
  clearError();
});

/* =====================================================
   PARKING SPACE LOOKER & ARCHITECTURAL 5-BAY MAP
   ===================================================== */
function buildSlotIds(sizeKey) {
  const prefix = sizeKey === "large" ? "L-" : "S-";
  const count = RULES.capacity[sizeKey];
  const ids = [];
  for (let i = 1; i <= count; i++) {
    ids.push(prefix + String(i).padStart(2, "0"));
  }
  return ids;
}

const LARGE_SLOTS = buildSlotIds("large");
const SMALL_SLOTS = buildSlotIds("small");

const ARCHITECTURAL_BAYS = [
  {
    leftSlots:  LARGE_SLOTS.slice(0, 10),
    rightSlots: LARGE_SLOTS.slice(10, 20)
  },
  {
    leftSlots:  LARGE_SLOTS.slice(20, 30),
    rightSlots: LARGE_SLOTS.slice(30, 40)
  },
  {
    leftSlots:  LARGE_SLOTS.slice(40, 50),
    rightSlots: SMALL_SLOTS.slice(0, 10)
  },
  {
    leftSlots:  SMALL_SLOTS.slice(10, 20),
    rightSlots: SMALL_SLOTS.slice(20, 30)
  },
  {
    leftSlots:  SMALL_SLOTS.slice(30, 40),
    rightSlots: SMALL_SLOTS.slice(40, 50)
  }
];

async function saveSingleSlotToCloud(slotId, slotData) {
  if (!currentUser) return;

  if (currentUser.isDemo) {
    saveDemoSlots();
    return;
  }

  // Use dot notation with update() so only this single slot key is added/updated
  // without merging stale keys back into occupiedSlots.
  try {
    await userDocRef().update({
      ["occupiedSlots." + slotId]: slotData
    });
  } catch (error) {
    // Fallback if user document didn't exist yet
    await userDocRef().set(
      { occupiedSlots: { [slotId]: slotData } },
      { merge: true }
    );
  }
}

async function removeSingleSlotFromCloud(slotId) {
  if (!currentUser) return;

  if (currentUser.isDemo) {
    saveDemoSlots();
    return;
  }

  // Explicitly delete the nested slot field in Firestore using FieldValue.delete()
  await userDocRef().update({
    ["occupiedSlots." + slotId]: firebase.firestore.FieldValue.delete()
  });
}

async function clearAllSlotsInCloud() {
  if (!currentUser) return;

  if (currentUser.isDemo) {
    saveDemoSlots();
    return;
  }

  await userDocRef().set(
    { occupiedSlots: {} },
    { merge: true }
  );
}

function createSlotButton(slotId, query) {
  const occupant = occupiedSlots[slotId];
  const isTaken = Boolean(occupant);
  const isSelected = (!slotPopover.hidden) &&
    ((workflowMode === "checkin" && selectedVacantSlot === slotId) ||
     (workflowMode === "checkout" && checkoutSlotId === slotId));

  let matchesSearch = true;
  if (query) {
    const codeMatch = slotId.toLowerCase().includes(query);
    const plateMatch = isTaken && occupant.plate && occupant.plate.toLowerCase().includes(query);
    const labelMatch = isTaken && occupant.label && occupant.label.toLowerCase().includes(query);
    matchesSearch = codeMatch || plateMatch || labelMatch;
  }

  const btn = document.createElement("button");
  btn.type = "button";

  let classes = "slot-btn " + (isTaken ? "is-taken" : "is-vacant");
  if (isSelected) classes += " is-selected";
  if (query) {
    classes += matchesSearch ? " is-search-match" : " is-search-dimmed";
  }
  btn.className = classes;

  if (!isTaken) {
    btn.title = slotId + " — VACANT (Click to park)";
  } else {
    btn.title = slotId + " — TAKEN (" + occupant.label + (occupant.plate ? ", " + occupant.plate : "") + ")";
  }

  const codeSpan = makeElement("span", slotId, "slot-code");
  const subLabel = isTaken ? (occupant.plate || occupant.label || "TAKEN") : "VACANT";
  const subSpan = makeElement("span", subLabel, "slot-sub");

  btn.appendChild(codeSpan);
  btn.appendChild(subSpan);

  btn.addEventListener("click", function () {
    hideNotice();
    if (isTaken) {
      openCheckoutPopover(slotId);
    } else {
      openCheckinPopover(slotId);
    }
  });

  return btn;
}

function renderParkingMap() {
  const largeTaken = LARGE_SLOTS.filter((id) => Boolean(occupiedSlots[id])).length;
  const smallTaken = SMALL_SLOTS.filter((id) => Boolean(occupiedSlots[id])).length;

  const largeVacant = RULES.capacity.large - largeTaken;
  const smallVacant = RULES.capacity.small - smallTaken;
  const totalOccupied = largeTaken + smallTaken;
  const totalCapacity = RULES.capacity.large + RULES.capacity.small;
  const totalVacant = totalCapacity - totalOccupied;

  mapStatsBox.textContent = "";

  const statItems = [
    {
      number: largeVacant + " / " + RULES.capacity.large,
      label: "Big vehicle bays",
      isFull: largeVacant === 0,
      statusText: largeVacant === 0 ? "Full" : "Open"
    },
    {
      number: smallVacant + " / " + RULES.capacity.small,
      label: "Small vehicle bays",
      isFull: smallVacant === 0,
      statusText: smallVacant === 0 ? "Full" : "Open"
    },
    {
      number: totalVacant + " / " + totalCapacity,
      label: "Total vacant (" + totalOccupied + " taken)",
      isFull: totalVacant === 0,
      statusText: totalVacant === 0 ? "Lot Full" : "Available"
    }
  ];

  statItems.forEach(function (item) {
    const card = makeElement("div", undefined, "mini-stat" + (item.isFull ? " is-full" : ""));
    const left = makeElement("div", undefined, "mini-stat-left");
    left.appendChild(makeElement("span", item.label, "mini-stat-label"));
    left.appendChild(makeElement("span", item.number, "mini-stat-number"));
    card.appendChild(left);
    card.appendChild(makeElement("span", item.statusText, "mini-stat-pill " + (item.isFull ? "full" : "open")));
    mapStatsBox.appendChild(card);
  });

  if (totalVacant === 0) {
    lotFullBanner.textContent = "PARKING AREA FULL: All 50 Big vehicle slots and 50 Small vehicle slots are currently taken.";
    lotFullBanner.hidden = false;
  } else if (largeVacant === 0) {
    lotFullBanner.textContent = "BIG VEHICLE ZONE FULL: All 50 Large vehicle slots (L-01 to L-50) are taken. Small vehicle spaces are still available.";
    lotFullBanner.hidden = false;
  } else if (smallVacant === 0) {
    lotFullBanner.textContent = "SMALL VEHICLE ZONE FULL: All 50 Small vehicle slots (S-01 to S-50) are taken. Big vehicle spaces are still available.";
    lotFullBanner.hidden = false;
  } else {
    lotFullBanner.hidden = true;
  }

  largeZoneCount.textContent = "(" + largeVacant + "/" + RULES.capacity.large + ")";
  smallZoneCount.textContent = "(" + smallVacant + "/" + RULES.capacity.small + ")";

  const query = slotSearchInput.value.trim().toLowerCase();
  lotBaysRow.textContent = "";

  ARCHITECTURAL_BAYS.forEach(function (bay) {
    const bayEl = makeElement("div", undefined, "parking-bay");

    bayEl.appendChild(makeElement("div", undefined, "bay-endcap top"));

    const stallsWrap = makeElement("div", undefined, "bay-stalls-wrap");

    const leftCol = makeElement("div", undefined, "bay-col");
    bay.leftSlots.forEach(function (slotId) {
      leftCol.appendChild(createSlotButton(slotId, query));
    });

    const spine = makeElement("div", undefined, "bay-spine");
    spine.setAttribute("aria-hidden", "true");
    for (let i = 0; i < 5; i++) {
      spine.appendChild(makeElement("span", undefined, "lamp-node"));
    }

    const rightCol = makeElement("div", undefined, "bay-col");
    bay.rightSlots.forEach(function (slotId) {
      rightCol.appendChild(createSlotButton(slotId, query));
    });

    stallsWrap.appendChild(leftCol);
    stallsWrap.appendChild(spine);
    stallsWrap.appendChild(rightCol);

    bayEl.appendChild(stallsWrap);
    bayEl.appendChild(makeElement("div", undefined, "bay-endcap bottom"));

    lotBaysRow.appendChild(bayEl);
  });

  renderRevenueStats();
}

slotSearchInput.addEventListener("input", function () {
  clearSearchBtn.hidden = slotSearchInput.value.trim() === "";
  renderParkingMap();
});

clearSearchBtn.addEventListener("click", function () {
  slotSearchInput.value = "";
  clearSearchBtn.hidden = true;
  renderParkingMap();
});

resetMapBtn.addEventListener("click", async function () {
  if (Object.keys(occupiedSlots).length === 0) return;
  if (!window.confirm("Mark all 100 parking spaces (Big & Small) as vacant?")) return;

  try {
    occupiedSlots = {};
    await clearAllSlotsInCloud();
    closeSlotPopover();
    renderParkingMap();
  } catch (error) {
    console.error("Failed to clear all bays:", error);
    alert("Could not clear bays in the database. Check your internet connection.");
  }
});

/* =====================================================
   CHECK-IN SUBMIT
   ===================================================== */
form.addEventListener("submit", async function (event) {
  event.preventDefault();
  if (workflowMode !== "checkin" || !selectedVacantSlot || isParkingVehicle) return;

  clearError();
  hideNotice();

  const detail = vehicleDetailInput.value.trim();
  const plate = plateInput.value.trim().toUpperCase();

  const vehicleKey = vehicleSelect.value;
  const vehicle = RULES.vehicles[vehicleKey];
  const slotSize = selectedVacantSlot.startsWith("L-") ? "large" : "small";

  if (slotSize !== vehicle.size) {
    errorBox.textContent = "Selected slot " + selectedVacantSlot + " does not match " + vehicle.label + ".";
    errorBox.hidden = false;
    return;
  }

  if (detail && !/^[A-Za-z0-9 .,'()/-]{2,50}$/.test(detail)) {
    showError({
      field: vehicleDetailInput,
      message: "Vehicle detail must be 2 to 50 characters (color, brand, and model)."
    });
    return;
  }
  if (plate && !/^[A-Za-z0-9 -]{3,20}$/.test(plate)) {
    showError({
      field: plateInput,
      message: "Plate number must be 3 to 20 characters: letters, numbers, spaces or hyphens."
    });
    return;
  }
  if (!entryInput.value) {
    showError({ field: entryInput, message: "Enter Time in or click Current time." });
    return;
  }

  const entry = new Date(entryInput.value);
  if (isNaN(entry.getTime())) {
    showError({ field: entryInput, message: "Time in is not a valid date and time." });
    return;
  }

  isParkingVehicle = true;
  parkSubmitBtn.disabled = true;
  parkSubmitBtn.textContent = "Parking...";

  const parkedSlotId = selectedVacantSlot;
  const slotPayload = {
    vehicleKey: vehicleKey,
    label: vehicle.label,
    detail: detail,
    plate: plate,
    timeIn: entry.toISOString()
  };

  try {
    occupiedSlots[parkedSlotId] = slotPayload;
    await saveSingleSlotToCloud(parkedSlotId, slotPayload);

    const parkedRecord = Object.assign({ slotId: parkedSlotId }, slotPayload);
    closeSlotPopover();

    showNoticeWithPrint(
      "Parked! " + vehicle.label + (plate ? " (" + plate + ")" : "") + " is now in Slot " + parkedSlotId + ".",
      "Print entry stub",
      () => printReceipt(parkedRecord, "checkin")
    );
  } catch (error) {
    delete occupiedSlots[parkedSlotId];
    console.error("Failed to save parked vehicle:", error);
    alert("Could not save slot to database. Check your internet connection.");
  } finally {
    isParkingVehicle = false;
    parkSubmitBtn.disabled = false;
    parkSubmitBtn.textContent = "Park vehicle in slot";
  }
});

/* =====================================================
   CHECK-OUT FEE CALCULATION & "PAID NOW"
   ===================================================== */
function calculateFee(vehicleKey, entry, exit) {
  const vehicle = RULES.vehicles[vehicleKey];
  const size = RULES.sizes[vehicle.size];

  const minutes = Math.round((exit - entry) / 60000);
  const hours = Math.floor(minutes / 60);
  const hoursCharge = hours * RULES.perFullHour;

  const lines = [
    { text: "Starting fee (" + size.label.toLowerCase() + ")", amount: size.startFee }
  ];
  if (hours > 0) {
    lines.push({
      text: plural(hours, "full hour") + " × " + money(RULES.perFullHour),
      amount: hoursCharge
    });
  }

  return {
    minutes: minutes,
    hours: hours,
    fee: size.startFee + hoursCharge,
    lines: lines
  };
}

function runCheckoutCalculation() {
  if (workflowMode !== "checkout" || !checkoutSlotId) return;
  clearError();

  if (!exitInput.value) {
    showError({ field: exitInput, message: "Set Time out or click Current time." });
    return;
  }

  const entry = new Date(entryInput.value);
  const exit = new Date(exitInput.value);

  if (isNaN(exit.getTime())) {
    showError({ field: exitInput, message: "Time out is not valid. Check the date and time." });
    return;
  }
  if (exit <= entry) {
    showError({ field: exitInput, message: "Time out must be later than Time in." });
    return;
  }
  if ((exit - entry) / 60000 > RULES.maxDays * MINUTES_PER_DAY) {
    showError({
      field: exitInput,
      message: "That is more than " + RULES.maxDays + " days. Check that the dates are correct."
    });
    return;
  }

  const occupant = occupiedSlots[checkoutSlotId];
  if (!occupant) {
    showError({ field: exitInput, message: "This slot is already vacant." });
    return;
  }

  const vehicleKey = occupant.vehicleKey;
  const result = calculateFee(vehicleKey, entry, exit);

  lastResult = {
    slotId: checkoutSlotId,
    vehicleKey: vehicleKey,
    label: occupant.label,
    plate: occupant.plate || "",
    detail: occupant.detail || "",
    entry: entry,
    exit: exit,
    minutes: result.minutes,
    hours: result.hours,
    fee: result.fee,
    lines: result.lines
  };

  showResult(lastResult);
}

nowButton.addEventListener("click", function () {
  exitInput.value = toInputValue(new Date());
  runCheckoutCalculation();
});

exitInput.addEventListener("change", function () {
  if (exitInput.value) {
    runCheckoutCalculation();
  }
});

calcCheckoutBtn.addEventListener("click", runCheckoutCalculation);

printTicketBtn.addEventListener("click", function () {
  if (!lastResult) return;
  printReceipt(lastResult, "paid");
});

function addFact(label, value) {
  factsList.appendChild(makeElement("dt", label));
  factsList.appendChild(makeElement("dd", value));
}

function showResult(data) {
  const vehicle = RULES.vehicles[data.vehicleKey];

  feeAmount.textContent = money(data.fee);
  feeAmount.classList.remove("is-empty");
  feeNote.textContent = vehicle.label + " parked for " + formatDuration(data.minutes);

  factsList.textContent = "";
  addFact("Vehicle", vehicle.label + (data.plate ? " (" + data.plate + ")" : ""));
  if (data.detail) {
    addFact("Detail", data.detail);
  }
  addFact("Time in", formatDateTime(data.entry));
  addFact("Time out", formatDateTime(data.exit));
  const leftoverMinutes = data.minutes % 60;
  addFact("Duration", formatDuration(data.minutes) + (leftoverMinutes ? " (" + leftoverMinutes + "m free)" : ""));

  breakdownList.textContent = "";
  data.lines.forEach(function (line) {
    const item = makeElement("li");
    item.appendChild(makeElement("span", line.text));
    item.appendChild(makeElement("span", money(line.amount), "amount"));
    breakdownList.appendChild(item);
  });

  saveButton.disabled = false;
  saveButton.textContent = "Paid Now & Save";

  resultBox.hidden = false;

  resultBox.classList.remove("fresh");
  void resultBox.offsetWidth;
  resultBox.classList.add("fresh");
}

function clearResult() {
  lastResult = null;
  feeAmount.textContent = RULES.currency + "--.--";
  feeAmount.classList.add("is-empty");
  feeNote.textContent = "Set Time out to calculate total fee.";
  resultBox.hidden = true;
}

function showError(problem) {
  errorBox.textContent = problem.message;
  errorBox.hidden = false;
  problem.field.setAttribute("aria-invalid", "true");
  problem.field.focus();
}

function clearError() {
  errorBox.hidden = true;
  errorBox.textContent = "";
  [vehicleDetailInput, plateInput, entryInput, exitInput].forEach(function (field) {
    field.removeAttribute("aria-invalid");
  });
}

/* =====================================================
   "PAID NOW & SAVE" -> TURNS RED SLOT BACK TO GREEN
   ===================================================== */
saveButton.addEventListener("click", async function () {
  if (!lastResult || !currentUser || isSavingSession) return;

  isSavingSession = true;
  saveButton.disabled = true;
  saveButton.textContent = "Saving...";

  const snapshotResult = lastResult;
  const paidSlotId = snapshotResult.slotId;

  // Deterministic session ID prevents duplicates even if clicked twice or retried
  const safeEntryStamp = snapshotResult.entry.toISOString().replace(/[^0-9]/g, "");
  const deterministicId = paidSlotId + "_" + safeEntryStamp;

  const record = {
    slotId: paidSlotId,
    vehicleKey: snapshotResult.vehicleKey,
    plate: snapshotResult.plate,
    label: snapshotResult.label,
    detail: snapshotResult.detail,
    entry: snapshotResult.entry.toISOString(),
    exit: snapshotResult.exit.toISOString(),
    minutes: snapshotResult.minutes,
    fee: snapshotResult.fee,
    createdAtMs: Date.now()
  };

  if (currentUser.isDemo) {
    delete occupiedSlots[paidSlotId];
    if (!log.some((item) => item.id === deterministicId)) {
      log.push(Object.assign({ id: deterministicId }, record));
    }
    saveDemoLog();
    saveDemoSlots();
    renderLog();
    closeSlotPopover();
    isSavingSession = false;
    showNoticeWithPrint(
      "Payment recorded! Slot " + paidSlotId + " is now VACANT (Green).",
      "Print receipt",
      () => printReceipt(record, "paid")
    );
    return;
  }

  try {
    // Run a single atomic Firestore batch:
    // 1. Write the session using a deterministic doc ID (prevents duplicates)
    // 2. Delete occupiedSlots.<paidSlotId> from the user's document
    const batch = db.batch();
    const sessionDocRef = userSessionsRef().doc(deterministicId);
    batch.set(sessionDocRef, record);
    batch.update(userDocRef(), {
      ["occupiedSlots." + paidSlotId]: firebase.firestore.FieldValue.delete()
    });
    await batch.commit();

    delete occupiedSlots[paidSlotId];

    const savedRecord = Object.assign({ id: deterministicId }, record);
    if (!log.some((item) => item.id === deterministicId)) {
      log.push(savedRecord);
    }
    renderLog();

    closeSlotPopover();
    showNoticeWithPrint(
      "Payment recorded! Slot " + paidSlotId + " is now VACANT (Green).",
      "Print receipt",
      () => printReceipt(savedRecord, "paid")
    );
  } catch (error) {
    console.error("Failed to save paid session:", error);
    saveButton.disabled = false;
    saveButton.textContent = "Paid Now & Save";
    alert("Could not save to the database. Check your internet connection.");
  } finally {
    isSavingSession = false;
  }
});

/* =====================================================
   LIVE REVENUE, PEAK HOURS & SAVED SESSIONS LOG
   ===================================================== */
function renderRevenueStats() {
  if (!revenueStatsBox) return;
  revenueStatsBox.textContent = "";

  const todayStr = new Date().toDateString();
  let todayRevenue = 0;
  let todayCount = 0;
  let allTimeRevenue = 0;

  const hourCounts = new Array(24).fill(0);

  log.forEach(function (entry) {
    const fee = Number(entry.fee) || 0;
    allTimeRevenue += fee;

    const exitDate = new Date(entry.exit);
    if (!isNaN(exitDate.getTime()) && exitDate.toDateString() === todayStr) {
      todayRevenue += fee;
      todayCount += 1;
    }

    const entryDate = new Date(entry.entry);
    if (!isNaN(entryDate.getTime())) {
      hourCounts[entryDate.getHours()] += 1;
    }
  });

  Object.values(occupiedSlots).forEach(function (occ) {
    const timeInDate = new Date(occ.timeIn);
    if (!isNaN(timeInDate.getTime())) {
      hourCounts[timeInDate.getHours()] += 1;
    }
  });

  let peakHour = -1;
  let peakCount = 0;
  for (let h = 0; h < 24; h++) {
    if (hourCounts[h] > peakCount) {
      peakCount = hourCounts[h];
      peakHour = h;
    }
  }

  const totalCapacity = RULES.capacity.large + RULES.capacity.small;
  const currentOccupied = Object.keys(occupiedSlots).length;
  const occupancyPct = Math.round((currentOccupied / totalCapacity) * 100);

  const cards = [
    {
      number: money(todayRevenue),
      label: "Today's revenue",
      sub: plural(todayCount, "vehicle") + " out today",
      pillText: "Today",
      pillClass: "open"
    },
    {
      number: money(allTimeRevenue),
      label: "All-time revenue",
      sub: plural(log.length, "paid session") + " total",
      pillText: "Total",
      pillClass: "accent"
    },
    {
      number: peakHour >= 0 ? formatHourRange(peakHour) : "No traffic yet",
      label: "Peak arrival hour",
      sub: (peakHour >= 0 ? plural(peakCount, "vehicle") + " • " : "") + occupancyPct + "% occupied",
      pillText: occupancyPct + "% Full",
      pillClass: occupancyPct === 100 ? "full" : "open"
    }
  ];

  cards.forEach(function (item) {
    const card = makeElement("div", undefined, "mini-stat");
    const left = makeElement("div", undefined, "mini-stat-left");
    left.appendChild(makeElement("span", item.label, "mini-stat-label"));
    left.appendChild(makeElement("span", item.number, "mini-stat-number"));
    left.appendChild(makeElement("span", item.sub, "mini-stat-sub"));
    card.appendChild(left);
    card.appendChild(makeElement("span", item.pillText, "mini-stat-pill " + item.pillClass));
    revenueStatsBox.appendChild(card);
  });
}

function userDocRef() {
  return db.collection("users").doc(currentUser.uid);
}

function userSessionsRef() {
  return userDocRef().collection("sessions");
}

async function loadCloudData() {
  if (!currentUser || currentUser.isDemo) {
    log = [];
    occupiedSlots = {};
    return;
  }
  try {
    // Prefer fresh server data on login so recently cleared slots are never restored from cache
    const [userSnap, sessionsSnap] = await Promise.all([
      userDocRef().get({ source: "server" }).catch(() => userDocRef().get()),
      userSessionsRef().get({ source: "server" }).catch(() => userSessionsRef().get())
    ]);

    if (userSnap.exists && userSnap.data() && userSnap.data().occupiedSlots) {
      occupiedSlots = Object.assign({}, userSnap.data().occupiedSlots);
    } else {
      occupiedSlots = {};
    }

    const seenIds = new Set();
    const items = [];
    sessionsSnap.forEach(function (doc) {
      if (!seenIds.has(doc.id)) {
        seenIds.add(doc.id);
        items.push(Object.assign({ id: doc.id }, doc.data()));
      }
    });
    items.sort((a, b) => (a.createdAtMs || 0) - (b.createdAtMs || 0));
    log = items;
  } catch (error) {
    console.error("Could not load cloud data:", error);
    log = [];
    occupiedSlots = {};
  }
}

function renderLog() {
  renderRevenueStats();
  logBody.textContent = "";

  const hasRows = log.length > 0;
  logTable.hidden = !hasRows;
  logTable.parentElement.hidden = !hasRows;
  logEmpty.hidden = hasRows;
  clearLogButton.hidden = !hasRows;
  exportCsvBtn.hidden = !hasRows;

  if (!hasRows) {
    logSummary.textContent = "";
    return;
  }

  let total = 0;

  log.slice().reverse().forEach(function (entry) {
    total += entry.fee;
    const row = makeElement("tr");
    row.appendChild(makeElement("td", entry.slotId || "—"));
    row.appendChild(makeElement("td", entry.plate || "No plate"));
    row.appendChild(makeElement("td", entry.label));
    row.appendChild(makeElement("td", entry.detail || "—"));
    row.appendChild(makeElement("td", formatDateTime(new Date(entry.entry))));
    row.appendChild(makeElement("td", formatDateTime(new Date(entry.exit))));
    row.appendChild(makeElement("td", formatDuration(entry.minutes)));
    row.appendChild(makeElement("td", money(entry.fee), "num"));

    const actionCell = makeElement("td", undefined, "num");
    const reprintBtn = makeElement("button", "Print", "ghost btn-xs");
    reprintBtn.type = "button";
    reprintBtn.title = "Print thermal receipt for this session";
    reprintBtn.addEventListener("click", function () {
      printReceipt(entry, "paid");
    });
    actionCell.appendChild(reprintBtn);
    row.appendChild(actionCell);

    logBody.appendChild(row);
  });

  const owner = currentUser ? currentUser.name + "'s log: " : "";
  logSummary.textContent = owner + plural(log.length, "paid session") + " saved, " + money(total) + " collected in total.";
}

function csvEscape(value) {
  const str = String(value ?? "");
  if (/[",\n\r]/.test(str)) {
    return '"' + str.replace(/"/g, '""') + '"';
  }
  return str;
}

exportCsvBtn.addEventListener("click", function () {
  if (log.length === 0) return;

  const headers = [
    "Slot",
    "Plate Number",
    "Vehicle Type",
    "Vehicle Detail",
    "Time In",
    "Time Out",
    "Minutes Parked",
    "Duration",
    "Fee Paid (PHP)"
  ];

  const rows = [headers.map(csvEscape).join(",")];

  log.forEach(function (entry) {
    const row = [
      entry.slotId || "",
      entry.plate || "No plate",
      entry.label || "",
      entry.detail || "",
      formatDateTime(new Date(entry.entry)),
      formatDateTime(new Date(entry.exit)),
      entry.minutes,
      formatDuration(entry.minutes),
      Number(entry.fee).toFixed(2)
    ];
    rows.push(row.map(csvEscape).join(","));
  });

  const csvContent = "\uFEFF" + rows.join("\r\n");
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);

  const dateStamp = new Date().toISOString().slice(0, 10);
  const link = document.createElement("a");
  link.href = url;
  link.download = "parking-sessions-" + dateStamp + ".csv";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
});

clearLogButton.addEventListener("click", async function () {
  if (!currentUser || !window.confirm("Delete all of your saved sessions?")) return;

  if (currentUser.isDemo) {
    log = [];
    saveDemoLog();
    renderLog();
    return;
  }

  clearLogButton.disabled = true;
  try {
    const snapshot = await userSessionsRef().get();
    const batch = db.batch();
    snapshot.forEach((doc) => batch.delete(doc.ref));
    await batch.commit();

    log = [];
    renderLog();
  } catch (error) {
    console.error("Failed to clear log:", error);
    alert("Could not clear the database log. Please try again.");
  } finally {
    clearLogButton.disabled = false;
  }
});

/* ---------- Page setup ---------- */
function vehiclesOfSize(sizeKey) {
  return Object.keys(RULES.vehicles).filter(function (key) {
    return RULES.vehicles[key].size === sizeKey;
  });
}

function renderRules() {
  Object.keys(RULES.sizes).forEach(function (sizeKey) {
    const size = RULES.sizes[sizeKey];
    const keys = vehiclesOfSize(sizeKey);

    const examples = keys.map(function (key) { return RULES.vehicles[key].label; }).join(", ");
    const row = makeElement("tr");
    row.appendChild(makeElement("td", size.label));
    row.appendChild(makeElement("td", examples));
    row.appendChild(makeElement("td", money(size.startFee), "num"));
    row.appendChild(makeElement("td", money(RULES.perFullHour), "num"));
    ratesBody.appendChild(row);
  });

  [
    {
      number: wholeMoney(RULES.sizes.large.startFee),
      label: "Large vehicle starting fee",
      pillText: "Large",
      pillClass: "open"
    },
    {
      number: wholeMoney(RULES.sizes.small.startFee),
      label: "Small vehicle starting fee",
      pillText: "Small",
      pillClass: "open"
    },
    {
      number: "+" + wholeMoney(RULES.perFullHour),
      label: "Added for every full hour",
      pillText: "Hourly",
      pillClass: "accent"
    }
  ].forEach(function (stat) {
    const card = makeElement("div", undefined, "mini-stat");
    const left = makeElement("div", undefined, "mini-stat-left");
    left.appendChild(makeElement("span", stat.label, "mini-stat-label"));
    left.appendChild(makeElement("span", stat.number, "mini-stat-number"));
    card.appendChild(left);
    card.appendChild(makeElement("span", stat.pillText, "mini-stat-pill " + stat.pillClass));
    statsBox.appendChild(card);
  });
}

/* ---------- Start ---------- */
renderRules();

let hasActiveDemo = false;
try {
  hasActiveDemo = sessionStorage.getItem(DEMO_ACTIVE_KEY) === "true";
} catch (e) {}

if (hasActiveDemo) {
  isInitialAuthCheck = false;
  enterApp({ isDemo: true }, false);
}

auth.onAuthStateChanged(async function (user) {
  if (isRegistering) return;

  if (user && user.email === "demo" + AUTH_DOMAIN) {
    await auth.signOut();
    return;
  }

  if (sessionStorage.getItem(DEMO_ACTIVE_KEY) === "true") return;

  const shouldAnimate = !isInitialAuthCheck;
  isInitialAuthCheck = false;

  if (user) {
    await enterApp(user, shouldAnimate);
  }
});

/* =====================================================
   PWA SERVICE WORKER & BOTTOM DOWNLOAD BUTTONS
   ===================================================== */
if ("serviceWorker" in navigator) {
  window.addEventListener("load", function () {
    navigator.serviceWorker.register("./sw.js").catch(function (err) {
      console.warn("Service worker registration failed:", err);
    });
  });
}

let deferredInstallPrompt = null;
const downloadAndroidBtn = $("download-android-btn");
const downloadPcBtn = $("download-pc-btn");
const downloadModal = $("download-modal");
const downloadModalTitle = $("download-modal-title");
const downloadModalDesc = $("download-modal-desc");
const downloadModalSteps = $("download-modal-steps");
const modalPwaInstallBtn = $("modal-pwa-install-btn");
const closeDownloadModal = $("close-download-modal");
const modalDoneBtn = $("modal-done-btn");

window.addEventListener("beforeinstallprompt", function (event) {
  event.preventDefault();
  deferredInstallPrompt = event;
});

window.addEventListener("appinstalled", function () {
  deferredInstallPrompt = null;
  if (downloadModal && downloadModal.open) {
    downloadModal.close();
  }
});

async function triggerPwaPrompt() {
  if (!deferredInstallPrompt) return false;
  deferredInstallPrompt.prompt();
  const choice = await deferredInstallPrompt.userChoice;
  if (choice.outcome === "accepted") {
    deferredInstallPrompt = null;
  }
  return true;
}

function openDownloadModal(platform) {
  if (!downloadModal) return;

  modalPwaInstallBtn.hidden = true;
  downloadModalSteps.textContent = "";

  const list = document.createElement("ol");

  if (platform === "android") {
    downloadModalTitle.textContent = "Install on Android";
    downloadModalDesc.textContent = "Add Parking Fee Calculator to your Android home screen:";
    [
      "Open this page in Google Chrome on your Android phone or tablet.",
      "Tap the three-dots menu (⋮) in the top-right corner.",
      "Tap Install app or Add to Home screen."
    ].forEach(function (step) {
      list.appendChild(makeElement("li", step));
    });
  } else {
    downloadModalTitle.textContent = "Install on Windows";
    downloadModalDesc.textContent = "Install Parking Fee Calculator as a desktop app:";
    [
      "Open this page in Google Chrome or Microsoft Edge on Windows.",
      "Click the Install icon (⊕) on the right side of the address bar, or open the browser menu (⋮ / ⋯) → Apps → Install this site as an app.",
      "Launch Parking Fee Calculator anytime from your Desktop or Start Menu."
    ].forEach(function (step) {
      list.appendChild(makeElement("li", step));
    });
  }

  downloadModalSteps.appendChild(list);

  if (deferredInstallPrompt) {
    modalPwaInstallBtn.hidden = false;
  }

  if (typeof downloadModal.showModal === "function") {
    downloadModal.showModal();
  }
}

if (downloadAndroidBtn) {
  downloadAndroidBtn.addEventListener("click", async function () {
    const prompted = await triggerPwaPrompt();
    if (!prompted) {
      openDownloadModal("android");
    }
  });
}

if (downloadPcBtn) {
  downloadPcBtn.addEventListener("click", async function () {
    const prompted = await triggerPwaPrompt();
    if (!prompted) {
      openDownloadModal("pc");
    }
  });
}

if (modalPwaInstallBtn) {
  modalPwaInstallBtn.addEventListener("click", async function () {
    await triggerPwaPrompt();
    downloadModal.close();
  });
}

if (closeDownloadModal) {
  closeDownloadModal.addEventListener("click", () => downloadModal.close());
}

if (modalDoneBtn) {
  modalDoneBtn.addEventListener("click", () => downloadModal.close());
}