# Holiday Collage

A local browser tool for choosing and arranging nine holiday portraits, one per person. The Collage Editor supports presets, crop and zoom controls at photo, person, and collage level, PNG and tile exports, and named layouts. Drag a photo to adjust its crop or enable **Swap mode** to swap two unlocked tiles. On touch screens, use the tile's drag handle. Glare Review compares the original photos and successive retouch passes and exports review notes as CSV.

## Run locally

1. Open `holiday_collage.html` in a browser. It loads the bundled demo when the private photo catalog is absent. To open the demo alongside an existing collection, add `?demo` to the page URL.
2. Put the private `local-assets/` directory beside the pages to use the original photo project. Open `glare_review.html` to compare its retouches or export feedback. No installation, build, or server is required.
3. In the editor, choose **Export → Backup all saved collages** to capture the current draft, preferences, and all named collages in one JSON file. Use **Import → Backup of collages** to restore them in the same collection after moving the project or changing browsers. Glare Review has its own **Export feedback CSV**.

The browser saves editor state and review notes locally. The demo has its own saves. Use the same browser profile and page location to reopen that state. The editor backup and review CSV are separate files and should be stored with your private project assets.

Use **Fill unlocked with** to change shots while keeping people in their current positions. **Random** follows the photo filters.

## Files

| Path | Purpose |
| --- | --- |
| `holiday_collage.html` and `src/holiday_collage.js` | Collage editor, layout and crop controls, browser storage, and exports |
| `glare_review.html` and `src/glare_review.js` | Compare original and retouched photos and record feedback |
| `demo-assets/` | 54 studio-style portraits of nine fictional animal characters, plus their editor catalog |
| `local-assets/collage_catalog.js` and `local-assets/glare_catalog.js` | Private generated catalogs containing browser image data, photo metadata, and retouch previews |
| `local-assets/originals/` and `local-assets/retouched/` | Original HEICs and one latest retouched PNG per photo |
| `local-assets/photo_catalog.csv` | Photo IDs and catalog metadata |
| `local-assets/references/` | Generated wrapping-paper references, retouch examples, and the starter-layout contact sheet |

The demo gives each character a straight-ahead portrait, three poses looking left, right, or up, a party-hat portrait, and a deliberately funny face. It opens with the Looking inward layout. Choose **Funny Faces** from **Fill unlocked with** to see all nine exaggerated expressions together. The demo uses a single image per pose.

The private catalogs contain 118 photos. The editor and Glare Review show the original and the latest retouch for each photo. **Open retouched PNG** in Glare Review opens the matching file from `local-assets/retouched/` when opened from disk.

## Backlog

- **Drag to reposition.** Consider an insert gesture that shifts neighboring tiles when moving to a new position.
- **Smaller laptop windows.** Improve the layout and focus behavior when the collage, crop controls, and photo browser compete for vertical space. Review which panes should scroll independently in both pages.
- **Server-side saves.** Store drafts, editor preferences, and named layouts on a server so they can follow the user across browsers. Keep JSON backup and restore available for portability.

## License

The source code and documentation are available under the [MIT License](LICENSE). The animal portraits in `demo-assets/` are AI-generated.
