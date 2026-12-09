/* UnzipFileOnline install helper.
   Registers the service worker and wires the header "Install App" button
   to the beforeinstallprompt event. The button stays hidden unless the
   browser offers an install (on iPhone/Safari it never fires, so the
   button correctly never appears there). */
(function () {
  var deferredPrompt = null;
  var installBtn = null;
  var wired = false;

  function showButton() {
    if (installBtn && deferredPrompt) {
      installBtn.hidden = false;
    }
  }

  function hideButton() {
    if (installBtn) {
      installBtn.hidden = true;
    }
  }

  // Capture the install prompt as early as possible (this script loads
  // with defer in <head>, so the listener is in place before the event).
  window.addEventListener("beforeinstallprompt", function (event) {
    event.preventDefault();
    deferredPrompt = event;
    showButton();
  });

  window.addEventListener("appinstalled", function () {
    deferredPrompt = null;
    hideButton();
  });

  function init() {
    installBtn = document.getElementById("installBtn");
    if (!installBtn || wired) {
      return;
    }
    wired = true;
    showButton();
    installBtn.addEventListener("click", function () {
      if (!deferredPrompt) {
        return;
      }
      deferredPrompt.prompt();
      deferredPrompt.userChoice.then(function () {
        deferredPrompt = null;
        hideButton();
      }).catch(function () {
        deferredPrompt = null;
        hideButton();
      });
    });
  }

  if ("serviceWorker" in navigator) {
    window.addEventListener("load", function () {
      navigator.serviceWorker.register("/sw.js").catch(function () {
        // Offline or unsupported path — the tool works without the worker.
      });
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }

  // The header used to be injected by includes.js after load; it is now
  // inlined into every page at build time (see inline-includes.py), so
  // init() above already finds the button. This listener stays as a
  // harmless fallback.
  document.addEventListener("header-loaded", init);
})();
