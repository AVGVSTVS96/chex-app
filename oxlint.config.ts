import { defineConfig } from "oxlint";
import type { OxlintConfig } from "oxlint";
import antiSlop from "ultracite/oxlint/anti-slop";
import core from "ultracite/oxlint/core";
import react from "ultracite/oxlint/react";
import reactNative from "ultracite/oxlint/react-native";

type ImportRule = Extract<
  NonNullable<NonNullable<OxlintConfig["rules"]>["no-restricted-imports"]>,
  unknown[]
>;

type ImportOptions = Extract<ImportRule[1], { paths?: unknown }>;

const restricted = (
  paths: NonNullable<ImportOptions["paths"]>,
  patterns: NonNullable<ImportOptions["patterns"]> = [],
): ImportRule => ["error", { paths, patterns }];

const onlyChexFetches =
  "Only src/chex talks to chex: add the request to src/chex/api.ts and call it through `chex`.";

const componentsNeverCallChex =
  "Components never call chex: read through a hook in src/hooks and write through its actions, like answerAsk or raiseTask.";

const hostMessage =
  "Import Host from '@/ui/host': its SwiftUI keeps clear of the keyboard only where it holds a field, so the keyboard can't push a view it covers up and half off its top.";

const fetch = { message: onlyChexFetches, name: "expo/fetch" };
const chex = { message: componentsNeverCallChex, name: "@/chex" };
const chexInside = { group: ["@/chex/*"], message: componentsNeverCallChex };

const windowSize = {
  importNames: ["useWindowDimensions", "Dimensions"],
  message:
    "The screen has one size: read it with useViewport(), the size it's laid out at. The window's size can disagree with it for a moment, as while iPhone Duo unfolds.",
  name: "react-native",
};

const viewport = {
  message:
    "A view takes its size from the container it's in: SwiftUI's frames, PagesView, or a size its parent hands it. Only the call screen divides the window (src/call, src/screens), since a sheet, a pane or a Split View window is rarely the window's size.",
  name: "@/hooks/use-viewport",
};

const host = [
  { importNames: ["Host"], message: hostMessage, name: "@expo/ui" },
  { importNames: ["Host"], message: hostMessage, name: "@expo/ui/swift-ui" },
];

const scroll = {
  importNames: ["ScrollView"],
  message:
    "Import ScrollView from '@/ui/scroll': a drag down it pulls the keyboard away, as every scrolling view in the app does.",
  name: "react-native",
};

const bleed = {
  importNames: ["ignoreSafeArea"],
  message:
    "Fill past the safe area with bleed() from '@/ui/bleed', which takes what's drawn on the view with it: SwiftUI lays out a border or overlay added after ignoreSafeArea in the safe area, short of the edges the view reaches.",
  name: "@expo/ui/swift-ui/modifiers",
};

const ui = [...host, scroll, bleed];

export default defineConfig({
  extends: [core, react, reactNative, antiSlop],
  ignorePatterns: [...(core.ignorePatterns ?? []), ".claude/**", "ios/**", "dist/**"],
  jsPlugins: [{ name: "no-comments", specifier: "./tools/oxlint/no-comments.ts" }],
  options: { reportUnusedDisableDirectives: "error", typeAware: true },
  overrides: [
    {
      files: ["src/**"],
      rules: {
        "no-restricted-globals": ["error", { message: onlyChexFetches, name: "fetch" }],
        "no-restricted-imports": restricted([fetch, windowSize, ...ui]),
      },
    },
    {
      files: ["src/chex/**"],
      rules: {
        "no-restricted-globals": "off",
        "no-restricted-imports": restricted([windowSize, ...ui]),
      },
    },
    {
      files: ["src/app/**", "src/archive/**", "src/call/**", "src/components/**", "src/screens/**"],
      rules: {
        "no-restricted-imports": restricted([fetch, chex, windowSize, ...ui], [chexInside]),
      },
    },
    {
      files: ["src/archive/**", "src/components/**"],
      rules: {
        "no-restricted-imports": restricted(
          [fetch, chex, windowSize, viewport, ...ui],
          [chexInside],
        ),
      },
    },
    {
      files: ["src/call/use-call.tsx"],
      rules: { "no-restricted-imports": restricted([fetch, windowSize, ...ui]) },
    },
    {
      files: ["src/call/pose-report.tsx"],
      rules: { "no-restricted-imports": restricted([fetch, chex, ...ui], [chexInside]) },
    },
    {
      files: ["src/ui/host.tsx"],
      rules: { "no-restricted-imports": restricted([fetch, windowSize, scroll, bleed]) },
    },
    { files: ["src/ui/scroll.tsx", "src/ui/bleed.ts"], rules: { "no-restricted-imports": "off" } },
    {
      files: ["plugins/**", "fingerprint.config.js", "metro.config.js"],
      rules: { "unicorn/prefer-module": "off" },
    },
    { files: ["src/call/call-screen.tsx"], rules: { complexity: "off" } },
    {
      files: ["src/archive/hex/tasks.tsx", "src/components/tasks/sessions.tsx"],
      rules: { "react/jsx-no-constructed-context-values": "off" },
    },
    { files: ["tests/fixtures/capture.mts"], rules: { "anti-slop/no-runtime-typeof": "off" } },
    {
      files: ["**/*.js", "**/*.mjs"],
      rules: {
        "typescript/no-unsafe-argument": "off",
        "typescript/no-unsafe-assignment": "off",
        "typescript/no-unsafe-call": "off",
        "typescript/no-unsafe-member-access": "off",
        "typescript/no-unsafe-return": "off",
        "typescript/strict-boolean-expressions": "off",
      },
    },
  ],
  rules: {
    "anti-slop/no-shape-in-symbol-names": "off",
    "default-case": "off",
    "import/no-cycle": "error",
    "jsx-a11y/aria-role": "off",
    "jsx-a11y/label-has-associated-control": "off",
    "no-comments/no-comments": "error",
    "no-empty-function": ["error", { allow: ["arrowFunctions"] }],
    "no-redeclare": "off",
    "no-use-before-define": ["error", { functions: false, variables: false }],
    "oxc/no-accumulating-spread": "error",
    "prefer-destructuring": ["error", { array: false, object: true }],
    "promise/valid-params": "off",
    "react-hooks/exhaustive-deps": "off",
    "react/capitalized-calls": "off",
    "react/exhaustive-effect-dependencies": "off",
    "react/hook-use-state": "off",
    "react/jsx-handler-names": "off",
    "react/set-state-in-effect": "off",
    "require-await": "off",
    "sort-keys": "off",
    "typescript/consistent-return": "off",
    "unicorn/no-array-reverse": "off",
    "unicorn/no-array-sort": "off",
    "typescript/no-floating-promises": [
      "error",
      {
        allowForKnownSafeCalls: [
          { from: "package", name: ["describe", "it", "suite", "test"], package: "node:test" },
        ],
      },
    ],
  },
});
