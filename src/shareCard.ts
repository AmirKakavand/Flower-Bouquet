export interface ShareCardOptions {
    captureSnapshot: () => HTMLCanvasElement;
    recipient: string;
    note: string;
    isNight: boolean;
}

const RTL_CHAR =
    /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF\u0590-\u05FF]/;

function isRtlText(value: string): boolean {
    return RTL_CHAR.test(value);
}

function drawRoundedRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number
) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
}

function wrapText(
    ctx: CanvasRenderingContext2D,
    text: string,
    leftX: number,
    y: number,
    maxWidth: number,
    lineHeight: number,
    maxLines = 4
): number {
    const rtl = isRtlText(text);
    const words = text.split(/\s+/).filter(Boolean);
    const lines: string[] = [];
    let line = '';

    for (let n = 0; n < words.length; n++) {
        const testLine = line ? `${line} ${words[n]}` : words[n];
        const metrics = ctx.measureText(testLine);
        if (metrics.width > maxWidth && line) {
            lines.push(line);
            line = words[n];
            if (lines.length >= maxLines) break;
        } else {
            line = testLine;
        }
    }

    if (line && lines.length < maxLines) {
        lines.push(line);
    } else if (lines.length === maxLines && words.length > 0 && line !== words[words.length - 1]) {
        lines[maxLines - 1] = `${lines[maxLines - 1].replace(/…$/, '')}…`;
    }

    const prevDirection = ctx.direction;
    const prevAlign = ctx.textAlign;

    if (rtl) {
        ctx.direction = 'rtl';
        ctx.textAlign = 'right';
        const rightX = leftX + maxWidth;

        for (let i = 0; i < lines.length; i++) {
            ctx.fillText(`\u2067${lines[i]}\u2069`, rightX, y + i * lineHeight, maxWidth);
        }
    } else {
        ctx.direction = 'ltr';
        ctx.textAlign = 'left';

        for (let i = 0; i < lines.length; i++) {
            ctx.fillText(`\u2066${lines[i]}\u2069`, leftX, y + i * lineHeight, maxWidth);
        }
    }

    ctx.direction = prevDirection;
    ctx.textAlign = prevAlign;

    return y + lines.length * lineHeight;
}

export async function generateSpotifyStyleCard(opts: ShareCardOptions): Promise<{
    dataUrl: string;
    blob: Blob;
}> {
    const { captureSnapshot, recipient, note, isNight } = opts;

    // Synchronously render and grab the WebGL canvas element
    const glCanvas = captureSnapshot();

    // 1080 x 1920 (9:16 Instagram Story / WhatsApp Status resolution)
    const W = 1080;
    const H = 1920;
    const cardCanvas = document.createElement('canvas');
    cardCanvas.width = W;
    cardCanvas.height = H;
    const ctx = cardCanvas.getContext('2d')!;

    // 1. Rich Aesthetic Backdrop Gradient
    const bgGrad = ctx.createLinearGradient(0, 0, W, H);
    if (isNight) {
        bgGrad.addColorStop(0, '#181526');
        bgGrad.addColorStop(0.5, '#25203B');
        bgGrad.addColorStop(1, '#141220');
    } else {
        bgGrad.addColorStop(0, '#F9F2E8');
        bgGrad.addColorStop(0.5, '#F2E5D5');
        bgGrad.addColorStop(1, '#EAD7C3');
    }
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // 2. Inner Spotify-style Framed Card Container
    const pad = 72;
    const innerX = pad;
    const innerY = 120;
    const innerW = W - pad * 2;
    const innerH = H - 240;

    ctx.save();
    ctx.shadowColor = isNight ? 'rgba(0, 0, 0, 0.55)' : 'rgba(130, 100, 75, 0.18)';
    ctx.shadowBlur = 60;
    ctx.shadowOffsetY = 24;
    drawRoundedRect(ctx, innerX, innerY, innerW, innerH, 56);
    ctx.fillStyle = isNight ? '#211D35' : '#FFFDF9';
    ctx.fill();
    ctx.restore();

    drawRoundedRect(ctx, innerX, innerY, innerW, innerH, 56);
    ctx.lineWidth = 3;
    ctx.strokeStyle = isNight ? 'rgba(255,255,255,0.12)' : 'rgba(180,150,120,0.22)';
    ctx.stroke();

    // 3. 3D Bouquet Snapshot Window
    const snapPad = 48;
    const snapX = innerX + snapPad;
    const snapY = innerY + snapPad;
    const snapW = innerW - snapPad * 2;
    const snapH = 980;

    ctx.save();
    drawRoundedRect(ctx, snapX, snapY, snapW, snapH, 40);
    ctx.clip();

    const srcAspect = glCanvas.width / glCanvas.height;
    const dstAspect = snapW / snapH;
    let sx = 0,
        sy = 0,
        sw = glCanvas.width,
        sh = glCanvas.height;

    if (srcAspect > dstAspect) {
        sw = glCanvas.height * dstAspect;
        sx = (glCanvas.width - sw) / 2;
    } else {
        sh = glCanvas.width / dstAspect;
        sy = (glCanvas.height - sh) / 2;
    }
    ctx.drawImage(glCanvas, sx, sy, sw, sh, snapX, snapY, snapW, snapH);
    ctx.restore();

    // 4. Typography & Gift Note Section
    const textX = innerX + 64;
    const contentWidth = innerW - 128;
    let cursorY = snapY + snapH + 88;

    ctx.direction = 'ltr';
    ctx.textAlign = 'left';
    ctx.font = '700 24px "Plus Jakarta Sans", "Vazirmatn", sans-serif';
    ctx.fillStyle = isNight ? '#D8B4FE' : '#9A6B42';
    ctx.fillText('✨ HANDCRAFTED 3D BOUQUET', textX, cursorY);

    cursorY += 68;

    const cleanRecipient = recipient.trim() || 'you';
    ctx.font = '700 58px "Playfair Display", "Vazirmatn", Georgia, serif';
    ctx.fillStyle = isNight ? '#F3E8FF' : '#26221E';

    if (isRtlText(cleanRecipient)) {
        // Match main app title: draw "For " LTR on the left, then isolate the RTL name right after it
        const prefix = 'For ';
        ctx.direction = 'ltr';
        ctx.textAlign = 'left';
        ctx.fillText(prefix, textX, cursorY, contentWidth);

        const prefixWidth = ctx.measureText(prefix).width;
        const nameMaxWidth = Math.max(80, contentWidth - prefixWidth);
        ctx.direction = 'rtl';
        ctx.textAlign = 'left';
        ctx.fillText(
            `\u2067${cleanRecipient}\u2069`,
            textX + prefixWidth + 8,
            cursorY,
            nameMaxWidth
        );
    } else {
        ctx.direction = 'ltr';
        ctx.textAlign = 'left';
        ctx.fillText(`For ${cleanRecipient}`, textX, cursorY, contentWidth);
    }

    cursorY += 64;

    const trimmedNote = note.trim();
    const noteIsRtl = isRtlText(trimmedNote);
    ctx.font = noteIsRtl
        ? '400 36px "Vazirmatn", "Plus Jakarta Sans", sans-serif'
        : 'italic 400 34px "Plus Jakarta Sans", "Vazirmatn", sans-serif';
    ctx.fillStyle = isNight ? '#CBD5E1' : '#574F47';

    const formattedNote = noteIsRtl
        ? `«${trimmedNote}»`
        : `"${trimmedNote}"`;
    wrapText(ctx, formattedNote, textX, cursorY, contentWidth, 52, 4);

    // 5. Bottom Branding Bar
    const footerY = innerY + innerH - 64;
    ctx.direction = 'ltr';
    ctx.textAlign = 'left';

    ctx.beginPath();
    ctx.moveTo(textX, footerY - 46);
    ctx.lineTo(innerX + innerW - 64, footerY - 46);
    ctx.strokeStyle = isNight ? 'rgba(255,255,255,0.1)' : 'rgba(180,150,120,0.2)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.font = '700 28px "Playfair Display", Georgia, serif';
    ctx.fillStyle = isNight ? '#F3E8FF' : '#2D2D2D';
    ctx.fillText('Pocket Bouquet', textX, footerY);

    ctx.font = '500 24px "Plus Jakarta Sans", sans-serif';
    ctx.fillStyle = isNight ? '#A78BFA' : '#8C6239';
    const domainText = 'flower-booouquet.vercel.app';
    const domainW = ctx.measureText(domainText).width;
    ctx.fillText(domainText, innerX + innerW - 64 - domainW, footerY);

    const dataUrl = cardCanvas.toDataURL('image/png');
    const blob = await new Promise<Blob>((resolve) =>
        cardCanvas.toBlob((b) => resolve(b!), 'image/png')
    );

    return { dataUrl, blob };
}