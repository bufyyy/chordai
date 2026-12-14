/**
 * Share links and PDF export for chord progressions.
 */

/**
 * Generate shareable URL with encoded progression
 */
export function generateShareUrl(progression) {
  try {
    const metadata = progression.metadata || {};
    const data = {
      c: progression.chords,
      d: progression.durations,
      g: metadata.genre,
      o: metadata.octave,
    };

    // base64 may contain "+" and "/", which a query string would mangle.
    const encoded = encodeURIComponent(btoa(JSON.stringify(data)));
    const baseUrl = window.location.origin;
    return `${baseUrl}?p=${encoded}`;
  } catch (error) {
    console.error('Error generating share URL:', error);
    return null;
  }
}

/**
 * Decode progression from URL
 */
export function decodeProgressionFromUrl() {
  try {
    const params = new URLSearchParams(window.location.search);
    const encoded = params.get('p');

    if (!encoded) return null;

    const decoded = JSON.parse(atob(encoded));
    return {
      chords: decoded.c,
      durations: decoded.d,
      metadata: {
        genre: decoded.g,
        octave: decoded.o,
        source: 'shared_url',
        timestamp: new Date().toISOString(),
      },
    };
  } catch (error) {
    console.error('Error decoding progression from URL:', error);
    return null;
  }
}

/**
 * Copy share URL to clipboard
 */
export async function copyShareUrl(progression) {
  const url = generateShareUrl(progression);
  if (!url) throw new Error('Failed to generate share URL');
  await navigator.clipboard.writeText(url);
  return url;
}

/**
 * Export progression as PDF. jsPDF is loaded on first use, not with the app.
 */
export async function exportAsPdf(progression) {
  const { jsPDF } = await import('jspdf');
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');

  // A4 size at 300 DPI
  const width = 2480;
  const height = 3508;
  canvas.width = width;
  canvas.height = height;

  // White background for printing
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);

  // Title
  ctx.fillStyle = '#1a202c';
  ctx.font = 'bold 96px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Chord Progression', width / 2, 200);

  // Chords (large format for readability)
  const chords = progression.chords;
  const chordSpacing = 180;
  const startY = 500;

  chords.forEach((chord, idx) => {
    const y = startY + idx * chordSpacing;

    // Number
    ctx.fillStyle = '#718096';
    ctx.font = 'bold 60px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`${idx + 1}.`, width / 2 - 300, y);

    // Chord
    ctx.fillStyle = '#2d3748';
    ctx.font = 'bold 72px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(chord, width / 2 - 200, y);

    // Roman numeral
    if (progression.romanNumerals && progression.romanNumerals[idx]) {
      ctx.fillStyle = '#a0aec0';
      ctx.font = '48px sans-serif';
      ctx.fillText(`(${progression.romanNumerals[idx]})`, width / 2 + 200, y);
    }
  });

  // Metadata section
  const metadata = progression.metadata || {};
  const metaY = startY + chords.length * chordSpacing + 200;

  ctx.fillStyle = '#4a5568';
  ctx.font = '48px sans-serif';
  ctx.textAlign = 'left';

  const metaX = width / 2 - 400;
  let currentY = metaY;

  if (metadata.genre) {
    ctx.fillText(`Genre: ${metadata.genre}`, metaX, currentY);
    currentY += 80;
  }

  if (metadata.key) {
    ctx.fillText(`Key: ${metadata.key}`, metaX, currentY);
  }

  // Footer
  ctx.fillStyle = '#a0aec0';
  ctx.font = '40px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Generated with ChordAI', width / 2, height - 200);
  ctx.fillText('https://chordai.vercel.app', width / 2, height - 120);

  // Export as real PDF
  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'pt',
    format: 'a4',
  });

  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const margin = 24;
  const contentWidth = pageWidth - margin * 2;
  const contentHeight = pageHeight - margin * 2;

  const scale = Math.min(contentWidth / width, contentHeight / height);
  const renderWidth = width * scale;
  const renderHeight = height * scale;
  const x = (pageWidth - renderWidth) / 2;
  const y = (pageHeight - renderHeight) / 2;

  const imageData = canvas.toDataURL('image/png');
  pdf.addImage(imageData, 'PNG', x, y, renderWidth, renderHeight, undefined, 'FAST');
  pdf.save(`chordai-progression-${Date.now()}.pdf`);
}
