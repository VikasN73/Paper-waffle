import { PDFDocument } from 'pdf-lib';
export async function toPdf(images, title) {
  const doc = await PDFDocument.create(); doc.setTitle(title);
  for (const b of images) {
    const im = await doc.embedJpg(b), w = 595, h = w * im.height / im.width;
    doc.addPage([w, h]).drawImage(im, { x: 0, y: 0, width: w, height: h });
  }
  return Buffer.from(await doc.save());
}
