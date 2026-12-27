// All Photoshop commands. ExtendScript (ES3): no JSON object, no let/const.
var S = function (s) { return stringIDToTypeID(s); };
var C = function (s) { return charIDToTypeID(s); };

function quote(s) {
    return '"' + String(s).replace(/[\\"\u0000-\u001f\u2028\u2029]/g, function (c) {
        return "\\u" + ("000" + c.charCodeAt(0).toString(16)).slice(-4);
    }) + '"';
}
function toJSON(v) {
    var i, out = [];
    if (v === null || v === undefined) return "null";
    if (typeof v === "number") return isFinite(v) ? String(v) : "null";
    if (typeof v === "boolean") return String(v);
    if (typeof v === "string") return quote(v);
    if (v instanceof Array) {
        for (i = 0; i < v.length; i++) out.push(toJSON(v[i]));
        return "[" + out.join(",") + "]";
    }
    for (i in v) if (v[i] !== undefined) out.push(quote(i) + ":" + toJSON(v[i]));
    return "{" + out.join(",") + "}";
}

function need() {
    if (!app.documents.length) throw new Error("No open document. Use create_document or open_file.");
    return app.activeDocument;
}
function color(hex) {
    var c = new SolidColor();
    c.rgb.hexValue = String(hex || "#FFFFFF").replace("#", "");
    return c;
}
function rgb(hex) {
    var c = color(hex).rgb, d = new ActionDescriptor();
    d.putDouble(C("Rd  "), c.red); d.putDouble(C("Grn "), c.green); d.putDouble(C("Bl  "), c.blue);
    return d;
}
function box(l) {
    var b = l.bounds, x = b[0].as("px"), y = b[1].as("px");
    return { x: Math.round(x), y: Math.round(y), w: Math.round(b[2].as("px") - x), h: Math.round(b[3].as("px") - y) };
}
function moveTo(l, x, y, align) {
    var b = box(l), anchor = b.x;
    if (align === "center") anchor = b.x + b.w / 2;
    if (align === "right") anchor = b.x + b.w;
    l.translate(x === undefined ? 0 : x - anchor, y === undefined ? 0 : y - b.y);
}
function setWidth(l, w) {
    var s = w / box(l).w * 100;
    l.resize(s, s, AnchorPosition.MIDDLECENTER);
}
function blend(l, name) {
    var key = String(name).toUpperCase().replace(/[^A-Z]/g, "");
    if (BlendMode[key] === undefined) throw new Error("Unknown blend mode: " + name);
    l.blendMode = BlendMode[key];
}
function select(id) {
    var d = new ActionDescriptor(), r = new ActionReference();
    r.putIdentifier(C("Lyr "), id);
    d.putReference(C("null"), r);
    executeAction(C("slct"), d, DialogModes.NO);
    return app.activeDocument.activeLayer;
}
function walk(container, out, depth) {
    for (var i = 0; i < container.layers.length; i++) {
        var l = container.layers[i];
        var item = { id: l.id, name: l.name, depth: depth, visible: l.visible, box: box(l) };
        if (l.typename === "LayerSet") item.type = "group";
        else if (l.kind === LayerKind.TEXT) {
            item.type = "text";
            try {
                item.text = l.textItem.contents;
                item.font = l.textItem.font;
                item.sizePx = Math.round(l.textItem.size.as("pt") * app.activeDocument.resolution / 72);
            } catch (e) {}
        } else item.type = String(l.kind).replace("LayerKind.", "").toLowerCase();
        out.push(item);
        if (l.typename === "LayerSet") walk(l, out, depth + 1);
    }
    return out;
}
function byName(c, name) {
    for (var i = 0; i < c.layers.length; i++) {
        var l = c.layers[i];
        if (l.name === name) return l;
        if (l.typename === "LayerSet") { var r = byName(l, name); if (r) return r; }
    }
    return null;
}

// Editable vector rectangle or ellipse with a solid or gradient fill
function addShape(p) {
    var fill = new ActionDescriptor(), fillType = "solidColorLayer";
    if (p.gradient) {
        fillType = "gradientLayer";
        var cols = p.gradient.colors, g = new ActionDescriptor(), cl = new ActionList(), tl = new ActionList();
        for (var i = 0; i < cols.length; i++) {
            var at = Math.round(4096 * i / (cols.length - 1));
            var stop = new ActionDescriptor();
            stop.putObject(C("Clr "), C("RGBC"), rgb(cols[i]));
            stop.putEnumerated(C("Type"), C("Clry"), C("UsrS"));
            stop.putInteger(C("Lctn"), at); stop.putInteger(C("Mdpn"), 50);
            cl.putObject(C("Clrt"), stop);
            var t = new ActionDescriptor();
            t.putUnitDouble(C("Opct"), C("#Prc"), p.gradient.fadeOut && i === cols.length - 1 ? 0 : 100);
            t.putInteger(C("Lctn"), at); t.putInteger(C("Mdpn"), 50);
            tl.putObject(C("TrnS"), t);
        }
        g.putEnumerated(C("GrdF"), C("GrdF"), C("CstS"));
        g.putDouble(C("Intr"), 4096);
        g.putList(C("Clrs"), cl); g.putList(C("Trns"), tl);
        fill.putUnitDouble(C("Angl"), C("#Ang"), p.gradient.angle === undefined ? 90 : p.gradient.angle);
        fill.putEnumerated(C("Type"), C("GrdT"), C("Lnr "));
        fill.putObject(C("Grad"), C("Grdn"), g);
    } else {
        fill.putObject(C("Clr "), C("RGBC"), rgb(p.fill));
    }
    var s = new ActionDescriptor();
    if (p.radius) s.putInteger(S("unitValueQuadVersion"), 1); // without this Photoshop ignores the corner radii
    s.putUnitDouble(C("Top "), C("#Pxl"), p.y);
    s.putUnitDouble(C("Left"), C("#Pxl"), p.x);
    s.putUnitDouble(C("Btom"), C("#Pxl"), p.y + p.h);
    s.putUnitDouble(C("Rght"), C("#Pxl"), p.x + p.w);
    if (p.radius) {
        var corners = ["topLeft", "topRight", "bottomLeft", "bottomRight"];
        for (var k = 0; k < 4; k++) s.putUnitDouble(S(corners[k]), C("#Pxl"), p.radius);
    }
    var using = new ActionDescriptor();
    using.putObject(C("Type"), S(fillType), fill);
    using.putObject(C("Shp "), p.type === "ellipse" ? C("Elps") : C("Rctn"), s);
    var d = new ActionDescriptor(), r = new ActionReference();
    r.putClass(S("contentLayer"));
    d.putReference(C("null"), r);
    d.putObject(C("Usng"), S("contentLayer"), using);
    executeAction(C("Mk  "), d, DialogModes.NO);
    return app.activeDocument.activeLayer;
}

function addText(doc, p) {
    var l = doc.artLayers.add();
    l.kind = LayerKind.TEXT;
    var t = l.textItem, pt = 72 / doc.resolution;
    if (p.w) {
        t.kind = TextType.PARAGRAPHTEXT;
        t.position = [p.x, p.y];
        t.width = new UnitValue(p.w * pt, "pt");
        t.height = new UnitValue((p.h || (p.size || 48) * 4) * pt, "pt");
    }
    if (p.font) t.font = p.font;
    t.size = new UnitValue((p.size || 48) * pt, "pt");
    t.color = color(p.color);
    t.contents = String(p.text || "").replace(/\n/g, "\r");
    t.justification = p.align === "center" ? Justification.CENTER : p.align === "right" ? Justification.RIGHT : Justification.LEFT;
    if (p.leading) { t.useAutoLeading = false; t.leading = new UnitValue(p.leading * pt, "pt"); }
    if (p.tracking !== undefined) t.tracking = p.tracking;
    return l;
}

function place(p) {
    var f = new File(p.path);
    if (!f.exists) throw new Error("File not found on this Mac: " + p.path + ". Chat-generated or sandbox images must be saved locally first. Use import_chat_image or download_image, or ask the user to save the image to Downloads and use list_assets.");
    var d = new ActionDescriptor();
    d.putPath(C("null"), f);
    d.putEnumerated(C("FTcs"), C("QCSt"), C("Qcsa"));
    executeAction(C("Plc "), d, DialogModes.NO);
    return app.activeDocument.activeLayer;
}

function cutOut(l) {
    app.activeDocument.activeLayer = l;
    app.activeDocument.selection.deselect();
    var s = new ActionDescriptor();
    s.putBoolean(S("sampleAllLayers"), false);
    executeAction(S("autoCutout"), s, DialogModes.NO);
    var d = new ActionDescriptor(), r = new ActionReference();
    d.putClass(C("Nw  "), C("Chnl"));
    r.putEnumerated(C("Chnl"), C("Chnl"), C("Msk "));
    d.putReference(C("At  "), r);
    d.putEnumerated(C("Usng"), C("UsrM"), C("RvlS"));
    executeAction(C("Mk  "), d, DialogModes.NO);
}

// Sets effects on the active layer
function applyStyle(style) {
    var fx = new ActionDescriptor();
    function effect(o, mode, defaultOpacity) {
        var d = new ActionDescriptor();
        d.putBoolean(C("enab"), true);
        d.putEnumerated(C("Md  "), C("BlnM"), C(mode));
        d.putObject(C("Clr "), C("RGBC"), rgb(o.color || "#000000"));
        d.putUnitDouble(C("Opct"), C("#Prc"), o.opacity === undefined ? defaultOpacity : o.opacity);
        return d;
    }
    var st = style.stroke, sh = style.shadow, gl = style.glow;
    if (st) {
        var a = effect(st, "Nrml", 100);
        var pos = st.position === "inside" ? "InsF" : st.position === "center" ? "CtrF" : "OutF";
        a.putEnumerated(C("Styl"), C("FStl"), C(pos));
        a.putEnumerated(C("PntT"), C("FrFl"), C("SClr"));
        a.putUnitDouble(C("Sz  "), C("#Pxl"), st.size);
        fx.putObject(C("FrFX"), C("FrFX"), a);
    }
    if (sh) {
        var b = effect(sh, "Mltp", 45);
        b.putBoolean(C("uglg"), false);
        b.putUnitDouble(C("lagl"), C("#Ang"), sh.angle === undefined ? 120 : sh.angle);
        b.putUnitDouble(C("Dstn"), C("#Pxl"), sh.distance === undefined ? 12 : sh.distance);
        b.putUnitDouble(C("blur"), C("#Pxl"), sh.blur === undefined ? 24 : sh.blur);
        fx.putObject(C("DrSh"), C("DrSh"), b);
    }
    if (gl) {
        var g = effect(gl, "Scrn", 70);
        g.putUnitDouble(C("blur"), C("#Pxl"), gl.blur === undefined ? 30 : gl.blur);
        fx.putObject(C("OrGl"), C("OrGl"), g);
    }
    var d = new ActionDescriptor(), r = new ActionReference();
    r.putProperty(C("Prpr"), C("Lefx"));
    r.putEnumerated(C("Lyr "), C("Ordn"), C("Trgt"));
    d.putReference(C("null"), r);
    d.putObject(C("T   "), C("Lefx"), fx);
    executeAction(C("setd"), d, DialogModes.NO);
}

function addLayers(a) {
    var doc = need(), results = [], group = null;
    if (a.group) { group = doc.layerSets.add(); group.name = a.group; }
    for (var i = 0; i < a.layers.length; i++) {
        var p = a.layers[i], label = p.name || p.type + " " + (i + 1);
        try {
            var l, shape = p.type === "rect" || p.type === "ellipse";
            // new layers are made above the topmost one
            doc.activeLayer = doc.layers[0];
            if (shape) {
                if (!p.w || !p.h) throw new Error("w and h are required");
                l = addShape(p);
            } else if (p.type === "text") l = addText(doc, p);
            else if (p.type === "image") l = place(p);
            else throw new Error("Unknown type: " + p.type);
            l.name = label;
            if (group) {
                // to the top of the group
                if (group.layers.length) l.move(group.layers[0], ElementPlacement.PLACEBEFORE);
                else l.move(group, ElementPlacement.INSIDE);
            }
            doc.activeLayer = l;
            if (p.type === "image" && p.w) setWidth(l, p.w);
            if (p.rotate) l.rotate(p.rotate, AnchorPosition.MIDDLECENTER);
            if (p.type === "image") moveTo(l, p.x, p.y);
            if (p.type === "text" && !p.w) moveTo(l, p.x, p.y, p.align);
            if (p.opacity !== undefined) l.opacity = p.opacity;
            if (p.blendMode) blend(l, p.blendMode);
            if (p.clip) l.grouped = true;
            if (p.removeBackground) cutOut(l);
            doc.activeLayer = l;
            if (p.style) applyStyle(p.style);
            results.push({ id: l.id, name: l.name, box: box(l) });
        } catch (e) {
            results.push({ name: label, error: e.message });
        }
    }
    return { canvas: [doc.width.as("px"), doc.height.as("px")], layers: results };
}

function editLayer(a) {
    need();
    var l = select(a.id);
    if (a["delete"]) { l.remove(); return "Deleted"; }
    if (a.duplicate) l = l.duplicate();
    app.activeDocument.activeLayer = l;
    if (a.name) l.name = a.name;
    if (a.text !== undefined || a.font || a.size || a.color) {
        if (l.typename === "LayerSet" || l.kind !== LayerKind.TEXT) throw new Error("Not a text layer");
        var t = l.textItem;
        if (a.text !== undefined) t.contents = a.text.replace(/\n/g, "\r");
        if (a.font) t.font = a.font;
        if (a.size) t.size = new UnitValue(a.size * 72 / app.activeDocument.resolution, "pt");
        if (a.color) t.color = color(a.color);
    }
    if (a.w) setWidth(l, a.w);
    if (a.rotate) l.rotate(a.rotate, AnchorPosition.MIDDLECENTER);
    if (a.x !== undefined || a.y !== undefined) moveTo(l, a.x, a.y);
    if (a.opacity !== undefined) l.opacity = a.opacity;
    if (a.visible !== undefined) l.visible = a.visible;
    if (a.blendMode) blend(l, a.blendMode);
    if (a.order) {
        var key = { front: "Frnt", back: "Back", forward: "Nxt ", backward: "Prvs" }[a.order];
        var d = new ActionDescriptor(), r = new ActionReference();
        r.putEnumerated(C("Lyr "), C("Ordn"), C("Trgt"));
        d.putReference(C("null"), r);
        var to = new ActionReference();
        to.putEnumerated(C("Lyr "), C("Ordn"), C(key));
        d.putReference(C("T   "), to);
        executeAction(C("move"), d, DialogModes.NO);
    }
    return { id: l.id, name: l.name, box: box(l) };
}

function byId(c, id) {
    for (var i = 0; i < c.layers.length; i++) {
        var l = c.layers[i];
        if (l.id === id) return l;
        if (l.typename === "LayerSet") { var r = byId(l, id); if (r) return r; }
    }
    return null;
}
// The part of the canvas to zoom into, or null for the whole design
function region(doc, a) {
    var r = null, W = doc.width.as("px"), H = doc.height.as("px");
    if (a.id !== undefined) {
        var l = byId(doc, a.id);
        if (!l) throw new Error("Layer not found: " + a.id);
        var b = box(l), pad = Math.max(20, Math.round(Math.max(b.w, b.h) * 0.05));
        r = { x: b.x - pad, y: b.y - pad, w: b.w + 2 * pad, h: b.h + 2 * pad };
    } else if (a.w && a.h) r = { x: a.x || 0, y: a.y || 0, w: a.w, h: a.h };
    if (!r) return null;
    var x1 = Math.max(0, r.x), y1 = Math.max(0, r.y), x2 = Math.min(W, r.x + r.w), y2 = Math.min(H, r.y + r.h);
    if (x2 - x1 < 1 || y2 - y1 < 1) throw new Error("That area is outside the canvas");
    return { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
}
function preview(path, zoom) {
    var original = need();
    var copy = original.duplicate("mcp_preview", true);
    try {
        if (copy.mode !== DocumentMode.RGB) copy.changeMode(ChangeMode.RGB);
        if (copy.bitsPerChannel !== BitsPerChannelType.EIGHT) copy.bitsPerChannel = BitsPerChannelType.EIGHT;
        if (zoom) copy.crop([new UnitValue(zoom.x, "px"), new UnitValue(zoom.y, "px"),
            new UnitValue(zoom.x + zoom.w, "px"), new UnitValue(zoom.y + zoom.h, "px")]);
        var w = copy.width.as("px"), h = copy.height.as("px"), s = 1200 / Math.max(w, h);
        if (s < 1) copy.resizeImage(new UnitValue(w * s, "px"), new UnitValue(h * s, "px"), undefined, ResampleMethod.BICUBIC);
        var o = new JPEGSaveOptions();
        o.quality = 8;
        copy.saveAs(new File(path), o, true);
    } finally {
        copy.close(SaveOptions.DONOTSAVECHANGES);
        app.activeDocument = original;
    }
}

var COMMANDS = {
    get_document: function () {
        var d = need();
        return { name: d.name, width: d.width.as("px"), height: d.height.as("px"), dpi: d.resolution, layersTopToBottom: walk(d, [], 0) };
    },
    view_image: function (a) {
        var d = need(), zoom = region(d, a);
        preview(a._preview, zoom);
        return "Preview of " + d.name + " (" + d.width.as("px") + "x" + d.height.as("px") + " px)" +
            (zoom ? ", close-up of x " + zoom.x + ", y " + zoom.y + ", " + zoom.w + "x" + zoom.h : "");
    },
    list_documents: function () {
        var out = [];
        for (var i = 0; i < app.documents.length; i++) out.push(app.documents[i].name);
        return out;
    },
    set_active_document: function (a) {
        app.activeDocument = app.documents.getByName(a.name);
        return "Active: " + a.name;
    },
    open_file: function (a) {
        var f = new File(a.path);
        if (!f.exists) throw new Error("File not found: " + a.path);
        return "Opened " + app.open(f).name;
    },
    find_fonts: function (a) {
        var term = String(a.term || "").toLowerCase(), out = [];
        for (var i = 0; i < app.fonts.length && out.length < 60; i++) {
            var f = app.fonts[i];
            if ((f.postScriptName + " " + f.name).toLowerCase().indexOf(term) >= 0) out.push(f.postScriptName + " | " + f.name);
        }
        return out;
    },
    create_document: function (a) {
        var d = app.documents.add(new UnitValue(a.width, "px"), new UnitValue(a.height, "px"), 72, a.name || "Poster", NewDocumentMode.RGB, DocumentFill.WHITE);
        if (a.bg) { d.selection.selectAll(); d.selection.fill(color(a.bg)); d.selection.deselect(); }
        return "Created " + d.name;
    },
    add_layers: addLayers,
    edit_layer: editLayer,
    set_layer_style: function (a) { need(); select(a.id); applyStyle(a.style); return "Styled"; },
    remove_background: function (a) { need(); cutOut(select(a.id)); return "Masked"; },
    copy_layer_from_psd: function (a) {
        var target = need(), f = new File(a.path);
        if (!f.exists) throw new Error("File not found: " + a.path);
        var count = app.documents.length, src = app.open(f), wasOpen = app.documents.length === count, copy;
        try {
            app.activeDocument = src;
            var l = byName(src, a.layerName);
            if (!l) throw new Error("Layer not found: " + a.layerName);
            copy = l.duplicate(target, ElementPlacement.PLACEATBEGINNING);
        } finally {
            if (!wasOpen) src.close(SaveOptions.DONOTSAVECHANGES);
            app.activeDocument = target;
        }
        var top = target.layers[0];
        if (a.x !== undefined || a.y !== undefined) moveTo(top, a.x, a.y);
        return { id: top.id, name: top.name, box: box(top) };
    },
    undo: function (a) {
        var d = need(), h = d.historyStates, now = 0;
        for (var i = 0; i < h.length; i++) if (h[i] == d.activeHistoryState) now = i;
        var to = Math.max(0, now - (a.steps || 1));
        d.activeHistoryState = h[to];
        return "Back to: " + h[to].name;
    },
    save_output: function (a) {
        var d = need(), saved = [];
        if (!a.psdPath && !a.pngPath && !a.jpgPath) throw new Error("Give psdPath, pngPath or jpgPath");
        var problems = finishCheck(d, a.require); // in design.jsx
        if (problems.length && !a.draft) throw new Error("NOT SAVED, the poster is not finished: " + problems.join("; ") +
            ". Fix these, or pass draft: true to save work in progress.");
        function save(path, options) {
            if (!path) return;
            var f = new File(path);
            if (!f.parent.exists) f.parent.create();
            d.saveAs(f, options, true, Extension.LOWERCASE);
            saved.push(f.fsName);
        }
        var psd = new PhotoshopSaveOptions(); psd.layers = true;
        var jpg = new JPEGSaveOptions(); jpg.quality = 10;
        save(a.psdPath, psd); save(a.pngPath, new PNGSaveOptions()); save(a.jpgPath, jpg);
        return { saved: saved, unfinished: problems };
    },
    run_script: function (a) {
        var r = (new Function(a.code))();
        return r === undefined ? "Done" : String(r);
    }
};

var MCP_JOB; // suspendHistory evaluates a string in global scope

function main(command, args, outPath) {
    var reply, units = app.preferences.rulerUnits, typeUnits = app.preferences.typeUnits, dialogs = app.displayDialogs;
    try {
        app.displayDialogs = DialogModes.NO;
        app.preferences.rulerUnits = Units.PIXELS;
        app.preferences.typeUnits = TypeUnits.POINTS;
        var data;
        var oneStep = command === "add_layers" || command === "edit_layer" || command === "run_script" ||
            command === "arrange" || command === "match_photo";
        if (oneStep && app.documents.length) {
            // one history step per call, so undo works
            MCP_JOB = { fn: COMMANDS[command], args: args };
            app.activeDocument.suspendHistory("MCP " + command,
                "try { MCP_JOB.data = MCP_JOB.fn(MCP_JOB.args); } catch (e) { MCP_JOB.error = e.message; }");
            if (MCP_JOB.error) throw new Error(MCP_JOB.error);
            data = MCP_JOB.data;
        } else data = COMMANDS[command](args);
        reply = { ok: true, data: data };
    } catch (e) {
        reply = { ok: false, error: e.message + (e.line ? " (line " + e.line + ")" : "") };
    } finally {
        app.preferences.rulerUnits = units;
        app.preferences.typeUnits = typeUnits;
        app.displayDialogs = dialogs;
    }
    var f = new File(outPath);
    f.encoding = "UTF-8";
    f.open("w");
    f.write(toJSON(reply));
    f.close();
}
