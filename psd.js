// Reads size and layer names straight from a PSD file, without opening it in Photoshop
import fs from "fs";

// Large files are read in small pieces: only layer records are loaded, never pixels
export function readPsd(file) {
    const fd = fs.openSync(file, "r");
    try {
        const read = (pos, len) => {
            const b = Buffer.alloc(len);
            if (fs.readSync(fd, b, 0, len, pos) !== len) throw new Error("Truncated PSD: " + file);
            return b;
        };
        const head = read(0, 26);
        if (head.toString("latin1", 0, 4) !== "8BPS") throw new Error("Not a PSD: " + file);
        if (head.readUInt16BE(4) !== 1) throw new Error("PSB files are not supported: " + file);
        const height = head.readUInt32BE(14), width = head.readUInt32BE(18);
        let pos = 26;
        pos += 4 + read(pos, 4).readUInt32BE(0); // colour mode data
        pos += 4 + read(pos, 4).readUInt32BE(0); // image resources
        const sectionEnd = pos + 4 + read(pos, 4).readUInt32BE(0);
        pos += 8; // section length + layer info length
        const layers = [];
        if (pos + 2 > sectionEnd) return { width, height, layers };
        const count = Math.abs(read(pos, 2).readInt16BE(0));
        pos += 2;
        for (let i = 0; i < count; i++) {
            const top = read(pos, 18), channels = top.readUInt16BE(16);
            const [y, x, y2, x2] = [0, 4, 8, 12].map((o) => top.readInt32BE(o));
            pos += 18 + channels * 6;
            const mid = read(pos, 16); // signature, blend mode, opacity, clipping, flags, filler, extra length
            const visible = !(mid[10] & 2), extraEnd = pos + 16 + mid.readUInt32BE(12);
            pos += 16;
            pos += 4 + read(pos, 4).readUInt32BE(0); // mask
            pos += 4 + read(pos, 4).readUInt32BE(0); // blending ranges
            const nameLen = read(pos, 1)[0];
            let name = read(pos + 1, nameLen).toString("latin1"), type = "pixel";
            pos += Math.ceil((nameLen + 1) / 4) * 4;
            while (pos + 12 <= extraEnd) {
                const tag = read(pos, 12), key = tag.toString("latin1", 4, 8), len = tag.readUInt32BE(8);
                if (key === "luni") {
                    const n = read(pos + 12, 4).readUInt32BE(0);
                    name = read(pos + 16, n * 2).swap16().toString("utf16le").replace(/\0+$/, "");
                } else if (key === "TySh") type = "text";
                else if (key === "SoLd" || key === "SoLE" || key === "PlLd") type = "smartobject";
                else if (key === "vscg" || key === "SoCo" || key === "GdFl") type = "shape";
                else if (key === "lsct") type = ["layer", "group", "group", "groupEnd"][read(pos + 12, 4).readUInt32BE(0)] || "layer";
                pos += 12 + len + (len % 2);
            }
            pos = extraEnd;
            layers.push({ name, type, visible, box: { x, y, w: x2 - x, h: y2 - y } });
        }
        // Top to bottom, like Photoshop. A layer inside a hidden group counts as hidden
        const out = [], groups = [];
        for (const l of layers.reverse()) {
            if (l.type === "groupEnd") { groups.pop(); continue; }
            l.visible = l.visible && groups.every(Boolean);
            if (l.type === "group") groups.push(l.visible);
            out.push(l);
        }
        return { width, height, layers: out };
    } finally {
        fs.closeSync(fd);
    }
}
