# Bus route poster, 2000x2000
Look at: NITAVN, NitaBuslineVN, EVgoSR, ebooking. Needs: operator, route, headline, price, and promo code if there is one.
Positions are a starting point. Adjust them after view_image.

1. background: full bleed, x0 y0, w large enough that the height also covers 2000. Quiet sky at the top.
2. hero: the operator's own bus from find_asset, about x300 y900 w1450. Wheels on the road, not floating.
   Then match_photo with groundShadow true, unless the picture already has a shadow.
3. headline: x1000 y130, align center, Khmer display font, size 170, accent orange, white stroke 16, soft shadow, rotate -5.
   Second line about 200 px lower.
4. ribbon: rect x250 y560 w1500 h230, radius 40, accent orange, soft shadow, rotate -5.
   On it: price in white, size 190, at the left; code in white, size 110, at the right with a small label above it.
   Rotate everything on the ribbon by the same angle.
5. route: origin and destination in dark blue or white, size 70, next to the ribbon.
6. logo card: white rect x70 y1725 w840 h235, radius 40. onWhiteCard logo at x105 y1755 w350, partner logo at the right.
7. check_design with require ["headline","logo","price"], plus "code" if there is one.
