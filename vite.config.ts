import path from "node:path";

import { defineConfig, type Plugin } from "vite-plus";

const root = import.meta.dirname;

/**
 * Replaces each page's `<link rel="stylesheet">` to the built CSS with a
 * `<style>` holding the same CSS, and drops the CSS file from the output.
 *
 * The stylesheet is ~3 KB gzipped and is the only thing between the HTML and
 * first paint, so fetching it separately costs a round trip for nothing; it
 * is too small for caching it across pages to matter. The fonts it points at
 * stay separate, fingerprinted files.
 */
function inlineCss(): Plugin {
  let base = "/";
  const inlined = new Set<string>();

  return {
    name: "heropickers:inline-css",
    apply: "build",
    // After Vite's own HTML plugin, which injects the link this replaces.
    enforce: "post",
    configResolved(config) {
      base = config.base;
    },
    transformIndexHtml: {
      order: "post",
      handler(html, ctx) {
        const bundle = ctx.bundle;
        if (!bundle) return;

        return html.replace(/<link\b[^>]*\brel="stylesheet"[^>]*>/g, (tag) => {
          const href = /\bhref="([^"]+)"/.exec(tag)?.[1];
          if (!href?.startsWith(base)) return tag;
          const fileName = href.slice(base.length);
          const asset = bundle[fileName];
          if (asset?.type !== "asset") return tag;

          const css =
            typeof asset.source === "string"
              ? asset.source
              : new TextDecoder().decode(asset.source);

          // Once inlined, a relative url() resolves against the page instead
          // of /assets/. With the default absolute `base` Vite writes them as
          // /assets/..., so this only trips if `base` is made relative.
          const relative = /url\(\s*(?![\s"']*(?:\/|data:|[a-z]+:|#))/i.exec(
            css,
          );
          if (relative) {
            throw new Error(
              `inline-css: ${fileName} has a relative url(), which would break once inlined into ${ctx.filename}`,
            );
          }
          if (/<\/style/i.test(css)) {
            throw new Error(`inline-css: ${fileName} contains "</style"`);
          }

          inlined.add(fileName);
          return `<style>${css}</style>`;
        });
      },
    },
    generateBundle: {
      order: "post",
      handler(_options, bundle) {
        for (const fileName of inlined) delete bundle[fileName];
      },
    },
  };
}

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(root, "src"),
    },
  },
  plugins: [inlineCss()],
  build: {
    // Every HTML entry has to be listed explicitly: Vite only follows links
    // from `index.html`, and `404.html` is reached by the server on a miss
    // rather than by a link, so it would otherwise never be emitted.
    rollupOptions: {
      input: {
        index: path.resolve(root, "index.html"),
        "404": path.resolve(root, "404.html"),
      },
    },
  },
  lint: {
    plugins: ["oxc", "typescript", "unicorn"],
    categories: {
      correctness: "warn",
    },
    env: {
      builtin: true,
    },
    ignorePatterns: ["dist/**"],
    rules: {
      "no-unused-vars": "error",
      "no-var": "error",
      "prefer-const": "error",
      "@typescript-eslint/no-explicit-any": "error",
    },
    overrides: [
      {
        files: ["scripts/**/*.mts", "*.config.*"],
        env: {
          node: true,
        },
      },
    ],
    options: {
      typeAware: true,
      typeCheck: true,
    },
  },
  fmt: {
    semi: true,
    singleQuote: false,
    trailingComma: "all",
    tabWidth: 2,
    printWidth: 80,
    sortPackageJson: false,
    ignorePatterns: [],
  },
});
