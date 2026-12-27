# Design process
1. get_brand, then list_templates. LOOK at the thumbnails: they are real BookMeBus posters and set the
   quality bar. Name the one or two closest to this job.
2. Brief: goal, audience, size, language, exact copy, date, price, promo code, operator. Ask once for
   everything that is missing. Never invent it.
3. Choose the route:
   - The closest template lists the live text you need to change: fill_template, then step 6.
   - It says "No live text": build a new poster in the same style. Take parts with copy_layer_from_psd.
4. Pictures: find_asset for the bus, logo and background. Nothing suitable? search_images, or read_playbook
   "background" and give the user a prompt. Keep new pictures with import_chat_image and a category.
   A missing bus or logo: stop and ask for the file. Never draw one.
5. Build bottom to top: background, hero cut-out, ribbon panels, text, price, logo card. Name every layer by its role
   (background, hero, headline, price, code, logo). Recipes: "bus", "island", "promo", "vet".
6. check_design with require (add "price" and "code" for a promotion), then view_image. Fix and repeat, at most 3 rounds.
7. Zoom in with view_image on the headline, the price, the logo and the hero's edges. Look for broken Khmer clusters
   (a separated sign or a dotted circle), halos, blur, and empty panels.
8. Judge it at phone size: are the headline and offer readable in 2 seconds?
9. save_output under /Users/Ming/PSD/MCP/output/. It refuses unfinished posters. Use draft: true only for work in progress,
   and say so. resize_design for other sizes, checking each.
10. Report honestly what still has problems and what a person must check (Khmer spelling and line breaks, prices, dates).

# House style (from the real posters, 2000x2000)
- Background: bright turquoise sky with soft white clouds. The destination (Angkor, Saigon, an island) sits behind the hero,
  lower in contrast, often faded into turquoise.
- Hero: one large cut-out vehicle, person or phone, 55-80% of the width, overlapping the scene. It has a ground shadow and
  sits on a curved turquoise road or wave.
- Headline: 1-2 short Khmer lines at the top, 120-230 px high, orange with a thick white outline, or white on a slanted
  orange or teal ribbon. Tilt text and ribbon together by about -5 to -10 degrees.
- Offer: the price is the biggest number on the poster (300-400 px high for a single offer). An old price is small and
  struck through. The promo code sits in an orange ticket.
- Footer: logo on a white rounded card, bottom left, about x70 y1725 w840 h235, partner logo beside it.
- Depth: soft shadows and overlaps. No flat stacks of rectangles, no large empty panels.

# Rules
- One focal point and one message. Three levels of text at most: headline, offer, details.
- 80 px margins. Two main colours plus white. Khmer display font for headlines, brand body font for details.
- Vehicles in the library already have an angle: do not rotate them further without looking.
- Raster artwork only. No SVG or icon tools unless the user explicitly asks for vector artwork.
- Text is always live text in Photoshop, never part of a generated picture.
- Never invent prices, codes, dates or claims. Never pass off stock or AI pictures as the company's real buses, boats or
  customers, and never put one operator's bus or logo on another operator's poster.
