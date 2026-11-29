export type FlowerSpecies = 'tulip' | 'daisy' | 'lavender' | 'fluffy';
export type SpeciesFilter = 'mix' | FlowerSpecies;

export interface FlowerSpec {
    species: FlowerSpecies;
    color: number; // Hex color
    seed: number;  // Deterministic PRNG seed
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

export function encodeBouquetToUrl(config: BouquetConfig): string {
    const compact = {
        v: config.vaseColor.toString(16),
        r: config.rimColor.toString(16),
        n: config.isNight ? 1 : 0,
        to: config.recipient,
        m: config.note,
        f: config.flowers.map((fl) => [
            SPECIES_LIST.indexOf(fl.species),
            fl.color.toString(16),
            fl.seed,
        ]),
    };

    const json = JSON.stringify(compact);
    const bytes = new TextEncoder().encode(json);
    let bin = '';
    bytes.forEach((b) => (bin += String.fromCharCode(b)));
    const b64 = btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

    // Automatically uses your live Vercel domain when deployed, or current origin locally
    const baseOrigin =
        window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
            ? window.location.origin
            : window.location.origin;

    const url = new URL(baseOrigin + window.location.pathname);
    url.searchParams.set('b', b64);
    return url.toString();
}

export function decodeBouquetFromUrl(): { config: BouquetConfig; isShared: boolean } {
    const params = new URLSearchParams(window.location.search);
    const raw = params.get('b');
    if (!raw) {
        return { config: { ...DEFAULT_CONFIG, flowers: [] }, isShared: false };
    }

    try {
        let b64 = raw.replace(/-/g, '+').replace(/_/g, '/');
        while (b64.length % 4) b64 += '=';
        const bin = atob(b64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        const json = new TextDecoder().decode(bytes);
        const parsed = JSON.parse(json);

        const flowers: FlowerSpec[] = Array.isArray(parsed.f)
            ? parsed.f.map((item: [number, string, number]) => ({
                species: SPECIES_LIST[item[0]] || 'tulip',
                color: parseInt(item[1], 16) || 0xFF9AA2,
                seed: Number(item[2]) || Math.floor(Math.random() * 100000),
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
    } catch {
        return { config: { ...DEFAULT_CONFIG, flowers: [] }, isShared: false };
    }
}