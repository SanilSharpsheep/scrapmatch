# ScrapMatch image and 3D assets

Made December 26, 2026 (Central time), during the event. All pictures are illustrations or material swatches. None is a photo of the team, its shop or its real scrap.

## Licence sources

- **Canva AI output:** [Canva AI Product Terms](https://www.canva.com/policies/ai-product-terms/), last updated November 30, 2026 (checked on a stored copy). As summarised there: you own your output unless it modifies Canva library content (no library content was used), you may use it for any lawful purpose at your own risk, you must not present it as human-made, and you must not remove its provenance information.
- **Provenance:** cropping and compressing broke Canva's embedded Content Credentials (C2PA), so each web file carries an IPTC "AI-generated" XMP tag instead. The files exactly as exported, with credentials, are in `source/canva-originals/`.
- **Code-built files:** written by Claude (Claude Code) for this project, so they are covered by the project's own licence.

Only the five material swatches and the cutter head are used in the app.

## Files

| File | Tool | Edits after generation |
|---|---|---|
| tex-aluminum.jpg | Canva AI image generation | Placed on a Canva page, exported at 1024 px, made tileable, compressed |
| tex-plywood.jpg | Canva AI image generation | Same |
| tex-hdpe.jpg | Canva AI image generation | Same |
| tex-acrylic.jpg | Canva AI image generation | Same |
| tex-polycarbonate.jpg | Canva AI image generation | Same |
| cutter-head.glb | Python (trimesh) script written by Claude, `source/head.py`. Not a Meshy model | None. 6,874 triangles, flat PBR colours, no textures, no Draco |

## Prompts

**tex-aluminum:** Flat top-down orthographic material texture filling the entire frame edge to edge: brushed aluminum sheet, fine straight horizontal brush lines, cool light grey, perfectly even diffuse lighting, no shadows, no highlights hotspot, no vignette, no edges, no objects, no text. Seamless tileable texture.

**tex-plywood:** Flat top-down orthographic material texture filling the entire frame edge to edge: birch plywood face veneer, pale warm wood, gentle fine grain, perfectly even diffuse lighting, no shadows, no vignette, no edges, no knots that repeat obviously, no objects, no text. Seamless tileable texture.

**tex-hdpe:** Flat top-down orthographic material texture filling the entire frame edge to edge: white HDPE plastic sheet with a fine even pebble grain, matte, perfectly even diffuse lighting, no shadows, no vignette, no edges, no objects, no text. Seamless tileable texture.

**tex-acrylic:** Flat top-down orthographic material texture filling the entire frame edge to edge: clear cast acrylic sheet seen as a pale blue-green surface with faint soft diagonal reflections, perfectly even lighting, no shadows, no vignette, no edges, no objects, no text. Seamless tileable texture.

**tex-polycarbonate:** Flat top-down orthographic material texture filling the entire frame edge to edge: smoky warm grey tinted polycarbonate sheet, smooth glossy plastic with very faint soft reflections and tiny fine scratches, perfectly even lighting, no shadows, no vignette, no edges, no objects, no text. Seamless tileable texture.



## Meshy

A Meshy text-to-3D model was generated (30 credits) but the free plan does not allow downloading it, so **no Meshy output is in the app**. Do not credit Meshy for any shipped file.

## Using the cutter head

Y is up, the nozzle points to -Y, and the nozzle tip is at the origin. The model is about 1.31 wide, 1.78 tall and 0.56 deep. Meshes are named by material: `blue`, `alu`, `steel`, `copper`, `amber` (amber is emissive). It needs an environment map or the metals look dark.
