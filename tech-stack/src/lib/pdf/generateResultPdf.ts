import type { VariationItem } from "@/config/experiments";
import type { VoteTallies } from "@/lib/types";

interface PdfReportInput {
  slug: string;
  title: string;
  prompt?: string;
  dateLabel: string;
  variations: VariationItem[];
  tallies: VoteTallies;
}

function wrapLines(
  text: string,
  font: { widthOfTextAtSize: (t: string, s: number) => number },
  fontSize: number,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.replace(/\s+/g, " ").trim().split(" ");
  const lines: string[] = [];
  let current = "";

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length >= maxLines) break;
    }
  }

  if (current && lines.length < maxLines) {
    lines.push(current);
  }

  if (lines.length === maxLines && words.length > 0) {
    const last = lines[maxLines - 1];
    if (font.widthOfTextAtSize(`${last}...`, fontSize) <= maxWidth && lines.join(" ").length < text.length) {
      lines[maxLines - 1] = `${last}...`;
    }
  }

  return lines;
}

function hexToRgb(hex?: string): [number, number, number] {
  if (!hex) return [0.95, 0.94, 0.92];
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return [0.95, 0.94, 0.92];
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  return [r, g, b];
}

async function downscaleImageToJpegBytes(src: string): Promise<Uint8Array | null> {
  try {
    const img = new Image();
    img.crossOrigin = "anonymous";
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error("Image load failed"));
      img.src = src;
    });

    const maxW = 520;
    const scale = img.width > maxW ? maxW / img.width : 1;
    const w = Math.round(img.width * scale);
    const h = Math.round(img.height * scale);

    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), "image/jpeg", 0.72)
    );
    if (!blob) return null;
    return new Uint8Array(await blob.arrayBuffer());
  } catch {
    return null;
  }
}

/**
 * Generates an ultra-lightweight single-page vector PDF (typically 10-50 KB)
 * containing: Title + Side-by-side variations + Vertical bar graph + Vote counts + Winner verdict.
 * Strictly excludes participant names and personal branding.
 */
export async function downloadSinglePageResultPdf(
  input: PdfReportInput
): Promise<{ sizeKb: number }> {
  const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib");

  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([595.28, 841.89]); // A4 portrait
  const { width, height } = page.getSize();

  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const ink = rgb(0.08, 0.08, 0.075);
  const muted = rgb(0.43, 0.43, 0.41);
  const border = rgb(0.9, 0.89, 0.87);
  const surface = rgb(1, 1, 1);
  const canvasBg = rgb(0.98, 0.976, 0.965);
  const accent = rgb(1, 0.353, 0.122); // #FF5A1F
  const barSecondary = rgb(0.36, 0.35, 0.33);

  // Warm off-white background
  page.drawRectangle({ x: 0, y: 0, width, height, color: canvasBg });

  const margin = 42;
  const contentWidth = width - margin * 2;
  let y = height - 48;

  // Date & label
  page.drawText(`HUMAN PREFERENCE REPORT  •  ${input.dateLabel.toUpperCase()}`, {
    x: margin,
    y,
    size: 9,
    font: fontBold,
    color: accent,
  });
  y -= 24;

  // Title
  const titleLines = wrapLines(input.title, fontBold, 20, contentWidth, 2);
  for (const line of titleLines) {
    page.drawText(line, { x: margin, y, size: 20, font: fontBold, color: ink });
    y -= 24;
  }

  // Optional Prompt
  if (input.prompt) {
    const promptLines = wrapLines(input.prompt, fontRegular, 11, contentWidth, 2);
    for (const line of promptLines) {
      page.drawText(line, { x: margin, y, size: 11, font: fontRegular, color: muted });
      y -= 16;
    }
  }

  y -= 10;

  // Compute winner
  const count = input.variations.length;
  const sorted = [...input.variations].sort(
    (a, b) => (input.tallies[b.id] ?? 0) - (input.tallies[a.id] ?? 0)
  );
  const topVotes = input.tallies[sorted[0].id] ?? 0;
  const winners = sorted.filter((v) => (input.tallies[v.id] ?? 0) === topVotes);
  const winnerText =
    input.tallies.total === 0
      ? "No votes recorded yet"
      : winners.length > 1
        ? `Result: Tie between ${winners.map((w) => w.label).join(" & ")} (${topVotes} votes each)`
        : `Winner: ${winners[0].label} with ${topVotes} of ${input.tallies.total} votes (${Math.round((topVotes / input.tallies.total) * 100)}%)`;

  // Winner Verdict Banner
  page.drawRectangle({
    x: margin,
    y: y - 34,
    width: contentWidth,
    height: 36,
    color: rgb(1, 0.95, 0.925),
    borderColor: accent,
    borderWidth: 1,
  });
  page.drawText(winnerText, {
    x: margin + 14,
    y: y - 20,
    size: 11.5,
    font: fontBold,
    color: ink,
  });

  y -= 56;

  // Side-by-side variations section
  page.drawText("COMPARED VARIATIONS", {
    x: margin,
    y,
    size: 9,
    font: fontBold,
    color: muted,
  });
  y -= 12;

  const gap = 12;
  const cardWidth = (contentWidth - gap * (count - 1)) / count;
  const cardHeight = 195;

  for (let i = 0; i < count; i++) {
    const v = input.variations[i];
    const x = margin + i * (cardWidth + gap);
    const cardBottom = y - cardHeight;
    const isWinner =
      input.tallies.total > 0 && winners.some((w) => w.id === v.id);

    page.drawRectangle({
      x,
      y: cardBottom,
      width: cardWidth,
      height: cardHeight,
      color: surface,
      borderColor: isWinner ? accent : border,
      borderWidth: isWinner ? 1.5 : 1,
    });

    // Label header
    page.drawText(v.label.toUpperCase(), {
      x: x + 12,
      y: y - 20,
      size: 9,
      font: fontBold,
      color: isWinner ? accent : muted,
    });

    let innerY = y - 38;
    const innerW = cardWidth - 24;

    if (v.kind === "color" && v.colorHex) {
      const [r, g, b] = hexToRgb(v.colorHex);
      page.drawRectangle({
        x: x + 12,
        y: innerY - 56,
        width: innerW,
        height: 56,
        color: rgb(r, g, b),
        borderColor: border,
        borderWidth: 0.75,
      });
      innerY -= 74;
      page.drawText(`${v.colorName ?? ""} (${v.colorHex})`, {
        x: x + 12,
        y: innerY,
        size: 10,
        font: fontBold,
        color: ink,
      });
      innerY -= 16;
    } else if (v.kind === "image" && v.imageSrc) {
      const jpgBytes = await downscaleImageToJpegBytes(v.imageSrc);
      if (jpgBytes) {
        const embedded = await pdfDoc.embedJpg(jpgBytes);
        const maxImgH = 110;
        const dims = embedded.scaleToFit(innerW, maxImgH);
        page.drawImage(embedded, {
          x: x + 12 + (innerW - dims.width) / 2,
          y: innerY - dims.height,
          width: dims.width,
          height: dims.height,
        });
        innerY -= dims.height + 12;
      }
    }

    if (v.headline) {
      const hLines = wrapLines(v.headline, fontBold, 11, innerW, 3);
      for (const hl of hLines) {
        page.drawText(hl, { x: x + 12, y: innerY, size: 11, font: fontBold, color: ink });
        innerY -= 14;
      }
      innerY -= 4;
    }

    if (v.textContent) {
      const tLines = wrapLines(v.textContent, fontRegular, 9.5, innerW, 6);
      for (const tl of tLines) {
        page.drawText(tl, { x: x + 12, y: innerY, size: 9.5, font: fontRegular, color: muted });
        innerY -= 13;
      }
    }
  }

  y -= cardHeight + 30;

  // Vertical Bar Graph Section
  page.drawText("RESULTS BREAKDOWN", {
    x: margin,
    y,
    size: 9,
    font: fontBold,
    color: muted,
  });
  page.drawText(`Total votes: ${input.tallies.total}`, {
    x: margin + contentWidth - 95,
    y,
    size: 9.5,
    font: fontBold,
    color: ink,
  });
  y -= 14;

  const graphHeight = 230;
  const graphBottom = y - graphHeight;

  page.drawRectangle({
    x: margin,
    y: graphBottom,
    width: contentWidth,
    height: graphHeight,
    color: surface,
    borderColor: border,
    borderWidth: 1,
  });

  const baselineY = graphBottom + 44;
  const maxBarH = 135;

  // Baseline axis
  page.drawLine({
    start: { x: margin + 28, y: baselineY },
    end: { x: margin + contentWidth - 28, y: baselineY },
    thickness: 1,
    color: border,
  });

  const maxCount = Math.max(
    1,
    ...input.variations.map((v) => input.tallies[v.id] ?? 0)
  );
  const slotWidth = (contentWidth - 56) / count;
  const barWidth = Math.min(72, slotWidth * 0.48);

  for (let i = 0; i < count; i++) {
    const v = input.variations[i];
    const votes = input.tallies[v.id] ?? 0;
    const pct =
      input.tallies.total > 0
        ? Math.round((votes / input.tallies.total) * 100)
        : 0;
    const barH = Math.max(4, (votes / maxCount) * maxBarH);
    const barX = margin + 28 + i * slotWidth + (slotWidth - barWidth) / 2;
    const isWinner =
      input.tallies.total > 0 && winners.some((w) => w.id === v.id);

    page.drawRectangle({
      x: barX,
      y: baselineY,
      width: barWidth,
      height: barH,
      color: isWinner ? accent : barSecondary,
    });

    const statLabel = `${votes} (${pct}%)`;
    const statW = fontBold.widthOfTextAtSize(statLabel, 10);
    page.drawText(statLabel, {
      x: barX + (barWidth - statW) / 2,
      y: baselineY + barH + 8,
      size: 10,
      font: fontBold,
      color: ink,
    });

    const nameW = fontBold.widthOfTextAtSize(v.label, 10);
    page.drawText(v.label, {
      x: barX + (barWidth - nameW) / 2,
      y: baselineY - 18,
      size: 10,
      font: fontBold,
      color: muted,
    });
  }

  const pdfBytes = await pdfDoc.save();
  const blob = new Blob([new Uint8Array(pdfBytes)], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);

  const link = document.createElement("a");
  link.href = url;
  link.download = `${input.slug}-result.pdf`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);

  return { sizeKb: Math.max(1, Math.round(pdfBytes.byteLength / 1024)) };
}

