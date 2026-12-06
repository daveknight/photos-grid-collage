# AGENTS.md

## Project

This is a static browser project with two entry points. Update markup and styles in `holiday_collage.html` or `glare_review.html` and put application logic in the corresponding script under `src/`. Both pages open directly from disk. Preserve that workflow when adding dependencies or reorganizing assets.

## Private assets

- `local-assets/` holds personal photos, generated catalogs, full-size retouches, and references. Keep it ignored in Git. Avoid including names, image data, review notes, or editor backups in commits and example fixtures.
- The pages load their catalog as a classic script before starting the application. `collage_catalog.js` provides `globalThis.holidayCollagePhotoData` and `glare_catalog.js` provides `globalThis.glareReviewPhotoData`. Photo IDs connect the two catalogs. Preserve them for existing layouts and feedback.
- The collage catalog includes original images and the latest retouch as a thumbnail and a positioned patch. Glare Review has its own original preview and latest patch. Keep one full-size PNG per photo in `local-assets/retouched/`, with the review catalog path relative to `local-assets/`.
- Build any new retouch from the original photo and restrict the edit to the glare on the paper. Check the original subject, especially faces, hair, hats, and tassels. Update the editor catalog, review catalog, and matching PNG together for a retouch revision.

## Demo assets

- `demo-assets/` is a public-safe sample collection of fictional animal portraits. Keep its photo and person IDs separate from the private catalogs. Its data script provides `globalThis.holidayCollageDemoData`, with `photos` and `presets`.
- Keep the demo catalog's export images embedded as data URLs so canvas exports work when the editor is opened directly from disk. The individual WebP files also serve as thumbnails. Keep both in sync when replacing a portrait.
- The editor loads the demo when the private catalog is missing or when the URL includes `?demo`. The demo uses `holiday-collage-demo-v1` for browser saves. Glare Review uses the private catalog.

## Editor behavior

- The grid has nine tiles with one photo per person. Dragging pans the current photo's crop. In Swap mode, dragging between unlocked tiles swaps them. Crop adjustments follow the photo or person, and global adjustments apply across the grid. Keep preview and export crop math in sync.
- Preserve compatibility with saved layouts, the full-editor JSON backup, and older browser saves. The editor uses `holiday-collage-editor-v1` and still reads its earlier layout and draft keys. Glare Review stores feedback under `holiday-collage-paper-retouch-feedback-v4`.
- Keep the two entry-point filenames stable so existing browser profiles can reopen their local state. Use **Export → Backup all saved collages** before changing file location or browser origin, and export review notes separately.

## Validation

Use `node --check src/holiday_collage.js` and `node --check src/glare_review.js` for syntax checks. With the private assets present, open both pages and smoke-test the affected paths. For editor changes, check swaps and locks, crop adjustments, reload, backup import/export, and relevant image exports. For reviews, check the original-versus-retouched comparison, feedback export, and the retouched PNG link. From a clone without private assets, check that the editor opens the demo and Glare Review shows where to restore its catalog.

See the README backlog before starting new features.
