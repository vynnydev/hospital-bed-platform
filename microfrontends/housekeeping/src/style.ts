import css from "./index.css?inline";

/**
 * The style travels inside the JavaScript, so the queue never appears without it: both arrive or none does.
 * Added this way, it needs no exception in the content security policy.
 */
const sheet = new CSSStyleSheet();
sheet.replaceSync(css);
document.adoptedStyleSheets.push(sheet);

// In development, a new version of the style replaces the previous one.
import.meta.hot?.dispose(() => {
  document.adoptedStyleSheets = document.adoptedStyleSheets.filter((other) => other !== sheet);
});
