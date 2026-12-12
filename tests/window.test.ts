import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";

import { parseSync, Visitor } from "oxc-parser";
import type { BindingPattern, BindingRestElement, Span } from "oxc-parser";

import type { Pose } from "../modules/pose";
import { pillOf, roomOf } from "../src/screens/window";
import type { Insets, Size } from "../src/screens/window";

const files = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const at = path.join(dir, entry.name);

    if (entry.isDirectory()) {
      return files(at);
    }

    return /\.tsx?$/u.test(entry.name) ? [at] : [];
  });

test("only the window module reads the device’s pose, and the window's room mounts it", () => {
  const readers = files("src").filter((file) =>
    /from ["'](?:\.\.\/)+modules\/pose["']/u.test(readFileSync(file, "utf-8")),
  );

  assert.deepEqual(readers.toSorted(), ["src/screens/window-room.tsx", "src/screens/window.ts"]);
});

test("Back rides the pill iOS draws for the tab bar in the Duo’s side column", () => {
  const column = { top: 0, right: 84, bottom: 34, left: 0 };

  const pillIn = (size: Size, occlusions: Pose["occlusions"]) =>
    pillOf(roomOf({ regular: false, bar: "right", occlusions }, size, column));

  const pill = { width: 48, height: 162 };

  assert.deepEqual(
    pillIn({ width: 466, height: 678 }, [{ x: 382, y: 0, width: 84, height: 170 }]),
    { ...pill, x: 394, y: 492 },
    "shut upright, at the column’s foot",
  );
  assert.deepEqual(
    pillIn({ width: 951, height: 669 }, [{ x: 867, y: 0, width: 84, height: 120 }]),
    { ...pill, x: 879, y: 483 },
    "open upright, at the column’s foot",
  );
  assert.deepEqual(
    pillIn({ width: 678, height: 466 }, [{ x: 594, y: 384, width: 84, height: 82 }]),
    { ...pill, x: 606, y: 222 },
    "shut on its side, on top of the status items",
  );
  assert.equal(
    pillOf(roomOf({ regular: true }, { width: 669, height: 951 }, { ...column, right: 0 })),
    undefined,
    "open on its side there is no column",
  );
});

test("a view’s identity never comes from the window’s size or pose", () => {
  const layoutWords =
    /\b(?:beside|paired|shape|width|height|compact|wide|duo|panes|split|layout|room|pose|regular|placed)\b/u;

  const identities = files("src").flatMap((file) =>
    [
      ...readFileSync(file, "utf-8").matchAll(
        /\bkey=\{(?<key>(?:[^{}]|\{[^{}]*\})*)\}|\bid\((?<id>[^)]*)\)/gu,
      ),
    ].flatMap((match) =>
      layoutWords.test(match.groups?.key ?? match.groups?.id ?? "") ? [`${file}: ${match[0]}`] : [],
    ),
  );

  assert.deepEqual(
    identities,
    [],
    "a key or SwiftUI id made from the layout rebuilds its view, scroll and state whenever a resize, a turn or Split View changes the layout",
  );
});

const parse = (file: string) => {
  const text = readFileSync(file, "utf-8");
  const lineOf = (at: number) => text.slice(0, at).split("\n").length;

  return { lineOf, program: parseSync(file, text).program, text };
};

type Named = Span & { name: string };

const holds = (outer: Span, inner: Span) => outer.start <= inner.start && inner.end <= outer.end;

test("an animated style styles only views that mount with the component making it", () => {
  const found = files("src")
    .filter((file) => file.endsWith(".tsx"))
    .flatMap((file) => {
      const { lineOf, program } = parse(file);
      const scopes: Span[] = [];
      const gates: Span[] = [];
      const names: Named[] = [];
      const styles: Named[] = [];

      const scope = (node: Span) => {
        scopes.push(node);
        gates.push(node);
      };

      const gate = (node: Span) => {
        gates.push(node);
      };

      new Visitor({
        ArrowFunctionExpression: scope,
        ConditionalExpression: gate,
        FunctionDeclaration: (node) => {
          scopes.push(node);
        },
        FunctionExpression: scope,
        Identifier: (node) => {
          names.push(node);
        },
        IfStatement: gate,
        LogicalExpression: gate,
        VariableDeclarator: ({ id, init }) => {
          if (
            id.type === "Identifier" &&
            init?.type === "CallExpression" &&
            init.callee.type === "Identifier" &&
            init.callee.name === "useAnimatedStyle"
          ) {
            styles.push(id);
          }
        },
      }).visit(program);

      return styles.flatMap((style) => {
        const home = scopes.findLast((each) => holds(each, style));

        return names.flatMap((name) =>
          home &&
          name !== style &&
          name.name === style.name &&
          gates.some((each) => each !== home && holds(home, each) && holds(each, name))
            ? [`${file}:${lineOf(name.start)} ${name.name}`]
            : [],
        );
      });
    });

  assert.deepEqual(
    found,
    [],
    "Reanimated draws a view’s first frame by its style’s first worklet, so a style that outlives the view it styles draws a view mounting later at an old layout: a view only some layouts or moments show is an AnimatedView, which makes its style as it mounts",
  );
});

test("Chat and Tasks never take a page width from JS", () => {
  const found = [
    ...files("src/components/tasks"),
    ...files("src/components/chat"),
    "src/app/chat.tsx",
    "src/app/tasks.tsx",
  ]
    .filter((file) => file.endsWith(".tsx"))
    .flatMap((file) => {
      const { lineOf, program, text } = parse(file);
      const say = ({ start, end }: Span) => text.slice(start, end);
      const widths: Span[] = [];

      const named = (name: Span, at: Span = name) => {
        if (say(name) === "width") {
          widths.push(at);
        }
      };

      const bound = (target: BindingPattern | BindingRestElement | null) => {
        if (target?.type === "AssignmentPattern") {
          named(target.left, target);
        } else if (target?.type === "RestElement") {
          named(target.argument, target);
        } else if (target) {
          named(target);
        }
      };

      new Visitor({
        ArrayPattern: ({ elements }) => {
          for (const each of elements) {
            bound(each);
          }
        },
        JSXAttribute: (node) => {
          if (!(node.value && say(node.value).startsWith("{metrics."))) {
            named(node.name, node);
          }
        },
        ObjectPattern: ({ properties }) => {
          for (const each of properties) {
            bound(each.type === "Property" ? each.value : each);
          }
        },
        TSPropertySignature: (node) => {
          named(node.key, node);
        },
      }).visit(program);

      return widths.map(({ start }) => `${file}:${lineOf(start)}`);
    });

  assert.deepEqual(found, []);
});

const openWide = { width: 951, height: 669 };
const rightColumn = { top: 0, right: 84, bottom: 34, left: 0 };
const openFold = { x: 455.5, y: 0, width: 40, height: 669 };

const openPose: Pose = {
  regular: true,
  bar: "right",
  fold: openFold,
  occlusions: [{ x: 867, y: 0, width: 84, height: 120 }],
};

const inSplitView = (x: number, width: number, insets: Insets, pose: Pose) => ({
  window: { width, height: openWide.height },
  insets,
  pose: {
    ...pose,
    fold: pose.fold && { ...pose.fold, x: pose.fold.x - x },
    occlusions: pose.occlusions?.map((area) => ({ ...area, x: area.x - x })),
  },
});

test("the open Duo’s whole screen keeps its column, and its fold as the line down the middle of iOS’s", () => {
  const room = roomOf(openPose, openWide, rightColumn);
  assert.deepEqual(room.fold, { x: 475.5 });
  assert.equal(room.bar, "right");
  assert.deepEqual(room.occlusions, openPose.occlusions);
});

test("in Split View the fold at a window’s edge isn’t the window’s, and a column it has no inset for isn’t either", () => {
  const right = inSplitView(480, 471, rightColumn, { ...openPose, regular: false });
  const rightRoom = roomOf(right.pose, right.window, right.insets);
  assert.equal(rightRoom.fold, undefined, "the fold lies at the right app’s leading edge");
  assert.equal(rightRoom.bar, "right", "the right app keeps the column it has an inset for");
  assert.deepEqual(rightRoom.occlusions, [{ x: 387, y: 0, width: 84, height: 120 }]);

  const left = inSplitView(0, 471, { top: 0, right: 0, bottom: 34, left: 0 }, openPose);
  const leftRoom = roomOf(left.pose, left.window, left.insets);
  assert.equal(leftRoom.fold, undefined, "the fold lies at the left app’s trailing edge");
  assert.equal(
    leftRoom.bar,
    undefined,
    "the device prefers its bars on the right, outside this window",
  );
  assert.deepEqual(leftRoom.occlusions, [], "the camera is over the other app");
});

test("a window the fold crosses keeps it", () => {
  const belowPictureInPicture = roomOf(
    { ...openPose, fold: { ...openFold, y: -200, height: 669 } },
    { width: 951, height: 469 },
    rightColumn,
  );

  assert.deepEqual(belowPictureInPicture.fold, { x: 475.5 });
  const narrow = roomOf(openPose, { width: 700, height: 669 }, rightColumn);
  assert.equal(narrow.fold, undefined, "past the fold only 204 of a page is left");
});
