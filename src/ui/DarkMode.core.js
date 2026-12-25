// Dark Mode for DSM: theme switch, chart colors and the taskbar tray menu.
// Loaded by DarkMode.js (see there why the code lives in a separate file).
//
// The stylesheet (style.css next to this file) is generated on the NAS and
// holds all dark rules in one "@media (prefers-color-scheme: dark)" block, so
// the login page and the desktop follow the operating system without any
// script. This file adds the per-user choice (automatic, light, dark) by
// rewriting the condition of that block, themes ECharts charts (they paint on
// a canvas, which CSS cannot reach), marks package icons that need a light
// plate and keeps the stylesheet up to date when DSM or packages change their
// stylesheets.
Ext.namespace("SYNO.SDS.DarkMode");

// Runs once per page: a second start of the app loads this file again, and
// redefining the objects would replace the running theme state. When the package
// was updated or restarted, DSM has destroyed the old tray and starts the app
// again in the open desktop: the (new) code then takes over from the old one.
if (!SYNO.SDS.DarkMode.start || (SYNO.SDS.DarkMode.tray && SYNO.SDS.DarkMode.tray.isDestroyed)) (function () {
  SYNO.SDS.DarkMode.tray = null;

  SYNO.SDS.DarkMode.APP = "SYNO.SDS.DarkMode.Instance";
  // The page of a single app, such as Synology Drive (see web/standalone.js).
  SYNO.SDS.DarkMode.STANDALONE = !!_S("standalone");
  // The package folder in the DSM web root ("webman/3rdparty/<package>/"), from
  // DSM's own app configuration: the package name differs between the GitHub
  // and the SynoCommunity package.
  SYNO.SDS.DarkMode.BASE = (function () {
    const entry = SYNO.SDS.Config.FnMap["SYNO.SDS.DarkMode.Instance"];
    const url = entry && entry.config && entry.config.jsBaseURL;
    return url ? url.replace(/\/?$/, "/") : "webman/3rdparty/DarkMode/";
  })();
  SYNO.SDS.DarkMode.AUTO_MEDIA = "(prefers-color-scheme: dark)";

  // --------------------------------------------------------------------------
  // Color palette (same transform as src/lib/darkgen.py, kept in sync by hand)
  // --------------------------------------------------------------------------

  SYNO.SDS.DarkMode.Palette = (function () {
    const NEUTRAL_CHROMA = 0.045, SURFACE_L = 0.235, SURFACE_SPAN = 0.48;
    const TEXT_L = 0.93, TEXT_SPAN = 0.40, BORDER_L = 0.355, BORDER_SPAN = 0.45;
    const ACCENT_TEXT_MIN_L = 0.80, INVISIBLE_BORDER_L = 0.97, TINT_MAX_ALPHA = 0.3;

    const lin = c => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
    const unlin = c => (c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055);

    function toOklch(r, g, b) {
      r = lin(r / 255); g = lin(g / 255); b = lin(b / 255);
      const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
      const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
      const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
      const L = 0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s;
      const A = 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s;
      const B = 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s;
      return [L, Math.hypot(A, B), Math.atan2(B, A)];
    }

    function toLinear(L, C, h) {
      const A = C * Math.cos(h), B = C * Math.sin(h);
      const l = Math.pow(L + 0.3963377774 * A + 0.2158037573 * B, 3);
      const m = Math.pow(L - 0.1055613458 * A - 0.0638541728 * B, 3);
      const s = Math.pow(L - 0.0894841775 * A - 1.2914855480 * B, 3);
      return [
        4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
        -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
        -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s
      ];
    }

    function fromOklch(L, C, h) {
      L = Math.min(1, Math.max(0, L));
      const inGamut = v => v.every(x => x >= -1e-4 && x <= 1 + 1e-4);
      let rgb = toLinear(L, C, h);
      if (!inGamut(rgb)) {
        let lo = 0, hi = C;
        for (let i = 0; i < 20; i++) {
          const mid = (lo + hi) / 2;
          if (inGamut(toLinear(L, mid, h))) lo = mid; else hi = mid;
        }
        rgb = toLinear(L, lo, h);
      }
      return rgb.map(v => Math.round(Math.min(1, Math.max(0, unlin(Math.min(1, Math.max(0, v))))) * 255));
    }

    const roles = {
      bg(L, C) {
        if (C < NEUTRAL_CHROMA || L > 0.9) {
          return L >= 0.5 ? [SURFACE_L + (1 - L) * SURFACE_SPAN, Math.min(C, 0.03) * 0.6] : [Math.max(L, 0.16), C];
        }
        if (L > 0.8) return [SURFACE_L + (1 - L) * SURFACE_SPAN + 0.04, Math.min(C, 0.06)];
        return [Math.min(L, 0.68), C];
      },
      text(L, C) {
        if (C < NEUTRAL_CHROMA) return L > 0.9 ? [L, C] : [Math.min(TEXT_L, 1 - L * TEXT_SPAN), C * 0.5];
        return [Math.max(L, ACCENT_TEXT_MIN_L), C];
      },
      border(L, C) {
        if (C < NEUTRAL_CHROMA) {
          if (L >= INVISIBLE_BORDER_L) return roles.bg(L, C);
          return L >= 0.5 ? [BORDER_L + (1 - L) * BORDER_SPAN * 0.5, Math.min(C, 0.02)] : [Math.max(0.45, 1 - L * 0.9), C * 0.5];
        }
        return [Math.max(L, 0.55), C];
      }
    };

    let probe = null;
    function parse(value) {
      if (typeof value !== "string" || !value || /gradient|url\(/i.test(value)) return null;
      const hex = value.trim().match(/^#([0-9a-f]{3,8})$/i);
      if (hex && [3, 4, 6, 8].indexOf(hex[1].length) >= 0) {
        const h = hex[1].length < 6 ? hex[1].replace(/./g, c => c + c) : hex[1];
        return [0, 2, 4].map(i => parseInt(h.substr(i, 2), 16)).concat([h.length === 8 ? parseInt(h.substr(6, 2), 16) / 255 : 1]);
      }
      const rgb = value.trim().match(/^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:[\s,/]+([\d.]+%?))?\s*\)$/i);
      if (rgb) {
        const a = rgb[4] === undefined ? 1 : rgb[4].endsWith("%") ? parseFloat(rgb[4]) / 100 : parseFloat(rgb[4]);
        return [+rgb[1], +rgb[2], +rgb[3], a];
      }
      // Let the browser parse every CSS color syntax.
      probe = probe || document.createElement("span");
      probe.style.color = "";
      probe.style.color = value;
      if (!probe.style.color) return null;
      document.body.appendChild(probe);
      const m = getComputedStyle(probe).color.match(/rgba?\(([^)]+)\)/);
      probe.remove();
      if (!m) return null;
      const p = m[1].split(/[\s,/]+/).filter(Boolean).map(Number);
      return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1];
    }

    const format = (rgb, a) => (a >= 0.999 ? "#" + rgb.map(v => v.toString(16).padStart(2, "0")).join("")
      : "rgba(" + rgb.join(",") + "," + Math.round(a * 1000) / 1000 + ")");

    const cache = {};
    function transform(value, role) {
      const key = role + "|" + value;
      if (key in cache) return cache[key];
      const c = parse(value);
      let out = value;
      if (c && c[3] > 0 && role === "shadow") {
        // Light emboss shadows look like glow on dark backgrounds.
        out = toOklch(c[0], c[1], c[2])[0] > 0.6 ? format([0, 0, 0], c[3] * 0.5)
          : format([c[0], c[1], c[2]].map(Math.round), Math.min(1, c[3] * 1.6));
      } else if (c && c[3] > 0) {
        const lch = toOklch(c[0], c[1], c[2]);
        if (role === "cover" && c[3] <= TINT_MAX_ALPHA && lch[0] < 0.5) {
          cache[key] = value;  // see is_cover_rule() in darkgen.py
          return value;
        }
        if (role === "cover") return transform(value, "bg");
        if (role === "bg" && c[3] <= TINT_MAX_ALPHA && lch[1] < NEUTRAL_CHROMA && lch[0] < 0.5) {
          // Faint dark tints shade white surfaces; on dark ones they lighten.
          out = format([255, 255, 255], c[3]);
          cache[key] = out;
          return out;
        }
        const next = roles[role](lch[0], lch[1]);
        out = format(fromOklch(next[0], next[1], lch[2]), c[3]);
      }
      cache[key] = out;
      return out;
    }

    // Grey buttons: see button_color() in darkgen.py.
    function button(value, role) {
      const c = role === "bg" || role === "border" ? parse(value) : null;
      if (!c || c[3] >= 0.999 || (c[3] <= 0 && role === "bg")) return null;
      const lch = toOklch(c[0], c[1], c[2]);
      if (lch[1] >= NEUTRAL_CHROMA || lch[0] < 0.5 || lch[0] >= (role === "bg" || c[3] <= 0 ? 0.95 : 0.8)) return null;
      if (c[3] <= 0) return "var(--dsm-dark-button-border-rest,rgba(" + c.slice(0, 3).join(",") + ",0))";
      const factor = Math.round(c[3] / 0.4 * (role === "border" ? 2.5 : 1) * 1000) / 1000;
      const veil = "rgba(198,212,224,calc(var(--dsm-dark-button,0.12)*" + factor + "))";
      return "var(--dsm-dark-button-" + (role === "border" ? "border" : c[3] >= 0.8 ? "split" : "fill") + "," + veil + ")";
    }

    return { transform: transform, button: button };
  })();

  // --------------------------------------------------------------------------
  // Charts: ECharts draws on a canvas, so its options get the dark palette.
  // --------------------------------------------------------------------------

  // Hooks into the page (chart libraries, observers) stay with the object that
  // made them, also when this file runs again: "x = x || ...".
  SYNO.SDS.DarkMode.Charts = SYNO.SDS.DarkMode.Charts || (function () {
    const P = SYNO.SDS.DarkMode.Palette;
    const ORIGINAL = "__dsmDarkOriginal";
    const TEXT_KEYS = /^(textStyle|axisLabel|label|title|subtextStyle|legend|nameTextStyle|axisPointer)$/;
    const BORDER_KEYS = /^(axisLine|splitLine|axisTick|minorSplitLine|lineStyle)$/;
    const DEFAULT_TEXT = "#333";  // ECharts 4 text and axis label color
    let dark = false;

    // Colors ECharts derives itself (axis labels take the axis line color,
    // other text the theme color) are made explicit: dark mode can then set
    // them, and null hands them back to ECharts in light mode.
    function withDefaults(key, value) {
      const axis = a => (a && typeof a === "object" ? Object.assign({}, a, {
        axisLabel: Object.assign({ color: null }, a.axisLabel),
        nameTextStyle: Object.assign({ color: null }, a.nameTextStyle)
      }) : a);
      if (key === "xAxis" || key === "yAxis") return Array.isArray(value) ? value.map(axis) : axis(value);
      if (key === "textStyle") return Object.assign({ color: null }, value);
      return value;
    }

    function explicit(option) {
      const out = Object.assign({}, option);
      for (const key of ["xAxis", "yAxis", "textStyle"]) {
        if (key in out) out[key] = withDefaults(key, out[key]);
      }
      return out;
    }

    function roleFor(key, path) {
      if (!/color$/i.test(key)) return null;
      if (key === "backgroundColor") return "bg";
      if (key === "borderColor" || key === "shadowColor") return "border";
      if (path.some(p => TEXT_KEYS.test(p))) return "text";
      if (path.some(p => BORDER_KEYS.test(p))) return "border";
      return null;  // e.g. the top level series palette
    }

    // Returns a copy of an option object with dark colors. Series and data
    // colors stay: they carry meaning and work on dark backgrounds.
    function darken(value, path, key) {
      if (path[0] === "series") return value;
      if (Array.isArray(value)) return value.map(v => darken(v, path, key));
      if (typeof value === "string") {
        const role = roleFor(key || "", path);
        return role ? P.transform(value, role) : value;
      }
      if (value === null && roleFor(key || "", path) === "text") return P.transform(DEFAULT_TEXT, "text");
      if (!value || typeof value !== "object") return value;
      const out = {};
      for (const k of Object.keys(value)) out[k] = darken(value[k], path.concat(k), k);
      return out;
    }

    // Colors the chart itself set (or got from DSM) before it was darkened, so
    // switching back to light restores them.
    function remember(chart, option) {
      const keep = chart[ORIGINAL] || (chart[ORIGINAL] = {});
      for (const key of ["backgroundColor", "grid", "xAxis", "yAxis", "textStyle", "legend", "title", "tooltip"]) {
        if (option && key in option) keep[key] = withDefaults(key, option[key]);
      }
    }

    function patch(chart) {
      if (!chart || chart.__dsmDarkPatched) return;
      chart.__dsmDarkPatched = true;
      const setOption = chart.setOption;
      chart.setOption = function (option) {
        remember(chart, option);
        const args = Array.prototype.slice.call(arguments);
        if (dark && option && typeof option === "object") args[0] = darken(explicit(option), [], "");
        return setOption.apply(chart, args);
      };
      if (!chart[ORIGINAL]) {
        const current = chart.getOption && chart.getOption();
        if (current) remember(chart, current);
      }
      // General text color as well, even when the chart never set textStyle.
      if (chart[ORIGINAL] && !chart[ORIGINAL].textStyle) chart[ORIGINAL].textStyle = { color: null };
      apply(chart);
    }

    function apply(chart) {
      const original = chart[ORIGINAL];
      if (!original || chart.isDisposed && chart.isDisposed()) return;
      chart.setOption(original);  // goes through the patched setOption
    }

    function each(fn) {
      if (!window.echarts) return;
      document.querySelectorAll("[_echarts_instance_]").forEach(el => {
        const chart = echarts.getInstanceByDom(el);
        if (chart) fn(chart);
      });
    }

    function hookInit() {
      if (!window.echarts || echarts.__dsmDarkHooked) return;
      echarts.__dsmDarkHooked = true;
      const init = echarts.init;
      echarts.init = function () {
        const chart = init.apply(this, arguments);
        patch(chart);
        return chart;
      };
    }

    // DSM 6 draws its charts with Flotr and passes the grid colors with every
    // draw call; live charts redraw every few seconds.
    const FLOTR_GRID = { backgroundColor: "bg", color: "border", tickColor: "border" };

    function darkFlotr(options) {
      if (!options || typeof options !== "object" || !options.grid) return options;
      const grid = Object.assign({}, options.grid);
      for (const key of Object.keys(FLOTR_GRID)) {
        if (typeof grid[key] === "string") grid[key] = P.transform(grid[key], FLOTR_GRID[key]);
      }
      return Object.assign({}, options, { grid: grid });
    }

    // Log Center brings its own copy of Flotr under another name.
    const FLOTR_NAMES = ["Flotr", "LogCenterFlotr"];

    function hookFlotrObject(flotr) {
      if (!flotr || typeof flotr.draw !== "function" || flotr.__dsmDarkHooked) return;
      flotr.__dsmDarkHooked = true;
      const draw = flotr.draw;
      flotr.draw = function () {
        const args = Array.prototype.slice.call(arguments);
        if (dark) args[2] = darkFlotr(args[2]);
        return draw.apply(this, args);
      };
    }

    function hookFlotr() {
      for (const name of FLOTR_NAMES) hookFlotrObject(window[name]);
    }

    // Apps define their Flotr copy when DSM loads them, not always through a
    // script element. Watch the global names, so each copy is hooked before
    // its first use.
    for (const name of FLOTR_NAMES) {
      if (name in window) continue;
      let value;
      Object.defineProperty(window, name, {
        configurable: true,
        get() {
          hookFlotrObject(value);
          return value;
        },
        set(next) {
          value = next;
        }
      });
    }

    // DSM loads chart libraries with the apps that need them.
    new MutationObserver(records => {
      for (const record of records) {
        for (const node of record.addedNodes) {
          if (node.tagName === "SCRIPT") node.addEventListener("load", () => { hookInit(); hookFlotr(); });
        }
      }
    }).observe(document.head, { childList: true });

    return {
      setDark(value) {
        dark = value;
        hookInit();
        hookFlotr();
        each(chart => { patch(chart); apply(chart); });
      }
    };
  })();

  // --------------------------------------------------------------------------
  // Runtime styles: apps such as Container Manager insert their CSS as <style>
  // elements from JavaScript when they open. That CSS is not on the NAS as a
  // file, so the generator cannot see it. The same dark copies are made here,
  // from the rules the browser parsed (same roles, palette and boost as
  // darkgen.py).
  // --------------------------------------------------------------------------

  SYNO.SDS.DarkMode.RuntimeStyles = SYNO.SDS.DarkMode.RuntimeStyles || (function () {
    const P = SYNO.SDS.DarkMode.Palette;
    const BOOST = ":not(#dsmdark)";
    const ROLES = {
      "color": "text", "caret-color": "text", "column-rule-color": "text", "text-decoration-color": "text",
      "-webkit-text-fill-color": "text", "fill": "text", "stroke": "text",
      "background-color": "bg", "background-image": "bg",
      "border-top-color": "border", "border-right-color": "border", "border-bottom-color": "border",
      "border-left-color": "border", "outline-color": "border",
      "box-shadow": "shadow", "text-shadow": "shadow"
    };
    // Shorthands that hold the value when it uses a variable (the longhands
    // are empty in the CSSOM then).
    const SHORTHANDS = {
      "background-color": ["background"], "background-image": ["background"],
      "border-top-color": ["border-top", "border-color", "border"], "border-right-color": ["border-right", "border-color", "border"],
      "border-bottom-color": ["border-bottom", "border-color", "border"], "border-left-color": ["border-left", "border-color", "border"],
      "outline-color": ["outline"]
    };
    // Of a border shorthand only the color is copied, see border_color() in darkgen.py.
    const BORDER_LONGHANDS = {
      "border": "border-color", "border-top": "border-top-color", "border-right": "border-right-color",
      "border-bottom": "border-bottom-color", "border-left": "border-left-color", "outline": "outline-color"
    };
    const BORDER_STYLE = /^(?:none|hidden|dotted|dashed|solid|double|groove|ridge|inset|outset)$/i;
    const BORDER_FALLBACK = "#c6d4e0";
    const BORDER_COLOR_SUFFIX = "--dsmdark-color";
    const ONE_VAR = /^var\(\s*(--[\w-]+)\s*(?:,\s*[^()]*(?:\([^()]*\)[^()]*)*)?\)$/;
    const COLOR = /#[0-9a-f]{3,8}\b|(?:rgba?|hsla?)\([^()]*\)|\b(?:white|black|gray|grey|silver|whitesmoke|gainsboro|lightgray|lightgrey|darkgray|darkgrey|dimgray|dimgrey|snow|ivory|aliceblue|ghostwhite)\b/gi;
    const PSEUDO_ELEMENT = /^:(?::|(?:before|after|first-line|first-letter|selection|-moz-selection|-moz-placeholder|-ms-input-placeholder|-webkit-input-placeholder)\b)/i;
    const converted = new WeakMap();  // <style> element -> [css text, dark rules]
    let own = null;
    let media = "not all";
    let rootVars = null;
    let unknown = () => [];  // <link> elements the build on the NAS lacks
    let timer = null;

    function customRole(name) {
      const n = name.toLowerCase().split("__")[0];
      if (n.indexOf("shadow") >= 0) return "shadow";
      if (/bkg|(?:^|[^a-z])bg|background/.test(n)) return "bg";
      if (/border|outline|divider|split|separator|stroke/.test(n)) return "border";
      return "text";
    }

    // Light values of DSM's global variables (from the original stylesheets,
    // not computed: in dark mode those are already dark).
    function originalRootVars() {
      if (rootVars) return rootVars;
      rootVars = {};
      for (const sheet of document.styleSheets) {
        if (!sheet.href || sheet.href.indexOf(SYNO.SDS.DarkMode.BASE) >= 0) continue;
        let rules;
        try { rules = sheet.cssRules; } catch (e) { continue; }
        for (const rule of rules) {
          if (rule.type !== CSSRule.STYLE_RULE || !/^(:root|html)$/.test(rule.selectorText.trim())) continue;
          for (let i = 0; i < rule.style.length; i++) {
            const name = rule.style[i];
            if (name.startsWith("--")) rootVars[name] = rule.style.getPropertyValue(name).trim();
          }
        }
      }
      return rootVars;
    }

    function resolveVar(name, seen) {
      const vars = originalRootVars();
      if (!(name in vars) || seen.indexOf(name) >= 0) return null;
      const value = vars[name];
      const m = value.match(/^var\(\s*(--[\w-]+)\s*\)$/);
      if (m) return resolveVar(m[1], seen.concat(name));
      COLOR.lastIndex = 0;
      return COLOR.test(value) && value.replace(COLOR, "").trim() === "" ? value : null;
    }

    // Same choice as is_button_rule() and NO_BUTTON_VAR_RE in darkgen.py.
    const BUTTON = /button|btn/i;
    const isButtonRule = selector => splitTop(selector).every(s => BUTTON.test(s.split(/[\s>+~]+/).pop()));
    // Same choice as is_cover_rule() in darkgen.py.
    const COVER = /wallpaper|mask|overlay|backdrop/i;
    // Same choice as PAPER_RE in darkgen.py.
    const PAPER = /\.ProseMirror\b|\.syno-o-doc-pm-|\.syno-o-slide-note/;
    const isCoverRule = selector => splitTop(selector).every(s => COVER.test(s.split(/[\s>+~]+/).pop()));
    const isButtonVariable = name => BUTTON.test(name) && !/border-action|__input/i.test(name);

    function darken(value, role, button) {
      value = value.replace(/var\(\s*(--[\w-]+)\s*(?:,[^()]*)?\)/g, (m, name) => resolveVar(name, []) || m);
      return value.split(/(url\((?:"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|[^)]*)\))/i).map(part => (/^url\(/i.test(part) ? part
        : part.replace(COLOR, c => (button && P.button(c, role)) || P.transform(c, role)))).join("");
    }

    function tokens(value) {
      return value.match(/(?:[^\s(]|\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\))+/g) || [];
    }

    function borderColor(value) {
      const one = value.match(ONE_VAR);
      if (one) return "var(" + one[1] + BORDER_COLOR_SUFFIX + ", " + BORDER_FALLBACK + ")";
      const list = tokens(value);
      const literal = list.find(t => {
        if (/^(?:transparent|currentcolor)$/i.test(t)) return true;
        COLOR.lastIndex = 0;
        return COLOR.test(t) && t.replace(COLOR, "") === "";
      });
      if (literal) return literal;
      const variables = list.slice(list.findIndex(t => BORDER_STYLE.test(t)) + 1).filter(t => /^var\(/i.test(t));
      return variables.length ? variables[variables.length - 1] : "currentcolor";
    }

    // Color part of a custom property that holds a border, else null.
    function borderVariable(name, value) {
      if (customRole(name) !== "border" || /(?:border|outline).*(?:color|radius|width|size)/i.test(name.split("__")[0])) return null;
      if (tokens(value).some(t => BORDER_STYLE.test(t))) return borderColor(value);
      const one = value.match(ONE_VAR);
      return one ? "var(" + one[1] + BORDER_COLOR_SUFFIX + ", " + value + ")" : null;
    }

    function splitTop(text) {
      const parts = [];
      let depth = 0, start = 0, quote = null;
      for (let i = 0; i < text.length; i++) {
        const c = text[i];
        if (quote) { if (c === quote) quote = null; continue; }
        if (c === '"' || c === "'") quote = c;
        else if (c === "(" || c === "[") depth++;
        else if (c === ")" || c === "]") depth--;
        else if (c === "," && depth === 0) { parts.push(text.slice(start, i)); start = i + 1; }
      }
      parts.push(text.slice(start));
      return parts.map(p => p.trim()).filter(Boolean);
    }

    // Inserts the boost into the subject compound, before a pseudo-element.
    function boost(selector) {
      let depth = 0, last = 0, quote = null;
      for (let i = 0; i < selector.length; i++) {
        const c = selector[i];
        if (quote) { if (c === quote) quote = null; continue; }
        if (c === '"' || c === "'") quote = c;
        else if (c === "(" || c === "[") depth++;
        else if (c === ")" || c === "]") depth--;
        else if (depth === 0 && /[\s>+~]/.test(c)) last = i + 1;
      }
      const compound = selector.slice(last);
      let cut = compound.length;
      depth = 0;
      for (let i = 0; i < compound.length; i++) {
        const c = compound[i];
        if (c === "(" || c === "[") depth++;
        else if (c === ")" || c === "]") depth--;
        else if (depth === 0 && c === ":" && PSEUDO_ELEMENT.test(compound.slice(i))) { cut = i; break; }
      }
      return selector.slice(0, last) + compound.slice(0, cut) + BOOST + compound.slice(cut);
    }

    function convertRules(rules, out) {
      for (const rule of rules) {
        if (rule.type === CSSRule.STYLE_RULE) {
          const st = rule.style;
          const decls = [];
          const selectors = splitTop(rule.selectorText).filter(s => !PAPER.test(s));
          if (!selectors.length) continue;
          const shorthands = {};
          const buttons = isButtonRule(rule.selectorText);
          const cover = isCoverRule(rule.selectorText);
          for (let i = 0; i < st.length; i++) {
            const prop = st[i];
            const custom = prop.startsWith("--");
            const role = custom ? customRole(prop) : ROLES[prop];
            if (!role) continue;
            let name = prop;
            let value = st.getPropertyValue(prop).trim();
            if (!value && SHORTHANDS[prop]) {
              name = SHORTHANDS[prop].find(s => st.getPropertyValue(s).trim()) || prop;
              if (shorthands[name]) continue;
              shorthands[name] = true;
              value = st.getPropertyValue(name).trim();
            }
            if (!value) continue;
            COLOR.lastIndex = 0;
            const priority = st.getPropertyPriority(name) ? " !important" : "";
            if (custom) {
              const color = borderVariable(prop, value);
              if (color) decls.push(prop + BORDER_COLOR_SUFFIX + ":" + darken(color, "border") + priority);
              if (!COLOR.test(value) && !/var\(/.test(value) && value.toLowerCase() !== "none") continue;
            } else if (BORDER_LONGHANDS[name]) {
              name = BORDER_LONGHANDS[name];
              value = /^(?:inherit|initial|unset|revert)$/i.test(value) ? value : borderColor(value);
            }
            const button = custom ? isButtonVariable(prop) : buttons && prop !== "background-image";
            decls.push(name + ":" + darken(value, prop === "background-color" && cover ? "cover" : role, button) + priority);
          }
          if (decls.length) out.push(selectors.map(boost).join(",") + "{" + decls.join(";") + "}");
        } else if (rule.cssRules && (rule.type === CSSRule.MEDIA_RULE || rule.type === CSSRule.SUPPORTS_RULE)) {
          const inner = [];
          convertRules(rule.cssRules, inner);
          if (inner.length) {
            const head = rule.type === CSSRule.MEDIA_RULE ? "@media " + rule.media.mediaText : "@supports " + rule.conditionText;
            out.push(head + "{" + inner.join("") + "}");
          }
        }
      }
    }

    function rebuild() {
      timer = null;
      const chunks = [];
      for (const el of document.querySelectorAll("style")) {
        if (el === own || !el.sheet) continue;
        const text = el.textContent;
        let entry = converted.get(el);
        if (!entry || entry[0] !== text) {
          const out = [];
          try { convertRules(el.sheet.cssRules, out); } catch (e) { /* unreadable sheet */ }
          entry = [text, out.join("\n")];
          converted.set(el, entry);
        }
        if (entry[1]) chunks.push(entry[1]);
      }
      for (const link of unknown()) {
        if (!link.sheet) continue;
        let entry = converted.get(link);
        if (!entry || entry[0] !== link.href) {
          rootVars = null;  // this stylesheet may define new ones
          entry = [link.href, convert([link.sheet])];
          converted.set(link, entry);
        }
        if (entry[1]) chunks.push(entry[1]);
      }
      const css = chunks.length ? "@media " + media + "{\n" + chunks.join("\n") + "\n}" : "";
      if (own.textContent !== css) own.textContent = css;
    }

    function schedule() {
      if (!timer) timer = setTimeout(rebuild, 250);
    }

    // Dark rules for whole stylesheets. Pictures keep their own rule: the
    // addresses are relative to that stylesheet.
    function convert(sheets) {
      const out = [];
      for (const sheet of sheets) {
        try { convertRules(sheet.cssRules, out); } catch (e) { /* other origin */ }
      }
      return out.join("\n").replace(/(?:background|background-image):[^;{}"']*url\((?:"[^"]*"|'[^']*'|[^"')]*)\)[^;{}"']*;?/gi, "");
    }

    return {
      // Stylesheets to convert here until the NAS has them in its build.
      setUnknown(fn) {
        unknown = fn;
        if (own) schedule();
      },
      start() {
        if (own) return;
        own = document.createElement("style");
        own.id = "dsm-dark-runtime";
        document.head.appendChild(own);
        new MutationObserver(records => {
          for (const r of records) {
            const nodes = [r.target].concat(Array.from(r.addedNodes), Array.from(r.removedNodes));
            if (nodes.some(n => n !== own && (n.nodeName === "STYLE" || (n.parentNode && n.parentNode.nodeName === "STYLE" && n.parentNode !== own)))) {
              schedule();
              return;
            }
          }
        }).observe(document.head, { childList: true, subtree: true, characterData: true });
        rebuild();
      },
      refresh() {
        if (own) schedule();
      },
      // Same condition as the dark block of the generated stylesheet.
      setMedia(text) {
        if (text === media) return;
        media = text;
        if (own) rebuild();
      },
      // Also for the stylesheets of another page of this DSM.
      convert: convert
    };
  })();

  // --------------------------------------------------------------------------
  // Help articles: DSM Help shows them in a frame, a page of its own with its
  // own stylesheet. Without internet access it comes from this NAS and can be
  // converted in place; the online page is another origin, see extra.css.
  // --------------------------------------------------------------------------

  SYNO.SDS.DarkMode.HelpPages = SYNO.SDS.DarkMode.HelpPages || (function () {
    const ID = "dsm-dark-help";
    // The page has no color of its own for plain text.
    const BASIS = "html{color-scheme:dark;background:#1e1e1e;color:#c4cad0}";
    let dark = false;
    let started = false;

    // The class is missing on DSM 6.
    const FRAME = 'iframe.help-iframe, iframe[src*="webman/help/"]';
    const frames = () => Array.from(document.querySelectorAll(FRAME));

    function page(frame) {
      try { return frame.contentDocument; } catch (e) { return null; }  // other origin
    }

    function convert(frame) {
      const doc = page(frame);
      if (!doc || !doc.head) return;
      let style = doc.getElementById(ID);
      if (!dark) {
        if (style) style.remove();
        return;
      }
      if (style) return;
      style = doc.createElement("style");
      style.id = ID;
      style.textContent = BASIS + SYNO.SDS.DarkMode.RuntimeStyles.convert(Array.from(doc.styleSheets));
      doc.head.appendChild(style);
    }

    // Following a link would show the next page in white until it has loaded:
    // hide the frame meanwhile, but never for longer than a moment.
    function watch(frame) {
      const show = () => { frame.style.visibility = ""; };
      show();
      try {
        frame.contentWindow.addEventListener("pagehide", () => {
          if (!dark) return;
          frame.style.visibility = "hidden";
          setTimeout(show, 1500);
        }, { once: true });
      } catch (e) { /* other origin */ }
    }

    return {
      setDark(value) {
        dark = value;
        if (!SYNO.SDS.DarkMode.RuntimeStyles.convert) return;  // open page of an older version
        if (!started) {
          started = true;
          // "load" of a frame does not bubble, but it can be captured.
          document.addEventListener("load", e => {
            const frame = e.target;
            if (frame.tagName !== "IFRAME" || !frame.matches(FRAME)) return;
            convert(frame);
            watch(frame);
          }, true);
        }
        frames().forEach(convert);
      }
    };
  })();

  // --------------------------------------------------------------------------
  // Package icons: Package Center shows the icon each package brings, drawn
  // for light pages. Icons that largely vanish on the dark surface (dark
  // shapes on a transparent background) are marked here; extra.css puts a
  // light plate behind them in dark mode, so the artwork itself stays as it is.
  // --------------------------------------------------------------------------

  SYNO.SDS.DarkMode.PackageIcons = SYNO.SDS.DarkMode.PackageIcons || (function () {
    const SELECTOR = "img.syno-pkg-icon-img";
    const PLATE = "dsmdark-icon-plate";
    const SIZE = 64;           // analysis resolution
    const REACH = 3;           // a pixel counts as seen when a visible one is this close
    const MIN_CONTRAST = 2.0;  // against the dark surface
    const MIN_SEEN = 0.7;      // share of the icon that has to be seen without a plate
    const TILE_FILL = 0.85;    // shapes this solid are tiles with their own background
    const verdicts = new Map();  // icon URL without the session token -> Promise<boolean>
    let surface = null;
    let timer = null;
    let started = false;

    const lin = c => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
    const luminance = (r, g, b) => 0.2126 * lin(r / 255) + 0.7152 * lin(g / 255) + 0.0722 * lin(b / 255);

    // Luminance of the dark surface that replaces DSM's white pages.
    function surfaceLuminance() {
      if (surface === null) {
        const hex = SYNO.SDS.DarkMode.Palette.transform("#ffffff", "bg").slice(1);
        surface = luminance(parseInt(hex.substr(0, 2), 16), parseInt(hex.substr(2, 2), 16), parseInt(hex.substr(4, 2), 16));
      }
      return surface;
    }

    async function needsPlate(url) {
      const img = new Image();
      img.src = url;
      await img.decode();
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = SIZE;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(img, 0, 0, SIZE, SIZE);
      const d = ctx.getImageData(0, 0, SIZE, SIZE).data;
      const Ls = surfaceLuminance();
      const visible = new Uint8Array(SIZE * SIZE);
      let solid = 0, x0 = SIZE, x1 = -1, y0 = SIZE, y1 = -1;
      for (let k = 0; k < SIZE * SIZE; k++) {
        if (d[k * 4 + 3] < 128) continue;
        const x = k % SIZE, y = (k - x) / SIZE;
        solid++;
        x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
        const L = luminance(d[k * 4], d[k * 4 + 1], d[k * 4 + 2]);
        if ((Math.max(L, Ls) + 0.05) / (Math.min(L, Ls) + 0.05) >= MIN_CONTRAST) visible[k] = 1;
      }
      // A (rounded) square tile is a background of its own, also when dark.
      if (!solid || solid >= TILE_FILL * (x1 - x0 + 1) * (y1 - y0 + 1)) return false;
      // Dark outlines and dark details next to visible parts still read well;
      // what has no visible pixel nearby is lost.
      const seen = new Uint8Array(SIZE * SIZE);
      for (let y = 0; y < SIZE; y++) {
        for (let x = 0; x < SIZE; x++) {
          if (!visible[y * SIZE + x]) continue;
          for (let j = Math.max(0, y - REACH); j <= Math.min(SIZE - 1, y + REACH); j++) {
            seen.fill(1, j * SIZE + Math.max(0, x - REACH), j * SIZE + Math.min(SIZE, x + REACH + 1));
          }
        }
      }
      // A visible outline keeps the shape readable however dark the inside is.
      const solidAt = (x, y) => x >= 0 && y >= 0 && x < SIZE && y < SIZE && d[(y * SIZE + x) * 4 + 3] >= 128;
      let weight = 0, shown = 0, edge = 0, edgeShown = 0;
      for (let k = 0; k < SIZE * SIZE; k++) {
        const a = d[k * 4 + 3] / 255;
        weight += a;
        if (seen[k]) shown += a;
        if (a < 0.5) continue;
        const x = k % SIZE, y = (k - x) / SIZE;
        if (solidAt(x - 1, y) && solidAt(x + 1, y) && solidAt(x, y - 1) && solidAt(x, y + 1)) continue;
        edge++;
        if (seen[k]) edgeShown++;
      }
      return shown / weight < MIN_SEEN && edgeShown / edge < MIN_SEEN;
    }

    function verdict(key, url) {
      if (!verdicts.has(key)) {
        // Unreadable images (other origin, broken) keep their look.
        verdicts.set(key, needsPlate(url).catch(() => false));
      }
      return verdicts.get(key);
    }

    function scan() {
      timer = null;
      for (const el of document.querySelectorAll(SELECTOR)) {
        const m = (el.style.backgroundImage || "").match(/url\(["']?([^"')]+)["']?\)/);
        if (!m) continue;
        const key = m[1].replace(/([?&])SynoToken=[^&]*&?/, "$1");
        if (el.dataset.dsmdarkIcon === key) continue;
        el.dataset.dsmdarkIcon = key;
        el.classList.remove(PLATE);
        verdict(key, m[1]).then(plate => {
          if (el.dataset.dsmdarkIcon === key) el.classList.toggle(PLATE, plate);
        });
      }
    }

    function schedule() {
      if (!timer) timer = setTimeout(scan, 200);
    }

    return {
      start() {
        if (started) return;
        started = true;
        new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true });
        scan();
      }
    };
  })();

  // --------------------------------------------------------------------------
  // Log window: what the NAS did, with the facts a bug report needs
  // --------------------------------------------------------------------------

  SYNO.SDS.DarkMode.LogWindow = (function () {
    const DM = SYNO.SDS.DarkMode;
    const ISSUES = "https://github.com/SoulInfernoDE/synology-dsm-dark-mode/issues/new";
    const T = key => _TT(DM.APP, "log", key);
    let win = null;

    // English on purpose: it is meant for bug reports. "info" comes from
    // regen.cgi, which answers administrators only.
    function report(info, theme) {
      const dsm = info ? "DSM " + info.dsm + ", " + info.model + ", " + info.arch : "DSM: unknown";
      return [
        "Dark Mode for DSM" + (info ? " " + info.version + " (" + info.package + ")" : ""),
        dsm,
        "Browser: " + theme.browser,
        "Theme: mode " + theme.mode + ", " + (theme.dark ? "dark" : "light") + ", stylesheet " + (theme.ready ? "loaded" : "not loaded")
          + ", build " + theme.state,
        "",
        info ? info.log || "(empty log)" : T("denied")
      ].join("\n").trim();
    }

    async function load() {
      let info = null;
      try {
        const res = await fetch(DM.BASE + "regen.cgi?log", {
          method: "POST",
          credentials: "same-origin",
          headers: { "X-DSM-Dark": "1", "X-SYNO-TOKEN": SYNO.SDS.Session.SynoToken || "" }
        });
        const answer = await res.json();
        if (answer.ok && typeof answer.log === "string") info = answer;
      } catch (e) { /* shown as "denied" */ }
      const Theme = DM.Theme;
      const state = await Theme.buildState();
      return report(info, { browser: navigator.userAgent, mode: Theme.getMode(), dark: Theme.isDark(), ready: Theme.ready(), state: state });
    }

    function open() {
      if (win && !win.isDestroyed) return;
      const field = new SYNO.ux.TextArea({ readOnly: true, value: T("loading"), cls: "sds-darkmode-log" });
      // navigator.clipboard needs HTTPS, which many DSM desktops lack.
      const copy = button => {
        const area = field.el.dom;
        area.focus();
        area.select();
        const done = document.execCommand("copy");
        button.setText(T(done ? "copied" : "select"));
        setTimeout(() => { if (!button.isDestroyed) button.setText(T("copy")); }, 2500);
      };
      win = new SYNO.SDS.ModalWindow({
        title: T("title"),
        width: Math.min(760, window.innerWidth - 40),
        height: Math.min(480, window.innerHeight - 80),
        layout: "fit",
        resizable: true,
        items: [field],
        buttons: [
          { xtype: "syno_button", btnStyle: "grey", text: T("copy"), handler: copy },
          { xtype: "syno_button", btnStyle: "grey", text: T("report"), handler: () => window.open(ISSUES, "_blank", "noopener") },
          { xtype: "syno_button", btnStyle: "blue", text: T("close"), handler: () => win.close() }
        ]
      });
      win.open ? win.open() : win.show();
      load().then(text => { if (!field.isDestroyed) field.setValue(text); });
    }

    return { open: open, report: report };
  })();

  // --------------------------------------------------------------------------
  // First build: DSM's own notification with DSM's own progress bar
  // --------------------------------------------------------------------------

  SYNO.SDS.DarkMode.BuildNotice = (function () {
    const DM = SYNO.SDS.DarkMode;
    const T = key => _TT(DM.APP, "build", key);
    let box = null;       // the open notification
    let shown = false;    // once per page: closing it means "leave me alone"

    // DSM 7 returns a Vue component, DSM 6 an Ext window.
    function element() {
      const el = box && (box.$el || (box.el && box.el.dom));
      return el instanceof Element && el.isConnected ? el : null;
    }

    const isExt = () => !box.$el;
    // Holds the text, and the bar below it.
    const content = () => (isExt() ? box.body && box.body.dom : element().querySelector(".v-notification-body-wrapper"));

    const manager = () => SYNO.SDS.NotifyMgr || SYNO.SDS.SystemTray;  // DSM 7, DSM 6

    // The notifications below follow when the height changes.
    function align() {
      if (manager().alignAll) manager().alignAll();
    }

    function notify(text, duration) {
      try {
        return manager().notifyMsg(DM.APP, _TT(DM.APP, "build", "title"), text, duration) || null;
      } catch (e) {
        return null;  // without a notification the menu still tells the state
      }
    }

    function close() {
      if (element() && typeof box.close === "function") box.close();
      box = null;
    }

    function addBar() {
      const body = element() && content();
      if (!body) return null;
      const bar = document.createElement("div");
      bar.className = "progress-wrapper sds-darkmode-progress" + (isExt() ? " is-ext" : "");
      bar.innerHTML = '<div class="progress-bar-outer"><div class="progress-bar-inner"></div></div><span></span>';
      body.appendChild(bar);
      align();
      return bar;
    }

    function setBar(bar, percent) {
      if (!bar) return;
      bar.querySelector(".progress-bar-inner").style.width = percent + "%";
      bar.querySelector("span").textContent = percent + " %";
    }

    function setText(text) {
      // DSM 6: a bare text node, followed by the bar.
      const body = isExt() ? content() && content().firstChild : element().querySelector(".v-notification-body");
      if (body) body.textContent = text;
      align();
    }

    return {
      show(percent) {
        if (!shown) {
          shown = true;
          box = notify(T("running"), 0);
        }
        if (!element() || percent === null) return;
        setBar(element().querySelector(".sds-darkmode-progress") || addBar(), percent);
      },
      done() {
        if (!element()) return;
        setBar(element().querySelector(".sds-darkmode-progress"), 100);
        setText(T("done"));
        const finished = box;
        setTimeout(() => { if (box === finished) close(); }, 6000);
      },
      fail() {
        if (!element()) return;
        const bar = element().querySelector(".sds-darkmode-progress");
        if (bar) bar.remove();
        setText(T("failed"));
        box = null;  // stays open until the user closes it
      },
      close: close
    };
  })();

  // --------------------------------------------------------------------------
  // Theme: user choice, stylesheet switch and stylesheet freshness
  // --------------------------------------------------------------------------

  SYNO.SDS.DarkMode.Theme = (function () {
    const DM = SYNO.SDS.DarkMode;
    const MODES = ["auto", "light", "dark"];
    const media = window.matchMedia ? window.matchMedia(DM.AUTO_MEDIA) : null;
    const listeners = [];
    let mode = "auto";
    let current = "";        // signature of the newest build on the NAS
    let checking = false;    // a freshness check is running
    let lastCheck = 0;
    let lateTimer = null;
    let waiting = false;     // a poll for a new build is running
    // After a package update the next Theme takes over; this one then rests.
    const epoch = DM.themeEpoch = (DM.themeEpoch || 0) + 1;
    const active = () => DM.themeEpoch === epoch;

    function ownLinks() {
      return Array.from(document.querySelectorAll('link[rel="stylesheet"]'))
        .filter(l => (l.getAttribute("href") || "").indexOf(DM.BASE + "style.css") >= 0);
    }

    // DSM may insert its links again (login -> desktop): the last one counts.
    function ownSheet() {
      const links = ownLinks().filter(l => l.sheet);
      return links.length ? links[links.length - 1].sheet : null;
    }

    // The generated file has exactly one top level @media block: the dark rules.
    function darkBlock() {
      const sheet = ownSheet();
      if (!sheet) return null;
      try {
        for (const rule of sheet.cssRules) {
          if (rule.type === CSSRule.MEDIA_RULE) return rule;
        }
      } catch (e) { /* not loaded yet */ }
      return null;
    }

    // The dark blocks of every loaded copy: after login DSM inserts its links
    // again, and an older copy with the original condition would keep the page
    // dark although the user chose "Light".
    function darkBlocks() {
      const blocks = [];
      for (const link of ownLinks()) {
        try {
          for (const rule of link.sheet ? link.sheet.cssRules : []) {
            if (rule.type === CSSRule.MEDIA_RULE) {
              blocks.push(rule);
              break;
            }
          }
        } catch (e) { /* not loaded yet */ }
      }
      return blocks;
    }

    // Build signature written by the generator into the dark block.
    function loadedSignature() {
      const block = darkBlock();
      if (!block) return "";
      for (const rule of block.cssRules) {
        const value = rule.style && rule.style.getPropertyValue("--dsm-dark-signature");
        if (value) return value.trim();
      }
      return "";
    }

    function isDark() {
      return mode === "dark" || (mode === "auto" && !!media && media.matches);
    }

    // True once the stylesheet built on the NAS is loaded (the placeholder
    // shipped with the package has no signature).
    function ready() {
      return loadedSignature() !== "";
    }

    // Build state on the NAS: "running", "ok", "failed" or "unknown".
    let logFile = null;  // reported by the NAS since 1.0.8
    let percent = null;  // of a running build, null while unknown

    async function buildState() {
      try {
        const res = await fetch(DM.BASE + "status.json?_=" + Date.now(), { credentials: "same-origin" });
        const info = await res.json();
        percent = info.state === "running" && info.percent >= 0 && info.percent < 100 ? Math.floor(info.percent) : null;
        if (typeof info.log === "string" && /^\/[\w@./-]+$/.test(info.log)) logFile = info.log;
        // A build that was killed (package update) leaves "running" behind.
        if (info.state === "running" && Date.now() / 1000 - info.time > 30 * 60) return "failed";
        return info.state || "unknown";
      } catch (e) {
        return "unknown";
      }
    }

    function apply() {
      if (!active()) return;
      const text = mode === "dark" ? "all" : mode === "light" ? "not all" : DM.AUTO_MEDIA;
      for (const block of darkBlocks()) {
        if (block.media.mediaText !== text) block.media.mediaText = text;
      }
      // Runtime styles only while the generated stylesheet is there as well.
      DM.RuntimeStyles.setMedia(ready() ? text : "not all");
      // Charts and the page attribute follow the stylesheet: while the NAS is
      // still building it, everything stays light.
      const dark = isDark() && ready();
      document.documentElement.setAttribute("data-dsm-theme", dark ? "dark" : "light");
      DM.Charts.setDark(dark);
      DM.HelpPages.setDark(dark);
      listeners.forEach(fn => { try { fn(dark, mode); } catch (e) { /* ignore */ } });
    }

    function setMode(next, save) {
      mode = MODES.indexOf(next) >= 0 ? next : "auto";
      apply();
      if (save) {
        SYNO.SDS.UserSettings.setProperty(DM.APP, "mode", mode);
        SYNO.SDS.UserSettings.syncSave && SYNO.SDS.UserSettings.syncSave();
      }
    }

    // Stylesheets the desktop loaded, as paths relative to the DSM web root.
    // DSM 6 loads the stylesheets of its apps through @import rules in <style>
    // elements, so imported sheets count as well, in document order.
    function loadedSheets() {
      const list = [];
      const add = url => {
        const href = url.replace(/^[a-z]+:\/\/[^/]+/i, "").replace(/^(\.?\/)+/, "");
        if (href && href.indexOf(DM.BASE) !== 0 && list.indexOf(href) < 0) list.push(href);
      };
      const imports = (sheet, depth) => {
        let rules = [];
        try { rules = sheet.cssRules; } catch (e) { /* other origin */ }
        for (const rule of rules) {
          if (rule.type !== CSSRule.IMPORT_RULE || !rule.href) continue;
          add(new URL(rule.href, sheet.href || document.baseURI).href);
          if (rule.styleSheet && depth < 4) imports(rule.styleSheet, depth + 1);
        }
      };
      for (const sheet of document.styleSheets) {
        const node = sheet.ownerNode;
        if (node && node.tagName === "LINK" && node.getAttribute("href")) add(node.getAttribute("href"));
        imports(sheet, 0);
      }
      return list;
    }

    async function loadManifest() {
      try {
        const res = await fetch(DM.BASE + "manifest.json?_=" + Date.now(), { credentials: "same-origin", cache: "no-store" });
        return res.ok ? await res.json() : {};
      } catch (e) {
        return {};
      }
    }

    // The manifest shipped with the package describes no build yet.
    function buildOf(manifest) {
      return manifest.generator ? manifest.signature || "" : "";
    }

    // At most one check at a time, and not more often than every 30 seconds.
    async function checkFresh() {
      if (checking || Date.now() - lastCheck < 30000) return;
      checking = true;
      lastCheck = Date.now();
      try {
        await runCheck();
      } finally {
        checking = false;
      }
    }

    async function runCheck() {
      const manifest = await loadManifest();
      const build = buildOf(manifest);
      // DSM links style.css with a version parameter from its own cache, which
      // does not change when the NAS rebuilds the file: browsers may keep an
      // older build. Swap it for the current one.
      if (build) useBuild(build);
      if (DM.STANDALONE) DM.RuntimeStyles.setUnknown(() => unknownLinks(manifest));
      // Such a page still loads some of its stylesheets now: one report for all.
      if (DM.STANDALONE) await new Promise(done => setTimeout(done, 5000));
      const missing = missingSheets(manifest);
      // The NAS rebuilds when a stylesheet is new (new URL) or changed on disk
      // under the same URL; it answers quickly when everything is current.
      let answer;
      try {
        const res = await fetch(DM.BASE + "regen.cgi", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json", "X-DSM-Dark": "1", "X-SYNO-TOKEN": SYNO.SDS.Session.SynoToken || "" },
          // "all" lets the NAS build even when it cannot fetch DSM's start page.
          // Not from the page of a single app, which loads only a part of them.
          body: JSON.stringify({ sheets: missing, all: DM.STANDALONE ? [] : loadedSheets() })
        });
        answer = await res.json();
      } catch (e) {
        // The package is just being installed: without a build, wait for it.
        if (build) return;
      }
      if (((answer && answer.started) || !build) && !waiting) {
        waiting = true;
        // Without a build the page can still be dark from the browser's cache
        // (same version installed again): nothing to announce then.
        waitForRebuild(build, Date.now(), build ? incomplete(manifest) : !ready());
      } else if (!waiting) {
        DM.BuildNotice.done();  // nothing more to come
      }
    }

    // Stylesheets of this page the build on the NAS does not know.
    function missingSheets(manifest) {
      const known = new Set((manifest.hrefs || []).map(h => h.replace(/^(\.?\/)+/, "")));
      return loadedSheets().filter(h => !known.has(h));
    }

    // The page of a single app: its stylesheets may be new to the NAS, which
    // takes them only from administrators. Until then the browser converts them.
    function unknownLinks(manifest) {
      const missing = missingSheets(manifest);
      return Array.from(document.querySelectorAll('link[rel~="stylesheet"][href]')).filter(link =>
        missing.indexOf(link.getAttribute("href").replace(/^[a-z]+:\/\/[^/]+/i, "").replace(/^(\.?\/)+/, "")) >= 0);
    }

    // Such apps load some of their stylesheets late.
    function lateSheet(node) {
      node.addEventListener("load", () => {
        DM.RuntimeStyles.refresh();
        clearTimeout(lateTimer);
        lateTimer = setTimeout(checkFresh, Math.max(3000, 31000 - (Date.now() - lastCheck)));
      });
    }

    // DSM 6 loads most stylesheets of the desktop only after the sign-in: a
    // build made without a browser covers just a few of them, so the next one
    // is the real first build.
    function incomplete(manifest) {
      return missingSheets(manifest).length > (manifest.hrefs || []).length;
    }

    // Polls for a new build. The first build on a slow NAS can take minutes:
    // meanwhile DSM stays light, so a notification shows how far it is. Later
    // builds keep the theme of the last one and stay silent. Only the tiny
    // status file is asked for while the NAS works.
    function waitForRebuild(old, started, first) {
      setTimeout(async () => {
        if (!active()) return;
        const state = await buildState();
        if (first && state === "running" && isDark()) DM.BuildNotice.show(percent);
        else if (state === "failed") {
          DM.BuildNotice.fail();
          // The next attempt comes with the next sign-in or reload: stop asking,
          // so the disks of the NAS can sleep. Not at once: a slow NAS may still
          // report the last failure while a new build is about to start.
          if (Date.now() - started > 30000) {
            waiting = false;
            return;
          }
        }
        if (state !== "running") {
          const manifest = await loadManifest();
          const build = buildOf(manifest);
          if (build && build !== old) {
            waiting = false;
            useBuild(build);
            if (incomplete(manifest)) {
              // The page was open before that build ended. The NAS takes the
              // next request 30 seconds after the last one (regen.cgi).
              const wait = Math.max(0, 31000 - (Date.now() - lastCheck));
              setTimeout(() => { lastCheck = 0; checkFresh(); }, wait);
            } else if (first) {
              DM.BuildNotice.done();
            }
            return;
          }
        }
        if (state === "off" || Date.now() - started > 30 * 60 * 1000) {
          waiting = false;
          DM.BuildNotice.close();
          return;
        }
        waitForRebuild(old, started, first);
      }, first ? 2000 : 5000);
    }

    function currentHref() {
      return DM.BASE + "style.css?v=" + encodeURIComponent(current);
    }

    // Shows the given build of the stylesheet.
    function useBuild(build) {
      current = build;
      if (loadedSignature() === build) return;
      const links = ownLinks();
      const href = currentHref();
      if (!links.length) {
        // DSM links the stylesheets of all packages on the desktop, on the page
        // of a single app only those of that app.
        if (!DM.STANDALONE) return;
        const link = document.createElement("link");
        link.rel = "stylesheet";
        link.href = href;
        link.onload = apply;
        document.head.appendChild(link);
        return;
      }
      const last = links[links.length - 1];
      if (last.getAttribute("href") === href) return;
      const link = last.cloneNode();
      link.href = href;
      link.onload = () => {
        ownLinks().forEach(l => { if (l !== link) l.remove(); });
        apply();
      };
      last.parentNode.insertBefore(link, last.nextSibling);
    }

    return {
      MODES: MODES,
      init() {
        DM.RuntimeStyles.start();
        DM.PackageIcons.start();
        setMode(SYNO.SDS.UserSettings.getProperty(DM.APP, "mode") || "auto", false);
        if (media) {
          const onChange = () => { if (mode === "auto") apply(); };
          media.addEventListener ? media.addEventListener("change", onChange) : media.addListener(onChange);
        }
        // A copy of the stylesheet DSM inserts later starts with the original
        // condition: give it the user's choice once it has loaded. When packages
        // change, DSM also replaces our link with its own ("?v=<config time>"),
        // which the browser may have cached before the theme was built: point it
        // to the current build right away.
        new MutationObserver(records => {
          if (!active()) return;
          let replaced = false;
          for (const record of records) {
            for (const node of record.addedNodes) {
              if (node.tagName !== "LINK") continue;
              if (ownLinks().indexOf(node) < 0) {
                if (DM.STANDALONE && node.rel === "stylesheet") lateSheet(node);
                continue;
              }
              node.addEventListener("load", apply);
              if (current && node.getAttribute("href") !== currentHref()) {
                node.setAttribute("href", currentHref());
                replaced = true;
              }
            }
          }
          // Package stopped: DSM removes the link, charts turn light again.
          if (records.some(r => r.removedNodes.length) && !ownLinks().length) apply();
          if (replaced) checkFresh();
        }).observe(document.head, { childList: true });
        checkFresh();
      },
      getMode: () => mode,
      setMode: next => setMode(next, true),
      isDark: () => isDark() && ready(),
      ready: ready,
      buildState: buildState,
      logFile: () => logFile,
      percent: () => percent,
      checkFresh: checkFresh,
      onChange: fn => listeners.push(fn)
    };
  })();

  // --------------------------------------------------------------------------
  // Border around windows and dialogs (per user, off by default)
  // --------------------------------------------------------------------------

  // Sets dark windows off from a dark wallpaper. The rules are in extra.css,
  // inside the dark block, so they follow Automatic/Light/Dark; this only marks
  // the page and hands over the color.
  SYNO.SDS.DarkMode.WindowBorder = (function () {
    const DM = SYNO.SDS.DarkMode;
    const DEFAULT_COLOR = "#6f7f8f";
    let enabled = false;
    let color = DEFAULT_COLOR;

    // "#rrggbb", or the default: the value ends up in a style.
    function validColor(value) {
      return /^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : DEFAULT_COLOR;
    }

    function apply() {
      const root = document.documentElement;
      root.style.setProperty("--dsm-dark-window-border", color);
      root.toggleAttribute("data-dsm-window-border", enabled);
      if (DM.ButtonBorder) DM.ButtonBorder.apply();  // may share the color
    }

    function save(key, value) {
      SYNO.SDS.UserSettings.setProperty(DM.APP, key, value);
      SYNO.SDS.UserSettings.syncSave && SYNO.SDS.UserSettings.syncSave();
    }

    return {
      init() {
        enabled = SYNO.SDS.UserSettings.getProperty(DM.APP, "windowBorder") === "on";
        color = validColor(SYNO.SDS.UserSettings.getProperty(DM.APP, "windowBorderColor"));
        apply();
      },
      isEnabled: () => enabled,
      getColor: () => color,
      setEnabled(next) {
        enabled = !!next;
        apply();
        save("windowBorder", enabled ? "on" : "off");
      },
      // "store" is false while the user is still choosing (live preview).
      setColor(next, store) {
        color = validColor(next);
        apply();
        if (store) save("windowBorderColor", color);
      }
    };
  })();

  // --------------------------------------------------------------------------
  // Look of grey buttons in dark mode (per user)
  // --------------------------------------------------------------------------

  // The dark rules read it from variables (button_color() in darkgen.py), so a
  // change shows at once. Without a stored choice the variables stay unset and
  // the rules use their defaults, those of "normal".
  SYNO.SDS.DarkMode.Buttons = (function () {
    const DM = SYNO.SDS.DarkMode;
    const STRENGTH = { subtle: "0.08", strong: "0.16" };
    const LEVELS = ["subtle", "normal", "strong", "blue"];
    let level = "normal";

    const valid = value => (LEVELS.indexOf(value) >= 0 ? value : "normal");

    function setVar(name, value) {
      const style = document.documentElement.style;
      if (value) style.setProperty(name, value);
      else style.removeProperty(name);
    }

    function apply() {
      const blue = level === "blue";
      setVar("--dsm-dark-button", STRENGTH[level]);
      setVar("--dsm-dark-button-fill", blue && "#006dcc");  // DSM's pressed blue, calmer on dark
      setVar("--dsm-dark-button-split", blue && "rgba(255,255,255,0.4)");
      // White text on blue, see extra.css.
      document.documentElement.toggleAttribute("data-dsm-button-blue", blue);
      if (DM.ButtonBorder) DM.ButtonBorder.apply();
    }

    return {
      LEVELS: LEVELS,
      setVar: setVar,
      init() {
        level = valid(SYNO.SDS.UserSettings.getProperty(DM.APP, "buttons"));
        apply();
      },
      getLevel: () => level,
      setLevel(next) {
        level = valid(next);
        apply();
        SYNO.SDS.UserSettings.setProperty(DM.APP, "buttons", level);
        SYNO.SDS.UserSettings.syncSave && SYNO.SDS.UserSettings.syncSave();
      }
    };
  })();

  // --------------------------------------------------------------------------
  // Frame of these buttons (per user)
  // --------------------------------------------------------------------------

  // DSM shows it under the mouse only; "always" shows it at rest as well. The
  // color is the user's own or the one of the window border ("synced").
  // Without a choice it follows the level of the buttons.
  SYNO.SDS.DarkMode.ButtonBorder = (function () {
    const DM = SYNO.SDS.DarkMode;
    // The veil of darkgen.py on the dark surface; on blue, the border of DSM's
    // own blue buttons when pressed.
    const DEFAULTS = { subtle: "#5a5e63", normal: "#656b70", strong: "#71787e", blue: "#005299" };
    let always = false;
    let synced = false;
    let color = null;

    const validColor = value => (/^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : null);
    const chosen = () => (synced ? DM.WindowBorder.getColor() : color);
    const current = () => chosen() || DEFAULTS[DM.Buttons.getLevel()];

    // With a frame at rest, the one under the mouse has to stand out from it.
    const lighter = hex => "#" + [1, 3, 5].map(i => {
      const c = parseInt(hex.substr(i, 2), 16);
      return Math.round(c + (255 - c) * 0.4).toString(16).padStart(2, "0");
    }).join("");

    function apply() {
      // Blue buttons darken under the mouse instead (extra.css).
      const blue = DM.Buttons.getLevel() === "blue" && !chosen();
      const hover = blue ? current() : always ? lighter(current()) : chosen();
      DM.Buttons.setVar("--dsm-dark-button-border", hover);
      DM.Buttons.setVar("--dsm-dark-button-border-rest", always && current());
    }

    function save(key, value) {
      SYNO.SDS.UserSettings.setProperty(DM.APP, key, value);
      SYNO.SDS.UserSettings.syncSave && SYNO.SDS.UserSettings.syncSave();
    }

    return {
      init() {
        always = SYNO.SDS.UserSettings.getProperty(DM.APP, "buttonBorderAlways") === "on";
        synced = SYNO.SDS.UserSettings.getProperty(DM.APP, "buttonBorderSync") === "on";
        color = validColor(SYNO.SDS.UserSettings.getProperty(DM.APP, "buttonBorderColor"));
        apply();
      },
      apply: apply,
      isAlways: () => always,
      isSynced: () => synced,
      getColor: current,
      setAlways(next) {
        always = !!next;
        apply();
        save("buttonBorderAlways", always ? "on" : "off");
      },
      setSynced(next) {
        synced = !!next;
        apply();
        save("buttonBorderSync", synced ? "on" : "off");
      },
      // "store" is false while the user is still choosing (live preview).
      setColor(next, store) {
        color = validColor(next);
        apply();
        if (store && color) save("buttonBorderColor", color);
      }
    };
  })();

  // --------------------------------------------------------------------------
  // App instance and taskbar tray
  // --------------------------------------------------------------------------

  // Called by SYNO.SDS.DarkMode.Instance (DarkMode.js) once this file is loaded.
  SYNO.SDS.DarkMode.start = function (instance, config) {
    // One tray per page, also when DSM starts the app a second time or an older
    // loader from the browser cache let DSM drop the first instance.
    if (SYNO.SDS.DarkMode.tray || instance.trayItem || SYNO.SDS.DarkMode.started) return;
    SYNO.SDS.DarkMode.started = SYNO.SDS.DarkMode.STANDALONE;
    // DSM attaches the "config" entry of a class to its prototype when it loads
    // the file that declares the class (DarkMode.js). The tray class is defined
    // here, later, so it gets its entry the same way.
    const entry = SYNO.SDS.Config.FnMap["SYNO.SDS.DarkMode.Tray"];
    if (entry && !SYNO.SDS.DarkMode.Tray.prototype.jsConfig) {
      SYNO.SDS.DarkMode.Tray.prototype.jsConfig = entry.config;
    }
    SYNO.SDS.DarkMode.Theme.init();
    SYNO.SDS.DarkMode.WindowBorder.init();
    SYNO.SDS.DarkMode.Buttons.init();
    SYNO.SDS.DarkMode.ButtonBorder.init();
    // The page of a single app has no taskbar. The user's choice comes from the
    // DSM desktop; DSM may drop the instance, the theme stays.
    if (SYNO.SDS.DarkMode.STANDALONE) return;
    // A single object: DSM calls instance.trayItem.open() when the app is
    // started again.
    instance.trayItem = new SYNO.SDS.DarkMode.Tray({ appInstance: instance });
    instance.addInstance(instance.trayItem);
    instance.trayItem.open(config);
    SYNO.SDS.DarkMode.tray = instance.trayItem;
  };

  Ext.define("SYNO.SDS.DarkMode.Tray", {
    extend: "SYNO.SDS.Tray.ArrowTray",
    initPanel: function () {
      return new SYNO.SDS.DarkMode.Panel({ module: this });
    },
    constructor: function () {
      this.callParent(arguments);
      // DSM 7 hides the taskbar button once it exists (getTrayButton) and then
      // calls onButtonReady. DSM 6 creates the hidden button right away and
      // never calls it.
      if (!this.getTrayButton && this.taskButton) this.onButtonReady(this.taskButton);
    },
    // DSM calls this when the app starts after login (autoLaunch, with
    // autoCenter) and when the user opens it, e.g. with "Open" in Package
    // Center: show the menu then. DSM 6 passes the same empty config in both
    // cases; there the first call is the start after login.
    open: function (config) {
      const first = !this.started;
      this.started = true;
      if (first && !this.getTrayButton) return;
      if (config && (config.autoCenter || config.fromRestore)) return;
      Promise.resolve(this.getTrayButton).then(() => {
        if (this.taskButton && !this.panel.isVisible()) this.onClick();
      });
    },
    onButtonReady: function (button) {
      button.show();
      const update = dark => button.setIconClass("sds-tray-item-darkmode " + (dark ? "is-dark" : "is-light"));
      update(SYNO.SDS.DarkMode.Theme.isDark());
      SYNO.SDS.DarkMode.Theme.onChange(update);
    }
  });

  Ext.define("SYNO.SDS.DarkMode.Panel", {
    extend: "SYNO.SDS.Tray.Panel",
    constructor: function (config) {
      const T = (sec, key) => _TT(SYNO.SDS.DarkMode.APP, sec, key);
      const current = SYNO.SDS.DarkMode.Theme.getMode();
      this.radios = SYNO.SDS.DarkMode.Theme.MODES.map(value => new SYNO.ux.Radio({
        name: "dsm-dark-mode",
        inputValue: value,
        boxLabel: T("mode", value),
        checked: value === current,
        listeners: {
          check: (radio, checked) => { if (checked) SYNO.SDS.DarkMode.Theme.setMode(value); }
        }
      }));
      const Border = SYNO.SDS.DarkMode.WindowBorder;
      const Buttons = SYNO.SDS.DarkMode.Buttons;
      const ButtonBorder = SYNO.SDS.DarkMode.ButtonBorder;
      const text = (sec, key) => Ext.util.Format.htmlEncode(T(sec, key));
      const box = (cls, html) => ({ xtype: "box", cls: cls, html: html });
      const checkbox = (label, checked, set) => new SYNO.ux.Checkbox({
        boxLabel: label,
        checked: checked,
        listeners: { check: (field, on) => { set(on); this.refreshColors(); } }
      });
      // Sits at the right end of the row of the checkbox before it (base.css).
      const colorField = (model, label) => {
        const field = new Ext.BoxComponent({
          cls: "sds-darkmode-color",
          html: "<label><span>" + Ext.util.Format.htmlEncode(label) + "</span><input type=\"color\"></label>",
          listeners: {
            afterrender: () => {
              const input = field.el.dom.querySelector("input");
              const choose = store => { model.setColor(input.value, store); this.refreshColors(); };
              input.addEventListener("input", () => choose(false));
              input.addEventListener("change", () => choose(true));
              this.refreshColors();
            }
          }
        });
        return field;
      };
      // Native radio buttons, drawn as one segmented control.
      // Each one shows the button it stands for.
      const levels = () => new Ext.BoxComponent({
        cls: "sds-darkmode-levels",
        html: Buttons.LEVELS.map(value => "<label><input type=\"radio\" name=\"dsm-dark-buttons\" value=\"" + value + "\""
          + (value === Buttons.getLevel() ? " checked" : "") + "><span class=\"is-" + value + "\">" + text("buttons", value) + "</span></label>").join(""),
        listeners: {
          afterrender: field => field.el.dom.addEventListener("change", e => { Buttons.setLevel(e.target.value); this.refreshColors(); })
        }
      });
      this.borderColor = colorField(Border, T("border", "color"));
      const settings = [
        box("sds-darkmode-title", text("panel", "dark")),
        checkbox(T("border", "enable"), Border.isEnabled(), on => Border.setEnabled(on)),
        this.borderColor
      ];
      // DSM 6 (no getTrayButton) draws its buttons with a solid border.
      if (config.module.getTrayButton) {
        this.buttonColor = colorField(ButtonBorder, T("buttons", "color"));
        settings.push(
          box("sds-darkmode-label", text("buttons", "desc")),
          levels(),
          box("sds-darkmode-label", text("buttons", "border")),
          checkbox(T("buttons", "always"), ButtonBorder.isAlways(), on => ButtonBorder.setAlways(on)),
          checkbox(T("buttons", "sync"), ButtonBorder.isSynced(), on => ButtonBorder.setSynced(on)),
          this.buttonColor
        );
      }
      settings.push(new Ext.BoxComponent({
        cls: "sds-darkmode-loglink",
        html: "<button type=\"button\">" + text("log", "show") + "</button>",
        listeners: {
          afterrender: field => field.el.dom.querySelector("button").addEventListener("click", () => {
            this.hide();
            SYNO.SDS.DarkMode.LogWindow.open();
          })
        }
      }));
      this.callParent([Ext.apply({
        title: T("app", "title"),
        cls: "sds-darkmode-panel",
        width: 320,
        autoHeight: true,
        padding: "8px 16px 12px",
        items: [{ xtype: "syno_displayfield", value: T("panel", "desc"), cls: "sds-darkmode-desc" }]
          .concat(this.radios, settings, [this.status = new SYNO.ux.DisplayField({ hidden: true, cls: "sds-darkmode-status" })])
      }, config)]);
      this.on("beforeshow", this.refreshStatus, this);
      SYNO.SDS.DarkMode.Theme.onChange(() => this.refreshStatus());
    },

    // A color can only be chosen while something shows it. The button border
    // may use the color of the window border, even while that border is off.
    refreshColors: function () {
      const Win = SYNO.SDS.DarkMode.WindowBorder;
      const Button = SYNO.SDS.DarkMode.ButtonBorder;
      const refresh = (field, model, enabled) => {
        if (!field || !field.rendered) return;
        const input = field.el.dom.querySelector("input");
        input.disabled = !enabled;
        if (input.value !== model.getColor()) input.value = model.getColor();
        field.el[enabled ? "removeClass" : "addClass"]("is-disabled");
      };
      refresh(this.borderColor, Win, Win.isEnabled() || Button.isSynced());
      refresh(this.buttonColor, Button, !Button.isSynced());
    },

    // Explains why DSM stays light while the stylesheet is missing.
    refreshStatus: async function () {
      const Theme = SYNO.SDS.DarkMode.Theme;
      if (Theme.ready()) {
        this.status.hide();
        return;
      }
      const state = await Theme.buildState();
      if (Theme.ready()) return;
      // The NAS is done, but this page still shows an older copy.
      if (state === "ok") Theme.checkFresh();
      const key = state === "failed" ? "failed" : "preparing";
      const pkg = SYNO.SDS.DarkMode.BASE.replace(/\/$/, "").split("/").pop();
      const log = Theme.logFile() || "/var/packages/" + pkg + "/var/regen.log";
      const percent = key === "preparing" && Theme.percent() !== null ? " (" + Theme.percent() + " %)" : "";
      this.status.setValue(String.format(_TT(SYNO.SDS.DarkMode.APP, "panel", key), log) + percent);
      this.status.show();
      if (this.rendered) this.doLayout();
    }
  });
})();
