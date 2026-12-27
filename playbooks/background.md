# Getting a new background (free, made by the user in ChatGPT or Gemini)
Use this when find_asset and search_images have nothing suitable.

1. Fill in this prompt and give it to the user in a code block, ready to paste:

   Square 1:1 photorealistic travel background, highest resolution available. [PLACE AND LANDMARK] in the middle distance,
   bright turquoise sky with soft white clouds, clean sunny daylight from the upper left. An empty curved road [or calm sea]
   runs through the lower half, seen from a low three-quarter angle, with free space for a vehicle to be added later.
   The top 35% is plain sky, free for a headline. No vehicles, no people, no text, no logos, no signs, no panels, no frames.

2. Ask the user to save the picture to Downloads and tell you when it is there.
3. list_assets ~/Downloads (newest first). Confirm the right file by name and time.
4. import_chat_image with path, category "backgrounds", a descriptive name such as phu-quoc-coast-road, and credit
   "AI-generated with <tool>". It is then in the library for every later poster.
5. After placing it, look with view_image. If it contains a vehicle, text or empty panels, ask for another one.

A generated place is an illustration. Do not present it as a real photo of the destination.
