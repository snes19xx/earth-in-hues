import "katex/dist/katex.min.css";
import "./styles.css";
import { honeycomb } from "./plates/palette.js";

// the main page's honeycomb lattice, outline only, faint behind the text
document.body.prepend(honeycomb([], "methods-backdrop", { rows: 11 }));
