import type { Page } from "@playwright/test";

/** WCAG AA: 4.5 for text, and 3 for large text. */
export async function lowContrast(page: Page, place: string) {
  return page.locator(place).evaluate((main) => {
    const context = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
    if (!context) throw new Error("No canvas");
    const paint = (colours: string[]) => {
      for (const colour of colours) {
        context.fillStyle = colour;
        context.fillRect(0, 0, 1, 1);
      }
      return [...context.getImageData(0, 0, 1, 1).data.slice(0, 3)];
    };
    const light = (rgb: number[]) => {
      const [r = 0, g = 0, b = 0] = rgb.map((value) => {
        const part = value / 255;
        return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const problems: string[] = [];
    let checked = 0;
    for (const element of main.querySelectorAll<HTMLElement>("*")) {
      const text = [...element.childNodes].filter(({ nodeType }) => nodeType === Node.TEXT_NODE);
      const words = text.map((node) => node.textContent?.trim()).join("");
      if (!words || !element.checkVisibility() || element.closest("[aria-disabled=true], .sr-only")) continue;
      const layers: string[] = [];
      for (let node: Element | null = element; node; node = node.parentElement) {
        layers.unshift(getComputedStyle(node).backgroundColor);
      }
      const { color, fontSize } = getComputedStyle(element);
      const pair = [light(paint(layers)), light(paint([...layers, color]))].sort((a, b) => b - a);
      const ratio = ((pair[0] ?? 0) + 0.05) / ((pair[1] ?? 0) + 0.05);
      checked += 1;
      if (ratio < (Number.parseFloat(fontSize) >= 24 ? 3 : 4.5)) problems.push(`${ratio.toFixed(2)} ${words}`);
    }
    return { checked, problems };
  });
}
