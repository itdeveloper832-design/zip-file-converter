# ZIP Extractor

Free online ZIP extractor — open any ZIP file right in your browser, browse the
files inside, and download what you need. No sign-up, no upload, no server.

## What it does

- Drop a `.zip` file (or browse for one) and see every file and folder inside,
  with real sizes.
- Download a single file, a whole folder as a new ZIP, or your selection as
  a new ZIP.
- Preview images and text files without downloading them.
- Filter the file list by name.

## Privacy

The ZIP is read entirely in your browser with
[JSZip](https://stuk.github.io/jszip/) (vendored as `jszip.min.js` — no CDN
needed). Your files are never uploaded anywhere.

## Limits

- Standard `.zip` files only. RAR, 7z and password-protected ZIPs are not
  supported.

## Files

- `index.html` — the page
- `styles.css` — styling
- `app.js` — extractor logic
- `jszip.min.js` — JSZip v3.10.1 (MIT licence)

## Run it

Open `index.html` in any modern browser, or serve the folder with any static
host (GitHub Pages, Vercel, Netlify, …). No build step.
