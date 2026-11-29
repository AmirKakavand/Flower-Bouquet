import { toggleSound, playSproutChime } from './audio';
import {
    BouquetConfig,
    SpeciesFilter,
    VASE_GLAZES,
    RIM_FINISHES,
    PETAL_SWATCHES,
    encodeBouquetToUrl,
} from './state';

let toastTimer: number | undefined;

const RTL_REGEX = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF\u0590-\u05FF]/;

export function applyAutoDirection(el: HTMLElement | null, text: string): boolean {
    if (!el) return false;
    const isRtl = RTL_REGEX.test(text);
    el.setAttribute('dir', isRtl ? 'rtl' : 'ltr');
    el.style.textAlign = isRtl ? 'right' : '';
    return isRtl;
}

export function showToast(msg: string, icon = '🌸'): void {
    const toast = document.getElementById('toast');
    if (!toast) return;

    const textEl = document.getElementById('toast-text');
    const iconEl = document.getElementById('toast-icon');
    if (textEl) textEl.innerText = msg;
    if (iconEl) iconEl.innerText = icon;

    toast.classList.remove('opacity-0', '-translate-y-4');
    toast.classList.add('opacity-100', 'translate-y-0');

    clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
        toast.classList.remove('opacity-100', 'translate-y-0');
        toast.classList.add('opacity-0', '-translate-y-4');
    }, 2400);
}

export interface StudioCallbacks {
    getConfig: () => BouquetConfig;
    isSharedMode: () => boolean;
    onBloomCustom: (species: SpeciesFilter, color: number | null) => void;
    onUndoFlower: () => void;
    onClearFlowers: () => void;
    onVaseChange: (vaseHex: number, rimHex: number) => void;
    onNoteChange: (recipient: string, note: string) => void;
    onWater: () => void;
    onToggleTheme: () => void;
    onStudioToggle?: (isOpen: boolean) => void;
    onRequestShareCard: () => Promise<{ dataUrl: string; blob: Blob }>;
}

export function setupUI(callbacks: StudioCallbacks): void {
    let selectedSpecies: SpeciesFilter = 'mix';
    let selectedPetalColor: number | null = null;

    const noteModal = document.getElementById('note-modal');
    const modalBox = document.getElementById('modal-box');
    const studioDrawer = document.getElementById('studio-drawer');
    const shareModal = document.getElementById('share-modal');
    const shareModalBox = document.getElementById('share-modal-box');

    function syncNoteDisplay(): void {
        const cfg = callbacks.getConfig();
        const greetingEl = document.getElementById('note-modal-greeting');
        const bodyEl = document.getElementById('note-modal-body');
        const recInput = document.getElementById('gift-recipient-input') as HTMLInputElement | null;
        const noteInput = document.getElementById('gift-note-input') as HTMLTextAreaElement | null;

        const hasCustomName = Boolean(cfg.recipient && cfg.recipient.trim() && cfg.recipient.trim() !== 'there');
        const isPersianOrArabic = RTL_REGEX.test(cfg.recipient) || RTL_REGEX.test(cfg.note);
        const greetingText = hasCustomName
            ? isPersianOrArabic
                ? `سلام ${cfg.recipient.trim()}!`
                : `Hey ${cfg.recipient.trim()}!`
            : 'Hey there!';

        if (greetingEl) {
            greetingEl.innerText = greetingText;
            applyAutoDirection(greetingEl, greetingText);
        }

        if (bodyEl) {
            bodyEl.innerText = `"${cfg.note}"`;
            applyAutoDirection(bodyEl, cfg.note);
        }

        if (recInput && document.activeElement !== recInput) {
            recInput.value = hasCustomName ? cfg.recipient : '';
            applyAutoDirection(recInput, recInput.value);
        }
        if (noteInput && document.activeElement !== noteInput) {
            noteInput.value = cfg.note;
            applyAutoDirection(noteInput, noteInput.value);
        }
    }

    function openNoteModal(): void {
        syncNoteDisplay();
        if (!noteModal || !modalBox) return;
        noteModal.classList.remove('pointer-events-none');
        noteModal.classList.add('opacity-100');
        modalBox.classList.remove('modal-enter');
        modalBox.classList.add('modal-active');
        playSproutChime();
    }

    function closeNoteModal(): void {
        if (!noteModal || !modalBox) return;
        noteModal.classList.add('pointer-events-none');
        noteModal.classList.remove('opacity-100');
        modalBox.classList.remove('modal-active');
        modalBox.classList.add('modal-enter');
    }

    function openStudioDrawer(): void {
        syncNoteDisplay();
        studioDrawer?.classList.add('open');
        callbacks.onStudioToggle?.(true);
        hideInstruction();
    }

    function closeStudioDrawer(): void {
        studioDrawer?.classList.remove('open');
        callbacks.onStudioToggle?.(false);
    }

    async function copyGiftLink(): Promise<void> {
        const shareUrl = encodeBouquetToUrl(callbacks.getConfig());
        try {
            await navigator.clipboard.writeText(shareUrl);
        } catch {
            const el = document.createElement('textarea');
            el.value = shareUrl;
            document.body.appendChild(el);
            el.select();
            document.execCommand('copy');
            document.body.removeChild(el);
        }
        showToast('Custom 3D Gift Link copied!', '🔗');
    }

    let latestCardBlob: Blob | null = null;
    let latestCardDataUrl = '';

    async function openShareCardModal(): Promise<void> {
        closeStudioDrawer();
        const { dataUrl, blob } = await callbacks.onRequestShareCard();
        latestCardBlob = blob;
        latestCardDataUrl = dataUrl;

        const previewImg = document.getElementById('share-card-preview') as HTMLImageElement | null;
        if (previewImg) previewImg.src = dataUrl;

        const cfg = callbacks.getConfig();
        const giftUrl = encodeBouquetToUrl(cfg);
        const caption = 'I made this bouquet for you 🌸✨';
        const shareText = encodeURIComponent(caption);
        const encodedUrl = encodeURIComponent(giftUrl);

        const wa = document.getElementById('share-whatsapp') as HTMLAnchorElement | null;
        const tg = document.getElementById('share-telegram') as HTMLAnchorElement | null;
        const xLink = document.getElementById('share-x') as HTMLAnchorElement | null;
        const em = document.getElementById('share-email') as HTMLAnchorElement | null;

        if (wa) wa.href = `https://api.whatsapp.com/send?text=${shareText}%20${encodedUrl}`;
        if (tg) tg.href = `https://t.me/share/url?url=${encodedUrl}&text=${shareText}`;
        if (xLink) xLink.href = `https://twitter.com/intent/tweet?text=${shareText}&url=${encodedUrl}`;
        if (em) em.href = `mailto:?subject=${encodeURIComponent('A Little Bouquet for You 🌷')}&body=${shareText}%0A%0A${encodedUrl}`;

        if (shareModal && shareModalBox) {
            shareModal.classList.remove('pointer-events-none');
            shareModal.classList.add('opacity-100');
            shareModalBox.classList.remove('modal-enter');
            shareModalBox.classList.add('modal-active');
        }
    }

    function closeShareCardModal(): void {
        if (!shareModal || !shareModalBox) return;
        shareModal.classList.add('pointer-events-none');
        shareModal.classList.remove('opacity-100');
        shareModalBox.classList.remove('modal-active');
        shareModalBox.classList.add('modal-enter');
    }

    // --- Wire Main Dock & Header Buttons ---
    document.getElementById('customize-btn')?.addEventListener('click', openStudioDrawer);
    document.getElementById('close-studio-btn')?.addEventListener('click', closeStudioDrawer);
    document.getElementById('water-btn')?.addEventListener('click', callbacks.onWater);
    document.getElementById('theme-btn')?.addEventListener('click', callbacks.onToggleTheme);
    document.getElementById('letter-btn')?.addEventListener('click', openNoteModal);
    document.getElementById('close-modal-btn')?.addEventListener('click', closeNoteModal);
    document.getElementById('corner-close-btn')?.addEventListener('click', closeNoteModal);
    document.getElementById('note-share-link-btn')?.addEventListener('click', copyGiftLink);

    document.getElementById('open-share-card-btn')?.addEventListener('click', openShareCardModal);
    document.getElementById('drawer-story-btn')?.addEventListener('click', openShareCardModal);
    document.getElementById('close-share-modal-btn')?.addEventListener('click', closeShareCardModal);
    document.getElementById('copy-gift-link-btn')?.addEventListener('click', copyGiftLink);

    document.getElementById('sound-btn')?.addEventListener('click', () => {
        const enabled = toggleSound();
        document.getElementById('sound-icon-on')?.classList.toggle('hidden', !enabled);
        document.getElementById('sound-icon-off')?.classList.toggle('hidden', enabled);
        showToast(enabled ? 'Audio chimes active' : 'Audio muted', enabled ? '🔔' : '🔕');
    });

    // Native Web Share API
    document.getElementById('native-share-btn')?.addEventListener('click', async () => {
        if (!latestCardBlob) return;
        const file = new File([latestCardBlob], 'pocket-bouquet.png', { type: 'image/png' });
        const giftUrl = encodeBouquetToUrl(callbacks.getConfig());

        if (navigator.canShare && navigator.canShare({ files: [file] })) {
            try {
                await navigator.share({
                    files: [file],
                    title: 'Pocket Bouquet',
                    text: `I made this bouquet for you 🌸✨ ${giftUrl}`,
                });
                return;
            } catch {
                // User cancelled share sheet
            }
        }
        const a = document.createElement('a');
        a.href = latestCardDataUrl;
        a.download = 'pocket-bouquet.png';
        a.click();
        await copyGiftLink();
    });

    document.getElementById('download-card-btn')?.addEventListener('click', () => {
        if (!latestCardDataUrl) return;
        const a = document.createElement('a');
        a.href = latestCardDataUrl;
        a.download = 'pocket-bouquet.png';
        a.click();
        showToast('Story card saved!', '🖼️');
    });

    // --- Studio Tabs ---
    document.querySelectorAll('.studio-tab').forEach((btn) => {
        btn.addEventListener('click', () => {
            const target = (btn as HTMLElement).dataset.tab;
            document.querySelectorAll('.studio-tab').forEach((t) => {
                t.classList.remove('bg-white', 'text-amber-950', 'font-bold', 'shadow-sm');
                t.classList.add('text-neutral-600', 'font-semibold');
            });
            btn.classList.add('bg-white', 'text-amber-950', 'font-bold', 'shadow-sm');
            btn.classList.remove('text-neutral-600', 'font-semibold');

            document.querySelectorAll('.studio-panel').forEach((p) => p.classList.add('hidden'));
            document.getElementById(`tab-${target}`)?.classList.remove('hidden');
        });
    });

    // --- Species Selector ---
    document.querySelectorAll('.species-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
            selectedSpecies = ((btn as HTMLElement).dataset.species as SpeciesFilter) || 'mix';
            document.querySelectorAll('.species-btn').forEach((b) => {
                b.classList.remove('border-2', 'border-amber-700', 'bg-amber-50', 'text-amber-950', 'font-bold');
                b.classList.add('border', 'border-neutral-200', 'bg-white/80', 'text-neutral-700', 'font-semibold');
            });
            btn.classList.add('border-2', 'border-amber-700', 'bg-amber-50', 'text-amber-950', 'font-bold');
            btn.classList.remove('border', 'border-neutral-200', 'bg-white/80', 'text-neutral-700', 'font-semibold');
        });
    });

    // --- Populate Petal Swatches ---
    const petalContainer = document.getElementById('petal-swatches');
    PETAL_SWATCHES.forEach((swatch) => {
        const btn = document.createElement('button');
        btn.className =
            'petal-swatch w-7 h-7 flex-shrink-0 rounded-full border-2 border-white shadow-sm transition-transform hover:scale-110';
        btn.style.backgroundColor = swatch.css;
        btn.title = swatch.name;
        btn.dataset.color = String(swatch.hex);
        petalContainer?.appendChild(btn);
    });

    document.querySelectorAll('.petal-swatch').forEach((btn) => {
        btn.addEventListener('click', () => {
            const raw = (btn as HTMLElement).dataset.color;
            selectedPetalColor = raw === 'auto' ? null : Number(raw);
            document.querySelectorAll('.petal-swatch').forEach((b) => {
                b.classList.remove('ring-2', 'ring-amber-700', 'ring-offset-1');
            });
            btn.classList.add('ring-2', 'ring-amber-700', 'ring-offset-1');
        });
    });

    document.getElementById('studio-plant-btn')?.addEventListener('click', () => {
        callbacks.onBloomCustom(selectedSpecies, selectedPetalColor);
    });
    document.getElementById('studio-undo-btn')?.addEventListener('click', callbacks.onUndoFlower);
    document.getElementById('studio-clear-btn')?.addEventListener('click', callbacks.onClearFlowers);

    // --- Populate Vase & Rim Swatches ---
    const vaseContainer = document.getElementById('vase-swatches');
    VASE_GLAZES.forEach((glaze) => {
        const btn = document.createElement('button');
        btn.className =
            'flex items-center gap-2 px-2.5 py-2 rounded-xl bg-white/90 border border-neutral-200 hover:border-amber-600 text-[11px] font-semibold text-neutral-800 shadow-sm transition-all';
        btn.innerHTML = `<span class="w-4 h-4 rounded-full border border-black/10 flex-shrink-0" style="background:${glaze.css}"></span><span class="truncate">${glaze.name}</span>`;
        btn.addEventListener('click', () => {
            const cfg = callbacks.getConfig();
            callbacks.onVaseChange(glaze.hex, cfg.rimColor);
        });
        vaseContainer?.appendChild(btn);
    });

    const rimContainer = document.getElementById('rim-swatches');
    RIM_FINISHES.forEach((rim) => {
        const btn = document.createElement('button');
        btn.className =
            'flex items-center gap-2 px-2.5 py-2 rounded-xl bg-white/90 border border-neutral-200 hover:border-amber-600 text-[11px] font-semibold text-neutral-800 shadow-sm transition-all';
        btn.innerHTML = `<span class="w-4 h-4 rounded-full border border-black/10 flex-shrink-0" style="background:${rim.css}"></span><span class="truncate">${rim.name}</span>`;
        btn.addEventListener('click', () => {
            const cfg = callbacks.getConfig();
            callbacks.onVaseChange(cfg.vaseColor, rim.hex);
        });
        rimContainer?.appendChild(btn);
    });

    // --- Gift Note Live Inputs ---
    const recInput = document.getElementById('gift-recipient-input') as HTMLInputElement | null;
    const noteInput = document.getElementById('gift-note-input') as HTMLTextAreaElement | null;

    const handleNoteEdit = () => {
        const cfg = callbacks.getConfig();
        const nextRec = recInput?.value.trim() || 'there';
        const nextNote = noteInput?.value.trim() || cfg.note;
        applyAutoDirection(recInput, recInput?.value || '');
        applyAutoDirection(noteInput, noteInput?.value || '');
        callbacks.onNoteChange(nextRec, nextNote);
        syncNoteDisplay();
    };

    recInput?.addEventListener('input', handleNoteEdit);
    noteInput?.addEventListener('input', handleNoteEdit);

    // --- Shared Link Mode Banner ---
    if (callbacks.isSharedMode()) {
        const badgeText = document.getElementById('badge-text');
        const remixBtn = document.getElementById('remix-btn');
        if (badgeText) badgeText.innerText = 'Custom Gift Delivery';
        if (remixBtn) {
            remixBtn.classList.remove('hidden');
            remixBtn.addEventListener('click', () => {
                window.history.replaceState({}, '', window.location.pathname);
                openStudioDrawer();
                showToast('Studio unlocked — customize & share!', '🎨');
            });
        }
        setTimeout(() => openNoteModal(), 1200);
    }

    syncNoteDisplay();
}

export function hideInstruction(): void {
    const pill = document.getElementById('instruction-pill');
    if (pill) {
        pill.style.opacity = '0';
        setTimeout(() => pill.remove(), 700);
    }
}