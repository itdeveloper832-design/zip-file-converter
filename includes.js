/* Shared header + footer loader.
   Every page calls loadIncludes(): it fetches /header.html and
   /footer.html and injects them into #site-header / #site-footer, then
   marks the current page's nav link active. Single source of truth —
   edit the header/footer once, it updates on all 12 pages. */
async function loadIncludes() {
  try {
    var results = await Promise.all([
      fetch('/header.html').then(function (r) { return r.text(); }),
      fetch('/footer.html').then(function (r) { return r.text(); })
    ]);
    var headerSlot = document.getElementById('site-header');
    var footerSlot = document.getElementById('site-footer');
    if (headerSlot) headerSlot.innerHTML = results[0];
    if (footerSlot) footerSlot.innerHTML = results[1];
    // Mark the current page's nav link active.
    var path = window.location.pathname.replace(/\/$/, '') || '/';
    var nav = path === '/' ? 'home'
      : path === '/create-zip' ? 'create-zip'
      : path === '/guides' || path.indexOf('/how-to-') === 0 || path === '/what-is-a-zip-file' ? 'guides'
      : path === '/about' ? 'about'
      : path === '/contact' ? 'contact' : null;
    if (nav) {
      var links = document.querySelectorAll('[data-nav="' + nav + '"]');
      for (var i = 0; i < links.length; i++) links[i].classList.add('active');
    }
    // Header is in — let the install helper wire the Install App button.
    document.dispatchEvent(new Event('header-loaded'));
  } catch (e) {
    // If the fetch fails (offline / file://), the page still works —
    // only the header/footer chrome is missing.
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', loadIncludes);
} else {
  loadIncludes();
}
