import { Node, mergeAttributes } from "@tiptap/core";
import Document from "@tiptap/extension-document";
import { TextSelection } from "@tiptap/pm/state";
import type { Node as PMNode, ResolvedPos, Schema } from "@tiptap/pm/model";

/**
 * Columns for the rich text editor: a block holding 2 to 4 side-by-side columns.
 * Each column takes the same content as the page body (text, headings, lists, links,
 * pictures, tables, videos) but never another set of columns.
 *
 * Saved HTML: <div data-pxc-columns="3"><div data-pxc-column>...</div>...</div>
 * Layout lives in app/globals.css (one stacked column on phones).
 */
export const MIN_COLUMNS = 2;
export const MAX_COLUMNS = 4;

// Everything a column may hold. "columns" is deliberately missing: no columns inside columns.
const COLUMN_CONTENT =
  "(paragraph | heading | bulletList | orderedList | blockquote | codeBlock | horizontalRule | image | table | youtube)+";

export const Column = Node.create({
  name: "column",
  content: COLUMN_CONTENT,
  isolating: true,
  defining: true,
  parseHTML() {
    return [{ tag: "div[data-pxc-column]" }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["div", mergeAttributes(HTMLAttributes, { "data-pxc-column": "" }), 0];
  },
});

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    columns: {
      /** Insert a set of 2 to 4 empty columns after the current block. */
      insertColumns: (count: number) => ReturnType;
      /** Add an empty column after the one the cursor is in. */
      addColumn: () => ReturnType;
      /** Remove the column the cursor is in (keeps at least 2). */
      removeColumn: () => ReturnType;
      /** Remove the whole set of columns. */
      deleteColumns: () => ReturnType;
    };
  }
}

function emptyColumn(schema: Schema): PMNode {
  return schema.nodes.column.create(null, schema.nodes.paragraph.create());
}

/** The columns block around a position, and which column of it the position is in. */
export function findColumnsAt($pos: ResolvedPos) {
  for (let d = $pos.depth; d > 0; d--) {
    const node = $pos.node(d);
    if (node.type.name === "columns") {
      const inColumn = $pos.depth > d;
      return {
        node,
        pos: $pos.before(d),
        columnIndex: inColumn ? $pos.index(d) : null,
        columnPos: inColumn ? $pos.before(d + 1) : null,
      };
    }
  }
  return null;
}

/**
 * The page. Columns sit in their own group ("layout") rather than "block", so they can only be
 * placed directly on the page. Lists, quotes, tables and columns themselves cannot hold them,
 * which is what stops columns nesting however the content got there (typing, paste, saved HTML).
 */
export const ColumnsDocument = Document.extend({
  content: "(block | layout)+",
});

export const Columns = Node.create({
  name: "columns",
  group: "layout",
  content: `column{${MIN_COLUMNS},${MAX_COLUMNS}}`,
  isolating: true,
  defining: true,

  parseHTML() {
    return [{ tag: "div[data-pxc-columns]" }];
  },

  renderHTML({ node, HTMLAttributes }) {
    return [
      "div",
      mergeAttributes(HTMLAttributes, { "data-pxc-columns": String(node.childCount) }),
      0,
    ];
  },

  addCommands() {
    return {
      insertColumns:
        (count) =>
        ({ state, tr, dispatch }) => {
          const n = Math.round(count);
          if (n < MIN_COLUMNS || n > MAX_COLUMNS) return false;
          const { selection, schema } = state;
          // No columns inside columns.
          if (findColumnsAt(selection.$from)) return false;
          if (!dispatch) return true;

          const block = schema.nodes.columns.create(
            null,
            Array.from({ length: n }, () => emptyColumn(schema))
          );

          // Insert after the top-level block holding the cursor; replace it when it is an empty paragraph.
          const $from = selection.$from;
          const topDepth = Math.max(1, $from.depth);
          const top = $from.node(topDepth);
          const before = $from.before(topDepth);
          const after = $from.after(topDepth);
          const replaceEmpty = top.type.name === "paragraph" && top.content.size === 0;
          const insertAt = replaceEmpty ? before : after;
          if (replaceEmpty) tr.replaceWith(before, after, block);
          else tr.insert(after, block);

          // Always leave a paragraph after the block so the cursor can get out below it.
          const end = insertAt + block.nodeSize;
          if (tr.doc.resolve(end).nodeAfter?.type.name !== "paragraph") {
            tr.insert(end, schema.nodes.paragraph.create());
          }
          // Cursor goes into the first column: columns > column > paragraph.
          tr.setSelection(TextSelection.near(tr.doc.resolve(insertAt + 3)));
          dispatch(tr.scrollIntoView());
          return true;
        },

      addColumn:
        () =>
        ({ state, tr, dispatch }) => {
          const found = findColumnsAt(state.selection.$from);
          if (!found || found.columnPos === null) return false;
          if (found.node.childCount >= MAX_COLUMNS) return false;
          if (!dispatch) return true;
          const column = found.node.child(found.columnIndex!);
          const insertAt = found.columnPos + column.nodeSize;
          tr.insert(insertAt, emptyColumn(state.schema));
          tr.setSelection(TextSelection.near(tr.doc.resolve(insertAt + 2)));
          dispatch(tr.scrollIntoView());
          return true;
        },

      removeColumn:
        () =>
        ({ state, tr, dispatch }) => {
          const found = findColumnsAt(state.selection.$from);
          if (!found || found.columnPos === null) return false;
          if (found.node.childCount <= MIN_COLUMNS) return false;
          if (!dispatch) return true;
          const column = found.node.child(found.columnIndex!);
          const from = found.columnPos;
          const wasLast = found.columnIndex === found.node.childCount - 1;
          tr.delete(from, from + column.nodeSize);
          // Cursor moves to the next column, or the previous one when the last was removed.
          tr.setSelection(TextSelection.near(tr.doc.resolve(from), wasLast ? -1 : 1));
          dispatch(tr.scrollIntoView());
          return true;
        },

      deleteColumns:
        () =>
        ({ state, tr, dispatch }) => {
          const found = findColumnsAt(state.selection.$from);
          if (!found) return false;
          if (!dispatch) return true;
          const from = found.pos;
          tr.delete(from, from + found.node.nodeSize);
          // A page can never be empty.
          if (tr.doc.childCount === 0) tr.insert(0, state.schema.nodes.paragraph.create());
          tr.setSelection(TextSelection.near(tr.doc.resolve(Math.min(from, tr.doc.content.size))));
          dispatch(tr.scrollIntoView());
          return true;
        },
    };
  },
});
