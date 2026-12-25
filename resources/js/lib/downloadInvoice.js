import { toPng } from 'html-to-image';
import { jsPDF } from 'jspdf';

function sanitizeFilename(name) {
    return (name || 'invoice').toString().trim().replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/^-+|-+$/g, '') || 'invoice';
}

async function capturePngDataUrl(element) {
    if (typeof document !== 'undefined' && document.fonts?.ready) {
        try {
            await document.fonts.ready;
        } catch {
            // Continue even if fonts API rejects.
        }
    }

    const baseOptions = {
        cacheBust: true,
        pixelRatio: 2,
        backgroundColor: '#ffffff',
        width: element.scrollWidth || element.offsetWidth,
        height: element.scrollHeight || element.offsetHeight,
        style: {
            transform: 'none',
            transformOrigin: 'top left',
            margin: '0',
        },
    };

    try {
        return await toPng(element, baseOptions);
    } catch {
        return await toPng(element, { ...baseOptions, skipFonts: true });
    }
}

function loadImage(dataUrl) {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = reject;
        img.src = dataUrl;
    });
}

export async function downloadElementAsPng(element, filename = 'invoice') {
    if (!element) {
        return;
    }

    const dataUrl = await capturePngDataUrl(element);
    const link = document.createElement('a');
    link.download = `${sanitizeFilename(filename)}.png`;
    link.href = dataUrl;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
}

export async function downloadElementAsPdf(element, filename = 'invoice', layout = 'a4') {
    if (!element) {
        return;
    }

    const dataUrl = await capturePngDataUrl(element);
    const img = await loadImage(dataUrl);
    const imgW = img.naturalWidth || img.width || 1;
    const imgH = img.naturalHeight || img.height || 1;
    const safeName = sanitizeFilename(filename);

    if (layout === 'thermal_58' || layout === 'thermal_80') {
        const rollMm = layout === 'thermal_58' ? 58 : 80;
        const heightMm = Math.max(60, (imgH / imgW) * rollMm + 4);
        const pdf = new jsPDF({
            orientation: 'portrait',
            unit: 'mm',
            format: [rollMm, heightMm],
        });
        pdf.addImage(dataUrl, 'PNG', 0, 2, rollMm, (imgH / imgW) * rollMm, undefined, 'FAST');
        pdf.save(`${safeName}.pdf`);
        return;
    }

    const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4',
    });

    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();
    const margin = 6;
    const printableWidth = pageWidth - margin * 2;
    const printableHeight = pageHeight - margin * 2;
    const renderedHeight = (imgH / imgW) * printableWidth;

    let heightLeft = renderedHeight;
    let position = margin;

    pdf.addImage(dataUrl, 'PNG', margin, position, printableWidth, renderedHeight, undefined, 'FAST');
    heightLeft -= printableHeight;

    while (heightLeft > 1) {
        position = margin - (renderedHeight - heightLeft);
        pdf.addPage();
        pdf.addImage(dataUrl, 'PNG', margin, position, printableWidth, renderedHeight, undefined, 'FAST');
        heightLeft -= printableHeight;
    }

    pdf.save(`${safeName}.pdf`);
}
