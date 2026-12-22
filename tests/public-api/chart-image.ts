import type { Locator, Page } from 'playwright';

/** Inspect rendered colors without depending on chart markup or SVG commands. */
export async function readChartImage(chart: Locator) {
  const screenshot = await chart.screenshot({
    animations: 'disabled',
    scale: 'css',
  });
  return readImage(chart.page(), screenshot);
}

/** Decode a PNG in the browser. */
export function readImage(page: Page, png: Buffer) {
  return page.evaluate(async encoded => {
    const response = await fetch(`data:image/png;base64,${encoded}`);
    const image = await createImageBitmap(await response.blob());
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const context = canvas.getContext('2d')!;
    context.drawImage(image, 0, 0);
    image.close();
    const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
    const pixels: number[] = [];
    for (let index = 0; index < data.length; index += 4) {
      pixels.push(
        (data[index]! << 16) | (data[index + 1]! << 8) | data[index + 2]!
      );
    }
    return { width: canvas.width, height: canvas.height, pixels };
  }, png.toString('base64'));
}

/** Whether a pixel shows `color` painted at half opacity or more over `background`. */
export function paints(pixel: number, color: number, background = 0xffffff) {
  const coverage = [16, 8, 0].flatMap(shift => {
    const painted = (color >> shift) & 0xff;
    const behind = (background >> shift) & 0xff;
    const shown = (pixel >> shift) & 0xff;
    return painted === behind ? [] : [(shown - behind) / (painted - behind)];
  });
  const least = Math.min(...coverage);
  return least >= 0.5 && Math.max(...coverage) - least <= 0.05;
}

/** The painted length of each bar in a horizontal chart, from top to bottom. */
export async function barLengths(chart: Locator, color: number) {
  const image = await readChartImage(chart.locator('svg.altertable-chart-svg'));
  const lengths: number[] = [];
  let inside = false;
  for (let y = 0; y < image.height; y++) {
    const row = image.pixels.slice(y * image.width, (y + 1) * image.width);
    const length = row.filter(pixel => paints(pixel, color)).length;
    if (length > 4) {
      if (!inside) lengths.push(0);
      lengths.push(Math.max(lengths.pop()!, length));
    }
    inside = length > 4;
  }
  return lengths;
}

/** The color covering most of the image: the surface behind the chart. */
export function backgroundOf(pixels: readonly number[]) {
  const counts = new Map<number, number>();
  for (const pixel of pixels) counts.set(pixel, (counts.get(pixel) ?? 0) + 1);
  return [...counts].reduce((most, entry) =>
    entry[1] > most[1] ? entry : most
  )[0];
}
