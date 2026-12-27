# VET travel poster, 2000x2000 (do the whole job without asking, unless content is missing)
Needed from the user: headline, subheadline, routes with prices, button text. Never invent or retype
them from an example picture. If one is missing, ask once for all missing items.

1. get_brand, then find_asset for a VET bus (buses), the VET logo (logos) and a background.
   No suitable background: read_playbook "background". If the VET bus or logo is missing, stop and ask for the file.
   Never draw them, and never use another operator's bus.
2. create_document 2000x2000, using the fonts from get_brand.
3. add_layers, bottom to top (x, y, w in px):
   background 0,0 w2000 | white rounded tab 750,-40,500x180 with vet-logo inside
   headline centred x1000 y170 size 170, white, blue (#0057B8) stroke 14 + shadow
   subheadline centred y360 size 100, same style
   white rounded box 420,560,1180x190 with intro text in dark blue (if given)
   bus image x390 y770 w1200, removeBackground only if it is not already transparent
   blue pill 455,1415,1090x105 with white title
   three clean route-and-price areas y1515, h220, w560, at x110, 720, 1330; use a PNG/JPG map-pin element only if available,
   route size 48 dark blue, price size 115 orange
   orange pill button 575,1775,850x120 with bookmebus text or logo
   subtle raster artwork accents at the bottom only if needed; no SVG unless explicitly requested
   If there are not three routes, divide the card row evenly.
4. match_photo on the bus with groundShadow true.
5. check_design with require ["headline","logo","price"] and view_image (zoom in on text and logos), fix, at most 3 rounds.
6. save_output to /Users/Ming/PSD/MCP/output/vet-<date>.psd and .png.
7. Report what you saved and what the user must check (Khmer spelling and line breaks, prices).
