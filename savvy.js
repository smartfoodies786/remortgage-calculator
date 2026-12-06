/* Savvy mascot guide (Dec 2026) — static helper only.
   No chat, no backend, no tracking, nothing is sent anywhere.
   Opens/closes the help panel; in-page anchor links close it first. */
(function () {
  var fab = document.getElementById("savvyFab");
  var panel = document.getElementById("savvyPanel");
  var backdrop = document.getElementById("savvyBackdrop");
  var closeBtn = document.getElementById("savvyClose");
  if (!fab || !panel || !backdrop || !closeBtn) return;

  function openPanel() {
    panel.hidden = false;
    backdrop.hidden = false;
    fab.setAttribute("aria-expanded", "true");
    closeBtn.focus();
  }

  function closePanel() {
    panel.hidden = true;
    backdrop.hidden = true;
    fab.setAttribute("aria-expanded", "false");
    fab.focus();
  }

  fab.addEventListener("click", function () {
    if (panel.hidden) {
      openPanel();
    } else {
      closePanel();
    }
  });
  closeBtn.addEventListener("click", closePanel);
  backdrop.addEventListener("click", closePanel);
  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape" && !panel.hidden) closePanel();
  });

  /* In-page links inside the panel (e.g. "Start the calculator") close
     the panel first so it never covers the section they scroll to. */
  panel.querySelectorAll('a[href^="#"]').forEach(function (link) {
    link.addEventListener("click", function () {
      panel.hidden = true;
      backdrop.hidden = true;
      fab.setAttribute("aria-expanded", "false");
    });
  });
})();

if (typeof module !== "undefined" && module.exports) {
  module.exports = {};
}
