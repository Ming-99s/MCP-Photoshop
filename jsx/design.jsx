// Designer tools: checks, alignment, templates, photo matching, resizing
function top(doc) { var a = [], i; for (i = 0; i < doc.layers.length; i++) a.push(doc.layers[i]); return a; }
function size(doc) { return { w: doc.width.as("px"), h: doc.height.as("px") }; }
function scale(l, pct) { l.resize(pct, pct, AnchorPosition.MIDDLECENTER); }

function lum(r, g, b) {
    function f(v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}
function mean(channel) {
    var h = channel.histogram, n = 0, sum = 0;
    for (var i = 0; i < 256; i++) { n += h[i]; sum += h[i] * i; }
    return n ? sum / n : 0;
}
// Average contrast between a text layer's colour and what is behind it
function contrast(doc, id) {
    var copy = doc.duplicate("mcp_contrast", false);
    try {
        app.activeDocument = copy;
        if (copy.mode !== DocumentMode.RGB) copy.changeMode(ChangeMode.RGB);
        app.activeDocument = copy;
        var list = walkLayers(copy, []), target = null, i;
        app.activeDocument = doc;
        var source = select(id), name = source.name, at = box(source), c = source.textItem.color.rgb;
        app.activeDocument = copy;
        for (i = 0; i < list.length; i++) {
            var l = list[i], b = box(l);
            if (l.name === name && b.x === at.x && b.y === at.y) target = l;
        }
        if (!target) return null;
        target.visible = false;
        var s = size(copy);
        copy.crop([new UnitValue(Math.max(0, at.x), "px"), new UnitValue(Math.max(0, at.y), "px"),
            new UnitValue(Math.min(s.w, at.x + at.w), "px"), new UnitValue(Math.min(s.h, at.y + at.h), "px")]);
        copy.flatten();
        var behind = lum(mean(copy.channels[0]), mean(copy.channels[1]), mean(copy.channels[2]));
        var front = lum(c.red, c.green, c.blue);
        return Math.round((Math.max(front, behind) + 0.05) / (Math.min(front, behind) + 0.05) * 10) / 10;
    } finally {
        copy.close(SaveOptions.DONOTSAVECHANGES);
        app.activeDocument = doc;
    }
}
function walkLayers(c, out) {
    for (var i = 0; i < c.layers.length; i++) {
        var l = c.layers[i];
        if (!l.visible) continue;
        if (l.typename === "LayerSet") walkLayers(l, out); else out.push(l);
    }
    return out;
}

// True when the whole picture is practically one colour
function isBlank(doc) {
    var copy = doc.duplicate("mcp_blank", true);
    try {
        app.activeDocument = copy;
        copy.flatten();
        if (copy.mode !== DocumentMode.RGB) copy.changeMode(ChangeMode.RGB);
        for (var c = 0; c < 3; c++) {
            var h = copy.channels[c].histogram, total = 0, most = 0, i;
            for (i = 0; i < 256; i++) {
                total += h[i];
                most = Math.max(most, h[i] + (h[i + 1] || 0) + (h[i + 2] || 0));
            }
            if (most < total * 0.995) return false;
        }
        return true;
    } finally {
        copy.close(SaveOptions.DONOTSAVECHANGES);
        app.activeDocument = doc;
    }
}
// What still stops this from being a finished poster. Artwork that is not live text counts
// when its layer name says what it is, e.g. "headline" or "price"
function finishCheck(doc, require) {
    var problems = [], list = walkLayers(doc, []), s = size(doc), i, j;
    var names = "", all = "", biggest = 0, logo = false;
    if (isBlank(doc)) problems.push("the design is blank (one flat colour)");
    for (i = 0; i < list.length; i++) {
        var l = list[i];
        if (l.kind !== LayerKind.TEXT) {
            names += l.name + "\n";
            if (/logo|footer/i.test(l.name)) logo = true;
            continue;
        }
        var text = l.textItem.contents, b = box(l);
        if (!/\S/.test(text)) continue;
        all += text + "\n";
        if (!/headline|title/i.test(l.name)) names += l.name + "\n"; // a live headline must also be big enough
        biggest = Math.max(biggest, b.h / text.split("\r").length);
        if (/lorem ipsum|your text|xxx/i.test(text)) problems.push("placeholder text in '" + l.name + "'");
        if (b.x < -2 || b.y < -2 || b.x + b.w > s.w + 2 || b.y + b.h > s.h + 2) problems.push("'" + l.name + "' runs off the canvas");
    }
    var needs = require || ["headline", "logo"];
    for (j = 0; j < needs.length; j++) {
        var n = needs[j], ok = true;
        if (n === "headline") ok = biggest >= Math.min(s.w, s.h) * 0.04 || /headline|title/i.test(names);
        else if (n === "logo") ok = logo;
        else if (n === "price") ok = /[$\u17DB\u20AB]\s*[\d\u17E0-\u17E9]|[\d\u17E0-\u17E9]\s*[$%\u17DB\u20AB]/.test(all + names) || /price|discount/i.test(names);
        else if (n === "code") ok = /code|\u1780\u17BC\u178A/i.test(all + names);
        else throw new Error("Unknown requirement: " + n);
        if (!ok) problems.push("no " + n + (n === "logo" ? " (place the real logo file and name the layer 'logo')" : ""));
    }
    return problems;
}

COMMANDS.check_design = function (a) {
    var doc = need(), s = size(doc), issues = [], texts = [], i, j;
    var margin = Math.round(Math.min(s.w, s.h) * 0.04), list = walkLayers(doc, []);
    for (i = 0; i < list.length; i++) {
        if (list[i].kind !== LayerKind.TEXT) continue;
        var l = list[i], b = box(l), t = { id: l.id, name: l.name, box: b };
        texts.push(t);
        if (b.x < margin || b.y < margin || b.x + b.w > s.w - margin || b.y + b.h > s.h - margin)
            issues.push({ id: t.id, issue: "'" + t.name + "' is within " + margin + " px of an edge or outside the canvas" });
        try {
            var px = l.textItem.size.as("pt") * doc.resolution / 72;
            // scaled text keeps its old font size, so the real height counts too
            var tall = b.h / l.textItem.contents.split("\r").length;
            if (Math.max(px, tall) * 360 / s.w < 9) issues.push({ id: t.id, issue: "'" + t.name + "' is too small to read on a phone" });
        } catch (e) {}
    }
    for (i = 0; i < texts.length; i++) for (j = i + 1; j < texts.length; j++) {
        var p = texts[i].box, q = texts[j].box;
        if (p.x < q.x + q.w && q.x < p.x + p.w && p.y < q.y + q.h && q.y < p.y + p.h)
            issues.push({ id: texts[i].id, issue: "'" + texts[i].name + "' overlaps '" + texts[j].name + "'" });
    }
    var unfinished = finishCheck(doc, a.require), notChecked = [];
    for (i = 0; i < texts.length; i++) {
        try {
            var ratio = contrast(doc, texts[i].id);
            if (ratio === null) notChecked.push(texts[i].name);
            else if (ratio < 3) issues.push({ id: texts[i].id, issue: "'" + texts[i].name + "' has low contrast (about " + ratio + ":1)" });
        } catch (e) { notChecked.push(texts[i].name); }
    }
    return { readyToSave: !unfinished.length, unfinished: unfinished, issues: issues, textLayersChecked: texts.length, contrastNotChecked: notChecked,
        note: "Contrast is an average and ignores strokes and shadows. Empty panels painted into a picture cannot be detected here: look with view_image." };
};

COMMANDS.arrange = function (a) {
    var doc = need(), s = size(doc), m = a.margin || 0, ls = [], i;
    for (i = 0; i < a.ids.length; i++) ls.push(select(a.ids[i]));
    if (a.action === "fit_width") {
        if (!a.width) throw new Error("width is required");
        for (i = 0; i < ls.length; i++) {
            var w = box(ls[i]).w;
            if (w > a.width) scale(ls[i], a.width / w * 100);
        }
    } else if (a.action === "space_horizontal" || a.action === "space_vertical") {
        if (ls.length < 3) throw new Error("Spacing needs 3 or more layers");
        var k = a.action === "space_horizontal" ? "x" : "y", d = k === "x" ? "w" : "h";
        ls.sort(function (p, q) { return box(p)[k] - box(q)[k]; });
        var first = box(ls[0]), last = box(ls[ls.length - 1]), used = 0;
        for (i = 0; i < ls.length; i++) used += box(ls[i])[d];
        var gap = (last[k] + last[d] - first[k] - used) / (ls.length - 1), pos = first[k];
        for (i = 0; i < ls.length; i++) {
            var b = box(ls[i]);
            ls[i].translate(k === "x" ? pos - b.x : 0, k === "y" ? pos - b.y : 0);
            pos += b[d] + gap;
        }
    } else {
        for (i = 0; i < ls.length; i++) {
            var r = box(ls[i]), dx = 0, dy = 0;
            if (a.action === "left") dx = m - r.x;
            else if (a.action === "center") dx = (s.w - r.w) / 2 - r.x;
            else if (a.action === "right") dx = s.w - m - r.w - r.x;
            else if (a.action === "top") dy = m - r.y;
            else if (a.action === "middle") dy = (s.h - r.h) / 2 - r.y;
            else if (a.action === "bottom") dy = s.h - m - r.h - r.y;
            else throw new Error("Unknown action");
            ls[i].translate(dx, dy);
        }
    }
    var out = [];
    for (i = 0; i < ls.length; i++) out.push({ id: ls[i].id, box: box(ls[i]) });
    return out;
};

// Colour counts of one area as it looks now, to tell whether a change is visible
function areaPrint(doc, b) {
    var s = size(doc), copy = doc.duplicate("mcp_area", true), out = [];
    try {
        app.activeDocument = copy;
        copy.crop([new UnitValue(Math.max(0, b.x), "px"), new UnitValue(Math.max(0, b.y), "px"),
            new UnitValue(Math.min(s.w, b.x + b.w), "px"), new UnitValue(Math.min(s.h, b.y + b.h), "px")]);
        copy.flatten();
        for (var i = 0; i < copy.channels.length; i++) out.push(copy.channels[i].histogram.join(","));
    } finally {
        copy.close(SaveOptions.DONOTSAVECHANGES);
        app.activeDocument = doc;
    }
    return out.join("|");
}
function isCovered(doc, l) {
    var b = box(l), shown = areaPrint(doc, b), without;
    l.visible = false;
    try { without = areaPrint(doc, b); } finally { l.visible = true; }
    return shown === without;
}
// Some templates end with a flattened copy of the whole poster on top, which hides every edit below it.
// Hides such full-canvas layers until the edited layer can be seen
function uncover(doc, l) {
    var hidden = [], s = size(doc), above = walkLayers(doc, []), i;
    if (!isCovered(doc, l)) return hidden;
    for (i = 0; i < above.length && above[i].id !== l.id; i++) {
        var b = box(above[i]);
        if (above[i].kind !== LayerKind.NORMAL || b.w < s.w * 0.98 || b.h < s.h * 0.98) continue;
        above[i].visible = false;
        hidden.push(above[i].name);
        if (!isCovered(doc, l)) return hidden;
    }
    throw new Error("changed, but another layer covers it, so it cannot be seen");
}

function isArtboard(l) {
    var r = new ActionReference();
    r.putIdentifier(C("Lyr "), l.id);
    return executeActionGet(r).hasKey(S("artboard"));
}

// Opens a template, works on a copy, and fills layers found by name
COMMANDS.fill_template = function (a) {
    var f = new File(a.path);
    if (!f.exists) throw new Error("Template not found: " + a.path);
    var count = app.documents.length, src = app.open(f), wasOpen = app.documents.length === count;
    var doc = src.duplicate(a.name || "from_template", false);
    if (!wasOpen) src.close(SaveOptions.DONOTSAVECHANGES);
    app.activeDocument = doc;
    // Moving a layer makes Photoshop enlarge the canvas to fit every artboard, so drop the hidden ones first
    for (var n = doc.layerSets.length - 1; n >= 0; n--)
        if (!doc.layerSets[n].visible && isArtboard(doc.layerSets[n])) doc.layerSets[n].remove();
    var done = [], errors = [], hidden = [], key;
    for (key in a.texts || {}) {
        try {
            var l = byName(doc, key);
            if (!l) throw new Error("layer not found");
            var before = box(l);
            l.textItem.contents = String(a.texts[key]).replace(/\n/g, "\r");
            doc.activeLayer = l;
            var now = box(l);
            if (now.w > before.w) scale(l, before.w / now.w * 100);
            now = box(l);
            l.translate(before.x + before.w / 2 - now.x - now.w / 2, before.y + before.h / 2 - now.y - now.h / 2);
            hidden = hidden.concat(uncover(doc, l));
            done.push(key);
        } catch (e) { errors.push(key + ": " + e.message); }
    }
    for (key in a.images || {}) {
        try {
            var slot = byName(doc, key);
            if (!slot) throw new Error("layer not found");
            doc.activeLayer = slot;
            var img = place({ path: a.images[key] });
            img.move(slot, ElementPlacement.PLACEBEFORE);
            var t = box(slot), i = box(img);
            scale(img, Math.max(t.w / i.w, t.h / i.h) * 100);
            i = box(img);
            img.translate(t.x + t.w / 2 - i.x - i.w / 2, t.y + t.h / 2 - i.y - i.h / 2);
            img.grouped = true;
            hidden = hidden.concat(uncover(doc, img));
            done.push(key);
        } catch (e) { errors.push(key + ": " + e.message); }
    }
    return { document: doc.name, canvas: [size(doc).w, size(doc).h], filled: done, errors: errors, hiddenFlattenedCopies: hidden,
        next: "Check with view_image that the old text is gone and nothing else changed." };
};

// Makes a clipped adjustment layer above the target
function adjustment(target, type, desc) {
    app.activeDocument.activeLayer = target;
    var d = new ActionDescriptor(), r = new ActionReference(), layer = new ActionDescriptor();
    r.putClass(C("AdjL"));
    d.putReference(C("null"), r);
    layer.putBoolean(C("Grup"), true);
    layer.putObject(C("Type"), type, desc);
    d.putObject(C("Usng"), C("AdjL"), layer);
    executeAction(C("Mk  "), d, DialogModes.NO);
}
COMMANDS.match_photo = function (a) {
    need();
    var l = select(a.id);
    if (a.brightness || a.contrast) {
        var bc = new ActionDescriptor();
        bc.putInteger(C("Brgh"), a.brightness || 0);
        bc.putInteger(C("Cntr"), a.contrast || 0);
        bc.putBoolean(S("useLegacy"), false);
        adjustment(l, C("BrgC"), bc);
    }
    if (a.saturation) {
        var hs = new ActionDescriptor(), list = new ActionList(), item = new ActionDescriptor();
        hs.putBoolean(C("Clrz"), false);
        item.putInteger(C("H   "), 0); item.putInteger(C("Strt"), a.saturation); item.putInteger(C("Lght"), 0);
        list.putObject(C("Hst2"), item);
        hs.putList(C("Adjs"), list);
        adjustment(l, C("HStr"), hs);
    }
    if (a.warmth) {
        var cb = new ActionDescriptor(), mid = new ActionList();
        mid.putInteger(a.warmth); mid.putInteger(0); mid.putInteger(-a.warmth);
        cb.putList(C("MdtL"), mid);
        cb.putBoolean(C("PrsL"), true);
        adjustment(l, C("ClrB"), cb);
    }
    if (a.groundShadow) {
        app.activeDocument.activeLayer = l;
        var b = box(l);
        var sh = addShape({ type: "ellipse", x: b.x + b.w * 0.05, y: b.y + b.h - b.h * 0.05, w: b.w * 0.9, h: b.h * 0.1, fill: "#000000" });
        sh.name = l.name + " ground shadow";
        sh.rasterize(RasterizeType.ENTIRELAYER);
        sh.applyGaussianBlur(Math.max(4, b.h * 0.025));
        sh.opacity = 45;
        sh.move(l, ElementPlacement.PLACEAFTER);
    }
    return "Matched " + l.name;
};

// Copies the design to a new size. Full-bleed layers cover the canvas, the rest keep relative positions
COMMANDS.resize_design = function (a) {
    var original = need(), o = size(original);
    var doc = original.duplicate(a.name || "resized_" + a.width + "x" + a.height, false);
    app.activeDocument = doc;
    var ls = top(doc), info = [], i;
    for (i = 0; i < ls.length; i++) {
        if (ls[i].typename !== "LayerSet" && ls[i].isBackgroundLayer) ls[i].isBackgroundLayer = false;
        var b = box(ls[i]);
        info.push({ layer: ls[i], box: b, full: b.w >= o.w * 0.95 && b.h >= o.h * 0.95 });
    }
    doc.resizeCanvas(new UnitValue(a.width, "px"), new UnitValue(a.height, "px"), AnchorPosition.TOPLEFT);
    var fit = Math.min(a.width / o.w, a.height / o.h), cover = Math.max(a.width / o.w, a.height / o.h), errors = [];
    for (i = 0; i < info.length; i++) {
        var it = info[i], k = it.full ? cover : fit, was = it.box;
        try {
            doc.activeLayer = it.layer;
            scale(it.layer, k * 100);
            var n = box(it.layer);
            var cx = it.full ? a.width / 2 : (was.x + was.w / 2) / o.w * a.width;
            var cy = it.full ? a.height / 2 : (was.y + was.h / 2) / o.h * a.height;
            it.layer.translate(cx - n.x - n.w / 2, cy - n.y - n.h / 2);
        } catch (e) { errors.push(it.layer.name + ": " + e.message); }
    }
    return { document: doc.name, errors: errors, next: "Run check_design and view_image, then adjust." };
};
