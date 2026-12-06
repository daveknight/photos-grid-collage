# Photo Grid Collage

`photos-grid-collage` is a local browser tool for arranging nine portraits in a 3 × 3 grid, with one photo per person. The Collage Editor supports presets, crop and zoom controls at photo, person, and collage level, PNG and tile exports, and named layouts. Drag a photo to adjust its crop or enable **Swap mode** to swap two unlocked tiles. On touch screens, use the tile's drag handle. Glare Review compares original photos with their latest retouches and exports review notes as CSV.

![Photo Grid Collage editor showing nine demo animal portraits in a 3 × 3 grid](demo-assets/collage-preview.png)

## Run locally

1. Open `index.html` in a browser. It loads the bundled demo when the private photo catalog is absent. To open the demo alongside an existing collection, add `?demo` to the page URL.
2. To open a private photo collection, place its `local-assets/` directory beside the pages. Open `glare_review.html` to compare retouches or export feedback. No installation, build, or server is required.
3. In the editor, choose **Export → Backup all saved collages** to capture the current draft, preferences, and all named collages in one JSON file. Use **Import → Backup of collages** to restore them in the same collection after moving the project or changing browsers. Glare Review has its own **Export feedback CSV**.

The browser saves editor state and review notes locally. The demo has its own saves. Use the same browser profile and page location to reopen that state. The editor backup and review CSV are separate files and should be stored with your private project assets.

If your saved collages are missing after the rename, make a temporary copy of `index.html` named `holiday_collage.html` in the same folder. Open the copy in your original browser profile, export a backup, and import it from `index.html` with the same photo collection loaded.

Use **Fill unlocked with** to change shots while keeping people in their current positions. **Random** follows the photo filters.

## Files

| Path | Purpose |
| --- | --- |
| `index.html` and `src/holiday_collage.js` | Collage editor, layout and crop controls, browser storage, and exports |
| `glare_review.html` and `src/glare_review.js` | Compare original and retouched photos and record feedback |
| `demo-assets/` | 54 studio-style portraits of nine fictional animal characters, plus their editor catalog |
| `local-assets/collage_catalog.js` and `local-assets/glare_catalog.js` | Private generated catalogs containing browser image data, photo metadata, and retouch previews |
| `local-assets/originals/` and `local-assets/retouched/` | Original photos and the latest retouched PNG for each photo |
| `local-assets/photo_catalog.csv` | Photo IDs and catalog metadata |
| `local-assets/references/` | Retouch references, examples, and layout contact sheets |

The demo gives each character a straight-ahead portrait, three poses looking left, right, or up, a party-hat portrait, and a deliberately funny face. It opens with the Looking inward layout. Choose **Funny Faces** from **Fill unlocked with** to see all nine exaggerated expressions together. The demo uses a single image per pose.

With a private collection loaded, the editor and Glare Review show the original and the latest retouch for each photo. **Open retouched PNG** in Glare Review opens the matching file from `local-assets/retouched/` when opened from disk.

## Backlog

- **Drag to reposition.** Consider an insert gesture that shifts neighboring tiles when moving to a new position.
- **Smaller laptop windows.** Improve the layout and focus behavior when the collage, crop controls, and photo browser compete for vertical space. Review which panes should scroll independently in both pages.
- **Server-side saves.** Store drafts, editor preferences, and named layouts on a server so they can follow the user across browsers. Keep JSON backup and restore available for portability.

## License

The source code and documentation are available under the [MIT License](LICENSE). The animal portraits in `demo-assets/` are AI-generated.
