export type FlowerSpecies = 'tulip' | 'daisy' | 'lavender' | 'fluffy';
export type SpeciesFilter = 'mix' | FlowerSpecies;

export interface FlowerSpec {
    species: FlowerSpecies;
    color: number; // Hex color
    seed: number;  // Deterministic PRNG seed (0 - 65535)
}

export interface BouquetConfig {
    vaseColor: number;
    rimColor: number;
    isNight: boolean;
    recipient: string;
    note: string;
    flowers: FlowerSpec[];
}

export const VASE_GLAZES = [
    { name: 'Warm Cream', hex: 0xF7F2E8, css: '#F7F2E8' },
    { name: 'Terracotta', hex: 0xD98A6C, css: '#D98A6C' },
    { name: 'Sage Green', hex: 0x9EB39E, css: '#9EB39E' },
    { name: 'Dusty Rose', hex: 0xE2A9B3, css: '#E2A9B3' },
    { name: 'Butter Cream', hex: 0xF2D685, css: '#F2D685' },
    { name: 'Midnight Slate', hex: 0x3A415A, css: '#3A415A' },
];

export const RIM_FINISHES = [
    { name: 'Warm Gold', hex: 0xE2C082, css: '#E2C082' },
    { name: 'Rose Gold', hex: 0xE5A99B, css: '#E5A99B' },
    { name: 'Brushed Silver', hex: 0xD4D8DF, css: '#D4D8DF' },
];

export const PETAL_SWATCHES = [
    { name: 'Coral Pink', hex: 0xFF9AA2, css: '#FF9AA2' },
    { name: 'Soft Peach', hex: 0xFFDAC1, css: '#FFDAC1' },
    { name: 'Pure Ivory', hex: 0xFFF9F0, css: '#FFF9F0' },
    { name: 'Lilac Mist', hex: 0xC7B8EA, css: '#C7B8EA' },
    { name: 'Sky Blue', hex: 0xA8DADC, css: '#A8DADC' },
    { name: 'Orchid Mauve', hex: 0xD291BC, css: '#D291BC' },
    { name: 'Buttercup', hex: 0xFDE28A, css: '#FDE28A' },
    { name: 'Crimson Rose', hex: 0xE05A6D, css: '#E05A6D' },
];

// Master lookup table of all default + custom petal hex colors (fits in 6 bits: 0..63)
const ALL_PETAL_COLORS: number[] = Array.from(
    new Set([
        ...PETAL_SWATCHES.map((s) => s.hex),
        0xFFB7B2,
        0xF8B195,
        0xFFFFFF,
        0xFFEEF2,
        0xB5A4E3,
        0xD4C5F9,
        0xC5E8ED,
        0xE0BBE4,
    ])
);

const SPECIES_LIST: FlowerSpecies[] = ['tulip', 'daisy', 'lavender', 'fluffy'];

export function createSeededRandom(seed: number): () => number {
    let a = seed >>> 0;
    return function () {
        let t = (a += 0x6d2b79f5);
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

export const DEFAULT_CONFIG: BouquetConfig = {
    vaseColor: 0xF7F2E8,
    rimColor: 0xE2C082,
    isNight: false,
    recipient: 'there',
    note: "I couldn't bring you real flowers today, so here are some on your screen instead 🌷",
    flowers: [],
};

function bytesToBase64Url(bytes: Uint8Array): string {
    let bin = '';
    for (let i = 0; i < bytes.length; i++) {
        bin += String.fromCharCode(bytes[i]);
    }
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(b64url: string): Uint8Array {
    let b64 = b64url.replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4) b64 += '=';
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
}

// Ultra-compact binary serializer (~85-140 chars total URL length)
export function encodeBouquetToUrl(config: BouquetConfig): string {
    const encoder = new TextEncoder();
    const cleanRecipient = config.recipient === 'there' ? '' : config.recipient.trim();
    const cleanNote = config.note === DEFAULT_CONFIG.note ? '' : config.note.trim();

    const recBytes = encoder.encode(cleanRecipient).slice(0, 60);
    const noteBytes = encoder.encode(cleanNote).slice(0, 220);
    const flowers = config.flowers.slice(0, 36);

    const vaseIdx = Math.max(0, VASE_GLAZES.findIndex((v) => v.hex === config.vaseColor));
    const rimIdx = Math.max(0, RIM_FINISHES.findIndex((r) => r.hex === config.rimColor));

    // Total bytes: 4 header + 3 per flower + recBytes + noteBytes
    const totalLen = 4 + flowers.length * 3 + recBytes.length + noteBytes.length;
    const buf = new Uint8Array(totalLen);

    // Byte 0: high 4 bits = vaseIdx, low 4 bits = rimIdx
    buf[0] = ((vaseIdx & 0x0f) << 4) | (rimIdx & 0x0f);
    // Byte 1: bit 7 = isNight, low 7 bits = flower count
    buf[1] = ((config.isNight ? 1 : 0) << 7) | (flowers.length & 0x7f);
    // Byte 2: recipient byte length
    buf[2] = recBytes.length;
    // Byte 3: note byte length
    buf[3] = noteBytes.length;

    let offset = 4;
    for (const fl of flowers) {
        const spIdx = Math.max(0, SPECIES_LIST.indexOf(fl.species)) & 0x03;
        const colIdx = Math.max(0, ALL_PETAL_COLORS.indexOf(fl.color)) & 0x3f;
        const seed16 = fl.seed & 0xffff;

        buf[offset] = (spIdx << 6) | colIdx;
        buf[offset + 1] = (seed16 >> 8) & 0xff;
        buf[offset + 2] = seed16 & 0xff;
        offset += 3;
    }

    buf.set(recBytes, offset);
    offset += recBytes.length;
    buf.set(noteBytes, offset);

    const token = bytesToBase64Url(buf);
    const url = new URL(window.location.origin + window.location.pathname);
    url.searchParams.set('b', token);
    return url.toString();
}

export function decodeBouquetFromUrl(): { config: BouquetConfig; isShared: boolean } {
    const params = new URLSearchParams(window.location.search);
    const raw = params.get('b');
    if (!raw) {
        return { config: { ...DEFAULT_CONFIG, flowers: [] }, isShared: false };
    }

    try {
        const bytes = base64UrlToBytes(raw);

        // Backwards compatibility with legacy JSON ('{') links
        if (bytes[0] === 0x7b) {
            const parsed = JSON.parse(new TextDecoder().decode(bytes));
            const flowers: FlowerSpec[] = Array.isArray(parsed.f)
                ? parsed.f.map((item: [number, string, number]) => ({
                    species: SPECIES_LIST[item[0]] || 'tulip',
                    color: parseInt(item[1], 16) || 0xFF9AA2,
                    seed: Number(item[2]) & 0xffff,
                }))
                : [];

            return {
                isShared: true,
                config: {
                    vaseColor: parsed.v ? parseInt(parsed.v, 16) : DEFAULT_CONFIG.vaseColor,
                    rimColor: parsed.r ? parseInt(parsed.r, 16) : DEFAULT_CONFIG.rimColor,
                    isNight: parsed.n === 1,
                    recipient: typeof parsed.to === 'string' && parsed.to.trim() ? parsed.to : 'there',
                    note: typeof parsed.m === 'string' && parsed.m.trim() ? parsed.m : DEFAULT_CONFIG.note,
                    flowers,
                },
            };
        }

        // Binary v2 format
        const vaseIdx = (bytes[0] >> 4) & 0x0f;
        const rimIdx = bytes[0] & 0x0f;
        const isNight = ((bytes[1] >> 7) & 0x01) === 1;
        const flowerCount = bytes[1] & 0x7f;
        const recLen = bytes[2];
        const noteLen = bytes[3];

        let offset = 4;
        const flowers: FlowerSpec[] = [];
        for (let i = 0; i < flowerCount; i++) {
            const packed = bytes[offset];
            const spIdx = (packed >> 6) & 0x03;
            const colIdx = packed & 0x3f;
            const seed = (bytes[offset + 1] << 8) | bytes[offset + 2];
            offset += 3;

            flowers.push({
                species: SPECIES_LIST[spIdx] || 'tulip',
                color: ALL_PETAL_COLORS[colIdx] ?? 0xFF9AA2,
                seed,
            });
        }

        const decoder = new TextDecoder();
        const recStr = decoder.decode(bytes.slice(offset, offset + recLen)).trim();
        offset += recLen;
        const noteStr = decoder.decode(bytes.slice(offset, offset + noteLen)).trim();

        return {
            isShared: true,
            config: {
                vaseColor: VASE_GLAZES[vaseIdx]?.hex ?? DEFAULT_CONFIG.vaseColor,
                rimColor: RIM_FINISHES[rimIdx]?.hex ?? DEFAULT_CONFIG.rimColor,
                isNight,
                recipient: recStr || 'there',
                note: noteStr || DEFAULT_CONFIG.note,
                flowers,
            },
        };
    } catch {
        return { config: { ...DEFAULT_CONFIG, flowers: [] }, isShared: false };
    }
}