# STL2WOOD user guide

STL2WOOD turns a 3D model into a plywood skeleton you can cut and build: a "waffle" frame of
**stations** (plates across the model, front to back) and **ribs** (plates along it, side to
side) that slot together with half-depth joints. You get nested cut sheets as full-size PDFs and
DXFs, a parts list, and a 3D view of the frame with the model's skin over it.

![the whole app with a finished frame](screenshots/01-overview.png)

**Contents**

1. [Getting started](#1-getting-started)
2. [Upload a model](#2-upload-a-model)
3. [Orientation and size](#3-orientation-and-size)
4. [Frame settings](#4-frame-settings)
5. [Generate](#5-generate)
6. [The 3D frame view](#6-the-3d-frame-view)
7. [Unsupported areas and finding better settings](#7-unsupported-areas-and-finding-better-settings)
8. [Adding stations and ribs where needed](#8-adding-stations-and-ribs-where-needed)
9. [Pylons and fins](#9-pylons-and-fins)
10. [Removing sections (delete mode)](#10-removing-sections-delete-mode)
11. [Measuring](#11-measuring)
12. [Materials and cost](#12-materials-and-cost)
13. [Cut sheets and files](#13-cut-sheets-and-files)
14. [Building it](#14-building-it)
15. [Troubleshooting](#15-troubleshooting)

---

## 1. Getting started

- **Windows:** download
  [STL2WOOD.exe](https://github.com/dlevans/STL2WOOD_backend/releases/latest/download/STL2WOOD.exe)
  and double-click it. The app opens in your browser.
- **macOS / Linux, or to work on the code:** see [Working on the page](../README.md#working-on-the-page-windows-macos-linux)
  in the README. With both running, open http://localhost:5290.

The page remembers your model and settings, so a refresh (or reopening the app) picks up where
you left off.

## 2. Upload a model

Drop a file on **1 · Model**, or click it to pick one. STL, OBJ, 3MF, PLY and GLB work, up to
512 MB.

![the Model card after an upload](screenshots/02-upload.png)

- Under the file name you see the triangle count, and a note if the model isn't watertight.
  Models that aren't watertight (most game and print models) still work; they just take longer.
- To load a different model, drop another file on the same card.
- **Start over** deletes the model and everything made from it and resets the page. It asks you
  to confirm first.

## 3. Orientation and size

![the Orientation & size card](screenshots/03-orientation.png)

- **Up is / Front points to** — which axis of the file is up, and which way the nose points. The
  page guesses; check it on the **Preview** tab. Stations are numbered from the front (S1 is the
  station nearest the nose), so if S1 ends up at the tail, flip **Front points to**.
- **Set a size** — pick Length, Width or Height and type the real size you want to build. The
  other two dimensions follow.
- **Scale factor** — or scale by a number, with the file's units (3D-print files are usually mm).

The three boxes underneath show the full-size length, width and height.

## 4. Frame settings

![the Frame card](screenshots/04-frame-settings.png)

| Setting | What it does |
|---|---|
| **Plywood** | 1/8" to 3/4", or Custom. Slots are cut for the real thickness (for example 15/32" for 1/2" plywood). |
| **Slot clearance** | Extra width added to every slot so the parts slide together. 0.02" is a good start for a CNC; go wider for a jigsaw. |
| **Stations every** | Distance between stations, front to back. |
| **Ribs every** | Distance between ribs, side to side. |
| **Add stations and ribs where needed** | Adaptive mode, see [section 8](#8-adding-stations-and-ribs-where-needed). |
| **Keel rib on the centreline** | Puts one rib right down the middle (K). |
| **Pylons & fins as flat parts** | Cuts thin angled slabs as their own parts, see [section 9](#9-pylons-and-fins). |
| **Lightening holes** | Cuts holes in big plates to save weight and plywood. |

**Spacing guide: what settings to start with** opens a table of starting settings by model size.
Your size row is highlighted, and **Use** fills those settings in. A good first try is about
8 stations along the length and 4–6 ribs across. Don't space them wider than your skin can span
(the table lists limits for common skins).

**More settings:**

| Setting | What it does |
|---|---|
| Sheet size | 4 × 8 ft, 5 × 5 ft Baltic birch, 4 × 4 ft, 2 × 4 ft project panel, or a custom size. |
| Skin allowance | How far inside the surface the frame stops, for the skin's thickness. |
| Web around holes | The least plywood left around lightening holes. |
| Gap between parts | Space between parts on the sheet (your bit or blade, plus clearance). |
| Sheet margin | Space left clear around the edge of each sheet. |
| Splice plate length | Parts too big for a sheet are cut in two and joined with a splice plate this long. |
| Skip pieces narrower than | Leaves out bits of plate thinner than this. About 5× the plywood thickness is a good value (1.25" for 1/4"). |
| Plotter page height | Sheets taller than this print as overlapping strips. |
| Fill hollow insides solid | For hollowed-out prints and game models, so plates don't come out as thin rings. |

## 5. Generate

Click **Regenerate with these settings**. A progress bar shows each step; most models take
5–30 seconds. You can change settings and generate again as often as you like. **Stop** cancels
a run in progress.

When it's done, the **Frame** card shows the number of parts and sheets and the plywood area,
plus any warnings (for example ribs that were added through engines, or pieces that were left
out and why). Read the warnings: they tell you what to change.

![the Frame card with results and a warning](screenshots/05-results.png)

## 6. The 3D frame view

Open the **3D frame** tab.

![the 3D frame tab with the skin half see-through](screenshots/06-3d-view.png)

- **Drag** to orbit, **right-drag** to pan, **scroll** to zoom.
- **View:** turn the plywood frame and the skin on and off, set the skin's opacity, and use
  **Peel back skin** to cut the skin away and look inside.
- **Parts:** show or hide whole groups (Stations, Keel & ribs, Added where needed, Pylons & fins,
  Splice plates) or single parts. Type in the search box to find a part (for example S3 or K).
- **Click a part** to select it. You see its size and which sheet it is on, and can
  **Print full-size template** to print that one part tiled onto US Letter pages, with overlap
  and match marks, to trace by hand. Print at 100% ("Actual size", not "Fit to page") and check
  the 1-inch square before cutting.

## 7. Unsupported areas and finding better settings

The **Unsupported areas** card shows where the skin would have no plywood under it: places too
far from any station or rib.

![unsupported areas shown in red on the model](screenshots/07-unsupported.png)

- Unsupported surface is coloured on the model. The list underneath names each area (for example
  "S3–S4 · R1–R2") with its size and what would fix it. Click an entry to zoom to that area.
- **Find better settings** tries a range of station and rib spacings (and smaller "skip pieces"
  sizes) and lists the results: how much is still unsupported, and how much plywood each takes.
  The recommended row comes first. Click **Use** on a row to load it, then regenerate.

![the Find better settings table](screenshots/08-find-settings.png)

## 8. Adding stations and ribs where needed

Small features like arms, struts and engines often need tighter spacing than the main body.
Making the whole frame tighter wastes plywood and adds many slots. Instead, tick
**Add stations and ribs where needed**. It works like the tree supports in a 3D-printing slicer:

- **Stations every (widest)** / **Ribs every (widest)** — the normal spacing for the body, for
  example 3".
- **Closest spacing** — the tightest it may go locally, for example 0.5". It can't go below twice
  the plywood thickness, and it should be well under the widest spacing.

The frame is built at the widest spacing first. Then, only where the skin would have nothing to
sit on, short local stations and ribs are added, halving the spacing each round down to the
closest spacing. They are named after the plate they sit next to (S12.1, R3.1) and shown in their
own colour under **Added where needed**.

## 9. Pylons and fins

Stations and ribs stand straight up, so a thin slab at an angle, such as the pylons holding a
starship's engines, a tail fin or a strut, gets cut into narrow slivers that are too small to
keep, or missed completely, depending on where the plates fall.

With **Pylons & fins as flat parts** on (the default), each slab like that is cut as one flat
part in its own plane, the way builders do it:

- The part (FIN1, FIN2, …) has the slab's shape, with a tab at each end that goes into the body
  it joins (for example the hull and the engine).
- Each tab slots into a station there. If none passes through, a short one is added.
- The slivers the regular plates would have had inside the slab are left out.

If a fin can't slot into anything, the warnings say so; glue or screw it in place instead.

![both engine pylons as flat parts](screenshots/10-pylons.png)

## 10. Removing sections (delete mode)

To leave out part of the frame (an open cockpit, a hatch, a hollow you'll fill another way),
click **Delete mode** on the **Remove sections** card.

![delete mode with sections marked red](screenshots/11-delete-mode.png)

- Point at the model: the bay (the box between two stations and two ribs) under the cursor lights up.
- **Click** to mark it red; click again to keep it.
- **Drag** still orbits the camera. **Hold Shift and drag** to mark many bays in one stroke. Start
  the stroke on a red bay to un-mark many instead.
- Click **Apply and regenerate**. Plates between two removed bays are cut away; plates next to a
  kept bay stay as its wall.
- **Clear** un-marks everything before you apply. After applying, **Restore all** on the Frame
  card brings every section back.

This works from above: a marked bay loses everything in it from floor to top. To leave out a display
base or stand that sits under part of the model, remove it as an object instead.

### Removing whole objects

Some files hold more than one object, such as a figure and its display base. If yours does, the
**Model** card shows a **Remove objects** button.

- Click it, then click an object in the preview. It turns red and will be left out; click again to keep it.
- You can also use the checkboxes on the card. Pointing at a row lights up that object.
- Click **Done picking**, then generate. The size you set applies to what is left.
- Changing which objects are removed clears any bays marked in delete mode, because the frame moves.
- If a base and figure are joined into one object in the file, they can't be separated this way.

## 11. Measuring

Click **Measure a distance**, then click two points on the model or frame. The distance shows in
your unit, in feet and inches, and in mm. **Clear** starts a new measurement.

## 12. Materials and cost

The **Materials** card shows how many sheets you need, and of what (for example
"2 sheets of 1/4 in. x 4 ft. x 8 ft. plywood").

![the Materials card with a price filled in](screenshots/12-materials.png)

- **Search Lowe's** / **Search Home Depot** open the store's own search for that sheet. Set your
  local store on the store's site to see local prices and stock.
- Type the price per sheet you found into **Price per sheet you found** to get a total. The price
  is remembered for that plywood and sheet size. Sheets are counted whole, so the total covers the
  offcuts too.

## 13. Cut sheets and files

**Cut sheets** shows every sheet with its parts nested on it. Click a part to find it in the 3D
view.

![the Cut sheets tab](screenshots/13-cut-sheets.png)

**Files** has everything to download:

| File | What it is |
|---|---|
| Download everything (.zip) | All the files below in one download. |
| `sheet-N.dxf` | Each sheet for a CNC or laser, in inches. Layers: CUT, LABEL, SHEET. |
| `sheet-N-part-K.pdf` | Each sheet at full size for a plotter, in overlapping strips if it's taller than the plotter page. |
| `parts.csv` | Every part: its sheet, size and where it goes on the model. |
| `skeleton.stl` | The assembled frame, in inches. |
| `hull.stl` | The model at full size, in the same position as the frame. |
| `settings.json` | The settings used, to make the same frame again. |

## 14. Building it

1. Cut the parts. Every part is labelled with its name.
2. Lay the keel (K) flat. Ribs are slotted from the bottom, stations from the top.
3. Drop the stations onto the keel and ribs, from S1 at the front backwards. Each slot meets its
   partner at half depth.
4. Join any split parts with their splice plates (SP-…).
5. Slot the pylons and fins (FIN…) into their stations.
6. Check it against the 3D view, then glue.

## 15. Troubleshooting

| Problem | What to try |
|---|---|
| A small part (arm, engine, fin) is missing or only partly there | Turn on **Add stations and ribs where needed**, or use **Find better settings**. For thin angled slabs, make sure **Pylons & fins as flat parts** is on. |
| Warnings say pieces were left out | Lower **Skip pieces narrower than**, or space stations closer together. |
| Plates come out as thin rings | Turn on **Fill hollow insides solid** (for hollowed prints and game models). |
| S1 is at the tail | Flip **Front points to**. |
| Noses and domes look faceted | Space stations about 25% closer. |
| Upload is rejected as too big | The limit is 512 MB. Whoever runs the server can raise it with the `MAX_UPLOAD_MB` setting. |
| The page lost my model | Uploads and results are kept for 24 hours, then deleted. Upload the model again. |
